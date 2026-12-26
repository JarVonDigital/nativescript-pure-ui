import { SIZE, SPACE } from './look';

/**
 * Where the parts of a page sit. The parts never change between devices; only these numbers do.
 * Safe areas and the device's own corners are left to whoever draws the frame.
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrameInput {
  width: number;
  height: number;
  /** The iPhone Duo keeps a column for the camera and clock on the right. */
  duo?: boolean;
  /** A Mac window. It never stacks like a phone, however small it is made. */
  mac?: boolean;
  /** Half open: panels move clear of the fold. */
  halfOpen?: boolean;
}

export interface FrameLayout {
  /** `stack`: the picture is above the list and folds up as it scrolls. `beside`: both stay in view. */
  mode: 'stack' | 'beside';
  picture: Rect;
  /** Height the picture folds up to. The same as its full height when it does not fold. */
  folded: number;
  /** The picture when a record is open and there is no room for both. */
  grown: Rect;
  list: Rect;
  /** What happened, or other facts about the open record. Without it, they cover the list. */
  detail?: Rect;
  /** `text` names every place, `rail` is icons on the side edge, `bar` is icons and words along the bottom. */
  menu: 'text' | 'rail' | 'bar';
}

const DUO_COLUMN = 84;
/** The menu as icons on the left, in a small Mac window. */
const MAC_RAIL = 66;
/** Room kept under a grown picture for what happened. */
const DETAIL = 222;
/** Half of the space left clear on each side of a half open fold. */
const FOLD_CLEAR = 20;

const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

export function frameLayout({ width, height, duo = false, mac = false, halfOpen = false }: FrameInput): FrameLayout {
  const gap = SPACE.gap;
  const upright = height > width;
  const small = !mac && Math.min(width, height) < 600;
  const tall = height - gap * 2;

  if (small && upright) {
    if (duo) {
      const w = width - DUO_COLUMN - gap * 2;
      const grown = rect(gap, gap, w, height - DETAIL - gap * 3);
      return {
        mode: 'stack', picture: rect(gap, gap, w, 372), folded: 60, grown,
        list: rect(gap, gap, w, height - gap), detail: rect(gap, grown.height + gap * 2, w, DETAIL), menu: 'rail',
      };
    }
    // The menu floats over the bottom 104.
    const grown = rect(0, 0, width, height - DETAIL - 104);
    return {
      mode: 'stack', picture: rect(0, 0, width, 430), folded: 114, grown,
      list: rect(gap, 0, width - gap * 2, height), detail: rect(gap, grown.height + gap, width - gap * 2, DETAIL), menu: 'bar',
    };
  }

  if (small) {
    const w = duo ? (width - DUO_COLUMN - gap * 3) / 2 : Math.round(width * 0.46);
    const picture = rect(gap, gap, w, tall);
    const x = w + gap * 2;
    return { mode: 'beside', picture, folded: tall, grown: picture, list: rect(x, gap, duo ? w : width - 74 - gap - x, tall), menu: 'rail' };
  }

  // Half of the gap on each side of the middle, or clear of the fold.
  const clear = gap / 2 + (halfOpen ? FOLD_CLEAR : 0);
  // iPads and the open Duo turned. A wide iPad window has room for the picture at the side.
  if (!mac && !(duo && !upright) && width < 1000) {
    const half = height / 2;
    const picture = rect(gap, gap, width - gap * 2, half - clear - gap);
    const w = (width - gap * 3) / 2;
    const below = (x: number) => rect(x, half + clear, w, half - clear - 96);
    return { mode: 'beside', picture, folded: picture.height, grown: picture, list: below(gap), detail: below(w + gap * 2), menu: 'bar' };
  }

  const split = height - gap * 3 - DETAIL;
  if (duo) {
    const half = width / 2;
    const picture = rect(gap, gap, half - clear - gap, tall);
    const x = half + clear;
    const w = width - DUO_COLUMN - gap - x;
    return { mode: 'beside', picture, folded: tall, grown: picture, list: rect(x, gap, w, split), detail: rect(x, split + gap * 2, w, DETAIL), menu: 'rail' };
  }
  // Names fit beside a list as wide as a phone from 900 on; below that a Mac window keeps the icons only.
  const text = width >= 900;
  const left = text ? SIZE.menuWidth : MAC_RAIL;
  const picture = rect(left, gap, Math.min(SIZE.pictureWidth, Math.round((width - left) * 0.48)), tall);
  const x = left + picture.width + gap;
  return {
    mode: 'beside', picture, folded: tall, grown: picture, list: rect(x, gap, width - x - gap, split),
    detail: rect(x, split + gap * 2, width - x - gap, DETAIL), menu: text ? 'text' : 'rail',
  };
}

/** Height of the picture after the list has scrolled by `scroll`. It follows the finger, with no timing of its own. */
export function pictureHeight(full: number, folded: number, scroll: number): number {
  return Math.min(full, Math.max(folded, full - Math.max(0, scroll)));
}

/** The soft edge under the page's name, where the picture's words go as it folds. */
export const NAME_EDGE = 24;

/** How much of the words has gone under the page's name. The rest stays as clear, and as easy to press, as before. */
export function wordsUnder(nameBottom: number, wordsTop: number): number {
  return Math.max(-NAME_EDGE, Math.round(nameBottom - wordsTop));
}

/** Where to scroll after a fold or a turn, so the same row stays first. */
export function keepPlace(scroll: number, before: FrameLayout, after: FrameLayout): number {
  const folds = (l: FrameLayout) => (l.mode === 'stack' ? l.picture.height - l.folded : 0);
  const past = Math.max(0, scroll - folds(before));
  return past ? past + folds(after) : 0;
}
