/* Node check of the shared data layer: store, Member IDs, hashing, booking, double-booking, role checks, scheduler, validation and reliability. Run: npm run verify */
const root = new URL('../src', import.meta.url).href;
const S = await import(`${root}/services/store/chargeSyncStore.js`);
const { validateMember, completenessFindings, reliabilityScore, overallValidationStatus } = await import(`${root}/services/core/validation.js`);
const { summarizeUrgency } = await import(`${root}/services/core/urgency.js`);
const { buildDayTimeline } = await import(`${root}/services/core/slots.js`);
const { memberStats } = await import(`${root}/services/core/memberStats.js`);
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exitCode = 1; } else console.log('ok -', m); };

let st = S.getState();
assert(st.ports.length === 6, '6 ports seeded');
const sch = S.schedulerFor(st);
console.log('building', sch.buildingKw, 'ev', sch.evLoadKw, 'headroom', sch.headroomKw, 'remaining', sch.remainingKw, 'util', sch.utilizationPct);
assert(sch.evLoadKw > 10 && sch.evLoadKw < 16, 'EV load around 14 kW');
console.log(sch.results.map(r => [r.bookingId, r.rank, r.score?.toFixed?.(2), r.assessment.feasibility, r.allocatedKw]));
assert(sch.results.filter(r => r.rank).length >= 5, 'open bookings ranked');

// manager login
const mgr = S.loginManager({ email: 'manager@chargesync.demo', password: 'Manager@123' });
assert(mgr.role === 'manager' && !mgr.passwordHash, 'manager login, no hash exposed');
let threw = false; try { S.loginManager({ email: 'asha.verma@example.com', password: 'Member@123' }); } catch (e) { threw = e.code === 'forbidden'; }
assert(threw, 'member cannot log in as manager');

// register
const acc = S.registerMember({ name: 'Test User', email: 'test.user@gmail.com', password: 'Secret123', confirmPassword: 'Secret123' });
assert(acc.memberId === `CS-${new Date().getFullYear()}-00125`, 'member id CS-YYYY-00125: ' + acc.memberId);
threw = false; try { S.registerMember({ name: 'Dup', email: 'test.user@gmail.com', password: 'Secret123' }); } catch (e) { threw = e.code === 'conflict'; }
assert(threw, 'duplicate email rejected');
threw = false; try { S.registerMember({ name: 'Weak', email: 'w@x.com', password: 'short' }); } catch (e) { threw = !!e.details?.password; }
assert(threw, 'weak password rejected');
const stored = S.getState().accounts.find(a => a.memberId === acc.memberId);
assert(stored.passwordHash && stored.passwordHash !== 'Secret123' && !('password' in stored), 'password stored hashed');

// member login
assert(S.loginMember({ memberId: acc.memberId, email: 'test.user@gmail.com', password: 'Secret123' }).memberId === acc.memberId, 'member login ok');
threw = false; try { S.loginMember({ memberId: 'CS-2026-09999', email: 'test.user@gmail.com', password: 'Secret123' }); } catch (e) { threw = e.code === 'not_found'; }
assert(threw, 'invalid member id error');
threw = false; try { S.loginMember({ memberId: acc.memberId, email: 'test.user@gmail.com', password: 'Wrong1234' }); } catch (e) { threw = e.code === 'unauthenticated'; }
assert(threw, 'wrong password error');

