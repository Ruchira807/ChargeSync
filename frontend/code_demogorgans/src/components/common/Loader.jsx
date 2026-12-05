import { Loader2 } from 'lucide-react';

/**
 * Loading indicator.
 *  variant="bar"      minimal charging/progress bar (default, per PRD)
 *  variant="spinner"  compact spinner for buttons, cards and inline use
 * `fullScreen` centres it over the viewport with a light scrim.
 * Motion is automatically disabled by the prefers-reduced-motion rules in index.css.
 */
export default function Loader({
  variant = 'bar',
  label = 'Loading',
  showLabel = false,
  fullScreen = false,
  className = '',
}) {
  const indicator =
    variant === 'spinner' ? (
      <Loader2 size={24} className="animate-spin text-brand-blue" aria-hidden="true" />
    ) : (
      <div className="charge-loader" aria-hidden="true" />
    );

  const body = (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-2 ${className}`.trim()}
    >
      {indicator}
      {showLabel ? (
        <p className="text-sm text-ink-soft">{label}…</p>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </div>
  );

  if (!fullScreen) return body;

  return (
    <div className="fixed inset-0 z-[45] grid place-items-center bg-canvas/80 backdrop-blur-sm">
      {body}
    </div>
  );
}

/** Placeholder block shown while content loads. Decorative; pair with a <Loader> for screen readers. */
export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-md bg-line ${className}`} aria-hidden="true" />;
}