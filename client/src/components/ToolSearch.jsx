import { useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { searchTools } from '../lib/search.js';
import { ToolIcon } from '../lib/icons.jsx';
import { Badge } from './ui.jsx';

export default function ToolSearch({ tools = [], autoFocus = false, large = false }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const nav = useNavigate();
  const id = useId();
  const results = useMemo(() => searchTools(tools, q), [tools, q]);

  const go = (r) => {
    const qs = Object.keys(r.presets).length ? `?${new URLSearchParams(r.presets)}` : '';
    nav(`/tools/${r.tool.seo.slug}${qs}`);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active]); }
    else if (e.key === 'Escape') setQ('');
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">Search tools</label>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id={id} type="search" role="combobox" aria-expanded={results.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={results[active] ? `${id}-${active}` : undefined}
        value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} autoFocus={autoFocus} autoComplete="off"
        placeholder='Try "compress PDF to 2 MB" or "PNG to JPG"'
        className={`input pl-11 ${large ? 'py-3.5 text-base shadow-card' : ''}`}
      />
      {q.trim().length >= 2 && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-20 mt-2 w-full overflow-hidden rounded-xl border border-line bg-card shadow-lg">
          {results.length === 0 && <li className="px-4 py-3 text-sm text-muted">No matching tool. Try words like “merge PDF”, “QR code” or “resize image”.</li>}
          {results.map((r, i) => (
            <li key={r.tool.id} id={`${id}-${i}`} role="option" aria-selected={i === active}>
              <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(r)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left ${i === active ? 'bg-accent-soft' : ''}`}>
                <ToolIcon name={r.tool.icon} className="h-5 w-5 shrink-0 text-accent-dark" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{r.tool.name} {r.tool.status !== 'available' && <Badge tone="soon">Coming soon</Badge>}</span>
                  <span className="block truncate text-xs text-muted">{r.tool.description}</span>
                </span>
                {Object.keys(r.presets).length > 0 && <span className="shrink-0 text-xs text-accent-dark">pre-filled</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
