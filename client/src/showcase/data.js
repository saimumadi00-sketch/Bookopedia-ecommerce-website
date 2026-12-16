const shelves = [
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

const authors = [
  'Nira Kheya', 'Arit Palash', 'Ruba Nodi', 'Tuhin Kanan', 'Safa Noorani',
  'Joya Taal', 'Binu Arka', 'Omi Shishir', 'Asha Lota', 'Kiron Dola',
  'Mahi Rodela', 'Rafi Bonik', 'Rumi Taru', 'Neel Kori', 'Rina Shapla',
  'Adil Kuhu', 'Tara Bokul', 'Pavel Arohi', 'Ira Jhinuk', 'Sami Orko',
]

function isbnFor(index) {
  const digits = String(978984970000 + index)
  const sum = [...digits].reduce((n, digit, i) => n + digit * (i % 2 ? 3 : 1), 0)
  return digits + (10 - sum % 10) % 10
}

const feedback = [
  'I read the first few pages aloud and ended up finishing it with my sister.',
  'The middle felt slow, but I still keep coming back to the opening.',
  'A lovely gift. The print was easy on the eyes too.',
  'I marked so many passages that I ran out of paper tabs.',
  'Short enough for my commute and worth reading twice.',
  'Our reading group spent an hour discussing just the first few pages.',
  'I enjoyed the writing, though I wish the type were a little larger.',
]

export function seed() {
  const now = Date.now()
  const ago = hours => new Date(now - hours * 3600000).toISOString()
  const books = []
  for (const [genre, description, titles] of shelves) {
    for (const [title, sample] of titles) {
      const i = books.length
      books.push({
        id: crypto.randomUUID(), title, author: authors[i % authors.length],
        isbn: isbnFor(i), genre, year: 2014 + i * 7 % 13, price: 300 + i * 130 % 610,
        stock: (i * 17 + 12) % 29, threshold: 4, cover: '', archived: false,
        sample, description, reviews: [],
      })
    }
  }

  const names = [
    'Ayla Nahar', 'Tahmid Jhinuk', 'Ishra Apon', 'Arif Shuvo', 'Muna Rini',
    'Rohan Neel', 'Mili Arshi', 'Saad Rodel', 'Maya Meher', 'Omar Tushar',
    'Ayan Rafi', 'Laboni Sriti', 'Reza Abir', 'Shila Tithi', 'Robin Shanto',
    'Raisa Diba', 'Rony Anik', 'Tisha Pori', 'Emon Raju', 'Lamia Shikha',
    'Zara Jui', 'Pial Adib', 'Nadia Alo', 'Jamal Rahi', 'Rupa Mira',
    'Anik Jibon', 'Bithi Urmi', 'Imran Raju', 'Joya Tuli', 'Fahim Niloy',
  ]
  const users = [...names, 'Nila Kheya'].map((name, i) => ({
    id: crypto.randomUUID(), name, email: name.toLowerCase().replace(' ', '.') + '@example.test',
    role: i === names.length ? 'admin' : 'customer', suspended: false,
    wishlist: [], recent: [], alerts: [], cart: [],
    addresses: [{
      address: (i + 1) + ' Paper Kite Lane, ' + (i % 3 ? 'Cloud Bay' : 'Ink Garden, Dhaka'),
      phone: String(1700000000 + i).padStart(11, '0'), region: i % 3 ? 'outside' : 'inside',
    }],
  }))
  const admin = users.at(-1)
  users.splice(-1, 0, {
    ...users[0], id: crypto.randomUUID(), name: 'Mira · First order', email: 'mira@example.test',
    addresses: [{ address: '8 Paper Kite Lane, Ink Garden, Dhaka', phone: '01700000000', region: 'inside' }],
    cart: [{ bookId: books[0].id, qty: 1 }],
  })
  users[0].wishlist = [books[2].id, books[8].id]
  users[0].recent = [books[0].id, books[8].id, books[16].id]
  users[0].alerts = [books.find(b => !b.stock).id]
  users[0].cart = [{ bookId: books[0].id, qty: 1 }, { bookId: books[2].id, qty: 1 }]

  const settings = { inside: 60, outside: 120, free: 1500 }
  const offer = { active: true, expires: ago(-180 * 24).slice(0, 10), genre: '', first: false, limit: 1 }
  const coupons = [
    { ...offer, code: 'WELCOME10', type: 'percent', value: 10, min: 0, cap: 200, first: true },
    { ...offer, code: 'BOOKFAIR20', type: 'percent', value: 20, min: 300, cap: 300, genre: 'Ekushey' },
    { ...offer, code: 'FREESHIP', type: 'shipping', value: 0, min: 500, cap: 0 },
    { ...offer, code: 'LASTFAIR', type: 'fixed', value: 100, min: 500, cap: 0, expires: ago(48).slice(0,10) },
  ]

  const orders = []
  const audit = []
  const notifications = []
  const fulfillment = ['confirmed', 'processing', 'shipped', 'delivered']
  const latest = ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled',
    'requested', 'approved', 'rejected', 'refunded', 'delivered']

  // Five purchases per reader, from last season through today's open orders.
  for (let i = 0; i < names.length * 5; i++) {
    const reader = i % names.length
    const user = users[reader]
    const round = Math.floor(i / names.length)
    const status = round === 4 ? latest[reader % latest.length]
      : round === 2 && reader % 6 === 0 ? 'refunded' : 'delivered'
    const steps = status === 'cancelled' ? ['confirmed', 'cancelled']
      : fulfillment.includes(status) ? fulfillment.slice(0, fulfillment.indexOf(status) + 1)
      : [...fulfillment, 'requested']
    if (status === 'refunded') steps.push('approved', 'refunded')
    else if (status === 'approved' || status === 'rejected') steps.push(status)

    const age = round === 4 ? 1 + reader + (steps.length - 1) * 18 : (120 - i) * 24 + 192
    const history = steps.map((step, j) => ({
      status: step, date: ago(age - j * 18),
      actor: ['confirmed', 'cancelled', 'requested'].includes(step) ? user.name : admin.name,
    }))
    const selected = [books[i * 37 % books.length]]
    if (i % 3) selected.push(books[(i * 37 + 9) % books.length])
    const items = selected.map(({ id, title, price }, j) => ({
      bookId: id, title, price, qty: !j && i % 5 === 1 ? 2 : 1,
    }))
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0)
    const details = user.addresses[0]
    const coupon = round === 0 && reader % 2 ? coupons[0] : null
    const discount = coupon ? Math.min(coupon.cap, subtotal * coupon.value / 100) : 0
    const delivery = subtotal >= settings.free ? 0 : settings[details.region]
    const payment = ['cash', 'card', 'bkash', 'nagad'][i % 4]
    const paid = !['cancelled', 'refunded'].includes(status) && (payment !== 'cash' || steps.includes('delivered'))
    const reason = steps.includes('requested') ? 'The binding arrived damaged.'
      : status === 'cancelled' ? 'Ordered by mistake.' : ''
    const id = crypto.randomUUID()
    orders.push({
      id, userId: user.id, date: history[0].date, status, items, subtotal, discount, delivery,
      total: subtotal + delivery - discount, payment, paid, coupon: coupon?.code ?? '',
      ...details, reason, history,
    })
    if (status === 'delivered' && reader && round < 4) {
      selected[0].reviews.push({
        userId: user.id, rating: [5, 3, 5, 5, 4, 4, 3][i % feedback.length],
        text: feedback[i % feedback.length], date: ago(age - 72),
      })
    }
    const { date, actor } = history.at(-1)
    const action = 'Order #' + id.slice(0, 8) + ' ' + status
    audit.push({ date, actor, action })
    notifications.push({ id: crypto.randomUUID(), date, userId: user.id, text: action, read: round < 3 })
  }
  const newest = (a, b) => b.date.localeCompare(a.date)
  return {
    books, users, orders: orders.sort(newest), coupons, settings,
    audit: audit.sort(newest), notifications: notifications.sort(newest),
  }
}
