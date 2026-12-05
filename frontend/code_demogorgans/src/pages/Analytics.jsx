import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import {
  PageHeader, Card, Notice, StatTile, SourceTag, Tag, inputCls, btnCls, downloadCsv,
} from '../components/admin/AdminUI';
import { USE_MOCK } from '../services/api.js';
import { useManagerCtx } from '../layouts/RoleLayouts.jsx';
import { ScenarioBenchmarkPanel } from '../components/manager/BackendControls.jsx';

/* ---------------------------------------------------------------------------
   DEMONSTRATION DATA ONLY. Generated deterministically in the browser so the
   page can be reviewed before backend integration. None of it is measured.
   --------------------------------------------------------------------------- */

const ASSUMPTIONS = {
  currency: 'INR',
  peakRate: 9.5,
  offPeakRate: 6.0,
  coordinatedOffPeakShare: [0.58, 0.72], // share of EV energy in off-peak hours
  baselineOffPeakShare: [0.22, 0.34], // uncoordinated: drivers plug in on arrival
};

const EVS = [
  { id: 'EV-001', w: 1.3 }, { id: 'EV-002', w: 1.0 }, { id: 'EV-003', w: 0.8 }, { id: 'EV-004', w: 1.2 },
  { id: 'EV-005', w: 0.6 }, { id: 'EV-006', w: 1.1 }, { id: 'EV-007', w: 0.9 }, { id: 'EV-008', w: 0.7 },
];

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildDays(n) {
  const rnd = seeded(42);
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(end.getDate() - i);
    const total = 170 + rnd() * 90;
    const [cLo, cHi] = ASSUMPTIONS.coordinatedOffPeakShare;
    const [bLo, bHi] = ASSUMPTIONS.baselineOffPeakShare;
    const cShare = cLo + rnd() * (cHi - cLo);
    const bShare = bLo + rnd() * (bHi - bLo);
    const { peakRate: pr, offPeakRate: or } = ASSUMPTIONS;
    const coordOff = total * cShare;
    const coordPeak = total - coordOff;
    const coordCost = coordOff * or + coordPeak * pr;
    const baseCost = total * bShare * or + total * (1 - bShare) * pr;
    days.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      offPeak: +coordOff.toFixed(1),
      peak: +coordPeak.toFixed(1),
      total: +total.toFixed(1),
      coordCost: +coordCost.toFixed(2),
      baseCost: +baseCost.toFixed(2),
    });
  }
  return days;
}

const PERIODS = [
  { id: 7, label: 'Last 7 days' },
  { id: 14, label: 'Last 14 days' },
  { id: 30, label: 'Last 30 days' },
];

