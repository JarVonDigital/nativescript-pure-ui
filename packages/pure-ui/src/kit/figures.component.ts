import { Component, NO_ERRORS_SCHEMA, computed, input, signal } from '@angular/core';
import { Utils, type EventData, type View } from '@nativescript/core';

export interface Figure { value: string | number; label: string; late?: boolean }

/** Up to four figures over a list, divided by lines. */
@Component({
  selector: 'pure-figures',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .figures { padding: 20 16 16 16; }
    .figures.bare { padding: 0; }
    .cell { padding-left: 12; border-left-width: 1; border-color: var(--pure-border); }
    .cell.first { padding-left: 0; border-left-width: 0; }
    .value { font-family: var(--pure-font-wide); font-weight: var(--pure-weight-wide); color: var(--pure-text); }
    .value.late { color: var(--pure-danger); }
    .label { font-size: 13; color: var(--pure-muted); padding-right: 6; }
  `,
  template: `
    <GridLayout [columns]="columns()" rows="auto,auto" [class]="bare() ? 'figures bare' : 'figures'" (layoutChanged)="measure($any($event))">
      @for (f of figures(); track f.label) {
        <StackLayout [col]="two() ? $index % 2 : $index" [row]="two() ? ($index - $index % 2) / 2 : 0" [class]="$first || (two() && $index % 2 === 0) ? 'cell first' : 'cell'" [marginTop]="two() && $index > 1 ? 12 : 0" accessible="true" [accessibilityLabel]="f.value + ' ' + f.label">
          <Label [text]="'' + f.value" [class]="f.late ? 'value late' : 'value'" [fontSize]="size()"></Label>
          <Label [text]="f.label" class="label" textWrap="true"></Label>
        </StackLayout>
      }
    </GridLayout>
  `,
})
export class FiguresComponent {
  readonly figures = input.required<readonly Figure[]>();
  /** No padding of its own: the host gives it. */
  readonly bare = input(false);
  /** The largest a value is set. */
  readonly max = input(24);
  private readonly inset = computed(() => (this.bare() ? 0 : 32));
  private readonly width = signal(0);
  // Money with cents is wider than a count: long values get the room by their length and shrink together,
  // and in a column too narrow to read them in one row (the turned Duo's) they stand two by two.
  private readonly long = computed(() => this.figures().some((f) => String(f.value).length > 5));
  readonly two = computed(() => {
    const width = this.width(), column = (width - this.inset()) / this.figures().length;
    if (width <= 0) return false;
    // Also where a label’s word would break: about 7.7 a character at 14.
    return (this.long() && width < 340) || this.figures().some((f, i) => f.label.split(' ').some((word) => word.length * 7.7 > column - 6 - (i ? 13 : 0)));
  });
  private readonly shares = computed(() => this.figures().map((f) => (this.long() ? Math.max(String(f.value).length, 6) : 1)));
  readonly columns = computed(() => (this.two() ? '*,*' : this.shares().map((n) => `${n}*`).join(',')));
  /** 24, or what the fullest column takes: 16 padding each side, 13 for a divider and 6 before the next one, 0.72 em a character (the widest digits a heading font has). */
  readonly size = computed(() => {
    const shares = this.shares(), total = shares.reduce((a, b) => a + b, 0), room = this.width() - this.inset(), max = this.max();
    if (room <= 0) return max;
    if (this.two()) return Math.min(max, ...this.figures().map((f) => Math.floor((room / 2 - 19) / (String(f.value).length * 0.72))));
    return Math.min(max, ...this.figures().map((f, i) => Math.floor(((room * shares[i]) / total - (i ? 19 : 6)) / (String(f.value).length * 0.72))));
  });

  measure(e: EventData): void {
    this.width.set(Utils.layout.toDeviceIndependentPixels((e.object as View).getMeasuredWidth()));
  }
}
