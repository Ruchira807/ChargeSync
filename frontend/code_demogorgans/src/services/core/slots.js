/* ==========================================================================
   Charging-slot logic: available slots for a booking, double-booking checks
   and the per-day timeline used by "Today's Charging Schedule".
   A slot is a reserved interval on one port. Reserving a slot does NOT
   guarantee power: allocation is decided by the scheduler when charging runs.
   ========================================================================== */

const MIN = 60000;
const HOUR = 3600000;

/** Booking statuses that hold a port reservation. */
export const RESERVING_STATUSES = ['pending', 'approved', 'active'];

export const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

export function ceilTo(ms, stepMin) {
  const step = stepMin * MIN;
  return Math.ceil(ms / step) * step;
}

/** True when the port already has a reservation that overlaps [start, end). */
export function isPortBusy(bookings, portId, start, end, ignoreBookingId = null) {
  return bookings.some(
    (b) =>
      b.portId === portId &&
      b.id !== ignoreBookingId &&
      RESERVING_STATUSES.includes(b.status) &&
      overlaps(start, end, new Date(b.slotStart).getTime(), new Date(b.slotEnd).getTime()),
  );
}

/** Estimated charging hours at a given power with the configured efficiency. */
export function chargingHours(energyKwh, powerKw, efficiency) {
  if (!(energyKwh > 0) || !(powerKw > 0)) return 0;
  return energyKwh / (powerKw * efficiency);
}

/**
 * Compatible available slots between arrival and departure.
 * Each slot: { portId, portLabel, start, end, maxKw, partial }
 *   maxKw   = lower of the port rating and the requested charger limit
 *   partial = the window is shorter than the time the charge needs
 */
export function findAvailableSlots(state, { arrivalAt, departureAt, chargerLimitKw, energyKwh, now = Date.now(), ignoreBookingId = null, maxPerPort = 3, maxTotal = 18 }) {
  const { config } = state;
  const step = config.slotStepMinutes;
  const arrival = new Date(arrivalAt).getTime();
  const departure = new Date(departureAt).getTime();
  if (!Number.isFinite(arrival) || !Number.isFinite(departure) || departure <= arrival) return [];
  const earliest = ceilTo(Math.max(arrival, now), step);
  if (earliest >= departure) return [];

  const slots = [];
  state.ports
    .filter((p) => p.status !== 'fault')
    .forEach((port) => {
      const maxKw = Math.min(port.maxPowerKw, Number(chargerLimitKw) || 0);
      if (!(maxKw > 0)) return;
      const needMs = ceilTo(chargingHours(energyKwh, maxKw, config.efficiency) * HOUR, step) || step * MIN;
      const windowMs = departure - earliest;
      const lengthMs = Math.min(needMs, windowMs, config.maxBookingHours * HOUR);
      const partial = needMs > lengthMs;
      let found = 0;
      for (let start = earliest; start + lengthMs <= departure && found < maxPerPort; start += step * MIN) {
        const end = start + lengthMs;
        if (!isPortBusy(state.bookings, port.id, start, end, ignoreBookingId)) {
          slots.push({ portId: port.id, portLabel: port.label, connector: port.connector, start: new Date(start).toISOString(), end: new Date(end).toISOString(), maxKw, partial });
          found += 1;
          if (partial) break; // only one "whole window" option per port
        }
      }
    });

  slots.sort((a, b) => new Date(a.start) - new Date(b.start) || b.maxKw - a.maxKw);
  return slots.slice(0, maxTotal);
}

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function dateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Hour-by-hour grid for one day.
 * cell.state: available | booked | unavailable | past
 */
export function buildDayTimeline(state, day, { now = Date.now(), scheduler, buildingKw } = {}) {
  const dayStart = startOfDay(day).getTime();
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const memberName = new Map(state.accounts.filter((a) => a.memberId).map((a) => [a.memberId, a.name]));

  const rows = state.ports.map((port) => {
    const cells = hours.map((h) => {
      const start = dayStart + h * HOUR;
      const end = start + HOUR;
      const booking = state.bookings.find(
        (b) => b.portId === port.id && RESERVING_STATUSES.concat(['completed']).includes(b.status) &&
          overlaps(start, end, new Date(b.slotStart).getTime(), new Date(b.slotEnd).getTime()),
      );
      let cellState = 'available';
      if (port.status === 'fault') cellState = 'unavailable';
      else if (booking) cellState = 'booked';
      else if (end <= now) cellState = 'past';
      const alloc = booking ? scheduler?.byBooking?.get(booking.id) : null;
      return {
        hour: h,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        state: cellState,
        booking: booking
          ? {
              id: booking.id,
              memberId: booking.memberId,
              memberName: memberName.get(booking.memberId) || booking.name,
              vehicleId: booking.vehicleId,
              status: booking.status,
              slotStart: booking.slotStart,
              slotEnd: booking.slotEnd,
              allocatedKw: alloc?.allocatedKw ?? null,
            }
          : null,
      };
    });
    return { port, cells };
  });

  const all = rows.flatMap((r) => r.cells);
  const total = all.length;
  const booked = all.filter((c) => c.state === 'booked').length;
  const unavailable = all.filter((c) => c.state === 'unavailable').length;
  const past = all.filter((c) => c.state === 'past').length;
  const available = all.filter((c) => c.state === 'available').length;

  // Remaining charging capacity: free port-hours from now on, each capped by the
  // port rating, and in total by the site EV headroom over the same hours.
  const freeFuture = all.filter((c) => c.state === 'available' && new Date(c.end).getTime() > now);
  const portKw = new Map(state.ports.map((p) => [p.id, p.maxPowerKw]));
  let portEnergy = 0;
  rows.forEach((r) => r.cells.forEach((c) => {
    if (c.state === 'available' && new Date(c.end).getTime() > now) portEnergy += portKw.get(r.port.id);
  }));
  const futureHours = Math.max(0, Math.min(24, (dayStart + 24 * HOUR - Math.max(now, dayStart)) / HOUR));
  const headroom = scheduler ? scheduler.headroomKw : Math.max(0, state.config.siteLimitKw - (buildingKw ?? 0) - state.config.reserveKw);
  const siteEnergy = headroom * futureHours;
  const remainingKwh = Math.round(Math.min(portEnergy, siteEnergy) * 10) / 10;

  const bookingsForDay = state.bookings
    .filter((b) => overlaps(dayStart, dayStart + 24 * HOUR, new Date(b.slotStart).getTime(), new Date(b.slotEnd).getTime()))
    .sort((a, b) => new Date(a.slotStart) - new Date(b.slotStart));

  return { dayStart: new Date(dayStart).toISOString(), hours, rows, totals: { total, booked, available, unavailable, past, freeFutureSlots: freeFuture.length, remainingKwh }, bookings: bookingsForDay };
}
