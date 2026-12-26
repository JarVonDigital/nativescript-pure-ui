import { Component, NO_ERRORS_SCHEMA, computed, input } from '@angular/core';
import { ringTicks } from '../look';

/** Part of a whole as a ring of 40 ticks, with the count in the middle: "1 of 4 tasks done". */
@Component({
  selector: 'pure-tick-ring',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .mark { width: 3.5; height: 13; border-radius: 1.75; background-color: var(--pure-border); }
    .mark.on { background-color: var(--pure-accent); }
    .value { font-family: var(--pure-font-wide); font-weight: var(--pure-weight-wide); color: var(--pure-text); }
    .label { font-size: 13; color: var(--pure-muted); }
  `,
  template: `
    <GridLayout [width]="size()" [height]="size()" accessible="true" [accessibilityLabel]="(middle() || value() + ' of ' + total()) + ' ' + label()">
      <!-- Each mark is moved out to the ring and turned about its own middle: turning a box as tall as the ring draws wrong. -->
      @for (mark of marks(); track $index) {
        <StackLayout [class]="mark.on ? 'mark on' : 'mark'" [rotate]="$index * 9" [translateX]="mark.x" [translateY]="mark.y" [width]="size() < 100 ? 1.7 : 3.5" [height]="size() < 100 ? size() / 10 : 13" horizontalAlignment="center" verticalAlignment="center"></StackLayout>
      }
      <StackLayout verticalAlignment="center">
        <Label [text]="middle() || value() + ' of ' + total()" class="value" [fontSize]="size() < 100 ? 13 : size() < 114 ? 18 : size() < 140 ? 23 : 30" textAlignment="center"></Label>
        @if (label()) { <Label [text]="label()" class="label" textAlignment="center"></Label> }
      </StackLayout>
    </GridLayout>
  `,
})
export class TickRingComponent {
  readonly value = input.required<number>();
  readonly total = input.required<number>();
  readonly label = input.required<string>();
  readonly size = input(150);
  /** What the middle says, where "3 of 5" is not it. */
  readonly middle = input('');
  readonly marks = computed(() => ringTicks(this.value(), this.total()).map((on, i) => {
    const turn = (i * 9 * Math.PI) / 180, out = this.size() / 2 - (this.size() < 100 ? this.size() / 20 : 6.5);
    return { on, x: out * Math.sin(turn), y: -out * Math.cos(turn) };
  }));
}