// vehicle + booking
const veh = S.saveVehicle(acc.memberId, { name: 'Tata Punch EV', batteryKwh: 35, maxChargeKw: 7.2, currentSoc: 30 });
const arrival = new Date(Date.now() + 20 * 60000); const departure = new Date(Date.now() + 9 * 3600000);
const slots = S.availableSlotsFor({ arrivalAt: arrival.toISOString(), departureAt: departure.toISOString(), chargerLimitKw: 7.2, energyKwh: 35 * 0.5 });
assert(slots.length > 0, `slots found: ${slots.length}`);
const before = buildDayTimeline(S.getState(), arrival, {}).totals;
const pendingBefore = S.getState().bookings.filter(b => b.status === 'pending').length;
const unreadBefore = S.getState().notifications.filter(n => n.audience === 'manager' && !n.read).length;
const slot = slots[0];
const bk = S.createBooking(acc.memberId, { vehicleId: veh.id, batteryKwh: 35, currentSoc: 30, targetSoc: 80, arrivalAt: arrival.toISOString(), departureAt: departure.toISOString(), chargerLimitKw: 7.2, portId: slot.portId, slotStart: slot.start, slotEnd: slot.end });
assert(bk.status === 'pending' && bk.id.startsWith('BK-'), 'booking created pending ' + bk.id);
const after = buildDayTimeline(S.getState(), arrival, {}).totals;
console.log('slots before/after', before.booked, after.booked, before.available, after.available);
assert(after.booked > before.booked && after.available < before.available, 'booked up / available down');
assert(S.getState().bookings.filter(b => b.status === 'pending').length === pendingBefore + 1, 'pending count +1');
assert(S.getState().notifications.filter(n => n.audience === 'manager' && !n.read).length === unreadBefore + 1, 'manager notified');
threw = false; try { S.createBooking(acc.memberId, { vehicleId: veh.id, batteryKwh: 35, currentSoc: 30, targetSoc: 80, arrivalAt: arrival.toISOString(), departureAt: departure.toISOString(), chargerLimitKw: 7.2, portId: slot.portId, slotStart: slot.start, slotEnd: slot.end }); } catch (e) { threw = e.code === 'conflict'; }
assert(threw, 'double booking prevented');
threw = false; try { S.createBooking(acc.memberId, { vehicleId: veh.id, batteryKwh: 35, currentSoc: 80, targetSoc: 50, arrivalAt: arrival.toISOString(), departureAt: departure.toISOString(), chargerLimitKw: 22, portId: 'CP-03', slotStart: slot.start, slotEnd: slot.end }); } catch (e) { threw = e.details?.targetSoc && e.details?.chargerLimitKw; console.log(e.details); }
assert(threw, 'invalid SOC and charger limit blocked');
// member scoping: cannot cancel other's booking
const other = S.getState().bookings.find(b => b.memberId !== acc.memberId && b.status === 'pending');
threw = false; try { S.cancelBooking(acc.memberId, other.id); } catch (e) { threw = e.code === 'not_found'; }
assert(threw, 'cannot cancel another member booking');
// manager approve -> user sees status
S.reviewBooking(mgr.id, bk.id, { decision: 'approved', note: '' });
assert(S.getState().bookings.find(b => b.id === bk.id).status === 'approved', 'approved');
assert(S.getState().notifications.some(n => n.audience === acc.memberId && n.type === 'booking_approved'), 'member notified of approval');
threw = false; try { S.reviewBooking(stored.id, other.id, { decision: 'approved' }); } catch (e) { threw = e.code === 'forbidden'; }
assert(threw, 'member cannot review');
// start & complete
S.startSession(mgr.id, bk.id);
S.tick(Date.now() + 61000);
const done = S.completeSession(mgr.id, bk.id);
assert(done.source === 'estimated' && done.measuredEnergyKwh === null, 'completed session has estimate, no fake telemetry');
console.log('completed session', done.estimatedEnergyKwh, done.allocatedKw, done.endSoc);

// validation + reliability
st = S.getState();
for (const a of st.accounts.filter(a => a.memberId)) {
  const bookings = st.bookings.filter(b => b.memberId === a.memberId);
  const sessions = st.sessions.filter(s => s.memberId === a.memberId);
  const vehicles = st.vehicles.filter(v => v.memberId === a.memberId);
  const f = [...validateMember({ memberId: a.memberId, bookings, sessions, vehicles, ports: st.ports, config: st.config }), ...completenessFindings(a.memberId, sessions)];
  const rel = reliabilityScore(f, st.resolutions, st.config);
  const u = summarizeUrgency(bookings, st.config);
  const ms = memberStats({ bookings, sessions, findings: f, config: st.config });
  const counts = f.reduce((m, x) => (m[x.status] = (m[x.status] || 0) + 1, m), {});
  console.log(a.memberId, a.name.padEnd(12), 'score', rel.overall, rel.band, 'status', overallValidationStatus(f, st.resolutions), JSON.stringify(counts), 'urg%', u.urgentPct, u.profileCategory, 'kWh', ms.lifetimeEnergyKwh, 'hp', ms.highPowerRequests);
}
const vik = st.accounts.find(a => a.name === 'Vikram Singh');
const vf = validateMember({ memberId: vik.memberId, bookings: st.bookings.filter(b => b.memberId === vik.memberId), sessions: st.sessions.filter(s => s.memberId === vik.memberId), vehicles: st.vehicles.filter(v => v.memberId === vik.memberId), ports: st.ports, config: st.config });
const flagged = vf.find(x => x.status === 'FLAGGED' && x.check === 'E');
const r0 = reliabilityScore(vf, st.resolutions, st.config).overall;
S.resolveFinding(mgr.id, flagged, { outcome: 'verified', note: 'Meter replaced' });
const r1 = reliabilityScore(vf, S.getState().resolutions, st.config).overall;
assert(r1 > r0, `resolving a flag raises score ${r0} -> ${r1}`);
assert(S.getState().audit.some(x => x.action === 'Validation review'), 'audit trail recorded');
