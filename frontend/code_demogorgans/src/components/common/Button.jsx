import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

// Literal class names so Tailwind's scanner keeps them.
const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
};

const SIZES = {
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg',
};

/**
 * Reusable button.
 *  - Renders a <button>, a react-router <Link> (`to`) or an <a> (`href`).
 *  - `loading` shows a spinner, disables interaction and sets aria-busy.
 *  - `iconOnly` makes a square button; an aria-label is required.
 */
const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    iconOnly = false,
    fullWidth = false,
    to,
    href,
    type = 'button',
    className = '',
    children,
    onClick,
    ...rest
  },
  ref
) {
  const inactive = disabled || loading;
  const iconSize = iconOnly ? 18 : size === 'lg' ? 20 : 16;

  if (
    import.meta.env.DEV &&
    iconOnly &&
    !rest['aria-label'] &&
    !rest['aria-labelledby']
  ) {
    // eslint-disable-next-line no-console
    console.warn('Button: icon-only buttons need an aria-label.');
  }

  const classes = [
    'btn',
    VARIANTS[variant] ?? VARIANTS.primary,
    SIZES[size] ?? '',
    iconOnly ? 'btn-icon' : '',
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {loading ? (
        <Loader2 size={iconSize} className="animate-spin" aria-hidden="true" />
      ) : (
        LeftIcon && <LeftIcon size={iconSize} aria-hidden="true" />
      )}
      {children}
      {!loading && RightIcon && <RightIcon size={iconSize} aria-hidden="true" />}
    </>
  );

  const handleClick = (event) => {
    if (inactive) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  const sharedProps = {
    className: classes,
    onClick: handleClick,
    'aria-busy': loading || undefined,
    ...rest,
  };

  if (to) {
    return (
      <Link
        ref={ref}
        to={to}
        aria-disabled={inactive || undefined}
        tabIndex={inactive ? -1 : undefined}
        {...sharedProps}
      >
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        ref={ref}
        href={href}
        aria-disabled={inactive || undefined}
        tabIndex={inactive ? -1 : undefined}
        {...sharedProps}
      >
        {content}
      </a>
    );
  }

  return (
    <button ref={ref} type={type} disabled={inactive} {...sharedProps}>
      {content}
    </button>
  );
});

export default Button;