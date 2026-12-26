import { Injectable, signal } from '@angular/core';
import type { View } from '@nativescript/core';

/**
 * Horizontal size class (iPhone Duo: outer display = compact, inner = regular). Not orientation based.
 * Fed by the AppleTabBar traits (`connect`): seeded once, then updated from `traitsChange`.
 */
@Injectable({ providedIn: 'root' })
export class SizeClassService {
  readonly regular = signal(false);
  /** The window is taller than wide (a window, not the device: iPad windows resize). Only for the fly-out lists and full screen. */
  readonly portrait = signal(false);
  /**
   * How far the device is unfolded, 0 (closed) .. 1 (fully open). On iOS 27.1+ it comes from the live hinge angle
   * (UIHingeInteraction); older systems fall back to the window width between the two displays.
   */
  readonly foldProgress = signal(0);
  /** Half the window's width while the hinge is partly open on the inner display (the fold is there), else 0. */
  readonly foldColumn = signal(0);
  private compactWidth = 0;
  private regularWidth = 0;
  private off: (() => void) | null = null;
  private hingeLive = false;

  /** Subscribes to an AppleTabBar's traits. Returns the unsubscribe function. */
  connect(tabBar: { traits: { isRegular: boolean }; ios?: any; on: any; off: any }): () => void {
    this.off?.();
    const set = (r: boolean) => { if (r !== this.regular()) this.regular.set(r); };
    let seeded = false;
    const actual = () => {
      const size = tabBar.ios?.view?.window?.traitCollection?.horizontalSizeClass;
      if (size) { seeded = true; return size === 2; }
      // Transient states (notification shade / Control Center pulled down, app inactive) can report no window
      // or a stale trait; once seeded, keep the last real answer so open flyouts are not torn down.
      return seeded ? this.regular() : tabBar.traits.isRegular;
    };
    set(actual());
    if (!this.hingeLive) this.foldProgress.set(this.regular() ? 1 : 0); // at rest until the hinge or width says otherwise
    const widthOf = () => Number(tabBar.ios?.view?.window?.bounds?.size?.width) || 0;
    const orient = () => {
      const s = tabBar.ios?.view?.window?.bounds?.size;
      if (s?.width > 0) this.portrait.set(s.height > s.width); // no window (app inactive): keep the last answer
    };
    orient();
    const track = () => {
      if (this.hingeLive) return; // the hinge angle is the source of truth
      const w = widthOf();
      if (w > 0) {
        if (this.regular()) this.regularWidth = Math.max(this.regularWidth, w); else this.compactWidth = this.compactWidth ? Math.min(this.compactWidth, w) : w;
      }
      const lo = this.compactWidth, hi = this.regularWidth;
      let p = this.regular() ? 1 : 0;
      // Between the two known widths the window is mid-unfold.
      if (w > 0 && hi > lo && w > lo && w < hi) p = (w - lo) / (hi - lo);
      if (Math.abs(p - this.foldProgress()) > 0.005) this.foldProgress.set(p);
    };
    const handler = () => { set(actual()); orient(); track(); };
    const stopHinge = this.watchHinge(tabBar);
    tabBar.on('traitsChange', handler);
    tabBar.on('layoutChanged', handler);
    tabBar.on('contentLayoutChange', handler); // the first layout in a window; iPad sends no trait change for it
    this.off = () => { stopHinge(); tabBar.off('traitsChange', handler); tabBar.off('layoutChanged', handler); tabBar.off('contentLayoutChange', handler); this.off = null; };
    return this.off;
  }

  /**
   * iOS 27.1+: the hinge angle (radians, continuous) and status via UIHingeInteraction. Apple documents no angle
   * range, so the "open" angle is the one seen at status FullyOpen (pi until then). Needs the 27.1+ SDK; a no-op
   * (width estimate stays in charge) when the class is missing or the view has no hinge.
   * A full-screen modal watches from its own view: the one under it has left the window.
   */
  watchHinge(tabBar: { ios?: any }): () => void {
    const g = globalThis as any;
    const view = tabBar.ios?.view;
    if (!view || typeof g.UIHingeInteraction === 'undefined') return () => {};
    let openAngle = Math.PI;
    const FULLY_OPEN = 3, CLOSED = 1; // UIHingeStatus
    let interaction: any;
    try {
      interaction = g.UIHingeInteraction.alloc().initWithUpdateHandler((_i: any, update: any) => {
        const h = update?.hinge;
        if (!h) {
          // A view under a full-screen modal loses the hinge, which the modal's own watcher still has.
          if (view.window && !view.window.rootViewController?.presentedViewController) { this.hingeLive = false; this.foldColumn.set(0); }
          return;
        }
        const PARTLY_OPEN = 2, width = Number(view.window?.bounds?.size?.width) || 0;
        this.foldColumn.set(h.status === PARTLY_OPEN && this.regular() ? Math.round(width / 2) : 0);
        this.hingeLive = true;
        if (h.status === FULLY_OPEN && h.angle > 0) openAngle = h.angle;
        let p = h.status === FULLY_OPEN ? 1 : h.status === CLOSED ? 0 : Math.min(1, Math.max(0, h.angle / openAngle));
        // The status numbers and angle range are undocumented: on the inner display a value that reads as "closed"
        // cannot be right, so treat it as open rather than parking flyouts off-screen.
        if (this.regular() && !(p > 0)) p = 1;
        if (!Number.isFinite(p)) p = this.regular() ? 1 : 0;
        if (Math.abs(p - this.foldProgress()) > 0.005) this.foldProgress.set(p);
      });
      view.addInteraction(interaction);
    } catch { interaction = undefined; }
    return () => {
      this.hingeLive = false;
      try { if (interaction) view.removeInteraction(interaction); } catch { /* view already gone */ }
    };
  }

  /** Fallback kept for one release: reads the horizontal size class of a native view. */
  update(view: View | undefined | null): void {
    const tc = (view as any)?.ios?.traitCollection;
    if (!tc) return;
    const r = tc.horizontalSizeClass === 2 /* UIUserInterfaceSizeClass.Regular */;
    if (r !== this.regular()) this.regular.set(r);
  }
}
