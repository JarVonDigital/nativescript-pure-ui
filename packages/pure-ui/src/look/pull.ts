/*
 * Blocks that move one item at a time. The item follows the finger less and less, then goes to the next one or back.
 * `raw` is how far the finger has moved in px, down or right as more than 0; `size` is the block's height or width.
 */
export const PULL = {
  /** The finger moves this far before the block does, and picks its direction then. */
  start: 7,
  /** Up and down, a block counts as no taller than this. */
  tallest: 500,
  /** How far the item can be pulled, as a part of the block: between items, and past the first or last. */
  give: 0.62,
  giveAtEnd: 0.1,
  /** Let go past this part of the block, never more than `pastMost` px, or at this speed (px a millisecond) after this many px, and it moves one item. */
  past: 0.17,
  pastMost: 40,
  flick: 0.22,
  flickFrom: 16,
  /** The speed is over the last ms of the pull, because a finger slows down as it lifts. */
  speedOver: 110,
  /** Seconds to settle, with MOVE.panel's curve and no bounce. */
  seconds: 0.46,
  /** A wheel moves one item after this many px or this part of the block, then rests until it has been still for a while. */
  wheel: 50,
  wheelPast: 0.3,
  wheelRest: 150,
  /** A trackpad glides on after a push. This long after an item, a turn that is new and not that glide moves the next one. */
  wheelAgain: 260,
} as const;

/** How far the item shows itself moved. */
export function pulled(raw: number, size: number, atEnd: boolean): number {
  const most = size * (atEnd ? PULL.giveAtEnd : PULL.give);
  return most ? Math.sign(raw) * most * (1 - Math.exp(-Math.abs(raw) / most)) : 0;
}

/** Items to move on letting go: 1 is the next one, -1 the one before, 0 back to where it was. */
export function letGo(raw: number, speed: number, size: number): -1 | 0 | 1 {
  const far = Math.abs(raw);
  const quick = Math.abs(speed) > PULL.flick;
  // Pulled out and quickly back again is a change of mind.
  if (quick && speed * raw < 0) return 0;
  if (far <= Math.min(size * PULL.past, PULL.pastMost) && !(quick && far > PULL.flickFrom)) return 0;
  return raw < 0 ? 1 : -1;
}

/** The speed on letting go, in px a millisecond, from where the finger was (`raw`) at each time (`at`). */
export function pullSpeed(path: readonly { at: number; raw: number }[], now: number): number {
  const last = path[path.length - 1];
  const from = path.find((p) => now - p.at <= PULL.speedOver);
  return last && from && last.at > from.at ? (last.raw - from.raw) / (last.at - from.at) : 0;
}

/** True when a wheel turn is a new push: the other way, harder than the glide had become, or a notch after a pause. */
export function newPush(turn: number, way: number, softest: number, pause: number): boolean {
  const hard = Math.abs(turn);
  return (turn * way < 0 && hard > 3) || hard > softest * 1.5 + 6 || (pause > 60 && hard > 20);
}

/** The item fades and shrinks a little as it is pulled. */
export const pullLook = (shown: number) => ({
  opacity: 1 - Math.min(0.35, Math.abs(shown) / 420),
  scale: 1 - Math.min(0.04, Math.abs(shown) / 3200),
});

/** The needle on the block's ticks: how far it goes with the pull, and how long it gets. */
export const pullNeedle = (shown: number) => ({ move: -shown * 0.12 || 0, long: 3 + Math.min(9, Math.abs(shown) * 0.07) });
