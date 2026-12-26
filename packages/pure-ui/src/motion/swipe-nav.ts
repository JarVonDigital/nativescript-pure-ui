import { isIOS, View } from '@nativescript/core';
import {
  currentReadyEpoch, detachedOverlaysWithin, resyncOverlaysWithin, setMoving, waitForOverlayReady,
} from './native-overlays';
import { FADE_DURATION, PUSH_WAIT_MS, project, SPRING_DAMPING_RATIO, SPRING_DURATION, reduceMotion } from './motion';

/**
 * iOS-standard swipe navigation built on UIKit gesture recognizers.
 *
 *  - MasterDetailNav: UINavigationController-style push/pop between stacked panes. It handles the
 *    interactive left-edge "back" swipe and button-driven push/pop with the same animation
 *    (parallax, dimming, leading-edge shadow, spring hand-off of the finger velocity).
 *  - Pager: horizontal pan that slides the current page out and the adjacent one in
 *    (prev/next chapter or day), plus button-driven paging with the same animation.
 *
 * Implementation notes (these were the reasons the first version did not animate):
 *  - Recognizers are attached to the tab controller's content view, not to the pane. The content's
 *    WKWebView is hosted there (outside the NativeScript tree), so touches on the content never
 *    reached recognizers attached to the pane. A touch filter limits each recognizer to its pane.
 *  - Detached overlays (the WKWebView) are moved together with the pane; see native-overlays.ts.
 *  - Interactive moves use NativeScript's translateX, so NativeScript knows the view is transformed
 *    and preserves the transform if a layout pass happens mid-drag (setting a raw UIView.transform
 *    made NativeScript set `frame` on a transformed view, which jumps). Animations set the native
 *    transform inside a UIViewPropertyAnimator (NativeScript's setter disables implicit animation),
 *    which makes them interruptible: a new touch stops the animator where the view is on screen.
 *  - Panes are kept laid out (visibility "hidden", never "collapse") and the revealed pane is
 *    un-hidden natively at touch-down, so it is on screen in the first frame of the drag instead of
 *    after the next (zoneless, asynchronous) Angular change detection plus a layout pass.
 *
 * Visible buttons must still exist for every action. Under Reduce Motion the
 * finger still drags the pane (direct manipulation), but there is no parallax and every completed
 * or button-driven transition is a cross-fade.
 */

const PARALLAX = 0.3;       // revealed pane starts 30% of the width to the left (UIKit uses ~0.3)
const DIM = 0.1;            // black overlay alpha on the revealed pane at rest
const SHADOW_WIDTH = 14;
const SHADOW_ALPHA = 0.16;
const EDGE_ZONE = 28;       // left-edge strip (window points) where edge-back starts; the pager ignores it
const PAGE_WAIT_MS = 700;   // max wait for the next page to render before sliding it in

export type Detach = () => void;

/** Right-to-left UI: "back" comes from the right edge and "next" pages enter from the left. */
export const isRTL = (): boolean =>
  isIOS && UIApplication.sharedApplication.userInterfaceLayoutDirection === 1 /* RightToLeft */;
