/**
 * One motion vocabulary for the whole app, so pieces that move together (the sidebar, the re-hosted content clip,
 * a card sliding in, a floating control appearing) follow the same curves and land together.
 *
 *  - Spring: everything that arrives or settles (push/pop, page turns, split open/close, card slide-in, restore,
 *    reorder). UIKit's duration-based spring with a damping ratio of 1 (no overshoot), handed the finger's velocity
 *    when there is one. Core Animation springs use the equivalent stiffness/damping (caSpring / springParameters).
 *  - Pop: small controls appearing (floating pills). A slightly under-damped spring: a hint of life, no wobble.
 *  - Exit: things leaving the screen without a finger (a card sliding away) accelerate out on one ease-in curve.
 *  - Fade: cross-fades (a page appearing, and every slide when Reduce Motion is on).
 *
 * Do not use NativeScript's `curve: 'spring'`: @nativescript/core 9.1 runs it as a UIView spring with damping 0.2,
 * a pronounced wobble. Use SPRING_BEZIER for NativeScript `view.animate()` instead, or the native helpers here.
 *
 * Pure values plus native helpers that only touch iOS globals when called, so `node --test` can import this file.
 */

/** Duration (s) of the shared spring (UIView/UIViewPropertyAnimator duration-based spring, damping ratio 1). */
export const SPRING_DURATION = 0.42;
export const SPRING_DAMPING_RATIO = 1;

/** Reference cards and their adjacent pane settle more quickly than full-page navigation. */
export const FLYOUT_SPRING_DURATION = 0.30;
export const FLYOUT_EXIT_DURATION = 0.18;

/** Ease-in exit used by every slide-out (seconds, cubic-bezier control points). */
export const EXIT_DURATION = 0.26;
/** Shortest a card's flick-dismiss exit runs (s), however fast the flick. */
export const EXIT_MIN_DURATION = 0.12;
export const EXIT_CURVE: [number, number, number, number] = [0.4, 0, 1, 1];

/** Cross-fade (s): a freshly rendered page fading in, and the Reduce Motion replacement for slides. */
export const FADE_DURATION = 0.22;

/** Small controls popping in: under-damped just enough to read as springy (about 2% overshoot). */
export const POP_DURATION = 0.38;
export const POP_DAMPING_RATIO = 0.78;
/** Scale a popping control starts from (a subtle grow, not a zoom). */
export const POP_FROM_SCALE = 0.6;

/**
 * Cubic-bezier that tracks the shared critically damped spring started from rest (soft start, long soft landing),
 * within 2% over its duration (see motion.test.ts). For NativeScript `view.animate()` where a native spring is not
 * available: `curve: CoreTypes.AnimationCurve.cubicBezier(...SPRING_BEZIER)`.
 */
export const SPRING_BEZIER: [number, number, number, number] = [0.25, 0.2, 0.2, 0.95];

/** Staggered entrances (grids): per-item delay and the cap that keeps the last item from arriving late. */
/** UIScrollView's normal deceleration rate: what a flick would coast to (Apple, "Designing Fluid Interfaces"). */
export const DECELERATION_RATE = 0.998;

/** Where a release at `position` with `velocity` (pt/s) would come to rest; pick snap targets from this, not the release point. */
export function project(position: number, velocity: number, rate = DECELERATION_RATE): number {
  return position + (velocity / 1000) * rate / (1 - rate);
}

export const STAGGER_STEP_MS = 18;
export const STAGGER_MAX_MS = 240;

/** How long a push waits for its content to render before sliding in anyway (ms). */
export const PUSH_WAIT_MS = 350;

/**
 * Core Animation spring parameters equivalent to UIKit's duration-based spring: a duration d and damping ratio z map
 * to stiffness (2 pi / d)^2 and damping 4 pi z / d (mass 1).
 */
export function springParameters(duration: number, dampingRatio = SPRING_DAMPING_RATIO): { mass: number; stiffness: number; damping: number } {
  if (!(duration > 0)) throw new RangeError(`spring duration must be positive, got ${duration}`);
  const w = (2 * Math.PI) / duration;
  return { mass: 1, stiffness: w * w, damping: 2 * dampingRatio * w };
}

/** Damping ratio of a mass-1 spring with the given stiffness/damping (1 = critically damped, < 1 overshoots). */
export function dampingRatioOf(stiffness: number, damping: number): number {
  return damping / (2 * Math.sqrt(stiffness));
}

/** Delay (ms) of item `index` in a staggered entrance, capped so long grids still finish promptly. */
export function staggerDelay(index: number, step = STAGGER_STEP_MS, max = STAGGER_MAX_MS): number {
  return Math.min(max, Math.max(0, Math.floor(index)) * step);
}

/**
 * How a movement should run given the Reduce Motion setting: the full spring, or a short cross-fade instead
 * (Apple HIG: replace sliding/zooming with dissolves). `seconds` 0 means "no animation at all".
 */
export function motionFor(kind: 'spring' | 'flyout' | 'exit' | 'pop' | 'fade', reduced: boolean): { seconds: number; fade: boolean } {
  if (reduced) return kind === 'pop' ? { seconds: 0, fade: false } : { seconds: FADE_DURATION, fade: true };
  switch (kind) {
    case 'spring': return { seconds: SPRING_DURATION, fade: false };
    case 'flyout': return { seconds: FLYOUT_SPRING_DURATION, fade: false };
    case 'exit': return { seconds: FLYOUT_EXIT_DURATION, fade: false };
    case 'pop': return { seconds: POP_DURATION, fade: false };
    case 'fade': return { seconds: FADE_DURATION, fade: true };
  }
}

/** iOS Reduce Motion (false off iOS and under node). */
export function reduceMotion(): boolean {
  const fn = (globalThis as { UIAccessibilityIsReduceMotionEnabled?: () => boolean }).UIAccessibilityIsReduceMotionEnabled;
  return typeof fn === 'function' && !!fn();
}

/** A CASpringAnimation on the shared curve; settlingDuration then matches the UIKit animation. */
export function caSpring(keyPath: string, duration = SPRING_DURATION, dampingRatio = SPRING_DAMPING_RATIO, initialVelocity = 0): CASpringAnimation {
  const sp = CASpringAnimation.animationWithKeyPath(keyPath);
  const p = springParameters(duration, dampingRatio);
  sp.mass = p.mass;
  sp.stiffness = p.stiffness;
  sp.damping = p.damping;
  sp.initialVelocity = initialVelocity;
  sp.duration = sp.settlingDuration;
  return sp;
}

/** The exit curve as a Core Animation timing function. */
export function exitTiming(): CAMediaTimingFunction {
  const [a, b, c, d] = EXIT_CURVE;
  return CAMediaTimingFunction.functionWithControlPoints(a, b, c, d);
}

/** Unfolding the Duo: the flyout tracks the hinge until this fraction of the opening, then springs the rest of the way. */
export const FOLD_SPRING_THRESHOLD = 0.6;

/**
 * Pure: vertical offset (pt) of a flyout while the device unfolds. `progress` is 0 (closed) .. 1 (open); the card
 * rises 1:1 with the hinge until `threshold`, where it is at rest (0) and the spring takes over (`past` = true).
 */
export function foldOffset(progress: number, travel: number, threshold = FOLD_SPRING_THRESHOLD): { offset: number; past: boolean } {
  const p = Math.min(1, Math.max(0, progress));
  if (p >= threshold) return { offset: 0, past: true };
  return { offset: travel * (1 - p / threshold), past: false };
}

/** UIKit split column animation (ms): no completion we can observe from here, so dependents wait this long. */
export const SPLIT_SETTLE_MS = 750;
