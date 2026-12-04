import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FileText, GripVertical, UploadCloud, X } from 'lucide-react';
import { acceptFor, kindOfFile } from '../lib/kinds.js';
import { formatBytes } from '../lib/format.js';

export const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB || 50);

/** Client-side checks are a convenience only; the server verifies the real file contents. */
export function validateFiles(existing, incoming, tool) {
  const ok = []; const problems = [];
  for (const f of incoming) {
    if (!tool.kinds.includes(kindOfFile(f))) problems.push(`"${f.name}" is not a supported type for this tool (${tool.inputFormats.slice(0, 6).join(', ')}).`);
    else if (f.size > MAX_UPLOAD_MB * 1024 * 1024) problems.push(`"${f.name}" is larger than ${MAX_UPLOAD_MB} MB.`);
    else if (f.size === 0) problems.push(`"${f.name}" is empty.`);
    else ok.push(f);
  }
  const room = tool.max - existing.length;
  if (ok.length > room) {
    problems.push(`${tool.name} accepts at most ${tool.max} file${tool.max === 1 ? '' : 's'}.`);
    return { accepted: tool.max === 1 ? ok.slice(0, 1) : ok.slice(0, Math.max(room, 0)), problems };
  }
  return { accepted: ok, problems };
}

function Thumb({ file }) {
  const [url, setUrl] = useState(null);
  const isImg = /^image\/(png|jpe?g|webp|gif|bmp)$/.test(file.type);
  useEffect(() => {
    if (!isImg) return undefined;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, isImg]);
  return url
    ? <img src={url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
    : <span className="grid h-10 w-10 shrink-0 place-items-center rounded bg-black/5 text-muted"><FileText className="h-5 w-5" aria-hidden="true" /></span>;
}

export function FilePreviewList({ files, onRemove, onMove, reorderable }) {
  const dragFrom = useRef(null);
  return (
    <ul className="mt-4 space-y-2" aria-label="Selected files">
      {files.map((f, i) => (
        <li key={`${f.name}-${f.size}-${i}`} draggable={reorderable} onDragStart={() => { dragFrom.current = i; }}
          onDragOver={(e) => reorderable && e.preventDefault()} onDrop={() => { if (reorderable && dragFrom.current !== null) onMove(dragFrom.current, i); dragFrom.current = null; }}
          className="flex items-center gap-3 rounded-lg border border-line bg-white p-2.5">
          {reorderable && <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted" aria-hidden="true" />}
          <Thumb file={f} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{f.name}</p>
            <p className="text-xs text-muted">{formatBytes(f.size)}</p>
          </div>
          {reorderable && (
            <span className="flex">
              <button type="button" className="btn-ghost !p-1.5" aria-label={`Move ${f.name} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className="btn-ghost !p-1.5" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1} onClick={() => onMove(i, i + 1)}><ArrowDown className="h-4 w-4" /></button>
            </span>
          )}
          <button type="button" className="btn-ghost !p-1.5" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)}><X className="h-4 w-4" /></button>
        </li>
      ))}
    </ul>
  );
}

export default function FileUploader({ tool, files, onAdd, disabled }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const id = useId();
  const accept = acceptFor(tool.kinds);
  const multi = tool.max > 1;
  const full = files.length >= tool.max;
  const take = (list) => { if (list?.length) onAdd([...list]); };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) take(e.dataTransfer.files); }}
        className={`rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${over ? 'border-accent bg-accent-soft' : 'border-line bg-card'} ${disabled ? 'opacity-60' : ''}`}>
        <UploadCloud className="mx-auto h-9 w-9 text-accent" aria-hidden="true" />
        <p className="mt-3 font-medium">{tool.inputLabel || (multi ? 'Add your files' : 'Add your file')}</p>
        <p className="mt-1 text-sm text-muted">Drag and drop here, or choose {multi ? 'files' : 'a file'}.</p>
        <input id={id} ref={input} type="file" className="sr-only" accept={accept} multiple={multi} disabled={disabled || full}
          onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
        <label htmlFor={id} className={`btn-primary mt-4 cursor-pointer ${disabled || full ? 'pointer-events-none opacity-50' : ''}`}>
          {files.length && multi ? 'Add more files' : `Choose ${multi ? 'files' : 'file'}`}
        </label>
        <p className="mt-3 text-xs text-muted">
          {tool.inputFormats.length ? `${tool.inputFormats.join(', ')} · ` : ''}up to {MAX_UPLOAD_MB} MB{multi ? ` each, ${tool.max} files max` : ''}
        </p>
      </div>
    </div>
  );
}
