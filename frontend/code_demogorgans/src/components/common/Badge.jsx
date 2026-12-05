import { CheckCircle2, AlertTriangle, XCircle, Info, Circle } from 'lucide-react';

// Literal class names so Tailwind's scanner keeps them.
const TONES = {
  success: { cls: 'badge-success', Icon: CheckCircle2 },
  warning: { cls: 'badge-warning', Icon: AlertTriangle },
  critical: { cls: 'badge-critical', Icon: XCircle },
  info: { cls: 'badge-info', Icon: Info },
  neutral: { cls: 'badge-neutral', Icon: Circle },
};

/**
 * Generic badge.
 * Status must never rely on colour alone (PRD UI requirement 11):
 * use `showIcon` (or <StatusBadge>) so an icon accompanies the text.
 */
export default function Badge({ tone = 'neutral', icon: CustomIcon, showIcon = false, className = '', children }) {
  const { cls, Icon } = TONES[tone] ?? TONES.neutral;
  const Glyph = CustomIcon ?? (showIcon ? Icon : null);
  return (
    <span className={`badge ${cls} ${className}`.trim()}>
      {Glyph && <Glyph size={12} aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Badge that always includes a tone-matched icon. */
export function StatusBadge({ tone = 'neutral', icon, className, children }) {
  return (
    <Badge tone={tone} icon={icon} showIcon className={className}>
      {children}
    </Badge>
  );
}

const SOURCES = {
  measured: 'Measured',
  simulated: 'Simulated',
  forecast: 'Forecast',
  stale: 'Stale',
  backend: 'Backend engine',
};

/**
 * Data-source label (PRD 8.2): measured, simulated, forecast and stale data
 * must stay visually distinguishable.
 */
export function SourceTag({ kind = 'simulated' }) {
  return <span className={`source-tag source-${kind}`}>{SOURCES[kind] ?? kind}</span>;
}