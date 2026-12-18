// FILE: pages/Inbox.jsx — the notifications page (/notifications): order updates and back-in-stock alerts.
// Design patterns:
//   - Command via the store's run(): marking as read calls the store_read database function, then the store refreshes.
//   - Observer (indirect): store.jsx listens to Supabase Realtime for new notification rows and refreshes, so new messages appear.
// Connected to: App.jsx (route, protected for any signed-in user), showcase/store.jsx (db.notifications, run, t).
// Database: notifications are created by store_notice() inside store_checkout / store_transition; store_read() marks them read.

// Store context.
import { useStore } from '../showcase/store.jsx';

// Inbox page component.
export default function Inbox() {
  // db = snapshot; run = call a database function; t = translate EN/BN.
  const {db, run, t} = useStore();
  // This user's notifications (newest first, as provided by store_snapshot).
  const notes = db.notifications;
  // read(id): mark one notification read; read() with no id marks all read (p_id null).
  const read = (id = null) => run('store_read', {p_id:id});
  // Page markup.
  return <section className="show-stack">
    {/* Heading row. */}
    <div className="show-row">
      {/* Page title. */}
      <h1>{t('Notifications','বিজ্ঞপ্তি')}</h1>
      {/* "Mark all read" appears only when something is unread. */}
      {notes.some(n => !n.read) && <button className="btn btn--sm" onClick={() => read()}>{t('Mark all read','সব পড়া হয়েছে')}</button>}
    </div>
    {/* Empty state. */}
    {!notes.length && <p>{t('New activity will appear here.','নতুন বার্তা এখানে দেখানো হবে।')}</p>}
    {/* One card per notification. */}
    {notes.map(n => <article className="show-card show-row" key={n.id}>
      {/* Text and time. */}
      <div>
        {/* Unread messages are bold. */}
        <p>{n.read ? n.text : <strong>{n.text}</strong>}</p>
        {/* Machine-readable time (dateTime) and a localised display (English or Bangla date format). */}
        <time className="show-muted" dateTime={n.date}>{new Date(n.date).toLocaleString(t('en-BD','bn-BD'))}</time>
      </div>
      {/* Per-message "Mark read" button. */}
      {!n.read && <button className="btn btn--sm" onClick={() => read(n.id)}>{t('Mark read','পড়েছি')}</button>}
    </article>)}
  </section>;
}
