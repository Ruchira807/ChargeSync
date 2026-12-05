import { Inbox } from 'lucide-react';

/**
 * Consistent "nothing here" block for tables, lists, search results and filters.
 * `action` accepts any node, typically a <Button>.
 */
export default function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
  as: Heading = 'h3',
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center text-center ${
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12'
      } ${className}`.trim()}
    >
      <span
        className={`grid place-items-center rounded-full bg-brand-blue-tint text-brand-blue-ink ${
          compact ? 'h-9 w-9' : 'h-12 w-12'
        }`}
        aria-hidden="true"
      >
        <Icon size={compact ? 18 : 24} />
      </span>
      <div className="max-w-sm">
        <Heading className={compact ? 'text-sm font-semibold' : 'text-base font-semibold'}>
          {title}
        </Heading>
        {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}