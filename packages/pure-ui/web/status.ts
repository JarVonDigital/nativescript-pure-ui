import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** What a status means. Red is late, amber is due, green is done, blue is going on now, gray is everything else. */
export type Tone = 'now' | 'good' | 'due' | 'late' | 'quiet';

/** A status in a word or two. Never a selling point. */
@Component({
  selector: 'pure-status',
  template: '{{ text() }}',
  styles: `
    :host { display: inline-block; padding: 0.25rem 0.7rem; border-radius: 999px; font-size: 0.85rem; font-weight: 600; line-height: 1.35; white-space: nowrap; background: var(--pure-sunken); color: var(--pure-muted); }
    :host(.now) { background: var(--pure-accent); color: var(--pure-on-accent); }
    :host(.good) { background: var(--pure-success-soft); color: var(--pure-success); }
    :host(.due) { background: var(--pure-warning-soft); color: var(--pure-warning); }
    :host(.late) { background: var(--pure-danger-soft); color: var(--pure-danger); }
  `,
  host: { '[class]': 'tone()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureStatus {
  readonly text = input.required<string>();
  readonly tone = input<Tone>('quiet');
}
