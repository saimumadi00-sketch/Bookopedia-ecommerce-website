// FILE: showcase/data.js — generates a complete fake store (128 books, 31 customers, 1 admin, 150 orders, coupons,
//   reviews, notifications) in memory, for automated tests.
// Design patterns:
//   - Test fixture / Factory: seed() builds a fresh, self-consistent data set every time it is called.
//   - Deterministic generation: values come from index arithmetic (i * 37 % n …), so the shape is the same on every run.
// Connected to: showcase/showcase.test.js (seed() → placeOrder / transition / purchased / analyticsReport).
//   NOT used by the live website (the live data lives in the Supabase database). The shape matches store_snapshot's output.

// shelves: [genre, description shared by its books, [[title, sample text], …]] — 16 genres × 8 books.
const shelves = [
  // Genre "Ekushey" (Bangla short stories about language and the book fair). Each row: [title, opening line used as the sample].
  ['Ekushey', 'ভাষা, বইমেলা আর শহরের স্মৃতি নিয়ে ছোটগল্প।', [
    ['ফেব্রুয়ারির নীল খাতা', 'খাতার প্রথম পাতায় মা শুধু একটি অক্ষর লিখে রেখেছিল। বাকি পাতাগুলো ভরতে আমার একুশ বছর লেগেছে।'],
    ['বর্ণের উঠোন', 'উঠোনে চক দিয়ে আঁকা অক্ষরগুলো বৃষ্টিতে মুছে গেল। সকালে দেখি ঘাসের ডগায় তাদের ফোঁটা ফোঁটা চিহ্ন।'],
    ['শিমুলতলার বইঘর', 'বইঘর খুলতে চাবি লাগে না। দরজার নিচে নিজের লেখা একটা ছড়া গলিয়ে দিলেই চলে।'],
    ['প্রভাতফেরির শেষ বাঁক', 'শেষ বাঁকে এসে দাদু জুতো খুললেন। তাঁর পায়ের ছাপ ধরে আমরা হাঁটতে শিখলাম।'],
    ['মেলার সপ্তম বিকেল', 'সপ্তম বিকেলে সেই পাঠক আবার এলেন। আজ তাঁর হাতে আমার হারিয়ে যাওয়া পাণ্ডুলিপি।'],
    ['অক্ষরের ফেরিওয়ালা', 'লোকটা ঝুড়ি নামিয়ে বলল, আজ শুধু স্বরবর্ণ আছে। ছোট বোন জেদ ধরল তার একটা ঋ চাই।'],
    ['পাতায় পাতায় পলাশ', 'পুরোনো অভিধান খুলতেই পলাশের পাপড়ি ঝরে পড়ল। ঠিক ভালোবাসা শব্দটার পাশে।'],
    ['রাত বারোটার ফুল', 'ঘড়িতে বারোটা বাজতেই ফুলের দোকানি বাতি জ্বালালেন। আজ তাঁর সব ফুল সাদা।'],
  ]],
  // Genre "Mystery".
  ['Mystery', 'A curious case from the files of a river police clerk.', [
    ['The Brass Ferry Token', 'Only six of us crossed that night. The boatman counted seven warm coins.'],
    ['Ink on the Lock', 'I took a print of the keyhole before anyone could wash away the blue.'],
    ['A Receipt for Rain', 'The invoice charged us for three hours of rain on a cloudless Tuesday.'],
    ['The Half Past Bell', 'We had buried the bell with its keeper, yet at half past two it rang.'],
    ['Witness at Pier Nine', 'The witness drew the same boat twice, once with a different name.'],
    ['A Map of Missing Steps', 'Every staircase in the hotel skipped a step. I marked each gap in red.'],
    ['The Tamarind Alibi', 'Her story held until we found the seeds in his coat.'],
    ['Night Shift at the Mint', 'At dawn the guards weighed the empty room again.'],
  ]],
  // Genre "Science Fiction".
  ['Science Fiction', 'Dispatches from the first settlements beyond the moon.', [
    ['Orbit of the Clay Birds', 'We launched the clay birds first to see which way gravity went.'],
    ['The Oxygen Orchard', 'A single pear bought you enough air to walk home.'],
    ['Postcards from Array Zero', 'My postcard arrived two winters before I sent it.'],
    ['Borrowed Sun Protocol', 'At noon our lease expired and the shadows folded away.'],
    ['The Comet Laundry', 'Ice dust never comes out of a flight suit on the first wash.'],
    ['Quiet Hours on Vela', 'The engines fell silent and for once we heard the stars arguing.'],
    ['A Spare Sky for Mira', 'I kept the old sky rolled up under my bunk.'],
    ['Salt Engines of Europa', 'The drill broke through into soup, hot and perfectly seasoned.'],
  ]],
  // Genre "Poetry" (mixed Bangla and English).
  ['Poetry', 'Short poems about the small rituals of daily life.', [
    ['আলোর ভাঁজে ঘুম', 'জানালার ভাঁজে ঘুম রেখে যাই / ভোর এসে খুলে দিও।'],
    ['চায়ের কাপে চাঁদ', 'চুমুক দিতেই ভেঙে গেল চাঁদ / ঠোঁটে লেগে রইল আকাশ।'],
    ['The Weight of a Kite', 'One hand holds the whole afternoon / by a thread.'],
    ['Apron Full of Dusk', 'She brings in the washing / and a little of the evening.'],
    ['Two Spoons of June', 'Mango gold on our wrists / summer refuses to rinse away.'],
    ['Tin Roof Metronome', 'Rain counts us in / the kettle takes the tune.'],
    ['A Pocket of Sparrows', 'Your coat on the line / learns a new song.'],
    ['Vowels of the Tide', 'The shore mouths your name / over and over in foam.'],
  ]],
  // Genre "Fantasy".
  ['Fantasy', 'A tale of bargains and magic in the delta kingdoms.', [
    ['The Reed Crown Treaty', 'The reeds bowed to the youngest child and the council went pale.'],
    ['Nine Debts to a Dragon', 'On the ninth day the dragon asked for a lullaby.'],
    ['The Glass Banyan', 'Each leaf held the reflection of someone yet to arrive.'],
    ['A Locksmith for Ghosts', 'Dead clients always paid in keys to houses long gone.'],
    ['The Monsoon Weaver', 'One loose thread and half the valley would flood.'],
    ['Lanterns of the Mud Court', 'The king rose out of the silt wearing a necklace of lamps.'],
    ['A Witch at Low Water', 'She set her shop out on the sand for precisely six hours.'],
    ['The Pearl Tax', 'Our village owed the sea one perfect tear a year.'],
  ]],
  // Genre "History".
  ['History', 'An illustrated history of the fictional port of Niral.', [
    ['The First Copper Jetty', 'The earliest plan shows a pier built entirely for foot traffic.'],
    ['Ledgers of the Indigo Quay', 'In the margins the clerks recorded every change of wind.'],
    ['When Niral Printed Money', 'The earliest notes carried a drawing of a fishing net.'],
    ['The Cartwright Census', 'Three families supplied wheels to the entire port.'],
    ['An Archive of Salt Roads', 'Toll stones still mark the old northern route.'],
    ['The Year of Two Mayors', 'Both signatures survive on the charter for the public baths.'],
    ['Letters from Foundry Lane', 'The apprentices wrote home on scraps of packing paper.'],
    ['The Last Sail Loft', 'A row of iron rings is all that remains of the loft.'],
  ]],
  // Genre "Cooking".
  ['Cooking', 'Recipes and kitchen notes from a family café.', [
    ['The Green Mango Ledger', 'Auntie scored each mango by how quickly it made us blink.'],
    ['Rice for a Rainy Noon', 'Set out the bowls before the first clouds gather.'],
    ['A Pinch of Black Lime', 'Crack the lime open and smell the smoke trapped inside.'],
    ['Breakfast by Rickshaw', 'Our first delivery was a stack of flatbreads tied with string.'],
    ['The Patient Pickle Jar', 'Every jar wore a date and a handwritten plea for patience.'],
    ['Seven Uses for a Coconut', 'Save the shell for serving the pudding.'],
    ['The Cardamom Drawer', 'Grandmother kept her best pods beside the birthday candles.'],
    ['Winter Pitha Club', 'The first cake always went to whoever grated the coconut.'],
  ]],
  // Genre "Travel".
  ['Travel', 'Field notes from slow journeys through imaginary towns.', [
    ['The Long Way to Talpur', 'We took the road that the goats seemed to prefer.'],
    ['Three Buses to Jhinuk', 'The second bus doubled as a travelling library.'],
    ['A Bed Above the Bakery', 'I woke at four to the smell of tomorrow’s breakfast.'],
    ['Walking the Ochre Coast', 'By dusk my shoes had turned the colour of the cliffs.'],
    ['No Timetable for Sona Bay', 'The captain left when the last fisherman finished his tea.'],
    ['North by Tea Stall', 'I measured distance in cups, reaching the border in seven.'],
    ['A Bicycle in Phulbon', 'The rental came with a bell and a map of every hill.'],
    ['The Blue Mileposts', 'Someone had painted a different fish on each stone.'],
  ]],
  // Genre "Children" (mixed Bangla and English).
  ['Children', 'Read-aloud adventures for curious young readers.', [
    ['টুনির মেঘের বাসা', 'টুনি মই বেয়ে মেঘে উঠল। সঙ্গে নিল এক বালতি রোদ।'],
    ['বাঘের নতুন চশমা', 'চশমা পরে বাঘ দেখে তার গায়ে কত দাগ!'],
    ['Pip Counts the Puddles', 'Pip counted twelve before lunch and jumped in thirteen.'],
    ['The Sock Who Sailed', 'One red sock climbed aboard a paper boat.'],
    ['Mina and the Shy Drum', 'The drum would only sing when Mina closed her eyes.'],
    ['A Hat for Every Beetle', 'We cut tiny circles out of a leaf for the brims.'],
    ['The Cloud in Class Two', 'Our new classmate rained whenever anyone told a joke.'],
    ['Rumi Builds a Tuesday', 'First we need a Monday, said the cat.'],
  ]],
  // Genre "Romance".
  ['Romance', 'Stories of second chances in a neighbourhood of artists.', [
    ['Meet Me at the Bindery', 'He left a pressed rose at the page where we stopped reading.'],
    ['The Wrong Wedding Sketch', 'I knew the smile I had drawn belonged to the violinist.'],
    ['A Duet in Ochre', 'We reached for the same tube of paint again.'],
    ['The Balcony Rehearsal', 'Her lines drifted across the alley and I answered from memory.'],
    ['Two Seats at the Kiln', 'After six years our initials still marked the stools.'],
    ['The Last Tram Portrait', 'He had sketched me on every ticket since March.'],
    ['A Waltz for Paper Boats', 'Our boats touched halfway across the flooded courtyard.'],
    ['Love in Small Editions', 'We printed just two copies of our first book.'],
  ]],
  // Genre "Technology".
  ['Technology', 'Practical lessons from a community computing workshop.', [
    ['A Queue of Teacups', 'Line up the cups and serve the first one that arrived.'],
    ['Pixels on Graph Paper', 'Shade one square and you have your first pixel.'],
    ['The Village Weather Log', 'Our first spreadsheet began with a column for missing readings.'],
    ['Debugging by Lantern', 'We traced the loop with a pencil until the paper tore.'],
    ['Small Screens, Big Type', 'Start with the longest name in the address book.'],
    ['A Dictionary in Bytes', 'Count the letters, then compare the space their encoding uses.'],
    ['Signals Across the Pond', 'One flash meant yes and two meant we needed more time.'],
    ['The Offline Atlas', 'We tested the map on a train inside a tunnel.'],
  ]],
  // Genre "Nature".
  ['Nature', 'A naturalist’s notebook of dawn walks and seasonal changes.', [
    ['Kingfishers Before Six', 'A flash of blue crossed the pond before the sun did.'],
    ['The Moss Wall Calendar', 'Each wet week added another green square to the bricks.'],
    ['Tracks in the Silt', 'A tiny trail led from the reeds to a broken shell.'],
    ['The Rooftop Heron', 'At first I mistook the bird for a bent aerial.'],
    ['Listening for Cicadas', 'The first note came from somewhere above the gate.'],
    ['A Creek Full of Mirrors', 'Every pool held a slightly different sky.'],
    ['The Fig Tree Census', 'By breakfast we had counted eleven visitors to one branch.'],
    ['Where the Lilies Drift', 'I followed a single white flower around the bend.'],
  ]],
  // Genre "Fiction" (mixed Bangla and English).
  ['Fiction', 'Linked stories about families living along a railway line.', [
    ['শেষ ট্রেনের বারান্দা', 'রাতের শেষ ট্রেনটা গেলেই বাবা বারান্দায় এসে বসতেন।'],
    ['জানালার ওপারে নদী', 'নদীটা রোজ একটু একটু করে আমাদের দিকে এগিয়ে আসছিল।'],
    ['The Station Tailor', 'He could hem a pair of trousers between two trains.'],
    ['A Bench for Sale', 'The auction began with the bench where my parents met.'],
    ['The Chalk Farewell', 'My sister drew a door on the wall the day she left.'],
    ['Platform of Small Repairs', 'Everyone brought broken things to my father on Sundays.'],
    ['The Mango Crate Piano', 'We built the keys from scraps of a packing case.'],
    ['Tea at Signal Four', 'By the time the light turned green we were friends.'],
  ]],
  // Genre "Business".
  ['Business', 'Case studies from the shopkeepers of Lotus Market.', [
    ['The Cost of One Umbrella', 'Our first estimate left out the hours spent stitching.'],
    ['Market Day Arithmetic', 'We sold out by noon and still lost money.'],
    ['The Corner Shop Experiment', 'Moving the baskets changed what people bought together.'],
    ['Six Stalls, One Till', 'The partners agreed to share a cashier for a week.'],
    ['The Empty Shelf Diary', 'Each evening we wrote down what customers had asked for.'],
    ['Pricing the Last Basket', 'At sunset a basket of fruit became a race against time.'],
    ['A Season of Preorders', 'The order book filled before we rented a stall.'],
    ['The Bicycle Courier Club', 'Our busiest route was also our shortest.'],
  ]],
  // Genre "Art".
  ['Art', 'Studio exercises in looking closely at everyday objects.', [
    ['Charcoal at the Jetty', 'Draw the gap between two boats before adding their hulls.'],
    ['A Palette of Rust', 'Mix three browns for the hinge alone.'],
    ['Paper Cuts of Old Town', 'Fold the street in half along the tram tracks.'],
    ['The Negative Space Café', 'Paint the air between the chairs.'],
    ['A Brush Made of Grass', 'Bind the stems loosely for a broken line.'],
    ['Portraits in Steam', 'Sketch quickly before the mirror clears.'],
    ['Shadows on Cotton', 'Pin the cloth above a lamp and follow the folds.'],
    ['The Blue Pencil Walk', 'Leave every colour but blue at home today.'],
  ]],
  // Genre "Thriller".
  ['Thriller', 'A race against time in the underground rail network.', [
    ['The Silent Turnstile', 'My pass opened a gate sealed since the accident.'],
    ['Red Line Blackout', 'The lights died just as I recognised the driver.'],
    ['Six Minutes Below', 'I set my watch by the countdown on the wall.'],
    ['Escape via Carriage Eight', 'Only the last carriage would clear the junction.'],
    ['The Midnight Diversion', 'Someone had changed our destination while we slept.'],
    ['Tunnel of False Echoes', 'I stopped running but the footsteps kept coming.'],
    ['The Locked Interchange', 'Every exit led back to the same empty kiosk.'],
    ['No Return to Depot Seven', 'The train rolled out with every seat empty except mine.'],
  ]],
]

