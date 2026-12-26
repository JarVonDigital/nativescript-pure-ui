import { Component, NO_ERRORS_SCHEMA, input, output } from '@angular/core';

/**
 * The bar at the top of a sheet: title plus text actions. With a `leading` action the title is centred between the two
 * actions; without one it starts at the leading edge. An empty action is not drawn.
 */
@Component({
  selector: 'pure-sheet-header',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <GridLayout columns="auto,*,auto" class="sheet-bar">
      @if (leading()) {
        <Button col="0" [text]="leading()" class="link sheet-action" (tap)="lead.emit()"></Button>
      }
      <Label col="1" [text]="title()" [class]="leading() ? 'sheet-title' : 'sheet-title left'" verticalAlignment="center" accessibilityRole="header"></Label>
      @if (trailing()) {
        <Button col="2" [text]="trailing()" [class]="quiet() ? 'link sheet-action' : 'link strong sheet-action'"
          [accessibilityLabel]="trailingLabel() || trailing()" (tap)="trail.emit()"></Button>
      }
    </GridLayout>
  `,
})
export class SheetHeaderComponent {
  title = input('');
  leading = input('');
  trailing = input('Done');
  /** VoiceOver text for the trailing action when it should say more than the visible text. */
  trailingLabel = input('');
  /** Regular weight with a larger touch area, instead of semibold. */
  quiet = input(false);
  lead = output<void>();
  trail = output<void>();
}
