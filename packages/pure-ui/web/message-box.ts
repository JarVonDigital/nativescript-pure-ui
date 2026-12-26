import { ChangeDetectionStrategy, Component, computed, ElementRef, input, model, output, viewChild } from '@angular/core';
import { clock } from '../src/look';
import { PureIcon } from './icon';
import { Quote } from './bubble';

/** A file waiting to go. `progress` is 0 to 1 while it uploads. */
export interface Attached {
  name: string;
  picture?: string;
  progress?: number;
  failed?: boolean;
}

/**
 * Where a message is written: a glass pill that floats over the conversation and grows to five lines. Enter sends, and
 * Shift with Enter starts a new line. `quick` offers whole replies, shown until there is something in the box.
 * Leave `canAttach` and `canTalk` off until files and voice can really be sent.
 *
 * `[menu]` holds what the plus button offers: show it when `(attach)` fires. `[above]` sits inside the box, over the
 * words, such as an email's subject.
 */
@Component({
  selector: 'pure-message-box',
  imports: [PureIcon],
  template: `
    <ng-content select="[menu]" />
    @if (quick().length && empty() && !recording()) {
      <div class="quick">@for (q of quick(); track q) {<button class="pure-glass" type="button" (click)="use(q)">{{ q }}</button>}</div>
    }
    <div class="box pure-glass">
      <ng-content select="[above]" />
      @if (quote(); as q) {
        <div class="quote"><span><strong>{{ q.who }}</strong><span>{{ q.text }}</span></span><button type="button" aria-label="Do not reply to this" (click)="dropQuote.emit()"><pure-icon name="xmark" /></button></div>
      }
      @if (files().length) {
        <ul>
          @for (f of files(); track $index) {
            <li [class.failed]="f.failed">
              @if (f.picture) {<img [src]="f.picture" alt="" />}
              <span>{{ f.name }}@if (f.failed) {<small>Did not upload</small>} @else if (uploading(f)) {<progress max="1" [value]="f.progress" [attr.aria-label]="'Uploading ' + f.name"></progress>}</span>
              <button type="button" [attr.aria-label]="'Remove ' + f.name" (click)="removeFile.emit($index)"><pure-icon name="xmark" /></button>
            </li>
          }
        </ul>
      }
      @if (recording()) {
        <div class="line">
          <button class="round" type="button" aria-label="Throw the recording away" (click)="dropTalk.emit()"><pure-icon name="trash" /></button>
          <span class="live" role="status"><i></i><span class="sr-only">Recording</span><span aria-hidden="true">{{ length() }}</span></span>
          <button class="round send ready" type="button" aria-label="Send the recording" (click)="stopTalk.emit()"><pure-icon name="arrow-up" /></button>
        </div>
      } @else {
        <div class="line">
          @if (canAttach()) {<button class="round" type="button" aria-label="Add something" (click)="attach.emit()"><pure-icon name="plus" /></button>}
          <textarea #area rows="1" [class.alone]="!canAttach()" [attr.aria-label]="hint()" [placeholder]="hint()" [value]="text()" (input)="text.set(area.value)" (keydown.enter)="enter($event)"></textarea>
          @if (canTalk() && empty()) {
            <button class="round" type="button" aria-label="Record a voice message" (click)="talk.emit()"><pure-icon name="microphone" /></button>
          } @else {
            <button class="round send" type="button" [class.ready]="ready()" [attr.aria-disabled]="!ready()" [attr.aria-label]="sendLabel()" (click)="go()"><pure-icon name="arrow-up" /></button>
          }
        </div>
      }
    </div>
  `,
  styleUrl: './message-box.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureMessageBox {
  readonly hint = input('Write a message');
  readonly text = model('');
  readonly files = input<readonly Attached[]>([]);
  readonly canAttach = input(false);
  readonly canTalk = input(false);
  readonly recording = input(false);
  /** How long the recording is so far. */
  readonly seconds = input(0);
  readonly busy = input(false);
  readonly quick = input<readonly string[]>([]);
  /** The message being answered. */
  readonly quote = input<Quote>();

  readonly send = output<string>();
  readonly attach = output<void>();
  readonly removeFile = output<number>();
  readonly dropQuote = output<void>();
  /** Start recording. */
  readonly talk = output<void>();
  /** Stop and send it. */
  readonly stopTalk = output<void>();
  /** Stop and throw it away. */
  readonly dropTalk = output<void>();

  protected readonly length = computed(() => clock(this.seconds()));
  protected readonly empty = computed(() => !this.text().trim() && !this.files().length);
  protected readonly ready = computed(() => !this.empty() && !this.busy() && !this.files().some((f) => f.failed || this.uploading(f)));
  protected readonly sendLabel = computed(() => {
    if (this.busy()) return 'Sending';
    if (this.empty()) return 'Send, write something first';
    return this.ready() ? 'Send' : 'Send, the files are not ready';
  });
  private readonly area = viewChild<ElementRef<HTMLTextAreaElement>>('area');

  protected uploading(file: Attached): boolean {
    return file.progress !== undefined && file.progress < 1;
  }

  protected use(words: string): void {
    this.text.set(words);
    this.area()?.nativeElement.focus();
  }

  protected enter(event: Event): void {
    const { shiftKey, isComposing } = event as KeyboardEvent;
    // Enter also picks a word in Chinese and Japanese keyboards.
    if (shiftKey || isComposing) return;
    event.preventDefault();
    this.go();
  }

  /** The words stay in the box until the screen clears them, so a send that fails loses nothing. */
  protected go(): void {
    if (this.ready()) this.send.emit(this.text().trim());
  }
}
