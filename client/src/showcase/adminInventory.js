// FILE: showcase/adminInventory.js — inventory helpers: the CSV column list, a CSV parser for bulk import, and an in-memory
//   model of saving/importing books (used by tests to check the same rules the database enforces).
// Design patterns:
//   - Parser (finite-state machine): parseBooks() walks the CSV one character at a time with flags (quoted/closed),
//     handling commas and quotes inside fields correctly.
//   - Atomic import: every row is parsed first; one bad row cancels the whole import (the database does the same).
// Connected to:
//   - LIVE: showcase/Admin.jsx uses `columns` (shows the expected headings) and parseBooks() (reads the uploaded CSV),
//     then sends the rows to the store_save_books database function.
//   - TESTS ONLY: log(), saveBook(), importBooks() (adminInventory.test.js).

// The required CSV headings, in the suggested order.
export const columns = ['title', 'author', 'isbn', 'genre', 'year', 'price', 'stock', 'threshold']

// log (test model): add an admin audit entry (newest first).
export function log(db, actor, action) {
  // date, who, what.
  db.audit.unshift({ date: new Date().toISOString(), actor, action })
}

// saveBook (test model): add a new book or update one, with validation and back-in-stock alerts.
export function saveBook(db, actor, fields, id, reason) {
  // Editing → find the existing book.
  const existing = id && db.books.find(b => b.id === id)
  // Editing a book that was deleted meanwhile.
  if (id && !existing) throw Error('Book no longer exists')
  // Copy the fields so the caller's object is not changed.
  const book = { ...fields }
  // Every required column must be present and non-blank.
  for (const key of columns) {
    // Trim to text.
    book[key] = String(fields[key] ?? '').trim()
    // Blank → error naming the column.
    if (!book[key]) throw Error(`Missing ${key}`)
  }
  // Numeric columns must be whole, non-negative numbers.
  for (const key of ['year', 'price', 'stock', 'threshold']) {
    // Digits only and within JavaScript's safe integer range.
    if (!/^\d+$/.test(book[key]) || !Number.isSafeInteger(+book[key])) throw Error(`Invalid ${key}`)
    // Convert text to a number.
    book[key] = Number(book[key])
  }
  // Year 1–9999 and price above zero.
  if (!book.year || book.year > 9999 || !book.price) throw Error('Invalid year or price')
  // ISBN comparison ignores dashes, spaces and case.
  const normalize = isbn => isbn.replace(/[-\s]/g, '').toUpperCase()
  // ISBN must be non-empty and not used by another book.
  if (!normalize(book.isbn) || db.books.some(b => b.id !== id && normalize(b.isbn) === normalize(book.isbn))) {
    // Reject.
    throw Error(`Invalid or duplicate ISBN ${book.isbn}`)
  }
  // New book.
  if (!existing) {
    // Add it at the top, with defaults for optional fields.
    db.books.unshift({ cover: '', sample: '', description: '', ...book,
      // New id, not archived, no reviews yet.
      id: crypto.randomUUID(), archived: false, reviews: [] })
    // Audit entry.
    log(db, actor, `Added ${book.title} (${book.isbn}), opening stock ${book.stock}`)
    // Done.
    return
  }
  // Did the stock number change?
  const changed = existing.stock !== book.stock
  // Stock changes need a reason (for the audit trail).
  if (changed && !reason?.trim()) throw Error('Enter a reason for the stock change')
  // Was it buyable before this change?
  const wasAvailable = !existing.archived && existing.stock > 0
  // Verb for the audit line.
  const action = existing.archived !== book.archived ? (book.archived ? 'Archived' : 'Restored') : 'Updated'
  // Stock change text.
  const detail = changed ? ` · stock ${existing.stock} → ${book.stock} · ${reason.trim()}` : ''
  // Price change text.
  const price = existing.price !== book.price ? ` · price ৳${existing.price} → ৳${book.price}` : ''
  // Audit entry.
  log(db, actor, `${action} ${book.title} (${book.isbn})${detail}${price}`)
  // Apply the changes.
  Object.assign(existing, book)
  // It just became available again → notify customers who asked for an alert.
  if (!wasAvailable && !existing.archived && existing.stock > 0) {
    // Check every user.
    for (const user of db.users) {
      // Not waiting → skip.
      if (!user.alerts.includes(id)) continue
      // Back-in-stock notification.
      db.notifications.unshift({ id: crypto.randomUUID(), date: new Date().toISOString(),
        // For this user.
        userId: user.id, text: `${existing.title} is back in stock!`, read: false })
      // Alert fires once.
      user.alerts = user.alerts.filter(value => value !== id)
    }
  }
}

