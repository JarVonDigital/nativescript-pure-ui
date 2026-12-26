import type { Insets, Rect, VerticalBarEdge } from './types.ts';
import { PADDING_UNBEZELED, SPACE_2, SPACE_3 } from './tokens.ts';

export interface FloatInput {
  window: Rect;
  /** contentLayoutGuide frame in window coordinates. */
  content: Rect;
  /** Window safeAreaInsets (asymmetric). */
  safe: Insets;
  edge: VerticalBarEdge;
  size: { width: number; height: number };
  anchor: 'center' | 'trailing';
  rtl: boolean;
  gap: number;
  /** 0 = nearest the bar; controls stack away from the bar. */
  stackIndex: number;
  /**
   * Horizontal bar only (additive): the visible bar capsule in window coordinates. When given, controls align to IT, not to
   * the whole content area: centre = capsule centre, trailing = capsule trailing edge (LTR) / leading edge (RTL), and
   * the vertical gap is measured from the capsule top. Omit when the capsule is unknown.
   */
  bar?: Rect | null;
  /** Distance between a control and the bar (horizontal bar). Defaults to `gap`. */
  barGap?: number;
  horizontalOffset?: number;
  horizontalOffsetRatio?: number;
  /**
   * Window-coordinate x range (e.g. the iPad detail pane). When given, the control is placed inside it: centred ->
   * region centre; trailing -> region trailing edge (leading edge in RTL) minus `gap`. y = content bottom minus gap.
   * Offsets are ignored.
   */
  region?: { x: number; width: number } | null;
}

const clamp = (v: number, lo: number, hi: number) => (hi < lo ? lo : Math.min(Math.max(v, lo), hi));

export function computeFloatingFrame(i: FloatInput): Rect {
  const { window: w, content: c, safe, size, gap } = i;
  const step = size.height + gap;
  const horizontalBar = i.edge === 'none' && c.y + c.height < w.y + w.height - safe.bottom - 1 && c.width >= w.width - 1;
  const verticalBar = i.edge === 'leading' || i.edge === 'trailing' || c.width < w.width - 1;
  let x: number;
  let y: number;
  if (i.region && i.region.width > 1) {
    const r = i.region;
    const m = PADDING_UNBEZELED; // roomier than the 12pt bezeled gap so pills clear the tab bar and panel edge
    const rx = i.anchor === 'center'
      ? r.x + r.width / 2 - size.width / 2
      : i.rtl ? r.x + m : r.x + r.width - m - size.width;
    x = clamp(rx, r.x + m, r.x + r.width - m - size.width);
    y = c.y + c.height - m - size.height - i.stackIndex * step;
    const minY = w.y + safe.top + PADDING_UNBEZELED;
    const maxY = w.y + w.height - safe.bottom - PADDING_UNBEZELED - size.height;
    return { x: clamp(x, w.x + safe.left, w.x + w.width - safe.right - size.width), y: clamp(y, minY, maxY), width: size.width, height: size.height };
  }
  let inset = PADDING_UNBEZELED;
  if (verticalBar && !horizontalBar) {
    const trailingSide = i.edge === 'trailing' ? true : i.edge === 'leading' ? false : c.x < 1;
    x = trailingSide ? c.x + c.width - gap - size.width : c.x + gap;
    y = c.y + c.height - gap - size.height - i.stackIndex * step;
  } else {
    const bar = i.bar && i.bar.width > 1 && i.bar.height > 1 ? i.bar : null;
    if (bar) {
      const barGap = i.barGap ?? gap;
      // Same baseline for every control: capsule top (or content bottom if that is higher) minus the shared gap.
      y = Math.min(bar.y, c.y + c.height) - barGap - size.height - i.stackIndex * (size.height + barGap);
      x = i.anchor === 'center'
        ? bar.x + bar.width / 2 - size.width / 2
        : i.rtl ? bar.x : bar.x + bar.width - size.width;
    } else {
      y = c.y + c.height - gap - size.height - i.stackIndex * step;
      x = i.anchor === 'center'
        ? c.x + c.width / 2 - size.width / 2
        : i.rtl ? c.x + gap : c.x + c.width - gap - size.width;
    }
    if (bar) inset = SPACE_2;
  }
  const minX = w.x + safe.left + inset;
  const maxX = w.x + w.width - safe.right - inset - size.width;
  const minY = w.y + safe.top + PADDING_UNBEZELED;
  const maxY = w.y + w.height - safe.bottom - PADDING_UNBEZELED - size.height;
  const offset = (i.horizontalOffset ?? 0) + (i.horizontalOffsetRatio ?? 0) * w.width;
  return { x: clamp(x + offset, minX, maxX), y: clamp(y, minY, maxY), width: size.width, height: size.height };
}

