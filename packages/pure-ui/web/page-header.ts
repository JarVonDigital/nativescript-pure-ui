import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output, untracked, viewChild } from '@angular/core';
import type { IconName } from '../src/icons/icons';
import { MOVE } from '../src/look';
import { PureIconButton } from './icon-button';
import { PureMotion } from './motion';

export interface HeaderPage {
  id: string;
  label: string;
  /** Its address, so it can open in a new tab. Without one it is a button. */
  href?: string;
}

export interface HeaderTool extends HeaderPage {
  icon: IconName;
  /** What it opens is open. */
  on?: boolean;
}

/**
 * The line at the top of a page: where you are, the pages of that place, and a few icons at the end. Flat, with a line
 * under the open page and no boxes. A plain press is told to the app, which goes there its own way:
 * `<pure-page-header name="Clients" [pages]="pages" current="leads" (opened)="go($event)" />`.
 */
@Component({
  selector: 'pure-page-header',
  imports: [PureIconButton],
  template: `
    @if (name()) {<strong class="name" [title]="name()">{{ name() }}</strong>}
    @if (pages().length) {
      <nav #row [attr.aria-label]="name()">
        @for (p of pages(); track p.id) {
          @let open = p.id === current();
          @if (p.href; as to) {
            <a class="page" [href]="to" [attr.aria-current]="open ? (inside() ? 'true' : 'page') : null" (click)="press($event, p)">{{ p.label }}@if (open) {<i class="line"></i>}</a>
          } @else {
            <button class="page" type="button" [attr.aria-current]="open ? (inside() ? 'true' : 'page') : null" (click)="press($event, p)">{{ p.label }}@if (open) {<i class="line"></i>}</button>
          }
        }
      </nav>
    }
    @if (tools().length) {
      <div class="tools">
        @for (t of tools(); track t.id) {
          @if (t.href; as to) {<a [href]="to" [pureIcon]="t.icon" [label]="t.label" [on]="!!t.on" (click)="press($event, t)"></a>}
          @else {<button type="button" [pureIcon]="t.icon" [label]="t.label" [on]="!!t.on" (click)="press($event, t)"></button>}
        }
      </div>
    }
  `,
  styleUrl: './page-header.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurePageHeader {
  readonly name = input('');
  readonly pages = input<readonly HeaderPage[]>([]);
  /** The id of the open page. */
  readonly current = input<string>();
  /** Something inside the open page is open, such as one record of its list. */
  readonly inside = input(false);
  readonly tools = input<readonly HeaderTool[]>([]);
  /** A page or an icon was pressed. */
  readonly opened = output<HeaderPage | HeaderTool>();

  private readonly motion = inject(PureMotion);
  private readonly row = viewChild<ElementRef<HTMLElement>>('row');
  private last?: { set: string; id?: string };

  constructor() {
    effect(() => {
      const now = { set: this.pages().map((p) => p.id).join(), id: this.current() };
      const before = untracked(() => this.last);
      this.last = now;
      if (before?.set === now.set && before.id === now.id) return;
      this.motion.afterRender(() => this.show(before?.set === now.set ? before.id : undefined));
    });
  }

  protected press(event: MouseEvent, item: HeaderPage | HeaderTool): void {
    // With a key held, or another button, the browser opens the address itself.
    if (item.href && (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    this.opened.emit(item);
  }

  /** Brings the open page into view, and its line over from the page before. */
  private show(before?: string): void {
    const row = this.row()?.nativeElement;
    if (!row) return;
    const at = (id?: string) => row.querySelectorAll<HTMLElement>('.page')[this.pages().findIndex((p) => p.id === id)];
    const [from, to] = [at(before), at(this.current())];
    const line = to?.querySelector<HTMLElement>('.line');
    if (!line) return;
    if (row.scrollWidth > row.clientWidth) row.scrollLeft = to.offsetLeft - row.offsetLeft - (row.clientWidth - to.offsetWidth) / 2;
    if (!from || this.motion.reduced) return;
    const pad = to.offsetWidth - line.offsetWidth;
    this.motion.set(line, { translate: `${from.offsetLeft - to.offsetLeft}px`, scale: `${(from.offsetWidth - pad) / line.offsetWidth} 1` });
    this.motion.to(line, { translate: '0px', scale: '1 1' }, { seconds: MOVE.fold, curve: MOVE.panel.curve });
  }
}
