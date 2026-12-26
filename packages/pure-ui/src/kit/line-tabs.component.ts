import { Component, NO_ERRORS_SCHEMA, input, model, output } from '@angular/core';
import { PressableDirective } from '../directives/pressable.directive';
import { CarryToDirective } from '../directives/carry.directive';
import { playHaptic } from '../device/haptics';

/** Words that filter the list under them, on the line that starts it. */
@Component({
  selector: 'pure-line-tabs',
  standalone: true,
  imports: [PressableDirective, CarryToDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .line { border-bottom-width: 1; border-color: var(--pure-border); }
    /* A ScrollView takes no padding, so the words hold it: they start where the figures do. */
    .words { padding: 0 6; }
    .tab { min-width: 44; padding: 0 10; }
    .word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-muted); }
    .word.on { color: var(--pure-text); }
    .needle { height: 3; border-radius: 1.5; background-color: transparent; }
    .needle.on { background-color: var(--pure-accent-text); }
  `,
  template: `
    <ScrollView orientation="horizontal" scrollBarIndicatorVisible="false" class="line">
      <StackLayout orientation="horizontal" class="words">
        @for (tab of tabs(); track tab) {
          <GridLayout rows="45,3" class="tab" purePressable [pureCarryTo]="$index >= takesFrom()" (carried)="carried.emit({ tab: $index, id: $event.id })" accessible="true" accessibilityRole="button" [accessibilityLabel]="tab"
            [accessibilityState]="$index === current() ? 'selected' : null" (tap)="pick($index)">
            <Label [text]="tab" [class]="$index === current() ? 'word on' : 'word'" textAlignment="center" verticalAlignment="center"></Label>
            <StackLayout row="1" [class]="$index === current() ? 'needle on' : 'needle'"></StackLayout>
          </GridLayout>
        }
      </StackLayout>
    </ScrollView>
  `,
})
export class LineTabsComponent {
  readonly tabs = input.required<readonly string[]>();
  readonly current = model(0);
  /** Words from this one on take what is carried to them, such as a task onto a day. */
  readonly takesFrom = input(Infinity);
  readonly carried = output<{ tab: number; id: string }>();

  pick(index: number): void {
    if (index === this.current()) return;
    playHaptic('selection');
    this.current.set(index);
  }
}
