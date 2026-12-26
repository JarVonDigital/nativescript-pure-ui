import { Component, NO_ERRORS_SCHEMA, computed, input } from '@angular/core';
import { barHeights } from '../look';

/** One bar for each day, each in its own track, `tall` high. `summary` says the same in words. */
@Component({
  selector: 'pure-month-bars',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .track { border-radius: 3; margin: 0 1.5; background-color: var(--pure-sunken); }
    .bar { border-radius: 3; background-color: var(--pure-accent); }
  `,
  template: `
    <GridLayout class="bars" [height]="tall()" [columns]="columns()" accessible="true" accessibilityRole="image" [accessibilityLabel]="summary()">
      @for (h of heights(); track $index) {
        <GridLayout [col]="$index" class="track" [rows]="(100 - h) + '*,' + h + '*'"><StackLayout row="1" class="bar" [visibility]="h ? 'visible' : 'hidden'"></StackLayout></GridLayout>
      }
    </GridLayout>
  `,
})
export class MonthBarsComponent {
  readonly values = input.required<readonly number[]>();
  readonly summary = input.required<string>();
  readonly tall = input(100);
  readonly heights = computed(() => barHeights(this.values()));
  readonly columns = computed(() => this.values().map(() => '*').join(','));
}
