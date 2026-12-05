import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';

/**
 * ChargeSync logo: electric-bolt mark + wordmark.
 * `compact` shows only the mark (used by the collapsed sidebar).
 */
export default function Brand({ to = '/', compact = false, label = 'ChargeSync home', className = '' }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`inline-flex items-center gap-2 font-bold text-ink no-underline ${className}`.trim()}
    >
      <span className="brand-mark" aria-hidden="true">
        <Zap size={18} strokeWidth={2.5} />
      </span>
      {!compact && <span className="text-lg tracking-tight">ChargeSync</span>}
    </Link>
  );
}