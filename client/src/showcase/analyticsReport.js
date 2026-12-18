// FILE: showcase/analyticsReport.js — the sales report calculations and the CSV export, as pure functions.
// Design patterns:
//   - Pure functions (input → output, no side effects): easy to unit test (analytics.test.js, showcase.test.js).
//   - Aggregation with Maps: totals per period, book, genre and customer are built in one pass over the orders.
//   - Defensive output: csvCell() neutralises spreadsheet formula injection.
// Connected to: showcase/Analytics.jsx (analyticsReport, rate, reportCsv), tests.
// Time zone: every period boundary is calculated in Bangladesh time (UTC+6), whatever the viewer's computer is set to.

// Milliseconds in one day.
const day = 86400000;
// Bangladesh is UTC+6 all year (no daylight saving), in milliseconds.
const dhakaOffset = 6 * 3600000;

// Shift to Dhaka wall time, then use UTC methods regardless of the browser's zone.
// periodStart: the start (midnight Dhaka time) of the day, week (Monday) or month containing `timestamp`.
function periodStart(timestamp, interval) {
  // Move the clock to Dhaka time.
  const date = new Date(timestamp + dhakaOffset);
  // Midnight of that day.
  date.setUTCHours(0, 0, 0, 0);
  // Weekly: go back to Monday ((day + 6) % 7 = days since Monday).
  if (interval === 'weekly') date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  // Monthly: the 1st of the month.
  if (interval === 'monthly') date.setUTCDate(1);
  // Used as a Map key.
  return date.getTime();
}

// add: add `amount` to the row for `id` in `map` (creating it with `name` if new).
function add(map, id, name, amount) {
  // Existing row or a new one.
  const row = map.get(id) ?? { name, amount: 0 };
  // Accumulate.
  row.amount += amount;
  // Save.
  map.set(id, row);
}

// rank: the rows of a map sorted by amount, largest first.
function rank(map) {
  // Highest first.
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

// analyticsReport: builds every number the Analytics page shows. db = store snapshot; interval = daily|weekly|monthly.
export function analyticsReport(db, interval, now = Date.now()) {
  // How many periods to show: 7 days, 8 weeks or 12 months.
  const count = { daily: 7, weekly: 8, monthly: 12 }[interval];
  // period start time → { date, paid, pending }.
  const periods = new Map();
  // Start of the current period.
  const current = periodStart(now, interval);
  // Create empty periods, oldest first.
  for (let i = count - 1; i >= 0; i--) {
    // Copy of the current start.
    const date = new Date(current);
    // Monthly: i months back.
    if (interval === 'monthly') date.setUTCMonth(date.getUTCMonth() - i);
    // Daily/weekly: i days or i weeks back.
    else date.setUTCDate(date.getUTCDate() - i * (interval === 'weekly' ? 7 : 1));
    // YYYY-MM-DD label with zero totals.
    periods.set(date.getTime(), { date: date.toISOString().slice(0, 10), paid: 0, pending: 0 });
  }

  // book id → book (for genres).
  const catalogue = new Map(db.books.map(book => [book.id, book]));
  // user id → name (for top customers).
  const names = new Map(db.users.map(user => [user.id, user.name]));
  // Copies per book.
  const books = new Map();
  // Copies per genre.
  const genres = new Map();
  // Money per customer.
  const customers = new Map();
  // Copies sold per book in the last 30 days (for the restock forecast).
  const demand = new Map();
  // Order counters and units sold.
  let placed = 0, cancelled = 0, delivered = 0, returned = 0, units = 0;
  // Money totals.
  let paid = 0, pending = 0;
  // One pass over all orders.
  for (const order of db.orders) {
    // Order time in milliseconds.
    const time = Date.parse(order.date);
    // Skip bad dates and future dates.
    if (!Number.isFinite(time) || time > now) continue;
    // The period this order belongs to (undefined if older than the window).
    const period = periods.get(periodStart(time, interval));
    // Fields used below.
    const { status, total } = order;
    // Rate counters only count orders inside the window.
    if (period) {
      // Every order placed.
      placed++;
      // Cancelled.
      if (status === 'cancelled') cancelled++;
      // Reached the customer (including later return states).
      if (['delivered', 'requested', 'approved', 'rejected', 'refunded'].includes(status)) delivered++;
      // Returned.
      if (['approved', 'refunded'].includes(status)) returned++;
    }
    // Cancelled and refunded orders are not sales.
    if (status === 'cancelled' || status === 'refunded') continue;
    // Money inside the window.
    if (period) {
      // Paid orders (delivered cash, or simulated online payment).
      if (order.paid) {
        // Period paid total.
        period.paid += total;
        // Overall paid total.
        paid += total;
      // Not yet paid (cash still to collect).
      } else {
        // Period pending total.
        period.pending += total;
        // Overall pending total.
        pending += total;
      }
      // Top customers by money (name, or id if the name is unknown).
      add(customers, order.userId, names.get(order.userId) || order.userId, total);
    }
    // Each line of the order.
    for (const { bookId, title, qty } of order.items) {
      // Last-30-day demand (even outside the display window).
      if (time >= now - 30 * day) demand.set(bookId, (demand.get(bookId) ?? 0) + qty);
      // The rest only counts inside the window.
      if (!period) continue;
      // Copies sold.
      units += qty;
      // Bestsellers.
      add(books, bookId, title, qty);
      // Genre of the book ('—' if unknown).
      const genre = catalogue.get(bookId)?.genre || '—';
      // Top genres.
      add(genres, genre, genre, qty);
    }
  }

  // Retail value and copies of active stock.
  let value = 0, stock = 0;
  // Restock forecast for every active (not archived) book.
  const inventory = db.books.filter(book => !book.archived).map(book => {
    // Total copies.
    stock += book.stock;
    // Total retail value.
    value += book.stock * book.price;
    // Copies sold in 30 days.
    const sold = demand.get(book.id) ?? 0;
    // At/below the threshold → 0 (restock now); no sales → null (unknown); otherwise days until the threshold at this pace.
    const days = book.stock <= book.threshold ? 0
      // (stock above threshold) ÷ (sales per day), rounded up.
      : sold ? Math.ceil((book.stock - book.threshold) * 30 / sold) : null;
    // Row for the table.
    return { title: book.title, stock: book.stock, threshold: book.threshold, sold, days };
  // Most urgent first; unknown (null) last.
  }).sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity));

  // The report object.
  return {
    // Period rows, and today's Dhaka date (end of the range).
    periods: [...periods.values()], through: new Date(now + dhakaOffset).toISOString().slice(0, 10),
    // Counters and totals.
    placed, cancelled, delivered, returned, units, paid, pending, sales: paid + pending,
    // Rankings, stock summary and forecast.
    books: rank(books), genres: rank(genres), customers: rank(customers), stock, value, inventory,
  };
}

