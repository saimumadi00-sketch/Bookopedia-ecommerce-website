// FILE: components/Layout.jsx — the page shell: header (logo, navigation, account links, language and theme toggles),
//   the main area where the current page appears, and the footer.
// Design patterns:
//   - Layout / Template component: one shared frame for every route; pages render inside it through <Outlet />.
//   - Role-based view: the navigation shows different links for guests, customers and admins.
//   - Loading / error state gate: pages are only shown once the store snapshot has loaded.
// Connected to: App.jsx (the layout route), lib/auth.jsx (signed-in account, logout), showcase/store.jsx (cart count,
//   unread notifications, language, theme, load state), components/Bunting.jsx (header decoration), every page (via Outlet).

// Suspense shows a fallback while lazy pages download; useEffect handles scrolling after navigation.
import { Suspense, useEffect } from 'react';
// Link = client-side navigation without reload; Outlet = where the child route renders; useLocation = current URL.
import { Link, Outlet, useLocation } from 'react-router';
// LazyMotion loads only the animation features used (smaller bundle); MotionConfig sets global animation rules.
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
// Decorative flag string for the header.
import Bunting from './Bunting.jsx';
// Auth context: the Supabase account and logout().
import { useAuth } from '../lib/auth.jsx';
// Store context: data snapshot, translator t(), theme, language, toast notify().
import { useStore } from '../showcase/store.jsx';

// Wordmark: the logo (three little flags plus "Bookopedia"). as='link' links home (header); as='p' is plain text (footer).
function Wordmark({ as = 'link', className = '' }) {
  // The small SVG mark, built once per render.
  const mark = (
    // Decorative (the text next to it carries the name).
    <svg viewBox="0 0 30 22" aria-hidden="true" className="wordmark__mark">
      {/* The string the flags hang from. */}
      <path d="M1 2 Q15 6 29 2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {/* Red flag. */}
      <polygon points="3,3 11,4.6 7,19" fill="#C8332B" />
      {/* Marigold flag. */}
      <polygon points="11.5,4.7 18.5,4.7 15,20" fill="#F2B233" />
      {/* Green flag. */}
      <polygon points="19,4.6 27,3 23,19" fill="#1F5A3A" />
    </svg>
  );
  // Footer version: plain paragraph.
  if (as === 'p') return <p className={`wordmark ${className}`}>{mark}Bookopedia</p>;
  // Header version: link to the home page with an accessible name.
  return <Link to="/" className={`wordmark ${className}`} aria-label="Bookopedia home">{mark}Bookopedia</Link>;
}

