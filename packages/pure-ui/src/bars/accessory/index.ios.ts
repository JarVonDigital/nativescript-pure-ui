// FloatingControlHost: window-level Liquid Glass capsules docked from the tab bar's PUBLIC contentLayoutGuide.
// No private UIKit class lookups. Geometry is pure (common/geometry.ts); this file only builds views and reads public frames.
import { Application } from '@nativescript/core';
import type { FloatingControlButtonSpec, FloatingControlSpec, Rect } from '../common/types.ts';
import { CLEAR_GLASS_DIM_ALPHA, HIT_TARGET_MIN, PADDING_BEZELED, SPACE_4 } from '../common/tokens.ts';
import { VERTICAL_BAR_DROP, computeFloatingFrame, hiddenBarRow, verticalBarFrame } from '../common/geometry.ts';
import type { AppleTabBar } from '../tab-bar';
import { iconImage, reduceMotion, reduceTransparency } from '../ios/api.ios';
import { tabBarCapsuleFrame } from '../ios/tab-geometry.ios';

export type { FloatingControlSpec, FloatingControlButtonSpec } from '../common/types.ts';

interface ControlView {
  spec: FloatingControlSpec;
  signature: string;
  container: UIView;
  effect: UIVisualEffectView;
  dim: UIView | null;
  buttons: UIButton[];
  transparencyReduced: boolean;
}

const MAX_SIDE = 120;
const segmentWidth = (b: FloatingControlButtonSpec, side: number): number => b.width ?? side;
const specWidth = (spec: FloatingControlSpec, side: number): number => spec.buttons.reduce((n, b) => n + segmentWidth(b, side), 0);
function layoutButtons(cv: { spec: FloatingControlSpec; buttons: UIButton[] }, side: number): void {
  let x = 0;
  cv.spec.buttons.forEach((b, k) => { const w = segmentWidth(b, side); cv.buttons[k].frame = CGRectMake(x, 0, w, side); x += w; });
}
/** Gap between the bar capsule and every floating control (pen and pager share it). */
export const FLOATING_BAR_GAP = SPACE_4;

export class FloatingControlHost {
  onButtonTap: ((controlId: string, buttonId: string) => void) | null = null;

  private readonly tabBar: WeakRef<AppleTabBar>;
  private readonly options: { glassStyle: 'regular' | 'clear'; dimForClear: boolean; portraitDock: boolean; sidebarIdiom: boolean };
  private readonly controls = new Map<string, ControlView>();
  private readonly offs: (() => void)[] = [];
  private retry: any = null;
  private disposed = false;
  private lastPresented = false;
  private covered = false;
  private lastWindow: UIWindow | null = null;
  private lastWindowSize = '';
  /** The bar capsule as last seen, and the window size it belongs to: controls take its place while the bar is hidden. */
  private lastCapsule: { frame: Rect; size: string } | null = null;
  private watch: any = null;

  constructor(tabBar: AppleTabBar, options?: { glassStyle?: 'regular' | 'clear'; dimForClear?: boolean; portraitDock?: boolean; sidebarIdiom?: boolean }) {
    this.tabBar = new WeakRef(tabBar);
    this.options = { glassStyle: options?.glassStyle ?? 'regular', dimForClear: options?.dimForClear ?? false, portraitDock: options?.portraitDock ?? false, sidebarIdiom: options?.sidebarIdiom ?? false };
    const relayout = () => this.relayout();
    const on = (name: string) => {
      tabBar.on(name, relayout);
      this.offs.push(() => tabBar.off(name, relayout));
    };
    on('contentLayoutChange');
    on('traitsChange');
    on('selectedIndexChanged');
    const obs = Application.ios.addNotificationObserver('UIApplicationDidBecomeActiveNotification', relayout);
    this.offs.push(() => Application.ios.removeNotificationObserver(obs, 'UIApplicationDidBecomeActiveNotification'));
    // UIKit has no public "a sheet was presented/dismissed over this tab controller" callback; a cheap property read at
    // 400 ms keeps the controls from floating over sheets (R6) and brings them back afterwards.
    this.watch = setInterval(() => {
      const controller = this.tabBar.deref()?.ios as any;
      const presented = this.covered || !!controller?.presentedViewController;
      const window = controller?.view?.window as UIWindow | undefined;
      const size = window ? `${window.bounds.size.width},${window.bounds.size.height}` : '';
      if (presented !== this.lastPresented || window !== this.lastWindow || size !== this.lastWindowSize) this.relayout();
    }, 400);
  }

