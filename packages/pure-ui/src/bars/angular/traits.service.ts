import { Injectable, signal } from '@angular/core';
import type { TraitsSnapshot } from '../common/types.ts';

/** Signals mirroring the live traits of the connected tab bar (or toolbar). */
@Injectable({ providedIn: 'root' })
export class AppleBarTraitsService {
  readonly isRegular = signal(false);
  readonly horizontalSizeClass = signal<TraitsSnapshot['horizontalSizeClass']>('unspecified');
  readonly verticalBarEdge = signal<TraitsSnapshot['verticalBarEdge']>('none');
  readonly layoutDirection = signal<'ltr' | 'rtl'>('ltr');
  readonly reduceMotion = signal(false);
  readonly reduceTransparency = signal(false);
  readonly contentSizeCategory = signal('UICTContentSizeCategoryL');

  private off: (() => void) | null = null;

  /** `source` is an AppleTabBar or AppleToolbar (anything with `traits` + `on/off('traitsChange')`). */
  connect(source: { traits: TraitsSnapshot & { snapshot?: () => TraitsSnapshot }; on: any; off: any }): () => void {
    this.off?.();
    const apply = (s: TraitsSnapshot) => {
      this.isRegular.set(s.isRegular);
      this.horizontalSizeClass.set(s.horizontalSizeClass);
      this.verticalBarEdge.set(s.verticalBarEdge);
      this.layoutDirection.set(s.layoutDirection);
      this.reduceMotion.set(s.reduceMotion);
      this.reduceTransparency.set(s.reduceTransparency);
      this.contentSizeCategory.set(s.contentSizeCategory);
    };
    apply(source.traits);
    const handler = (e: any) => apply(e.traits);
    source.on('traitsChange', handler);
    this.off = () => { source.off('traitsChange', handler); this.off = null; };
    return this.off;
  }
}
