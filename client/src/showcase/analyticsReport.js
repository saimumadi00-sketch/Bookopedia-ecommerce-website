const day = 86400000;
const dhakaOffset = 6 * 3600000;

// Shift to Dhaka wall time, then use UTC methods regardless of the browser's zone.
function periodStart(timestamp, interval) {
  const date = new Date(timestamp + dhakaOffset);
  date.setUTCHours(0, 0, 0, 0);
  if (interval === 'weekly') date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  if (interval === 'monthly') date.setUTCDate(1);
  return date.getTime();
}

function add(map, id, name, amount) {
  const row = map.get(id) ?? { name, amount: 0 };
  row.amount += amount;
  map.set(id, row);
}

function rank(map) {
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export function analyticsReport(db, interval, now = Date.now()) {
  const count = { daily: 7, weekly: 8, monthly: 12 }[interval];
  const periods = new Map();
  const current = periodStart(now, interval);
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(current);
    if (interval === 'monthly') date.setUTCMonth(date.getUTCMonth() - i);
    else date.setUTCDate(date.getUTCDate() - i * (interval === 'weekly' ? 7 : 1));
    periods.set(date.getTime(), { date: date.toISOString().slice(0, 10), paid: 0, pending: 0 });
  }

  const catalogue = new Map(db.books.map(book => [book.id, book]));
  const names = new Map(db.users.map(user => [user.id, user.name]));
  const books = new Map();
  const genres = new Map();
  const customers = new Map();
  const demand = new Map();
  let placed = 0, cancelled = 0, delivered = 0, returned = 0, units = 0;
  let paid = 0, pending = 0;
  for (const order of db.orders) {
    const time = Date.parse(order.date);
    if (!Number.isFinite(time) || time > now) continue;
    const period = periods.get(periodStart(time, interval));
    const { status, total } = order;
    if (period) {
      placed++;
      if (status === 'cancelled') cancelled++;
      if (['delivered', 'requested', 'approved', 'rejected', 'refunded'].includes(status)) delivered++;
      if (['approved', 'refunded'].includes(status)) returned++;
    }
    if (status === 'cancelled' || status === 'refunded') continue;
    if (period) {
      if (order.paid) {
        period.paid += total;
        paid += total;
      } else {
        period.pending += total;
        pending += total;
      }
      add(customers, order.userId, names.get(order.userId) || order.userId, total);
    }
    for (const { bookId, title, qty } of order.items) {
      if (time >= now - 30 * day) demand.set(bookId, (demand.get(bookId) ?? 0) + qty);
      if (!period) continue;
      units += qty;
      add(books, bookId, title, qty);
      const genre = catalogue.get(bookId)?.genre || '—';
      add(genres, genre, genre, qty);
    }
  }

  let value = 0, stock = 0;
  const inventory = db.books.filter(book => !book.archived).map(book => {
    stock += book.stock;
    value += book.stock * book.price;
    const sold = demand.get(book.id) ?? 0;
    const days = book.stock <= book.threshold ? 0
      : sold ? Math.ceil((book.stock - book.threshold) * 30 / sold) : null;
    return { title: book.title, stock: book.stock, threshold: book.threshold, sold, days };
  }).sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity));

  return {
    periods: [...periods.values()], through: new Date(now + dhakaOffset).toISOString().slice(0, 10),
    placed, cancelled, delivered, returned, units, paid, pending, sales: paid + pending,
    books: rank(books), genres: rank(genres), customers: rank(customers), stock, value, inventory,
  };
}

export function rate(count, base) {
  return base ? (100 * count / base).toFixed(1) + '%' : '—';
}

function csvCell(value) {
  const text = String(value);
  const prefix = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? "'" : '';
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

export function reportCsv(r, interval) {
  const rows = [
    ['Interval', 'From (Dhaka)', 'Through (Dhaka)', 'Sales (BDT)', 'Paid', 'Pending', 'Units'],
    [interval, r.periods[0].date, r.through, r.sales, r.paid, r.pending, r.units],
    ['Placed', 'Cancelled', 'Cancellation rate', 'Delivered', 'Approved or refunded', 'Return rate'],
    [r.placed, r.cancelled, rate(r.cancelled, r.placed), r.delivered, r.returned, rate(r.returned, r.delivered)],
    [], ['Period starting', 'Paid (BDT)', 'Pending (BDT)', 'Sales (BDT)'],
    ...r.periods.map(p => [p.date, p.paid, p.pending, p.paid + p.pending]),
  ];
  for (const [label, list, unit] of [['Book', r.books, 'Units'], ['Genre', r.genres, 'Units'], ['Customer', r.customers, 'Sales (BDT)']]) {
    rows.push([], [label, unit]);
    for (const row of list) rows.push([row.name, row.amount]);
  }
  rows.push([], ['Active stock', 'Retail value (BDT)'], [r.stock, r.value],
    ['Book', 'Stock', 'Threshold', 'Sold in 30 days', 'Days to threshold']);
  for (const b of r.inventory) rows.push([b.title, b.stock, b.threshold, b.sold, b.days ?? '']);
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
