import { useMemo, useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  PageHeader, Card, Notice, Field, Tag, SourceTag, inputCls, btnCls,
} from '../components/admin/AdminUI';

/* ---------------------------------------------------------------------------
   No operational limit is invented here. Fields that govern physical limits
   start EMPTY. Values entered are demonstration inputs stored only in this
   browser session. Backend-approved values can only come from a backend,
   which is not connected yet, so that panel is read-only and empty.
   --------------------------------------------------------------------------- */

const EMPTY = {
  siteLimitKw: '',
  reserveKw: '',
  warningPct: '',
  chargingEfficiencyPct: '',
  staleAfterSec: '',
  refreshIntervalSec: '',
  schedulerPrimary: 'priority',
  milpEnabled: true,
  fairnessWeighting: true,
  reallocationThresholdKw: '',
  reallocationThresholdPct: '',
  minAllocationMin: '',
  tariffMode: 'tou',
};

const SECTIONS = [
  {
    title: 'Site capacity',
    subtitle: 'Limits used for headroom and warning calculations.',
    fields: [
      { k: 'siteLimitKw', label: 'Safe site power limit', unit: 'kW', min: 0, max: 100000, step: '0.1', required: true, hint: 'Use the value approved by your electrical engineer or utility.' },
      { k: 'reserveKw', label: 'Reserve capacity', unit: 'kW', min: 0, max: 100000, step: '0.1', required: true, hint: 'Kept free of EV allocation. Must be lower than the site limit.' },
      { k: 'warningPct', label: 'Utilization warning level', unit: '%', min: 1, max: 100, step: '1', required: true, hint: 'Feeder utilization above this raises a software warning.' },
    ],
  },
  {
    title: 'Operating parameters',
    subtitle: 'How the dashboard handles incoming data.',
    fields: [
      { k: 'chargingEfficiencyPct', label: 'Charging efficiency', unit: '%', min: 50, max: 100, step: '0.1', required: true, hint: 'Used to convert delivered energy to battery energy in estimates.' },
      { k: 'refreshIntervalSec', label: 'Data refresh interval', unit: 'seconds', min: 5, max: 3600, step: '1', required: true, hint: 'How often the frontend asks the backend for new data.' },
      { k: 'staleAfterSec', label: 'Mark data stale after', unit: 'seconds', min: 5, max: 86400, step: '1', required: true, hint: 'Must be at least the refresh interval.' },
    ],
  },
  {
    title: 'Reallocation',
    subtitle: 'When the scheduler may change an active EV’s power.',
    fields: [
      { k: 'reallocationThresholdKw', label: 'Reallocation threshold (power)', unit: 'kW', min: 0, max: 1000, step: '0.1', required: true, hint: 'Smallest power change worth applying.' },
      { k: 'reallocationThresholdPct', label: 'Reallocation threshold (headroom change)', unit: '%', min: 0, max: 100, step: '1', required: true, hint: 'Headroom change that triggers a review.' },
      { k: 'minAllocationMin', label: 'Minimum allocation duration', unit: 'minutes', min: 1, max: 240, step: '1', required: true, hint: 'An allocation is held at least this long before it changes.' },
    ],
  },
];

const isBlank = (v) => v === '' || v === null || v === undefined;

function validate(s) {
  const e = {};
  SECTIONS.flatMap((x) => x.fields).forEach((f) => {
    const v = s[f.k];
    if (isBlank(v)) { e[f.k] = 'Required before saving.'; return; }
    const n = Number(v);
    if (!Number.isFinite(n)) e[f.k] = 'Enter a number.';
    else if (n < f.min || n > f.max) e[f.k] = `Enter a value from ${f.min} to ${f.max}.`;
  });
  if (!e.siteLimitKw && !e.reserveKw && Number(s.reserveKw) >= Number(s.siteLimitKw))
    e.reserveKw = 'Reserve must be lower than the site limit.';
  if (!e.staleAfterSec && !e.refreshIntervalSec && Number(s.staleAfterSec) < Number(s.refreshIntervalSec))
    e.staleAfterSec = 'Must be at least the refresh interval.';
  return e;
}

