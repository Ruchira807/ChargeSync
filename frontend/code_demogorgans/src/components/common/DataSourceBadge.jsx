import { Activity, CircleSlash, FlaskConical, Server, TrendingUp, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import Badge from './Badge';

const SOURCES = {
  measured: { variant: 'success', Icon: Activity, label: 'Measured' },
  simulated: { variant: 'warning', Icon: FlaskConical, label: 'Simulated' },
  forecast: { variant: 'info', Icon: TrendingUp, label: 'Forecast' },
  backend: { variant: 'neutral', Icon: Server, label: 'Backend-provided' },
  unavailable: { variant: 'neutral', Icon: CircleSlash, label: 'Unavailable' },
};

/** Labels where a value comes from. Icon + text, never colour alone. */
export function DataSourceBadge({ source }) {
  const entry = SOURCES[source] ?? SOURCES.unavailable;
  return (
    <Badge variant={entry.variant}>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <entry.Icon className="h-3 w-3" aria-hidden="true" />
        {entry.label}
      </span>
    </Badge>
  );
}

const FRESHNESS = {
  fresh: { variant: 'success', Icon: CheckCircle2, label: 'Fresh' },
  stale: { variant: 'warning', Icon: Clock, label: 'Stale' },
  unavailable: { variant: 'danger', Icon: AlertTriangle, label: 'Unavailable' },
};

export function FreshnessBadge({ status }) {
  const entry = FRESHNESS[status] ?? FRESHNESS.unavailable;
  return (
    <Badge variant={entry.variant}>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <entry.Icon className="h-3 w-3" aria-hidden="true" />
        {entry.label}
      </span>
    </Badge>
  );
}

export default DataSourceBadge;