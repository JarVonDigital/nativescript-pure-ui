import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  project,
  EXIT_CURVE, EXIT_DURATION, FADE_DURATION, FLYOUT_EXIT_DURATION, FLYOUT_SPRING_DURATION, POP_DAMPING_RATIO, POP_DURATION,
  POP_FROM_SCALE, SPRING_BEZIER, SPRING_DAMPING_RATIO, SPRING_DURATION, STAGGER_MAX_MS, dampingRatioOf, foldOffset, motionFor,
  reduceMotion, springParameters, staggerDelay,
} from './motion.ts';

test('durations stay short and ordered: exits < flyout settle < page spring', () => {
  for (const d of [SPRING_DURATION, FLYOUT_SPRING_DURATION, FLYOUT_EXIT_DURATION, EXIT_DURATION, FADE_DURATION, POP_DURATION]) {
    assert.ok(d > 0.1 && d <= 0.5, `duration ${d}s outside 0.1-0.5s`);
  }
  assert.ok(FLYOUT_EXIT_DURATION < FLYOUT_SPRING_DURATION);
  assert.ok(FLYOUT_SPRING_DURATION < SPRING_DURATION);
  assert.ok(EXIT_DURATION < SPRING_DURATION);
  assert.equal(EXIT_CURVE.length, 4);
});

test('navigation springs never overshoot; pops overshoot only slightly', () => {
  assert.equal(SPRING_DAMPING_RATIO, 1);
  assert.ok(POP_DAMPING_RATIO >= 0.7 && POP_DAMPING_RATIO < 1);
  // Peak overshoot of an under-damped spring: exp(-z pi / sqrt(1 - z^2)). Keep the pop under 3%.
  const overshoot = Math.exp((-POP_DAMPING_RATIO * Math.PI) / Math.sqrt(1 - POP_DAMPING_RATIO ** 2));
  assert.ok(overshoot < 0.03, `pop overshoot ${overshoot}`);
  assert.ok(POP_FROM_SCALE >= 0.5 && POP_FROM_SCALE < 1);
});

test('springParameters matches the UIKit duration-based spring and round-trips the damping ratio', () => {
  const p = springParameters(0.42);
  const w = (2 * Math.PI) / 0.42;
  assert.equal(p.mass, 1);
  assert.ok(Math.abs(p.stiffness - w * w) < 1e-9);
  assert.ok(Math.abs(p.damping - 2 * w) < 1e-9);
  assert.ok(Math.abs(dampingRatioOf(p.stiffness, p.damping) - 1) < 1e-9);
  const pop = springParameters(POP_DURATION, POP_DAMPING_RATIO);
  assert.ok(Math.abs(dampingRatioOf(pop.stiffness, pop.damping) - POP_DAMPING_RATIO) < 1e-9);
  assert.throws(() => springParameters(0), RangeError);
  assert.throws(() => springParameters(Number.NaN), RangeError);
});

/** Cubic-bezier easing y(x), solved by bisection on x(t). */
function bezier([x1, y1, x2, y2]: [number, number, number, number], x: number): number {
  let lo = 0, hi = 1, t = 0.5;
  for (let i = 0; i < 60; i++) {
    t = (lo + hi) / 2;
    const bx = 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3;
    if (bx < x) lo = t; else hi = t;
  }
  return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
}

test('SPRING_BEZIER tracks the critically damped spring within 2%', () => {
  const w = (2 * Math.PI) / SPRING_DURATION;
  const spring = (t: number) => 1 - (1 + w * t) * Math.exp(-w * t);
  const end = spring(SPRING_DURATION);
  let worst = 0;
  for (let i = 0; i <= 100; i++) {
    const x = i / 100;
    worst = Math.max(worst, Math.abs(bezier(SPRING_BEZIER, x) - spring(x * SPRING_DURATION) / end));
  }
  assert.ok(worst < 0.02, `max deviation ${worst}`);
});

test('staggerDelay grows per item and is capped', () => {
  assert.equal(staggerDelay(0), 0);
  assert.ok(staggerDelay(1) > 0);
  assert.ok(staggerDelay(3) > staggerDelay(2));
  assert.equal(staggerDelay(1000), STAGGER_MAX_MS);
  assert.equal(staggerDelay(-4), 0);
  assert.equal(staggerDelay(2, 10, 15), 15);
});

test('Reduce Motion swaps movement for a short cross-fade and drops decorative pops', () => {
  for (const k of ['spring', 'flyout', 'exit', 'fade'] as const) {
    assert.deepEqual(motionFor(k, true), { seconds: FADE_DURATION, fade: true });
  }
  assert.deepEqual(motionFor('pop', true), { seconds: 0, fade: false });
  assert.deepEqual(motionFor('spring', false), { seconds: SPRING_DURATION, fade: false });
  assert.deepEqual(motionFor('flyout', false), { seconds: FLYOUT_SPRING_DURATION, fade: false });
  assert.deepEqual(motionFor('exit', false), { seconds: FLYOUT_EXIT_DURATION, fade: false });
  assert.deepEqual(motionFor('pop', false), { seconds: POP_DURATION, fade: false });
});

test('reduceMotion reads the iOS setting and is false where it does not exist', () => {
  const g = globalThis as { UIAccessibilityIsReduceMotionEnabled?: () => boolean };
  assert.equal(reduceMotion(), false);
  try {
    g.UIAccessibilityIsReduceMotionEnabled = () => true;
    assert.equal(reduceMotion(), true);
    g.UIAccessibilityIsReduceMotionEnabled = () => false;
    assert.equal(reduceMotion(), false);
  } finally {
    delete g.UIAccessibilityIsReduceMotionEnabled;
  }
});

test('foldOffset: the card rises 1:1 with the hinge, then hands over to the spring', () => {
  assert.deepEqual(foldOffset(0, 800), { offset: 800, past: false });
  assert.equal(foldOffset(0.3, 800).offset, 400);
  assert.deepEqual(foldOffset(0.6, 800), { offset: 0, past: true });
  assert.deepEqual(foldOffset(1, 800), { offset: 0, past: true });
  assert.equal(foldOffset(-1, 800).offset, 800);
});

test('project: a resting release stays put, a flick coasts about half its speed in points', () => {
  assert.equal(project(100, 0), 100);
  assert.ok(Math.abs(project(0, 1000) - 499) < 1e-6);
  assert.ok(Math.abs(project(0, -1000) + 499) < 1e-6);
  assert.ok(project(0, 1000, 0.99) < project(0, 1000));
});
