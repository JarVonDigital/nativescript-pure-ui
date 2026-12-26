/**
 * The named moves: each says one thing. Each is a Core Animation from a
 * starting state to where the view already is, so with Reduce Motion on doing nothing leaves the end state.
 */
import type { View } from '@nativescript/core';
import { SPRING_BEZIER, SPRING_DURATION, caSpring, reduceMotion, staggerDelay } from './motion.ts';

export const ARRIVE_RISE = 12;
export const ARRIVE_STEP_MS = 40;
export const CELEBRATE_SECONDS = 0.55;
/** A spring's bounce of 0.22 as a damping ratio. */
export const CELEBRATE_DAMPING = 0.78;
export const REFUSE_SECONDS = 0.4;
export const REVEAL_SECONDS = 0.38;
export const CONCEAL_SECONDS = 0.24;
const FLASH_SECONDS = 0.9;

/** Sideways positions (pt) of a "no": each swing smaller than the last, ending still. */
export const shakeOffsets = (reach = 9): number[] => [0, -reach, reach, (-reach * 2) / 3, (reach * 2) / 3, -reach / 3, reach / 3, 0];

export const arriveDelayMs = (index: number): number => staggerDelay(index, ARRIVE_STEP_MS);

const layerOf = (view?: View): CALayer | undefined => (view?.nativeViewProtected as UIView | undefined)?.layer;

function notify(kind: 'Success' | 'Error'): void {
  if (typeof UINotificationFeedbackGenerator !== 'undefined') UINotificationFeedbackGenerator.new().notificationOccurred(kind === 'Success' ? UINotificationFeedbackType.Success : UINotificationFeedbackType.Error);
}

function keyframes(layer: CALayer, keyPath: string, values: number[], seconds: number): void {
  const a = CAKeyframeAnimation.animationWithKeyPath(keyPath);
  a.values = NSArray.arrayWithArray(values) as any;
  a.duration = seconds;
  layer.addAnimationForKey(a, keyPath);
}

/** Rows rise and fade in, one after another. */
export function arrive(views: readonly View[]): void {
  if (reduceMotion()) return;
  views.forEach((view, i) => {
    const layer = layerOf(view);
    if (!layer) return;
    for (const [keyPath, from] of [['opacity', 0], ['transform.translation.y', ARRIVE_RISE]] as const) {
      const a = CABasicAnimation.animationWithKeyPath(keyPath);
      a.fromValue = from;
      a.duration = SPRING_DURATION;
      a.beginTime = CACurrentMediaTime() + arriveDelayMs(i) / 1000;
      a.fillMode = kCAFillModeBackwards;
      a.timingFunction = CAMediaTimingFunction.functionWithControlPoints(...SPRING_BEZIER);
      layer.addAnimationForKey(a, keyPath);
    }
  });
}

/** Done: a breath, and `flash` (the success tint) passes behind what is in it. Meant for a container, not a label. */
export function celebrate(view: View | undefined, flash?: UIColor): void {
  notify('Success');
  const layer = layerOf(view);
  if (!layer || reduceMotion()) return;
  const breath = caSpring('transform.scale', CELEBRATE_SECONDS, CELEBRATE_DAMPING);
  breath.fromValue = 0.97;
  breath.toValue = 1;
  layer.addAnimationForKey(breath, 'celebrate');
  if (!flash) return;
  const wash = CALayer.layer();
  wash.frame = layer.bounds;
  wash.cornerRadius = layer.cornerRadius;
  wash.backgroundColor = flash.CGColor;
  wash.opacity = 0;
  layer.insertSublayerAtIndex(wash, 0);
  const fade = CABasicAnimation.animationWithKeyPath('opacity');
  fade.fromValue = 1;
  fade.toValue = 0;
  fade.duration = FLASH_SECONDS;
  wash.addAnimationForKey(fade, 'wash');
  setTimeout(() => wash.removeFromSuperlayer(), FLASH_SECONDS * 1000);
}

/** No: a short shake, then still. */
export function refuse(view?: View): void {
  notify('Error');
  const layer = layerOf(view);
  if (layer && !reduceMotion()) keyframes(layer, 'transform.translation.x', shakeOffsets(), REFUSE_SECONDS);
}

/** Look here: one pulse. */
export function notice(view: View): void {
  const layer = layerOf(view);
  if (layer && !reduceMotion()) keyframes(layer, 'transform.scale', [1, 1.04, 1], SPRING_DURATION);
}

/** A tucked-away part opens downward and fades in. Call once it is in the page. */
export function reveal(view: View): void {
  if (reduceMotion()) return;
  view.opacity = 0;
  // Its full height is known after layout.
  setTimeout(() => {
    const native = view.nativeViewProtected as UIView | undefined;
    const height = native?.bounds.size.height;
    if (!height) return void (view.opacity = 1);
    const done = () => { view.height = 'auto'; view.opacity = 1; };
    view.height = 0;
    void view.animate({ opacity: 1, height, duration: REVEAL_SECONDS * 1000, curve: 'easeOut' }).then(done, done);
  });
}

/** Closes, then calls `then` (which removes or collapses it). */
export function conceal(view: View, then: () => void): void {
  if (reduceMotion()) return then();
  void view.animate({ opacity: 0, height: 0, duration: CONCEAL_SECONDS * 1000, curve: 'easeIn' }).then(then, then);
}
