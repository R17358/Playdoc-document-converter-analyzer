import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Play } from 'lucide-react';
import { useTools } from '../hooks/useTools.js';
import { useToolRunner } from '../hooks/useToolRunner.js';
import { useSeo } from '../lib/seo.js';
import { defaultValues } from '../lib/options.js';
import { pushRecent } from '../lib/recent.js';
import { takePendingFiles } from '../lib/pending.js';
import { ToolIcon } from '../lib/icons.jsx';
import FileUploader, { FilePreviewList, validateFiles } from '../components/FileUploader.jsx';
import OptionsForm from '../components/OptionsForm.jsx';
import ProgressIndicator from '../components/ProgressIndicator.jsx';
import ResultPanel from '../components/ResultPanel.jsx';
import { ToolCard } from '../components/ToolCard.jsx';
import { Badge, ErrorMessage, Notice, SkeletonCard } from '../components/ui.jsx';
import NotFound from './NotFound.jsx';

const BUSY = ['uploading', 'queued', 'processing'];

function Workspace({ tool, presets, related }) {
  const [files, setFiles] = useState([]);
  const [problems, setProblems] = useState([]);
  const form = useForm({ defaultValues: defaultValues(tool, presets), shouldUnregister: true });
  const runner = useToolRunner(tool);
  const busy = BUSY.includes(runner.phase);
  const needsFiles = tool.min > 0;
  const soon = tool.status !== 'available';

  useSeo({
    title: tool.seo.title, description: tool.seo.description, path: `/tools/${tool.seo.slug}`, noindex: soon,
    jsonLd: soon ? null : { '@context': 'https://schema.org', '@type': 'WebApplication', name: tool.name, description: tool.description, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', url: `${window.location.origin}/tools/${tool.seo.slug}` },
  });

  useEffect(() => {
    const pending = takePendingFiles();
    if (pending.length && !soon && tool.kinds.length) {
      const v = validateFiles([], pending, tool);
      setFiles(v.accepted); setProblems(v.problems);
    }
  }, [tool, soon]);

  const add = (incoming) => {
    const v = validateFiles(files, incoming, tool);
    setProblems(v.problems);
    if (tool.max === 1) setFiles(v.accepted.slice(0, 1)); else setFiles((f) => [...f, ...v.accepted]);
  };
  const remove = (i) => setFiles((f) => f.filter((_, k) => k !== i));
  const move = (from, to) => setFiles((f) => { if (to < 0 || to >= f.length) return f; const n = [...f]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n; });

  const submit = form.handleSubmit((values) => {
    if (files.length < tool.min) { setProblems([tool.min === 1 ? 'Please add a file first.' : `Add at least ${tool.min} files.`]); return; }
    setProblems([]);
    pushRecent(tool.id);
    runner.run(files, values);
  });

  const showForm = runner.phase === 'idle' || runner.phase === 'error';
  const cat = tool.category;

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted"><Link to="/tools" className="hover:text-ink">Tools</Link> <span aria-hidden="true">/</span> <Link to={`/category/${cat}`} className="capitalize hover:text-ink">{cat}</Link></nav>
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-dark"><ToolIcon name={tool.icon} className="h-6 w-6" /></span>
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{tool.name} {soon && <Badge tone="soon">Coming soon</Badge>}</h1>
          <p className="mt-1 max-w-2xl text-muted">{tool.description}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {soon && <Notice tone="warn"><strong>{tool.name} is not available yet.</strong> We only enable tools after they work and have been tested. Meanwhile, see the tools below that are ready.</Notice>}

          {!soon && (
            <>
              <form onSubmit={submit} noValidate className={showForm ? 'space-y-5' : 'hidden'} aria-label={`${tool.name} options`}>
                {tool.kinds.length > 0 && (
                  <section>
                    <FileUploader tool={tool} files={files} onAdd={add} disabled={busy} />
                    {files.length > 0 && <FilePreviewList files={files} onRemove={remove} onMove={move} reorderable={tool.max > 1 && files.length > 1} />}
                  </section>
                )}
                {problems.length > 0 && <ErrorMessage title="Check your files">{problems.map((p) => <span key={p} className="block">{p}</span>)}</ErrorMessage>}
                {runner.phase === 'error' && <ErrorMessage title="That didn’t work">{runner.error}</ErrorMessage>}
                {tool.options.length > 0 && (needsFiles ? files.length > 0 : true) && (
                  <section className="card p-5"><h2 className="mb-4 text-base font-semibold">Options</h2><OptionsForm tool={tool} form={form} disabled={busy} /></section>
                )}
                {(!needsFiles || files.length > 0) && (
                  <button type="submit" className="btn-primary w-full py-3 text-base sm:w-auto" disabled={busy}><Play className="h-4 w-4" aria-hidden="true" />{tool.cta || 'Start'}</button>
                )}
              </form>

              {busy && <ProgressIndicator phase={runner.phase} uploadPct={runner.uploadPct} canCancel={runner.phase !== 'processing'} onCancel={runner.cancel} />}
              {runner.phase === 'done' && runner.job && <ResultPanel tool={tool} job={runner.job} onReset={runner.reset} onDelete={runner.deleteNow} />}
            </>
          )}
        </div>

        <aside className="space-y-4 text-sm">
          <div className="card p-4">
            <h2 className="font-semibold">Good to know</h2>
            <ul className="mt-2 space-y-1.5 text-muted">
              <li>Files are deleted automatically after a short retention period. You can delete them yourself when you’re done.</li>
              {tool.inputFormats.length > 0 && <li>Accepts: {tool.inputFormats.join(', ')}</li>}
              {tool.outputFormats.length > 0 && <li>Produces: {tool.outputFormats.join(', ')}</li>}
              {tool.max > 1 && <li>Up to {tool.max} files at once.</li>}
            </ul>
          </div>
          {related.length > 0 && (
            <div>
              <h2 className="mb-2 font-semibold">Related tools</h2>
              <div className="grid gap-3">{related.map((t) => <ToolCard key={t.id} tool={t} />)}</div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function ToolPage() {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const { data: tools, isLoading, isError, refetch } = useTools();
  const tool = tools?.find((t) => t.seo.slug === slug);
  const presets = useMemo(() => Object.fromEntries(sp), [sp]);
  const related = useMemo(() => (tool ? tools.filter((t) => t.category === tool.category && t.id !== tool.id && t.status === 'available').slice(0, 4) : []), [tools, tool]);

  if (isLoading) return <div className="grid gap-4 sm:grid-cols-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>;
  if (isError) return <ErrorMessage title="Could not load tools" action={<button className="btn-secondary" onClick={() => refetch()}>Try again</button>}>The server did not respond.</ErrorMessage>;
  if (!tool) return <NotFound />;
  return <Workspace key={tool.id} tool={tool} presets={presets} related={related} />;
}
