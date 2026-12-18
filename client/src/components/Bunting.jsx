// FILE: components/Bunting.jsx — the decorative string of paper flags across the top of the header (book-fair theme).
// Design patterns:
//   - Presentational component: pure decoration, configured by props, no app data.
//   - Observer: IntersectionObserver tells the component when it scrolls off-screen, so the sway animation can pause.
// Connected to: components/Layout.jsx (rendered in the site header). Styles: .bunting classes in styles.css.
// Library: motion/react (the `m` component and useReducedMotion), loaded through <LazyMotion> in Layout.

// React hooks: useEffect (observer setup), useRef (the SVG element), useState (visible flag).
import { useEffect, useRef, useState } from 'react';
// m = lightweight motion component (works inside LazyMotion); useReducedMotion respects the OS "reduce motion" setting.
import { m, useReducedMotion } from 'motion/react';

// A string of triangular paper flags, as strung across the lanes of a book fair.
// Drawn wide and cropped by the viewport (slice) so flags never distort.
// Flag colours, repeated in this order along the string.
const COLOURS = ['#F2B233', '#1F5A3A', '#FFFFFF', '#2C3E8C', '#157780', '#FFFFFF'];

// Bunting: width = drawing width, gap = distance between flags, sag = how much the string droops, flag = flag height.
export default function Bunting({ width = 1600, gap = 44, sag = 14, flag = 30, className = '' }) {
  // Pause the sway while the string is off-screen, to spare mid-range phones.
  // Reference to the <svg> element for the observer.
  const ref = useRef(null);
  // true while the SVG is on screen.
  const [visible, setVisible] = useState(true);
  // Set up the IntersectionObserver once.
  useEffect(() => {
    // Skip if the element is missing or the browser lacks IntersectionObserver.
    if (!ref.current || !('IntersectionObserver' in window)) return undefined;
    // Callback receives entries; isIntersecting = on screen.
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    // Start watching the SVG.
    io.observe(ref.current);
    // Cleanup: stop watching on unmount.
    return () => io.disconnect();
  }, []);

  // On load the string is hung flag by flag, left to right.
  // true if the user asked the OS for less motion.
  const reduce = useReducedMotion();

  // How many flags fit across the width.
  const count = Math.floor(width / gap);
  // Height of the string at x: a parabola that sags most in the middle.
  const y = (x) => 6 + sag * 4 * (x / width) * (1 - x / width); // shallow catenary
  // Pre-compute each flag's position, colour and sway delay.
  const flags = Array.from({ length: count }, (_, i) => {
    // Flag centre: half a gap in from the left, then every `gap` pixels.
    const x = gap / 2 + i * gap;
    // Negative CSS delays start each flag mid-sway, so they don't move in lockstep.
    return { x, y: y(x), fill: COLOURS[i % COLOURS.length], delay: `${(i % 7) * -0.4}s` };
  });

  // Return the SVG.
  return (
    // Decorative SVG.
    <svg
      // Observed by the IntersectionObserver.
      ref={ref}
      // bunting--paused stops the CSS sway animation when off screen.
      className={`bunting ${visible ? '' : 'bunting--paused'} ${className}`}
      // Drawing coordinates: width × enough height for the sag plus a flag.
      viewBox={`0 0 ${width} ${sag + flag + 12}`}
      // Scale to cover the header and crop the sides rather than stretching the flags.
      preserveAspectRatio="xMidYMin slice"
      // Hidden from screen readers (decoration only).
      aria-hidden="true"
      // Not focusable by keyboard.
      focusable="false"
    >
      {/* The string: a quadratic curve from left to right sagging in the middle. */}
      <path d={`M0 6 Q ${width / 2} ${6 + sag * 2} ${width} 6`} className="bunting__string" />
      {/* One animated group per flag. */}
      {flags.map((f, i) => (
        // Motion group: grows down from the string on first load.
        <m.g
          // Stable key: the x position is unique per flag.
          key={f.x}
          // Scale from the flag's own top centre (where it hangs from the string).
          style={{ transformBox: 'fill-box', transformOrigin: '50% 0' }}
          // Start folded (invisible); skipped when reduced motion is on.
          initial={reduce ? false : { scaleY: 0, opacity: 0 }}
          // End state: fully hung.
          animate={{ scaleY: 1, opacity: 1 }}
          // Stagger left to right (capped at 0.65 s) with a springy bounce.
          transition={{ delay: Math.min(i * 0.018, 0.65), type: 'spring', stiffness: 320, damping: 14 }}
        >
        {/* The triangle: two top corners on the string, the point hanging down. */}
        <polygon
          // CSS sway animation class.
          className="bunting__flag"
          // Offsets this flag's sway timing.
          style={{ animationDelay: f.delay }}
          // Three corner points.
          points={`${f.x - flag / 2.4},${f.y} ${f.x + flag / 2.4},${f.y} ${f.x},${f.y + flag}`}
          // Flag colour.
          fill={f.fill}
        />
        </m.g>
      ))}
    </svg>
  );
}
