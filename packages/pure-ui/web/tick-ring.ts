import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ringTicks } from '../src/look';

/** Part of a whole as a ring of 40 ticks, with the count in the middle: "1 of 4 tasks done". */
@Component({
  selector: 'pure-tick-ring',
  template: `
    <svg viewBox="0 0 160 160" aria-hidden="true">
      @for (on of ticks(); track $index) {<line x1="80" y1="4" x2="80" y2="18" [class.on]="on" [attr.transform]="'rotate(' + $index * 9 + ' 80 80)'" />}
    </svg>
    <p><strong>{{ big() || value() + ' of ' + total() }}</strong>@if (label()) {<span>{{ label() }}</span>}</p>
  `,
  styles: `
    :host { position: relative; display: grid; place-items: center; width: var(--ring, 150px); aspect-ratio: 1; }
    svg { position: absolute; inset: 0; }
    line { stroke: var(--pure-border); stroke-width: 3.5; stroke-linecap: round; transition: stroke 200ms; }
    line.on { stroke: var(--pure-accent); }
    p { margin: 0; text-align: center; }
    strong { display: block; font-size: var(--ring-text, 1.6rem); line-height: 1.2; font-weight: 650; font-stretch: 112%; white-space: nowrap; }
    span { font-size: 0.9rem; color: var(--pure-muted); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureTickRing {
  readonly value = input.required<number>();
  readonly total = input.required<number>();
  readonly label = input('');
  /** In the middle, in place of the count. */
  readonly big = input('');
  protected readonly ticks = computed(() => ringTicks(this.value(), this.total()));
}
