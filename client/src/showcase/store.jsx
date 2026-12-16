import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router';
import { seed } from './data.js';

const key = 'bookopedia.showcase.v1';
const Store = createContext(null);
export const useStore = () => useContext(Store);

function read() {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.books) && saved.users?.length && saved.settings) return saved;
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
  return seed();
}

function preference(name, fallback) {
  try { return sessionStorage.getItem(key + name) ?? fallback; }
  catch { return fallback; }
}

export function StoreProvider({children}) {
  const navigate = useNavigate();
  const [db, setDb] = useState(read);
  const latest = useRef(db);
  const [temporary, setTemporary] = useState(false);
  const [actor, setActor] = useState(() => preference('.user', db.users[0].id));
  const [reader, setReader] = useState(() => preference('.reader', db.users[0].id));
  const [guestRecent, setGuestRecent] = useState([]);
  const [lang, setLang] = useState(() => preference('.lang', 'en'));
  const [dark, setDark] = useState(() => preference('.dark', 'false') === 'true');
  const [message, setMessage] = useState(null);
  const user = db.users.find(u => u.id === actor && !u.suspended) ?? null;
  const notify = useCallback(text => setMessage({text}), []);
  const go = useCallback((page, id) => {
    const query = new URLSearchParams({page});
    if (id != null) query.set('id', id);
    navigate('/showcase' + (page === 'home' ? '' : '?' + query));
  }, [navigate]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4200);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    try {
      sessionStorage.setItem(key + '.user', actor);
      sessionStorage.setItem(key + '.reader', reader);
      sessionStorage.setItem(key + '.lang', lang);
      sessionStorage.setItem(key + '.dark', String(dark));
    } catch { setTemporary(true); }
  }, [actor, reader, lang, dark]);

  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(latest.current));
    } catch { setTemporary(true); }
    function sync(event) {
      if (event.key !== key) return;
      latest.current = read();
      setDb(latest.current);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const update = useCallback(change => {
    const next = structuredClone(latest.current);
    try { change(next); }
    catch (error) { notify(error.message); return false; }
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        notify('Storage full. Remove a cover image or reset the demo.');
        return false;
      }
      setTemporary(true);
    }
    latest.current = next;
    setDb(next);
    return true;
  }, [notify]);

  function switchUser(id) {
    const next = db.users.find(u => u.id === id);
    if (next?.suspended) return notify('This demo account is suspended.');
    if (next?.role === 'customer') setReader(next.id);
    setActor(next?.id ?? '');
    setMessage(null);
    go(next?.role === 'admin' ? 'admin' : 'home');
  }

  function reset() {
    const fresh = seed();
    if (update(d => Object.assign(d, fresh))) {
      setActor(fresh.users[0].id);
      setReader(fresh.users[0].id);
      setGuestRecent([]);
      go('home');
      notify('Demo restored.');
    }
  }

  const t = (en, bn) => lang === 'bn' ? bn : en;
  return (
    <Store.Provider value={{db,user,reader,guestRecent,setGuestRecent,update,go,notify,switchUser,reset,lang,setLang,t,dark,setDark}}>
      <div className="showcase" data-theme={dark ? 'dark' : 'light'} lang={lang}>
        {temporary && <p role="alert">Temporary session. Changes may disappear when you reload.</p>}
        {children}
        <div role="status" aria-live="polite">{message && <div className="show-toast">{message.text}</div>}</div>
      </div>
    </Store.Provider>
  );
}
