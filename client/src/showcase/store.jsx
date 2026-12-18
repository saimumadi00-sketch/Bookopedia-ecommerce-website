// FILE: showcase/store.jsx — the heart of the live store on the browser side. It loads ONE "snapshot" of everything
//   the current viewer may see (books, their cart, orders, notifications…) from the database, shares it with every page,
//   and runs every change (add to cart, checkout, admin actions) through database functions.
// Design patterns:
//   - Provider pattern (React Context): <StoreProvider> holds the data; pages read it with useStore().
//   - Facade: run(name, args) is the single entry point for every write. It calls the database function, then reloads
//     the snapshot, and shows errors as a toast. Pages never call Supabase directly for writes.
//   - Command: each write is a named command (store_cart, store_checkout, store_transition, …) with arguments.
//   - Observer (publish/subscribe): a Supabase Realtime channel pushes new notification rows, which triggers a reload,
//     and the window "focus" event refreshes stale data.
//   - Mutex / lock: the `pending` ref stops two writes running at once (prevents double-clicks placing two orders).
//   - Sequence token: `sequence` discards responses that arrive after a newer request (avoids race conditions).
// Connected to: App.jsx (wraps routes), lib/auth.jsx (who is signed in), lib/supabase.js (rpc, realtime),
//   every page and showcase component (useStore). Database: public.store_snapshot() and the store_* functions in
//   supabase/migrations/20261217*.sql; Row Level Security limits what each viewer gets.

// React hooks used below.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
// Navigation helpers for go().
import { useLocation, useNavigate } from 'react-router';
// Auth context: the signed-in account and the ready flag.
import { useAuth } from '../lib/auth.jsx';
// Shared Supabase client.
import { supabase } from '../lib/supabase.js';
// Styles shared by all showcase pages (cards, grids, toast, dark theme).
import './showcase.css';

// The context object.
const Store = createContext(null);
// useStore: custom hook every page uses to read the store.
export const useStore = () => useContext(Store);
// Empty snapshot used before loading and after sign-out (same shape, so pages never crash on missing arrays).
const empty = {books:[],users:[],orders:[],notifications:[],audit:[],sales:[],coupons:[],settings:{}};

