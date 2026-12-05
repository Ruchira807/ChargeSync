import {
  Ban,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  Hourglass,
  Lock,
  PauseCircle,
  PowerOff,
  Wrench,
  XCircle,
  AlertTriangle,
  Zap,
  CircleDot,
} from 'lucide-react';
import Badge from './Badge';

/** Status is always icon + text, never colour alone (PRD UI requirement 11). */
function Tag({ variant, Icon, children }) {
  return (
    <Badge variant={variant}>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <Icon className="h-3 w-3" aria-hidden="true" />
        {children}
      </span>
    </Badge>
  );
}

const make = (map, fallback) =>
  function StatusTag({ value }) {
    const entry = map[value] ?? fallback ?? { variant: 'neutral', Icon: HelpCircle, label: String(value) };
    return (
      <Tag variant={entry.variant} Icon={entry.Icon}>
        {entry.label}
      </Tag>
    );
  };

export const FEASIBILITY_LABELS = {
  feasible: 'Feasible',
  at_risk: 'Deadline at risk',
  infeasible: 'Infeasible',
  no_charge_needed: 'No charge needed',
  invalid: 'Invalid request',
  incomplete: 'Incomplete data',
  closed: 'Closed',
};

export const ReviewBadge = make({
  pending: { variant: 'warning', Icon: Clock, label: 'Pending review' },
  approved: { variant: 'success', Icon: CheckCircle2, label: 'Approved' },
  rejected: { variant: 'danger', Icon: XCircle, label: 'Rejected' },
});

export const FeasibilityBadge = make({
  feasible: { variant: 'success', Icon: CheckCircle2, label: FEASIBILITY_LABELS.feasible },
  at_risk: { variant: 'warning', Icon: AlertTriangle, label: FEASIBILITY_LABELS.at_risk },
  infeasible: { variant: 'danger', Icon: XCircle, label: FEASIBILITY_LABELS.infeasible },
  no_charge_needed: { variant: 'neutral', Icon: CircleDot, label: FEASIBILITY_LABELS.no_charge_needed },
  invalid: { variant: 'danger', Icon: XCircle, label: FEASIBILITY_LABELS.invalid },
  incomplete: { variant: 'neutral', Icon: HelpCircle, label: FEASIBILITY_LABELS.incomplete },
  closed: { variant: 'neutral', Icon: Lock, label: FEASIBILITY_LABELS.closed },
});

export const SESSION_STATE_LABELS = {
  charging: 'Charging',
  queued: 'Queued',
  paused: 'Paused',
  target_reached: 'Target reached',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const SessionStateBadge = make({
  charging: { variant: 'info', Icon: Zap, label: SESSION_STATE_LABELS.charging },
  queued: { variant: 'neutral', Icon: Hourglass, label: SESSION_STATE_LABELS.queued },
  paused: { variant: 'warning', Icon: PauseCircle, label: SESSION_STATE_LABELS.paused },
  target_reached: { variant: 'success', Icon: Flag, label: SESSION_STATE_LABELS.target_reached },
  completed: { variant: 'success', Icon: CheckCircle2, label: SESSION_STATE_LABELS.completed },
  cancelled: { variant: 'neutral', Icon: Ban, label: SESSION_STATE_LABELS.cancelled },
});

export const SESSION_RISK_LABELS = {
  ...FEASIBILITY_LABELS,
  target_reached: 'Target reached',
  target_met: 'Target met',
  ended_below_target: 'Ended below target',
};

export const SessionRiskBadge = make({
  feasible: { variant: 'success', Icon: CheckCircle2, label: 'On track' },
  at_risk: { variant: 'warning', Icon: AlertTriangle, label: 'Deadline at risk' },
  infeasible: { variant: 'danger', Icon: XCircle, label: 'Deadline unlikely' },
  target_reached: { variant: 'success', Icon: Flag, label: 'Target reached' },
  target_met: { variant: 'success', Icon: CheckCircle2, label: 'Target met' },
  ended_below_target: { variant: 'warning', Icon: AlertTriangle, label: 'Ended below target' },
  incomplete: { variant: 'neutral', Icon: HelpCircle, label: 'Incomplete data' },
  invalid: { variant: 'danger', Icon: XCircle, label: 'Invalid' },
  no_charge_needed: { variant: 'neutral', Icon: CircleDot, label: 'No charge needed' },
});

export const AVAILABILITY_LABELS = {
  available: 'Available',
  occupied: 'Occupied',
  reserved: 'Reserved',
  maintenance: 'Maintenance',
  offline: 'Offline',
};

export const AvailabilityBadge = make({
  available: { variant: 'success', Icon: CheckCircle2, label: AVAILABILITY_LABELS.available },
  occupied: { variant: 'info', Icon: Zap, label: AVAILABILITY_LABELS.occupied },
  reserved: { variant: 'neutral', Icon: Hourglass, label: AVAILABILITY_LABELS.reserved },
  maintenance: { variant: 'warning', Icon: Wrench, label: AVAILABILITY_LABELS.maintenance },
  offline: { variant: 'danger', Icon: PowerOff, label: AVAILABILITY_LABELS.offline },
});

export const POINT_STATUS_LABELS = { in_service: 'In service', maintenance: 'Maintenance', offline: 'Offline' };

export const PointStatusBadge = make({
  in_service: { variant: 'success', Icon: CheckCircle2, label: POINT_STATUS_LABELS.in_service },
  maintenance: { variant: 'warning', Icon: Wrench, label: POINT_STATUS_LABELS.maintenance },
  offline: { variant: 'danger', Icon: PowerOff, label: POINT_STATUS_LABELS.offline },
});