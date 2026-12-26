import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { PureMotion } from './motion';
import { PureIcon } from './icon';

let next = 0;

/**
 * A short form with one ending: book a time, add a note. In the middle of a computer's window, a sheet on a phone.
 * `<pure-quick-dialog #book heading="Book a time" yes="Book" (done)="save()">fields</pure-quick-dialog>`, then `book.open()`.
 * It stays open until you call `close()`, so a save that fails keeps what was typed. Never open one from another.
 */
@Component({
  selector: 'pure-quick-dialog',
  imports: [PureIcon],
  template: `
    <dialog #dialog [attr.aria-labelledby]="id" (close)="shut()" (cancel)="cancel($event)" (click)="outside($event)">
      @if (shown()) {
        <form (submit)="$event.preventDefault(); $event.stopPropagation(); ready() && !busy() && done.emit()" novalidate>
          <header><h2 [id]="id">{{ heading() }}</h2><button class="x" type="button" aria-label="Close" [disabled]="busy()" (click)="close()"><pure-icon name="xmark" /></button></header>
          <div class="body"><ng-content /></div>
          @if (problem(); as text) {<p class="pure-error" role="alert">{{ text }}</p>}
          <footer>
            <div class="more"><ng-content select="[more]" /></div>
            <button class="pure-btn" type="button" [disabled]="busy()" (click)="close()">{{ no() }}</button>
            <button class="pure-btn primary" type="submit" [disabled]="!ready() || busy()">{{ yes() }}</button>
          </footer>
        </form>
      }
    </dialog>
  `,
  styles: `
    dialog { width: min(520px, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); padding: 0; border: 0; border-radius: var(--pure-radius-panel); background: var(--pure-surface); color: var(--pure-text); box-shadow: var(--pure-lift); overflow: hidden; }
    dialog::backdrop { background: var(--pure-scrim); }
    form { display: flex; flex-direction: column; max-height: calc(100dvh - 2rem); }
    header { display: flex; align-items: center; gap: 12px; padding: 1.1rem 1rem 0.5rem 1.5rem; }
    h2 { flex: 1; margin: 0; font-size: 1.3rem; overflow-wrap: anywhere; }
    .x { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--pure-inset); color: inherit; cursor: pointer; }
    .body { display: grid; gap: 16px; padding: 0.5rem 1.5rem 1rem; overflow-y: auto; overscroll-behavior: contain; }
    .pure-error { margin: 0; padding: 0 1.5rem; }
    footer { display: flex; justify-content: flex-end; gap: 8px; padding: 8px 1.5rem 1.5rem; }
    .more { flex: 1; }
    @media (max-width: 760px) {
      dialog { width: 100%; max-width: none; max-height: 92dvh; margin: auto 0 0; border-radius: var(--pure-radius-panel) var(--pure-radius-panel) 0 0; }
      form { max-height: 92dvh; }
      header { padding-left: 1rem; }
      .body, .pure-error { padding-inline: 1rem; }
      footer { flex-direction: column-reverse; padding: 8px 1rem max(1rem, env(safe-area-inset-bottom)); }
      .more:empty { display: none; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureQuickDialog {
  readonly heading = input.required<string>();
  /** The main button says what happens: "Book", "Add note". */
  readonly yes = input.required<string>();
  readonly no = input('Cancel');
  /** Enough is filled in. */
  readonly ready = input(true);
  readonly busy = input(false);
  /** Why the last try failed. */
  readonly problem = input<string | null>(null);
  /** The main button, or Return in a field. */
  readonly done = output<void>();
  readonly closed = output<void>();

  private readonly motion = inject(PureMotion);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly id = `pure-quick-${++next}`;
  protected readonly shown = signal(false);

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    this.shown.set(true);
    this.motion.afterRender(() => {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('.body :is(input, select, textarea, button):not([type=hidden])')?.focus();
      const phone = matchMedia('(max-width: 760px)').matches;
      this.motion.from(dialog, { y: phone ? 80 : 14, opacity: 0 }, 0.3);
    });
  }

  /** The keyboard goes to the first field, or to one that has just appeared. */
  focusFirst(css = ':is(input, select, textarea, button):not([type=hidden])'): void {
    this.motion.afterRender(() => this.dialog().nativeElement.querySelector<HTMLElement>(`.body ${css}`)?.focus());
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  protected shut(): void {
    this.shown.set(false);
    this.closed.emit();
  }

  protected cancel(event: Event): void {
    // A file or a list inside can send one too.
    if (event.target === this.dialog().nativeElement && this.busy()) event.preventDefault();
  }

  /** Beside it puts it away, unless something was typed: that would be lost. */
  protected outside(event: MouseEvent): void {
    const dialog = this.dialog().nativeElement;
    if (event.target !== dialog || this.busy()) return;
    const typed = [...dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')].some((f) => !['checkbox', 'radio'].includes(f.type) && f.value !== f.defaultValue);
    if (!typed) this.close();
  }
}