  /** Create or update the control `spec.id`. `null` removes every control. */
  set(spec: FloatingControlSpec | null): void {
    if (this.disposed) return;
    if (!spec) { for (const id of [...this.controls.keys()]) this.remove(id); return; }
    let cv = this.controls.get(spec.id);
    let created = false;
    const move = !!cv && (cv.spec.horizontalOffset ?? 0) !== (spec.horizontalOffset ?? 0)
      || !!cv && (cv.spec.horizontalOffsetRatio ?? 0) !== (spec.horizontalOffsetRatio ?? 0)
      || !!cv && cv.spec.groupTrailingEdgeRatio !== spec.groupTrailingEdgeRatio
      || !!cv && (cv.spec.region?.x !== spec.region?.x || cv.spec.region?.width !== spec.region?.width);
    const signature = spec.buttons.map((b) => b.id + ':' + (b.iconSource ?? '') + ':' + (b.symbol ?? '') + ':' + (b.width ?? '')).join('|');
    const isNew = !cv;
    if (!cv || cv.signature !== signature || cv.transparencyReduced !== reduceTransparency()) {
      cv?.container.removeFromSuperview(); // keeps its place in `controls`, so the row's order does not change
      cv = this.build(spec, signature);
      this.controls.set(spec.id, cv);
      created = isNew; // a changed button is not a new control: no pop
    }
    cv.spec = spec;
    this.style(cv);
    if (move && !reduceMotion()) {
      UIView.animateWithDurationDelayUsingSpringWithDampingInitialSpringVelocityOptionsAnimationsCompletion(
        0.38, 0, 0.88, 0, UIViewAnimationOptions.BeginFromCurrentState | UIViewAnimationOptions.AllowUserInteraction,
        () => this.relayout(), null,
      );
    } else this.relayout();
    if (created) this.popIn(cv);
  }

  /**
   * New controls spring in from the centre with a slight overshoot. Matches the app's "pop" motion
   * (packages/pure-ui/src/motion/motion.ts: 0.38 s, damping ratio 0.78, from 0.6). The previous spring (damping ratio 0.33 from
   * 0.35, starting at velocity 8) overshot by about a third and wobbled for over a second on every document open.
   */
  private popIn(cv: ControlView): void {
    if (!cv.container.superview || reduceMotion()) return;
    // Layer animations only: the model value stays identity, so later frame changes from relayout() are unaffected.
    const layer = cv.container.layer;
    const spring = CASpringAnimation.animationWithKeyPath('transform.scale');
    const w = (2 * Math.PI) / 0.38;
    spring.fromValue = 0.6;
    spring.toValue = 1;
    spring.mass = 1;
    spring.stiffness = w * w;
    spring.damping = 2 * 0.78 * w;
    spring.initialVelocity = 0;
    spring.duration = spring.settlingDuration;
    layer.addAnimationForKey(spring, 'pop');
    const fade = CABasicAnimation.animationWithKeyPath('opacity');
    fade.fromValue = 0;
    fade.toValue = 1;
    fade.duration = 0.14;
    layer.addAnimationForKey(fade, 'popFade');
  }

