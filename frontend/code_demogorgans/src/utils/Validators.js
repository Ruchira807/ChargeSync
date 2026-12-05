/* Client-side validation for fast feedback only.
   The backend must repeat every check; never rely on these for security or safety. */

export const isBlank = (v) => v === null || v === undefined || String(v).trim() === '';

export function validateRequired(value, label = 'This field') {
  return isBlank(value) ? `${label} is required.` : null;
}

export function validateEmail(value) {
  if (isBlank(value)) return 'Email is required.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim()) ? null : 'Enter a valid email address.';
}

/* State of charge: whole number from 0 to 100. */
export function validateSoc(value, label = 'State of charge') {
  if (isBlank(value)) return `${label} is required.`;
  const n = Number(value);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (!Number.isInteger(n)) return `${label} must be a whole number.`;
  if (n < 0 || n > 100) return `${label} must be between 0 and 100.`;
  return null;
}

export function validateDeparture(value, now = Date.now()) {
  if (isBlank(value)) return 'Departure time is required.';
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return 'Enter a valid date and time.';
  if (t <= now) return 'Departure time must be in the future.';
  return null;
}

/* Returns { errors, valid }. Keys: currentSoc, targetSoc, departureAt. */
export function validateChargingRequest({ currentSoc, targetSoc, departureAt }, now = Date.now()) {
  const errors = {};
  const cur = validateSoc(currentSoc, 'Current charge');
  const tgt = validateSoc(targetSoc, 'Target charge');
  const dep = validateDeparture(departureAt, now);
  if (cur) errors.currentSoc = cur;
  if (tgt) errors.targetSoc = tgt;
  if (!cur && !tgt && Number(targetSoc) <= Number(currentSoc)) {
    errors.targetSoc = 'Target charge must be higher than current charge.';
  }
  if (dep) errors.departureAt = dep;
  return { errors, valid: Object.keys(errors).length === 0 };
}

export function validatePositiveNumber(value, label = 'Value') {
  if (isBlank(value)) return `${label} is required.`;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return `${label} must be greater than 0.`;
  return null;
}