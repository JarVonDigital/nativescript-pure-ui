import { Component, NO_ERRORS_SCHEMA, computed, input, output, signal } from '@angular/core';
import type { View } from '@nativescript/core';
import { PressableDirective } from '../directives/pressable.directive';
import { StatusComponent, type Tone } from './status.component';

/** Narrower than this, a row shows its name, one line and its status only. */
const WIDE = 560;

/**
 * One thing in a list of things you compare. A line divides it from the next; the needle marks the one
 * the picture panel shows. `cells` are extra columns, left out when the list is narrow.
 */
@Component({
  selector: 'pure-line-row',
  standalone: true,
  imports: [PressableDirective, StatusComponent],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .line-row { min-height: 68; border-bottom-width: 1; border-color: var(--pure-border); background-color: var(--pure-surface); }
    .line-row.hover, .line-row.chosen { background-color: var(--pure-inset); }
    .needle { width: 12; height: 3; border-radius: 1.5; background-color: var(--pure-accent-text); }
    .name { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-text); }
    .quiet { font-size: 13; color: var(--pure-muted); }
  `,
  template: `
    <GridLayout [columns]="columns()" [class]="chosen() ? 'line-row chosen' : 'line-row'" purePressable accessible="true" accessibilityRole="button"
      [accessibilityLabel]="spoken()" [accessibilityState]="chosen() ? 'selected' : null" (layoutChanged)="measure($any($event).object)" (tap)="pressed.emit()">
      <StackLayout col="0" class="needle" horizontalAlignment="left" verticalAlignment="center" [visibility]="chosen() ? 'visible' : 'hidden'"></StackLayout>
      <StackLayout col="0" verticalAlignment="center" padding="15 8 14 18">
        <Label [text]="title()" class="name" textWrap="true" maxLines="2"></Label>
        @if (sub()) { <Label [text]="sub()" class="quiet" textWrap="true" maxLines="2" marginTop="2"></Label> }
      </StackLayout>
      @for (cell of shown(); track $index) { <Label [col]="$index + 1" [text]="cell" class="quiet" textWrap="true" maxLines="2" verticalAlignment="center" marginRight="12"></Label> }
      <!-- A component's own element takes no margin, so the status sits in a box. -->
      @if (status()) { <StackLayout [col]="shown().length + 1" horizontalAlignment="right" verticalAlignment="center" marginRight="16"><pure-status [text]="status()" [tone]="tone()"></pure-status></StackLayout> }
    </GridLayout>
  `,
})
export class LineRowComponent {
  readonly title = input.required<string>();
  readonly sub = input('');
  readonly cells = input<readonly string[]>([]);
  readonly status = input('');
  readonly tone = input<Tone>('quiet');
  readonly chosen = input(false);
  readonly pressed = output<void>();

  private readonly wide = signal(false);
  readonly shown = computed(() => (this.wide() ? this.cells() : []));
  /** The status takes a share too, or its own length would move the columns from row to row. */
  readonly columns = computed(() => ['3*', ...this.shown().map(() => '2*'), this.shown().length ? '2*' : 'auto'].join(','));
  readonly spoken = computed(() => [this.title(), this.sub(), ...this.cells(), this.status()].filter(Boolean).join(', '));

  measure(view: View): void { this.wide.set(view.getActualSize().width >= WIDE); }
}
