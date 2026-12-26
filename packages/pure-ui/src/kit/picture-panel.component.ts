import { Component, ElementRef, NO_ERRORS_SCHEMA, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { CoreTypes, type GridLayout, type Image, type View } from '@nativescript/core';
import { GlassDirective } from '../directives/glass.directive';
import { PressableDirective } from '../directives/pressable.directive';
import { MOVE } from '../look';
import { reduceMotion } from '../motion/motion';
import { photoFit } from './photo-fit';

/** `icon` is an image source such as `sys://calendar`. */
export interface Fact { icon: string; value: string; label: string }

/**
 * The one thing to act on, over a photo: who, why, two or three facts and one button. The page's name stays at the top.
 * The page sets the panel's size, from `frameLayout()`. While a list scrolls, give it `pictureHeight()` and set `fade` to
 * `wordsOpacity()`: the words go, the name stays. A page action goes in with the attribute `top`; tiles with none, and sit under the button.
 */
@Component({
  selector: 'pure-picture-panel',
  standalone: true,
  imports: [GlassDirective, PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .picture { background-color: var(--pure-picture); }
    .shade { background: linear-gradient(to bottom, rgba(9, 36, 67, 0) 32%, var(--pure-picture-shade) 84%); }
    .page-name { font-family: var(--pure-font-wide); font-weight: var(--pure-weight-wide); font-size: 22; color: var(--pure-on-picture); }
    .badge-on { padding: 0 14; height: 32; }
    .badge-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 14; color: var(--pure-on-picture); }
    .who { font-family: var(--pure-font-wide); font-weight: var(--pure-weight-wide); font-size: 26; letter-spacing: -0.02; color: var(--pure-on-picture); margin-top: 12; }
    Label, .act { ios-a11y-max-font-scale: 1.2; }
    .why { font-size: 16; line-height: 3; color: var(--pure-on-picture); margin-top: 6; }
    .bold { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); }
    .picture-fact { margin: 16 18 0 0; }
    .picture-fact.tight { margin: 20 0 0 0; }
    .picture-fact.tight .chip { width: 28; height: 28; border-radius: 14; }
    .picture-fact.tight .chip-icon { width: 15; height: 15; }
    .picture-fact.tight .fact-value { font-size: 13; }
    .picture-fact.tight .fact-label { font-size: 12; }
    .chip { width: 40; height: 40; border-radius: 20; background-color: var(--pure-picture-chip); }
    .chip-icon { width: 20; height: 20; tint-color: var(--pure-on-picture); }
    .fact-value { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-on-picture); }
    .fact-label { font-size: 13; color: var(--pure-on-picture); }
    .act { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 16; height: 48; border-radius: 16; border-width: 0; margin-top: 22; background-color: var(--pure-paper-surface); color: var(--pure-paper-text); text-transform: none; }
  `,
  template: `
    <GridLayout class="picture" [borderRadius]="corner()" (layoutChanged)="place($any($event).object)">
      <AbsoluteLayout isUserInteractionEnabled="false" accessibilityHidden="true">
        @if (before()) { <Image #old [src]="before()" stretch="fill" loadMode="sync"></Image> }
        <Image #now [src]="photo()" stretch="fill" loadMode="sync" (imageSourceChange)="fit()"></Image>
      </AbsoluteLayout>
      <GridLayout #shade class="shade" isUserInteractionEnabled="false"></GridLayout>
      <GridLayout rows="auto,*" [padding]="padding()">
        <GridLayout columns="*,auto" minHeight="44">
          <Label #name [text]="title()" class="page-name" textWrap="true" maxLines="2" verticalAlignment="center" accessibilityRole="header"></Label>
          <StackLayout col="1" orientation="horizontal" verticalAlignment="center"><ng-content select="[top]"></ng-content></StackLayout>
        </GridLayout>
        <StackLayout #low row="1" verticalAlignment="bottom" [opacity]="fade()" [isUserInteractionEnabled]="fade() > 0.1" [accessibilityHidden]="fade() <= 0.1">
          <StackLayout #words>
            @if (tag()) {
              <GridLayout #badge class="badge-on" pureGlass glassTint="--pure-picture-glass" horizontalAlignment="left"><Label [text]="tag()" class="badge-word" verticalAlignment="center"></Label></GridLayout>
            }
            @if (heading()) { <Label [text]="heading()" class="who" textWrap="true" maxLines="3"></Label> }
            @if (lead() || text()) {
              <Label class="why" textWrap="true"><FormattedString><Span [text]="lead()" class="bold"></Span><Span [text]="(lead() ? ' ' : '') + text()"></Span></FormattedString></Label>
            }
            @if (facts().length) {
              <!-- One row. On a narrow panel the chips shrink; on one too narrow for that the last fact goes under the others. -->
              <GridLayout [rows]="factRows()" [columns]="factColumns()">
                @for (f of facts(); track f.label) {
                  <GridLayout [col]="$index % perRow()" [row]="($index - $index % perRow()) / perRow()" rows="auto" columns="auto,*" [class]="tight() ? 'picture-fact tight' : 'picture-fact'" [marginLeft]="tight() && $index % perRow() ? 6 : 0" [horizontalAlignment]="tight() && perRow() === facts().length && $last ? 'right' : 'left'" accessible="true" [accessibilityLabel]="f.label + ', ' + f.value">
                    @if (!bare()) { <GridLayout class="chip"><Image [src]="f.icon" class="chip-icon" stretch="aspectFit" horizontalAlignment="center" verticalAlignment="center"></Image></GridLayout> }
                    <StackLayout col="1" [marginLeft]="bare() ? 0 : tight() ? 7 : 10" verticalAlignment="center">
                      <Label [text]="f.value" class="fact-value" [textWrap]="tight() && $last && f.value.includes(' ')"></Label>
                      <Label [text]="f.label" class="fact-label"></Label>
                    </StackLayout>
                  </GridLayout>
                }
              </GridLayout>
            }
          </StackLayout>
          @if (action()) { <Button [text]="action()" class="act" [isEnabled]="!busy()" purePressable (tap)="act.emit()"></Button> }
          <ng-content></ng-content>
        </StackLayout>
      </GridLayout>
    </GridLayout>
  `,
})
export class PicturePanelComponent {
  /** Darker photos keep the words on them readable. `~/assets/photos/home.jpg`. */
  readonly photo = input.required<string>();
  /** How far across the photo the person stands, 0 to 100: `PHOTO_FOCUS`. */
  readonly focus = input(50);
  readonly title = input.required<string>();
  readonly tag = input('');
  readonly heading = input('');
  readonly lead = input('');
  readonly text = input('');
  readonly facts = input<readonly Fact[]>([]);
  readonly action = input('');
  readonly busy = input(false);
  /** 1 shows the words, 0 hides them. */
  readonly fade = input(1);
  readonly corner = input(22);
  /** Room for the status bar and the menu goes in here too. */
  readonly padding = input('20 22 22 22');
  readonly act = output<void>();

  private readonly width = signal(0);
  /** Facts that would not fit at full size. */
  readonly tight = computed(() => this.facts().length > 1 && this.width() / textScale() < (this.facts().length > 2 ? 440 : 360));
  /** Larger text on a narrow panel: three facts keep one row by leaving their icons out. */
  readonly bare = computed(() => this.facts().length > 2 && textScale() > 1 && this.width() / textScale() < 340);
  readonly perRow = computed(() => Math.max(1, this.width() < 340 && !this.bare() ? this.facts().length - 1 : this.facts().length));
  /** Side by side from the left. Tight, the last column takes what is left, so only it is ever cut. */
  readonly factColumns = computed(() => {
    const cols = Array.from({ length: this.perRow() }, (_, i) => (this.tight() && i === this.perRow() - 1 ? '*' : 'auto'));
    return cols.join(',') + (this.tight() ? '' : ',*');
  });
  readonly factRows = computed(() => Array(Math.max(1, Math.ceil(this.facts().length / this.perRow()))).fill('auto').join(','));
  readonly before = signal('');
  private readonly old = viewChild<ElementRef<Image>>('old');
  private readonly now = viewChild<ElementRef<Image>>('now');
  private readonly words = viewChild<ElementRef<View>>('words');
  private readonly badge = viewChild<ElementRef<View>>('badge');
  private readonly low = viewChild<ElementRef<View>>('low');
  private readonly shade = viewChild<ElementRef<View>>('shade');
  private readonly name = viewChild<ElementRef<View>>('name');
  private size = { width: 0, height: 0 };

  /** What lies over the top of the picture down to `y` in the window: a badge that would be under it is left out. */
  keepClear(y: number): void {
    const badge = this.badge()?.nativeElement.nativeViewProtected as UIView | undefined;
    if (badge?.superview) badge.hidden = badge.superview.convertPointToView(badge.frame.origin, null).y < y;
  }
  /** Where the page's name ends across the window, to put something beside it. */
  nameEnd(): number {
    const name = this.name()?.nativeElement.nativeViewProtected as UILabel | undefined;
    return name?.superview ? name.superview.convertPointToView(name.frame.origin, null).x + name.intrinsicContentSize.width : 0;
  }

  constructor() {
    let shown = '';
    effect(() => {
      const next = this.photo();
      const from = shown;
      shown = next;
      if (!from || from === next) return void untracked(() => this.before.set(''));
      untracked(() => this.before.set(from));
      const photo = this.now()?.nativeElement;
      if (photo && from && !reduceMotion()) fadeIn(photo, MOVE.photo);
      setTimeout(() => this.fit());
    });
    let who: string | undefined;
    effect(() => {
      const next = this.heading();
      const words = this.words()?.nativeElement;
      if (words && who !== undefined && who !== next) fadeIn(words, MOVE.wordsIn);
      who = next;
    });
    effect(() => { this.focus(); untracked(() => this.fit()); });
  }

  /**
   * For a page that clips the panel natively while a list scrolls, on every frame and with no change detection: the
   * words and shade move up by `shift` to stay on the bottom edge and show at `fade`. `step` moves the name aside.
   */
  ride(shift: number, fade: number, step = 0): void {
    const native = (ref?: ElementRef<View>) => ref?.nativeElement.nativeViewProtected as UIView | undefined;
    const low = native(this.low()), shade = native(this.shade()), name = this.name()?.nativeElement;
    for (const view of [low, shade]) if (view) view.transform = CGAffineTransformMakeTranslation(0, shift);
    if (low) { low.alpha = fade; low.userInteractionEnabled = fade > 0.5; }
    // NativeScript's own property: a transform set natively is lost when the label is laid out again.
    if (name) name.translateX = step;
  }

  /** Folding changes the height on every frame. The photo keeps the size it had when the panel was open. */
  place(panel: GridLayout): void {
    const { width, height } = panel.getActualSize();
    this.width.set(width);
    const same = width === this.size.width;
    if (same && height <= this.size.height) return;
    this.size = { width, height };
    // Sizing a child while its parent is being laid out is not picked up, so it waits a turn.
    setTimeout(() => this.fit());
  }

  fit(): void {
    if (!this.size.width) return;
    for (const photo of [this.old()?.nativeElement, this.now()?.nativeElement]) {
      if (!photo) continue;
      const source = photo.imageSource;
      const at = photoFit({ width: source?.width ?? 0, height: source?.height ?? 0 }, this.size, this.focus());
      photo.width = at.width;
      photo.height = at.height;
      photo.left = at.left;
    }
  }
}

/** Larger text needs the room of a narrower panel. The words here stop growing at 1.2. */
const textScale = () => Math.max(1, Math.min(1.2, UIFontMetrics.defaultMetrics.scaledValueForValue(100) / 100));

function fadeIn(view: View, seconds: number): void {
  view.opacity = 0;
  void view.animate({ opacity: 1, duration: seconds * 1000, curve: CoreTypes.AnimationCurve.linear }).catch(() => { view.opacity = 1; });
}
