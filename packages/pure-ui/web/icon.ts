import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { drawingOf, ICON_LINE, IconName } from '../src/icons/icons';

/** One icon from the set. Decoration only: whatever holds it needs its own name. */
@Component({
  selector: 'pure-icon',
  template: '<svg viewBox="0 0 24 24" aria-hidden="true">@for (f of drawing()?.fill; track f) {<path class="fill" fill-rule="evenodd" [attr.d]="f" />}<path [attr.d]="drawing()?.line" [attr.stroke-width]="line" /></svg>',
  styles: `
    :host { display: inline-grid; flex: none; }
    svg { width: var(--icon-size, 20px); height: var(--icon-size, 20px); fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }
    .fill { fill: currentColor; stroke: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureIcon {
  readonly name = input.required<IconName>();
  protected readonly line = ICON_LINE;
  protected readonly drawing = computed(() => drawingOf(this.name()));
}
