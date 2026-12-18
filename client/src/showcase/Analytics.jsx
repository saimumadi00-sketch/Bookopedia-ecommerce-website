// FILE: showcase/Analytics.jsx — the admin "Store insights" page (/analytics): sales totals, paid vs pending,
//   cancellation and return rates, sales per period, bestsellers, top genres and customers, a restock forecast, CSV export.
// Design patterns:
//   - Separation of calculation and presentation: all the maths is in analyticsReport.js (pure and tested);
//     this component only formats and displays the report.
//   - Intl API for locale formatting: numbers and dates in English or Bangla.
// Connected to: App.jsx (route "analytics", admin only), showcase/store.jsx (db, user, t, lang),
//   showcase/analyticsReport.js (analyticsReport, rate, reportCsv), analytics.css.

// Selected interval.
import { useState } from 'react';
// Store context.
import { useStore } from './store.jsx';
// Report maths and CSV export.
import { analyticsReport, rate, reportCsv } from './analyticsReport.js';
// Page styles.
import './analytics.css';

// download: save the report as a CSV file in the browser.
function download(report, interval) {
  // Build the file in memory.
  const blob = new Blob([reportCsv(report, interval)], { type: 'text/csv;charset=utf-8' });
  // A temporary link.
  const link = document.createElement('a');
  // Temporary URL for the file.
  link.href = URL.createObjectURL(blob);
  // File name, e.g. bookopedia-daily-2026-12-18.csv.
  link.download = `bookopedia-${interval}-${report.through}.csv`;
  // Start the download.
  link.click();
  // Free the temporary URL shortly after.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Analytics page component.
export default function Analytics() {
  // Store data.
  const { db, user, t, lang } = useStore();
  // 'daily' | 'weekly' | 'monthly'.
  const [interval, setIntervalType] = useState('daily');
  // Only active admins.
  if (user?.role !== 'admin' || user.suspended) return null;

  // Build the report, excluding old orders placed from admin accounts (test data).
  const r = analyticsReport({...db, orders: db.orders.filter(order => !order.admin)}, interval);
  // Formatting locale.
  const locale = lang === 'bn' ? 'bn-BD' : 'en-BD';
  // Number formatter (up to 2 decimals).
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  // ৳ prefix.
  const money = value => '৳' + number.format(value);
  // Date formatter; period dates are already Dhaka dates, so they are shown as UTC to avoid shifting.
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  // ISO date → display text.
  const label = iso => date.format(new Date(iso));
  // Largest period total (at least 1), used to scale the bars.
  const peak = Math.max(1, ...r.periods.map(p => p.paid + p.pending));
  // Column label.
  const paid = t('Paid', 'পরিশোধিত');
  // Column label (unpaid cash orders).
  const pending = t('Pending', 'বকেয়া');
  // Headline cards: [title, value, optional note].
  const metrics = [
    // All counted sales.
    [t('Sales', 'বিক্রয়'), money(r.sales)],
    // Already paid.
    [paid, money(r.paid)],
    // Cash still to collect.
    [pending, money(r.pending)],
    // Books sold.
    [t('Copies sold', 'বিক্রীত কপি'), number.format(r.units)],
    // Cancelled / placed.
    [t('Cancellation rate', 'বাতিলের হার'), rate(r.cancelled, r.placed),
      `${r.cancelled} / ${r.placed} ${t('orders placed', 'মোট অর্ডার')}`],
    // Returned / delivered.
    [t('Return rate', 'ফেরতের হার'), rate(r.returned, r.delivered),
      `${r.returned} ${t('approved or refunded', 'অনুমোদিত বা টাকা ফেরত')} / ${r.delivered} ${t('delivered', 'ডেলিভারি হয়েছে')}`],
  ];
  // Top-5 lists: [heading, rows, optional formatter].
  const rankings = [
    // By copies.
    [t('Bestsellers', 'সর্বাধিক বিক্রীত বই'), r.books],
    // By copies.
    [t('Top genres', 'জনপ্রিয় বিভাগ'), r.genres],
    // By money spent.
    [t('Top customers', 'শীর্ষ ক্রেতা'), r.customers, money],
  ];

  // Page markup.
  return <section className="show-stack show-analytics">
    {/* Title row with the CSV export button. */}
    <div className="show-row">
      <h1>{t('Store insights', 'দোকানের পরিসংখ্যান')}</h1>
      <button type="button" className="btn btn--red" onClick={() => download(r, interval)}>
        {t('Export CSV', 'CSV ডাউনলোড')}
      </button>
    </div>
    {/* Interval toggle and the date range covered. */}
    <div className="show-row" role="group" aria-label={t('Sales period', 'বিক্রয়ের সময়কাল')}>
      {/* Three toggle buttons. */}
      {[
        ['daily', t('Daily', 'দৈনিক')], ['weekly', t('Weekly', 'সাপ্তাহিক')], ['monthly', t('Monthly', 'মাসিক')],
      ].map(([key, text]) => <button key={key} type="button" aria-pressed={interval === key}
        className={interval === key ? 'btn btn--red' : 'btn'} onClick={() => setIntervalType(key)}>{text}</button>)}
      {/* Range, announced when it changes. */}
      <span aria-live="polite">{label(r.periods[0].date)} – {label(r.through)} · {t('Dhaka', 'ঢাকা')}</span>
    </div>
    {/* How the numbers are counted. */}
    <p className="show-muted">{t(
      'Sales use order dates and include delivery after discounts. Cancelled and refunded orders are excluded from sales and rankings.',
      'অর্ডারের তারিখ অনুযায়ী ছাড়ের পর ডেলিভারি খরচসহ বিক্রয় দেখানো হয়েছে। বাতিল ও টাকা ফেরত দেওয়া অর্ডার বিক্রয় ও র‍্যাঙ্কিং থেকে বাদ।'
    )}</p>
    {/* Headline cards. */}
    <div className="show-grid">
      {metrics.map(([title, value, note]) => <div key={title} className="show-card">
        {title}<strong className="analytics-value">{value}</strong>
        {note && <small className="show-muted">{note}</small>}
      </div>)}
    </div>
    {/* Sales per period table with a small stacked bar (tabIndex lets keyboard users scroll it). */}
    <div className="show-card show-table" tabIndex={0}>
      <table>
        {/* Table title for screen readers. */}
        <caption>{t('Sales by payment status', 'পরিশোধের অবস্থা অনুযায়ী বিক্রয়')}</caption>
        {/* Column headings with colour keys. */}
        <thead><tr>
          <th scope="col">{t('Starting', 'শুরু')}</th>
          <th scope="col"><span className="analytics-paid" />{paid}</th>
          <th scope="col"><span className="analytics-pending" />{pending}</th>
          <th scope="col">{t('Total', 'মোট')}</th>
        </tr></thead>
        {/* One row per period. */}
        <tbody>{r.periods.map(p => <tr key={p.date}>
          {/* Period start date. */}
          <th scope="row">{label(p.date)}</th>
          {/* Paid and pending amounts. */}
          <td>{money(p.paid)}</td><td>{money(p.pending)}</td>
          {/* Total plus a bar scaled to the peak period (decorative, hidden from screen readers). */}
          <td className="analytics-total">{money(p.paid + p.pending)}
            <div className="analytics-track" aria-hidden="true">
              <span style={{ width: p.paid * 100 / peak + '%' }} />
              <span style={{ width: p.pending * 100 / peak + '%' }} />
            </div>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    {/* Top-5 ranking cards. */}
    <div className="show-grid">
      {rankings.map(([heading, rows, format]) => <div key={heading} className="show-card">
        <h3>{heading}</h3>
        {!rows.length && <p>{t('No sales this period', 'এই সময়ে বিক্রয় নেই')}</p>}
        <ol>{rows.slice(0, 5).map(({ name, amount }, i) => <li key={i}>
          {name} <strong>{format ? format(amount) : number.format(amount) + t(' copies', ' কপি')}</strong>
        </li>)}</ol>
      </div>)}
    </div>
    {/* Inventory value. */}
    <h3>{t('Current inventory', 'বর্তমান মজুত')}</h3>
    <p>{number.format(r.stock)} {t('active copies at retail', 'বিক্রয়যোগ্য কপির খুচরা মূল্য')} · <strong>{money(r.value)}</strong></p>
    {/* How the restock forecast works. */}
    <p className="show-muted">{t(
      'Days to reach the restock threshold at the last 30 days’ sales pace. A dash means no recent sales.',
      'গত ৩০ দিনের বিক্রয়ের হারে মজুত নির্ধারিত সীমায় পৌঁছাতে যত দিন লাগবে। ড্যাশ মানে সাম্প্রতিক বিক্রয় নেই।'
    )}</p>
    {/* Restock forecast table, most urgent first. */}
    <div className="show-card show-table" tabIndex={0}>
      <table>
        <caption>{t('Restock forecast', 'মজুতের পূর্বাভাস')}</caption>
        <thead><tr>{[t('Title', 'বই'), t('Stock', 'মজুত'), t('Threshold', 'সীমা'), t('Sold in 30 days', '৩০ দিনে বিক্রি'), t('Days left', 'বাকি দিন')]
          .map(text => <th key={text} scope="col">{text}</th>)}</tr></thead>
        <tbody>{r.inventory.map((b, i) => <tr key={i}>
          <th scope="row">{b.title}</th>
          <td>{number.format(b.stock)}</td><td>{number.format(b.threshold)}</td><td>{number.format(b.sold)}</td>
          {/* 0 = already at/below the threshold; null = no recent sales (dash); otherwise the number of days. */}
          <td>{b.days === 0 ? <strong>{t('Restock now', 'এখনই মজুত করুন')}</strong>
            : b.days === null ? '—' : number.format(b.days)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
