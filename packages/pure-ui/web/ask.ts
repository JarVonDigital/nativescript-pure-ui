import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, Injectable, computed, effect, inject, signal, viewChild } from '@angular/core';
import { PureMotion } from './motion';

export interface Question {
  /** A whole question with its details: "Move the review to Tuesday at 10?" */
  title: string;
  /** What goes with it, or what stays. */
  text?: string;
  /** Says what happens: "Move it", "Delete file". Never "OK". */
  yes: string;
  /** Says what is kept: "Put it back", "Keep file". */
  no: string;
  /** Removes something. No button is chosen in advance, so Return alone cannot delete. */
  danger?: boolean;
  /** Large and final: the word to type first, such as its name. */
  type?: string;
  /** The thing it is about. The question opens beside it. `pressed` is the button that was just pressed. Left out: in the middle. */
  at?: Element | 'pressed';
}

const PRESSED = 'button, a, select, summary, [role="menuitem"]';

/** Asks before something that needs it. `await ask.ask({...})` is true only when the person pressed the yes button. */
@Injectable({ providedIn: 'root' })
export class PureAsk {
  private readonly current = signal<Question | undefined>(undefined);
  private settle?: (yes: boolean) => void;
  private pressed?: Element;
  readonly question = this.current.asReadonly();

  constructor() {
    // Safari does not focus a button that is pressed, so what was pressed is remembered here, before the button acts.
    const document = inject(DOCUMENT);
    const remember = (e: Event) => (this.pressed = (e.target as Element | null)?.closest?.(PRESSED) ?? undefined);
    for (const event of ['click', 'change']) document.addEventListener(event, remember, true);
    inject(DestroyRef).onDestroy(() => {
      for (const event of ['click', 'change']) document.removeEventListener(event, remember, true);
    });
  }

  ask(question: Question): Promise<boolean> {
    // A second question replaces the first, which counts as "no".
    this.settle?.(false);
    this.current.set({ ...question, at: question.at === 'pressed' ? this.pressed : question.at });
    return new Promise((resolve) => (this.settle = resolve));
  }

  answer(yes: boolean): void {
    const settle = this.settle;
    this.settle = undefined;
    this.current.set(undefined);
    settle?.(yes);
  }
}

/** Where the questions of `PureAsk` show. One, in the shell. */
@Component({
  selector: 'pure-ask',
  template: `
    <dialog #dialog tabindex="-1" aria-labelledby="pure-ask-title" [attr.aria-describedby]="shown()?.text ? 'pure-ask-text' : null" [class.near]="!!shown()?.at" (cancel)="$event.preventDefault(); ask.answer(false)" (click)="outside($event)">
      @if (shown(); as q) {
        <form (submit)="$event.preventDefault(); yes()">
          <h2 id="pure-ask-title">{{ q.title }}</h2>
          @if (q.text) {<p id="pure-ask-text">{{ q.text }}</p>}
          @if (q.type) {
            <label class="pure-field">Type {{ q.type }} to delete<input #typed autocomplete="off" autocapitalize="none" spellcheck="false" [value]="said()" (input)="said.set(typed.value)" /></label>
          }
          <div class="answers">
            <button class="pure-btn no" type="button" (click)="ask.answer(false)">{{ q.no }}</button>
            <button class="pure-btn yes" [class.primary]="!q.danger" [class.danger]="q.danger" type="submit" [disabled]="!ready()">{{ q.yes }}</button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    dialog { width: min(420px, calc(100vw - 2rem)); padding: 1.35rem 1.5rem 1.5rem; border: 0; border-radius: var(--pure-radius-panel); background: var(--pure-surface); color: var(--pure-text); box-shadow: var(--pure-lift); outline: 0; }
    dialog.near { position: fixed; margin: 0; width: min(340px, calc(100vw - 2rem)); padding: 1.1rem 1.25rem 1.25rem; }
    dialog::backdrop { background: var(--pure-scrim); }
    dialog.near::backdrop { background: transparent; }
    h2 { margin: 0; font-size: 1.15rem; line-height: 1.35; overflow-wrap: anywhere; }
    .near h2 { font-size: 1.02rem; }
    p { margin: 0.5rem 0 0; color: var(--pure-muted); white-space: pre-line; }
    .pure-field { margin-top: 1rem; }
    .answers { display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px; }
    .near .answers { margin-top: 16px; }
    .yes.danger:not(:disabled) { border-color: var(--pure-danger); }
    @media (max-width: 760px) {
      .answers { flex-direction: column-reverse; }
      .answers .pure-btn { width: 100%; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureAskDialog {
  protected readonly ask = inject(PureAsk);
  private readonly motion = inject(PureMotion);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly said = signal('');
  protected readonly shown = this.ask.question;
  protected readonly ready = computed(() => {
    const word = this.shown()?.type;
    return !word || this.said().trim().toLowerCase() === word.trim().toLowerCase();
  });

  constructor() {
    effect(() => {
      const question = this.shown();
      this.said.set('');
      this.motion.afterRender(() => this.show(question));
    });
  }

  protected yes(): void {
    if (this.ready()) this.ask.answer(true);
  }

  protected outside(event: MouseEvent): void {
    if (event.target !== this.dialog().nativeElement) return;
    const box = this.dialog().nativeElement.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) this.ask.answer(false);
  }

  private show(question?: Question): void {
    const dialog = this.dialog().nativeElement;
    if (!question) return dialog.close();
    if (!dialog.open) dialog.showModal();
    this.place(dialog, question.at);
    this.motion.stop(dialog);
    this.motion.from(dialog, { y: 8, opacity: 0 }, 0.24);
    if (question.type) dialog.querySelector('input')?.focus();
    else if (question.danger) dialog.focus();
    else dialog.querySelector<HTMLElement>('.yes')?.focus();
  }

  /** Under the thing it is about, or over it when there is no room, and always inside the window. */
  private place(dialog: HTMLElement, at?: Question['at']): void {
    dialog.style.left = dialog.style.top = '';
    if (!(at instanceof Element) || !at.isConnected) return;
    const thing = at.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = dialog;
    const under = thing.bottom + 8;
    const top = under + height < innerHeight - 16 ? under : thing.top - 8 - height;
    dialog.style.left = `${Math.max(16, Math.min(thing.left, innerWidth - width - 16))}px`;
    dialog.style.top = `${Math.max(16, Math.min(top, innerHeight - height - 16))}px`;
  }
}
