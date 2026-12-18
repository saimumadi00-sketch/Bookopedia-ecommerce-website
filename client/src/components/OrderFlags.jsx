// FILE: components/OrderFlags.jsx — the order progress shown as hanging cloth flags (Pending → Processing → Shipped → Delivered).
// Design patterns:
//   - Presentational component with two modes: no `current` = the home-page explainer; with `current` = one order's progress tracker.
//   - State-to-view mapping (lookup tables): ORDER_STAGES and `outcomes` map order states to labels, colours and sentences.
// Connected to: pages/ReceiptPage.jsx (tracker mode, via stageIndex), pages/Home.jsx (imports ORDER_STAGES for the
//   "follow your order" section), lib/orders.js (ORDER_FLOW, normalStatus, statusLabel).
// Library: motion/react for the "flags hung one after another" animation.

// m = lightweight motion components; useReducedMotion respects the OS setting.
import { m, useReducedMotion } from 'motion/react';
// Status helpers shared with the rest of the app.
import { normalStatus, ORDER_FLOW, statusLabel } from '../lib/orders.js';

// The four normal stages: English name, Bangla name, flag colour, text colour, explanation. Order matches ORDER_FLOW.
export const ORDER_STAGES = [
  // Stage 0 ('confirmed' in the database).
  { name: 'Pending', bn: 'অপেক্ষমাণ', cloth: 'var(--marigold)', ink: 'var(--ink)', text: 'Your order is placed, stock is reserved and your invoice is ready to view or print.' },
  // Stage 1.
  { name: 'Processing', bn: 'প্রস্তুত হচ্ছে', cloth: 'var(--indigo)', ink: 'var(--white)', text: 'The store is packing your books.' },
  // Stage 2.
  { name: 'Shipped', bn: 'পাঠানো হয়েছে', cloth: 'var(--red)', ink: 'var(--white)', text: 'Your parcel is on its way to your saved address.' },
  // Stage 3.
  { name: 'Delivered', bn: 'পৌঁছেছে', cloth: 'var(--green)', ink: 'var(--white)', text: 'The books are with you. Now you can rate and review them.' },
];

// Statuses outside the normal flow: [Bangla name, explanation]. These show as one single flag instead of four.
const outcomes = {
  // Cancelled by the customer before shipping.
  cancelled: ['বাতিল', 'This order was cancelled.'],
  // Customer asked to return a delivered order.
  requested: ['ফেরতের আবেদন', 'The store is reviewing your return request.'],
  // Admin approved the return.
  approved: ['ফেরত অনুমোদিত', 'Your return was approved. Your refund is pending.'],
  // Admin rejected the return.
  rejected: ['আবেদন প্রত্যাখ্যাত', 'The store declined your return request.'],
  // Money returned (simulated).
  refunded: ['টাকা ফেরত', 'Your payment was refunded.'],
};
// Every status in index order: 0–3 = normal flow, 4+ = outcomes.
const statuses = [...ORDER_FLOW, ...Object.keys(outcomes)];
// stageIndex: database status → index into `statuses` (ReceiptPage passes the result as `current`).
export const stageIndex = (status) => statuses.indexOf(normalStatus(status));

// The order route hangs its flags in sequence: Pending first, Delivered last.
// Parent animation variant: children animate one after another (stagger).
const flagString = { hung: { transition: { staggerChildren: 0.22, delayChildren: 0.1 } } };
// Child variants: "folded" (hidden, raised, tilted) → "hung" (in place, with a springy swing).
const flagStage = {
  // Start state.
  folded: { opacity: 0, y: -28, rotate: -8 },
  // End state.
  hung: { opacity: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 210, damping: 13 } },
};

/**
 * The four order-route flags. Without `current` it is the homepage explainer;
 * with `current` (0-3) it shows one order's progress: earlier and current flags in
 * full cloth, later ones dimmed, and only the current stage's sentence shown.
 */
// OrderFlags: current = index from stageIndex (or null); compact = smaller layout; label = accessible name of the list.
export default function OrderFlags({ current = null, compact = false, label }) {
  // Skip the animation if the user prefers reduced motion.
  const reduce = useReducedMotion();
  // Tracker mode when a current stage was given.
  const tracking = current !== null;
  // The status name at that index (undefined in explainer mode).
  const status = statuses[current];
  // Is it an outcome (cancelled, return…)?
  const outcome = outcomes[status];
  // Outcome → one indigo flag describing it; normal → the four standard flags.
  const stages = outcome ? [{
    // English label from lib/orders.js; Bangla and sentence from `outcomes`.
    name: statusLabel(status), bn: outcome[0], text: outcome[1],
    // Indigo cloth with white text.
    cloth: 'var(--indigo)', ink: 'var(--white)',
  }] : ORDER_STAGES;
  // Return the list.
  return (
    // Animated ordered list.
    <m.ol
      // Base class plus the compact variant.
      className={`flags${compact ? ' flags--compact' : ''}`}
      // e.g. "Order progress".
      aria-label={label}
      // A single outcome flag spans the full width.
      style={outcome ? { gridTemplateColumns: '1fr' } : undefined}
      // Parent variants (stagger).
      variants={flagString}
      // Start folded, unless reduced motion (then render in place).
      initial={reduce ? false : 'folded'}
      // Animate to "hung" when scrolled into view.
      whileInView="hung"
      // Only once, when a quarter of it is visible.
      viewport={{ once: true, amount: 0.25 }}
    >
      {/* One list item per stage. */}
      {stages.map((s, i) => {
        // Stages after the current one are dimmed.
        const ahead = tracking && i > current;
        // The current stage (or the single outcome flag).
        const here = tracking && (outcome || i === current);
        // Return the item.
        return (
          // Animated list item.
          <m.li
            // flags__stage--ahead dims future stages.
            className={`flags__stage${ahead ? ' flags__stage--ahead' : ''}`}
            // Stable key.
            key={s.name}
            // Screen readers announce "current step".
            aria-current={here ? 'step' : undefined}
            // Colours through CSS variables; swing from the top edge.
            style={{ '--cloth': s.cloth, '--cloth-ink': s.ink, transformOrigin: '50% 0' }}
            // Child variants (folded → hung).
            variants={flagStage}
          >
            {/* The flag cloth showing Bangla and English names. */}
            <span className="flags__flag">
              {/* Bangla name, marked lang="bn" so it gets correct pronunciation and font. */}
              <span lang="bn" className="flags__bn">{s.bn}</span>
              {/* English name. */}
              <span className="flags__name">{s.name}</span>
            </span>
            {/* Sentence: every stage in explainer mode; only the current one in tracker mode. */}
            {(!tracking || here) && <p className="flags__text">{s.text}</p>}
          </m.li>
        );
      })}
    </m.ol>
  );
}
