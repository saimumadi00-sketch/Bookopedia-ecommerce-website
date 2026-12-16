import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

// The fictional demo must work without Supabase credentials or an active project.
const App = /^\/showcase\/?$/.test(window.location.pathname)
  ? lazy(() => import('./showcase/Showcase.jsx'))
  : lazy(() => import('./App.jsx'));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={<p role="status" className="lane__status">Opening Bookopedia…</p>}>
      <App />
    </Suspense>
  </StrictMode>
);
