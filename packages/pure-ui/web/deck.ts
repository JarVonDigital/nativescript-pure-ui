import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, TemplateRef, afterNextRender, computed, contentChild, effect, inject, input, model, signal, untracked, viewChild } from '@angular/core';
import { MOVE, PULL, pullLook, pullNeedle } from '../src/look';
import { PureMotion } from './motion';
import { PureIcon } from './icon';
import { type PullAxis, pullable } from './pull';

/**
 * A white block that keeps its height and shows one item at a time. It is pulled with resistance, up and down beside a
 * picture and sideways where the page itself scrolls, as on a phone, and goes to the next item or springs back. Arrows and arrow keys do the same.
 * The item is an `<ng-template let-i>` for its place. A part marked `face` goes before the heading, `foot` stays under the items.
 */
@Component({
  selector: 'pure-deck',
  imports: [PureIcon, NgTemplateOutlet],
  template: `
    <header>
      <ng-content select="[face]" />
      <h2>{{ heading() }}</h2>
      @if (count() > 1) {
        <span class="place" aria-live="polite">{{ index() + 1 }} of {{ count() }}</span>
        <button type="button" aria-label="Earlier" [attr.aria-disabled]="!index()" (click)="step(-1)"><pure-icon [name]="axis() === 'y' ? 'nav-arrow-up' : 'nav-arrow-left'" /></button>
        <button type="button" aria-label="Next" [attr.aria-disabled]="index() >= count() - 1" (click)="step(1)"><pure-icon [name]="axis() === 'y' ? 'nav-arrow-down' : 'nav-arrow-right'" /></button>
      }
    </header>
    <div class="view">
      <div class="track" #track>
        @for (i of near(); track i) {
          <div class="item" [class.on]="i === index()" [style.--away.%]="(i - index()) * 100" [attr.inert]="i === index() ? null : ''">
            <ng-container [ngTemplateOutlet]="item()" [ngTemplateOutletContext]="{ $implicit: i }" />
          </div>
        }
      </div>
    </div>
    @if (count() > 1) {<div class="rail" aria-hidden="true"><i #needle></i></div>}
    <ng-content select="[foot]" />
  `,
  styleUrl: './deck.css',
  host: {
    role: 'group',
    tabindex: '0',
    '[class.one]': 'count() < 2',
    '[class.sideways]': "axis() === 'x'",
    '[attr.aria-label]': 'label() || heading()',
    '(keydown)': 'key($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureDeck {
  readonly heading = input.required<string>();
  /** The block's name, where the heading changes with the item. */
  readonly label = input('');
  readonly count = input.required<number>();
  readonly index = model(0);
  protected readonly item = contentChild.required(TemplateRef);

  private readonly motion = inject(PureMotion);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  private readonly needle = viewChild<ElementRef<HTMLElement>>('needle');
  private readonly phone = matchMedia('(max-width: 860px)');
  protected readonly axis = signal<PullAxis>(this.phone.matches ? 'x' : 'y');
  /** The one shown, and those that come in from either side. */
  protected readonly near = computed(() => [-1, 0, 1].map((n) => this.index() + n).filter((i) => i >= 0 && i < this.count()));
  /** How far the item is from its place, in px. */
  private away = 0;

  constructor() {
    const turned = () => {
      this.motion.stop(this.track().nativeElement);
      this.motion.set(this.track().nativeElement, { translate: '0px 0px' });
      this.away = 0;
      this.axis.set(this.phone.matches ? 'x' : 'y');
    };
    this.phone.addEventListener('change', turned);
    inject(DestroyRef).onDestroy(() => this.phone.removeEventListener('change', turned));

    let before: number | undefined;
    effect(() => {
      const now = this.index(), was = before;
      before = now;
      if (was !== undefined && was !== now) untracked(() => this.motion.afterRender(() => this.settle(now > was ? 1 : -1)));
    });
    effect(() => {
      const at = this.count() > 1 ? (this.index() / (this.count() - 1)) * 100 : 0;
      const needle = this.needle()?.nativeElement;
      if (needle) this.motion.to(needle, { [this.axis() === 'y' ? 'top' : 'left']: `${at}%`, [this.axis() === 'y' ? 'left' : 'top']: 'auto' }, MOVE.needle);
    });

    const zone = inject(NgZone);
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      const end = zone.runOutsideAngular(() =>
        pullable(this.host, {
          axis: () => this.axis(),
          can: (by) => this.can(by),
          grab: () => {
            for (const el of [this.track().nativeElement, ...this.items()]) this.motion.stop(el);
            return (this.away = this.where());
          },
          show: (shown) => this.show(shown),
          go: (by) => {
            if (by && this.can(by)) this.motion.inApp(() => this.index.update((i) => i + by));
            else this.settle(0);
          },
        }),
      );
      destroyed.onDestroy(end);
    });
  }

  protected step(by: -1 | 1): void {
    if (this.can(by)) this.index.update((i) => i + by);
  }

  protected key(e: KeyboardEvent): void {
    if ((e.target as Element).closest('input, textarea')) return;
    const by = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as const)[e.key as 'ArrowUp'] as -1 | 1 | undefined;
    if (!by) return;
    e.preventDefault();
    this.step(by);
  }

  private can(by: -1 | 1): boolean {
    const to = this.index() + by;
    return to >= 0 && to < this.count();
  }

  private items(): HTMLElement[] {
    return [...this.track().nativeElement.children] as HTMLElement[];
  }

  private show(shown: number): void {
    if (this.motion.reduced) return;
    this.away = shown;
    this.motion.set(this.track().nativeElement, { translate: this.offset(shown) });
    const on = this.track().nativeElement.querySelector<HTMLElement>('.on');
    const look = pullLook(shown);
    if (on) this.motion.set(on, { opacity: `${look.opacity}`, scale: `${look.scale}` });
    const needle = this.needle()?.nativeElement;
    const { move, long } = pullNeedle(shown);
    if (needle) this.motion.set(needle, { translate: this.offset(move), '--long': `${long}px` });
  }

  /** Glides to its place, from the item it left (`by`) or from where it was let go (0). */
  private settle(by: -1 | 0 | 1): void {
    const track = this.track().nativeElement;
    const needle = this.needle()?.nativeElement;
    this.motion.stop(track);
    this.motion.set(track, { translate: this.offset(this.where() + by * (this.axis() === 'y' ? track.offsetHeight : track.offsetWidth)) });
    this.away = 0;
    const glide = { seconds: PULL.seconds, curve: MOVE.panel.curve };
    this.motion.to(track, { translate: '0px 0px' }, glide);
    for (const item of this.items()) this.motion.to(item, { opacity: '1', scale: '1' }, glide);
    if (needle) this.motion.to(needle, { translate: '0px 0px', '--long': '3px' }, MOVE.needle);
  }

  private offset(px: number): string {
    return this.axis() === 'y' ? `0px ${px}px` : `${px}px 0px`;
  }

  /** How far the track is from its place on screen now, in px, also in the middle of a glide. */
  private where(): number {
    const parts = getComputedStyle(this.track().nativeElement).translate.split(' ');
    return parseFloat(parts[this.axis() === 'y' ? 1 : 0] ?? '0') || 0;
  }
}