// Layout: rendered once for all routes (see App.jsx).
export default function Layout() {
  // Current path (/books) and hash (#stalls).
  const {pathname,hash} = useLocation();
  // `account` = the Supabase user (or null); logout ends the session.
  const {user:account,logout} = useAuth();
  // Everything from the store provider.
  const {db,user,loaded,error,refresh,dark,setDark,lang,setLang,t,notify} = useStore();
  // Cart badge: total copies across cart lines (0 if signed out).
  const count = user?.cart.reduce((sum,line) => sum + line.qty,0) || 0;
  // Unread notifications count for the badge.
  const unread = db.notifications.filter(n => !n.read).length;
  // Auth pages render even before the store loads (they don't need store data).
  const authPage = ['/login','/register','/forgot-password','/reset-password'].includes(pathname);
  // "Panel" pages get the centred container and show-main styling; the home page and auth pages are full width.
  const panel = /^\/(books|cart|orders|wishlist|notifications|analytics|admin|checkout|receipt)(\/|$)/.test(pathname);
  // After navigating: scroll to the #anchor if there is one, otherwise to the top.
  useEffect(() => {
    // e.g. /#stalls scrolls to the element with id="stalls".
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    // New page → start at the top.
    else window.scrollTo(0,0);
  // Re-run when the path or hash changes, and once the store finishes loading (the anchor may only exist after loading).
  },[pathname,hash,loaded]);

  // LazyMotion strict = only `m` components are allowed (keeps the animation bundle small);
  // reducedMotion="user" = honour the OS "reduce motion" setting everywhere.
  return <LazyMotion features={domAnimation} strict><MotionConfig reducedMotion="user">
    {/* Accessibility: a link (visible on keyboard focus) that jumps past the navigation to the main content. */}
    <a className="skip-link" href="#main">{t('Skip to content','মূল অংশে যান')}</a>
    {/* Site header. */}
    <header className="site-header">
      {/* Flag string decoration. */}
      <Bunting className="site-header__bunting" />
      {/* Width-limited wrapper. */}
      <div className="container">
        {/* The "signboard" bar holding the logo, navigation and account links. */}
        <div className="signboard site-header__inner">
          {/* Logo linking home. */}
          <Wordmark />
          {/* Main navigation landmark. */}
          <nav className="site-nav" aria-label="Main">
            {/* Everyone: the catalogue. */}
            <Link to="/books">{t('Books','বই')}</Link>
            {/* Everyone: jump to the genre stalls on the home page. */}
            <Link to="/#stalls">{t('Genres','ধরন')}</Link>
            {/* Customers only. */}
            {user?.role === 'customer' && <>
              {/* Saved books. */}
              <Link to="/wishlist">{t('Wishlist','পছন্দ')}</Link>
              {/* Order history. */}
              <Link to="/orders">{t('Orders','অর্ডার')}</Link>
              {/* Cart with the item count. */}
              <Link to="/cart">{t('Cart','কার্ট')} ({count})</Link>
            </>}
            {/* Admins only. */}
            {user?.role === 'admin' && <>
              {/* Store management. */}
              <Link to="/admin">{t('Admin','অ্যাডমিন')}</Link>
              {/* Sales reports. */}
              <Link to="/analytics">{t('Analytics','বিশ্লেষণ')}</Link>
            </>}
            {/* Any signed-in user: inbox, with the unread count when there is one. */}
            {user && <Link to="/notifications">{t('Notifications','বিজ্ঞপ্তি')} {unread ? '('+unread+')' : ''}</Link>}
          </nav>
          {/* Account area and toggles. */}
          <div className="site-header__auth">
            {/* Signed in vs signed out. */}
            {account ? <>
              {/* Account page. */}
              <Link to="/dashboard">{t('Dashboard','অ্যাকাউন্ট')}</Link>
              {/* Sign out; any error is shown as a toast. */}
              <button className="link-paint link-paint--button" onClick={() => logout().catch(err => notify(err.message))}>{t('Sign out','লগ আউট')}</button>
            </> : <>
              {/* Sign in. */}
              <Link to="/login">{t('Sign in','লগইন')}</Link>
              {/* Register (styled as a red button). */}
              <Link to="/register" className="btn btn--red btn--sm">{t('Create account','নিবন্ধন')}</Link>
            </>}
            {/* Language toggle: switches English ↔ Bangla (the label shows the other language). */}
            <button className="link-paint link-paint--button" onClick={() => setLang(lang==='en'?'bn':'en')}>{t('বাংলা','English')}</button>
            {/* Theme toggle: light ↔ dark (saved in localStorage by the store). */}
            <button className="link-paint link-paint--button" onClick={() => setDark(!dark)}>{dark?t('Light','লাইট'):t('Dark','ডার্ক')}</button>
          </div>
        </div>
      </div>
    </header>
    {/* Main content landmark; tabIndex -1 lets the skip link move focus here. */}
    <main id="main" tabIndex={-1} className={panel ? 'container show-main' : ''}>
      {/* Until the store snapshot loads (except on auth pages): show loading, or the error with a retry button. */}
      {!authPage && !loaded ? <section className="container section">
        {/* Error: message plus "Try again" (calls store.refresh). Otherwise a loading message. */}
        {error ? <div role="alert"><p>{error}</p><button className="btn" onClick={refresh}>{t('Try again','আবার চেষ্টা করুন')}</button></div>
          : <p role="status">{t('Loading books…','লোড হচ্ছে…')}</p>}
      {/* Loaded: render the current page; Suspense shows "Loading…" while a lazy page's code downloads. */}
      </section> : <Suspense fallback={<p role="status" className="lane__status">Loading…</p>}><Outlet /></Suspense>}
    </main>
    {/* Site footer. */}
    <footer className="site-footer"><div className="container site-footer__inner">
      {/* Logo as plain text. */}
      <Wordmark as="p" className="wordmark--footer" />
      {/* Payment notice: cash on delivery or simulated online payment. */}
      <p>{t('Prices in BDT. Pay cash on delivery, or by card, bKash or Nagad (simulated, no real charge).','দাম টাকায়। ক্যাশ অন ডেলিভারি, অথবা কার্ড, বিকাশ বা নগদে পরিশোধ করুন (সিমুলেটেড, আসল টাকা কাটা হয় না)।')}</p>
    </div></footer>
  </MotionConfig></LazyMotion>;
}
