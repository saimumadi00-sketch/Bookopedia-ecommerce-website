export const columns = ['title', 'author', 'isbn', 'genre', 'year', 'price', 'stock', 'threshold']

export function log(db, actor, action) {
  db.audit.unshift({ date: new Date().toISOString(), actor, action })
}

export function saveBook(db, actor, fields, id, reason) {
  const existing = id && db.books.find(b => b.id === id)
  if (id && !existing) throw Error('Book no longer exists')
  const book = { ...fields }
  for (const key of columns) {
    book[key] = String(fields[key] ?? '').trim()
    if (!book[key]) throw Error(`Missing ${key}`)
  }
  for (const key of ['year', 'price', 'stock', 'threshold']) {
    if (!/^\d+$/.test(book[key]) || !Number.isSafeInteger(+book[key])) throw Error(`Invalid ${key}`)
    book[key] = Number(book[key])
  }
  if (!book.year || book.year > 9999 || !book.price) throw Error('Invalid year or price')
  const normalize = isbn => isbn.replace(/[-\s]/g, '').toUpperCase()
  if (!normalize(book.isbn) || db.books.some(b => b.id !== id && normalize(b.isbn) === normalize(book.isbn))) {
    throw Error(`Invalid or duplicate ISBN ${book.isbn}`)
  }
  if (!existing) {
    db.books.unshift({ cover: '', sample: '', description: '', ...book,
      id: crypto.randomUUID(), archived: false, reviews: [] })
    log(db, actor, `Added ${book.title} (${book.isbn}), opening stock ${book.stock}`)
    return
  }
  const changed = existing.stock !== book.stock
  if (changed && !reason?.trim()) throw Error('Enter a reason for the stock change')
  const wasAvailable = !existing.archived && existing.stock > 0
  const action = existing.archived !== book.archived ? (book.archived ? 'Archived' : 'Restored') : 'Updated'
  const detail = changed ? ` · stock ${existing.stock} → ${book.stock} · ${reason.trim()}` : ''
  const price = existing.price !== book.price ? ` · price ৳${existing.price} → ৳${book.price}` : ''
  log(db, actor, `${action} ${book.title} (${book.isbn})${detail}${price}`)
  Object.assign(existing, book)
  if (!wasAvailable && !existing.archived && existing.stock > 0) {
    for (const user of db.users) {
      if (!user.alerts.includes(id)) continue
      db.notifications.unshift({ id: crypto.randomUUID(), date: new Date().toISOString(),
        userId: user.id, text: `${existing.title} is back in stock!`, read: false })
      user.alerts = user.alerts.filter(value => value !== id)
    }
  }
}

export function importBooks(db, actor, csv) {
  const books = parseBooks(csv)
  books.forEach(book => saveBook(db, actor, book))
  return books.length
}

export function parseBooks(csv) {
  const rows = []
  let row = [], value = '', quoted = false, closed = false
  for (const char of csv.trim().replace(/\r\n?/g, '\n') + '\n') {
    if (char === '"') {
      if (quoted) {
        closed = true
        quoted = false
      } else {
        if (closed) value += '"'
        else if (value) throw Error('Unexpected quote in CSV')
        quoted = true
        closed = false
      }
    } else if (!quoted && (char === ',' || char === '\n')) {
      row.push(value.trim())
      value = ''
      closed = false
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else {
      if (closed && !/\s/.test(char)) throw Error('Unexpected text after quote')
      value += char
    }
  }
  if (quoted) throw Error('Unclosed quote in CSV')
  const header = rows.shift() || []
  if (!rows.length || !columns.every(key => header.includes(key)) ||
      new Set(header).size !== header.length ||
      header.some(key => ![...columns, 'description', 'sample'].includes(key))) {
    throw Error('Check CSV headings and include at least one book')
  }
  return rows.map((values, index) => {
    try {
      if (values.length !== header.length) throw Error('Wrong column count')
      return Object.fromEntries(header.map((key, i) => [key, values[i]]))
    } catch (error) {
      throw Error(`Record ${index + 1}: ${error.message}`)
    }
  })
}
