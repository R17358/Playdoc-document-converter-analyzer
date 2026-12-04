import { Fragment, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { Notice } from './ui.jsx';

function CopyButton({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-secondary !px-2.5 !py-1.5 text-xs" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ }
    }}>
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{done ? 'Copied' : label}
    </button>
  );
}

const suspicious = (u) => { try { const h = new URL(u); return /xn--/.test(h.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(h.hostname) || u.includes('@'); } catch { return true; } };

/** Decoded codes. Links are shown as text and are NEVER opened automatically. */
export default function ScanResults({ results, kind }) {
  if (!results?.length) return null;
  return (
    <ul className="space-y-3">
      {results.map((r, i) => (
        <li key={i} className="rounded-lg border border-line bg-white p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="rounded bg-accent-soft px-2 py-0.5 font-medium text-accent-dark">{r.type === 'code' ? r.format : r.type}</span>
            <span>{r.file}{r.page ? ` · page ${r.page}` : ''}</span>
          </div>
          <p className="mt-2 break-all font-mono text-sm">{r.text}</p>
          {r.type === 'wifi' && (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">Network</dt><dd>{r.parsed.ssid}</dd>
              <dt className="text-muted">Password</dt><dd className="break-all">{r.parsed.password || '(none)'}</dd>
              <dt className="text-muted">Security</dt><dd>{r.parsed.security}</dd>
            </dl>
          )}
          {r.type === 'contact' && (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              {Object.entries(r.parsed).map(([k, v]) => <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="break-all">{v}</dd></Fragment>)}
            </dl>
          )}
          {r.type === 'url' && suspicious(r.text) && <div className="mt-3"><Notice tone="warn">Check this address carefully before opening it. It contains an IP address, an “@”, or look-alike characters.</Notice></div>}
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={r.text} />
            {r.type === 'url' && (
              <a href={r.text} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary !px-2.5 !py-1.5 text-xs">
                <ExternalLink className="h-3.5 w-3.5" /> Open link
              </a>
            )}
            {r.type === 'wifi' && r.parsed.password && <CopyButton text={r.parsed.password} label="Copy password" />}
          </div>
        </li>
      ))}
    </ul>
  );
}
