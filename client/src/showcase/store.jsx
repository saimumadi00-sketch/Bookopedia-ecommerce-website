import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { supabase } from '../lib/supabase.js';
import './showcase.css';

const Store = createContext(null);
export const useStore = () => useContext(Store);
const empty = {books:[],users:[],orders:[],notifications:[],audit:[],sales:[],coupons:[],settings:{}};

export function StoreProvider({children}) {
  const navigate = useNavigate();
  const location = useLocation();
  const {user:account, ready} = useAuth();
  const id = account?.id ?? null;
  const [snapshot,setSnapshot] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const pending = useRef(false);
  const loadedAt = useRef(0);
  const sequence = useRef(0);
  const [guestRecent,setGuestRecent] = useState([]);
  const [lang,setLang] = useState(() => localStorage.getItem('bookopedia.language') || 'en');
  const [dark,setDark] = useState(() => localStorage.getItem('bookopedia.theme') === 'dark');
  const [message,setMessage] = useState(null);
  const notify = useCallback(text => setMessage({text}), []);
  const db = snapshot?.viewer === id ? snapshot : empty;
  const user = db.users.find(u => u.id === id) || null;
  const t = (en,bn) => lang === 'bn' ? bn : en;

  useEffect(() => {
    localStorage.setItem('bookopedia.language',lang);
    localStorage.setItem('bookopedia.theme',dark ? 'dark' : 'light');
    document.documentElement.lang = lang;
  },[lang,dark]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null),4200);
    return () => clearTimeout(timer);
  },[message]);

  const refresh = useCallback(async () => {
    if (!ready) return;
    const ticket = ++sequence.current;
    try {
      const {data,error} = await supabase.rpc('store_snapshot');
      if (ticket !== sequence.current) return;
      if (error) throw error;
      if (data.viewer !== id) throw Error('Your session changed. Please reload.');
      setSnapshot(data);
      setError('');
      loadedAt.current = Date.now();
    } catch (err) {
      if (ticket !== sequence.current) return;
      setError(err.message || 'Could not load the store.');
      setSnapshot(null);
    }
  },[id,ready]);

  useEffect(() => {
    refresh();
    const focus = () => { if (!pending.current) refresh(); };
    // The snapshot holds the whole store, so tab switches reuse a copy under a minute old.
    const onFocus = () => { if (Date.now() - loadedAt.current > 60000) focus(); };
    window.addEventListener('focus',onFocus);
    const channel = id && ready ? supabase.channel('orders-' + id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.' + id},focus)
      .subscribe() : null;
    return () => {
      sequence.current++;
      window.removeEventListener('focus',onFocus);
      if (channel) supabase.removeChannel(channel);
    };
  },[id,ready,refresh]);

  const run = useCallback(async (name,args) => {
    if (pending.current) {
      notify('Please wait for the previous change to finish.');
      return {ok:false};
    }
    pending.current = true;
    setBusy(true);
    try {
      const {data,error} = await supabase.rpc(name,args);
      if (error) throw error;
      await refresh();
      return {ok:true,data};
    } catch (error) {
      notify(error.message || 'Could not save changes.');
      return {ok:false};
    } finally {
      pending.current = false;
      setBusy(false);
    }
  },[refresh,notify]);

  function go(page,bookId) {
    if (page === 'account') return navigate(id ? '/dashboard' : '/login',{state:{from:location.pathname+location.search}});
    const isbn = db.books.find(b => b.id === bookId)?.isbn;
    if (page === 'book' && isbn) return navigate('/books/'+encodeURIComponent(isbn));
    navigate(({home:'/books',book:'/books',inbox:'/notifications'})[page] || '/'+page);
  }
  return <Store.Provider value={{db,user,go,notify,lang,setLang,t,dark,setDark,guestRecent,setGuestRecent,run,refresh,busy,error,loaded:db !== empty}}>
    <div className="showcase" data-theme={dark ? 'dark' : 'light'}>
      {children}
      <div role="status" aria-live="polite">{message && <div className="show-toast">{message.text}</div>}</div>
    </div>
  </Store.Provider>;
}
