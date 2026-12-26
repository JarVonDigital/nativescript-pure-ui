import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PureIcon } from './icon';

export type SavedState = 'saved' | 'undoing' | 'undone' | 'failed';

/** Something that was just saved for a person, with a way to put it back. */
@Component({
  selector: 'pure-saved-item',
  imports: [PureIcon],
  template: `
    <pure-icon [name]="state() === 'undone' ? 'undo' : 'check'" />
    <span class="what" role="status">
      <span class="label">{{ label() }}</span>
      @if (state() === 'undone') {<span class="how">Put back</span>}
      @if (state() === 'failed') {<span class="how problem">{{ problem() || 'That could not be undone.' }}</span>}
    </span>
    @if (state() !== 'undone') {
      <button type="button" [attr.aria-disabled]="state() === 'undoing'" [attr.aria-label]="(state() === 'undoing' ? 'Undoing: ' : 'Undo: ') + label()" (click)="press()">{{ state() === 'undoing' ? 'Undoing' : 'Undo' }}</button>
    }
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 4px 4px 4px 14px; border-radius: var(--pure-radius); background: var(--pure-inset); color: var(--pure-text); --icon-size: 18px; }
    pure-icon { flex: none; color: var(--pure-success); }
    :host(.undone) pure-icon { color: var(--pure-muted); }
    .what { flex: 1; min-width: 0; font-size: 0.95rem; line-height: 1.35; overflow-wrap: anywhere; }
    .label { font-weight: 600; }
    :host(.undone) .label { font-weight: 400; color: var(--pure-muted); text-decoration: line-through; }
    .how { display: block; color: var(--pure-muted); }
    .problem { color: var(--pure-danger); }
    button { flex: none; min-height: 44px; padding: 0 14px; border: 0; border-radius: var(--pure-radius-small); background: none; color: var(--pure-accent-text); font: inherit; font-weight: 600; cursor: pointer; }
    button:hover { background: var(--pure-sunken); }
    button[aria-disabled='true'] { color: var(--pure-muted); cursor: progress; }
  `,
  host: { '[class.undone]': "state() === 'undone'" },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureSavedItem {
  /** What was done, such as "Added a note". */
  readonly label = input.required<string>();
  readonly state = input<SavedState>('saved');
  /** Why it could not be undone, in words ready to show. */
  readonly problem = input('');
  readonly undo = output<void>();

  protected press(): void {
    if (this.state() !== 'undoing') this.undo.emit();
  }
}
