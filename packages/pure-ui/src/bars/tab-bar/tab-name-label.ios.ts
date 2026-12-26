// Shows a tab's name in a small glass label while the finger rests on or drags across an icon-only tab bar.
import { barSlotAt, barSlotLabelFrame, verticalBarFrame } from '../common/geometry.ts';
import type { Rect } from '../common/types.ts';

@NativeClass()
class PressTarget extends NSObject implements UIGestureRecognizerDelegate {
  static ObjCProtocols = [UIGestureRecognizerDelegate];
  static ObjCExposedMethods = { onPress: { returns: interop.types.void, params: [UIGestureRecognizer] } };
  handler: ((g: UIGestureRecognizer) => void) | null;
  tabBar: UITabBar | null;
  onPress(g: UIGestureRecognizer): void { this.handler?.(g); }
  gestureRecognizerShouldReceiveTouch(_g: UIGestureRecognizer, touch: UITouch): boolean {
    const tb = this.tabBar;
    return !!tb?.window && !tb.hidden && CGRectContainsPoint(tb.bounds, touch.locationInView(tb));
  }
  // The bar's own drag-to-select gesture keeps working underneath.
  gestureRecognizerShouldRecognizeSimultaneouslyWithGestureRecognizer(): boolean { return true; }
}

export class TabNameLabel {
  private target: PressTarget;
  private press: UILongPressGestureRecognizer;
  private pill: UIVisualEffectView | null = null;
  private label: UILabel | null = null;
  /** Read once per press: the glass bar grows while a finger is on it. */
  private bar: Rect | null = null;

  constructor(private controller: UITabBarController, private barFrame: () => Rect | null, private names: () => string[]) {
    this.target = PressTarget.new() as PressTarget;
    this.target.handler = (g) => this.onPress(g);
    this.target.tabBar = controller.tabBar;
    this.press = UILongPressGestureRecognizer.alloc().initWithTargetAction(this.target, 'onPress');
    this.press.minimumPressDuration = 0.2; // longer than a tap
    this.press.allowableMovement = Number.MAX_SAFE_INTEGER; // a drag that starts at once counts too
    this.press.cancelsTouchesInView = false;
    this.press.delegate = this.target;
    // Not on the tab bar: UIKit hosts iPhone Duo's vertical bar outside it.
    controller.view.addGestureRecognizer(this.press);
  }

  dispose(): void {
    this.hide();
    this.press.view?.removeGestureRecognizer(this.press);
    this.target.handler = null;
    this.target.tabBar = null;
  }

  private onPress(g: UIGestureRecognizer): void {
    const tabBar = this.controller.tabBar, window = tabBar.window, names = this.names();
    const began = g.state === UIGestureRecognizerState.Began;
    if (!window || !(began || g.state === UIGestureRecognizerState.Changed)) { this.hide(); return; }
    const p = g.locationInView(window);
    if (began) this.bar = this.barFrame() ?? this.verticalBarAt(window, p);
    // With a "More" tab the slots no longer match the names.
    if (!this.bar || !names.length || tabBar.items?.count !== names.length) { this.hide(); return; }
    const rtl = tabBar.effectiveUserInterfaceLayoutDirection === UIUserInterfaceLayoutDirection.RightToLeft;
    this.show(window, this.bar, barSlotAt(this.bar, p, names.length, rtl), names, rtl);
  }

  /** The vertical tab capsule under `p`; null for the toolbar buttons that share its column. */
  private verticalBarAt(window: UIWindow, p: CGPoint): Rect | null {
    const { width, height } = window.bounds.size;
    const last = verticalBarFrame({ x: 0, y: 0, width, height }, window.safeAreaInsets);
    const column = this.controller.tabBar.bounds.size.width;
    for (let v = window.hitTestWithEvent(p, null); v; v = v.superview) {
      const r = v.convertRectToView(v.bounds, null);
      if (r.size.width > column) return null;
      if (CGRectContainsPoint(r, p) && CGRectContainsPoint(r, CGPointMake(last.x + last.width / 2, last.y + last.height / 2)) && r.size.height > r.size.width * 1.5) {
        return { x: r.origin.x, y: r.origin.y, width: r.size.width, height: r.size.height };
      }
    }
    return null;
  }

  private show(window: UIWindow, bar: Rect, slot: number, names: string[], rtl: boolean): void {
    if (!this.pill) {
      this.pill = UIVisualEffectView.alloc().initWithEffect(UIGlassEffect.effectWithStyle(UIGlassEffectStyle.Regular));
      this.pill.cornerConfiguration = UICornerConfiguration.capsuleConfiguration();
      this.pill.userInteractionEnabled = false;
      this.pill.accessibilityElementsHidden = true; // the tabs carry their names themselves
      this.label = UILabel.new();
      this.pill.contentView.addSubview(this.label);
    }
    const label = this.label!;
    label.font = UIFont.preferredFontForTextStyle(UIFontTextStyleSubheadline);
    label.text = names[slot];
    const text = label.sizeThatFits(window.bounds.size);
    const size = { width: Math.ceil(text.width) + 28, height: Math.ceil(text.height) + 14 };
    const w = window.bounds.size;
    const f = barSlotLabelFrame({ x: 0, y: 0, width: w.width, height: w.height }, bar, slot, names.length, size, rtl);
    this.pill.frame = CGRectMake(f.x, f.y, f.width, f.height);
    label.frame = CGRectMake(14, 7, size.width - 28, size.height - 14);
    window.addSubview(this.pill);
  }

  private hide(): void { this.pill?.removeFromSuperview(); }
}
