import { useMemo, useState } from 'react';
import { Plus, Trash2, Save, RotateCcw } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import {
  PageHeader, Card, Notice, Field, Tag, SourceTag, inputCls, btnCls,
} from '../components/admin/AdminUI';

/* All rates below are DEMONSTRATION values the manager can edit.
   They are not utility-approved tariffs. Currency is a free-text label. */

const TYPES = [
  { id: 'flat', label: 'Flat tariff', help: 'One rate for every hour.' },
  { id: 'tou', label: 'Time-of-Use', help: 'Different rates for named periods of the day.' },
  { id: 'peak', label: 'Peak / off-peak', help: 'Two rates with one daily peak window.' },
  { id: 'manual', label: 'Manual rates', help: 'Named rates you set by hand; one is active.' },
];

const DEFAULT_CFG = {
  type: 'tou',
  currency: 'INR',
  flat: { rate: '7.50' },
  tou: [
    { id: 't1', name: 'Night', start: '22:00', end: '24:00', rate: '5.50', offPeak: true },
    { id: 't2', name: 'Early morning', start: '00:00', end: '06:00', rate: '5.50', offPeak: true },
    { id: 't3', name: 'Daytime', start: '06:00', end: '18:00', rate: '7.50', offPeak: false },
    { id: 't4', name: 'Evening peak', start: '18:00', end: '22:00', rate: '9.50', offPeak: false },
  ],
  peak: { peakStart: '18:00', peakEnd: '22:00', peakRate: '9.50', offPeakRate: '6.00' },
  manual: {
    activeId: 'm1',
    rates: [
      { id: 'm1', name: 'Standard rate', rate: '7.00', note: '' },
      { id: 'm2', name: 'Special rate', rate: '6.00', note: '' },
    ],
  },
  incentive: { enabled: false, discount: '0.50' },
};

const toMin = (t, isEnd = false) => {
  const [h, m] = t.split(':').map(Number);
  const v = h * 60 + m;
  return isEnd && v === 0 ? 1440 : v;
};
const num = (v) => (v === '' || v === null ? NaN : Number(v));
const validRate = (v) => Number.isFinite(num(v)) && num(v) >= 0 && num(v) <= 1000;

function validate(cfg) {
  const e = {};
  if (!cfg.currency.trim()) e.currency = 'Enter a currency label.';
  if (cfg.type === 'flat' && !validRate(cfg.flat.rate)) e.flat = 'Enter a rate between 0 and 1000.';
  if (cfg.type === 'peak') {
    if (!validRate(cfg.peak.peakRate)) e.peakRate = 'Enter a rate between 0 and 1000.';
    if (!validRate(cfg.peak.offPeakRate)) e.offPeakRate = 'Enter a rate between 0 and 1000.';
    if (toMin(cfg.peak.peakStart) >= toMin(cfg.peak.peakEnd, true))
      e.peakWindow = 'Peak start must be before peak end (same day).';
  }
  if (cfg.type === 'tou') {
    const rows = cfg.tou.map((p) => ({ ...p, s: toMin(p.start), e: toMin(p.end, true) }));
    if (rows.length === 0) e.tou = 'Add at least one period.';
    rows.forEach((p) => {
      if (!p.name.trim()) e[`${p.id}-name`] = 'Name required.';
      if (!validRate(p.rate)) e[`${p.id}-rate`] = 'Invalid rate.';
      if (p.s >= p.e) e[`${p.id}-time`] = 'Start must be before end.';
    });
    const sorted = [...rows].sort((a, b) => a.s - b.s);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].s < sorted[i - 1].e) {
        e[`${sorted[i].id}-time`] = `Overlaps with "${sorted[i - 1].name}".`;
      }
    }
    const covered = sorted.reduce((sum, p) => sum + Math.max(0, p.e - p.s), 0);
    if (!e.tou && covered < 1440 && !Object.keys(e).some((k) => k.endsWith('-time')))
      e.tou = 'Periods do not cover the full 24 hours. Uncovered hours have no rate.';
  }
  if (cfg.type === 'manual') {
    if (cfg.manual.rates.length === 0) e.manual = 'Add at least one rate.';
    cfg.manual.rates.forEach((r) => {
      if (!r.name.trim()) e[`${r.id}-name`] = 'Name required.';
      if (!validRate(r.rate)) e[`${r.id}-rate`] = 'Invalid rate.';
    });
  }
  if (cfg.incentive.enabled) {
    const d = num(cfg.incentive.discount);
    if (!Number.isFinite(d) || d < 0) e.discount = 'Enter a discount of 0 or more.';
  }
  return e;
}

