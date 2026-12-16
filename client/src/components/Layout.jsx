import { Suspense, useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import Bunting from './Bunting.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';

function Wordmark({ as = 'link', className = '' }) {
  const mark = (
    <svg viewBox="0 0 30 22" aria-hidden="true" className="wordmark__mark">
      <path d="M1 2 Q15 6 29 2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <polygon points="3,3 11,4.6 7,19" fill="#C8332B" />
      <polygon points="11.5,4.7 18.5,4.7 15,20" fill="#F2B233" />
      <polygon points="19,4.6 27,3 23,19" fill="#1F5A3A" />
    </svg>
  );
  if (as === 'p') return <p className={`wordmark ${className}`}>{mark}Bookopedia</p>;
  return <Link to="/" className={`wordmark ${className}`} aria-label="Bookopedia home">{mark}Bookopedia</Link>;
}

function Account() {
  const { user, role, ready, logout } = useAuth();
  const { itemCount } = useCart();
  if (!ready) return <div className="site-header__auth" aria-hidden="true" />;
  if (user) {
    const firstName = user.name?.trim()?.split(/\s+/)[0] || user.email;
    return (
      <div className="site-header__auth">
        {role === 'customer' && <Link to="/cart" className="link-paint">
          Cart{itemCount > 0 ? ` (${itemCount})` : ''}
        </Link>}
        <Link to="/dashboard" className="link-paint">Dashboard</Link>
        {role === 'admin' && (
          <Link to="/admin" className="link-paint">Admin</Link>
        )}
        <span className="site-header__user">Signed in as <strong>{firstName}</strong></span>
        <button type="button" className="link-paint link-paint--button" onClick={logout}>Sign out</button>
      </div>
    );
  }
  return (
    <div className="site-header__auth">
      <Link to="/login" className="link-paint">Sign in</Link>
      <Link to="/register" className="btn btn--red btn--sm">Create account</Link>
    </div>
  );
}

export default function Layout() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <LazyMotion features={domAnimation} strict>
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href="#main">Skip to content</a>

      <header className="site-header">
        <Bunting className="site-header__bunting" />
        <div className="container">
          <div className="signboard site-header__inner">
            <Wordmark />
            <nav aria-label="Main" className="site-nav">
              <Link to="/books">Browse books</Link>
              <Link to="/#stalls">Genres</Link>
              <Link to="/#ordering">How ordering works</Link>
              <a href="/showcase">Showcase</a>
            </nav>
            <Account />
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <Suspense
          fallback={
            <section className="section">
              <div className="container"><p className="lane__status" role="status">Loading…</p></div>
            </section>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <Wordmark as="p" className="wordmark--footer" />
          <p>
            CSE327 Software Engineering project, North South University, Fall 2026.
            Prices are in BDT. Card payments are simulated — no real card details are collected.
          </p>
        </div>
      </footer>
    </MotionConfig>
    </LazyMotion>
  );
}
