import { CheckCircle2, Download, RotateCcw, Trash2 } from 'lucide-react';
import { formatBytes, percentChange } from '../lib/format.js';
import { Notice } from './ui.jsx';
import ScanResults from './ScanResults.jsx';

function SizeCompare({ before, after, label }) {
  const pct = percentChange(before, after);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-accent-soft px-4 py-3 text-sm">
      <span className="font-medium text-accent-dark">{label ?? 'Size'}</span>
      <span>{formatBytes(before)} <span className="text-muted">→</span> <strong>{formatBytes(after)}</strong></span>
      <span className={`font-medium ${pct < 0 ? 'text-accent-dark' : 'text-warn'}`}>{pct === 0 ? 'No change' : pct < 0 ? `${Math.abs(pct)}% smaller` : `${pct}% larger`}</span>
    </div>
  );
}

export default function ResultPanel({ tool, job, onReset, onDelete }) {
  const meta = job.meta ?? {};
  const isCompress = /compress/.test(tool.id);
  const isScan = Array.isArray(meta.results);
  const imageOut = job.outputs.find((o) => o.previewUrl);
  const rows = meta.files; // per-file compression results (images)

  return (
    <div className="card p-6">
      <div className="flex items-center gap-2 text-accent-dark">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        <h2 className="text-lg font-semibold">{isScan ? (meta.count ? `Found ${meta.count} code${meta.count === 1 ? '' : 's'}` : 'No code found') : 'Your file is ready'}</h2>
      </div>

      <div className="mt-4 space-y-4">
        {isCompress && job.outputs.length > 0 && <SizeCompare before={meta.originalBytes ?? job.inputBytes} after={meta.newBytes ?? job.outputBytes} label="Before → after" />}
        {Array.isArray(rows) && rows.length > 1 && (
          <ul className="space-y-1 text-sm">{rows.map((r) => <li key={r.name} className="flex justify-between gap-3"><span className="truncate">{r.name}</span><span className="shrink-0 tabular-nums">{formatBytes(r.originalBytes)} → {formatBytes(r.newBytes)}</span></li>)}</ul>
        )}
        {rows?.some((r) => r.targetReached === false) && <Notice tone="warn">The target size could not be reached without making the image unreadable, so this is the smallest usable result.</Notice>}
        {meta.targetReached === false && <Notice tone="warn">We could not reach the target size. This is the smallest result we could make. PDFs that are mostly text can’t shrink much.</Notice>}
        {meta.encoded && <p className="text-sm">Encoded number: <span className="font-mono font-medium">{meta.encoded}</span></p>}
        {meta.generated != null && <p className="text-sm">Created <strong>{meta.generated}</strong> code{meta.generated === 1 ? '' : 's'}{meta.skippedCount ? `, skipped ${meta.skippedCount}` : ''}.</p>}
        {meta.skipped?.length > 0 && (
          <details className="rounded-lg border border-line bg-white p-3 text-sm"><summary className="cursor-pointer font-medium">Rows that were skipped</summary>
            <ul className="mt-2 space-y-1 text-muted">{meta.skipped.map((s) => <li key={s.row}>Row {s.row} (“{s.value}”): {s.error}</li>)}</ul></details>
        )}
        {[...(meta.warnings ?? []), ...(meta.notes ?? [])].map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
        {meta.note && <Notice>{meta.note}</Notice>}

        {imageOut && <img src={imageOut.previewUrl} alt="Preview of the result" className="max-h-80 rounded-lg border border-line bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px] object-contain" />}
        {isScan && <ScanResults results={meta.results} />}

        {job.outputs.length > 0 && (
          <ul className="space-y-2">
            {job.outputs.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-3">
                <div className="min-w-0"><p className="truncate text-sm font-medium">{o.name}</p><p className="text-xs text-muted">{formatBytes(o.size)}</p></div>
                <a href={o.downloadUrl} download={o.name} className="btn-primary shrink-0"><Download className="h-4 w-4" aria-hidden="true" /> Download</a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
        <button type="button" className="btn-secondary" onClick={onReset}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Start over</button>
        <button type="button" className="btn-ghost" onClick={onDelete}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete my files now</button>
      </div>
    </div>
  );
}
