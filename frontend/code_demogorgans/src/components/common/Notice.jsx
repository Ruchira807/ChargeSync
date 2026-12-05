import { AlertTriangle, CheckCircle2, Info, XCircle, X } from 'lucide-react';

const TONES = {
  info: { cls: 'border-emerald-200 bg-emerald-50 text-[#11261F]', Icon: Info, icon: 'text-[#059669]' },
  success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', Icon: CheckCircle2, icon: 'text-[#10B981]' },
  warning: { cls: 'border-amber-200 bg-amber-50 text-amber-900', Icon: AlertTriangle, icon: 'text-[#D97706]' },
  danger: { cls: 'border-red-200 bg-red-50 text-red-900', Icon: XCircle, icon: 'text-[#EF4444]' },
};

/** Inline message. Uses role="alert" for errors and role="status" otherwise. */
export function Notice({ tone = 'info', title, children, onDismiss, className = '' }) {
  const { cls, Icon, icon } = TONES[tone] ?? TONES.info;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm ${cls} ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="rounded p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Data-source disclosure required by PRD 8.2: demo data must never look like live measurements. */
export function DemoDataNotice({ children }) {
  return (
    <Notice tone="info" title="Demonstration data (simulated)">
      Records come from a local mock service, not from the site or a backend. {children}
      This interface only displays and records software state; it does not control chargers.
    </Notice>
  );
}

export default Notice;