/** +1 in left-to-right layouts, -1 in right-to-left: multiplies every physical x. */
const dirSign = (): 1 | -1 => (isRTL() ? -1 : 1);
/** True when a pan started inside the leading-edge strip (window coordinates). */
const startsAtLeadingEdge = (g: UIPanGestureRecognizer): boolean => {
  const x = startX(g);
  return isRTL() ? x >= (g.view?.window?.bounds.size.width ?? 0) - EDGE_ZONE : x <= EDGE_ZONE;
};
const tx = (x: number) => CGAffineTransformMakeTranslation(x, 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const nextFrame = () => new Promise<void>((r) => setTimeout(r, 16));

/** iOS scroll-view style rubber band: resistance grows with distance, never exceeds `w`. */
const rubber = (x: number, w: number) => Math.sign(x) * (1 - 1 / ((Math.abs(x) * 0.55) / w + 1)) * w;

// ---------------------------------------------------------------------------------------------
// Native plumbing

@NativeClass()
class PanTarget extends NSObject {
  static ObjCExposedMethods = { onPan: { returns: interop.types.void, params: [interop.types.id] } };
  handler!: (g: UIPanGestureRecognizer) => void;
  static create(handler: (g: UIPanGestureRecognizer) => void): PanTarget {
    const t = PanTarget.new() as PanTarget;
    t.handler = handler;
    return t;
  }
  onPan(g: UIPanGestureRecognizer): void { this.handler(g); }
}

interface DelegateHooks {
  receive: (touch: UITouch) => boolean;
  begin: (g: UIPanGestureRecognizer) => boolean;
  simultaneous?: (other: UIGestureRecognizer) => boolean;
  requireFailureOf?: (other: UIGestureRecognizer) => boolean;
  requiredToFailBy?: (other: UIGestureRecognizer) => boolean;
}

@NativeClass()
class PanDelegate extends NSObject implements UIGestureRecognizerDelegate {
  static ObjCProtocols = [UIGestureRecognizerDelegate];
  hooks!: DelegateHooks;
  static create(hooks: DelegateHooks): PanDelegate {
    const d = PanDelegate.new() as PanDelegate;
    d.hooks = hooks;
    return d;
  }
  gestureRecognizerShouldReceiveTouch(_g: UIGestureRecognizer, touch: UITouch): boolean { return this.hooks.receive(touch); }
  gestureRecognizerShouldBegin(g: UIGestureRecognizer): boolean { return this.hooks.begin(g as UIPanGestureRecognizer); }
  gestureRecognizerShouldRecognizeSimultaneouslyWithGestureRecognizer(_g: UIGestureRecognizer, o: UIGestureRecognizer): boolean {
    return this.hooks.simultaneous?.(o) ?? false;
  }
  gestureRecognizerShouldRequireFailureOfGestureRecognizer(_g: UIGestureRecognizer, o: UIGestureRecognizer): boolean {
    return this.hooks.requireFailureOf?.(o) ?? false;
  }
  gestureRecognizerShouldBeRequiredToFailByGestureRecognizer(_g: UIGestureRecognizer, o: UIGestureRecognizer): boolean {
    return this.hooks.requiredToFailBy?.(o) ?? false;
  }
}

const isScrollPan = (g: UIGestureRecognizer) => g instanceof UIPanGestureRecognizer && g.view instanceof UIScrollView;

/** Edge-back recognizers, so pagers can wait for them (they share the same host view). */
const edgeRecognizers = new Set<UIGestureRecognizer>();

/** Window x where a pan started (the delegate is asked after the touch has already moved). */
const startX = (g: UIPanGestureRecognizer) => g.locationInView(null).x - g.translationInView(null).x;

/**
 * The view recognizers are attached to: the tab controller's content view (it also hosts the
 * content's WKWebView), falling back to the window. Null while the pane is not in a window yet.
 */
function gestureHostFor(v: UIView): UIView | null {
  for (let cur: UIView | null = v; cur; cur = cur.superview) {
    const r = cur.nextResponder;
    if (r instanceof UIViewController && r.parentViewController instanceof UITabBarController) return cur;
  }
  return v.window ?? null;
}

/**
 * Attach `rec` once `owner` is in a window (tabs that were never shown are not). The returned
 * detach also drops the JS references that keep the native target/delegate alive: a gesture
 * recognizer does not retain its target or delegate.
 */
function install(owner: View, rec: UIGestureRecognizer, retain: NSObject[]): Detach {
  let host: UIView | null = null;
  const tryAttach = () => {
    const native = owner.ios as UIView | undefined;
    const target = !host && native ? gestureHostFor(native) : null;
    if (!target) return;
    target.addGestureRecognizer(rec);
    host = target;
    owner.off(View.layoutChangedEvent, tryAttach);
  };
  owner.on(View.layoutChangedEvent, tryAttach);
  tryAttach();
  return () => {
    owner.off(View.layoutChangedEvent, tryAttach);
    host?.removeGestureRecognizer(rec);
    host = null;
    retain.length = 0;
  };
}

/** Only touches that start inside `pane` (or on an overlay that belongs to it) are ours. */
function touchIsIn(pane: View, touch: UITouch): boolean {
  const p = pane.ios as UIView | undefined, v = touch.view;
  if (!p || !v || !p.window || p.hidden) return false;
  return v.isDescendantOfView(p) || detachedOverlaysWithin(p).some((o) => v.isDescendantOfView(o));
}

/**
 * True when the touch lands in a horizontally scrollable region inside a web view: a photo strip
 * or a full-screen lightbox. WebKit backs `overflow-x: auto` boxes with their own
 * UIScrollView (WKChildScrollView), so a horizontal swipe there belongs to that strip, never the pager.
 */
function touchInHorizontalScroller(touch: UITouch): boolean {
  for (let v: UIView | null = touch.view; v; v = v.superview) {
    if (v instanceof WKWebView) return false;
    if (v instanceof UIScrollView && v.contentSize.width > v.bounds.size.width + 1) {
      // The web view's own page scroll view is excluded by the WKWebView stop above (it is its superview's child).
      if (!(v.superview instanceof WKWebView)) return true;
    }
  }
  return false;
}

/** Cancel an in-flight recognizer (UIKit's documented way: toggle `enabled`). */
function cancel(rec: UIGestureRecognizer | undefined): void {
  if (!rec || rec.state === UIGestureRecognizerState.Possible) return;
  rec.enabled = false;
  rec.enabled = true;
}

let haptic: UIImpactFeedbackGenerator | undefined;
const prepareHaptic = () => { try { (haptic ??= UIImpactFeedbackGenerator.alloc().initWithStyle(UIImpactFeedbackStyle.Light)).prepare(); } catch { /* unavailable */ } };
const playHaptic = () => { try { haptic?.impactOccurred(); } catch { /* unavailable */ } };

const paneSettledListeners = new Set<() => void>();
/** Called whenever a swipe/pager move finishes and its views stop counting as moving. Returns the unsubscribe. */
export function onPaneSettled(cb: () => void): () => void {
  paneSettledListeners.add(cb);
  return () => { paneSettledListeners.delete(cb); };
}
function firePaneSettled(): void { [...paneSettledListeners].forEach((cb) => cb()); }

/**
 * Run `body` in an interruptible animation. With `velocity` (pt/s) and `distance` (pt) the spring
 * starts at the finger's speed, as UINavigationController does after an interactive pop.
 */
function animate(body: () => void, done: (finished: boolean) => void, velocity = 0, distance = 0, fade = false): UIViewPropertyAnimator {
  let a: UIViewPropertyAnimator;
  if (fade) {
    a = UIViewPropertyAnimator.alloc().initWithDurationCurveAnimations(FADE_DURATION, UIViewAnimationCurve.EaseInOut, body);
  } else {
    const initial = Math.abs(distance) > 1 ? clamp(velocity / distance, -30, 30) : 0;
    const spring = UISpringTimingParameters.alloc().initWithDampingRatioInitialVelocity(
      // A struct literal: CGVectorMake is an inline C function with no runtime symbol (calling it aborts).
      SPRING_DAMPING_RATIO, { dx: initial, dy: 0 } as CGVector);
    a = UIViewPropertyAnimator.alloc().initWithDurationTimingParameters(SPRING_DURATION, spring);
    a.addAnimations(body);
  }
  a.addCompletion((pos) => done(pos === UIViewAnimatingPosition.End));
  a.startAnimation();
  return a;
}

/**
 * Apply the pending NativeScript layout change of `view`'s window as one animated step: every frame the
 * layout pass sets (panes, the re-hosted WKWebView) slides to its new place instead of jumping.
 * Call after the bindings changed but before the next runloop layout pass (e.g. from a microtask).
 */
export function animateLayoutChange(view: View, duration = SPRING_DURATION): void {
  const win = (view.ios as UIView | undefined)?.window;
  if (!isIOS || !win) return;
  if (reduceMotion()) { win.layoutIfNeeded(); return; }
  // Observed: callers (e.g. a microtask drained inside a performWithoutAnimation callback) can find UIView
  // animations disabled, which turns the block into an instant layout. Enable them for this block only.
  const enabled = UIView.areAnimationsEnabled;
  UIView.setAnimationsEnabled(true);
  try {
    UIView.animateWithDurationDelayUsingSpringWithDampingInitialSpringVelocityOptionsAnimationsCompletion(
      duration, 0, SPRING_DAMPING_RATIO, 0,
      UIViewAnimationOptions.AllowUserInteraction | UIViewAnimationOptions.BeginFromCurrentState, () => win.layoutIfNeeded(), null);
  } finally {
    UIView.setAnimationsEnabled(enabled);
  }
}

/**
 * Stop an animator where it is on screen (the model values become the on-screen values). Its
 * completion runs synchronously with finished = false.
 */
function interrupt(a: UIViewPropertyAnimator | undefined): void {
  if (!a || a.state !== UIViewAnimatingState.Active) return;
  a.stopAnimation(false);
  a.finishAnimationAtPosition(UIViewAnimatingPosition.Current);
}

/**
 * A NativeScript view plus the detached overlays that belong to it, moved as one.
 * `set` is for interactive frames (NativeScript property), `animateTo` for animation blocks (native).
 */
class Slider {
  readonly overlays: UIView[];
  constructor(readonly view: View) {
    const n = view.ios as UIView | undefined;
    this.overlays = n ? detachedOverlaysWithin(n) : [];
  }
  get native(): UIView | undefined { return this.view.ios as UIView | undefined; }
  /** On-screen x (reads the native transform, which an interrupted animator leaves in place). */
  get x(): number { return this.native?.transform.tx ?? 0; }
  set(x: number, alpha = 1): void {
    this.view.translateX = x;
    const n = this.native;
    if (n) n.alpha = alpha;
    this.overlays.forEach((o) => { o.transform = tx(x); o.alpha = alpha; });
  }
  animateTo(x: number, alpha = 1): void {
    const n = this.native;
    if (n) { n.transform = tx(x); n.alpha = alpha; }
    this.overlays.forEach((o) => { o.transform = tx(x); o.alpha = alpha; });
  }
  /** After an animation: bring NativeScript's model in line with what is on screen. */
  settle(x: number, alpha = 1): void {
    this.set(x, alpha);
    // Animators write UIKit transforms directly. NativeScript can skip a property update
    // when its cached translateX already equals x, leaving the native view displaced.
    this.animateTo(x, alpha);
  }
  hideNative(hidden: boolean): void {
    const n = this.native;
    if (n) n.hidden = hidden;
    this.overlays.forEach((o) => { o.hidden = hidden; });
  }
}

/** Dimming view over the revealed pane plus a soft shadow on the moving pane's leading edge. */
class Chrome {
  private dim = UIView.new();
  private shadow = UIView.new();
  private gradient = CAGradientLayer.layer();
  constructor(private root: UIView, below: UIView, private detail: UIView, private sign: 1 | -1) {
    this.dim.backgroundColor = UIColor.blackColor;
    this.dim.userInteractionEnabled = false;
    this.dim.frame = root.bounds;
    this.shadow.userInteractionEnabled = false;
    const colors = NSMutableArray.alloc().initWithCapacity(2);
    colors.addObject(UIColor.clearColor.CGColor);
    colors.addObject(UIColor.blackColor.CGColor);
    this.gradient.colors = colors;
    // Dark side touches the moving pane: its left edge (LTR) or right edge (RTL).
    this.gradient.startPoint = CGPointMake(sign > 0 ? 0 : 1, 0.5);
    this.gradient.endPoint = CGPointMake(sign > 0 ? 1 : 0, 0.5);
    this.shadow.layer.addSublayer(this.gradient);
    root.insertSubviewBelowSubview(this.dim, below);
    root.insertSubviewBelowSubview(this.shadow, below);
  }
  /** `x` physical offset of the detail; `progress` 0 = detail fully covering, 1 = gone. */
  update(x: number, progress: number): void {
    const d = this.detail, h = this.root.bounds.size.height;
    // center ignores the transform, so this is the untransformed edge plus the offset.
    const edge = d.center.x + (this.sign > 0 ? -1 : 1) * d.bounds.size.width / 2 + x;
    this.dim.frame = this.root.bounds;
    this.dim.alpha = DIM * (1 - progress);
    this.shadow.frame = CGRectMake(this.sign > 0 ? edge - SHADOW_WIDTH : edge, 0, SHADOW_WIDTH, h);
    this.gradient.frame = CGRectMake(0, 0, SHADOW_WIDTH, h);
    this.shadow.alpha = SHADOW_ALPHA * (1 - progress);
  }
  remove(): void { this.dim.removeFromSuperview(); this.shadow.removeFromSuperview(); }
}

// ---------------------------------------------------------------------------------------------
// Master / detail

export interface Panes { master: View; detail: View }

export interface MasterDetailOptions {
  /** Container of both panes; also defines the width of a transition. */
  root: View;
  /** Optional pane that alone may initiate the back gesture; transition geometry still uses root. */
  gesturePane?: View;
  /** The pane pair the next pop would act on: detail slides away, master is revealed. Null = nothing open. */
  panes: () => Panes | null;
  /** True when the panes are stacked in one column (compact width). Otherwise push/pop are instant. */
  stacked: () => boolean;
  /** Apply the "back" state change (e.g. doc.set(null)). */
  pop: () => void;
  /** Keep the revealed pane visible while a transition is on screen (bind it into its visibility). */
  setTransitioning: (on: boolean) => void;
  /** Also accept horizontal back pans away from the leading edge (only for focused picker panes). */
  swipeFromAnywhere?: boolean;
  /**
   * When it returns false the back swipe is ignored (the back button still pops). Use this, not a null `panes`,
   * to block the gesture: `panes` also decides which pane stays visible when a push or pop ends.
   */
  swipeEnabled?: () => boolean;
}

/** Distances below are along the "back" direction (0 = open, width = gone); `sign` maps them to x. */
interface Transition { master: Slider; detail: Slider; chrome?: Chrome; width: number; sign: 1 | -1 }

export class MasterDetailNav {
  private rec?: UIPanGestureRecognizer;
  private detachRec?: Detach;
  private animator?: UIViewPropertyAnimator;
  private t?: Transition;
  private startX = 0;
  private pendingBeginX = 0;
  private activePanOffsetX = 0;
  /** True between a push's state change and the start of its slide-in (content is loading). */
  private pushing = false;

  constructor(private o: MasterDetailOptions) {
    if (!isIOS) return;
    const target = PanTarget.create((g) => this.onPan(g));
    const delegate = PanDelegate.create({
      receive: (touch) => touchIsIn(o.gesturePane ?? o.root, touch),
      begin: (g) => {
        const panes = o.panes();
        const t = g.translationInView(null);
        const horizontalBack = dirSign() * t.x > 0 && Math.abs(t.x) > Math.abs(t.y) * 1.2;
        const leadingOk = !!o.swipeFromAnywhere || startsAtLeadingEdge(g);
        const allowed = !this.pushing && o.stacked() && !!panes && horizontalBack && leadingOk && (!o.swipeEnabled || o.swipeEnabled());
        // UIKit may reset a pan's translation when it advances from delegate approval to Began.
        // Preserve the movement that got us past the threshold for the first interactive frame.
        this.pendingBeginX = allowed ? t.x : 0;
        return allowed;
      },
      // Scroll views (list, web view) wait for the edge swipe to fail, like UINavigationController.
      requiredToFailBy: (other) => isScrollPan(other),
    });
    // A plain pan limited to touches that start at the leading edge. UIScreenEdgePanGestureRecognizer
    // did not recognize on the iPhone Duo simulator (it never asked its delegate to begin), and a pan
    // gives the same feel with a deterministic start rule.
    const rec = UIPanGestureRecognizer.alloc().initWithTargetAction(target, 'onPan');
    rec.maximumNumberOfTouches = 1;
    rec.delegate = delegate;
    edgeRecognizers.add(rec);
    this.rec = rec;
    this.detachRec = install(o.root, rec, [target, delegate]);
  }

  detach(): void {
    this.reset();
    this.detachRec?.();
    this.detachRec = undefined;
    if (this.rec) edgeRecognizers.delete(this.rec);
    this.rec = undefined;
  }

  /**
   * Button-driven push. `commit` applies the state change synchronously (load data first); the
   * new detail pane is parked off-screen before Angular renders it, then slides in once its
   * content has rendered (bounded wait), so the slide never shows a blank page.
   */
  async push(commit: () => void, opts: { waitForOverlay?: boolean } = {}): Promise<void> {
    const before = this.o.panes();
    if (!isIOS || !this.o.stacked()) { commit(); return; }
    this.reset();
    const epoch = currentReadyEpoch();
    commit();
    const p = this.o.panes();
    if (!p || p.detail === before?.detail) return;
    const t = this.begin(p);
    if (!t) return;
    const rm = reduceMotion();
    this.apply(rm ? 0 : t.width, rm ? 0 : 1);
    this.pushing = true;
    if (opts.waitForOverlay) await waitForOverlayReady(p.detail.ios as UIView, epoch, PUSH_WAIT_MS);
    else await nextFrame();
    this.pushing = false;
    if (this.t !== t) return; // reset or superseded meanwhile
    if (this.o.panes()?.detail !== p.detail) { this.end(false); return; }
    this.finish(false, 0);
  }

  /** Button-driven pop: the same animation as a completed edge swipe. */
  pop(): void {
    if (!isIOS || !this.o.stacked() || !this.o.panes()) { this.o.pop(); return; }
    if (this.pushing) { this.reset(); this.o.pop(); return; }
    interrupt(this.animator);
    const t = this.t ?? this.begin(this.o.panes()!);
    if (!t) { this.o.pop(); return; }
    this.finish(true, 0);
  }

  /** Drop any transition immediately (size-class change, unload). */
  reset(): void {
    cancel(this.rec);
    interrupt(this.animator);
    this.animator = undefined;
    this.pushing = false;
    this.pendingBeginX = 0;
    this.activePanOffsetX = 0;
    if (this.t) this.end(false);
  }

  private onPan(g: UIPanGestureRecognizer): void {
    const root = this.o.root.ios as UIView | undefined;
    if (!root) return;
    switch (g.state) {
      case UIGestureRecognizerState.Began: {
        // Grab a running push/pop where it is on screen.
        interrupt(this.animator);
        const p = this.o.panes();
        const t = this.t ?? (p ? this.begin(p) : undefined);
        if (!t) { cancel(g); return; }
        this.startX = t.sign * t.detail.x;
        this.activePanOffsetX = this.pendingBeginX;
        this.pendingBeginX = 0;
        prepareHaptic();
        this.apply(clamp(this.startX + t.sign * this.activePanOffsetX, 0, t.width));
        break;
      }
      case UIGestureRecognizerState.Changed: {
        const t = this.t;
        if (!t) return;
        if (!this.o.stacked()) { cancel(g); return; } // e.g. unfolded mid-drag
        this.apply(clamp(this.startX + t.sign * (this.activePanOffsetX + g.translationInView(root).x), 0, t.width));
        break;
      }
      case UIGestureRecognizerState.Ended:
      case UIGestureRecognizerState.Cancelled:
      case UIGestureRecognizerState.Failed: {
        const t = this.t;
        if (!t) return;
        if (!this.o.stacked()) { this.end(false); return; }
        const v = t.sign * g.velocityInView(root).x;
        const x = t.sign * t.detail.x;
        // Momentum projection or a clear flick commits; a deliberate backward drag always cancels.
        const commit = g.state === UIGestureRecognizerState.Ended && v > -100 &&
          (project(x, v) > t.width / 2 || (v > 500 && x > 0));
        if (commit) playHaptic();
        this.finish(commit, v);
        this.activePanOffsetX = 0;
        break;
      }
      default:
    }
  }

  /** Make the revealed pane visible right now and set up the transition layers. */
  private begin(p: Panes): Transition | undefined {
    const root = this.o.root.ios as UIView | undefined;
    const m = p.master.ios as UIView | undefined, d = p.detail.ios as UIView | undefined;
    if (!root || !m || !d) return undefined;
    this.o.setTransitioning(true);
    m.hidden = false; // do not wait for change detection; the next frame must show it
    // A completed pop parks the departing native pane with `hidden = true`. Angular's
    // visibility binding can still report `visible` while its next change-detection pass
    // is pending, so explicitly reveal the destination before starting another transition.
    d.hidden = false;
    const sign = dirSign();
    const chrome = d.superview === root ? new Chrome(root, d, d, sign) : undefined;
    const t: Transition = {
      master: new Slider(p.master), detail: new Slider(p.detail), chrome, width: root.bounds.size.width || 1, sign,
    };
    setMoving(d, true);
    setMoving(m, true);
    this.t = t;
    return t;
  }

  /** Lay out one frame for detail distance `d` (0 = open, width = gone). */
  private apply(d: number, detailAlpha = 1, animated = false): void {
    const t = this.t;
    if (!t) return;
    const progress = d / t.width;
    const x = t.sign * d;
    const mx = reduceMotion() ? 0 : -t.sign * PARALLAX * t.width * (1 - progress);
    if (animated) { t.detail.animateTo(x, detailAlpha); t.master.animateTo(mx); }
    else { t.detail.set(x, detailAlpha); t.master.set(mx); }
    t.chrome?.update(x, detailAlpha < 1 ? 1 - detailAlpha : progress);
  }

  /** Animate to closed (`close`) or open, handing off the finger velocity. */
  private finish(close: boolean, velocity: number): void {
    const t = this.t;
    if (!t) return;
    const rm = reduceMotion();
    const target = close ? t.width : 0;
    const from = t.sign * t.detail.x;
    if (rm) {
      // Cross-fade: fade the detail out (or in) where it is, then snap.
      const alpha = close ? 0 : 1;
      this.animator = animate(() => this.apply(close ? from : 0, alpha, true), (f) => f && this.end(close), 0, 0, true);
      return;
    }
    this.animator = animate(() => this.apply(target, 1, true), (f) => f && this.end(close), velocity, target - from);
  }

  /** Tear down the transition; apply the pop state change if it completed. */
  private end(popped: boolean): void {
    const t = this.t;
    this.t = undefined;
    this.animator = undefined;
    if (!t) return;
    if (popped) {
      this.o.pop();
      // Keep the departing pane off-screen until change detection hides/destroys it.
      t.detail.hideNative(true);
    }
    t.detail.settle(0);
    t.master.settle(0);
    t.chrome?.remove();
    const d = t.detail.native, m = t.master.native;
    if (d) setMoving(d, false);
    if (m) setMoving(m, false);
    firePaneSettled();
    this.o.setTransitioning(false);
    // Visibility bindings are updated asynchronously in zoneless Angular. Derive the
    // settled native state from the navigation state instead of reading a stale binding.
    const stacked = this.o.stacked(), current = this.o.panes();
    const visible = (view: View): boolean => !stacked || (current ? current.detail === view : view === t.master.view);
    t.master.hideNative(!visible(t.master.view));
    t.detail.hideNative(!visible(t.detail.view));
    if (!popped && d) resyncOverlaysWithin(d);
  }
}

// ---------------------------------------------------------------------------------------------
// Pager

export interface PagerOptions {
  /** Area that accepts the swipe (header + content). */
  host: View;
  /** View that slides (content under the header). */
  content: View;
  /** When it returns false the horizontal swipe is ignored (toolbar buttons still page). */
  swipeEnabled?: () => boolean;
  /** dir: +1 = next (swipe left), -1 = previous (swipe right). */
  canGo: (dir: 1 | -1) => boolean;
  /** Load the adjacent page while the old one is off-screen. Resolve true if the page changed. */
  go: (dir: 1 | -1) => Promise<boolean>;
  enabled?: () => boolean;
  /** Native recognizers (e.g. a navigation controller's back swipe) that must fail before a page swipe starts. */
  yieldTo?: () => UIGestureRecognizer[];
}

export class Pager {
  private rec?: UIPanGestureRecognizer;
  private detachRec?: Detach;
  private animator?: UIViewPropertyAnimator;
  private slider?: Slider;
  private restoreClip?: () => void;
  private startX = 0;
  private baseX = 0; // recogniser translation at Began: tracking starts from 0 despite the slop
  private busy = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(private o: PagerOptions) {
    if (!isIOS) return;
    const target = PanTarget.create((g) => this.onPan(g));
    const delegate = PanDelegate.create({
      receive: (touch) => touchIsIn(o.host, touch) && !touchInHorizontalScroller(touch),
      begin: (g) => this.shouldBegin(g),
      // Run alongside vertical scrolling (the content's scroll view locks to one axis) ...
      simultaneous: (other) => isScrollPan(other),
      // ... but let the edge-back swipe go first.
      requireFailureOf: (other) => edgeRecognizers.has(other) || !!o.yieldTo?.().includes(other),
    });
    const rec = UIPanGestureRecognizer.alloc().initWithTargetAction(target, 'onPan');
    rec.delegate = delegate;
    rec.maximumNumberOfTouches = 1;
    this.rec = rec;
    this.detachRec = install(o.host, rec, [target, delegate]);
  }

  detach(): void {
    this.reset();
    this.detachRec?.();
    this.detachRec = undefined;
    this.rec = undefined;
  }

  /** Button-driven page turn with the same animation; taps queue up so rapid taps all count. */
  page(dir: 1 | -1): Promise<void> {
    if (!isIOS) return this.o.go(dir).then(() => undefined);
    this.queue = this.queue.then(() => {
      if (!this.o.canGo(dir) || (this.o.enabled && !this.o.enabled())) return;
      const st = this.rec?.state;
      if (st === UIGestureRecognizerState.Began || st === UIGestureRecognizerState.Changed) return; // finger is paging
      interrupt(this.animator); // a snap-back
      if (!this.slider && !this.begin()) return this.o.go(dir).then(() => undefined);
      return this.turn(dir, 0);
    });
    return this.queue;
  }

  /** Drop any transition before its host changes size or leaves the view hierarchy. */
  reset(): void {
    cancel(this.rec);
    interrupt(this.animator);
    this.end();
    this.busy = false;
  }

  private shouldBegin(g: UIPanGestureRecognizer): boolean {
    if (this.busy || (this.o.enabled && !this.o.enabled())) return false;
    if (this.o.swipeEnabled && !this.o.swipeEnabled()) return false;
    const host = this.o.host.ios as UIView | undefined;
    if (!host?.window) return false;
    const t = g.translationInView(host);
    if (Math.abs(t.x) <= Math.abs(t.y)) return false; // vertical: let the content scroll
    return !startsAtLeadingEdge(g); // the leading screen edge belongs to edge-back
  }

  private width(): number {
    return (this.o.host.ios as UIView | undefined)?.bounds.size.width || 1;
  }

  private onPan(g: UIPanGestureRecognizer): void {
    const host = this.o.host.ios as UIView | undefined;
    if (!host) return;
    const w = this.width();
    switch (g.state) {
      case UIGestureRecognizerState.Began:
        interrupt(this.animator); // grab a snap-back where it is
        if (!this.slider && !this.begin()) { cancel(g); return; }
        this.startX = this.slider!.x;
        this.baseX = g.translationInView(host).x;
        prepareHaptic();
        break;
      case UIGestureRecognizerState.Changed: {
        if (!this.slider || this.busy) return;
        const raw = this.startX + g.translationInView(host).x - this.baseX;
        const dir: 1 | -1 = raw * dirSign() < 0 ? 1 : -1; // toward the leading edge = next
        this.slider.set(this.o.canGo(dir) ? clamp(raw, -w, w) : rubber(raw, w));
        break;
      }
      case UIGestureRecognizerState.Ended:
      case UIGestureRecognizerState.Cancelled:
      case UIGestureRecognizerState.Failed: {
        const s = this.slider;
        if (!s || this.busy) return;
        const v = g.velocityInView(host).x;
        const x = s.x;
        const dir: 1 | -1 = x * dirSign() < 0 ? 1 : -1;
        const projected = project(x, v);
        const flick = Math.abs(v) > 400 && Math.sign(v) === Math.sign(x);
        const commit = g.state === UIGestureRecognizerState.Ended && x !== 0 && this.o.canGo(dir) &&
          ((Math.sign(projected) === Math.sign(x) && Math.abs(projected) > w / 2) || flick);
        if (commit) {
          playHaptic();
          this.busy = true; // no further drags or snap-backs until the turn is done
          this.queue = this.queue.then(() => this.turn(dir, v));
          return;
        }
        this.animator = animate(() => s.animateTo(0), (f) => f && this.end(), v, -x);
        break;
      }
      default:
    }
  }

  private begin(): Slider | undefined {
    const c = this.o.content.ios as UIView | undefined;
    const host = this.o.host.ios as UIView | undefined;
    if (!c || !host) return undefined;
    this.slider = new Slider(this.o.content);
    // Reparenting an overlay can synchronously trigger layout. Mark the
    // pane as moving first, so the content cannot escape its temporary clip by
    // re-hosting itself during that layout callback.
    setMoving(c, true);
    const wasClipping = host.clipsToBounds;
    host.clipsToBounds = true;
    const restoreOverlays = clipOverlays(this.slider.overlays, host);
    this.restoreClip = () => {
      restoreOverlays?.();
      host.clipsToBounds = wasClipping;
    };
    return this.slider;
  }

  /** Slide the page out, load the next one while off-screen, slide it in from the other side. */
  private async turn(dir: 1 | -1, velocity: number): Promise<void> {
    const s = this.slider;
    if (!s) return;
    this.busy = true;
    const w = this.width();
    const rm = reduceMotion();
    const out = -dir * dirSign() * w; // next leaves toward the leading edge
    const from = s.x;
    const epoch = currentReadyEpoch();
    const outDone = new Promise<void>((done) => {
      const resolve = () => done();
      this.animator = rm
        ? animate(() => s.animateTo(from, 0), resolve, 0, 0, true)
        : animate(() => s.animateTo(out), resolve, velocity, out - from);
    });
    let changed = false;
    try { changed = await this.o.go(dir); } catch (e) { console.error('Page turn failed', e); }
    if (changed) await waitForOverlayReady(this.o.content.ios as UIView, epoch, PAGE_WAIT_MS);
    await outDone;
    if (this.slider !== s) { this.busy = false; return; } // reset meanwhile
    // New page enters from the side it was pulled from; an unchanged page comes back.
    const enter = changed ? -out : out;
    if (rm) s.set(0, 0); else s.set(enter);
    this.busy = false; // the page is loaded: a new touch may now grab the sliding-in page
    const finished = await new Promise<boolean>((done) => {
      this.animator = rm
        ? animate(() => s.animateTo(0, 1), done, 0, 0, true)
        : animate(() => s.animateTo(0), done, changed ? Math.sign(-enter) * Math.abs(velocity) : 0, -enter);
    });
    if (finished) this.end(); // interrupted: the grabbing pan (or reset) owns the slider now
  }

  private end(): void {
    const s = this.slider;
    this.slider = undefined;
    this.animator = undefined;
    if (!s) return;
    s.settle(0);
    this.restoreClip?.();
    this.restoreClip = undefined;
    const c = s.native;
    if (c) { setMoving(c, false); resyncOverlaysWithin(c); }
    firePaneSettled();
  }
}

/**
 * Detached overlays are not clipped by the pane's ancestors (e.g. the content would slide over
 * the sidebar on a split layout). Re-host each in a clipping container spanning `clipTo`
 * horizontally for the duration of a page turn. Returns a restore function (call with identity
 * transforms in place).
 */
function clipOverlays(overlays: UIView[], clipTo: UIView | undefined): (() => void) | undefined {
  if (!clipTo || !overlays.length) return undefined;
  const restores = overlays.map((o) => {
    const sup = o.superview;
    if (!sup) return () => {};
    const frame = o.frame;
    const r = clipTo.convertRectToView(clipTo.bounds, sup);
    const clip = UIView.alloc().initWithFrame(CGRectMake(r.origin.x, frame.origin.y, r.size.width, frame.size.height));
    clip.clipsToBounds = true;
    sup.insertSubviewAboveSubview(clip, o);
    clip.addSubview(o);
    o.frame = CGRectMake(frame.origin.x - r.origin.x, 0, frame.size.width, frame.size.height);
    return () => {
      o.transform = CGAffineTransformIdentity;
      if (clip.superview) clip.superview.insertSubviewBelowSubview(o, clip);
      o.frame = frame;
      clip.removeFromSuperview();
    };
  });
  return () => restores.forEach((r) => r());
}
