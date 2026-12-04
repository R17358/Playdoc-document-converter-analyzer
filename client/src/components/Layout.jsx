import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useEffect } from 'react';

const NAV = [
  { to: '/tools', label: 'All tools', end: true },
  { to: '/category/pdf', label: 'PDF' },
  { to: '/category/image', label: 'Image' },
  { to: '/category/qr', label: 'QR & barcode' },
  { to: '/category/ocr', label: 'OCR' },
];

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
    <img src="/favicon.svg" alt="" className="h-7 w-7" />
    <span className="text-lg">Paperlane</span>
  </Link>
);

function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  const link = ({ isActive }) => `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-accent-soft font-medium text-accent-dark' : 'text-muted hover:text-ink'}`;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={link}>{n.label}</NavLink>)}
        </nav>
        <button className="btn-ghost md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="flex flex-col border-t border-line bg-paper px-4 py-2 md:hidden">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={link}>{n.label}</NavLink>)}
        </nav>
      )}
    </header>
  );
}

function Footer() {
  const cols = [
    ['Tools', [['PDF tools', '/category/pdf'], ['Image tools', '/category/image'], ['QR codes', '/category/qr'], ['Barcodes', '/category/barcode'], ['OCR', '/category/ocr']]],
    ['Company', [['About', '/about'], ['FAQ', '/faq'], ['Contact', '/contact']]],
    ['Legal', [['Privacy policy', '/privacy'], ['Terms of service', '/terms']]],
  ];
  return (
    <footer className="mt-20 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">Everyday document, image and code tools in one place. Uploaded files are deleted automatically.</p>
        </div>
        {cols.map(([h, links]) => (
          <div key={h}>
            <h2 className="text-sm font-semibold">{h}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {links.map(([l, to]) => <li key={to}><Link className="text-muted hover:text-ink" to={to}>{l}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-muted">
        Paperlane is an independent service and is not affiliated with any government body or other software company.
      </div>
    </footer>
  );
}

export default function Layout() {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <Navbar />
      <main id="main" className="mx-auto max-w-6xl px-4 pt-8">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}