export default function Settings() {
  const [values, setValues] = useState(EMPTY);
  const [saved, setSaved] = useState(EMPTY);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const errors = useMemo(() => validate(values), [values]);
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  const set = (k, v) => setValues((s) => ({ ...s, [k]: v }));

  const save = async (ev) => {
    ev.preventDefault();
    setTouched(true);
    setMsg(null);
    if (Object.keys(errors).length) {
      setMsg({ tone: 'danger', text: 'Some settings are missing or invalid. Fix the highlighted fields.' });
      const first = Object.keys(errors)[0];
      document.getElementById(first)?.focus();
      return;
    }
    setSaving(true);
    // Placeholder for a future backend call, e.g. PUT /api/settings (the backend must validate and approve).
    await new Promise((r) => setTimeout(r, 600));
    setSaved(values);
    setSaving(false);
    setMsg({
      tone: 'success',
      text: 'Saved as demo values for this browser session. They are not backend-approved and do not control any scheduling or charging.',
    });
  };

  const reset = () => { setValues(saved); setTouched(false); setMsg(null); };

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Site and scheduling parameters. Demo inputs here are separate from values approved by the backend."
        actions={
          <>
            <button type="button" className={btnCls('secondary')} onClick={reset} disabled={!dirty || saving}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Discard changes
            </button>
            <button type="submit" form="settings-form" className={btnCls()} disabled={!dirty || saving}>
              <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Saving…' : 'Save settings'}
            </button>
          </>
        }
      />

      <Notice tone="warning" title="No operating limits are preset">
        Capacity and scheduling fields start empty on purpose. Enter values your engineers have approved. Anything you
        enter here is a demo value until the backend confirms it.
      </Notice>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <div className="grid gap-4 lg:grid-cols-3">
        <form id="settings-form" onSubmit={save} noValidate className="space-y-4 lg:col-span-2">
          {SECTIONS.map((sec) => (
            <Card key={sec.title} title={sec.title} subtitle={sec.subtitle} actions={<SourceTag kind="demo" />}>
              <div className="grid gap-3 sm:grid-cols-2">
                {sec.fields.map((f) => {
                  const err = touched || !isBlank(values[f.k]) ? errors[f.k] : undefined;
                  return (
                    <Field key={f.k} id={f.k} label={`${f.label} (${f.unit})`} hint={f.hint} error={err}>
                      <input
                        id={f.k}
                        type="number"
                        inputMode="decimal"
                        min={f.min}
                        max={f.max}
                        step={f.step}
                        className={inputCls}
                        value={values[f.k]}
                        required={f.required}
                        placeholder="Not set"
                        onChange={(e) => set(f.k, e.target.value)}
                        aria-invalid={err ? 'true' : 'false'}
                        aria-describedby={err ? `${f.k}-err` : `${f.k}-hint`}
                      />
                    </Field>
                  );
                })}
              </div>
            </Card>
          ))}

          <Card title="Scheduling configuration" subtitle="Preferences sent to the backend scheduler. The frontend does not run any scheduling algorithm." actions={<SourceTag kind="demo" />}>
            <fieldset className="space-y-3">
              <legend className="mb-1 text-sm font-medium text-slate-800">Primary scheduling method</legend>
              <label className="flex gap-2 text-sm text-slate-700">
                <input type="radio" name="primary" className="mt-0.5 accent-emerald-700" checked={values.schedulerPrimary === 'priority'} onChange={() => set('schedulerPrimary', 'priority')} />
                <span><strong className="font-medium text-slate-900">Priority-based scheduler</strong> (primary method)</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="accent-emerald-700" checked={values.milpEnabled} onChange={(e) => set('milpEnabled', e.target.checked)} />
                Allow the MILP optimization layer as a secondary step
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="accent-emerald-700" checked={values.fairnessWeighting} onChange={(e) => set('fairnessWeighting', e.target.checked)} />
                Include waiting-time fairness in priority
              </label>
            </fieldset>
          </Card>

          <Card title="Tariff configuration" subtitle="Which tariff structure the backend should use for cost reporting." actions={<SourceTag kind="demo" />}>
            <div className="max-w-xs">
              <Field id="tariffMode" label="Supported tariff structure">
                <select id="tariffMode" className={inputCls} value={values.tariffMode} onChange={(e) => set('tariffMode', e.target.value)}>
                  <option value="flat">Flat tariff</option>
                  <option value="tou">Time-of-Use</option>
                  <option value="peak">Peak / off-peak</option>
                  <option value="manual">Manual rates</option>
                </select>
              </Field>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Edit rates and periods on <Link to="/tariffs" className="font-medium text-emerald-800 underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Tariff management</Link>.
            </p>
          </Card>
        </form>

        <div className="space-y-4">
          <Card title="Backend-approved settings" actions={<SourceTag kind="backend" />}>
            <p className="text-sm text-slate-600">No backend is connected, so no approved settings are available.</p>
            <dl className="mt-3 space-y-2 text-sm">
              {['Safe site power limit', 'Reserve capacity', 'Charging efficiency', 'Minimum allocation duration'].map((l) => (
                <div key={l} className="flex items-center justify-between gap-2">
                  <dt className="text-slate-600">{l}</dt>
                  <dd><Tag>Not available</Tag></dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              When connected, approved values will appear here as read-only and can be compared with your demo inputs.
            </p>
          </Card>

          <Card title="Status">
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Validation</dt>
                <dd>{Object.keys(errors).length === 0 ? <Tag tone="success">Complete</Tag> : <Tag tone="warning">{Object.keys(errors).length} field(s) need attention</Tag>}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Unsaved changes</dt>
                <dd>{dirty ? <Tag tone="warning">Yes</Tag> : <Tag>No</Tag>}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Applied by backend</dt>
                <dd><Tag>No</Tag></dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}