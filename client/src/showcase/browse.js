export function addToCart(reader, book, t) {
  const line = reader.cart.find(i => i.bookId === book.id)
  if ((line?.qty || 0) >= book.stock) throw Error(t('Stock limit reached', 'মজুত সীমা শেষ'))
  if (line) line.qty++
  else reader.cart.push({bookId: book.id, qty: 1})
}

const normalize = text => text.normalize().toLowerCase().replace(/[০-৯]/g, n => n.charCodeAt(0) - 0x9e6)
const words = text => normalize(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)

// Allow one insertion, deletion, substitution or adjacent swap.
function closeWord(a, b) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length !== b.length)
    return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length))
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

export function matches(book, query) {
  const terms = words(query)
  if (!terms.length) return true
  const isbn = normalize(String(book.isbn)).replace(/\D/g, '')
  if (/^[\d\s-]+$/.test(normalize(query))) return isbn.includes(terms.join(''))
  const tokens = words([book.title, book.author, book.genre, isbn].join(' '))
  return terms.every(term => tokens.some(token => token.includes(term) || closeWord(term, token)))
}

export function purchased(orders, userId, bookId) {
  return orders.some(o => o.userId === userId && ['delivered', 'rejected'].includes(o.status)
    && o.items.some(item => item.bookId === bookId))
}

export function shelves(books, orders, user, current, now = Date.now(), allSales = orders) {
  const sales = new Map(), pairs = new Map(), genres = new Map(), owned = new Set()
  const count = (map, key, n) => map.set(key, (map.get(key) || 0) + n)
  const byId = new Map(books.map(b => [b.id, b]))
  const recent = (user?.recent || []).map(id => byId.get(id)).filter(Boolean)
  for (const book of recent) count(genres, book.genre, 1)
  const active = order => !['cancelled', 'approved', 'refunded'].includes(order.status)
  for (const order of allSales) {
    if (!active(order)) continue
    const together = current && order.items.some(i => i.bookId === current.id)
    for (const item of order.items) {
      const book = byId.get(item.bookId)
      if (!book) continue
      if (Date.parse(order.date) >= now - 30 * 86400000) count(sales, book.id, item.qty)
      if (together) count(pairs, book.id, 1)
    }
  }
  for (const order of orders) {
    if (!user?.id || order.userId !== user.id || !active(order)) continue
    for (const item of order.items) {
      const book = byId.get(item.bookId)
      if (book) {
        owned.add(book.id)
        count(genres, book.genre, 3)
      }
    }
  }
  const others = books.filter(b => b.id !== current?.id)
  const rank = score => others.filter(score).sort((a,b) => score(b) - score(a)).slice(0, 4)
  return {
    recent: recent.filter(b => b !== current).slice(0, 4),
    trending: rank(b => sales.get(b.id)),
    together: rank(b => pairs.get(b.id)),
    favourites: [...genres.keys()].sort((a,b) => genres.get(b) - genres.get(a)).slice(0, 3),
    picks: rank(b => owned.has(b.id) || recent.includes(b) ? 0 :
      (genres.get(b.genre) || 0) + (current?.author === b.author ? 3 : 0) + (current?.genre === b.genre ? 2 : 0))
  }
}