/* Effective rate at the start of a given hour (for the preview only). */
function rateAtHour(cfg, hour) {
  const m = hour * 60 + 30;
  let rate = null;
  let off = false;
  if (cfg.type === 'flat') rate = num(cfg.flat.rate);
  if (cfg.type === 'peak') {
    const inPeak = m >= toMin(cfg.peak.peakStart) && m < toMin(cfg.peak.peakEnd, true);
    rate = num(inPeak ? cfg.peak.peakRate : cfg.peak.offPeakRate);
    off = !inPeak;
  }
  if (cfg.type === 'tou') {
    const p = cfg.tou.find((x) => m >= toMin(x.start) && m < toMin(x.end, true));
    if (p) { rate = num(p.rate); off = p.offPeak; }
  }
  if (cfg.type === 'manual') {
    const r = cfg.manual.rates.find((x) => x.id === cfg.manual.activeId);
    rate = r ? num(r.rate) : null;
  }
  if (rate !== null && Number.isFinite(rate) && cfg.incentive.enabled && off) {
    rate = Math.max(0, rate - (num(cfg.incentive.discount) || 0));
  }
  return Number.isFinite(rate) ? rate : null;
}

let uid = 100;

export default function TariffManagement() {
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [savedCfg, setSavedCfg] = useState(DEFAULT_CFG);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const errors = useMemo(() => validate(cfg), [cfg]);
  const blocking = Object.entries(errors).filter(([k]) => k !== 'tou' || cfg.tou.length === 0);
  const dirty = JSON.stringify(cfg) !== JSON.stringify(savedCfg);

  const preview = useMemo(
    () => Array.from({ length: 24 }, (_, h) => ({
      hour: `${String(h).padStart(2, '0')}:00`,
      rate: rateAtHour(cfg, h),
    })),
    [cfg],
  );

  const set = (path, value) =>
    setCfg((c) => {
      const next = structuredClone(c);
      let o = next;
      const keys = path.split('.');
      keys.slice(0, -1).forEach((k) => (o = o[k]));
      o[keys.at(-1)] = value;
      return next;
    });

  const updateRow = (list, id, field, value) =>
    setCfg((c) => {
      const next = structuredClone(c);
      const arr = list === 'tou' ? next.tou : next.manual.rates;
      const row = arr.find((r) => r.id === id);
      row[field] = value;
      return next;
    });

  const save = async () => {
    setMessage(null);
    if (blocking.length) {
      setMessage({ tone: 'danger', text: 'Fix the highlighted fields before saving.' });
      return;
    }
    setSaving(true);
    // Placeholder for a future backend call, e.g. PUT /api/tariffs.
    await new Promise((r) => setTimeout(r, 600));
    setSavedCfg(cfg);
    setSaving(false);
    setMessage({
      tone: 'success',
      text: 'Saved in this browser session only. Nothing has been sent to a backend, so analytics and billing are not affected yet.',
    });
  };

  const reset = () => { setCfg(savedCfg); setMessage(null); };

  const err = (k) => errors[k];
  const aria = (id, k) => ({
    'aria-invalid': err(k) ? 'true' : 'false',
    'aria-describedby': err(k) ? `${id}-err` : `${id}-hint`,
  });

  return (
    <div>
      <PageHeader
        title="Tariff management"
        description="Define how energy is priced for cost reporting. These rates feed the Analytics page once a backend is connected."
        actions={
          <>
            <button type="button" className={btnCls('secondary')} onClick={reset} disabled={!dirty || saving}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Discard changes
            </button>
            <button type="button" className={btnCls()} onClick={save} disabled={!dirty || saving}>
              <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Saving…' : 'Save tariff'}
            </button>
          </>
        }
      />

      <Notice tone="warning" title="Demonstration rates">
        Every rate on this page is an editable demo value, not an approved utility tariff. Enter your
        contracted rates before relying on any cost figure.
      </Notice>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Tariff structure" actions={<SourceTag kind="demo" />}>
            <fieldset>
              <legend className="sr-only">Tariff type</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {TYPES.map((t) => (
                  <label
                    key={t.id}
                    className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm focus-within:ring-2 focus-within:ring-emerald-600 ${
                      cfg.type === t.id ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tariff-type"
                      className="mt-1 accent-emerald-700"
                      checked={cfg.type === t.id}
                      onChange={() => set('type', t.id)}
                    />
                    <span>
                      <span className="block font-medium text-slate-900">{t.label}</span>
                      <span className="text-xs text-slate-600">{t.help}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-4 max-w-xs">
              <Field id="currency" label="Currency label" error={err('currency')} hint="Shown next to rates, e.g. INR.">
                <input id="currency" className={inputCls} value={cfg.currency} maxLength={6}
                  onChange={(e) => set('currency', e.target.value)} {...aria('currency', 'currency')} />
              </Field>
            </div>
          </Card>

          <Card title="Rates" subtitle={`Rates are per kWh in ${cfg.currency || '—'}.`}>
            {cfg.type === 'flat' && (
              <div className="max-w-xs">
                <Field id="flat-rate" label="Flat rate" error={err('flat')}>
                  <input id="flat-rate" type="number" min="0" step="0.01" inputMode="decimal" className={inputCls}
                    value={cfg.flat.rate} onChange={(e) => set('flat.rate', e.target.value)} {...aria('flat-rate', 'flat')} />
                </Field>
              </div>
            )}

            {cfg.type === 'peak' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="peak-rate" label="Peak rate" error={err('peakRate')}>
                  <input id="peak-rate" type="number" min="0" step="0.01" className={inputCls}
                    value={cfg.peak.peakRate} onChange={(e) => set('peak.peakRate', e.target.value)} {...aria('peak-rate', 'peakRate')} />
                </Field>
                <Field id="offpeak-rate" label="Off-peak rate" error={err('offPeakRate')}>
                  <input id="offpeak-rate" type="number" min="0" step="0.01" className={inputCls}
                    value={cfg.peak.offPeakRate} onChange={(e) => set('peak.offPeakRate', e.target.value)} {...aria('offpeak-rate', 'offPeakRate')} />
                </Field>
                <Field id="peak-start" label="Peak starts" error={err('peakWindow')}>
                  <input id="peak-start" type="time" className={inputCls} value={cfg.peak.peakStart}
                    onChange={(e) => set('peak.peakStart', e.target.value)} {...aria('peak-start', 'peakWindow')} />
                </Field>
                <Field id="peak-end" label="Peak ends" hint="Use 00:00 for midnight.">
                  <input id="peak-end" type="time" className={inputCls} value={cfg.peak.peakEnd}
                    onChange={(e) => set('peak.peakEnd', e.target.value)} />
                </Field>
              </div>
            )}

            {cfg.type === 'tou' && (
              <div>
                <div className="space-y-3">
                  {cfg.tou.map((p) => (
                    <div key={p.id} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <Field id={`${p.id}-name`} label="Period name" error={err(`${p.id}-name`)}>
                          <input id={`${p.id}-name`} className={inputCls} value={p.name}
                            onChange={(e) => updateRow('tou', p.id, 'name', e.target.value)} {...aria(`${p.id}-name`, `${p.id}-name`)} />
                        </Field>
                      </div>
                      <div className="sm:col-span-2">
                        <Field id={`${p.id}-start`} label="Start" error={err(`${p.id}-time`)}>
                          <input id={`${p.id}-start`} type="time" className={inputCls} value={p.start}
                            onChange={(e) => updateRow('tou', p.id, 'start', e.target.value)} {...aria(`${p.id}-start`, `${p.id}-time`)} />
                        </Field>
                      </div>
                      <div className="sm:col-span-2">
                        <Field id={`${p.id}-end`} label="End">
                          <input id={`${p.id}-end`} type="time" className={inputCls} value={p.end === '24:00' ? '00:00' : p.end}
                            onChange={(e) => updateRow('tou', p.id, 'end', e.target.value)} />
                        </Field>
                      </div>
                      <div className="sm:col-span-2">
                        <Field id={`${p.id}-rate`} label="Rate" error={err(`${p.id}-rate`)}>
                          <input id={`${p.id}-rate`} type="number" min="0" step="0.01" className={inputCls} value={p.rate}
                            onChange={(e) => updateRow('tou', p.id, 'rate', e.target.value)} {...aria(`${p.id}-rate`, `${p.id}-rate`)} />
                        </Field>
                      </div>
                      <div className="flex items-end justify-between gap-2 sm:col-span-3">
                        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                          <input type="checkbox" className="accent-emerald-700" checked={p.offPeak}
                            onChange={(e) => updateRow('tou', p.id, 'offPeak', e.target.checked)} />
                          Off-peak
                        </label>
                        <button type="button" className={btnCls('danger')} aria-label={`Remove period ${p.name || ''}`}
                          onClick={() => setCfg((c) => ({ ...c, tou: c.tou.filter((x) => x.id !== p.id) }))}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {err('tou') && <p role="alert" className="mt-2 text-sm text-amber-700">{err('tou')}</p>}
                <button type="button" className={`${btnCls('secondary')} mt-3`}
                  onClick={() => setCfg((c) => ({
                    ...c,
                    tou: [...c.tou, { id: `t${uid++}`, name: '', start: '00:00', end: '01:00', rate: '', offPeak: false }],
                  }))}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add period
                </button>
              </div>
            )}

            {cfg.type === 'manual' && (
              <div>
                <div className="space-y-3" role="radiogroup" aria-label="Active manual rate">
                  {cfg.manual.rates.map((r) => (
                    <div key={r.id} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <Field id={`${r.id}-name`} label="Rate name" error={err(`${r.id}-name`)}>
                          <input id={`${r.id}-name`} className={inputCls} value={r.name}
                            onChange={(e) => updateRow('manual', r.id, 'name', e.target.value)} {...aria(`${r.id}-name`, `${r.id}-name`)} />
                        </Field>
                      </div>
                      <div className="sm:col-span-2">
                        <Field id={`${r.id}-rate`} label="Rate" error={err(`${r.id}-rate`)}>
                          <input id={`${r.id}-rate`} type="number" min="0" step="0.01" className={inputCls} value={r.rate}
                            onChange={(e) => updateRow('manual', r.id, 'rate', e.target.value)} {...aria(`${r.id}-rate`, `${r.id}-rate`)} />
                        </Field>
                      </div>
                      <div className="sm:col-span-3">
                        <Field id={`${r.id}-note`} label="Note (optional)">
                          <input id={`${r.id}-note`} className={inputCls} value={r.note}
                            onChange={(e) => updateRow('manual', r.id, 'note', e.target.value)} />
                        </Field>
                      </div>
                      <div className="flex items-end justify-between gap-2 sm:col-span-3">
                        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
                          <input type="radio" name="active-rate" className="accent-emerald-700"
                            checked={cfg.manual.activeId === r.id} onChange={() => set('manual.activeId', r.id)} />
                          Active
                        </label>
                        <button type="button" className={btnCls('danger')} aria-label={`Remove rate ${r.name || ''}`}
                          disabled={cfg.manual.rates.length <= 1}
                          onClick={() => setCfg((c) => {
                            const rates = c.manual.rates.filter((x) => x.id !== r.id);
                            return { ...c, manual: { activeId: c.manual.activeId === r.id ? rates[0].id : c.manual.activeId, rates } };
                          })}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" className={`${btnCls('secondary')} mt-3`}
                  onClick={() => setCfg((c) => ({
                    ...c,
                    manual: { ...c.manual, rates: [...c.manual.rates, { id: `m${uid++}`, name: '', rate: '', note: '' }] },
                  }))}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add rate
                </button>
              </div>
            )}
          </Card>

          <Card title="Off-peak incentive (optional)" subtitle="A per-kWh discount applied to hours marked off-peak. Not available for flat or manual tariffs.">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
              <input type="checkbox" className="accent-emerald-700" checked={cfg.incentive.enabled}
                disabled={cfg.type === 'flat' || cfg.type === 'manual'}
                onChange={(e) => set('incentive.enabled', e.target.checked)} />
              Apply an off-peak discount
            </label>
            {cfg.incentive.enabled && (
              <div className="mt-3 max-w-xs">
                <Field id="discount" label={`Discount per kWh (${cfg.currency})`} error={err('discount')}>
                  <input id="discount" type="number" min="0" step="0.01" className={inputCls} value={cfg.incentive.discount}
                    onChange={(e) => set('incentive.discount', e.target.value)} {...aria('discount', 'discount')} />
                </Field>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="24-hour rate preview" subtitle="Effective rate per kWh by hour of day." actions={<Tag tone="warning">Calculated from demo rates</Tag>}>
            <div className="h-56" role="img" aria-label="Area chart of the effective electricity rate for each hour of the day">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={preview} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="hour" tick={{ fontSize: 11 }} interval={5} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => (v === null ? 'No rate' : `${Number(v).toFixed(2)} ${cfg.currency}/kWh`)} />
                  <Area type="stepAfter" dataKey="rate" stroke="#047857" fill="#a7f3d0" connectNulls={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Status">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Validation</dt>
                <dd>{blocking.length ? <Tag tone="danger">{blocking.length} issue(s)</Tag> : <Tag tone="success">Valid</Tag>}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Unsaved changes</dt>
                <dd>{dirty ? <Tag tone="warning">Yes</Tag> : <Tag>No</Tag>}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Backend sync</dt>
                <dd><Tag>Not connected</Tag></dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}