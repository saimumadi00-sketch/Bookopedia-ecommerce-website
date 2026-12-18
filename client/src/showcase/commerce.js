// FILE: showcase/commerce.js — shopping rules written in plain JavaScript: delivery details, cart checks, price and coupon
//   calculation, and (for tests) an in-memory model of placing orders and changing their status.
// Design patterns:
//   - Pure functions / Domain model: no React and no network, so the rules are easy to test (commerce.test.js).
//   - State machine: `next` lists which status may follow which (confirmed → processing → shipped → delivered …).
//   - Mirror of the server rules: the database function store_checkout repeats the same checks and price maths. The browser
//     uses quote() to show the total, and the database recomputes it and rejects the order if they differ, so a tampered
//     browser cannot change the price.
// Connected to:
//   - LIVE: showcase/Checkout.jsx uses deliveryDetails() (validate the address and phone) and quote() (show totals).
//   - TESTS ONLY: placeOrder() and transition() change an in-memory `db` (from data.js seed()) and are used by commerce.test.js,
//     showcase.test.js and adminInventory.test.js to check the same rules the SQL functions enforce.
// Data shape: db = { books, users, orders, notifications, audit, coupons, settings } — the same shape store_snapshot returns.

// activeUser: find a user by id; refuse suspended or missing accounts.
function activeUser(db, id) {
  // Look up the user.
  const user = db.users.find(u => u.id === id)
  // Suspended accounts may not shop or act.
  if (!user || user.suspended) throw new Error('Sign in with an active account.')
  // The user record.
  return user
}

// deliveryDetails (LIVE): validate and clean the delivery form. Returns {address, phone, region} or throws a message.
export function deliveryDetails({ address, phone, region }) {
  // Address must not be blank.
  if (!address?.trim()) throw new Error('Enter a delivery address.')
  // Bangladesh mobile number: optional +88/88, then 01, an operator digit 3–9, then 8 digits (spaces and dashes ignored).
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(phone?.replace(/[\s-]/g, ''))) {
    // Friendly example in the message.
    throw new Error('Enter a Bangladesh mobile number, e.g. 01700000000.')
  }
  // Only the two delivery zones exist.
  if (!['inside', 'outside'].includes(region)) throw new Error('Select a delivery region.')
  // Trimmed values.
  return { address: address.trim(), phone: phone.trim(), region }
}

// cartItems: turn the user's cart [{bookId, qty}] into priced lines, checking every line.
function cartItems(db, user) {
  // Detects the same book twice.
  const seen = new Set()
  // One line per cart entry.
  return user.cart.map(({ bookId, qty }) => {
    // The book for this line.
    const book = db.books.find(b => b.id === bookId)
    // Removed or archived books cannot be bought.
    if (!book || book.archived) throw new Error('Remove unavailable books to continue.')
    // No duplicates, a whole number ≥ 1, and no more than the stock.
    if (seen.has(bookId) || !Number.isSafeInteger(qty) || qty < 1 || qty > book.stock) {
      // Names the book with the problem.
      throw new Error('Check the quantity for ' + book.title)
    }
    // Mark as seen.
    seen.add(bookId)
    // Priced line (the price is copied so later price changes don't alter the order).
    return { bookId, title: book.title, price: book.price, qty }
  })
}

// round: round to 2 decimal places (poisha), avoiding floating-point leftovers like 0.30000000000000004.
const round = amount => Math.round(amount * 100) / 100

