import { useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTools, useCategories } from '../hooks/useTools.js';
import { useSeo } from '../lib/seo.js';
import { ToolCard } from '../components/ToolCard.jsx';
import ToolSearch from '../components/ToolSearch.jsx';
import { ErrorMessage, SkeletonCard } from '../components/ui.jsx';
import NotFound from './NotFound.jsx';

function Grid({ tools }) {
  const sorted = [...tools].sort((a, b) => (a.status === b.status ? 0 : a.status === 'available' ? -1 : 1));
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{sorted.map((t) => <ToolCard key={t.id} tool={t} />)}</div>;
}

export function AllTools() {
  useSeo({ title: 'All tools | Paperlane', description: 'Every Paperlane tool: PDF, image, QR code, barcode, OCR and document utilities.' });
  const { data: tools, isLoading, isError, refetch } = useTools();
  const { data: cats } = useCategories();
  const byCat = useMemo(() => (cats ?? []).map((c) => [c, (tools ?? []).filter((t) => t.category === c.id)]).filter(([, l]) => l.length), [cats, tools]);
  return (
    <div>
      <h1 className="text-3xl font-semibold">All tools</h1>
      <p className="mt-2 text-muted">Tools marked “Coming soon” are planned but not switched on yet.</p>
      <div className="mt-5 max-w-xl"><ToolSearch tools={tools} /></div>
      {isError && <div className="mt-6"><ErrorMessage title="Could not load tools" action={<button className="btn-secondary" onClick={() => refetch()}>Try again</button>}>The server did not respond.</ErrorMessage></div>}
      {isLoading && <div className="mt-8 grid gap-4 sm:grid-cols-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>}
      <div className="mt-10 space-y-12">
        {byCat.map(([c, list]) => (
          <section key={c.id} aria-labelledby={`cat-${c.id}`}>
            <h2 id={`cat-${c.id}`} className="mb-4 text-xl font-semibold"><Link to={`/category/${c.id}`} className="hover:text-accent-dark">{c.name}</Link></h2>
            <Grid tools={list} />
          </section>
        ))}
      </div>
    </div>
  );
}

export function Category() {
  const { id } = useParams();
  const { data: tools, isLoading } = useTools();
  const { data: cats, isLoading: l2 } = useCategories();
  const cat = cats?.find((c) => c.id === id);
  useSeo({ title: cat ? `${cat.name} | Paperlane` : 'Tools | Paperlane', description: cat?.description ?? 'Paperlane tools', noindex: !cat });
  if (isLoading || l2) return <div className="grid gap-4 sm:grid-cols-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>;
  if (!cat) return <NotFound />;
  return (
    <div>
      <h1 className="text-3xl font-semibold">{cat.name}</h1>
      <p className="mt-2 max-w-2xl text-muted">{cat.description}</p>
      <div className="mt-8"><Grid tools={(tools ?? []).filter((t) => t.category === id)} /></div>
    </div>
  );
}
