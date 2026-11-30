import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react';
import { stallFor } from '../data/catalogue.js';
import BookItem from './BookItem.jsx';

// Banner is 152px tall (9.5rem). Rolled up, only a 28px band of cloth shows.
const BANNER = {
  rolled: 'inset(0px 0px 124px 0px)',
  peek: 'inset(0px 0px 108px 0px)',
  lowered: 'inset(0px 0px 0px 0px)',
};
const EASE_OUT = [0.16, 1, 0.3, 1];

// Books are laid on the counter one after another, as a stallholder sets them out.
const counterList = {
  out: { opacity: 0, y: 10, transition: { duration: 0.15, ease: 'easeIn' } },
  in: { opacity: 1, y: 0, transition: { delayChildren: 0.22, staggerChildren: 0.08 } },
};
const counterItem = {
  out: { opacity: 0, y: -18, rotate: -1.5 },
  in: { opacity: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } },
};

/** genres: [{ slug, name, description, bookCount }] and books from GET /api/books. */
export default function Stalls({ genres, books }) {
  const [active, setActive] = useState(genres[0].slug);
  const tabs = useRef([]);
  const banners = useRef({});
  const swungFor = useRef(genres[0].slug);
  const reduce = useReducedMotion();

  // The unrolled cloth swings once on its pole and settles. Run imperatively so it
  // plays however the stall was chosen (click while hovered, tap, or keyboard).
  useEffect(() => {
    if (swungFor.current === active) return undefined;
    swungFor.current = active;
    const el = banners.current[active];
    if (reduce || !el) return undefined;
    const swing = animate(el, { skewX: [0, 3, -1.5, 0] }, { duration: 0.6, delay: 0.2, ease: 'easeOut' });
    return () => swing.stop();
  }, [active, reduce]);

  const onKeyDown = (e, i) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let next = null;
    if (step) next = (i + step + genres.length) % genres.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = genres.length - 1;
    if (next === null) return;
    e.preventDefault();
    setActive(genres[next].slug);
    tabs.current[next]?.focus();
  };

  const stall = stallFor(active);
  const genre = genres.find((g) => g.slug === active);
  const shelf = books.filter((b) => b.genre === active);

  return (
    <div className="stalls">
      <div className="stall-row" role="tablist" aria-label="Genre stalls">
        {genres.map((g, i) => {
          const s = stallFor(g.slug);
          const n = g.bookCount;
          const selected = g.slug === active;
          const banner = {
            rolled: { clipPath: BANNER.rolled, transition: { clipPath: { duration: 0.3, ease: EASE_OUT } } },
            peek: { clipPath: BANNER.peek, transition: { duration: 0.2, ease: EASE_OUT } },
            lowered: { clipPath: BANNER.lowered, transition: { clipPath: { duration: 0.5, ease: EASE_OUT } } },
          };
          return (
            <motion.button
              key={g.slug}
              ref={(el) => (tabs.current[i] = el)}
              id={`stall-${g.slug}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="stall-counter"
              tabIndex={selected ? 0 : -1}
              className="stall"
              style={{ '--cloth': s.cloth, '--cloth-ink': s.ink }}
              onClick={() => setActive(g.slug)}
              onKeyDown={(e) => onKeyDown(e, i)}
              initial={false}
              animate={selected ? 'lowered' : 'rolled'}
              whileHover={selected ? undefined : 'peek'}
            >
              <span className="stall__board">
                <span className="stall__bn" lang="bn">{s.bn}</span>
                <span className="stall__name">{g.name}</span>
              </span>
              <motion.span className="stall__banner" variants={banner} ref={(el) => (banners.current[g.slug] = el)}>
                <span className="stall__blurb">{g.description}</span>
                <span className="stall__count">{n} {n === 1 ? 'title' : 'titles'}</span>
              </motion.span>
            </motion.button>
          );
        })}
      </div>

      <div
        id="stall-counter"
        className="counter"
        role="tabpanel"
        aria-labelledby={`stall-${active}`}
        style={{ '--cloth': stall.cloth, '--cloth-ink': stall.ink }}
      >
        <div className="counter__head">
          <h3 className="counter__title">On the {genre.name.toLowerCase()} counter</h3>
          <Link className="link-paint" to={`/books?genre=${active}`}>All {genre.name.toLowerCase()} books</Link>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.ul
            className="counter__list"
            key={active}
            variants={reduce ? undefined : counterList}
            initial="out"
            animate="in"
            exit="out"
          >
            {shelf.map((b) => (
              <motion.li className="item" key={b.isbn} variants={reduce ? undefined : counterItem}>
                <BookItem book={b} />
              </motion.li>
            ))}
          </motion.ul>
        </AnimatePresence>
      </div>
    </div>
  );
}
