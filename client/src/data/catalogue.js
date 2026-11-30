// Display data for the catalogue. The books themselves come from GET /api/books.

// Each genre is a stall: banner cloth colour, its ink, and the Bangla signboard name.
export const STALL = {
  novel: { cloth: '#C8332B', ink: '#FFFFFF', bn: 'উপন্যাস' },
  'science-fiction': { cloth: '#2C3E8C', ink: '#FFFFFF', bn: 'বিজ্ঞান কল্পকাহিনি' },
  documentary: { cloth: '#157780', ink: '#FFFFFF', bn: 'প্রামাণ্য' },
  history: { cloth: '#F2B233', ink: '#1A1412', bn: 'ইতিহাস' },
  academic: { cloth: '#7A4A22', ink: '#FFFFFF', bn: 'একাডেমিক' },
  biography: { cloth: '#C2306C', ink: '#FFFFFF', bn: 'জীবনী' },
};
const INK_CLOTH = { cloth: '#1A1412', ink: '#FFFFFF', bn: '' };
export const stallFor = (slug) => STALL[slug] ?? INK_CLOTH;
export const clothStyle = (slug) => ({ '--cloth': stallFor(slug).cloth, '--cloth-ink': stallFor(slug).ink });

export const LOW_STOCK_THRESHOLD = 5;

export const formatBDT = (amount) => `৳${amount.toLocaleString('en-IN')}`;

export const formatISBN = (isbn) =>
  isbn.length === 13 ? `${isbn.slice(0, 3)}-${isbn.slice(3, 4)}-${isbn.slice(4, 9)}-${isbn.slice(9, 12)}-${isbn.slice(12)}` : isbn;
