/*
 * Picking a thing up, and swiping a row. Numbers in px and ms. A mouse picks up by moving; a finger by pressing and holding,
 * so a list still scrolls. See "Moves" in DESIGN.md.
 */
export const DRAG = {
  /** A mouse moves this far before the thing is picked up. */
  start: 5,
  /** A finger rests this long, and moves no further than `slop` meanwhile. */
  hold: 350,
  slop: 8,
  /** Held over a page in the menu this long, the page opens. */
  opens: 600,
  /** This near the top or bottom of the window, the page scrolls: at most `fastest` px a frame. */
  edge: 72,
  fastest: 14,
} as const;

export const SWIPE = {
  /** A finger moves this far sideways before the row does. */
  start: 10,
  /** From the window's own edges a swipe belongs to the system. */
  systemEdge: 24,
  /** Let go past this, or past this part of a narrow row, and it is done. */
  past: 96,
  pastPart: 0.35,
  /** A quick flick needs less: this speed in px a millisecond, after this far. */
  flick: 0.6,
  flickFrom: 36,
} as const;

/** How far the page scrolls this frame: less than 0 is up. `at` is the pointer, `size` the window. */
export function edgeScroll(at: number, size: number): number {
  const near = at < DRAG.edge ? at - DRAG.edge : at > size - DRAG.edge ? at - (size - DRAG.edge) : 0;
  return near && Math.sign(near) * Math.ceil(Math.min(1, Math.abs(near) / DRAG.edge) * DRAG.fastest);
}

const enough = (width: number) => Math.min(SWIPE.past, width * SWIPE.pastPart);

/** How far the row shows itself moved. The way with nothing behind it hardly gives, and past the point it slows. */
export function swiped(raw: number, width: number, can: boolean): number {
  const far = Math.abs(raw);
  const past = enough(width);
  const shown = !can ? Math.min(12, far * 0.15) : far <= past ? far : past + (far - past) * 0.45;
  return Math.sign(raw) * shown;
}

/** True when letting go here does it. A flick back is a change of mind. */
export function swipeDoes(raw: number, speed: number, width: number): boolean {
  if (speed * raw < 0 && Math.abs(speed) > SWIPE.flick) return false;
  return Math.abs(raw) >= enough(width) || (Math.abs(speed) > SWIPE.flick && Math.abs(raw) > SWIPE.flickFrom);
}
