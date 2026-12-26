import { PULL, letGo, newPush, pullSpeed, pulled } from '../src/look';

export type PullAxis = 'x' | 'y';

/** What moves when it is pulled. `by` is 1 for the next item and -1 for the one before. */
export interface PullTarget {
  axis(): PullAxis;
  can(by: -1 | 1): boolean;
  /** A new pull begins: stop where it is, and say how far from its place that is. */
  grab(): number;
  /** Show the item this far from its place. */
  show(shown: number): void;
  /** Let go: go to the next item (1), the one before (-1), or back (0). */
  go(by: -1 | 0 | 1): void;
}

/** True when the page itself can still scroll that way. */
function pageCan(by: -1 | 1): boolean {
  const page = document.scrollingElement!;
  return by < 0 ? page.scrollTop > 0 : page.scrollTop + innerHeight < page.scrollHeight - 1;
}

/**
 * Lets a block be pulled with a finger, a mouse or a wheel, one item at a time and with resistance (`look/pull`).
 * At its first and last item the page takes the move, where the page can. Returns a function that ends it.
 * Call outside Angular's zone.
 */
export function pullable(el: HTMLElement, target: PullTarget): () => void {
  let grip: { x: number; y: number; id: number; on: boolean; page: boolean; base: number; raw: number; path: { at: number; raw: number }[] } | undefined;
  let moved = false;
  const size = (axis: PullAxis) => (axis === 'x' ? el.offsetWidth : Math.min(el.offsetHeight, PULL.tallest));
  const shown = (raw: number, axis: PullAxis) => pulled(raw, size(axis), !target.can(raw < 0 ? 1 : -1));

  /** One item has nowhere to go, so the page keeps every move. */
  const idle = () => !target.can(1) && !target.can(-1);

  const down = (e: PointerEvent) => {
    if (e.button || !e.isPrimary || idle() || (e.target as Element).closest('input, textarea, select')) return;
    moved = false;
    grip = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, page: false, base: 0, raw: 0, path: [{ at: e.timeStamp, raw: 0 }] };
  };
  const move = (e: PointerEvent) => {
    if (!grip || e.pointerId !== grip.id) return;
    const axis = target.axis();
    const dx = e.clientX - grip.x, dy = e.clientY - grip.y;
    if (!grip.on) {
      if (Math.hypot(dx, dy) < PULL.start) return;
      if (Math.abs(dx) > Math.abs(dy) !== (axis === 'x')) return (grip = undefined);
      grip.on = moved = true;
      const by = (axis === 'x' ? dx : dy) < 0 ? 1 : -1;
      grip.page = axis === 'y' && e.pointerType === 'touch' && !target.can(by) && pageCan(by);
      if (!grip.page) grip.base = target.grab();
      el.setPointerCapture(e.pointerId);
    }
    const raw = axis === 'x' ? dx : dy;
    if (grip.page) scrollBy(0, grip.raw - raw);
    else target.show(grip.base + shown(raw, axis));
    grip.raw = raw;
    grip.path.push({ at: e.timeStamp, raw });
  };
  const up = (e: PointerEvent) => {
    if (!grip || e.pointerId !== grip.id) return;
    const { on, page, raw, path } = grip;
    grip = undefined;
    if (on && !page) target.go(e.type === 'pointercancel' ? 0 : letGo(raw, pullSpeed(path, e.timeStamp), size(target.axis())));
    // The click that follows a pull is not a press.
    setTimeout(() => (moved = false));
  };
  const click = (e: MouseEvent) => {
    if (!moved) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const still = (e: Event) => e.preventDefault();

  let spin: { sum: number; base: number; way: number; done: number; last: number; softest: number } | undefined;
  let rest: ReturnType<typeof setTimeout> | undefined;
  const wheel = (e: WheelEvent) => {
    const axis = target.axis();
    if (e.ctrlKey || idle() || Math.abs(e.deltaX) > Math.abs(e.deltaY) !== (axis === 'x')) return;
    // Lines, not px, in some browsers.
    const turn = (axis === 'x' ? e.deltaX : e.deltaY) * (e.deltaMode ? 16 : 1);
    const by = turn > 0 ? 1 : -1;
    if (spin?.done && e.timeStamp - spin.done > PULL.wheelAgain && newPush(turn, spin.way, spin.softest, e.timeStamp - spin.last)) spin = undefined;
    if (!turn || (!spin && axis === 'y' && !target.can(by) && pageCan(by))) return;
    e.preventDefault();
    clearTimeout(rest);
    rest = setTimeout(() => {
      if (spin && !spin.done) target.go(0);
      spin = undefined;
    }, PULL.wheelRest);
    spin ??= { sum: 0, base: target.grab(), way: by, done: 0, last: 0, softest: Infinity };
    spin.last = e.timeStamp;
    if (spin.done) {
      spin.softest = Math.min(spin.softest, Math.abs(turn));
      return;
    }
    spin.sum -= turn;
    if (Math.abs(spin.sum) > Math.min(PULL.wheel, size(axis) * PULL.wheelPast)) {
      spin.done = e.timeStamp;
      spin.way = spin.sum < 0 ? 1 : -1;
      target.go(spin.sum < 0 ? 1 : -1);
    } else target.show(spin.base + shown(spin.sum, axis));
  };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('click', click, true);
  el.addEventListener('dragstart', still);
  el.addEventListener('wheel', wheel, { passive: false });
  return () => {
    clearTimeout(rest);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('click', click, true);
    el.removeEventListener('dragstart', still);
    el.removeEventListener('wheel', wheel);
  };
}
