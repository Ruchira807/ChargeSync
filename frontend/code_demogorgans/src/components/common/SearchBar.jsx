import { forwardRef, useId, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';

/**
 * Reusable search input.
 *  - Works controlled (`value` + `onChange(value)`) or uncontrolled.
 *  - Clear button appears when there is text.
 *  - Extra props (role, aria-*, onKeyDown, onFocus ...) go to the <input>,
 *    so it can act as a combobox (see Navbar global search).
 */
const SearchBar = forwardRef(function SearchBar(
  {
    value,
    onChange,
    onClear,
    onSubmit,
    placeholder = 'Search…',
    label = 'Search',
    loading = false,
    size = 'md',
    className = '',
    ...inputProps
  },
  ref
) {
  const id = useId();
  const [inner, setInner] = useState('');
  const controlled = value !== undefined;
  const current = controlled ? value : inner;

  const handleChange = (e) => {
    if (!controlled) setInner(e.target.value);
    onChange?.(e.target.value);
  };

  const handleClear = () => {
    if (!controlled) setInner('');
    onChange?.('');
    onClear?.();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit?.(current);
  };

  return (
    <form role="search" onSubmit={handleSubmit} className={`relative w-full ${className}`.trim()}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-muted">
        {loading ? (
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        ) : (
          <Search size={16} aria-hidden="true" />
        )}
      </span>
      <input
        ref={ref}
        id={id}
        type="search"
        value={current}
        onChange={handleChange}
        placeholder={placeholder}
        className={`input pl-9 ${current ? 'pr-9' : ''} ${size === 'sm' ? '!min-h-9 text-sm' : ''}`.trim()}
        {...inputProps}
      />
      {current && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </form>
  );
});

export default SearchBar;