const money = (v) => `${ASSUMPTIONS.currency} ${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

function BackendAnalytics({ view, refresh }) {
  const logs = [...(view.logs || [])].reverse();
  const sessions = view.rawSessions || [];
  const totalDelivered = sessions.reduce((s, x) => s + (x.delivered_energy_kwh || 0), 0);
  const totalRequested = sessions.reduce((s, x) => s + (x.delivered_energy_kwh || 0) + (x.required_energy_kwh || 0), 0);
  const breaches = logs.filter((l) => l.feeder_breach).length;
  const tickSeries = logs.map((l) => ({
    label: new Date(l.tick_time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
    building: +Number(l.building_load_kw).toFixed(2),
    ev: +Number(l.total_ev_load_kw).toFixed(2),
    limit: +Number(l.site_feeder_limit_kw).toFixed(2),
  }));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Simulation Benchmarks"
        description="Live FastAPI telemetry summary and multi-strategy scheduling benchmarks."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Total Energy Delivered" value={totalDelivered.toFixed(2)} unit="kWh" />
        <StatTile label="Total Energy Requested" value={totalRequested.toFixed(2)} unit="kWh" />
        <StatTile label="Executed Ticks" value={logs.length} />
        <StatTile label="Feeder Breaches" value={breaches} note={breaches === 0 ? 'All ticks safe' : 'Overload detected'} />
      </div>
      {tickSeries.length > 0 && (
        <Card title="Building vs EV Load Across Executed Ticks" subtitle="From GET /api/v1/schedule/logs" actions={<SourceTag kind="backend" />}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tickSeries} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" kW" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="building" name="Building kW" stackId="load" fill="#64748b" />
                <Bar dataKey="ev" name="EV Load kW" stackId="load" fill="#059669" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
      <ScenarioBenchmarkPanel onLoadedToLive={refresh} />
    </div>
  );
}

export default function Analytics() {
  const mgrCtx = useManagerCtx();
  const [period, setPeriod] = useState(30);
  const [scope, setScope] = useState('all');

  const days = useMemo(() => buildDays(period), [period]);

  const totals = useMemo(() => {
    const t = days.reduce(
      (a, d) => ({
        kwh: a.kwh + d.total, off: a.off + d.offPeak, peak: a.peak + d.peak,
        cost: a.cost + d.coordCost, base: a.base + d.baseCost,
      }),
      { kwh: 0, off: 0, peak: 0, cost: 0, base: 0 },
    );
    return { ...t, saving: t.base - t.cost, pct: t.base ? ((t.base - t.cost) / t.base) * 100 : 0 };
  }, [days]);

  const perEv = useMemo(() => {
    const wsum = EVS.reduce((s, e) => s + e.w, 0);
    return EVS.map((e) => ({
      id: e.id,
      kwh: (totals.kwh * e.w) / wsum,
      cost: (totals.cost * e.w) / wsum,
      saving: (totals.saving * e.w) / wsum,
    }));
  }, [totals]);

  if (!USE_MOCK && mgrCtx?.view?.isBackend) {
    return <BackendAnalytics view={mgrCtx.view} refresh={mgrCtx.refresh} />;
  }

  const visibleEv = scope === 'all' ? perEv : perEv.filter((e) => e.id === scope);
  const range = `${days[0].date} to ${days.at(-1).date}`;

  const exportReport = () => {
    downloadCsv(`chargesync-demo-report-${days[0].date}_${days.at(-1).date}.csv`, [
      ['DEMONSTRATION DATA – not measured'],
      ['Reporting period', range],
      ['Date', 'Off-peak kWh', 'Peak kWh', 'Total kWh', `Coordinated cost (${ASSUMPTIONS.currency})`, `Baseline cost (${ASSUMPTIONS.currency})`],
      ...days.map((d) => [d.date, d.offPeak, d.peak, d.total, d.coordCost, d.baseCost]),
    ]);
  };

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="Energy use, cost and estimated savings for EV charging across the facility."
        actions={
          <>
            <label className="sr-only" htmlFor="period">Reporting period</label>
            <select id="period" className={`${inputCls} w-auto`} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
              {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <button type="button" className={btnCls('secondary')} onClick={exportReport}>
              <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
            </button>
          </>
        }
      />

      <Notice tone="warning" title="Simulated demonstration data">
        Figures below are generated in the browser for layout review. They are not meter readings and
        must not be used for billing or reporting until a backend supplies measured values.
      </Notice>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span>Reporting period: <strong className="text-slate-900">{range}</strong></span>
        <SourceTag kind="simulated" />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Total energy delivered" value={totals.kwh.toFixed(0)} unit="kWh" />
        <StatTile label="Charging cost (coordinated)" value={money(totals.cost)} />
        <StatTile label="Baseline cost (uncoordinated)" value={money(totals.base)} />
        <StatTile label="Estimated savings" value={money(totals.saving)} note={`${totals.pct.toFixed(1)}% vs baseline`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Historical consumption" subtitle="Daily EV energy, split by tariff window (kWh)">
          <div className="h-64" role="img" aria-label="Stacked bar chart of daily peak and off-peak EV energy">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={days} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="offPeak" name="Off-peak kWh" stackId="a" fill="#059669" />
                <Bar dataKey="peak" name="Peak kWh" stackId="a" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Coordinated vs uncoordinated cost" subtitle={`Daily cost (${ASSUMPTIONS.currency})`}>
          <div className="h-64" role="img" aria-label="Line chart comparing daily coordinated and baseline cost">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={days} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="coordCost" name="Coordinated" stroke="#047857" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="baseCost" name="Baseline (assumed)" stroke="#64748b" strokeDasharray="5 4" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Peak vs off-peak comparison">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Energy and cost split between peak and off-peak windows</caption>
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th scope="col" className="py-2 pr-3 font-medium">Window</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Energy (kWh)</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Share</th>
                  <th scope="col" className="py-2 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { n: 'Off-peak', kwh: totals.off, rate: ASSUMPTIONS.offPeakRate },
                  { n: 'Peak', kwh: totals.peak, rate: ASSUMPTIONS.peakRate },
                ].map((r) => (
                  <tr key={r.n} className="border-b border-slate-100">
                    <th scope="row" className="py-2 pr-3 text-left font-medium text-slate-800">{r.n}</th>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.kwh.toFixed(0)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{((r.kwh / totals.kwh) * 100).toFixed(0)}%</td>
                    <td className="py-2 text-right tabular-nums">{money(r.kwh * r.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card
          title="Cost per EV"
          subtitle="EV identifiers only; resident details are not shown on this report."
          actions={
            <>
              <label className="sr-only" htmlFor="ev-scope">Filter by EV</label>
              <select id="ev-scope" className={`${inputCls} w-auto py-1`} value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="all">All EVs</option>
                {EVS.map((e) => <option key={e.id} value={e.id}>{e.id}</option>)}
              </select>
            </>
          }
        >
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Energy, cost and estimated savings for each EV</caption>
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th scope="col" className="py-2 pr-3 font-medium">EV</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">kWh</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Cost</th>
                  <th scope="col" className="py-2 text-right font-medium">Est. saving</th>
                </tr>
              </thead>
              <tbody>
                {visibleEv.map((e) => (
                  <tr key={e.id} className="border-b border-slate-100">
                    <th scope="row" className="py-2 pr-3 text-left font-medium text-slate-800">{e.id}</th>
                    <td className="py-2 pr-3 text-right tabular-nums">{e.kwh.toFixed(1)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(e.cost)}</td>
                    <td className="py-2 text-right tabular-nums">{money(e.saving)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="Facility-wide report: basis and assumptions" className="mt-4">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>
            <strong>Reporting period:</strong> {range} ({period} days), based on the browser’s local calendar date.
          </li>
          <li>
            <strong>Rates used:</strong> peak {ASSUMPTIONS.peakRate} and off-peak {ASSUMPTIONS.offPeakRate} {ASSUMPTIONS.currency}/kWh. These are
            demo values and are not yet linked to the Tariff management page.
          </li>
          <li>
            <strong>Coordinated case:</strong> assumed {Math.round(ASSUMPTIONS.coordinatedOffPeakShare[0] * 100)}–
            {Math.round(ASSUMPTIONS.coordinatedOffPeakShare[1] * 100)}% of EV energy delivered in off-peak hours.
          </li>
          <li>
            <strong>Uncoordinated baseline:</strong> assumed {Math.round(ASSUMPTIONS.baselineOffPeakShare[0] * 100)}–
            {Math.round(ASSUMPTIONS.baselineOffPeakShare[1] * 100)}% off-peak share, with the same total energy delivered.
          </li>
          <li>
            <strong>Estimated savings</strong> are the baseline cost minus the coordinated cost. They are an estimate against an assumed
            baseline, not a measured outcome.
          </li>
        </ul>
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <Tag tone="warning">Demo</Tag> Replace with backend reports when available.
        </p>
      </Card>
    </div>
  );
}