// StoreProvider: loads and shares the store snapshot.
export function StoreProvider({children}) {
  // For go().
  const navigate = useNavigate();
  // Current URL (remembered when sending a visitor to sign in).
  const location = useLocation();
  // account = Supabase user; ready = session and role known.
  const {user:account, ready} = useAuth();
  // Viewer id (null for guests).
  const id = account?.id ?? null;
  // The last snapshot received from the database.
  const [snapshot,setSnapshot] = useState(null);
  // Load error message (shown by Layout with "Try again").
  const [error,setError] = useState('');
  // True while a write (run) is in progress; pages disable their buttons.
  const [busy,setBusy] = useState(false);
  // Write lock (a ref, so it changes without re-rendering).
  const pending = useRef(false);
  // Time of the last successful load (milliseconds).
  const loadedAt = useRef(0);
  // Request counter: only the newest load may update state.
  const sequence = useRef(0);
  // Recently viewed books for guests (kept in memory only; signed-in customers store theirs in the database).
  const [guestRecent,setGuestRecent] = useState([]);
  // Language ('en' or 'bn'), remembered in localStorage.
  const [lang,setLang] = useState(() => localStorage.getItem('bookopedia.language') || 'en');
  // Dark theme on/off, remembered in localStorage.
  const [dark,setDark] = useState(() => localStorage.getItem('bookopedia.theme') === 'dark');
  // Current toast message.
  const [message,setMessage] = useState(null);
  // notify(text): show a toast. useCallback keeps the same function between renders.
  const notify = useCallback(text => setMessage({text}), []);
  // Use the snapshot only if it was made for the current viewer (prevents showing the previous user's data).
  const db = snapshot?.viewer === id ? snapshot : empty;
  // The viewer's own record (role, cart, wishlist, addresses…) inside the snapshot.
  const user = db.users.find(u => u.id === id) || null;
  // t(en, bn): returns the text for the current language (simple two-language translation).
  const t = (en,bn) => lang === 'bn' ? bn : en;

  // Save language and theme choices and update the <html lang> attribute (screen readers and fonts use it).
  useEffect(() => {
    // Remember the language.
    localStorage.setItem('bookopedia.language',lang);
    // Remember the theme.
    localStorage.setItem('bookopedia.theme',dark ? 'dark' : 'light');
    // <html lang="en"> or <html lang="bn">.
    document.documentElement.lang = lang;
  },[lang,dark]);
  // Hide the toast after 4.2 seconds.
  useEffect(() => {
    // Nothing shown → nothing to do.
    if (!message) return;
    // Clear it later.
    const timer = setTimeout(() => setMessage(null),4200);
    // A new message cancels the old timer.
    return () => clearTimeout(timer);
  },[message]);

  // refresh(): load a fresh snapshot from the database.
  const refresh = useCallback(async () => {
    // Wait until auth is ready (the snapshot depends on who is signed in).
    if (!ready) return;
    // Take a ticket for this request.
    const ticket = ++sequence.current;
    // Load and handle errors.
    try {
      // Calls public.store_snapshot(): one JSON object with everything this viewer may see.
      const {data,error} = await supabase.rpc('store_snapshot');
      // A newer request started meanwhile → ignore this outdated answer.
      if (ticket !== sequence.current) return;
      // Database error → handled below.
      if (error) throw error;
      // The database says the snapshot is for a different user than the app thinks → stop.
      if (data.viewer !== id) throw Error('Your session changed. Please reload.');
      // Store it; every page re-renders with the new data.
      setSnapshot(data);
      // Clear any old error.
      setError('');
      // Remember when we loaded.
      loadedAt.current = Date.now();
    // Load failed.
    } catch (err) {
      // Outdated request → ignore.
      if (ticket !== sequence.current) return;
      // Layout shows this with a retry button.
      setError(err.message || 'Could not load the store.');
      // Drop the stale data.
      setSnapshot(null);
    }
  },[id,ready]);

  // Load on start and whenever the viewer changes; also set up the focus and realtime listeners.
  useEffect(() => {
    // Initial load.
    refresh();
    // Reload unless a write is in progress (run() reloads by itself afterwards).
    const focus = () => { if (!pending.current) refresh(); };
    // The snapshot holds the whole store, so tab switches reuse a copy under a minute old.
    // Returning to the tab reloads only if the data is older than 60 seconds.
    const onFocus = () => { if (Date.now() - loadedAt.current > 60000) focus(); };
    // Listen for the window regaining focus.
    window.addEventListener('focus',onFocus);
    // Signed-in users: subscribe to new rows in their notifications (Supabase Realtime, Observer pattern).
    const channel = id && ready ? supabase.channel('orders-' + id)
      // Any INSERT into public.notifications for this user → reload (e.g. an admin shipped their order).
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.' + id},focus)
      // Open the realtime connection; guests get no channel.
      .subscribe() : null;
    // Cleanup when the viewer changes or the app unmounts.
    return () => {
      // Invalidate any in-flight load.
      sequence.current++;
      // Remove the focus listener.
      window.removeEventListener('focus',onFocus);
      // Close the realtime channel.
      if (channel) supabase.removeChannel(channel);
    };
  },[id,ready,refresh]);

  // run(name, args): the Facade for every write. Returns {ok, data}.
  const run = useCallback(async (name,args) => {
    // Another write is still running → refuse (prevents double submissions).
    if (pending.current) {
      // Tell the user.
      notify('Please wait for the previous change to finish.');
      // Not done.
      return {ok:false};
    }
    // Take the lock.
    pending.current = true;
    // Pages disable buttons while busy.
    setBusy(true);
    // Run the command.
    try {
      // e.g. supabase.rpc('store_cart', {p_book: 3, p_qty: 2}). The database checks role, stock, prices and rules.
      const {data,error} = await supabase.rpc(name,args);
      // A rule failed → its message is shown below.
      if (error) throw error;
      // Reload so every page shows the new state.
      await refresh();
      // Success, with any data the function returned (e.g. the receipt code).
      return {ok:true,data};
    // Failure.
    } catch (error) {
      // e.g. "Order total changed. Review your cart and try again."
      notify(error.message || 'Could not save changes.');
      // Not done.
      return {ok:false};
    // Always release the lock.
    } finally {
      // Unlock.
      pending.current = false;
      // Buttons enabled again.
      setBusy(false);
    }
  },[refresh,notify]);

  // go(page, bookId): small navigation helper used by showcase components.
  function go(page,bookId) {
    // 'account' → dashboard if signed in, otherwise login (remembering where we were).
    if (page === 'account') return navigate(id ? '/dashboard' : '/login',{state:{from:location.pathname+location.search}});
    // Look up the book's ISBN for book links.
    const isbn = db.books.find(b => b.id === bookId)?.isbn;
    // 'book' → /books/<isbn>.
    if (page === 'book' && isbn) return navigate('/books/'+encodeURIComponent(isbn));
    // Named pages ('home' → /books, 'inbox' → /notifications); otherwise '/'+page (e.g. 'admin' → /admin).
    navigate(({home:'/books',book:'/books',inbox:'/notifications'})[page] || '/'+page);
  }
  // Publish everything to the app. loaded = a real snapshot (not the empty placeholder) is available.
  return <Store.Provider value={{db,user,go,notify,lang,setLang,t,dark,setDark,guestRecent,setGuestRecent,run,refresh,busy,error,loaded:db !== empty}}>
    {/* Wrapper carrying the theme; CSS switches colours with [data-theme="dark"]. */}
    <div className="showcase" data-theme={dark ? 'dark' : 'light'}>
      {/* The whole app. */}
      {children}
      {/* Toast area: aria-live="polite" makes screen readers announce new messages. */}
      <div role="status" aria-live="polite">{message && <div className="show-toast">{message.text}</div>}</div>
    </div>
  </Store.Provider>;
}
