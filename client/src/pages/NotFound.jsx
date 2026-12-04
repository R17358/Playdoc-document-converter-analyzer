import { Link } from 'react-router-dom';
import { useSeo } from '../lib/seo.js';

export default function NotFound() {
  useSeo({ title: 'Page not found | Paperlane', description: 'This page does not exist.', noindex: true });
  return (
    <div className="py-20 text-center">
      <p className="text-5xl font-semibold text-accent">404</p>
      <h1 className="mt-3 text-xl font-semibold">We can’t find that page</h1>
      <p className="mt-2 text-muted">The tool or page may have moved or never existed.</p>
      <Link to="/tools" className="btn-primary mt-6">Browse all tools</Link>
    </div>
  );
}
