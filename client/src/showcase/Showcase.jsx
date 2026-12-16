import { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, useSearchParams } from 'react-router';
import { StoreProvider, useStore } from './store.jsx';
import './showcase.css';

const Browse = lazy(() => import('./Browse.jsx'));
const Checkout = lazy(() => import('./Checkout.jsx'));
const Admin = lazy(() => import('./Admin.jsx'));
const Analytics = lazy(() => import('./Analytics.jsx'));

function Inbox({notes}) {
  const {update, user, t} = useStore();
  function read(id) {
    update(db => {
      for (const note of db.notifications) {
        if (note.userId === user.id && (!id || note.id === id)) note.read = true;
      }
    });
  }
  return <section className="show-stack">
    <div className="show-row">
      <h1>{t('Notifications','বিজ্ঞপ্তি')}</h1>
      {notes.some(n => !n.read) && <button className="btn btn--sm" onClick={() => read()}>{t('Mark all read','সব পড়া হয়েছে')}</button>}
    </div>
    {!notes.length && <p>{t('New activity will appear here.','নতুন বার্তা এখানে দেখানো হবে।')}</p>}
    {notes.map(n => <article className="show-card show-row" key={n.id}>
      <div>
        <p>{n.read ? n.text : <strong>{n.text}</strong>}</p>
        <time className="show-muted" dateTime={n.date}>{new Date(n.date).toLocaleString(t('en-BD','bn-BD'))}</time>
      </div>
      {!n.read && <button className="btn btn--sm" onClick={() => read(n.id)}>{t('Mark read','পড়েছি')}</button>}
    </article>)}
  </section>;
}

function Account() {
  const {user, db, switchUser, reset, t} = useStore();
  const dialog = useRef(null);
  return <section className="show-stack">
    <h1>{t('Demo accounts','ডেমো অ্যাকাউন্ট')}</h1>
    <p>{t('Every account is fictional. Changes are shared between tabs in this browser. Use made-up delivery details only.','সব অ্যাকাউন্ট কাল্পনিক। এই ব্রাউজারের ট্যাবগুলোর মধ্যে পরিবর্তন দেখা যাবে। শুধুমাত্র কাল্পনিক ঠিকানা ব্যবহার করুন।')}</p>
    <div className="show-card show-stack">
      <label>{t('Choose a reader or store admin','পাঠক বা অ্যাডমিন বেছে নিন')}
        <select value={user?.id ?? ''} onChange={e => switchUser(e.target.value)}>
          <option value="">{t('Guest','অতিথি')}</option>
          {db.users.map(u => <option key={u.id} value={u.id} disabled={u.suspended}>{u.name} · {u.role}{u.suspended ? ' (suspended)' : ''}</option>)}
        </select>
      </label>
      <h2>{t('Try a complete order','একটি অর্ডার করে দেখুন')}</h2>
      <p>{t('Shop as a customer, then switch to Admin to pack, ship and deliver the order. Switch back to see the updates, review the book or request a return.','ক্রেতা হিসেবে অর্ডার করুন। অ্যাডমিন হিসেবে প্যাকিং ও ডেলিভারি শেষ করুন। ক্রেতা হিসেবে ফিরে এসে রিভিউ দিন বা ফেরতের আবেদন করুন।')}</p>
      <div className="show-row">
        <button className="btn" onClick={() => dialog.current.showModal()}>{t('Reset showcase','ডেমো রিসেট করুন')}</button>
      </div>
    </div>
    <dialog ref={dialog} aria-labelledby="demo-reset-title">
      <form method="dialog" className="show-stack">
        <h2 id="demo-reset-title">{t('Restore sample data?','নমুনা তথ্য ফিরিয়ে আনবেন?')}</h2>
        <p>{t('This removes all demo changes in this browser. Your live store is unaffected.','এই ব্রাউজারের সব ডেমো পরিবর্তন মুছে যাবে। আসল দোকানের তথ্য অপরিবর্তিত থাকবে।')}</p>
        <div className="show-row"><button className="btn">{t('Cancel','বাতিল')}</button>
          <button className="btn btn--red" onClick={reset}>{t('Restore demo','ফিরিয়ে আনুন')}</button>
        </div>
      </form>
    </dialog>
  </section>;
}