// calculate: subtotal, delivery fee, coupon discount and total. Same rules as SQL store_checkout.
function calculate(db, user, items, code, region) {
  // Zone check.
  if (!['inside', 'outside'].includes(region)) throw new Error('Select a delivery region.')
  // Sum of price × quantity.
  const subtotal = round(items.reduce((sum, item) => sum + item.price * item.qty, 0))
  // Free delivery for an empty cart or at/above the free-delivery threshold; otherwise the zone fee from settings.
  let delivery = !items.length || subtotal >= db.settings.free ? 0 : db.settings[region]
  // No discount by default.
  let discount = 0
  // A coupon code was entered (already upper-cased by the caller).
  if (code) {
    // Find the coupon (case-insensitive).
    const coupon = db.coupons.find(c => c.code.toUpperCase() === code)
    // Today's date in Dhaka as YYYY-MM-DD ('sv-SE' formats dates that way), so expiry uses local time.
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Dhaka' })
    // Missing, inactive, or past its expiry date.
    if (!coupon?.active || (coupon.expires && coupon.expires < today)) {
      // Reject.
      throw new Error('Coupon is invalid or expired.')
    }
    // This customer's non-cancelled orders (used for "first order only" and per-customer limits).
    const orders = db.orders.filter(o => o.userId === user.id && o.status !== 'cancelled')
    // "First order only" coupon but the customer has ordered before.
    if (coupon.first && orders.length) {
      // Reject.
      throw new Error('This coupon is for first orders only.')
    }
    // Per-customer use limit reached (0 = unlimited).
    if (coupon.limit > 0 && orders.filter(o => o.coupon?.toUpperCase() === code).length >= coupon.limit) {
      // Reject.
      throw new Error('You reached the per-customer limit for this coupon.')
    }
    // Genre-specific coupons only apply to books of that genre.
    const eligible = coupon.genre
      // Only matching lines.
      ? items.filter(i => db.books.find(b => b.id === i.bookId).genre === coupon.genre)
      // All lines.
      : items
    // No qualifying books in the cart.
    if (!eligible.length) throw new Error('Add a qualifying book for this coupon.')
    // Value of the qualifying books.
    const amount = round(eligible.reduce((sum, item) => sum + item.price * item.qty, 0))
    // Minimum spend on qualifying books.
    if (amount < coupon.min) throw new Error('Spend at least ৳' + coupon.min + ' on qualifying books.')
    // Free-shipping coupon: delivery becomes 0.
    if (coupon.type === 'shipping') delivery = 0
    // Percent or fixed-amount coupon.
    else {
      // Percent of the qualifying amount, or a fixed taka amount.
      const savings = coupon.type === 'percent' ? amount * coupon.value / 100 : coupon.value
      // Never more than the qualifying amount, nor more than the coupon's cap (0 = no cap).
      discount = round(Math.min(amount, savings, coupon.cap || Infinity))
    }
  }
  // All four numbers.
  return { subtotal, delivery, discount, total: round(subtotal + delivery - discount) }
}

// quote (LIVE): the price summary shown on the checkout page for the current cart, coupon and region.
export function quote(db, user, code = '', region = 'inside') {
  // Validate the cart, then calculate (codes are compared in upper case).
  return calculate(db, user, cartItems(db, user), code.trim().toUpperCase(), region)
}

// message (test model): add a notification for a user (newest first).
function message(db, userId, text, date) {
  // Prepend a new unread notification.
  db.notifications.unshift({ id: crypto.randomUUID(), date, userId, text, read: false })
}

// record (test model): set an order's status, add it to the history, write an audit entry, and notify the customer.
function record(db, order, actor, status, date, detail = '') {
  // New status.
  order.status = status
  // History line: what, when, who.
  order.history.push({ status, date, actor: actor.name })
  // e.g. "Order #1a2b3c4d shipped".
  const action = 'Order #' + order.id.slice(0, 8) + ' ' + status + detail
  // Admin audit log.
  db.audit.unshift({ date, actor: actor.name, action })
  // Tell the customer.
  message(db, order.userId, action, date)
}

