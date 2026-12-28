import {
  CheckCircle2,
  Clock,
  XCircle,
  FileEdit,
  Send,
  Eye,
  Ban,
  FlaskConical,
  AlertTriangle,
} from 'lucide-react';

interface StatusTextProps {
  status: string;
}

const STATUS_META: Record<
  string,
  { label: string; colorClass: string; icon: typeof CheckCircle2 }
> = {
  approved: { label: 'Approved', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  pending: { label: 'Pending', colorClass: 'text-amber-700', icon: Clock },
  rejected: { label: 'Rejected', colorClass: 'text-red-700', icon: XCircle },
  draft: { label: 'Draft', colorClass: 'text-slate-600', icon: FileEdit },
  opted_in: { label: 'Opted In', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  opted_out: { label: 'Opted Out', colorClass: 'text-red-700', icon: Ban },
  queued: { label: 'Queued', colorClass: 'text-amber-700', icon: Clock },
  sending: { label: 'Sending', colorClass: 'text-blue-700', icon: Send },
  sent: { label: 'Sent', colorClass: 'text-blue-700', icon: Send },
  delivered: { label: 'Delivered', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  read: { label: 'Read', colorClass: 'text-violet-700', icon: Eye },
  failed: { label: 'Failed', colorClass: 'text-red-700', icon: XCircle },
  completed: { label: 'Completed', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  demo_completed: { label: 'Demo Completed', colorClass: 'text-violet-700', icon: FlaskConical },
  demo_simulated: { label: 'Demo Simulated', colorClass: 'text-violet-700', icon: FlaskConical },
  skipped_opt_out: { label: 'Skipped (No Opt-in)', colorClass: 'text-amber-700', icon: Ban },
  invalid: { label: 'Invalid Number', colorClass: 'text-red-700', icon: AlertTriangle },
  webhook_received: { label: 'Webhook', colorClass: 'text-blue-700', icon: CheckCircle2 },
  retry: { label: 'Retry', colorClass: 'text-amber-700', icon: Clock },
  connected: { label: 'Connected', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  disconnected: { label: 'Disconnected', colorClass: 'text-slate-600', icon: XCircle },
  demo: { label: 'Demo Mode', colorClass: 'text-violet-700', icon: FlaskConical },
  error: { label: 'Connection Error', colorClass: 'text-red-700', icon: XCircle },
};

export function StatusText({ status }: StatusTextProps) {
  const meta = STATUS_META[status] || {
    label: status.replace(/_/g, ' '),
    colorClass: 'text-slate-600',
    icon: Clock,
  };
  const Icon = meta.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {meta.label}
    </span>
  );
}