  remove(id: string, animated = false): void {
    const cv = this.controls.get(id);
    if (!cv) return;
    this.controls.delete(id);
    if (animated && cv.container.superview && !reduceMotion()) {
      const layer = cv.container.layer;
      const shrink = CABasicAnimation.animationWithKeyPath('transform.scale');
      shrink.fromValue = 1;
      shrink.toValue = 0.5;
      const fade = CABasicAnimation.animationWithKeyPath('opacity');
      fade.fromValue = 1;
      fade.toValue = 0;
      for (const a of [shrink, fade]) {
        a.duration = 0.18;
        a.timingFunction = CAMediaTimingFunction.functionWithName('easeIn');
        a.fillMode = 'forwards';
        a.removedOnCompletion = false;
      }
      CATransaction.begin();
      CATransaction.setCompletionBlock(() => cv.container.removeFromSuperview());
      layer.addAnimationForKey(shrink, 'popOut');
      layer.addAnimationForKey(fade, 'popOutFade');
      CATransaction.commit();
    } else {
      cv.container.removeFromSuperview();
    }
    if (this.controls.size) this.relayout();
    else {
      const tabBar = (this.tabBar.deref()?.ios as any)?.tabBar as UITabBar | undefined;
      if (tabBar) tabBar.transform = CGAffineTransformIdentity;
    }
  }

