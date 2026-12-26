import { ChangeDetectionStrategy, Component, DOCUMENT, ElementRef, OnDestroy, inject, input, signal } from '@angular/core';
import type { IconName } from '../src/icons/icons';
import { PureIcon } from './icon';

/** When any tooltip last closed, so the next one along a bar opens at once. */
let lastClosed = 0;

/**
 * A button that is only an icon. Its name shows on hover, on keyboard focus and on press and hold,
 * and is always there for screen readers. One that cannot be used yet can still be reached, and says why.
 */
@Component({
  selector: 'button[pureIcon], a[pureIcon]',
  imports: [PureIcon],
  template: `
    <pure-icon [name]="pureIcon()" />
    @if (words()) {<span class="word">{{ label() }}</span>} @else {<span class="sr-only">{{ label() }}</span>}
    @if (blocked(); as why) {<span class="sr-only">. {{ why }}</span>}
    <ng-content />
    @if (tip(); as at) {
      <span class="tip" [style.left.px]="at.x" [style.top.px]="at.y" [class.above]="at.above" aria-hidden="true">
        {{ blocked() || label() }}@if (shortcut() && !blocked()) {<kbd>{{ shortcut() }}</kbd>}
      </span>
    }
  `,
  styleUrl: './icon-button.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.on]': 'on()',
    '[class.words]': 'words()',
    '[attr.aria-disabled]': 'blocked() ? true : null',
    '(pointerenter)': 'hover($any($event))',
    '(pointerleave)': 'close()',
    '(pointerdown)': 'press($any($event))',
    '(pointerup)': 'release()',
    '(pointercancel)': 'close()',
    '(focus)': 'focus()',
    '(blur)': 'close()',
    '(keydown.escape)': 'escape($event)',
    '(contextmenu)': 'held && $event.preventDefault()',
  },
})
export class PureIconButton implements OnDestroy {
  readonly pureIcon = input.required<IconName>();
  readonly label = input.required<string>();
  readonly shortcut = input<string>();
  readonly on = input(false);
  /** Shows the name under the icon. */
  readonly words = input(false);
  /** Why it cannot be used right now. */
  readonly blocked = input<string | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly view = inject(DOCUMENT).defaultView!;
  protected readonly tip = signal<{ x: number; y: number; above: boolean } | null>(null);
  protected held = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Ahead of the button's own click: a blocked button does nothing, and a long press only shows its name.
    this.host.addEventListener(
      'click',
      (e) => {
        if (!this.blocked() && !this.held) return;
        this.held = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      { capture: true },
    );
  }

  protected hover(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    this.later(Date.now() - lastClosed < 300 ? 0 : 400);
  }

  protected press(e: PointerEvent): void {
    this.close();
    this.held = false;
    if (e.pointerType !== 'touch') return;
    this.timer = setTimeout(() => {
      this.held = true;
      this.open();
    }, 450);
  }

  protected release(): void {
    clearTimeout(this.timer);
    if (this.held) this.timer = setTimeout(() => this.close(), 900);
  }

  protected focus(): void {
    if (this.host.matches(':focus-visible')) this.open();
  }

  protected escape(e: Event): void {
    if (!this.tip()) return;
    e.stopPropagation();
    this.close();
  }

  private later(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.open(), ms);
  }

  private open(): void {
    if (this.words() && !this.shortcut() && !this.blocked()) return;
    const r = this.host.getBoundingClientRect();
    const above = r.bottom + 44 > this.view.innerHeight;
    // Kept off the window's edges; the longest names are about 220 pixels.
    const x = Math.min(this.view.innerWidth - 116, Math.max(116, r.left + r.width / 2));
    this.tip.set({ x, y: above ? r.top - 6 : r.bottom + 6, above });
  }

  protected close(): void {
    clearTimeout(this.timer);
    if (this.tip()) lastClosed = Date.now();
    this.tip.set(null);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }
}
