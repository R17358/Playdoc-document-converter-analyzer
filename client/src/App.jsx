import { lazy, Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Layout from './components/Layout.jsx';
import { SkeletonCard } from './components/ui.jsx';

// Route-level code splitting keeps the first load small.
const Home = lazy(() => import('./pages/Home.jsx'));
const ToolPage = lazy(() => import('./pages/ToolPage.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));
const AllTools = lazy(() => import('./pages/Tools.jsx').then((m) => ({ default: m.AllTools })));
const Category = lazy(() => import('./pages/Tools.jsx').then((m) => ({ default: m.Category })));
const About = lazy(() => import('./pages/Static.jsx').then((m) => ({ default: m.About })));
const FAQ = lazy(() => import('./pages/Static.jsx').then((m) => ({ default: m.FAQ })));
const Contact = lazy(() => import('./pages/Static.jsx').then((m) => ({ default: m.Contact })));
const Privacy = lazy(() => import('./pages/Static.jsx').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('./pages/Static.jsx').then((m) => ({ default: m.Terms })));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]); // braces: the effect must not return a value
  return null;
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <Suspense fallback={<div className="mx-auto max-w-6xl p-8"><SkeletonCard /></div>}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="tools" element={<AllTools />} />
            <Route path="tools/:slug" element={<ToolPage />} />
            <Route path="category/:id" element={<Category />} />
            <Route path="about" element={<About />} />
            <Route path="faq" element={<FAQ />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
