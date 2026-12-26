import { Directive, ElementRef, Input, OnChanges, OnDestroy, OnInit, type SimpleChanges, inject } from '@angular/core';
import { Button, CoreTypes, TouchGestureEventData, View } from '@nativescript/core';
import { FADE_DURATION, SPRING_BEZIER, reduceMotion } from '../motion/motion';

const PRESSED_ALPHA = 0.55;
/** Finger travel (dip) after which the touch is a scroll or drag, not a press. */
const SLOP = 10;

let last: { view: WeakRef<View>; at: number } | undefined;

/** The card or picture (class `zooms`) the last press was in, for the page it opens to grow out of. Asked again on the way back. */
export function pressedCard(): (() => UIView | null) | undefined {
  let v = last && Date.now() - last.at < 300 ? last.view.deref() : undefined;
  while (v && !v.cssClasses.has('zooms')) v = v.parent as View | undefined;
  if (!v) return undefined;
  const card = new WeakRef(v);
  return () => { const n = card.deref()?.nativeViewProtected as UIView | undefined; return n?.window ? n : null; };
}

/** Respond on touch-down: dim the row at once, ease back on release. Observes only; never consumes the touch. */
@Directive({ selector: '[purePressable]', standalone: true })
export class PressableDirective implements OnInit, OnDestroy {
  private readonly view = inject<ElementRef<View>>(ElementRef).nativeElement;
  private x = 0;
  private y = 0;
  private down = false;
  private restore?: { cancel(): void };

  private readonly onTouch = (e: TouchGestureEventData) => {
    const v = this.view;
    if (e.action === 'down') {
      this.down = true;
      this.x = e.getX();
      this.y = e.getY();
      this.dim();
    } else if (this.down && (e.action === 'up' || e.action === 'cancel' || (e.action === 'move' && Math.hypot(e.getX() - this.x, e.getY() - this.y) > SLOP))) {
      this.release();
    }
  };

  private dim(): void {
    this.down = true;
    last = { view: new WeakRef(this.view), at: Date.now() };
    this.restore?.cancel(); // a re-press mid-restore dims at once instead of fading on to 1
    this.view.opacity = PRESSED_ALPHA;
  }

  private release(): void {
    const v = this.view;
    this.down = false;
    last = { view: new WeakRef(v), at: Date.now() };
    if (reduceMotion()) { v.opacity = 1; return; }
    const a = v.animate({ opacity: 1, duration: FADE_DURATION * 1000, curve: CoreTypes.AnimationCurve.cubicBezier(...SPRING_BEZIER) });
    this.restore = a;
    void a.catch(() => { if (!this.down) v.opacity = 1; });
  }

  // A button is never given a 'touch' listener: NativeScript's recognizer hands the touches to the view a second
  // time, and on some pages one press then ran the button's tap twice. Its own control events say the same.
  private control?: PressTarget;

  private hover?: { recognizer: UIGestureRecognizer; target: NSObject };
  private readonly attach = () => {
    const native = this.view.nativeViewProtected as UIView | undefined;
    if (!native || this.hover) return;
    this.hover = hoverTint(this.view, native);
    if (this.view instanceof Button) {
      const target = PressTarget.new() as PressTarget;
      target.press = (down) => (down ? this.dim() : this.release());
      // Down and back in; then out, lifted or taken over by a scroll.
      (native as UIControl).addTargetActionForControlEvents(target, 'down', UIControlEvents.TouchDown | UIControlEvents.TouchDragEnter);
      (native as UIControl).addTargetActionForControlEvents(target, 'up', UIControlEvents.TouchDragExit | UIControlEvents.TouchUpInside | UIControlEvents.TouchUpOutside | UIControlEvents.TouchCancel);
      this.control = target;
    }
  };

  ngOnInit(): void {
    if (!(this.view instanceof Button)) this.view.on('touch', this.onTouch as never);
    this.view.on('loaded', this.attach);
    // A view made inside a page already on screen was loaded before this ran.
    if (this.view.isLoaded) this.attach();
  }
  ngOnDestroy(): void {
    this.view.off('touch', this.onTouch as never);
    this.view.off('loaded', this.attach);
  }
}

@NativeClass()
class PressTarget extends NSObject {
  static ObjCExposedMethods = { down: { returns: interop.types.void, params: [] }, up: { returns: interop.types.void, params: [] } };
  press: (down: boolean) => void;
  down(): void { this.press?.(true); }
  up(): void { this.press?.(false); }
}

/** A pointer (iPad trackpad, Mac) tints what it rests on; `.hover` styles it. Keep the result as long as the view. */
export function hoverTint(view: View, native: UIView): { recognizer: UIGestureRecognizer; target: NSObject } {
  const target = HoverTarget.new() as HoverTarget;
  target.view = new WeakRef(view);
  const recognizer = UIHoverGestureRecognizer.alloc().initWithTargetAction(target, 'onHover');
  native.addGestureRecognizer(recognizer);
  return { recognizer, target };
}

@NativeClass()
class HoverTarget extends NSObject {
  static ObjCExposedMethods = { onHover: { returns: interop.types.void, params: [UIGestureRecognizer] } };
  view: WeakRef<View>;
  onHover(g: UIGestureRecognizer): void {
    const v = this.view?.deref();
    if (!v) return;
    if (g.state === UIGestureRecognizerState.Began) v.cssClasses.add('hover');
    else if (g.state === UIGestureRecognizerState.Ended || g.state === UIGestureRecognizerState.Cancelled) v.cssClasses.delete('hover');
    else return;
    v._onCssStateChange();
  }
}

/**
 * Cross-fade a list in: when `pureFadeIn` changes (a segment switch), or once on creation with `fadeOnInit` (a list that
 * only exists after its rows are set). Reduce Motion: no fade, the content just swaps.
 */
@Directive({ selector: '[pureFadeIn]', standalone: true })
export class FadeInDirective implements OnChanges, OnInit {
  @Input() pureFadeIn: unknown;
  @Input() fadeOnInit = false;
  private readonly view = inject<ElementRef<View>>(ElementRef).nativeElement;

  ngOnInit(): void { if (this.fadeOnInit) this.fade(); }
  ngOnChanges(c: SimpleChanges): void { if (c['pureFadeIn'] && !c['pureFadeIn'].firstChange) this.swap(); }

  /** The old content dissolves into the new, with no empty moment between: Core Animation keeps the old picture until the change is drawn. */
  private swap(): void {
    const layer = (this.view.nativeViewProtected as UIView | undefined)?.layer;
    if (!layer) return this.fade();
    if (reduceMotion()) return;
    const fade = CATransition.animation() as CATransition;
    fade.type = kCATransitionFade;
    fade.duration = FADE_DURATION;
    layer.addAnimationForKey(fade, 'pureFade');
  }

  private fade(): void {
    if (reduceMotion()) return;
    const v = this.view;
    v.opacity = 0;
    void v.animate({ opacity: 1, duration: FADE_DURATION * 1000, curve: CoreTypes.AnimationCurve.cubicBezier(...SPRING_BEZIER) }).catch(() => { v.opacity = 1; });
  }
}
