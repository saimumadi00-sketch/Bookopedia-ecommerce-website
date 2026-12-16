import { useStore } from '../showcase/store.jsx';

export default function Inbox() {
  const {db, run, t} = useStore();
  const notes = db.notifications;
  const read = (id = null) => run('store_read', {p_id:id});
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
