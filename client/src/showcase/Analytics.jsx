import { useState } from 'react';
import { useStore } from './store.jsx';
import { analyticsReport, rate, reportCsv } from './analyticsReport.js';
import './analytics.css';

function download(report, interval) {
  const blob = new Blob([reportCsv(report, interval)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `bookopedia-${interval}-${report.through}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function Analytics() {
  const { db, user, t, lang } = useStore();
  const [interval, setIntervalType] = useState('daily');
  if (user?.role !== 'admin' || user.suspended) return null;

  const r = analyticsReport({...db, orders: db.orders.filter(order => !order.admin)}, interval);
  const locale = lang === 'bn' ? 'bn-BD' : 'en-BD';
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const money = value => '৳' + number.format(value);
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const label = iso => date.format(new Date(iso));
  const peak = Math.max(1, ...r.periods.map(p => p.paid + p.pending));
  const paid = t('Paid', 'পরিশোধিত');
  const pending = t('Pending', 'বকেয়া');
  const metrics = [
    [t('Sales', 'বিক্রয়'), money(r.sales)],
    [paid, money(r.paid)],
    [pending, money(r.pending)],
    [t('Copies sold', 'বিক্রীত কপি'), number.format(r.units)],
    [t('Cancellation rate', 'বাতিলের হার'), rate(r.cancelled, r.placed),
      `${r.cancelled} / ${r.placed} ${t('orders placed', 'মোট অর্ডার')}`],
    [t('Return rate', 'ফেরতের হার'), rate(r.returned, r.delivered),
      `${r.returned} ${t('approved or refunded', 'অনুমোদিত বা টাকা ফেরত')} / ${r.delivered} ${t('delivered', 'ডেলিভারি হয়েছে')}`],
  ];
  const rankings = [
    [t('Bestsellers', 'সর্বাধিক বিক্রীত বই'), r.books],
    [t('Top genres', 'জনপ্রিয় বিভাগ'), r.genres],
    [t('Top customers', 'শীর্ষ ক্রেতা'), r.customers, money],
  ];

  return <section className="show-stack show-analytics">
    <div className="show-row">
      <h1>{t('Store insights', 'দোকানের পরিসংখ্যান')}</h1>
      <button type="button" className="btn btn--red" onClick={() => download(r, interval)}>
        {t('Export CSV', 'CSV ডাউনলোড')}
      </button>
    </div>
    <div className="show-row" role="group" aria-label={t('Sales period', 'বিক্রয়ের সময়কাল')}>
      {[
        ['daily', t('Daily', 'দৈনিক')], ['weekly', t('Weekly', 'সাপ্তাহিক')], ['monthly', t('Monthly', 'মাসিক')],
      ].map(([key, text]) => <button key={key} type="button" aria-pressed={interval === key}
        className={interval === key ? 'btn btn--red' : 'btn'} onClick={() => setIntervalType(key)}>{text}</button>)}
      <span aria-live="polite">{label(r.periods[0].date)} – {label(r.through)} · {t('Dhaka', 'ঢাকা')}</span>
    </div>
    <p className="show-muted">{t(
      'Sales use order dates and include delivery after discounts. Cancelled and refunded orders are excluded from sales and rankings.',
      'অর্ডারের তারিখ অনুযায়ী ছাড়ের পর ডেলিভারি খরচসহ বিক্রয় দেখানো হয়েছে। বাতিল ও টাকা ফেরত দেওয়া অর্ডার বিক্রয় ও র‍্যাঙ্কিং থেকে বাদ।'
    )}</p>
    <div className="show-grid">
      {metrics.map(([title, value, note]) => <div key={title} className="show-card">
        {title}<strong className="analytics-value">{value}</strong>
        {note && <small className="show-muted">{note}</small>}
      </div>)}
    </div>
    <div className="show-card show-table" tabIndex={0}>
      <table>
        <caption>{t('Sales by payment status', 'পরিশোধের অবস্থা অনুযায়ী বিক্রয়')}</caption>
        <thead><tr>
          <th scope="col">{t('Starting', 'শুরু')}</th>
          <th scope="col"><span className="analytics-paid" />{paid}</th>
          <th scope="col"><span className="analytics-pending" />{pending}</th>
          <th scope="col">{t('Total', 'মোট')}</th>
        </tr></thead>
        <tbody>{r.periods.map(p => <tr key={p.date}>
          <th scope="row">{label(p.date)}</th>
          <td>{money(p.paid)}</td><td>{money(p.pending)}</td>
          <td className="analytics-total">{money(p.paid + p.pending)}
            <div className="analytics-track" aria-hidden="true">
              <span style={{ width: p.paid * 100 / peak + '%' }} />
              <span style={{ width: p.pending * 100 / peak + '%' }} />
            </div>
          </td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="show-grid">
      {rankings.map(([heading, rows, format]) => <div key={heading} className="show-card">
        <h3>{heading}</h3>
        {!rows.length && <p>{t('No sales this period', 'এই সময়ে বিক্রয় নেই')}</p>}
        <ol>{rows.slice(0, 5).map(({ name, amount }, i) => <li key={i}>
          {name} <strong>{format ? format(amount) : number.format(amount) + t(' copies', ' কপি')}</strong>
        </li>)}</ol>
      </div>)}
    </div>
    <h3>{t('Current inventory', 'বর্তমান মজুত')}</h3>
    <p>{number.format(r.stock)} {t('active copies at retail', 'বিক্রয়যোগ্য কপির খুচরা মূল্য')} · <strong>{money(r.value)}</strong></p>
    <p className="show-muted">{t(
      'Days to reach the restock threshold at the last 30 days’ sales pace. A dash means no recent sales.',
      'গত ৩০ দিনের বিক্রয়ের হারে মজুত নির্ধারিত সীমায় পৌঁছাতে যত দিন লাগবে। ড্যাশ মানে সাম্প্রতিক বিক্রয় নেই।'
    )}</p>
    <div className="show-card show-table" tabIndex={0}>
      <table>
        <caption>{t('Restock forecast', 'মজুতের পূর্বাভাস')}</caption>
        <thead><tr>{[t('Title', 'বই'), t('Stock', 'মজুত'), t('Threshold', 'সীমা'), t('Sold in 30 days', '৩০ দিনে বিক্রি'), t('Days left', 'বাকি দিন')]
          .map(text => <th key={text} scope="col">{text}</th>)}</tr></thead>
        <tbody>{r.inventory.map((b, i) => <tr key={i}>
          <th scope="row">{b.title}</th>
          <td>{number.format(b.stock)}</td><td>{number.format(b.threshold)}</td><td>{number.format(b.sold)}</td>
          <td>{b.days === 0 ? <strong>{t('Restock now', 'এখনই মজুত করুন')}</strong>
            : b.days === null ? '—' : number.format(b.days)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