// 20 invented author names, assigned to books in rotation.
const authors = [
  // Authors 1–5.
  'Nira Kheya', 'Arit Palash', 'Ruba Nodi', 'Tuhin Kanan', 'Safa Noorani',
  // Authors 6–10.
  'Joya Taal', 'Binu Arka', 'Omi Shishir', 'Asha Lota', 'Kiron Dola',
  // Authors 11–15.
  'Mahi Rodela', 'Rafi Bonik', 'Rumi Taru', 'Neel Kori', 'Rina Shapla',
  // Authors 16–20.
  'Adil Kuhu', 'Tara Bokul', 'Pavel Arohi', 'Ira Jhinuk', 'Sami Orko',
]

// isbnFor: a valid 13-digit ISBN for book number `index` (978-984 is Bangladesh's ISBN prefix).
function isbnFor(index) {
  // The first 12 digits.
  const digits = String(978984970000 + index)
  // ISBN-13 checksum: digits weighted alternately 1 and 3.
  const sum = [...digits].reduce((n, digit, i) => n + digit * (i % 2 ? 3 : 1), 0)
  // Check digit makes the weighted total a multiple of 10.
  return digits + (10 - sum % 10) % 10
}

// Sample review texts, used in rotation.
const feedback = [
  'I read the first few pages aloud and ended up finishing it with my sister.',
  'The middle felt slow, but I still keep coming back to the opening.',
  'A lovely gift. The print was easy on the eyes too.',
  'I marked so many passages that I ran out of paper tabs.',
  'Short enough for my commute and worth reading twice.',
  'Our reading group spent an hour discussing just the first few pages.',
  'I enjoyed the writing, though I wish the type were a little larger.',
]