// placeOrder (TESTS ONLY): the in-memory version of SQL store_checkout.
export function placeOrder(db, userId, { region, address, phone, payment, code = '' }) {
  // Must be an active account.
  const user = activeUser(db, userId)
  // Admins cannot place orders.
  if (user.role !== 'customer') throw new Error('Use a customer account to order.')
  // Nothing to buy.
  if (!user.cart.length) throw new Error('Your cart is empty.')
  // Allowed payment methods.
  if (!['cash', 'card', 'bkash', 'nagad'].includes(payment)) throw new Error('Select a payment method.')
  // Validated delivery details.
  const details = deliveryDetails({ region, address, phone })
  // Validated, priced lines.
  const items = cartItems(db, user)
  // Normalised coupon code.
  const coupon = code.trim().toUpperCase()
  // Prices.
  const totals = calculate(db, user, items, coupon, region)
  // Timestamp.
  const date = new Date().toISOString()
  // The new order object.
  const order = {
    // Id, owner, date, lines, totals and delivery details.
    id: crypto.randomUUID(), userId, date, items, ...totals, ...details,
    // Payment info, unpaid in this model, applied coupon, return reason, status history.
    payment, paid: false, coupon, reason: '', history: [],
  }
  // Reserve stock: subtract each line's quantity.
  for (const item of items) db.books.find(b => b.id === item.bookId).stock -= item.qty
  // Empty the cart.
  user.cart = []
  // Newest order first.
  db.orders.unshift(order)
  // First status: 'confirmed' (shown as Pending).
  record(db, order, user, 'confirmed', date)
  // The order.
  return order
}

// The order state machine: current status → statuses allowed next.
const next = {
  // Pending: the admin processes it, or the customer cancels.
  confirmed: ['processing', 'cancelled'],
  // Packing: the admin ships, or the customer cancels.
  processing: ['shipped', 'cancelled'],
  // On the way: the admin marks it delivered.
  shipped: ['delivered'],
  // Arrived: the customer may request a return.
  delivered: ['requested'],
  // Return requested: the admin approves or rejects.
  requested: ['approved', 'rejected'],
  // Return approved: the admin refunds.
  approved: ['refunded'],
}

// transition (TESTS ONLY): the in-memory version of SQL store_transition (who may do what, stock and refunds).
export function transition(db, orderId, status, actorId, reason = '') {
  // The person acting must be active.
  const actor = activeUser(db, actorId)
  // The order being changed.
  const order = db.orders.find(o => o.id === orderId)
  // The move must be allowed by the state machine.
  if (!order || !next[order.status]?.includes(status)) throw new Error('Invalid order transition.')
  // Is the actor the customer who owns this order?
  const owner = actor.role === 'customer' && actor.id === order.userId
  // Admins may do everything except request a return; customers may only cancel or request a return, on their own orders.
  if (actor.role === 'admin' ? status === 'requested' : !owner || !['requested', 'cancelled'].includes(status)) {
    // Reject.
    throw new Error('You cannot perform this action.')
  }
  // A return needs a reason.
  if (status === 'requested' && !reason.trim()) throw new Error('Enter a reason for the return.')
  // Timestamp.
  const date = new Date().toISOString()
  // Extra text for the audit and notification.
  let detail = ''
  // Delivery means cash was collected → paid.
  if (status === 'delivered') order.paid = true
  // Cancel or refund: put the books back in stock and reverse the payment.
  if (status === 'cancelled' || status === 'refunded') {
    // The books in this order.
    const books = order.items.map(item => db.books.find(b => b.id === item.bookId))
    // Can't restock a deleted book.
    if (books.some(b => !b)) throw new Error('Cannot restock a missing book.')
    // Restock each book.
    books.forEach((book, i) => {
      // Was it sold out?
      const wasEmpty = book.stock === 0
      // Add the quantity back.
      book.stock += order.items[i].qty
      // Only books that come back in stock (and are not archived) trigger alerts.
      if (!wasEmpty || book.archived) return
      // Notify everyone waiting for this book.
      for (const user of db.users) {
        // Not waiting → skip.
        if (!user.alerts.includes(book.id)) continue
        // "Back in stock" notification.
        message(db, user.id, book.title + ' is back in stock.', date)
        // Alerts fire once, then are removed.
        user.alerts = user.alerts.filter(id => id !== book.id)
      }
    })
    // Mention the returned money if it had been paid.
    if (order.paid) detail = ' · ৳' + order.total + ' returned'
    // No longer paid.
    order.paid = false
  }
  // Save a reason (return request or admin note) on the order.
  if (reason.trim()) {
    // Stored on the order.
    order.reason = reason.trim()
    // Appended to the audit text.
    detail += ' · ' + order.reason
  }
  // Apply the status, history, audit and notification.
  record(db, order, actor, status, date, detail)
  // Updated order.
  return order
}
