import { Component, EventEmitter, NO_ERRORS_SCHEMA, Output, input } from '@angular/core';
import { PressableDirective } from '../directives/pressable.directive';

/** `action` is the trailing text; it is drawn as a badge while `busy`, or as an image when `icons` has one for it. `sym` is shown in the thumbnail box when `img` is empty. */
export interface MediaRowState { title: string; sub: string; action: string; busy: boolean; img: string; sym: string }

/** One list row: thumbnail (or a short code), title, subtitle and a trailing action. */
@Component({
  selector: 'pure-media-row',
  standalone: true,
  imports: [PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <GridLayout columns="auto,*,auto,auto" class="row" [iosIgnoreSafeArea]="trailingInset() > 0" [marginRight]="-trailingInset()" purePressable (tap)="onRow()" accessibilityRole="button"
      [accessibilityLabel]="state().title + ' ' + state().sub + ' ' + state().action">
      <!-- Fixed-size thumbnail box: a cover that loads late can never change the row height. -->
      @if (state().img) {
        <Image col="0" [src]="state().img" loadMode="async" decodeWidth="112" decodeHeight="112" width="48" height="48"
          stretch="aspectFill" borderRadius="8" class="cover-ph" marginRight="14" verticalAlignment="center"></Image>
      } @else {
        <GridLayout col="0" width="48" height="48" borderRadius="8" class="cover-ph" marginRight="14" verticalAlignment="center">
          <Label [text]="state().sym" class="row-sub" horizontalAlignment="center" verticalAlignment="center"></Label>
        </GridLayout>
      }
      <StackLayout col="1" verticalAlignment="center">
        <Label [text]="state().title" class="row-title" textWrap="true"></Label>
        <Label [text]="state().sub" class="row-sub" [visibility]="state().sub ? 'visible' : 'collapse'" textWrap="true"></Label>
      </StackLayout>
      @if (icons()[state().action]; as icon) {
        @if (infoAction()) {
          <GridLayout col="2" width="44" height="48" verticalAlignment="center" (tap)="onIcon(infoAction())"
            accessible="true" accessibilityRole="button" [accessibilityLabel]="'What changed in ' + state().title">
            <Image src="sys://info.circle" width="20" height="20" stretch="aspectFit" class="row-icon" horizontalAlignment="center" verticalAlignment="center"></Image>
          </GridLayout>
        }
        <!-- 44pt wide touch area; the negative margin keeps the icon itself on the row's edge. Without its own action, taps reach the row. -->
        <GridLayout col="3" width="44" height="48" marginRight="-12" verticalAlignment="center" [isUserInteractionEnabled]="!!iconAction()" (tap)="onIcon(iconAction())"
          accessible="true" accessibilityRole="button" [accessibilityLabel]="state().action + ' ' + state().title">
          <Image [src]="icon" width="20" height="20" stretch="aspectFit" class="row-icon" horizontalAlignment="center" verticalAlignment="center"></Image>
        </GridLayout>
      } @else {
        <Label col="3" [text]="state().action" marginLeft="8" [class]="state().busy ? 'badge' : state().action === 'Unavailable' ? 'row-sub' : 'link strong'" verticalAlignment="center"></Label>
      }
    </GridLayout>
  `,
})
export class MediaRowComponent {
  readonly state = input.required<MediaRowState>();
  /** Image sources by `action`, drawn instead of the text. */
  readonly icons = input<Record<string, string>>({});
  /** Safe-area width at the trailing edge that the row's content may use (only where nothing else sits there). */
  readonly trailingInset = input(0);
  /** Makes the icon its own button; the rest of the row still emits `pressed`. */
  readonly iconAction = input<(() => void) | undefined>();
  /** An (i) button left of the action icon. */
  readonly infoAction = input<(() => void) | undefined>();
  @Output() pressed = new EventEmitter<void>();

  /** The icon sits inside the row, so its tap can also reach the row, in either order. */
  private iconAt = 0;
  onIcon(run: (() => void) | undefined): void {
    if (!run) return;
    this.iconAt = Date.now();
    run();
  }
  onRow(): void {
    if (!this.iconAction() && !this.infoAction()) { this.pressed.emit(); return; }
    setTimeout(() => { if (Date.now() - this.iconAt >= 400) this.pressed.emit(); }, 0);
  }
}
