export const inputClass =
  'block w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#11261F] placeholder:text-slate-400 shadow-sm transition-colors ' +
  'focus:outline-none focus-visible:border-[#059669] focus-visible:ring-2 focus-visible:ring-[#059669]/40 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

const borderFor = (error) => (error ? 'border-red-400' : 'border-slate-300');
const describedBy = (id, error, hint) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export function FormField({ id, label, error, hint, required, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-[#11261F]">
        {label}
        {required && (
          <span className="text-[#EF4444]" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-[#D63A4C]">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({ id, label, error, hint, required, className = '', ...props }) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required}>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-required={required || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={`${inputClass} ${borderFor(error)} ${className}`}
        {...props}
      />
    </FormField>
  );
}

export function SelectField({ id, label, error, hint, required, options, placeholder, className = '', ...props }) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required}>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-required={required || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={`${inputClass} ${borderFor(error)} ${className}`}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}

export function TextAreaField({ id, label, error, hint, required, rows = 3, className = '', ...props }) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-required={required || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={`${inputClass} ${borderFor(error)} ${className}`}
        {...props}
      />
    </FormField>
  );
}