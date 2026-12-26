import { Component, NO_ERRORS_SCHEMA, input } from '@angular/core';

/** What a status means. Red is late, amber is due, green is done, blue is going on now, gray is everything else. */
export type Tone = 'now' | 'good' | 'due' | 'late' | 'quiet';

/** A status in a word or two. */
@Component({
  selector: 'pure-status',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .status { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 13; padding: 4 11; border-radius: 999; background-color: var(--pure-sunken); color: var(--pure-muted); }
    .status.now { background-color: var(--pure-accent); color: var(--pure-on-accent); }
    .status.good { background-color: var(--pure-success-soft); color: var(--pure-success); }
    .status.due { background-color: var(--pure-warning-soft); color: var(--pure-warning); }
    .status.late { background-color: var(--pure-danger-soft); color: var(--pure-danger); }
  `,
  template: `<Label [text]="text()" [class]="'status ' + tone()" horizontalAlignment="left" verticalAlignment="center"></Label>`,
})
export class StatusComponent {
  readonly text = input.required<string>();
  readonly tone = input<Tone>('quiet');
}
