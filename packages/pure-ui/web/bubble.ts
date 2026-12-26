import { ChangeDetectionStrategy, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { bubbleCorners, clock, REACTIONS } from '../src/look';
import { PureIcon } from './icon';

export interface Reaction {
  emoji: string;
  count: number;
  /** The reader gave this one. */
  mine?: boolean;
}

/** The message being answered. */
export interface Quote {
  who: string;
  text: string;
}

/**
 * One message. Ask `bubbleRun()` for `first` and `last`, so messages from one person sit close and share a side.
 * `note` goes under it, such as "sent by email". Only say "seen" where it is known.
 * Turn `actions` on where people can react and answer: pressing the bubble then asks for the row that `open` shows.
 */
@Component({
  selector: 'pure-bubble',
  imports: [PureIcon],
  template: `
    @if (!mine()) {<span class="face" aria-hidden="true" [class.off]="!last()">{{ initials() }}</span>}
    <div class="column">
      @if (by() && first() && !mine()) {<span class="by">{{ by() }}</span>}
      @if (open()) {
        <div class="offer pure-glass">
          @for (emoji of offers; track emoji) {<button type="button" [attr.aria-label]="'React with ' + emoji" (click)="react.emit(emoji)">{{ emoji }}</button>}
          <button type="button" class="reply" (click)="reply.emit()">Reply</button>
        </div>
      }
      <div class="row">
        <div class="bubble {{ kind() }}" [class.waiting]="state() === 'sending'" [style.border-radius]="corners()" (click)="press()">
          @if (quote(); as q) {<span class="quote"><strong>{{ q.who }}</strong><span>{{ q.text }}</span></span>}
          @switch (kind()) {
            @case ('photo') {
              <button type="button" (click)="show($event)"><img [src]="photo()" [alt]="text() || 'Photo'" /></button>
            }
            @case ('voice') {
              <span class="sound">
                <button type="button" class="chip" [attr.aria-label]="playing() ? 'Pause' : 'Play voice message'" (click)="play($event)"><pure-icon [name]="playing() ? 'pause' : 'play'" /></button>
                <span class="ticks" aria-hidden="true">@for (on of ticks(); track $index) {<i [class.on]="on"></i>}</span>
                <span class="length">{{ length() }}</span>
                <audio #sound preload="none" [src]="src()" (timeupdate)="at.set(sound.currentTime)" (play)="playing.set(true)" (pause)="playing.set(false)" (ended)="at.set(0)"></audio>
              </span>
            }
            @case ('text') {
              @if (subject()) {<span class="subject"><pure-icon name="mail" />{{ subject() }}</span>}
              <span class="words">{{ text() }}</span>
            }
            @default {
              <button type="button" class="thing" (click)="show($event)">
                <span class="chip"><pure-icon [name]="kind() === 'card' ? 'calendar' : 'empty-page'" /></span>
                <span class="named"><strong>{{ text() }}</strong><span class="detail">{{ detail() }}</span></span>
              </button>
            }
          }
        </div>
        @if (actions()) {<button type="button" class="more" aria-label="React or reply" [attr.aria-expanded]="open()" (click)="pressed.emit()"><pure-icon name="more-horiz" /></button>}
      </div>
      @if (reactions().length) {
        <div class="reactions">
          @for (r of reactions(); track r.emoji) {
            <button type="button" [class.on]="r.mine" [attr.aria-pressed]="!!r.mine" [attr.aria-label]="r.emoji + ', ' + r.count" (click)="react.emit(r.emoji)"><span>{{ r.emoji }}@if (r.count > 1) { {{ r.count }}}</span></button>
          }
        </div>
      }
      @if (state() === 'failed') {
        <button type="button" class="failed" (click)="again.emit()">Not sent. Try again</button>
      } @else if (under()) {
        <span class="note">{{ under() }}</span>
      }
    </div>
  `,
  styleUrl: './bubble.css',
  host: { '[class.mine]': 'mine()', '[class.first]': 'first()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureBubble {
  readonly kind = input<'text' | 'photo' | 'file' | 'card' | 'voice'>('text');
  readonly mine = input(false);
  readonly first = input(true);
  readonly last = input(true);
  /** Who said it, when more than two people talk. */
  readonly by = input('');
  readonly initials = input('');
  /** The words, a file's name or a card's title. */
  readonly text = input('');
  readonly subject = input('');
  readonly detail = input('');
  readonly photo = input('');
  /** A voice message: where to play it from and how long it is. */
  readonly src = input('');
  readonly seconds = input(0);
  readonly quote = input<Quote>();
  readonly time = input('');
  readonly note = input('');
  readonly state = input<'sent' | 'sending' | 'failed'>('sent');
  readonly reactions = input<readonly Reaction[]>([]);
  /** People can react to it and answer it. */
  readonly actions = input(false);
  /** Shows the row of reactions and Reply. */
  readonly open = input(false);

  /** The bubble was pressed, to open or close that row. */
  readonly pressed = output<void>();
  readonly react = output<string>();
  readonly reply = output<void>();
  /** Its photo, file or card was pressed. */
  readonly openRef = output<void>();
  /** Send it again after it failed. */
  readonly again = output<void>();

  protected readonly offers = REACTIONS;
  protected readonly corners = computed(() => bubbleCorners(this.mine(), this.first(), this.last()).map((r) => `${r}px`).join(' '));
  protected readonly under = computed(() => (this.state() === 'sending' ? 'Sending' : [this.time(), this.note()].filter(Boolean).join(', ')));

  protected readonly playing = signal(false);
  protected readonly at = signal(0);
  protected readonly length = computed(() => clock(this.at() || this.seconds()));
  protected readonly ticks = computed(() => Array.from({ length: 24 }, (_, i) => !!this.seconds() && i < (this.at() / this.seconds()) * 24));
  private readonly sound = viewChild<ElementRef<HTMLAudioElement>>('sound');

  /** Pressing to select words does not count. */
  protected press(): void {
    if (this.actions() && !getSelection()?.toString()) this.pressed.emit();
  }

  protected show(event: Event): void {
    event.stopPropagation();
    this.openRef.emit();
  }

  protected play(event: Event): void {
    event.stopPropagation();
    const sound = this.sound()?.nativeElement;
    if (!sound) return;
    if (this.playing()) sound.pause();
    else void sound.play().catch(() => this.playing.set(false));
  }
}
