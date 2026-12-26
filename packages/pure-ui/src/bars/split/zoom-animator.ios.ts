// A zoom transition drawn inside the navigation controller's own transition container.
// UIKit's zoom (preferredTransition = .zoom) renders outside an expanded iOS 26 split view's floating sidebar, so in
// that column nothing is visible. This animator reproduces it in place: the source view's rounded rect grows into
// the pushed page (revealing it) and, on pop, shrinks back into the source view, which is asked for again then.

/** Matches the app's SPRING_DURATION (packages/pure-ui/src/motion/motion.ts): critically damped, no overshoot. */
const DURATION = 0.42;
const DAMPING = 1;
const SPRING_OPTIONS = UIViewAnimationOptions.CurveEaseInOut | UIViewAnimationOptions.BeginFromCurrentState | UIViewAnimationOptions.AllowUserInteraction;
/** Push: the page's content fades in once the shape has grown this far (fraction of the duration). */
const CONTENT_IN_DELAY = 0.18;

@NativeClass()
export class ZoomAnimator extends NSObject implements UIViewControllerAnimatedTransitioning {
  static ObjCProtocols = [UIViewControllerAnimatedTransitioning];
  private push = true;
  private source: () => UIView | null = () => null;
  private background: UIColor | null = null;
  private fromVC: UIViewController | null = null;
  private toVC: UIViewController | null = null;

  /** The controllers come from the navigation delegate: the context's key constants do not resolve here. */
  static create(push: boolean, fromVC: UIViewController, toVC: UIViewController, source: () => UIView | null, background: UIColor | null): ZoomAnimator {
    const a = ZoomAnimator.new() as ZoomAnimator;
    a.push = push;
    a.fromVC = fromVC;
    a.toVC = toVC;
    a.source = source;
    a.background = background;
    return a;
  }

  transitionDuration(_ctx: UIViewControllerContextTransitioning): number {
    return DURATION;
  }

  animateTransition(ctx: UIViewControllerContextTransitioning): void {
    try { this.run(ctx); } catch (e) {
      console.error('ZoomAnimator failed', e);
      ctx.completeTransition(!ctx.transitionWasCancelled);
    }
  }

  private run(ctx: UIViewControllerContextTransitioning): void {
    const container = ctx.containerView;
    const fromVC = this.fromVC!, toVC = this.toVC!;
    const fromView = fromVC.view, toView = toVC.view;
    const pageFrame = this.push ? ctx.finalFrameForViewController(toVC) : ctx.initialFrameForViewController(fromVC);
    if (this.push) container.addSubview(toView); else container.insertSubviewBelowSubview(toView, fromView);
    toView.frame = ctx.finalFrameForViewController(toVC);
    toView.layoutIfNeeded();

    let source: UIView | null = null;
    try { source = this.source(); } catch { source = null; }
    const sourceRect = source?.window ? source.convertRectToView(source.bounds, container) : null;
    if (UIAccessibilityIsReduceMotionEnabled() || !source || !sourceRect || sourceRect.size.width <= 0) { this.crossfade(ctx, fromView, toView); return; }
    const radius = source.layer.cornerRadius || 12;
    const page = this.push ? toView : fromView;

    // The growing shape: a clipping view carrying the page colour, with the page inside it at its real place.
    const shape = UIView.alloc().initWithFrame(this.push ? sourceRect : pageFrame);
    shape.clipsToBounds = true;
    shape.layer.cornerRadius = this.push ? radius : 0;
    shape.layer.cornerCurve = kCACornerCurveContinuous;
    shape.backgroundColor = this.background ?? page.backgroundColor ?? source.backgroundColor;
    container.addSubview(shape);
    const place = (outer: CGRect) => CGRectMake(pageFrame.origin.x - outer.origin.x, pageFrame.origin.y - outer.origin.y, pageFrame.size.width, pageFrame.size.height);
    page.removeFromSuperview();
    shape.addSubview(page);
    page.frame = place(shape.frame);
    source.alpha = 0;
    const behind = this.push ? fromView : toView;

    const restore = (finished: boolean) => {
      const cancelled = ctx.transitionWasCancelled;
      page.removeFromSuperview();
      page.frame = pageFrame;
      page.alpha = 1;
      if (this.push ? !cancelled : cancelled) container.addSubview(page);
      shape.removeFromSuperview();
      behind.transform = CGAffineTransformIdentity;
      behind.alpha = 1;
      source!.alpha = 1;
      ctx.completeTransition(finished && !cancelled);
    };

    if (this.push) {
      page.alpha = 0;
      UIView.animateWithDurationDelayUsingSpringWithDampingInitialSpringVelocityOptionsAnimationsCompletion(
        DURATION, 0, DAMPING, 0, SPRING_OPTIONS, () => {
          shape.frame = pageFrame;
          shape.layer.cornerRadius = 0;
          page.frame = place(pageFrame);
          behind.transform = CGAffineTransformMakeScale(0.96, 0.96);
          behind.alpha = 0.6;
        }, restore);
      UIView.animateWithDurationDelayOptionsAnimationsCompletion(DURATION * (1 - CONTENT_IN_DELAY), DURATION * CONTENT_IN_DELAY,
        UIViewAnimationOptions.CurveEaseOut, () => { page.alpha = 1; }, null);
    } else {
      behind.transform = CGAffineTransformMakeScale(0.96, 0.96);
      behind.alpha = 0.6;
      UIView.animateWithDurationDelayOptionsAnimationsCompletion(DURATION * 0.35, 0, UIViewAnimationOptions.CurveEaseIn, () => { page.alpha = 0; }, null);
      UIView.animateWithDurationDelayUsingSpringWithDampingInitialSpringVelocityOptionsAnimationsCompletion(
        DURATION, 0, DAMPING, 0, SPRING_OPTIONS, () => {
          shape.frame = sourceRect;
          shape.layer.cornerRadius = radius;
          page.frame = place(sourceRect);
          behind.transform = CGAffineTransformIdentity;
          behind.alpha = 1;
        }, restore);
    }
  }

  /** No visible source (scrolled away, unloaded): a plain cross-fade. */
  private crossfade(ctx: UIViewControllerContextTransitioning, fromView: UIView, toView: UIView): void {
    toView.alpha = 0;
    UIView.animateWithDurationAnimationsCompletion(DURATION * 0.6, () => { toView.alpha = 1; fromView.alpha = this.push ? 1 : 0; }, (finished) => {
      fromView.alpha = 1;
      toView.alpha = 1;
      ctx.completeTransition(finished && !ctx.transitionWasCancelled);
    });
  }
}
