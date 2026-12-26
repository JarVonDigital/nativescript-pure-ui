import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, NgZone, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { PureIcon } from './icon';
import { PureKeepClear } from './keep-clear';
import type { IconName } from '../src/icons/icons';

export interface Fact {
  icon: IconName;
  value: string;
  label: string;
}

/** The soft edge under the page's name, as in the styles. */
const EDGE = 24;

/** The photo the last panel showed, so a new page's photo can fade in over it, in place. */
let lastPhoto = '';

/**
 * The one thing to act on, over a photo: who, why, two or three facts and one button. The page's name stays at the top.
 * Put a page action in the `top` slot (`<button class="pure-glass-photo" top>`), and tiles in the default slot.
 * On a phone it folds up to its name as the page scrolls (`.pure-stage` in pure.css).
 */
@Component({
  selector: 'pure-picture-panel',
  imports: [PureIcon],
  template: `
    <div class="photos" aria-hidden="true">
      @for (p of photos(); track p.src) {<img [src]="p.src" alt="" [class.over]="!$first" [style.object-position]="p.focus + '% 0'" />}
    </div>
    <div class="top" #name><h1>{{ title() }}</h1><ng-content select="[top]" /></div>
    <div class="words" #words>
      @for (record of [heading()]; track record) {
        <div class="record pure-words">
          @if (tag()) {<span class="tag pure-glass-photo">{{ tag() }}</span>}
          @if (record) {<h2>{{ record }}</h2>}
          @if (lead() || text()) {<p>@if (lead()) {<strong>{{ lead() }}</strong>} {{ text() }}</p>}
          @if (facts().length) {
            <ul>
              @for (f of facts(); track f.label) {
                <li><span class="chip"><pure-icon [name]="f.icon" /></span><span><strong>{{ f.value }}</strong><span class="label">{{ f.label }}</span></span></li>
              }
            </ul>
          }
        </div>
      }
      @if (action()) {<button class="act" type="button" [disabled]="busy()" (click)="act.emit()">{{ action() }}</button>}
      <ng-content />
    </div>
  `,
  styleUrl: './picture-panel.css',
  host: { '(focusin)': 'show($any($event).target)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurePicturePanel {
  /** Address of the photo. */
  readonly photo = input.required<string>();
  /** How far across the photo the person is, 0 to 100, so a narrow panel keeps them in view. */
  readonly focus = input(50);
  /** The page's name. */
  readonly title = input.required<string>();
  readonly tag = input('');
  readonly heading = input('');
  readonly lead = input('');
  readonly text = input('');
  readonly facts = input<readonly Fact[]>([]);
  readonly action = input('');
  readonly busy = input(false);
  readonly act = output<void>();

  private readonly before = signal(lastPhoto);
  protected readonly photos = computed(() => {
    const now = { src: this.photo(), focus: this.focus() };
    const before = this.before();
    return before && before !== now.src ? [{ src: before, focus: 50 }, now] : [now];
  });

  private readonly name = viewChild.required<ElementRef<HTMLElement>>('name');
  private readonly words = viewChild.required<ElementRef<HTMLElement>>('words');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly window = inject(DOCUMENT).defaultView!;

  constructor() {
    let shown = '';
    effect(() => {
      const now = this.photo();
      if (shown && shown !== now) this.before.set(shown);
      shown = lastPhoto = now;
    });

    const clear = inject(PureKeepClear);
    const zone = inject(NgZone);
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      destroyed.onDestroy(clear.add(this.words().nativeElement));
      zone.runOutsideAngular(() => {
        const [name, words] = [this.name().nativeElement, this.words().nativeElement];
        // How much of the words has gone under the page's name. The rest stays as clear, and as easy to press, as before.
        const fold = () => {
          const under = this.folds() ? name.getBoundingClientRect().bottom - words.getBoundingClientRect().top : -EDGE;
          words.style.setProperty('--under', `${Math.max(-EDGE, Math.round(under))}px`);
        };
        const size = new ResizeObserver(() => {
          this.host.style.setProperty('--tall', `${this.host.offsetHeight}px`);
          fold();
        });
        size.observe(this.host);
        this.window.addEventListener('scroll', fold, { passive: true });
        fold();
        destroyed.onDestroy(() => {
          size.disconnect();
          this.window.removeEventListener('scroll', fold);
        });
      });
    });
  }

  /** Where it is on top of the page, and folds up to its name. */
  private folds(): boolean {
    return getComputedStyle(this.host).getPropertyValue('--folds').trim() === '1';
  }

  /** Reaching a folded button with the keyboard opens the panel again. */
  protected show(target: HTMLElement): void {
    if (this.folds() && target.closest('.words') && target.matches(':focus-visible') && this.window.scrollY > 0) this.window.scrollTo({ top: 0 });
  }
}
