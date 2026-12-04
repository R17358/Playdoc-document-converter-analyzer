import { AlertTriangle, Info, Loader2, XCircle } from 'lucide-react';

export const Spinner = ({ className = 'h-4 w-4' }) => <Loader2 className={`${className} animate-spin`} aria-hidden="true" />;

export function ErrorMessage({ title = 'Something went wrong', children, action }) {
  return (
    <div role="alert" className="flex gap-3 rounded-lg border border-danger/20 bg-danger-soft p-4 text-sm text-danger">
      <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 break-words text-danger/90">{children}</p>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

export function Notice({ tone = 'info', children }) {
  const tones = { info: 'bg-accent-soft text-accent-dark border-accent/15', warn: 'bg-warn-soft text-warn border-warn/20' };
  const Icon = tone === 'warn' ? AlertTriangle : Info;
  return (
    <div className={`flex gap-2.5 rounded-lg border p-3 text-sm ${tones[tone]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-12 text-center">
      {Icon && <Icon className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />}
      <p className="mt-3 font-medium">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</p>}
    </div>
  );
}

export const Badge = ({ children, tone = 'neutral' }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tone === 'soon' ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent-dark'}`}>{children}</span>
);

export const SkeletonCard = () => <div className="h-28 animate-pulse rounded-xl border border-line bg-black/[0.03]" />;
