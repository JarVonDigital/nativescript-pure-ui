import { Component, NO_ERRORS_SCHEMA, input, output } from '@angular/core';
import { PressableDirective } from '../directives/pressable.directive';

export type SavedState = 'saved' | 'undoing' | 'undone' | 'failed';

/** Something that was just saved for a person, with a way to put it back. Goes under the answer in the Ask card. */
@Component({
  selector: 'pure-saved-item',
  standalone: true,
  imports: [PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .saved { min-height: 52; padding: 4 0 4 14; border-radius: 12; background-color: var(--pure-inset); }
    .sign { width: 18; height: 18; margin-right: 10; tint-color: var(--pure-success); }
    .sign.off { tint-color: var(--pure-muted); }
    .label { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 14; color: var(--pure-text); }
    .label.off { font-family: var(--pure-font); font-weight: normal; text-decoration: line-through; color: var(--pure-muted); }
    .how { font-size: 14; color: var(--pure-muted); }
    .how.problem { color: var(--pure-danger); }
    .undo { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; min-width: 44; min-height: 44; padding: 0 14; border-width: 0; background-color: transparent; color: var(--pure-accent-text); text-transform: none; }
    .undo.busy { color: var(--pure-muted); }
  `,
  template: `
    <GridLayout columns="auto,*,auto" class="saved">
      <Image [src]="state() === 'undone' ? 'sys://arrow.uturn.backward' : 'sys://checkmark'" [class]="state() === 'undone' ? 'sign off' : 'sign'" stretch="aspectFit" verticalAlignment="center"></Image>
      <StackLayout col="1" verticalAlignment="center" padding="6 0">
        <Label [text]="label()" [class]="state() === 'undone' ? 'label off' : 'label'" textWrap="true"></Label>
        @if (state() === 'undone') { <Label text="Put back" class="how" accessibilityLiveRegion="polite"></Label> }
        @if (state() === 'failed') { <Label [text]="problem() || 'That could not be undone.'" class="how problem" textWrap="true" accessibilityLiveRegion="polite"></Label> }
      </StackLayout>
      @if (state() !== 'undone') {
        <Button col="2" [text]="state() === 'undoing' ? 'Undoing' : 'Undo'" [class]="state() === 'undoing' ? 'undo busy' : 'undo'" verticalAlignment="center" purePressable
          [accessibilityLabel]="(state() === 'undoing' ? 'Undoing: ' : 'Undo: ') + label()" (tap)="press()"></Button>
      }
    </GridLayout>
  `,
})
export class SavedItemComponent {
  /** What was done, such as "Added a note to Ana Diaz". */
  readonly label = input.required<string>();
  readonly state = input<SavedState>('saved');
  /** Why it could not be undone, in words ready to show. */
  readonly problem = input('');
  readonly undo = output<void>();

  press(): void { if (this.state() !== 'undoing') this.undo.emit(); }
}
