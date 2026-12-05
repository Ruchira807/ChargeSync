import { useMemo } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { BookingStatus, fmtTime, kw, kwh } from '../cs/ui.jsx';
import { dateKey, startOfDay } from '../../services/core/slots.js';

const HOUR = 3600000;

export function DateNav({ day, onChange }) {
  const shift = (n) => onChange(new Date(startOfDay(day).getTime() + n * 24 * HOUR));
  const isToday = dateKey(day) === dateKey(new Date());
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-secondary btn-icon btn-sm" onClick={() => shift(-1)} aria-label="Previous day"><ChevronLeft size={16} aria-hidden="true" /></button>
      <label className="relative">
        <span className="sr-only">Choose date</span>
        <CalendarDays size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input type="date" className="input !min-h-8 !py-1 pl-8 text-sm" value={dateKey(day)} onChange={(e) => e.target.value && onChange(new Date(`${e.target.value}T00:00`))} />
      </label>
      <button type="button" className="btn btn-secondary btn-icon btn-sm" onClick={() => shift(1)} aria-label="Next day"><ChevronRight size={16} aria-hidden="true" /></button>
      {!isToday && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(new Date())}>Today</button>}
    </div>
  );
}

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-3 text-xs text-ink-soft" aria-label="Legend">
      <li className="flex items-center gap-1.5"><span className="dot dot-available" aria-hidden="true" />Available</li>
      <li className="flex items-center gap-1.5"><span className="dot dot-booked" aria-hidden="true" />Booked</li>
      <li className="flex items-center gap-1.5"><span className="dot dot-fault" aria-hidden="true" />Unavailable</li>
      <li className="flex items-center gap-1.5"><span className="dot dot-past" aria-hidden="true" />Past</li>
    </ul>
  );
}

/** Port × hour grid. Clicking a booked cell calls onSelectBooking. */
export function TimelineGrid({ timeline, onSelectBooking }) {
  const nowHour = new Date().getHours();
  const isToday = dateKey(timeline.dayStart) === dateKey(new Date());
  return (
    <div className="table-scroll pb-2">
      <div className="min-w-[60rem]" role="grid" aria-label="Charging slots by port and hour">
        <div className="grid grid-cols-[5.5rem_repeat(24,minmax(0,1fr))] gap-1 pb-1" role="row">
          <span role="columnheader" className="text-[0.6875rem] font-semibold uppercase text-ink-muted">Port</span>
          {timeline.hours.map((h) => (
            <span key={h} role="columnheader" className={`text-center text-[0.6875rem] font-semibold tabular ${isToday && h === nowHour ? 'text-brand-forest' : 'text-ink-muted'}`}>{String(h).padStart(2, '0')}</span>
          ))}
        </div>
        {timeline.rows.map(({ port, cells }) => (
          <div key={port.id} className="grid grid-cols-[5.5rem_repeat(24,minmax(0,1fr))] gap-1 py-0.5" role="row">
            <span role="rowheader" className="flex flex-col justify-center text-xs">
              <span className="font-mono font-bold">{port.id}</span>
              <span className="text-[0.6875rem] text-ink-muted">{kw(port.maxPowerKw)}</span>
            </span>
            {cells.map((c) => {
              const label = c.state === 'booked'
                ? `${port.id} ${fmtTime(c.start)}–${fmtTime(c.end)}: booked by ${c.booking.memberId} (${c.booking.status})${c.booking.allocatedKw != null ? `, ${c.booking.allocatedKw} kW allocated` : ''}`
                : `${port.id} ${fmtTime(c.start)}–${fmtTime(c.end)}: ${c.state === 'unavailable' ? 'unavailable (port fault)' : c.state}`;
              const now = isToday && c.hour === nowHour ? 'slot-now' : '';
              return c.state === 'booked' ? (
                <button key={c.hour} type="button" role="gridcell" title={label} aria-label={label} className={`slot-cell slot-booked ${now}`} onClick={() => onSelectBooking?.(c.booking.id)}>
                  {c.booking.memberId.slice(-3)}
                </button>
              ) : (
                <span key={c.hour} role="gridcell" title={label} aria-label={label} className={`slot-cell slot-${c.state} ${now}`}>
                  {c.state === 'unavailable' ? '×' : ''}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Contiguous free ranges per port (future only) — the "Available time slots" list. */
export function useFreeRanges(timeline) {
  return useMemo(() => {
    const out = [];
    timeline.rows.forEach(({ port, cells }) => {
      let run = null;
      cells.forEach((c, i) => {
        const free = c.state === 'available' && new Date(c.end).getTime() > Date.now();
        if (free && !run) run = { portId: port.id, maxKw: port.maxPowerKw, start: c.start, end: c.end };
        else if (free && run) run.end = c.end;
        if ((!free || i === cells.length - 1) && run) {
          out.push(run);
          run = null;
        }
      });
    });
    return out.sort((a, b) => new Date(a.start) - new Date(b.start) || a.portId.localeCompare(b.portId));
  }, [timeline]);
}

export function SlotLists({ timeline, view, onSelectBooking }) {
  const free = useFreeRanges(timeline);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-lg border border-line">
        <p className="flex items-center gap-2 border-b border-line bg-success-tint/60 px-3 py-2 text-sm font-semibold text-success-ink"><span className="dot dot-available" aria-hidden="true" /> Available time slots ({free.length})</p>
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {free.map((r) => (
            <li key={`${r.portId}-${r.start}`} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span><span className="font-mono font-semibold">{r.portId}</span> · {fmtTime(r.start)} – {fmtTime(r.end)}</span>
              <span className="text-xs text-ink-muted">up to {kw(r.maxKw)}</span>
            </li>
          ))}
          {!free.length && <li className="px-3 py-6 text-center text-sm text-ink-muted">No free slots left on this date.</li>}
        </ul>
      </div>
      <div className="rounded-lg border border-line">
        <p className="flex items-center gap-2 border-b border-line bg-booked-tint/60 px-3 py-2 text-sm font-semibold text-booked"><span className="dot dot-booked" aria-hidden="true" /> Booked time slots ({timeline.bookings.filter((b) => !['cancelled', 'rejected', 'expired'].includes(b.status)).length})</p>
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {timeline.bookings.filter((b) => !['cancelled', 'rejected', 'expired'].includes(b.status)).map((b) => {
            const r = view.scheduler.byBooking.get(b.id);
            return (
              <li key={b.id}>
                <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-brand-blue-tint/50" onClick={() => onSelectBooking?.(b.id)}>
                  <span>
                    <span className="font-mono font-semibold">{b.portId}</span> · {fmtTime(b.slotStart)} – {fmtTime(b.slotEnd)}
                    <span className="block text-xs text-ink-muted">{b.memberId} · {b.vehicleId} · {b.id} · {kwh((b.batteryKwh * (b.targetSoc - b.currentSoc)) / 100)} requested</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <BookingStatus status={b.status} />
                    <span className="text-xs text-ink-muted">{r?.allocatedKw != null ? `${kw(r.allocatedKw)} allocated` : 'Power at slot start'}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!timeline.bookings.length && <li className="px-3 py-6 text-center text-sm text-ink-muted">No bookings on this date.</li>}
        </ul>
      </div>
    </div>
  );
}