/** How far a vertical bar's capsule reaches into the bottom safe area (pt), measured on iPhone Duo. */
export const VERTICAL_BAR_DROP = 12;
/** Side of a vertical bar's button column, and its centre line's distance from the screen edge (pt), measured on iPhone Duo. */
const VERTICAL_BAR_WIDTH = 48;
const VERTICAL_BAR_CENTER = 48;

/** The lowest slot of a trailing vertical bar. */
export function verticalBarFrame(window: Rect, safe: Insets): Rect {
  return {
    x: window.x + window.width - VERTICAL_BAR_CENTER - VERTICAL_BAR_WIDTH / 2,
    y: window.y + window.height - safe.bottom + VERTICAL_BAR_DROP - VERTICAL_BAR_WIDTH,
    width: VERTICAL_BAR_WIDTH, height: VERTICAL_BAR_WIDTH,
  };
}

/**
 * Frames for controls while the tab bar is hidden: the last one takes the bar's place (centred in a vertical bar at its
 * bottom end, or at the trailing end of a horizontal bar's row) and the others line up before it on the same row.
 * `bar` is the visible bar: at least as tall as wide means vertical.
 */
export function hiddenBarRow(window: Rect, safe: Insets, bar: Rect, widths: number[], side: number, gap: number): Rect[] {
  const vertical = bar.height >= bar.width;
  const y = vertical ? bar.y + bar.height - side : bar.y + (bar.height - side) / 2;
  const frames: Rect[] = [];
  let right = vertical
    ? bar.x + bar.width / 2 + (widths[widths.length - 1] ?? 0) / 2
    : window.x + window.width - safe.right - PADDING_UNBEZELED;
  for (let i = widths.length - 1; i >= 0; i--) {
    frames.unshift({ x: right - widths[i], y, width: widths[i], height: side });
    right -= widths[i];
    // Keep content-side controls clear of the whole column, not just of the button in it.
    right = (vertical && i === widths.length - 1 ? Math.min(right, bar.x) : right) - gap;
  }
  return frames;
}

/** Which of `count` equal slots of the bar capsule a point is over (nearest one when it is outside). */
export function barSlotAt(bar: Rect, point: { x: number; y: number }, count: number, rtl: boolean): number {
  const vertical = bar.height >= bar.width;
  const along = vertical ? (point.y - bar.y) / bar.height : (point.x - bar.x) / bar.width;
  const slot = clamp(Math.floor(along * count), 0, count - 1);
  return rtl && !vertical ? count - 1 - slot : slot;
}

/** Frame of a name label for one slot: above a horizontal bar, or on the content side of a vertical one. */
export function barSlotLabelFrame(
  window: Rect, bar: Rect, slot: number, count: number, size: { width: number; height: number }, rtl: boolean,
): Rect {
  const vertical = bar.height >= bar.width;
  const centre = ((rtl && !vertical ? count - 1 - slot : slot) + 0.5) / count;
  const x = !vertical
    ? bar.x + bar.width * centre - size.width / 2
    : bar.x + bar.width / 2 > window.x + window.width / 2 ? bar.x - SPACE_3 - size.width : bar.x + bar.width + SPACE_3;
  const y = vertical ? bar.y + bar.height * centre - size.height / 2 : bar.y - SPACE_3 - size.height;
  return { x: clamp(x, window.x + SPACE_2, window.x + window.width - SPACE_2 - size.width), y, ...size };
}
