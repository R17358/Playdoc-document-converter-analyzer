import { Link } from 'react-router-dom';
import { ToolIcon } from '../lib/icons.jsx';
import { Badge } from './ui.jsx';

export function ToolCard({ tool, presets }) {
  const soon = tool.status !== 'available';
  const qs = presets && Object.keys(presets).length ? `?${new URLSearchParams(presets)}` : '';
  return (
    <Link to={`/tools/${tool.seo.slug}${qs}`} className={`card group flex h-full flex-col p-4 transition hover:border-accent/40 hover:shadow-md ${soon ? 'opacity-75' : ''}`}>
      <div className="flex items-start justify-between">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-soft text-accent-dark"><ToolIcon name={tool.icon} /></span>
        {soon && <Badge tone="soon">Coming soon</Badge>}
      </div>
      <h3 className="mt-3 text-[15px] font-semibold group-hover:text-accent-dark">{tool.name}</h3>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{tool.description}</p>
    </Link>
  );
}

export function CategoryCard({ category }) {
  return (
    <Link to={`/category/${category.id}`} className="card group flex gap-3 p-4 transition hover:border-accent/40 hover:shadow-md">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-dark"><ToolIcon name={category.icon} /></span>
      <div className="min-w-0">
        <h3 className="font-semibold group-hover:text-accent-dark">{category.name}</h3>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted">{category.description}</p>
        <p className="mt-1.5 text-xs text-muted">{category.available > 0 ? `${category.available} ready` : 'Coming soon'}{category.total > category.available && category.available > 0 ? ` · ${category.total - category.available} planned` : ''}</p>
      </div>
    </Link>
  );
}
