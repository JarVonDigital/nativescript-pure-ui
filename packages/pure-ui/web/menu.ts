import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { PureMotion } from './motion';
import { PureIcon } from './icon';
import type { IconName } from '../src/icons/icons';
import { beside } from './beside';

export interface MenuItem {
  id: string;
  label: string;
  /** One quiet line under it. */
  about?: string;
  icon?: IconName;
  /** The key that does the same, shown at the end. */
  key?: string;
  /** Removes something: kept last, apart from the rest. */
  danger?: boolean;
}

/**
 * A short list of choices that opens beside a button: `<button (click)="menu.toggle($event)">` and
 * `<pure-menu #menu label="New" [items]="items" (chosen)="make($event)" />`. Right-click opens it where the pointer is.
 */
@Component({
  selector: 'pure-menu',
  imports: [PureIcon],
  template: `
    <div #list popover role="menu" tabindex="-1" [attr.aria-label]="label()" (toggle)="toggled($event)" (keydown)="key($event)">
      @for (i of items(); track i.id) {
        <button type="button" role="menuitem" tabindex="-1" [class.danger]="i.danger" (click)="choose(i)">
          @if (i.icon) {<pure-icon [name]="i.icon" />}
          <span><strong>{{ i.label }}</strong>@if (i.about) {<small>{{ i.about }}</small>}</span>
          @if (i.key) {<kbd>{{ i.key }}</kbd>}
        </button>
      }
    </div>
  `,
  styles: `
    div { position: fixed; inset: auto; margin: 0; min-width: 220px; max-width: min(320px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow-y: auto; padding: 6px; border: 0; border-radius: 16px; background: var(--pure-surface); color: var(--pure-text); box-shadow: var(--pure-lift), 0 0 0 1px var(--pure-border); outline: 0; --icon-size: 19px; }
    button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 6px 12px; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    button:is(:hover, :focus) { background: var(--pure-inset); outline: 0; }
    button:focus-visible { outline: 2px solid var(--pure-focus); outline-offset: -2px; }
    span { flex: 1; min-width: 0; }
    strong { font-weight: 600; }
    small { display: block; color: var(--pure-muted); font-size: 0.85rem; }
    kbd { color: var(--pure-muted); font: inherit; font-size: 0.85rem; }
    pure-icon { flex: none; color: var(--pure-muted); }
    .danger { color: var(--pure-danger); }
    button:not(.danger) + .danger { margin-top: 10px; }
    @media (pointer: coarse) { button { min-height: 48px; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureMenu {
  readonly items = input.required<readonly MenuItem[]>();
  readonly label = input.required<string>();
  readonly chosen = output<string>();

  private readonly motion = inject(PureMotion);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly state = signal(false);
  readonly open = this.state.asReadonly();
  private from?: HTMLElement;

  /** Opens under the button that was pressed, or closes. */
  toggle(event: Event): void {
    // The press that closes it reaches the button too, after the browser has already put the menu away.
    if (this.state() || (this.closedAt && event.timeStamp - this.closedAt < 250)) return this.close();
    this.show(event.currentTarget as HTMLElement);
  }

  show(button: HTMLElement): void {
    this.from = button;
    this.appear(button.getBoundingClientRect());
  }

  /** For a right-click: at the pointer. The keyboard goes back to where it was. */
  openAt(x: number, y: number): void {
    this.from = document.activeElement as HTMLElement;
    this.appear(new DOMRect(x, y, 0, 0));
  }

  private appear(at: DOMRect): void {
    const list = this.list().nativeElement;
    if (!list.matches(':popover-open')) list.showPopover();
    beside(list, at);
    this.motion.stop(list);
    this.motion.from(list, { y: -6, opacity: 0 }, 0.2);
    list.querySelector<HTMLElement>('button')?.focus();
  }

  close(): void {
    const list = this.list().nativeElement;
    if (list.matches(':popover-open')) list.hidePopover();
  }

  protected choose(item: MenuItem): void {
    this.close();
    this.chosen.emit(item.id);
  }

  private closedAt = 0;
  protected toggled(e: Event): void {
    const event = e as ToggleEvent;
    this.state.set(event.newState === 'open');
    if (event.newState === 'closed') this.closedAt = event.timeStamp;
  }

  protected key(event: KeyboardEvent): void {
    const all = [...this.list().nativeElement.querySelectorAll<HTMLElement>('button')];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (at + 1) % all.length, ArrowUp: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[event.key];
    if (event.key === 'Tab') return this.close();
    if (event.key === 'Escape') this.from?.focus();
    if (to === undefined) {
      // A letter goes to the next choice that starts with it.
      if (event.key.length !== 1 || event.metaKey || event.ctrlKey) return;
      const next = [...all.slice(at + 1), ...all.slice(0, at + 1)].find((b) => b.querySelector('strong')?.textContent?.toLowerCase().startsWith(event.key.toLowerCase()));
      next?.focus();
      return;
    }
    event.preventDefault();
    all[to]?.focus();
  }
}