// seed: build and return a full in-memory store { books, users, orders, coupons, settings, audit, notifications }.
export function seed() {
  // Reference time for every date.
  const now = Date.now()
  // ago(h): ISO date `h` hours before now (negative = in the future).
  const ago = hours => new Date(now - hours * 3600000).toISOString()
  // Built below.
  const books = []
  // For each genre…
  for (const [genre, description, titles] of shelves) {
    // …and each title in it.
    for (const [title, sample] of titles) {
      // Running book number.
      const i = books.length
      // Add a book.
      books.push({
        // Unique id, rotating author.
        id: crypto.randomUUID(), title, author: authors[i % authors.length],
        // Valid ISBN; year 2014–2026; price ৳300–৳909 (varied by index arithmetic).
        isbn: isbnFor(i), genre, year: 2014 + i * 7 % 13, price: 300 + i * 130 % 610,
        // Stock 0–28 (some books sold out); low-stock threshold 4; no cover; not archived.
        stock: (i * 17 + 12) % 29, threshold: 4, cover: '', archived: false,
        // Sample, description; reviews are added below.
        sample, description, reviews: [],
      })
    }
  }

  // 30 customer names.
  const names = [
    'Ayla Nahar', 'Tahmid Jhinuk', 'Ishra Apon', 'Arif Shuvo', 'Muna Rini',
    'Rohan Neel', 'Mili Arshi', 'Saad Rodel', 'Maya Meher', 'Omar Tushar',
    'Ayan Rafi', 'Laboni Sriti', 'Reza Abir', 'Shila Tithi', 'Robin Shanto',
    'Raisa Diba', 'Rony Anik', 'Tisha Pori', 'Emon Raju', 'Lamia Shikha',
    'Zara Jui', 'Pial Adib', 'Nadia Alo', 'Jamal Rahi', 'Rupa Mira',
    'Anik Jibon', 'Bithi Urmi', 'Imran Raju', 'Joya Tuli', 'Fahim Niloy',
  ]
  // 30 customers plus one admin (the last name).
  const users = [...names, 'Nila Kheya'].map((name, i) => ({
    // Id, name, and email such as "ayla.nahar@example.test" (.test is a reserved domain, never real).
    id: crypto.randomUUID(), name, email: name.toLowerCase().replace(' ', '.') + '@example.test',
    // The last user is the admin.
    role: i === names.length ? 'admin' : 'customer', suspended: false,
    // Empty lists to start.
    wishlist: [], recent: [], alerts: [], cart: [],
    // One saved address; every third user lives inside Dhaka.
    addresses: [{
      // Fictional street address.
      address: (i + 1) + ' Paper Kite Lane, ' + (i % 3 ? 'Cloud Bay' : 'Ink Garden, Dhaka'),
      // 11-digit phone starting 017…; delivery region.
      phone: String(1700000000 + i).padStart(11, '0'), region: i % 3 ? 'outside' : 'inside',
    }],
  }))
  // The admin user.
  const admin = users.at(-1)
  // Insert "Mira", a customer with no orders yet (to test first-order coupons), just before the admin.
  users.splice(-1, 0, {
    // Copy of user 0's shape with a new identity.
    ...users[0], id: crypto.randomUUID(), name: 'Mira · First order', email: 'mira@example.test',
    // Her own address.
    addresses: [{ address: '8 Paper Kite Lane, Ink Garden, Dhaka', phone: '01700000000', region: 'inside' }],
    // One book in her cart.
    cart: [{ bookId: books[0].id, qty: 1 }],
  })
  // Give user 0 a wishlist…
  users[0].wishlist = [books[2].id, books[8].id]
  // …recently viewed books…
  users[0].recent = [books[0].id, books[8].id, books[16].id]
  // …an alert on a sold-out book…
  users[0].alerts = [books.find(b => !b.stock).id]
  // …and a cart.
  users[0].cart = [{ bookId: books[0].id, qty: 1 }, { bookId: books[2].id, qty: 1 }]

  // Delivery fees and the free-delivery threshold (same as the live defaults).
  const settings = { inside: 60, outside: 120, free: 1500 }
  // Shared coupon defaults: active, expires in 180 days, any genre, any order, once per customer.
  const offer = { active: true, expires: ago(-180 * 24).slice(0, 10), genre: '', first: false, limit: 1 }
  // Four coupons covering each coupon type.
  const coupons = [
    // 10% off, first order only, at most ৳200.
    { ...offer, code: 'WELCOME10', type: 'percent', value: 10, min: 0, cap: 200, first: true },
    // 20% off Ekushey books over ৳300, at most ৳300.
    { ...offer, code: 'BOOKFAIR20', type: 'percent', value: 20, min: 300, cap: 300, genre: 'Ekushey' },
    // Free delivery over ৳500.
    { ...offer, code: 'FREESHIP', type: 'shipping', value: 0, min: 500, cap: 0 },
    // ৳100 off — already expired (2 days ago), to test rejection.
    { ...offer, code: 'LASTFAIR', type: 'fixed', value: 100, min: 500, cap: 0, expires: ago(48).slice(0,10) },
  ]

  // Built below.
  const orders = []
  const audit = []
  const notifications = []
  // Normal lifecycle.
  const fulfillment = ['confirmed', 'processing', 'shipped', 'delivered']
  // Final statuses used for each reader's latest order (covers every state).
  const latest = ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled',
    'requested', 'approved', 'rejected', 'refunded', 'delivered']

  // Five purchases per reader, from last season through today's open orders.
  for (let i = 0; i < names.length * 5; i++) {
    // Which customer.
    const reader = i % names.length
    // Their record.
    const user = users[reader]
    // Round 0–4 (4 = the most recent).
    const round = Math.floor(i / names.length)
    // Latest round gets varied statuses; round 2 has some refunds; the rest are delivered.
    const status = round === 4 ? latest[reader % latest.length]
      : round === 2 && reader % 6 === 0 ? 'refunded' : 'delivered'
    // The status steps this order went through.
    const steps = status === 'cancelled' ? ['confirmed', 'cancelled']
      // Up to its current normal step.
      : fulfillment.includes(status) ? fulfillment.slice(0, fulfillment.indexOf(status) + 1)
      // Delivered, then a return was requested.
      : [...fulfillment, 'requested']
    // Refund path: approved, then refunded.
    if (status === 'refunded') steps.push('approved', 'refunded')
    // Return decided.
    else if (status === 'approved' || status === 'rejected') steps.push(status)

    // How many hours ago it was placed (recent for round 4, weeks ago for older rounds).
    const age = round === 4 ? 1 + reader + (steps.length - 1) * 18 : (120 - i) * 24 + 192
    // One history entry per step, 18 hours apart.
    const history = steps.map((step, j) => ({
      // Step and its time.
      status: step, date: ago(age - j * 18),
      // Customer actions vs admin actions.
      actor: ['confirmed', 'cancelled', 'requested'].includes(step) ? user.name : admin.name,
    }))
    // First book (spread across the catalogue).
    const selected = [books[i * 37 % books.length]]
    // Two of every three orders get a second book.
    if (i % 3) selected.push(books[(i * 37 + 9) % books.length])
    // Lines with prices copied; some first lines have 2 copies.
    const items = selected.map(({ id, title, price }, j) => ({
      bookId: id, title, price, qty: !j && i % 5 === 1 ? 2 : 1,
    }))
    // Sum of lines.
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0)
    // Delivery details.
    const details = user.addresses[0]
    // Some first-round orders used WELCOME10.
    const coupon = round === 0 && reader % 2 ? coupons[0] : null
    // Percent discount with its cap.
    const discount = coupon ? Math.min(coupon.cap, subtotal * coupon.value / 100) : 0
    // Free over the threshold, otherwise the zone fee.
    const delivery = subtotal >= settings.free ? 0 : settings[details.region]
    // Rotating payment method.
    const payment = ['cash', 'card', 'bkash', 'nagad'][i % 4]
    // Online is paid immediately (simulated); cash only after delivery; cancelled/refunded = not paid.
    const paid = !['cancelled', 'refunded'].includes(status) && (payment !== 'cash' || steps.includes('delivered'))
    // Reason text for returns and cancellations.
    const reason = steps.includes('requested') ? 'The binding arrived damaged.'
      : status === 'cancelled' ? 'Ordered by mistake.' : ''
    // Order id.
    const id = crypto.randomUUID()
    // Add the order.
    orders.push({
      // Identity, owner, placed date, status, lines and money.
      id, userId: user.id, date: history[0].date, status, items, subtotal, discount, delivery,
      // Total, payment and coupon code.
      total: subtotal + delivery - discount, payment, paid, coupon: coupon?.code ?? '',
      // Address/phone/region, reason, history.
      ...details, reason, history,
    })
    // Older delivered orders leave a review (reader 0 never reviews, to test the review form).
    if (status === 'delivered' && reader && round < 4) {
      // Add a review to the first book.
      selected[0].reviews.push({
        // Rating chosen in rotation.
        userId: user.id, rating: [5, 3, 5, 5, 4, 4, 3][i % feedback.length],
        // Text, three days after placing.
        text: feedback[i % feedback.length], date: ago(age - 72),
      })
    }
    // Last history step.
    const { date, actor } = history.at(-1)
    // e.g. "Order #1a2b3c4d delivered".
    const action = 'Order #' + id.slice(0, 8) + ' ' + status
    // Audit entry.
    audit.push({ date, actor, action })
    // Notification (older ones already read).
    notifications.push({ id: crypto.randomUUID(), date, userId: user.id, text: action, read: round < 3 })
  }
  // Sort comparator: newest date first.
  const newest = (a, b) => b.date.localeCompare(a.date)
  // The finished store.
  return {
    // Books, users, orders (newest first), coupons, settings.
    books, users, orders: orders.sort(newest), coupons, settings,
    // Audit and notifications, newest first.
    audit: audit.sort(newest), notifications: notifications.sort(newest),
  }
}