function Shell() {
  const {db,user,reader,go,switchUser,t,lang,setLang,dark,setDark} = useStore();
  function changeRole(role) {
    const active = db.users.filter(u => u.role === role && !u.suspended);
    switchUser((active.find(u => u.id === reader) || active[0])?.id || '');
  }
  const [params] = useSearchParams();
  const page = params.get('page') || 'home';
  const id = params.get('id');
  const main = useRef(null);
  const admin = user?.role === 'admin';
  const customer = user?.role === 'customer';
  const notes = db.notifications.filter(n => n.userId === user?.id).sort((a,b) => b.date.localeCompare(a.date));
  const unread = notes.filter(n => !n.read).length;
  const count = user?.cart?.reduce((sum,item) => sum + item.qty,0) || 0;
  const nav = [['home',t('Books','বই')]];
  if (customer) nav.push(['wishlist',t('Wishlist','পছন্দ')],['cart',t('Cart','কার্ট') + ' (' + count + ')'],['orders',t('Orders','অর্ডার')]);
  if (admin) nav.push(['admin',t('Manage store','দোকান পরিচালনা')],['analytics',t('Analytics','বিশ্লেষণ')]);
  if (user) nav.push(['inbox',t('Notifications','বিজ্ঞপ্তি') + (unread ? ' (' + unread + ')' : '')]);
  nav.push(['account',t('Accounts','অ্যাকাউন্ট')]);

  useEffect(() => {
    window.scrollTo({top:0,behavior:'instant'});
    main.current?.focus({preventScroll:true});
  }, [page,id,user?.id]);

  function screen() {
    if (page === 'home' || page === 'book' || (page === 'wishlist' && customer)) return <Browse page={page} id={id} />;
    if (customer && ['cart','orders'].includes(page)) return <Checkout page={page} id={id} />;
    if (admin && page === 'admin') return <Admin />;
    if (admin && page === 'analytics') return <Analytics />;
    if (user && page === 'inbox') return <Inbox notes={notes} />;
    return <Account />;
  }

  return <>
    <title>Bookopedia · {t('Store showcase','দোকানের ডেমো')}</title>
    <meta name="robots" content="noindex" />
    <a className="skip-link" href="#demo-content">{t('Skip to content','মূল অংশে যান')}</a>
    <header className="show-top">
      <div className="show-band">
        <div className="container show-row">
          <strong>{t('Showcase · Simulated orders','ডেমো · কাল্পনিক অর্ডার')}</strong>
          <div className="show-row">
            <button onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}>{t('বাংলা','English')}</button>
            <button onClick={() => setDark(!dark)}>{dark ? t('Light mode','লাইট মোড') : t('Dark mode','ডার্ক মোড')}</button>
            {import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY && <a href="/">{t('Exit demo','ডেমো থেকে বের হন')}</a>}
          </div>
        </div>
      </div>
      <div className="container">
        <div className="show-row show-mast">
          <button className="wordmark" onClick={() => go('home')}>Bookopedia</button>
          <div className="show-row show-person">
            {user && <span>{user.name}</span>}
            <select aria-label={t('Switch role','ভূমিকা পরিবর্তন')} value={user?.role || 'guest'} onChange={e => changeRole(e.target.value)}>
              <option value="guest">{t('Guest','অতিথি')}</option>
              <option value="customer">{t('Customer','ক্রেতা')}</option>
              <option value="admin">{t('Admin','অ্যাডমিন')}</option>
            </select>
          </div>
        </div>
        <nav className="show-menu" aria-label={t('Showcase','ডেমো')}>
          {nav.map(([key,label]) => <button key={key === 'cart' ? key + count : key} data-cart={key === 'cart' ? count : undefined} aria-current={key === page || (page === 'book' && key === 'home') ? 'page' : undefined} onClick={() => go(key)}>{label}</button>)}
        </nav>
      </div>
    </header>
    <main className="container show-main" id="demo-content" tabIndex={-1} ref={main}>
      <Suspense fallback={<div role="status" className="show-skeleton">{t('Loading…','লোড হচ্ছে…')}</div>}>
        <div className="show-view" key={[page,id,user?.id,db.users[0].id].join('/')}>{screen()}</div>
      </Suspense>
    </main>
    <footer className="container show-bottom">{t('Bookopedia · Fictional data stored in this browser. No payments, emails or deliveries.','বুকোপিডিয়া · কাল্পনিক তথ্য এই ব্রাউজারে থাকে। কোনো লেনদেন, ইমেইল বা ডেলিভারি হবে না।')}</footer>
  </>;
}

export default function Showcase() {
  return <BrowserRouter><StoreProvider><Shell /></StoreProvider></BrowserRouter>;
}
