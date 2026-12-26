// A finger, wheel or trackpad on something that moves one step at a time. The view moves natively: no change detection
// while the finger is down.
import type { View } from '@nativescript/core';
import { PULL, letGo, newPush, pullSpeed, pulled } from '../look/pull';

export type Step = -1 | 0 | 1;

export interface Deck {
  axis(): 'x' | 'y';
  /** What the pull is measured against, in points. */
  size(): number;
  can(by: 1 | -1): boolean;
  /** A new pull begins: stop where it is, and say how far from its place that is. */
  grab(): number;
  /** Show the pull, with no timing. */
  move(shown: number): void;
  /** Let go: move one step, or back. */
  end(by: Step): void;
}

@NativeClass()
class PanTarget extends NSObject implements UIGestureRecognizerDelegate {
  static ObjCProtocols = [UIGestureRecognizerDelegate];
  static ObjCExposedMethods = { panned: { returns: interop.types.void, params: [UIPanGestureRecognizer] } };
  owner: DeckPan;
  panned(g: UIPanGestureRecognizer): void { this.owner.panned(g); }
  gestureRecognizerShouldBegin(g: UIGestureRecognizer): boolean { return this.owner.begins(g as UIPanGestureRecognizer); }
  gestureRecognizerShouldReceiveTouch(_: UIGestureRecognizer, touch: UITouch): boolean { return this.owner.touched(touch); }
  // The pages around wait until this one has said no.
  gestureRecognizerShouldBeRequiredToFailByGestureRecognizer(g: UIGestureRecognizer, other: UIGestureRecognizer): boolean {
    return other instanceof UIPanGestureRecognizer && other.view !== g.view && g.view.isDescendantOfView(other.view);
  }
}

export class DeckPan {
  private readonly target = PanTarget.new() as PanTarget;
  private readonly recognizer: UIPanGestureRecognizer;
  private readonly native: UIView;
  private down?: { x: number; y: number };
  private dragging = false;
  private scrolled = 0;
  private base = 0;
  private path: { at: number; raw: number }[] = [];
  private wheel?: { sum: number; way: number; done: number; last: number; softest: number };
  private rest?: ReturnType<typeof setTimeout>;

  constructor(view: View, private readonly deck: Deck) {
    this.native = view.nativeViewProtected as UIView;
    this.target.owner = this;
    this.recognizer = UIPanGestureRecognizer.alloc().initWithTargetAction(this.target, 'panned');
    this.recognizer.delegate = this.target;
    this.recognizer.allowedScrollTypesMask = UIScrollTypeMask.All;
    this.native.addGestureRecognizer(this.recognizer);
  }

  destroy(): void {
    clearTimeout(this.rest);
    this.native.removeGestureRecognizer(this.recognizer);
  }

  touched(touch: UITouch): boolean {
    // A finger on a field is for its words.
    if (touch.view instanceof UITextView || touch.view instanceof UITextField) return false;
    const at = touch.locationInView(null);
    this.down = { x: at.x, y: at.y };
    return true;
  }

  begins(g: UIPanGestureRecognizer): boolean {
    const v = g.velocityInView(this.native), t = g.translationInView(this.native);
    const x = v.x || t.x, y = v.y || t.y, axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
    // One item has nowhere to go, so the page keeps every move.
    if (axis !== this.deck.axis() || !(this.deck.can(1) || this.deck.can(-1))) return false;
    const by = (axis === 'x' ? x : y) < 0 ? 1 : -1;
    // At its end, the page around takes the move if it can.
    return this.deck.can(by) || axis === 'x' || !this.pageCan(by);
  }

  /** True when a page around it can still scroll that way. */
  private pageCan(by: 1 | -1): boolean {
    for (let v = this.native.superview; v; v = v.superview) {
      if (!(v instanceof UIScrollView)) continue;
      const y = v.contentOffset.y;
      if (by < 0 ? y > 0 : y + v.bounds.size.height < v.contentSize.height - 1) return true;
    }
    return false;
  }

  panned(g: UIPanGestureRecognizer): void {
    const axis = this.deck.axis(), state = g.state;
    if (state === UIGestureRecognizerState.Began) this.dragging = g.numberOfTouches > 0;
    if (!this.dragging) return this.spun(g);
    const at = g.locationInView(null), down = this.down ?? at;
    const raw = axis === 'x' ? at.x - down.x : at.y - down.y, now = Date.now();
    if (state === UIGestureRecognizerState.Began) { this.base = this.deck.grab(); this.path = []; }
    if (state === UIGestureRecognizerState.Began || state === UIGestureRecognizerState.Changed) {
      // The last touch gone, the location is no longer the finger's.
      if (!g.numberOfTouches) return;
      this.deck.move(this.base + this.shown(raw));
      this.path.push({ at: now, raw });
      return;
    }
    this.dragging = false;
    const last = this.path.at(-1)?.raw ?? 0;
    this.deck.end(state === UIGestureRecognizerState.Ended ? letGo(last, pullSpeed(this.path, now), this.deck.size()) : 0);
  }

  private shown(raw: number): number {
    return pulled(raw, this.deck.size(), raw !== 0 && !this.deck.can(raw < 0 ? 1 : -1));
  }

  /** One step for each push of a wheel or trackpad; the glide after it does nothing. */
  private spun(g: UIPanGestureRecognizer): void {
    const t = g.translationInView(this.native), at = this.deck.axis() === 'x' ? t.x : t.y, now = Date.now();
    // The translation runs from the gesture's start: its last event repeats it, after a rest too.
    if (g.state === UIGestureRecognizerState.Began) this.scrolled = 0;
    const turn = at - this.scrolled;
    this.scrolled = at;
    if (!turn) return;
    const old = this.wheel;
    if (old?.done && now - old.done > PULL.wheelAgain && newPush(turn, old.way, old.softest, now - old.last)) this.wheel = undefined;
    if (!this.wheel) this.base = this.deck.grab();
    const w = this.wheel ??= { sum: 0, way: 0, done: 0, last: 0, softest: Infinity };
    w.last = now;
    clearTimeout(this.rest);
    this.rest = setTimeout(() => {
      if (!w.done) this.deck.end(0);
      this.wheel = undefined;
    }, PULL.wheelRest);
    if (w.done) { w.softest = Math.min(w.softest, Math.abs(turn)); return; }
    w.sum += turn;
    if (Math.abs(w.sum) > Math.min(PULL.wheel, this.deck.size() * PULL.wheelPast)) {
      w.done = now;
      w.way = Math.sign(w.sum);
      this.deck.end(w.sum < 0 ? 1 : -1);
    } else this.deck.move(this.base + this.shown(w.sum));
  }
}
