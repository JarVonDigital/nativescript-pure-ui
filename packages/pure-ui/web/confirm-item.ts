import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PureIcon } from './icon';

export type ConfirmState = 'waiting' | 'working' | 'done' | 'failed';

/**
 * Something prepared for a person that does nothing until they press its button: an email, a payment, a delete.
 * It shows all of `details`, never a part, so nobody approves what they could not read.
 */
@Component({
  selector: 'pure-confirm-item',
  imports: [PureIcon],
  template: `
    <h3>{{ title() }}</h3>
    @if (details()) {<p class="details">{{ details() }}</p>}
    <div role="status">
      @if (state() === 'done') {<p class="done"><pure-icon name="check" />{{ result() || 'Done' }}</p>}
      @if (state() === 'failed') {<p class="problem">{{ problem() || 'That may not have gone through. Check before you try again.' }}</p>}
      @if (state() === 'working') {<span class="sr-only">Working on it</span>}
    </div>
    @if (state() !== 'done') {
      <div class="buttons">
        <button class="act" type="button" [attr.aria-disabled]="busy()" (click)="press()">{{ busy() ? 'Working on it' : action() }}</button>
        @if (!busy()) {<button type="button" (click)="dismiss.emit()">Not now</button>}
      </div>
    }
  `,
  styles: `
    :host { display: block; padding: 16px; border: 1px solid var(--pure-border); border-radius: var(--pure-radius); background: var(--pure-surface); color: var(--pure-text); overflow-wrap: anywhere; }
    h3 { margin: 0; font-size: 1.03rem; font-weight: 650; }
    p { margin: 0; }
    .details { margin-top: 10px; padding: 12px 14px; border-radius: var(--pure-radius-small); background: var(--pure-inset); font-size: 0.95rem; line-height: 1.45; white-space: pre-wrap; }
    .done { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-weight: 600; color: var(--pure-success); --icon-size: 18px; }
    .problem { margin-top: 12px; color: var(--pure-danger); }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    button { min-height: 44px; padding: 0 16px; border: 0; border-radius: var(--pure-radius-small); background: none; color: var(--pure-text); font: inherit; font-weight: 600; cursor: pointer; }
    button:hover { background: var(--pure-sunken); }
    .act, .act:hover { background: var(--pure-accent); color: var(--pure-on-accent); }
    .act:hover { background: var(--pure-accent-hover); }
    .act[aria-disabled='true'] { background: var(--pure-sunken); color: var(--pure-text); cursor: progress; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureConfirmItem {
  /** What it would do, such as "Email Sam". */
  readonly title = input.required<string>();
  /** Plain text to read first. Lines are kept. */
  readonly details = input('');
  /** The button's words, such as "Send email". */
  readonly action = input.required<string>();
  readonly state = input<ConfirmState>('waiting');
  /** What to say when it is done, such as "Email sent". */
  readonly result = input('');
  readonly problem = input('');
  /** The person approved it. */
  readonly confirm = output<void>();
  readonly dismiss = output<void>();
  protected readonly busy = computed(() => this.state() === 'working');

  /** One press, one time: nothing is sent twice. */
  protected press(): void {
    if (!this.busy()) this.confirm.emit();
  }
}
