import { Suspense, useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import Bunting from './Bunting.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useStore } from '../showcase/store.jsx';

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

export default function Layout() {
  const {pathname,hash} = useLocation();
  const {user:account,logout} = useAuth();
  const {db,user,loaded,error,refresh,dark,setDark,lang,setLang,t,notify} = useStore();
  const count = user?.cart.reduce((sum,line) => sum + line.qty,0) || 0;
  const unread = db.notifications.filter(n => !n.read).length;
  const authPage = ['/login','/register','/forgot-password','/reset-password'].includes(pathname);
  const panel = /^\/(books|cart|orders|wishlist|notifications|analytics|admin|checkout)(\/|$)/.test(pathname);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0,0);
  },[pathname,hash,loaded]);

  return <LazyMotion features={domAnimation} strict><MotionConfig reducedMotion="user">
    <a className="skip-link" href="#main">{t('Skip to content','মূল অংশে যান')}</a>
    <header className="site-header">
      <Bunting className="site-header__bunting" />
      <div className="container">
        <div className="signboard site-header__inner">
          <Wordmark />
          <nav className="site-nav" aria-label="Main">
            <Link to="/books">{t('Books','বই')}</Link>
            <Link to="/#stalls">{t('Genres','ধরন')}</Link>
            {user?.role === 'customer' && <>
              <Link to="/wishlist">{t('Wishlist','পছন্দ')}</Link>
              <Link to="/orders">{t('Orders','অর্ডার')}</Link>
              <Link to="/cart">{t('Cart','কার্ট')} ({count})</Link>
            </>}
            {user?.role === 'admin' && <>
              <Link to="/admin">{t('Admin','অ্যাডমিন')}</Link>
              <Link to="/analytics">{t('Analytics','বিশ্লেষণ')}</Link>
            </>}
            {user && <Link to="/notifications">{t('Notifications','বিজ্ঞপ্তি')} {unread ? '('+unread+')' : ''}</Link>}
          </nav>
          <div className="site-header__auth">
            {account ? <>
              <Link to="/dashboard">{t('Dashboard','অ্যাকাউন্ট')}</Link>
              <button className="link-paint link-paint--button" onClick={() => logout().catch(err => notify(err.message))}>{t('Sign out','লগ আউট')}</button>
            </> : <>
              <Link to="/login">{t('Sign in','লগইন')}</Link>
              <Link to="/register" className="btn btn--red btn--sm">{t('Create account','নিবন্ধন')}</Link>
            </>}
            <button className="link-paint link-paint--button" onClick={() => setLang(lang==='en'?'bn':'en')}>{t('বাংলা','English')}</button>
            <button className="link-paint link-paint--button" onClick={() => setDark(!dark)}>{dark?t('Light','লাইট'):t('Dark','ডার্ক')}</button>
          </div>
        </div>
      </div>
    </header>
    <main id="main" tabIndex={-1} className={panel ? 'container show-main' : ''}>
      {!authPage && !loaded ? <section className="container section">
        {error ? <div role="alert"><p>{error}</p><button className="btn" onClick={refresh}>{t('Try again','আবার চেষ্টা করুন')}</button></div>
          : <p role="status">{t('Loading books…','লোড হচ্ছে…')}</p>}
      </section> : <Suspense fallback={<p role="status" className="lane__status">Loading…</p>}><Outlet /></Suspense>}
    </main>
    <footer className="site-footer"><div className="container site-footer__inner">
      <Wordmark as="p" className="wordmark--footer" />
      <p>{t('Prices in BDT. Pay cash on delivery. Online payment is not connected yet.','দাম টাকায়। ডেলিভারির সময় নগদে পরিশোধ করুন। অনলাইন পেমেন্ট এখনো চালু হয়নি।')}</p>
    </div></footer>
  </MotionConfig></LazyMotion>;
}
