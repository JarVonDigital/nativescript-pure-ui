import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { barHeights } from '../src/look';

/** One bar for each day, each in its own track. `summary` says the same in words. */
@Component({
  selector: 'pure-month-bars',
  template: `@for (h of heights(); track $index) {<span><i [style.height.%]="h"></i></span>}`,
  styles: `
    :host { display: flex; gap: 5px; min-height: 60px; }
    span { flex: 1; display: flex; align-items: flex-end; border-radius: 4px; background: var(--pure-sunken); }
    i { flex: 1; border-radius: 4px; background: var(--pure-accent); transform-origin: bottom; animation: pure-bar-up 700ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
    @keyframes pure-bar-up { from { transform: scaleY(0); } }
    @media (max-width: 760px) { :host { gap: 3px; } }
  `,
  host: { role: 'img', '[attr.aria-label]': 'summary()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureMonthBars {
  readonly values = input.required<readonly number[]>();
  readonly summary = input.required<string>();
  protected readonly heights = computed(() => barHeights(this.values()));
}
