import { type View, isIOS } from '@nativescript/core';
import { reduceMotion } from './motion';

/**
 * Keeps one property of a view going back and forth, for the few things that show something is under way: typing dots,
 * the Ask card's sound wave, a recording. Still with Reduce Motion. Call it again with `on` false to stop.
 */
export function repeat(view: View | undefined, on: boolean, path: 'opacity' | 'transform.scale.y' | 'transform.translation.y', from: number, to: number, seconds: number, delay = 0): void {
  const layer = isIOS ? (view?.ios as UIView | undefined)?.layer : undefined;
  if (!layer) return;
  layer.removeAnimationForKey(path);
  if (!on || reduceMotion()) return;
  const move = CABasicAnimation.animationWithKeyPath(path) as CABasicAnimation;
  move.fromValue = from;
  move.toValue = to;
  move.duration = seconds;
  move.autoreverses = true;
  move.repeatCount = 1e6;
  move.timeOffset = delay;
  move.removedOnCompletion = false; // it goes on after the app comes back to the front
  move.timingFunction = CAMediaTimingFunction.functionWithName(kCAMediaTimingFunctionEaseInEaseOut);
  layer.addAnimationForKey(move, path);
}
