import { Component, NO_ERRORS_SCHEMA, computed, input, output } from '@angular/core';
import { PressableDirective } from '../directives/pressable.directive';

/** A timed item as a small card on the picture panel. The chosen one is white. */
@Component({
  selector: 'pure-time-tile',
  standalone: true,
  imports: [PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .tile { margin: 4; min-height: 104; padding: 13; border-radius: 16; border-width: 1; border-color: var(--pure-picture-edge); background-color: var(--pure-picture-glass); }
    .tile.on { background-color: var(--pure-paper-surface); border-color: var(--pure-paper-surface); }
    .word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 14; color: var(--pure-on-picture); }
    .check { width: 18; height: 18; tint-color: var(--pure-on-picture); }
    .on .word { color: var(--pure-paper-text); }
    .on .check { tint-color: var(--pure-paper-text); }
  `,
  template: `
    <GridLayout rows="auto,*" columns="*,auto" [class]="chosen() ? 'tile on' : 'tile'" purePressable accessible="true" accessibilityRole="button"
      [accessibilityLabel]="spoken()" [accessibilityState]="chosen() ? 'selected' : null" (tap)="pressed.emit()">
      <Label [text]="time()" class="word"></Label>
      @if (state() === 'done') { <Image col="1" src="sys://checkmark" class="check" stretch="aspectFit"></Image> }
      <Label row="1" colSpan="2" [text]="what()" class="word" textWrap="true" maxLines="3" verticalAlignment="bottom" marginTop="8"></Label>
    </GridLayout>
  `,
})
export class TimeTileComponent {
  readonly time = input.required<string>();
  readonly what = input.required<string>();
  readonly state = input<'next' | 'now' | 'done'>('next');
  readonly chosen = input(false);
  readonly pressed = output<void>();
  readonly spoken = computed(() => [this.time(), this.what(), { next: '', now: 'On now', done: 'Done' }[this.state()]].filter(Boolean).join(', '));
}