  relayout(): void {
    if (this.disposed || this.controls.size === 0) return;
    const bar = this.tabBar.deref();
    const host = bar?.ios?.view as UIView | undefined;
    const window = host?.window;
    if (!bar || !host || !window) return;
    this.lastWindow = window;
    this.lastWindowSize = `${window.bounds.size.width},${window.bounds.size.height}`;
    if (this.retry != null) { clearTimeout(this.retry); this.retry = null; }

    const wb = window.bounds;
    const win: Rect = { x: 0, y: 0, width: wb.size.width, height: wb.size.height };
    const si = window.safeAreaInsets;
    const safe = { top: si.top, left: si.left, bottom: si.bottom, right: si.right };
    const side = this.side();
    const gap = PADDING_BEZELED;
    const rtl = bar.traits.layoutDirection === 'rtl';
    const edge = bar.traits.verticalBarEdge;
    let content = bar.getContentLayoutFrame();
    if (!content) {
      // Not laid out yet: fall back to the host's bounds and retry once the tab bar reports a frame.
      const r = host.convertRectToView(host.bounds, window);
      content = { x: r.origin.x, y: r.origin.y, width: r.size.width, height: r.size.height };
      this.retry = setTimeout(() => { this.retry = null; this.relayout(); }, 500);
    }
    // A hidden tab bar keeps its last frame: never dock to it.
    const barHidden = !!(bar.ios as any)?.tabBarHidden;
    const barFrame = barHidden ? null : bar.getBarFrame?.() ?? null;
    const tabBar = barHidden ? undefined : (bar.ios as any)?.tabBar as UITabBar | undefined;
    const sidebarIdiom = this.options.sidebarIdiom;
    const capsule = this.options.portraitDock && !sidebarIdiom && !barHidden ? tabBarCapsuleFrame(bar.ios as any) : null;
    if (capsule) this.lastCapsule = { frame: capsule, size: this.lastWindowSize };
    const portrait = win.height > win.width && edge === 'none' && !!capsule && !!tabBar;
    // The verticalBarEdge trait can lag the open pose; the content guide also
    // exposes the actual sidebar layout and is already used by the fallback.
    const vertical = edge !== 'none' || content.width < win.width - 1;
    // Duo's closed pose is portrait sized but keeps the trailing vertical bar.
    const verticalSideDock = this.options.portraitDock && !sidebarIdiom && vertical && !!tabBar;
    // Centred first, then by where each one's region ends, whichever was added first.
    const end = (cv: ControlView): number => cv.spec.region ? cv.spec.region.x + cv.spec.region.width : 0;
    const ordered = [...this.controls.values()].sort((a, b) => Number(b.spec.anchor === 'center') - Number(a.spec.anchor === 'center') || end(a) - end(b));
    // Use one edge for the whole row, including while the two specs update on separate signal effects.
    const groupRatio = sidebarIdiom ? undefined : ordered.find((cv) => cv.spec.groupTrailingEdgeRatio !== undefined)?.spec.groupTrailingEdgeRatio;
    const groupX = (width: number): number => Math.max(safe.left + 24, Math.min(
      win.width * Math.max(0, Math.min(1, groupRatio ?? 1)) - 24 - width,
      win.width - safe.right - 24 - width,
    ));
    const presented = this.covered || !!(bar.ios as any)?.presentedViewController;
    this.lastPresented = presented;
    // UIKit reports no capsule for a vertical bar, so its place comes from the measured column; a horizontal one is remembered.
    const hiddenBar = !barHidden || sidebarIdiom ? null
      : edge === 'trailing' ? verticalBarFrame(win, safe)
      : edge === 'none' && this.lastCapsule?.size === this.lastWindowSize ? this.lastCapsule.frame : null;
    if (hiddenBar) {
      const frames = hiddenBarRow(win, safe, hiddenBar, ordered.map((cv) => specWidth(cv.spec, side)), side, gap);
      ordered.forEach((cv, i) => {
        const f = frames[i];
        if (cv.container.superview !== window) window.addSubview(cv.container);
        cv.container.frame = CGRectMake(f.x, f.y, f.width, f.height);
        cv.effect.frame = CGRectMake(0, 0, f.width, f.height);
        if (cv.dim) cv.dim.frame = CGRectMake(0, 0, f.width, f.height);
        layoutButtons(cv, side);
        cv.container.hidden = presented;
        window.bringSubviewToFront(cv.container);
      });
      return;
    }
    if (verticalSideDock && tabBar) {
      const applied = (tabBar!.transform as any).tx ?? 0;
      if (Math.abs(applied) > 0.5) tabBar!.transform = CGAffineTransformIdentity;
      const nativeBar = tabBar.convertRectToView(tabBar.bounds, window);
      const barLeft = capsule?.x ?? (nativeBar.size.width < win.width / 2 ? nativeBar.origin.x : content.x + content.width);
      // The capsule frame excludes the glass/shadow at its lower edge. Drop the
      // controls slightly so their visible bottoms line up with the tab bar.
      const barBottom = capsule
        ? capsule.y + capsule.height + 14
        : Math.min(nativeBar.origin.y + nativeBar.size.height, win.height - safe.bottom + VERTICAL_BAR_DROP);
      const controlsWidth = ordered.reduce((n, cv) => n + specWidth(cv.spec, side), 0) + 12 * Math.max(0, ordered.length - 1);
      const gapToTabs = FLOATING_BAR_GAP;
      const totalWidth = controlsWidth + gapToTabs;
      const x = groupRatio !== undefined ? groupX(controlsWidth) : barLeft - applied - totalWidth;
      const y = barBottom - side;
      // UIKit may draw the capsule into the bottom safe area. Match its visible
      // bottom edge rather than rejecting the layout at the safe-area boundary.
      if (barLeft > win.width / 2 && x >= safe.left + 24 && y >= safe.top && y + side <= win.height) {
        let nextX = x;
        ordered.forEach((cv, i) => {
          if (i) nextX += 12;
          const w = specWidth(cv.spec, side);
          if (cv.container.superview !== window) window.addSubview(cv.container);
          const dx = groupRatio !== undefined ? 0 : (cv.spec.horizontalOffset ?? 0) + (cv.spec.horizontalOffsetRatio ?? 0) * win.width;
          cv.container.frame = CGRectMake(Math.max(safe.left + 24, nextX + dx), y, w, side);
          cv.effect.frame = CGRectMake(0, 0, w, side);
          if (cv.dim) cv.dim.frame = CGRectMake(0, 0, w, side);
          layoutButtons(cv, side);
          cv.container.hidden = presented;
          window.bringSubviewToFront(cv.container);
          nextX += w;
        });
        return;
      }
    }
    let docked = false;
    if (portrait && capsule && tabBar) {
      const safeLeft = safe.left + 24;
      const safeRight = win.width - safe.right - 24;
      const controlsWidth = ordered.reduce((n, cv) => n + specWidth(cv.spec, side), 0) + 12 * Math.max(0, ordered.length - 1);
      const totalWidth = capsule.width + FLOATING_BAR_GAP + controlsWidth;
      // A row tied to a group edge (beside a card) would land on the bar: it goes above it instead.
      if (groupRatio === undefined && totalWidth <= safeRight - safeLeft) {
        // Center the complete capsule + controls row in the safe area. The controls
        // begin after the capsule's trailing edge, which is also the last tab icon edge.
        const desiredX = safeLeft + (safeRight - safeLeft - totalWidth) / 2;
        const applied = (tabBar.transform as any).tx ?? 0;
        const baseX = capsule.x - applied;
        const delta = desiredX - baseX;
        const targetTransform = CGAffineTransformMakeTranslation(delta, 0);
        const animate = !reduceMotion();
        const apply = () => {
          if (Math.abs(delta - applied) > 0.5) tabBar.transform = targetTransform;
          let x = desiredX + capsule.width + FLOATING_BAR_GAP;
          ordered.forEach((cv, i) => {
            if (i) x += 12;
            const w = specWidth(cv.spec, side);
            const y = capsule.y + (capsule.height - side) / 2;
            const dx = (cv.spec.horizontalOffset ?? 0) + (cv.spec.horizontalOffsetRatio ?? 0) * win.width;
            if (cv.container.superview !== window) window.addSubview(cv.container);
            cv.container.frame = CGRectMake(Math.max(safe.left + 24, Math.min(x + dx, win.width - safe.right - 24 - w)), y, w, side);
            cv.effect.frame = CGRectMake(0, 0, w, side);
            if (cv.dim) cv.dim.frame = CGRectMake(0, 0, w, side);
            layoutButtons(cv, side);
            cv.container.hidden = presented;
            window.bringSubviewToFront(cv.container);
            x += w;
          });
        };
        if (animate && Math.abs(delta - applied) > 0.5) UIView.animateWithDurationDelayUsingSpringWithDampingInitialSpringVelocityOptionsAnimationsCompletion(0.35, 0, 1, 0, UIViewAnimationOptions.BeginFromCurrentState | UIViewAnimationOptions.AllowUserInteraction, apply, null);
        else apply();
        docked = true;
      }
    }
    if (docked) return;
    const applied = tabBar && !sidebarIdiom ? ((tabBar.transform as any).tx ?? 0) : 0;
    if (tabBar && !sidebarIdiom && Math.abs(applied) > 0.5) tabBar.transform = CGAffineTransformIdentity;
    // A transformed UITabBar reports a transformed capsule frame. Use its original position for the above-bar fallback.
    const fallbackBarFrame = barFrame && Math.abs(applied) > 0.5
      ? { ...barFrame, x: barFrame.x - applied }
      : barFrame;
    // Vertical bar: controls stack upward from the bar's bottom, trailing-anchored (pager) nearest the bottom.
    let prevY: number | null = null;
    ordered.forEach((cv, i) => {
      const size = { width: specWidth(cv.spec, side), height: side };
      const f = computeFloatingFrame({
        window: win, content, safe, edge, size, anchor: cv.spec.anchor, rtl, gap, stackIndex: sidebarIdiom ? 0 : vertical ? i : 0,
        bar: sidebarIdiom ? null : fallbackBarFrame, barGap: FLOATING_BAR_GAP,
        horizontalOffset: sidebarIdiom ? undefined : cv.spec.horizontalOffset,
        horizontalOffsetRatio: sidebarIdiom ? undefined : cv.spec.horizontalOffsetRatio,
        region: sidebarIdiom ? cv.spec.region ?? null : null,
      });
      if (groupRatio !== undefined) f.x = groupX(size.width);
      // Stack from the actual (clamped) frame below so edge clamping can never make controls touch or overlap.
      if (vertical && !sidebarIdiom && prevY != null) f.y = Math.max(win.y + safe.top, prevY - gap - size.height);
      prevY = f.y;
      if (cv.container.superview !== window) window.addSubview(cv.container);
      cv.container.frame = CGRectMake(f.x, f.y, f.width, f.height);
      cv.effect.frame = CGRectMake(0, 0, f.width, f.height);
      if (cv.dim) cv.dim.frame = CGRectMake(0, 0, f.width, f.height);
      layoutButtons(cv, side);
      // R6: never float above a sheet.
      cv.container.hidden = presented;
      window.bringSubviewToFront(cv.container);
    });
    // Above the bar: a wide control (a running timer) moves clear of the trailing one, or above it when the row is too narrow.
    if (!vertical || sidebarIdiom) {
      const area = sidebarIdiom ? ordered[ordered.length - 1]?.spec.region : null;
      const minX = (area ? area.x : safe.left) + 12, maxX = (area ? area.x + area.width : win.width - safe.right) - 12;
      for (let i = ordered.length - 2; i >= 0; i--) {
        const c = ordered[i].container, f = c.frame, n = ordered[i + 1].container.frame;
        const x = rtl
          ? Math.min(maxX - f.size.width, Math.max(f.origin.x, n.origin.x + n.size.width + 12))
          : Math.max(minX, Math.min(f.origin.x, n.origin.x - 12 - f.size.width));
        const fits = rtl ? x >= n.origin.x + n.size.width + 11.5 : x + f.size.width <= n.origin.x - 11.5;
        if (!fits) c.frame = CGRectMake(rtl ? n.origin.x : Math.max(minX, n.origin.x + n.size.width - f.size.width), n.origin.y - 12 - f.size.height, f.size.width, f.size.height);
        else if (Math.abs(x - f.origin.x) > 0.5) c.frame = CGRectMake(x, f.origin.y, f.size.width, f.size.height);
      }
    }
  }

