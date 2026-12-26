// contentLayoutGuide adapter. Public API only; no private class lookups.
import type { Rect } from '../common/types.ts';
import { has } from './api.ios';

function toWindow(view: UIView, rect: CGRect): Rect | null {
  const win = view.window;
  if (!win) return null;
  const r = view.convertRectToView(rect, win);
  return { x: r.origin.x, y: r.origin.y, width: r.size.width, height: r.size.height };
}

/** Strategy order: contentLayoutGuide (iOS 26+), tabBar.frame (classic bar), safeAreaLayoutGuide. */
export function contentLayoutFrame(tbc: UITabBarController | null | undefined): Rect | null {
  if (!tbc || !tbc.viewLoaded) return null;
  const view = tbc.view;
  if (!view?.window) return null;
  if (has(tbc, 'contentLayoutGuide')) {
    const g: UILayoutGuide = (tbc as any).contentLayoutGuide;
    if (g) {
      const r = toWindow(view, g.layoutFrame);
      if (r && r.width > 1 && r.height > 1) return r;
    }
  }
  const tb = tbc.tabBar;
  if (tb && tb.frame.size.height > 1 && tb.frame.size.width > 1) {
    const full = toWindow(view, view.bounds);
    const bar = toWindow(view, tb.frame);
    if (full && bar) return { x: full.x, y: full.y, width: full.width, height: Math.max(0, bar.y - full.y) };
  }
  return toWindow(view, view.safeAreaLayoutGuide.layoutFrame);
}

/**
 * Visible bar capsule of a floating (iOS 26+) tab bar in window coordinates, or null (classic full-width bar, unknown).
 * `UITabBar.frame` spans the full width; the capsule is its largest visible public subview that is narrower than the bar.
 * No private class names are read.
 */
export function tabBarCapsuleFrame(tbc: UITabBarController | null | undefined): Rect | null {
  const tb = tbc?.tabBar;
  const win = tb?.window;
  if (!tb || !win || tb.hidden) return null;
  let best: Rect | null = null;
  for (let i = 0; i < tb.subviews.count; i++) {
    const v = tb.subviews.objectAtIndex(i);
    if (v.hidden || v.alpha < 0.01 || v.bounds.size.width < 1 || v.bounds.size.height < 1) continue;
    const r = toWindow(tb, v.frame);
    // Horizontal bars span the window, so a full-width subview is background.
    // A vertical tab bar is itself narrow; its visible capsule may fill it.
    const verticalBar = tb.bounds.size.width < win.bounds.size.width / 2;
    if (!r || (!verticalBar && r.width >= tb.bounds.size.width - 1)) continue;
    if (!best || r.width * r.height > best.width * best.height) best = r;
  }
  return best;
}
