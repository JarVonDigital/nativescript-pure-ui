import { Injectable, signal } from '@angular/core';

/** Parts of a page that nothing may float over: the words and buttons on a photo. What floats asks here and steps away. */
@Injectable({ providedIn: 'root' })
export class PureKeepClear {
  private readonly all = signal<readonly HTMLElement[]>([]);
  readonly parts = this.all.asReadonly();

  /** Gives back what takes the part off again. */
  add(part: HTMLElement): () => void {
    this.all.update((now) => [...now, part]);
    return () => this.all.update((now) => now.filter((p) => p !== part));
  }
}

/**
 * Says when any of the parts lies under a fixed thing, with 8px of air. It reads where the thing stands by its own
 * styles, so one that was dragged away still counts from its own spot. Gives back what stops it.
 */
export function watchUnder(thing: HTMLElement, parts: readonly HTMLElement[], tell: (under: boolean) => void): () => void {
  const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = thing;
  const air = 8;
  const edges = [y - air, innerWidth - x - w - air, innerHeight - y - h - air, x - air];
  const under = new Set<Element>();
  const seen = new IntersectionObserver(
    (at) => {
      for (const e of at) e.isIntersecting ? under.add(e.target) : under.delete(e.target);
      tell(under.size > 0);
    },
    { root: document, rootMargin: edges.map((e) => `${-Math.round(e)}px`).join(' ') },
  );
  for (const part of parts) seen.observe(part);
  return () => seen.disconnect();
}
