// Display data for the catalogue. The books themselves come from the store snapshot.
// FILE: data/catalogue.js — display constants (stall colours, Bangla names) and the money formatter.
// Design pattern: Lookup table / configuration object — look and feel kept as data, separate from components.
// Connected to: pages/Home.jsx (stallFor, clothStyle, formatBDT), pages/UserDashboard.jsx, showcase/Admin.jsx and
//   showcase/Checkout.jsx (formatBDT).

// Each genre is a stall: banner cloth colour, its ink, and the Bangla signboard name.
// Keys are genre "slugs" (lower-case, hyphenated), as produced by Home.jsx's slug() helper.
export const STALL = {
  // Red cloth, white text, Bangla name "Uponnash" (novel).
  novel: { cloth: '#C8332B', ink: '#FFFFFF', bn: 'উপন্যাস' },
  // Indigo cloth for science fiction.
  'science-fiction': { cloth: '#2C3E8C', ink: '#FFFFFF', bn: 'বিজ্ঞান কল্পকাহিনি' },
  // Teal cloth for documentary.
  documentary: { cloth: '#157780', ink: '#FFFFFF', bn: 'প্রামাণ্য' },
  // Marigold cloth with dark text (white would be unreadable on yellow) for history.
  history: { cloth: '#F2B233', ink: '#1A1412', bn: 'ইতিহাস' },
  // Brown cloth for academic.
  academic: { cloth: '#7A4A22', ink: '#FFFFFF', bn: 'একাডেমিক' },
  // Pink cloth for biography.
  biography: { cloth: '#C2306C', ink: '#FFFFFF', bn: 'জীবনী' },
};
// Fallback for genres not listed above: dark ink cloth, white text, no Bangla name.
const INK_CLOTH = { cloth: '#1A1412', ink: '#FFFFFF', bn: '' };
// stallFor: the colours for a genre slug, or the fallback (?? returns the right side only when the left is null/undefined).
export const stallFor = (slug) => STALL[slug] ?? INK_CLOTH;
// clothStyle: a React style object setting the CSS custom properties --cloth and --cloth-ink, which the stall CSS reads.
export const clothStyle = (slug) => ({ '--cloth': stallFor(slug).cloth, '--cloth-ink': stallFor(slug).ink });

// formatBDT: 1234.5 → "৳1,234.5". 'en-IN' groups digits the South Asian way (1,00,000), which matches Bangladeshi usage.
export const formatBDT = (amount) => `৳${amount.toLocaleString('en-IN')}`;
