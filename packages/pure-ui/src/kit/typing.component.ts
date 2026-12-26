import { Component, NO_ERRORS_SCHEMA, computed, input } from '@angular/core';
import type { View } from '@nativescript/core';
import { repeat } from '../motion/repeat';

/** Three dots while someone is typing. Show it only where that is really known: email cannot tell. */
@Component({
  selector: 'pure-typing',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .face { width: 28; height: 28; border-radius: 14; background-color: var(--pure-done); }
    .face-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 12; color: var(--pure-text); ios-a11y-max-font-scale: 1.2; }
    .dots { height: 42; padding: 0 14; border-radius: 20; border-bottom-left-radius: 6; background-color: var(--pure-inset); }
    .dot { width: 8; height: 8; border-radius: 4; margin: 0 2.5; background-color: var(--pure-muted); }
    .name { font-size: 13; color: var(--pure-muted); margin-left: 8; }
  `,
  template: `
    <StackLayout orientation="horizontal" marginTop="14" accessible="true" [accessibilityLabel]="label()">
      <GridLayout class="face" verticalAlignment="bottom" marginRight="8"><Label [text]="initials()" class="face-word" horizontalAlignment="center" verticalAlignment="center"></Label></GridLayout>
      <StackLayout orientation="horizontal" class="dots">
        @for (i of [0, 1, 2]; track i) { <StackLayout class="dot" verticalAlignment="center" (loaded)="bob($any($event).object, i)"></StackLayout> }
      </StackLayout>
      @if (name()) { <Label [text]="name()" class="name" verticalAlignment="center"></Label> }
    </StackLayout>
  `,
})
export class TypingComponent {
  readonly initials = input('');
  /** Who is typing, in a chat with more than two people. */
  readonly name = input('');
  readonly label = computed(() => (this.name() ? `${this.name()} is typing` : 'Typing'));

  bob(dot: View, i: number): void { repeat(dot, true, 'transform.translation.y', 1.5, -3.5, 0.45, (2 - i) * 0.16); }
}
