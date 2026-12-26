import { Injectable, Injector, NgZone, afterNextRender, inject } from '@angular/core';
import { Curve, MOVE } from '../src/look';

/** Marks the animations made here, so `stop` leaves CSS transitions and keyframes alone. */
const OWN = 'pure';

/**
 * The parts' motion, on the Web Animations API. People who ask for reduced motion get the end state at once, and a new
 * move starts from where the last one is on screen.
 */
@Injectable({ providedIn: 'root' })
export class PureMotion {
  private readonly zone = inject(NgZone);
  private readonly injector = inject(Injector);

  get reduced(): boolean {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Runs once the next change to the page is on screen. */
  afterRender(action: () => void): void {
    afterNextRender({ read: action }, { injector: this.injector });
  }

  /** For pointer callbacks that change data. */
  inApp(action: () => void): void {
    this.zone.run(action);
  }

  /** Comes into place from `y` px away. Leaves no styles behind. */
  from(el: Element, { y, opacity }: { y: number; opacity: number }, seconds: number): void {
    if (this.reduced) return;
    el.animate([{ translate: `0px ${y}px`, opacity, offset: 0 }], { duration: seconds * 1000, easing: easing(MOVE.panel.curve), id: OWN });
  }

  /** Glides from how it looks now to these styles, which then stay. */
  to(el: HTMLElement, styles: Record<string, string>, { seconds, curve }: { seconds: number; curve: Curve }): void {
    const now = getComputedStyle(el);
    const before = Object.fromEntries(Object.keys(styles).map((key) => [key, now.getPropertyValue(key)]));
    // Only a move of the same styles is replaced; another on this element, such as the needle's other one, goes on.
    for (const animation of this.own(el)) {
      if ((animation.effect as KeyframeEffect).getKeyframes().some((frame) => Object.keys(styles).some((key) => key in frame))) animation.cancel();
    }
    this.set(el, styles);
    if (!this.reduced) el.animate([before, styles], { duration: seconds * 1000, easing: easing(curve), id: OWN });
  }

  set(el: HTMLElement, styles: Record<string, string>): void {
    for (const [key, value] of Object.entries(styles)) el.style.setProperty(key, value);
  }

  /** Stops where it is on screen. */
  stop(el: Element): void {
    for (const animation of this.own(el)) {
      // An element that is not on screen has nothing to keep.
      if (el.checkVisibility()) animation.commitStyles();
      animation.cancel();
    }
  }

  private own(el: Element): Animation[] {
    return el.getAnimations().filter((animation) => animation.id === OWN);
  }
}

const easing = (c: Curve) => `cubic-bezier(${c.join(', ')})`;
