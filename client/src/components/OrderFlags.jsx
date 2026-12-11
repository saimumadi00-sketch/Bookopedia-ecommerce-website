import { m, useReducedMotion } from 'motion/react';

export const ORDER_STAGES = [
  { name: 'Pending', bn: 'অপেক্ষমাণ', cloth: 'var(--marigold)', ink: 'var(--ink)', text: 'Your order is placed, stock is reserved and your invoice is ready to view or print.' },
  { name: 'Processing', bn: 'প্রস্তুত হচ্ছে', cloth: 'var(--indigo)', ink: 'var(--white)', text: 'The store is packing your books.' },
  { name: 'Shipped', bn: 'পাঠানো হয়েছে', cloth: 'var(--red)', ink: 'var(--white)', text: 'Your parcel is on its way to your saved address.' },
  { name: 'Delivered', bn: 'পৌঁছেছে', cloth: 'var(--green)', ink: 'var(--white)', text: 'The books are with you. Now you can rate and review them.' },
];

// orders.order_status → flag index; a freshly placed order is 'confirmed', which is the Pending flag
const STAGE_INDEX = { pending: 0, confirmed: 0, processing: 1, shipped: 2, delivered: 3 };
export const stageIndex = (status) => STAGE_INDEX[String(status || '').toLowerCase()] ?? 0;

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
  return (
    <m.ol
      className={`flags${compact ? ' flags--compact' : ''}`}
      aria-label={label}
      variants={flagString}
      initial={reduce ? false : 'folded'}
      whileInView="hung"
      viewport={{ once: true, amount: 0.25 }}
    >
      {ORDER_STAGES.map((s, i) => {
        const ahead = tracking && i > current;
        const here = tracking && i === current;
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
