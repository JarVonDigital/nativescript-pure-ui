import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PureStatus, Tone } from './status';

/**
 * One thing in a list of things you compare. A line divides it from the next; the needle marks the one
 * the picture panel shows. `cells` are extra columns, left out when the list is narrow. A button for the row goes in the
 * `end` slot, such as `<pure-move-menu end />`.
 */
@Component({
  selector: 'pure-line-row',
  imports: [PureStatus],
  template: `
    <button type="button" [attr.aria-pressed]="chosen()" [style.--cells]="cells().length" (click)="pressed.emit()">
      <span class="who"><strong>{{ heading() }}</strong><span class="sub">{{ sub() }}</span></span>
      @for (cell of cells(); track $index) {<span class="cell">{{ cell }}</span>}
      @if (status()) {<pure-status [text]="status()" [tone]="tone()" />}
    </button>
    <ng-content select="[end]" />
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; container-type: inline-size; border-bottom: 1px solid var(--pure-border); transition: background-color 120ms; }
    button { position: relative; width: 100%; min-height: var(--pure-row); display: grid; grid-template-columns: minmax(0, 1.5fr) repeat(var(--cells, 0), minmax(0, 1fr)) minmax(104px, auto); column-gap: 1rem; align-items: center; padding: 0.6rem 1.5rem; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    button::before { content: ''; position: absolute; left: 0; top: calc(50% - 1.5px); width: 12px; height: 3px; border-radius: 2px; background: var(--pure-accent-text); transform: scaleX(0); transform-origin: left; transition: transform var(--pure-move-needle); }
    /* The whole line lights up, with what is at its end. */
    :host(:hover), :host:has(> button[aria-pressed='true']) { background: var(--pure-inset); }
    button[aria-pressed='true']::before { transform: none; }
    button:focus-visible { outline-offset: -2px; }
    .who { min-width: 0; }
    strong, .sub { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    strong { font-size: 1.03rem; font-weight: 650; }
    .sub { margin-top: 2px; font-size: 0.93rem; color: var(--pure-muted); }
    .cell { color: var(--pure-muted); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    pure-status { justify-self: end; }
    @container (max-width: 560px) {
      button { grid-template-columns: minmax(0, 1fr) auto; padding-inline: 1.1rem 1rem; }
      .cell { display: none; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureLineRow {
  readonly heading = input.required<string>();
  readonly sub = input('');
  readonly cells = input<readonly string[]>([]);
  readonly status = input('');
  readonly tone = input<Tone>('quiet');
  readonly chosen = input(false);
  readonly pressed = output<void>();
}
