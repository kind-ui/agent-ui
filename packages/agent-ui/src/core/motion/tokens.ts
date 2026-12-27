/**
 * Motion tokens, in seconds. `agent-ui.css` mirrors them as `--kind-duration-*` and `--kind-ease*`
 * for CSS motion; `tests/core/motion.test.mjs` fails when the two differ.
 */
export const DURATION = {
  fast: 0.15,
  base: 0.2,
  panel: 0.28,
  /** A row's content opening or closing in place: Step-based rows, trees, stack frames and diff files. */
  disclosure: 0.15,
  reduced: 0.12,
  instant: 0.1,
  exit: 0.15,
  spring: 0.45,
} as const;

/** Cubic-bezier control points. `out` is CSS `ease-out` and motion's `"easeOut"`. */
export const EASE = {
  standard: [0.2, 0.8, 0.2, 1],
  out: [0, 0, 0.58, 1],
  enter: [0.32, 0.72, 0, 1],
  exit: [0.4, 0, 1, 1],
  inOut: [0.4, 0, 0.2, 1],
  /** Fast out: most of a disclosure's height arrives in its first frames, so a press shows at once. */
  disclosure: [0.05, 0.7, 0.1, 1],
} as const;

/** Full-motion spring for the helper. It settles in `DURATION.panel`, the CSS panel height transition. */
export const SPRING = { type: "spring", visualDuration: DURATION.panel, bounce: 0 } as const;
