import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Timer, UploadCloud, FileCheck2 } from 'lucide-react';
import { useTools, useCategories } from '../hooks/useTools.js';
import { useSeo } from '../lib/seo.js';
import { getRecent } from '../lib/recent.js';
import { kindOfFile } from '../lib/kinds.js';
import { setPendingFiles } from '../lib/pending.js';
import ToolSearch from '../components/ToolSearch.jsx';
import { CategoryCard, ToolCard } from '../components/ToolCard.jsx';
import { ErrorMessage, SkeletonCard } from '../components/ui.jsx';
import { ToolIcon } from '../lib/icons.jsx';

function HomeDrop({ tools }) {
  const [files, setFiles] = useState([]);
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const nav = useNavigate();
  const kinds = new Set(files.map(kindOfFile).filter(Boolean));
  const matches = useMemo(() => files.length
    ? tools.filter((t) => t.status === 'available' && t.kinds.length && [...kinds].some((k) => t.kinds.includes(k)) && files.length >= t.min && files.length <= t.max).slice(0, 12)
    : [], [files, tools]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (list) => setFiles([...list]);
  const choose = (t) => { setPendingFiles(files); nav(`/tools/${t.seo.slug}`); };

  return (
    <div className="mx-auto mt-6 max-w-2xl">
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition ${over ? 'border-accent bg-accent-soft' : 'border-line bg-card'}`}>
        <UploadCloud className="mx-auto h-7 w-7 text-accent" aria-hidden="true" />
        <p className="mt-2 font-medium">Drop a file to see what you can do with it</p>
        <input ref={input} id="home-file" type="file" multiple className="sr-only" onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
        <label htmlFor="home-file" className="btn-secondary mt-3 cursor-pointer">Choose files</label>
      </div>
      {files.length > 0 && (
        <div className="card mt-3 p-4" aria-live="polite">
          <p className="text-sm font-medium">{matches.length ? `${files.length} file${files.length > 1 ? 's' : ''} selected. Pick a tool:` : 'No tool accepts this combination of files yet.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {matches.map((t) => <button key={t.id} type="button" onClick={() => choose(t)} className="btn-secondary !py-1.5"><ToolIcon name={t.icon} className="h-4 w-4 text-accent-dark" />{t.name}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  useSeo({ title: 'Paperlane: PDF, image, QR code, barcode and OCR tools', description: 'Merge, split and compress PDFs, convert and shrink images, make QR codes and barcodes, and run OCR. Files are processed on the server and deleted automatically.' });
  const { data: tools = [], isLoading, isError, refetch } = useTools();
  const { data: cats = [] } = useCategories();
  const popular = tools.filter((t) => t.popular && t.status === 'available').slice(0, 9);
  const recent = getRecent().map((id) => tools.find((t) => t.id === id)).filter(Boolean);
  const ai = tools.filter((t) => t.category === 'ai');
  const codes = tools.filter((t) => ['qr', 'barcode'].includes(t.category) && t.status === 'available');

  return (
    <div className="space-y-20">
      <section className="pt-6 text-center">
        <h1 className="mx-auto max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl">Every document, image and code tool you need, in one place</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">Merge and compress PDFs, shrink photos to an exact size, create QR codes and barcodes, and turn scans into text. Describe what you want and we’ll find the tool.</p>
        <div className="mx-auto mt-8 max-w-2xl text-left"><ToolSearch tools={tools} large /></div>
        <HomeDrop tools={tools} />
      </section>

      {isError && <ErrorMessage title="Could not load tools" action={<button className="btn-secondary" onClick={() => refetch()}>Try again</button>}>The server did not respond.</ErrorMessage>}

      {recent.length > 0 && (
        <section aria-labelledby="recent"><h2 id="recent" className="mb-4 text-xl font-semibold">Recently used on this device</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{recent.slice(0, 3).map((t) => <ToolCard key={t.id} tool={t} />)}</div></section>
      )}

      <section aria-labelledby="popular">
        <div className="mb-4 flex items-end justify-between"><h2 id="popular" className="text-xl font-semibold">Popular tools</h2><Link to="/tools" className="text-sm text-accent-dark hover:underline">See all tools</Link></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{isLoading ? [0, 1, 2].map((i) => <SkeletonCard key={i} />) : popular.map((t) => <ToolCard key={t.id} tool={t} />)}</div>
      </section>

      <section aria-labelledby="cats"><h2 id="cats" className="mb-4 text-xl font-semibold">Browse by category</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cats.map((c) => <CategoryCard key={c.id} category={c} />)}</div></section>

      {codes.length > 0 && (
        <section aria-labelledby="codes" className="rounded-2xl bg-accent-soft p-6 sm:p-8">
          <h2 id="codes" className="text-xl font-semibold">QR codes & barcodes</h2>
          <p className="mt-1 max-w-2xl text-sm text-accent-dark/80">Custom colours, logos, correct barcode check digits, and bulk generation from a spreadsheet. Scanners never open links for you.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{codes.slice(0, 6).map((t) => <ToolCard key={t.id} tool={t} />)}</div>
        </section>
      )}

      {ai.length > 0 && (
        <section aria-labelledby="ai"><h2 id="ai" className="mb-1 text-xl font-semibold">AI document tools</h2>
          <p className="mb-4 text-sm text-muted">On the roadmap. We’ll switch these on once they’re built and tested.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ai.map((t) => <ToolCard key={t.id} tool={t} />)}</div></section>
      )}

      <section aria-labelledby="privacy" className="grid gap-6 sm:grid-cols-3">
        <h2 id="privacy" className="sr-only">Privacy and security</h2>
        {[[Lock, 'Checked on arrival', 'We look inside every upload to confirm what it really is, and reject anything else.'],
          [Timer, 'Deleted automatically', 'Files are removed after a short retention period, or immediately when you press “Delete my files now”.'],
          [FileCheck2, 'Honest results', 'No fake progress bars. If a tool can’t do something, we tell you instead of pretending.']].map(([I, h, p]) => (
          <div key={h} className="card p-5"><I className="h-5 w-5 text-accent" aria-hidden="true" /><h3 className="mt-3 font-semibold">{h}</h3><p className="mt-1 text-sm text-muted">{p}</p></div>
        ))}
      </section>
    </div>
  );
}