// rate: count/base as a percentage with 1 decimal ("12.5%"), or "—" when base is 0.
export function rate(count, base) {
  // Avoid dividing by zero.
  return base ? (100 * count / base).toFixed(1) + '%' : '—';
}

// csvCell: one CSV cell, quoted. Text starting with = + @ or - gets a leading apostrophe so Excel won't run it as a formula
// (protection against CSV/formula injection, e.g. a book title "=HYPERLINK(...)").
function csvCell(value) {
  // Cell text.
  const text = String(value);
  // Only strings (numbers like -5 stay numbers).
  const prefix = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? "'" : '';
  // Wrap in quotes and double any inner quotes (the CSV standard).
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

// reportCsv: the whole report as CSV text (several small tables separated by blank rows).
export function reportCsv(r, interval) {
  // Rows of cells.
  const rows = [
    // Summary heading.
    ['Interval', 'From (Dhaka)', 'Through (Dhaka)', 'Sales (BDT)', 'Paid', 'Pending', 'Units'],
    // Summary values.
    [interval, r.periods[0].date, r.through, r.sales, r.paid, r.pending, r.units],
    // Rates heading.
    ['Placed', 'Cancelled', 'Cancellation rate', 'Delivered', 'Approved or refunded', 'Return rate'],
    // Rates values.
    [r.placed, r.cancelled, rate(r.cancelled, r.placed), r.delivered, r.returned, rate(r.returned, r.delivered)],
    // Blank row, then the periods heading.
    [], ['Period starting', 'Paid (BDT)', 'Pending (BDT)', 'Sales (BDT)'],
    // One row per period.
    ...r.periods.map(p => [p.date, p.paid, p.pending, p.paid + p.pending]),
  ];
  // Rankings: books, genres, customers.
  for (const [label, list, unit] of [['Book', r.books, 'Units'], ['Genre', r.genres, 'Units'], ['Customer', r.customers, 'Sales (BDT)']]) {
    // Blank row and heading.
    rows.push([], [label, unit]);
    // One row per item.
    for (const row of list) rows.push([row.name, row.amount]);
  }
  // Inventory summary and forecast heading.
  rows.push([], ['Active stock', 'Retail value (BDT)'], [r.stock, r.value],
    // Forecast columns.
    ['Book', 'Stock', 'Threshold', 'Sold in 30 days', 'Days to threshold']);
  // Forecast rows (blank when unknown).
  for (const b of r.inventory) rows.push([b.title, b.stock, b.threshold, b.sold, b.days ?? '']);
  // \uFEFF (byte order mark) makes Excel read UTF-8 correctly (for ৳ and Bangla); rows end with Windows line breaks.
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
