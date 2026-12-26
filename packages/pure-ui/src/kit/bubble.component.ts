import { Component, NO_ERRORS_SCHEMA, NgZone, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import { GlassDirective } from '../directives/glass.directive';
import { PressableDirective } from '../directives/pressable.directive';
import { playHaptic } from '../device/haptics';
import { REACTIONS, bubbleCorners, clock } from '../look';

export interface Reaction { emoji: string; count: number; /** The reader gave this one. */ mine?: boolean }

/** The message being answered. */
export interface Quote { who: string; text: string }

/**
 * One message. Ask `bubbleRun()` for `first` and `last`, so messages from one person sit close and share a side.
 * `note` goes under it, such as "sent by email". Only say "seen" where it is known.
 * Turn `actions` on where people can react and answer: holding the bubble then asks for the row that `open` shows.
 */
@Component({
  selector: 'pure-bubble',
  standalone: true,
  imports: [GlassDirective, PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .face { width: 28; height: 28; border-radius: 14; background-color: var(--pure-done); }
    .face-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 12; color: var(--pure-text); ios-a11y-max-font-scale: 1.2; }
    .by { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 13; color: var(--pure-muted); margin: 0 0 4 4; }
    .bubble { background-color: var(--pure-inset); }
    .mine .bubble { background-color: var(--pure-accent); }
    .words { font-size: 16; color: var(--pure-text); }
    .mine .words { color: var(--pure-on-accent); }
    .bold { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); }
    .fine { font-size: 14; }
    .sign { width: 20; height: 20; tint-color: var(--pure-text); }
    .mine .sign { tint-color: var(--pure-on-accent); }
    .rule { height: 1; opacity: 0.25; background-color: var(--pure-text); margin: 8 0; }
    .mine .rule { background-color: var(--pure-on-accent); }
    .foot-rule { margin: 0 0 11 0; }
    .quoted { border-radius: 10; padding: 7 11; background-color: rgba(120, 124, 130, 0.16); }
    .mine .quoted { background-color: rgba(255, 255, 255, 0.16); }
    .chip { width: 44; height: 44; border-radius: 12; background-color: var(--pure-surface); }
    .chip.round { border-radius: 22; }
    .mine .chip { background-color: rgba(255, 255, 255, 0.18); }
    .tick { width: 2; border-radius: 1; margin-right: 3; opacity: 0.45; background-color: var(--pure-text); }
    .tick.on { opacity: 1; }
    .mine .tick { background-color: var(--pure-on-accent); }
    .offer { height: 44; padding: 0 6; margin-bottom: 6; }
    .offer-emoji { font-size: 22; width: 44; height: 44; text-align: center; }
    .offer-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-text); padding: 0 12; }
    .given { height: 28; border-radius: 14; padding: 0 9; margin-right: 4; font-size: 13; color: var(--pure-text); background-color: var(--pure-sunken); border-width: 2; border-color: var(--pure-surface); }
    .given.on { background-color: var(--pure-accent-soft); }
    .bubble-note { font-size: 13; color: var(--pure-muted); margin: 5 4 0 4; }
    .failed { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 14; color: var(--pure-danger); padding: 11 4; }
  `,
  template: `
    <GridLayout [columns]="mine() ? '54,*' : 'auto,*,30'" [class]="mine() ? 'mine' : 'theirs'" [marginTop]="first() ? 14 : 3">
      @if (!mine()) {
        <GridLayout class="face" [visibility]="last() ? 'visible' : 'hidden'" verticalAlignment="bottom" marginRight="8" accessibilityHidden="true"><Label [text]="initials()" class="face-word" horizontalAlignment="center" verticalAlignment="center"></Label></GridLayout>
      }
      <StackLayout col="1" [horizontalAlignment]="mine() ? 'right' : 'left'">
        @if (by() && first() && !mine()) { <Label [text]="by()" class="by"></Label> }
        @if (open()) {
          <StackLayout orientation="horizontal" class="offer" pureGlass [horizontalAlignment]="mine() ? 'right' : 'left'">
            @for (emoji of offers; track emoji) { <Label [text]="emoji" class="offer-emoji" verticalAlignment="center" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="'React with ' + emoji" (tap)="give(emoji)"></Label> }
            <Label text="Reply" class="offer-word" height="44" purePressable accessible="true" accessibilityRole="button" (tap)="reply.emit()"></Label>
          </StackLayout>
        }
        <StackLayout class="bubble" [horizontalAlignment]="mine() ? 'right' : 'left'" [opacity]="state() === 'sending' ? 0.6 : 1"
          [borderTopLeftRadius]="corners()[0]" [borderTopRightRadius]="corners()[1]" [borderBottomRightRadius]="corners()[2]" [borderBottomLeftRadius]="corners()[3]"
          accessible="true" [accessibilityRole]="kind() === 'text' ? 'none' : 'button'" [accessibilityLabel]="spoken()" [accessibilityHint]="actions() ? 'Hold to react or reply' : ''" (tap)="press()" (longPress)="hold($any($event))">
          @if (quote(); as q) {
            <StackLayout class="quoted" [margin]="kind() === 'text' ? '10 12 0 12' : '10 12'">
              <Label [text]="q.who" class="words bold fine"></Label>
              <Label [text]="q.text" class="words fine" textWrap="true" maxLines="2"></Label>
            </StackLayout>
          }
          @switch (kind()) {
            @case ('text') {
              <StackLayout padding="10 15">
                @if (subject()) {
                  <GridLayout columns="auto,*"><Image src="sys://envelope" class="sign" width="16" height="16" stretch="aspectFit" marginRight="7"></Image><Label col="1" [text]="subject()" class="words bold fine" textWrap="true"></Label></GridLayout>
                  <StackLayout class="rule"></StackLayout>
                }
                <Label [text]="text()" class="words" textWrap="true"></Label>
              </StackLayout>
            }
            @case ('photo') { <Image [src]="photo()" width="236" height="168" decodeWidth="708" decodeHeight="504" stretch="aspectFill" loadMode="async"></Image> }
            @case ('voice') {
              <StackLayout orientation="horizontal" padding="8 16 8 8">
                <GridLayout class="chip round"><Image [src]="playing() ? 'sys://pause.fill' : 'sys://play.fill'" class="sign" stretch="aspectFit" horizontalAlignment="center" verticalAlignment="center"></Image></GridLayout>
                <StackLayout orientation="horizontal" height="26" verticalAlignment="center" marginLeft="12">
                  @for (on of ticks(); track $index) { <StackLayout [class]="on ? 'tick on' : 'tick'" [height]="wave[$index]" verticalAlignment="center"></StackLayout> }
                </StackLayout>
                <Label [text]="length()" class="words fine" verticalAlignment="center" marginLeft="9"></Label>
              </StackLayout>
            }
            @default {
              <StackLayout>
              <GridLayout columns="auto,*" padding="12 18 12 12">
                <GridLayout class="chip"><Image [src]="kind() === 'card' ? 'sys://calendar' : 'sys://doc'" class="sign" stretch="aspectFit" horizontalAlignment="center" verticalAlignment="center"></Image></GridLayout>
                <StackLayout col="1" marginLeft="12" verticalAlignment="center">
                  <Label [text]="text()" class="words bold" textWrap="true" maxLines="2"></Label>
                  @if (detail()) { <Label [text]="detail()" class="words fine" textWrap="true" maxLines="2"></Label> }
                </StackLayout>
              </GridLayout>
              @if (foot()) {
                <StackLayout class="rule foot-rule"></StackLayout>
                <GridLayout columns="*,auto" padding="0 16 11 16">
                  <Label [text]="foot()" class="words bold fine" textWrap="true"></Label>
                  <Label col="1" [text]="'Open ' + cardName().toLowerCase()" class="words bold fine" marginLeft="12"></Label>
                </GridLayout>
              }
              </StackLayout>
            }
          }
        </StackLayout>
        @if (reactions().length) {
          <StackLayout orientation="horizontal" margin="-9 4 0 4" [horizontalAlignment]="mine() ? 'right' : 'left'">
            @for (r of reactions(); track r.emoji) {
              <Label [text]="r.count > 1 ? r.emoji + ' ' + r.count : r.emoji" [class]="r.mine ? 'given on' : 'given'" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="r.emoji + ', ' + r.count" [accessibilityState]="r.mine ? 'selected' : null" (tap)="give(r.emoji)"></Label>
            }
          </StackLayout>
        }
        @if (state() === 'failed') {
          <Label text="Not sent. Try again" class="failed" [horizontalAlignment]="mine() ? 'right' : 'left'" purePressable accessible="true" accessibilityRole="button" (tap)="again.emit()"></Label>
        } @else if (under()) {
          <Label [text]="under()" class="bubble-note" textWrap="true" [horizontalAlignment]="mine() ? 'right' : 'left'"></Label>
        }
      </StackLayout>
    </GridLayout>
  `,
})
export class BubbleComponent implements OnDestroy {
  readonly kind = input<'text' | 'photo' | 'file' | 'card' | 'voice'>('text');
  /** What a `card` is, such as Event: read aloud, and in its "Open event". */
  readonly cardName = input('Card');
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
  /** A line under a card, such as its day and time. */
  readonly foot = input('');
  readonly photo = input('');
  /** A voice message: an https address or a file path, and how long it is. */
  readonly src = input('');
  readonly seconds = input(0);
  readonly quote = input<Quote>();
  readonly time = input('');
  readonly note = input('');
  readonly state = input<'sent' | 'sending' | 'failed'>('sent');
  readonly reactions = input<readonly Reaction[]>([]);
  readonly actions = input(false);
  /** Shows the row of reactions and Reply. */
  readonly open = input(false);

  /** The bubble was held, to open or close that row. */
  readonly pressed = output<void>();
  readonly react = output<string>();
  readonly reply = output<void>();
  /** Its photo, file or card was pressed. */
  readonly openRef = output<void>();
  /** Send it again after it failed. */
  readonly again = output<void>();

  readonly offers = REACTIONS;
  /** The shape of a voice message's marks. Not its sound: that is not measured. */
  readonly wave = [4, 9, 14, 8, 18, 22, 12, 16, 24, 18, 10, 14, 20, 26, 16, 8, 12, 20, 14, 18, 9, 13, 7, 4];
  readonly corners = computed(() => bubbleCorners(this.mine(), this.first(), this.last()));
  readonly under = computed(() => (this.state() === 'sending' ? 'Sending' : [this.time(), this.note()].filter(Boolean).join(', ')));
  readonly playing = signal(false);
  private readonly at = signal(0);
  readonly length = computed(() => clock(this.at() || this.seconds()));
  readonly ticks = computed(() => this.wave.map((_, i) => !!this.seconds() && i < (this.at() / this.seconds()) * 24));
  readonly spoken = computed(() => {
    const what = { text: '', photo: 'Photo', file: 'File', card: this.cardName(), voice: `Voice message, ${clock(this.seconds())}` }[this.kind()];
    const quote = this.quote();
    return [this.mine() ? 'You' : this.by(), quote && `answering ${quote.who}`, this.subject(), what, this.text(), this.detail(), this.foot()].filter(Boolean).join(', ');
  });

  private readonly zone = inject(NgZone);
  private player?: AVPlayer;
  private timer?: ReturnType<typeof setInterval>;

  press(): void {
    if (this.kind() === 'voice') this.play();
    else if (this.kind() !== 'text') this.openRef.emit();
  }

  hold(event: { ios?: UIGestureRecognizer }): void {
    if (!this.actions() || (event.ios && event.ios.state !== UIGestureRecognizerState.Began)) return;
    playHaptic('soft');
    this.pressed.emit();
  }

  give(emoji: string): void {
    playHaptic('selection');
    this.react.emit(emoji);
  }

  private play(): void {
    if (!this.src()) return;
    if (this.playing()) return this.stop();
    if (!this.player) {
      const url = this.src().includes('://') ? NSURL.URLWithString(this.src()) : NSURL.fileURLWithPath(this.src());
      if (!url) return;
      this.player = AVPlayer.playerWithURL(url);
    }
    // Heard with the ring switch off too, like any voice message.
    try { AVAudioSession.sharedInstance().setCategoryError(AVAudioSessionCategoryPlayback); } catch { /* it plays as the phone is set */ }
    this.player.play();
    this.playing.set(true);
    this.timer = setInterval(() => this.zone.run(() => this.follow()), 100);
  }

  private follow(): void {
    const now = CMTimeGetSeconds(this.player.currentTime());
    const failed = this.player.currentItem?.status === AVPlayerItemStatus.Failed;
    if (failed || now >= this.seconds() - 0.05) {
      this.stop();
      this.at.set(0);
      this.player = undefined; // a link may have run out: the next press reads `src` again
    } else if (now > 0) this.at.set(now);
  }

  private stop(): void {
    clearInterval(this.timer);
    this.player?.pause();
    this.playing.set(false);
  }

  ngOnDestroy(): void { clearInterval(this.timer); this.player?.pause(); }
}
