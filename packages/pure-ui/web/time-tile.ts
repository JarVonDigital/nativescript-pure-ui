import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PureIcon } from './icon';
import { wholeWords } from './whole-words';

/** A timed item as a small glass card on the picture panel. The chosen one is white. */
@Component({
  selector: 'pure-time-tile',
  imports: [PureIcon],
  template: `
    <button type="button" class="pure-glass-photo" [attr.aria-pressed]="chosen()" (click)="pressed.emit()">
      <span class="time">{{ time() }} @if (state() === 'done') {<pure-icon name="check" /><span class="sr-only">Done</span>} @else if (state() === 'now') {<span class="sr-only">On now</span>}</span>
      <span class="what">{{ words() }}</span>
    </button>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    button { width: 100%; height: 100%; min-height: var(--tile, 104px); display: flex; flex-direction: column; justify-content: space-between; gap: 0.5rem; padding: 0.8rem; border: 0; border-radius: var(--pure-radius-button); font: inherit; font-size: 0.95rem; font-weight: 600; line-height: 1.25; text-align: left; cursor: pointer; transition: background-color 200ms, color 200ms; --icon-size: 18px; }
    button[aria-pressed='true'] { background: var(--pure-paper-surface); color: var(--pure-paper-text); }
    .time { display: flex; justify-content: space-between; align-items: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .what { max-width: 100%; overflow-wrap: break-word; hyphens: auto; hyphenate-limit-chars: 9 5 4; -webkit-hyphenate-limit-before: 5; -webkit-hyphenate-limit-after: 4; }
    @media (max-width: 1080px) { button { padding: 0.6rem 0.5rem; font-size: 0.83rem; line-height: 1.2; } }
    @media (max-width: 420px) { button { padding: 0.55rem 0.5rem; font-size: 0.8rem; } }
    button:focus-visible { outline-color: var(--pure-on-picture); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureTimeTile {
  readonly time = input.required<string>();
  readonly what = input.required<string>();
  readonly state = input<'next' | 'now' | 'done'>('next');
  readonly chosen = input(false);
  readonly pressed = output<void>();
  protected readonly words = computed(() => wholeWords(this.what()));
}
