function activeUser(db, id) {
  const user = db.users.find(u => u.id === id)
  if (!user || user.suspended) throw new Error('Sign in with an active account.')
  return user
}

export function deliveryDetails({ address, phone, region }) {
  if (!address?.trim()) throw new Error('Enter a delivery address.')
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(phone?.replace(/[\s-]/g, ''))) {
    throw new Error('Enter a Bangladesh mobile number, e.g. 01700000000.')
  }
  if (!['inside', 'outside'].includes(region)) throw new Error('Select a delivery region.')
  return { address: address.trim(), phone: phone.trim(), region }
}

function cartItems(db, user) {
  const seen = new Set()
  return user.cart.map(({ bookId, qty }) => {
    const book = db.books.find(b => b.id === bookId)
    if (!book || book.archived) throw new Error('Remove unavailable books to continue.')
    if (seen.has(bookId) || !Number.isSafeInteger(qty) || qty < 1 || qty > book.stock) {
      throw new Error('Check the quantity for ' + book.title)
    }
    seen.add(bookId)
    return { bookId, title: book.title, price: book.price, qty }
  })
}

const round = amount => Math.round(amount * 100) / 100

function calculate(db, user, items, code, region) {
  if (!['inside', 'outside'].includes(region)) throw new Error('Select a delivery region.')
  const subtotal = round(items.reduce((sum, item) => sum + item.price * item.qty, 0))
  let delivery = !items.length || subtotal >= db.settings.free ? 0 : db.settings[region]
  let discount = 0
  if (code) {
    const coupon = db.coupons.find(c => c.code.toUpperCase() === code)
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Dhaka' })
    if (!coupon?.active || (coupon.expires && coupon.expires < today)) {
      throw new Error('Coupon is invalid or expired.')
    }
    const orders = db.orders.filter(o => o.userId === user.id && o.status !== 'cancelled')
    if (coupon.first && orders.length) {
      throw new Error('This coupon is for first orders only.')
    }
    if (coupon.limit > 0 && orders.filter(o => o.coupon?.toUpperCase() === code).length >= coupon.limit) {
      throw new Error('You reached the per-customer limit for this coupon.')
    }
    const eligible = coupon.genre
      ? items.filter(i => db.books.find(b => b.id === i.bookId).genre === coupon.genre)
      : items
    if (!eligible.length) throw new Error('Add a qualifying book for this coupon.')
    const amount = round(eligible.reduce((sum, item) => sum + item.price * item.qty, 0))
    if (amount < coupon.min) throw new Error('Spend at least ৳' + coupon.min + ' on qualifying books.')
    if (coupon.type === 'shipping') delivery = 0
    else {
      const savings = coupon.type === 'percent' ? amount * coupon.value / 100 : coupon.value
      discount = round(Math.min(amount, savings, coupon.cap || Infinity))
    }
  }
  return { subtotal, delivery, discount, total: round(subtotal + delivery - discount) }
}

export function quote(db, user, code = '', region = 'inside') {
  return calculate(db, user, cartItems(db, user), code.trim().toUpperCase(), region)
}

function message(db, userId, text, date) {
  db.notifications.unshift({ id: crypto.randomUUID(), date, userId, text, read: false })
}

function record(db, order, actor, status, date, detail = '') {
  order.status = status
  order.history.push({ status, date, actor: actor.name })
  const action = 'Order #' + order.id.slice(0, 8) + ' ' + status + detail
  db.audit.unshift({ date, actor: actor.name, action })
  message(db, order.userId, action, date)
}

export function placeOrder(db, userId, { region, address, phone, payment, code = '' }) {
  const user = activeUser(db, userId)
  if (user.role !== 'customer') throw new Error('Use a customer account to order.')
  if (!user.cart.length) throw new Error('Your cart is empty.')
  if (!['cash', 'card', 'bkash', 'nagad'].includes(payment)) throw new Error('Select a payment method.')
  const details = deliveryDetails({ region, address, phone })
  const items = cartItems(db, user)
  const coupon = code.trim().toUpperCase()
  const totals = calculate(db, user, items, coupon, region)
  const date = new Date().toISOString()
  const order = {
    id: crypto.randomUUID(), userId, date, items, ...totals, ...details,
    payment, paid: payment !== 'cash', coupon, reason: '', history: [],
  }
  for (const item of items) db.books.find(b => b.id === item.bookId).stock -= item.qty
  user.cart = []
  db.orders.unshift(order)
  record(db, order, user, 'confirmed', date)
  return order
}

const next = {
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['requested'],
  requested: ['approved', 'rejected'],
  approved: ['refunded'],
}

export function transition(db, orderId, status, actorId, reason = '') {
  const actor = activeUser(db, actorId)
  const order = db.orders.find(o => o.id === orderId)
  if (!order || !next[order.status]?.includes(status)) throw new Error('Invalid order transition.')
  const owner = actor.role === 'customer' && actor.id === order.userId
  if (actor.role === 'admin' ? status === 'requested' : !owner || !['requested', 'cancelled'].includes(status)) {
    throw new Error('You cannot perform this action.')
  }
  if (status === 'requested' && !reason.trim()) throw new Error('Enter a reason for the return.')
  const date = new Date().toISOString()
  let detail = ''
  if (status === 'delivered') order.paid = true
  if (status === 'cancelled' || status === 'refunded') {
    const books = order.items.map(item => db.books.find(b => b.id === item.bookId))
    if (books.some(b => !b)) throw new Error('Cannot restock a missing book.')
    books.forEach((book, i) => {
      const wasEmpty = book.stock === 0
      book.stock += order.items[i].qty
      if (!wasEmpty || book.archived) return
      for (const user of db.users) {
        if (!user.alerts.includes(book.id)) continue
        message(db, user.id, book.title + ' is back in stock.', date)
        user.alerts = user.alerts.filter(id => id !== book.id)
      }
    })
    if (order.paid) detail = ' · ৳' + order.total + ' returned'
    order.paid = false
  }
  if (reason.trim()) {
    order.reason = reason.trim()
    detail += ' · ' + order.reason
  }
  record(db, order, actor, status, date, detail)
  return order
}
