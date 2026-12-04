import { useEffect, useState } from 'react';
import { Spinner } from './ui.jsx';

/** Honest progress: a real percentage for the upload only; everything else is indeterminate. */
export default function ProgressIndicator({ phase, uploadPct, onCancel, canCancel }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => { setSecs(0); const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [phase]);
  const label = { uploading: 'Uploading your files', queued: 'Waiting for a free worker', processing: 'Processing' }[phase] ?? 'Working';
  const determinate = phase === 'uploading';
  return (
    <div className="card p-6" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2 font-medium"><Spinner className="h-4 w-4 text-accent" /> {label}{determinate ? ` (${uploadPct}%)` : '…'}</p>
        <span className="text-sm tabular-nums text-muted">{secs}s</span>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-label={label}
        {...(determinate ? { 'aria-valuenow': uploadPct, 'aria-valuemin': 0, 'aria-valuemax': 100 } : {})}>
        {determinate
          ? <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${uploadPct}%` }} />
          : <div className="h-full w-1/3 animate-slide rounded-full bg-accent" />}
      </div>
      <p className="mt-3 text-xs text-muted">
        {determinate ? 'Your files are sent over an encrypted connection when the site uses HTTPS.' : 'The server does not report a percentage for this step, so the bar just shows that work is in progress.'}
      </p>
      {canCancel && <button type="button" className="btn-secondary mt-4" onClick={onCancel}>Cancel</button>}
    </div>
  );
}
