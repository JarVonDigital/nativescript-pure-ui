import { Component, NO_ERRORS_SCHEMA, computed, input, output } from '@angular/core';
import { PressableDirective } from '../directives/pressable.directive';

export type ConfirmState = 'waiting' | 'working' | 'done' | 'failed';

/**
 * Something prepared for a person that does nothing until they press its button: an email, money, a delete.
 * It shows all of `details`, never a part, so nobody approves what they could not read.
 */
@Component({
  selector: 'pure-confirm-item',
  standalone: true,
  imports: [PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .confirm { padding: 16; border-radius: 12; border-width: 1; border-color: var(--pure-border); background-color: var(--pure-surface); }
    .name { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 16; color: var(--pure-text); }
    .details { margin-top: 10; padding: 12 14; border-radius: 9; font-size: 14; color: var(--pure-text); background-color: var(--pure-inset); }
    .sign { width: 18; height: 18; margin-right: 8; tint-color: var(--pure-success); }
    .done { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-success); }
    .problem { font-size: 14; margin-top: 12; color: var(--pure-danger); }
    .press { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; min-height: 44; padding: 0 16; border-radius: 9; border-width: 0; margin: 14 8 0 0; text-transform: none; color: var(--pure-text); background-color: transparent; }
    .press.act { color: var(--pure-on-accent); background-color: var(--pure-accent); }
    .press.busy { color: var(--pure-text); background-color: var(--pure-sunken); }
  `,
  template: `
    <StackLayout class="confirm">
      <Label [text]="title()" class="name" textWrap="true" accessibilityRole="header"></Label>
      @if (details()) { <Label [text]="details()" class="details" textWrap="true"></Label> }
      @if (state() === 'failed') { <Label [text]="problem() || 'That may not have gone through. Check before you try again.'" class="problem" textWrap="true" accessibilityLiveRegion="polite"></Label> }
      @if (state() === 'done') {
        <GridLayout columns="auto,*" marginTop="12">
          <Image src="sys://checkmark" class="sign" stretch="aspectFit" verticalAlignment="center"></Image>
          <Label col="1" [text]="result() || 'Done'" class="done" textWrap="true" accessibilityLiveRegion="polite"></Label>
        </GridLayout>
      } @else {
        <FlexboxLayout flexWrap="wrap">
          <Button [text]="busy() ? 'Working on it' : action()" [class]="busy() ? 'press busy' : 'press act'" purePressable (tap)="press()"></Button>
          @if (!busy()) { <Button text="Not now" class="press" purePressable (tap)="dismiss.emit()"></Button> }
        </FlexboxLayout>
      }
    </StackLayout>
  `,
})
export class ConfirmItemComponent {
  /** What it would do, such as "Email Ana Diaz". */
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
  readonly busy = computed(() => this.state() === 'working');

  /** One press, one time: nothing is sent twice. */
  press(): void { if (!this.busy()) this.confirm.emit(); }
}