  /** Hide every control while something in the page covers it (a fly-out list), as under a sheet. */
  setCovered(covered: boolean): void {
    if (covered === this.covered) return;
    this.covered = covered;
    this.relayout();
  }

  bottomClearance(): { height: number; x: number; width: number } | null {
    const window = this.lastWindow;
    if (this.disposed || !window) return null;
    const h = window.bounds.size.height;
    let top = h, x0 = Infinity, x1 = -Infinity;
    this.controls.forEach((cv) => {
      const c = cv.container;
      if (!c.superview || c.hidden) return;
      const f = c.frame; // model frame: where a running spring lands
      if (f.origin.y < h / 2) return; // only controls docked at the bottom edge
      top = Math.min(top, f.origin.y);
      x0 = Math.min(x0, f.origin.x);
      x1 = Math.max(x1, f.origin.x + f.size.width);
    });
    return top < h ? { height: Math.ceil(h - top), x: Math.floor(x0), width: Math.ceil(x1 - x0) } : null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.watch != null) { clearInterval(this.watch); this.watch = null; }
    if (this.retry != null) { clearTimeout(this.retry); this.retry = null; }
    this.offs.splice(0).forEach((off) => off());
    this.lastWindow = null;
    const tabBar = (this.tabBar.deref()?.ios as any)?.tabBar as UITabBar | undefined;
    if (tabBar) tabBar.transform = CGAffineTransformIdentity;
    for (const id of [...this.controls.keys()]) this.remove(id);
    this.onButtonTap = null;
  }

  /** Button side = HIT_TARGET_MIN scaled with Dynamic Type (body). */
  private side(): number {
    const scaled = UIFontMetrics.defaultMetrics.scaledValueForValue(HIT_TARGET_MIN);
    return Math.min(MAX_SIDE, Math.max(HIT_TARGET_MIN, Math.round(scaled)));
  }

  private build(spec: FloatingControlSpec, signature: string): ControlView {
    const side = this.side();
    const w = specWidth(spec, side);
    const container = UIView.alloc().initWithFrame(CGRectMake(0, 0, w, side));
    container.isAccessibilityElement = false;
    container.accessibilityLabel = spec.accessibilityLabel ?? spec.id;

    const opaque = reduceTransparency();
    let visualEffect: UIVisualEffect | null = null;
    if (!opaque) {
      try {
        if (typeof UIGlassEffect !== 'undefined') {
          const clear = this.options.glassStyle === 'clear';
          // UIGlassEffectStyle: Regular = 0, Clear = 1 (UIGlassEffect.h)
          const g: any = typeof (UIGlassEffect as any).effectWithStyle === 'function'
            ? (UIGlassEffect as any).effectWithStyle(clear ? 1 : 0)
            : UIGlassEffect.new();
          try { g.interactive = true; } catch { /* property absent */ }
          visualEffect = g;
        }
      } catch { visualEffect = null; }
      visualEffect ??= UIBlurEffect.effectWithStyle(UIBlurEffectStyle.SystemThinMaterial);
    }
    const effect = UIVisualEffectView.alloc().initWithEffect(visualEffect);
    effect.frame = CGRectMake(0, 0, w, side);
    effect.layer.cornerRadius = side / 2;
    effect.clipsToBounds = true;
    if (opaque) effect.backgroundColor = UIColor.secondarySystemBackgroundColor;
    container.addSubview(effect);
    if (!(typeof UIGlassEffect !== 'undefined') || opaque) {
      // Blur/opaque fallback gets the soft shadow glass draws for itself.
      container.layer.shadowColor = UIColor.blackColor.CGColor;
      container.layer.shadowOpacity = 0.18;
      container.layer.shadowRadius = 12;
      container.layer.shadowOffset = CGSizeMake(0, 4);
    }
    let dim: UIView | null = null;
    if (!opaque && this.options.glassStyle === 'clear' && this.options.dimForClear) {
      dim = UIView.alloc().initWithFrame(CGRectMake(0, 0, w, side));
      dim.backgroundColor = UIColor.blackColor.colorWithAlphaComponent(CLEAR_GLASS_DIM_ALPHA);
      dim.userInteractionEnabled = false;
      effect.contentView.addSubview(dim);
    }

    const selfRef = new WeakRef(this);
    const buttons = spec.buttons.map((b, k) => {
      const btn = UIButton.buttonWithType(UIButtonType.System);
      btn.frame = CGRectMake(k * side, 0, segmentWidth(b, side), side);
      btn.layer.cornerRadius = side / 2;
      if (b.width) {
        btn.titleLabel.font = UIFont.monospacedDigitSystemFontOfSizeWeight(15, UIFontWeightSemibold);
      }
      const cfg = UIImageSymbolConfiguration.configurationWithTextStyleScale(UIFontTextStyleBody, UIImageSymbolScale.Large);
      // Iconoir asset (template) first, SF Symbol only as fallback.
      const image = iconImage(b.iconSource, b.symbol, cfg);
      if (image) btn.setImageForState(image, UIControlState.Normal);
      btn.addActionForControlEvents(UIAction.actionWithHandler(() => {
        const host = selfRef.deref();
        if (!host || host.disposed) return;
        UIImpactFeedbackGenerator.alloc().initWithStyle(UIImpactFeedbackStyle.Light).impactOccurred();
        host.onButtonTap?.(spec.id, b.id);
      }), UIControlEvents.TouchUpInside);
      effect.contentView.addSubview(btn);
      return btn;
    });
    return { spec, signature, container, effect, dim, buttons, transparencyReduced: opaque };
  }

  private style(cv: ControlView): void {
    cv.container.accessibilityLabel = cv.spec.accessibilityLabel ?? cv.spec.id;
    cv.container.accessibilityValue = cv.spec.accessibilityValue ?? null;
    cv.spec.buttons.forEach((b: FloatingControlButtonSpec, k) => {
      const btn = cv.buttons[k];
      const enabled = b.enabled !== false;
      btn.enabled = enabled;
      btn.alpha = enabled ? 1 : 0.3;
      if (b.label !== undefined) btn.setTitleForState(b.label, UIControlState.Normal);
      btn.accessibilityLabel = b.title;
      btn.accessibilityValue = b.accessibilityValue ?? null;
      const selected = b.selected === true;
      // One tint rule: neutral label colour for every idle control; the accent only marks a toggle that is ON (plus a wash).
      // A new control is styled before it joins the window.
      const tint = (cv.container.window ?? this.lastWindow)?.tintColor ?? UIColor.systemBlueColor;
      btn.tintColor = selected ? tint : UIColor.labelColor;
      btn.backgroundColor = selected ? tint.colorWithAlphaComponent(0.2) : UIColor.clearColor;
      btn.accessibilityTraits = selected ? UIAccessibilityTraitButton | UIAccessibilityTraitSelected : UIAccessibilityTraitButton;
    });
  }
}