// importBooks (test model): parse the CSV and add every book; returns how many were added.
export function importBooks(db, actor, csv) {
  // Parse first (throws on any bad row).
  const books = parseBooks(csv)
  // Save each book (throws on duplicates).
  books.forEach(book => saveBook(db, actor, book))
  // Count.
  return books.length
}

// parseBooks (LIVE): CSV text → array of { title, author, … } objects. Throws a readable error on bad input.
export function parseBooks(csv) {
  // Parsed rows (arrays of strings).
  const rows = []
  // Current row, current field, "inside quotes", "a quoted field just closed".
  let row = [], value = '', quoted = false, closed = false
  // Normalise Windows/Mac line endings to \n and add a final newline so the last row is flushed.
  for (const char of csv.trim().replace(/\r\n?/g, '\n') + '\n') {
    // A quote character.
    if (char === '"') {
      // Inside quotes → this closes the quoted field (or is the first half of an escaped "").
      if (quoted) {
        // Remember we just closed.
        closed = true
        // Leave quoted mode.
        quoted = false
      // Outside quotes.
      } else {
        // "" inside a quoted field = a literal quote character.
        if (closed) value += '"'
        // A quote in the middle of an unquoted field is invalid.
        else if (value) throw Error('Unexpected quote in CSV')
        // Enter quoted mode.
        quoted = true
        // Reset.
        closed = false
      }
    // A field or row separator outside quotes.
    } else if (!quoted && (char === ',' || char === '\n')) {
      // Finish the field.
      row.push(value.trim())
      // Start a new field.
      value = ''
      // Reset.
      closed = false
      // End of row.
      if (char === '\n') {
        // Keep non-empty rows only (skip blank lines).
        if (row.some(Boolean)) rows.push(row)
        // Start a new row.
        row = []
      }
    // Any other character.
    } else {
      // Text right after a closing quote (other than spaces) is malformed.
      if (closed && !/\s/.test(char)) throw Error('Unexpected text after quote')
      // Add the character to the field.
      value += char
    }
  }
  // The file ended inside quotes.
  if (quoted) throw Error('Unclosed quote in CSV')
  // The first row is the header.
  const header = rows.shift() || []
  // Need data rows, every required column, no duplicate headings, and no unknown headings (description/sample are optional).
  if (!rows.length || !columns.every(key => header.includes(key)) ||
      // No duplicate headings.
      new Set(header).size !== header.length ||
      // No unknown headings.
      header.some(key => ![...columns, 'description', 'sample'].includes(key))) {
    // Reject the whole file.
    throw Error('Check CSV headings and include at least one book')
  }
  // Turn each row into an object keyed by heading.
  return rows.map((values, index) => {
    // Wrap errors with the record number.
    try {
      // Every row must have as many fields as the header.
      if (values.length !== header.length) throw Error('Wrong column count')
      // { title: '…', author: '…', … }.
      return Object.fromEntries(header.map((key, i) => [key, values[i]]))
    // Add the record number to the message.
    } catch (error) {
      // e.g. "Record 3: Wrong column count".
      throw Error(`Record ${index + 1}: ${error.message}`)
    }
  })
}
