import { m, useReducedMotion } from 'motion/react';
import { normalStatus, ORDER_FLOW, statusLabel } from '../lib/orders.js';

export const ORDER_STAGES = [
  { name: 'Pending', bn: 'অপেক্ষমাণ', cloth: 'var(--marigold)', ink: 'var(--ink)', text: 'Your order is placed, stock is reserved and your invoice is ready to view or print.' },
  { name: 'Processing', bn: 'প্রস্তুত হচ্ছে', cloth: 'var(--indigo)', ink: 'var(--white)', text: 'The store is packing your books.' },
  { name: 'Shipped', bn: 'পাঠানো হয়েছে', cloth: 'var(--red)', ink: 'var(--white)', text: 'Your parcel is on its way to your saved address.' },
  { name: 'Delivered', bn: 'পৌঁছেছে', cloth: 'var(--green)', ink: 'var(--white)', text: 'The books are with you. Now you can rate and review them.' },
];

const outcomes = {
  cancelled: ['বাতিল', 'This order was cancelled.'],
  requested: ['ফেরতের আবেদন', 'The store is reviewing your return request.'],
  approved: ['ফেরত অনুমোদিত', 'Your return was approved. Your refund is pending.'],
  rejected: ['আবেদন প্রত্যাখ্যাত', 'The store declined your return request.'],
  refunded: ['টাকা ফেরত', 'Your payment was refunded.'],
};
const statuses = [...ORDER_FLOW, ...Object.keys(outcomes)];
export const stageIndex = (status) => statuses.indexOf(normalStatus(status));

// The order route hangs its flags in sequence: Pending first, Delivered last.
const flagString = { hung: { transition: { staggerChildren: 0.22, delayChildren: 0.1 } } };
const flagStage = {
  folded: { opacity: 0, y: -28, rotate: -8 },
  hung: { opacity: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 210, damping: 13 } },
};

/**
 * The four order-route flags. Without `current` it is the homepage explainer;
 * with `current` (0-3) it shows one order's progress: earlier and current flags in
 * full cloth, later ones dimmed, and only the current stage's sentence shown.
 */
export default function OrderFlags({ current = null, compact = false, label }) {
  const reduce = useReducedMotion();
  const tracking = current !== null;
  const status = statuses[current];
  const outcome = outcomes[status];
  const stages = outcome ? [{
    name: statusLabel(status), bn: outcome[0], text: outcome[1],
    cloth: 'var(--indigo)', ink: 'var(--white)',
  }] : ORDER_STAGES;
  return (
    <m.ol
      className={`flags${compact ? ' flags--compact' : ''}`}
      aria-label={label}
      style={outcome ? { gridTemplateColumns: '1fr' } : undefined}
      variants={flagString}
      initial={reduce ? false : 'folded'}
      whileInView="hung"
      viewport={{ once: true, amount: 0.25 }}
    >
      {stages.map((s, i) => {
        const ahead = tracking && i > current;
        const here = tracking && (outcome || i === current);
        return (
          <m.li
            className={`flags__stage${ahead ? ' flags__stage--ahead' : ''}`}
            key={s.name}
            aria-current={here ? 'step' : undefined}
            style={{ '--cloth': s.cloth, '--cloth-ink': s.ink, transformOrigin: '50% 0' }}
            variants={flagStage}
          >
            <span className="flags__flag">
              <span lang="bn" className="flags__bn">{s.bn}</span>
              <span className="flags__name">{s.name}</span>
            </span>
            {(!tracking || here) && <p className="flags__text">{s.text}</p>}
          </m.li>
        );
      })}
    </m.ol>
  );
}
