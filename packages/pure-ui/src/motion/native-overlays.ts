/**
 * Registry of native views that NativeScript lays out in one place but that live elsewhere in the
 * UIKit hierarchy ("overlays").
 *
 * Why it exists: the content hosts its WKWebView in the tab controller's view so web content can draw under the tab rail and the home
 * indicator. That means
 *  - transforms applied to the content's NativeScript ancestors do NOT move the web view, and
 *  - touches on the web view never reach gesture recognizers attached to those ancestors.
 * swipe-nav uses this registry to move, clip, hit-test and wait for such views together with the
 * pane they visually belong to.
 */

export interface NativeOverlay {
  /** In-tree placeholder the overlay visually belongs to (its NativeScript parent view). */
  readonly anchor: UIView | undefined;
  /** The overlay itself (e.g. the WKWebView). */
  readonly view: UIView | undefined;
  /** Re-run the overlay's own placement, e.g. after a transition settled. */
  resync(): void;
  /** Value of the global ready epoch when this overlay last finished rendering a page. */
  readyEpoch: number;
}

const overlays = new Set<NativeOverlay>();
const moving = new Set<UIView>();
const readyListeners = new Set<() => void>();
let epoch = 0;

export function registerOverlay(o: NativeOverlay): () => void {
  overlays.add(o);
  return () => overlays.delete(o);
}

/**
 * Overlays that belong inside `root` but are hosted outside it, i.e. the ones that must be moved
 * explicitly. Overlays still parented inside `root` move with it and are excluded.
 */
export function detachedOverlaysWithin(root: UIView): UIView[] {
  const out: UIView[] = [];
  overlays.forEach((o) => {
    const a = o.anchor, v = o.view;
    if (a && v && v.superview && a.isDescendantOfView(root) && !v.isDescendantOfView(root)) out.push(v);
  });
  return out;
}

/** Overlays currently hosted directly on `host` (e.g. web views on the tab controller view). */
export function overlaysHostedOn(host: UIView): UIView[] {
  const out: UIView[] = [];
  overlays.forEach((o) => { const v = o.view; if (v && v.superview === host) out.push(v); });
  return out;
}

/** Re-place every overlay anchored inside `root`. */
export function resyncOverlaysWithin(root: UIView): void {
  overlays.forEach((o) => { if (o.anchor?.isDescendantOfView(root)) o.resync(); });
}

/** Called by an overlay when it finished rendering new content. */
export function markOverlayReady(o: NativeOverlay): void {
  o.readyEpoch = ++epoch;
  readyListeners.forEach((l) => l());
}

export const currentReadyEpoch = (): number => epoch;

/**
 * Resolves once an overlay anchored inside `root` reports ready after `since`
 * (see currentReadyEpoch), or after `timeoutMs`, whichever comes first.
 */
export function waitForOverlayReady(root: UIView, since: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      let ready = false;
      overlays.forEach((o) => { if (o.readyEpoch > since && o.anchor?.isDescendantOfView(root)) ready = true; });
      if (ready) finish();
    };
    const timer = setTimeout(() => finish(), timeoutMs);
    const finish = () => { clearTimeout(timer); readyListeners.delete(check); resolve(); };
    readyListeners.add(check);
    check();
  });
}

/** Mark a native view as being moved by an interactive transition. */
export function setMoving(view: UIView, on: boolean): void {
  if (on) moving.add(view); else moving.delete(view);
}

/** True while `view` (or an ancestor) is mid-transition; overlays defer re-placement until then. */
export function isMoving(view: UIView): boolean {
  let hit = false;
  moving.forEach((m) => { if (view.isDescendantOfView(m)) hit = true; });
  return hit;
}
