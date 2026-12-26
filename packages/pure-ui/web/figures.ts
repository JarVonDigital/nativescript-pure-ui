import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface Figure {
  value: string | number;
  label: string;
  late?: boolean;
}

/** Two to four figures in a row, with a line between them. They sit at the top of a white panel. */
@Component({
  selector: 'pure-figures',
  template: `@for (f of figures(); track f.label) {<div [class.late]="f.late"><strong>{{ f.value }}</strong><span>{{ f.label }}</span></div>}`,
  styles: `
    :host { display: flex; padding: 1.35rem 1.5rem 0.9rem; }
    div { flex: 1 1 0; min-width: 0; padding-inline: 0.9rem 0.5rem; border-left: 1px solid var(--pure-border); }
    div:first-child { padding-left: 0; border-left: 0; }
    strong { display: block; font-size: 1.4rem; line-height: 1.15; font-weight: 650; font-stretch: 112%; font-variant-numeric: tabular-nums; }
    span { display: block; margin-top: 1px; font-size: 0.9rem; color: var(--pure-muted); overflow-wrap: break-word; }
    .late strong { color: var(--pure-danger); }
    @media (max-width: 760px) { :host { padding-inline: 1rem; } div { padding-inline: 0.6rem 0.25rem; } strong { font-size: 1.3rem; }
      :host(.long) { display: grid; grid-template-columns: 1fr 1fr; row-gap: 0.9rem; }
      :host(.long) div:nth-child(odd) { padding-left: 0; border-left: 0; }
    }
    @media (max-width: 380px) {
      :host(.four) { display: grid; grid-template-columns: 1fr 1fr; row-gap: 0.9rem; }
      :host(.four) div:nth-child(odd) { padding-left: 0; border-left: 0; }
    }
  `,
  host: { '[class.long]': 'long()', '[class.four]': 'figures().length > 3' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureFigures {
  readonly figures = input.required<readonly Figure[]>();
  /** Amounts of money, and labels with a long word, do not fit four across on a phone. */
  protected readonly long = computed(() => this.figures().some((f) => String(f.value).length > 6 || (this.figures().length > 3 && f.label.split(' ').some((word) => word.length > 9))));
}
