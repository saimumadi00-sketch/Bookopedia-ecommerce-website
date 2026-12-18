// FILE: showcase/browse.js — catalogue logic: forgiving search, "has this user bought this book?", and recommendation shelves.
// Design patterns:
//   - Pure functions (no React, no network), unit-tested in browse.test.js.
//   - Scoring / ranking algorithm: shelves() scores books (sales, co-purchases, favourite genres) and keeps the top 4.
// Connected to: showcase/Browse.jsx (matches, purchased, shelves), showcase/Admin.jsx (matches for inventory search),
//   tests (addToCart is test-only; the live cart goes through the store_cart database function).

// addToCart (TESTS ONLY): add one copy to an in-memory cart, refusing to exceed the stock.
export function addToCart(reader, book, t) {
  // Existing line for this book, if any.
  const line = reader.cart.find(i => i.bookId === book.id)
  // Already at the stock limit.
  if ((line?.qty || 0) >= book.stock) throw Error(t('Stock limit reached', 'মজুত সীমা শেষ'))
  // Existing line → one more copy.
  if (line) line.qty++
  // Otherwise → a new line with one copy.
  else reader.cart.push({bookId: book.id, qty: 1})
}

// normalize: Unicode-normalise, lower-case, and turn Bangla digits ০–৯ into 0–9, so "৯৭৮" matches "978".
const normalize = text => text.normalize().toLowerCase().replace(/[০-৯]/g, n => n.charCodeAt(0) - 0x9e6)
// words: split text into words made of letters, combining marks (needed for Bangla) and digits.
const words = text => normalize(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)

// Allow one insertion, deletion, substitution or adjacent swap.
// closeWord: true if two words differ by one small typo (only for words of 4+ letters, to avoid false matches).
function closeWord(a, b) {
  // Short words, or lengths differing by more than one → not close.
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  // Position of the first difference.
  let i = 0
  // Skip the common beginning.
  while (i < a.length && a[i] === b[i]) i++
  // Different lengths: skipping one character in the longer word must make the rests equal (insertion/deletion).
  if (a.length !== b.length)
    // Compare what is left after skipping.
    return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length))
  // Same length: one substituted character…
  return a.slice(i + 1) === b.slice(i + 1) ||
    // …or two neighbouring characters swapped ("hte" vs "the").
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

// matches: does `book` match the search `query`? Used by the catalogue and the admin inventory search.
export function matches(book, query) {
  // Search words.
  const terms = words(query)
  // Empty search matches everything.
  if (!terms.length) return true
  // The book's ISBN as digits only.
  const isbn = normalize(String(book.isbn)).replace(/\D/g, '')
  // The query is only digits, spaces and dashes → an ISBN search (partial match allowed).
  if (/^[\d\s-]+$/.test(normalize(query))) return isbn.includes(terms.join(''))
  // Searchable words of the book: title, author, genre, ISBN.
  const tokens = words([book.title, book.author, book.genre, isbn].join(' '))
  // Every search word must appear in some book word (as part of it, or with one typo).
  return terms.every(term => tokens.some(token => token.includes(term) || closeWord(term, token)))
}

// purchased: has this user received this book? (Reviews are allowed only after delivery — "verified purchase".)
export function purchased(orders, userId, bookId) {
  // An order by this user that was delivered (or delivered then return-rejected) containing the book.
  return orders.some(o => o.userId === userId && ['delivered', 'rejected'].includes(o.status)
    // The order contains this book.
    && o.items.some(item => item.bookId === bookId))
}

// shelves: builds the recommendation rows for the Browse page.
//   books = visible books; orders = the viewer's orders; user = viewer (or {recent} for guests);
//   current = the book being viewed (or false); now = current time; allSales = anonymous sales lines for trends.
export function shelves(books, orders, user, current, now = Date.now(), allSales = orders) {
  // Counters: copies sold (30 days), co-purchase counts, genre preference scores, books the user already owns.
  const sales = new Map(), pairs = new Map(), genres = new Map(), owned = new Set()
  // count: add n to map[key].
  const count = (map, key, n) => map.set(key, (map.get(key) || 0) + n)
  // Fast lookup of books by id.
  const byId = new Map(books.map(b => [b.id, b]))
  // Recently viewed books (ids → book objects, skipping missing ones).
  const recent = (user?.recent || []).map(id => byId.get(id)).filter(Boolean)
  // Viewing a book counts 1 point towards its genre.
  for (const book of recent) count(genres, book.genre, 1)
  // Orders that count as real sales (not cancelled, returned or refunded).
  const active = order => !['cancelled', 'approved', 'refunded'].includes(order.status)
  // Go through every sale.
  for (const order of allSales) {
    // Skip non-sales.
    if (!active(order)) continue
    // Does this order contain the book being viewed? (then its other books are "bought together")
    const together = current && order.items.some(i => i.bookId === current.id)
    // Each line of the order.
    for (const item of order.items) {
      // The book.
      const book = byId.get(item.bookId)
      // Book hidden or removed → skip.
      if (!book) continue
      // Count copies sold in the last 30 days (86,400,000 ms = one day).
      if (Date.parse(order.date) >= now - 30 * 86400000) count(sales, book.id, item.qty)
      // Count co-purchases.
      if (together) count(pairs, book.id, 1)
    }
  }
  // The viewer's own purchases.
  for (const order of orders) {
    // Only this user's real sales.
    if (!user?.id || order.userId !== user.id || !active(order)) continue
    // Each line.
    for (const item of order.items) {
      // The book.
      const book = byId.get(item.bookId)
      // Still visible?
      if (book) {
        // Don't recommend books they already own.
        owned.add(book.id)
        // Buying counts 3 points towards the genre (stronger than viewing).
        count(genres, book.genre, 3)
      }
    }
  }
  // Candidates exclude the book being viewed.
  const others = books.filter(b => b.id !== current?.id)
  // rank: keep books with a positive score, highest first, top 4.
  const rank = score => others.filter(score).sort((a,b) => score(b) - score(a)).slice(0, 4)
  // The shelves.
  return {
    // Up to 4 recently viewed (excluding the current book).
    recent: recent.filter(b => b !== current).slice(0, 4),
    // Best sellers of the last 30 days.
    trending: rank(b => sales.get(b.id)),
    // Frequently bought together with the current book.
    together: rank(b => pairs.get(b.id)),
    // Top 3 genres by preference score (shown as quick filter buttons).
    favourites: [...genres.keys()].sort((a,b) => genres.get(b) - genres.get(a)).slice(0, 3),
    // Personal picks: skip owned or recently viewed; score = genre preference + same author (+3) + same genre as current (+2).
    picks: rank(b => owned.has(b.id) || recent.includes(b) ? 0 :
      (genres.get(b.genre) || 0) + (current?.author === b.author ? 3 : 0) + (current?.genre === b.genre ? 2 : 0))
  }
}
