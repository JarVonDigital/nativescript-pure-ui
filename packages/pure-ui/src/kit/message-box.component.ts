import { Component, NO_ERRORS_SCHEMA, computed, input, model, output } from '@angular/core';
import type { TextView, View } from '@nativescript/core';
import { GlassDirective } from '../directives/glass.directive';
import { PressableDirective } from '../directives/pressable.directive';
import { playHaptic } from '../device/haptics';
import { CHAT, clock } from '../look';
import { repeat } from '../motion/repeat';
import type { Quote } from './bubble.component';

/** A file waiting to go. `progress` is 0 to 1 while it uploads. */
export interface Attached { name: string; picture?: string; progress?: number; failed?: boolean }

/**
 * Where a message is written: a glass pill that floats over the conversation and grows to five lines. `quick` offers
 * whole replies, shown until there is something in the box. Leave `canAttach` and `canTalk` off until they really work.
 * What goes over the words, such as an email's subject, goes in with the attribute `above`.
 */
@Component({
  selector: 'pure-message-box',
  standalone: true,
  imports: [GlassDirective, PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .quick { height: 44; padding: 0 15; margin-right: 8; border-radius: 22; border-width: 1; border-color: var(--pure-border); }
    .quick-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-text); }
    .box { border-radius: 27; border-width: 1; border-color: var(--pure-border); }
    .round { width: 44; height: 44; border-radius: 22; }
    .send { background-color: var(--pure-sunken); }
    .send.ready { background-color: var(--pure-accent); }
    .sign { width: 21; height: 21; tint-color: var(--pure-text); }
    .ready .sign { tint-color: var(--pure-on-accent); }
    .writing { font-size: 16; min-height: 44; padding: 11 4; border-width: 0; background-color: transparent; color: var(--pure-text); placeholder-color: var(--pure-muted); }
    .part { border-radius: 14; background-color: var(--pure-sunken); }
    .words { font-size: 14; color: var(--pure-text); }
    .bold { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); }
    .bad { font-size: 13; color: var(--pure-danger); }
    .up { height: 4; color: var(--pure-accent); background-color: var(--pure-border); }
    .live { width: 10; height: 10; border-radius: 5; background-color: var(--pure-danger); }
    .thumb { width: 36; height: 36; border-radius: 10; }
  `,
  template: `
    <StackLayout>
      @if (quick().length && empty() && !recording()) {
        <ScrollView orientation="horizontal" scrollBarIndicatorVisible="false" marginBottom="8">
          <!-- The room at each end keeps the first and last outline whole. -->
          <StackLayout orientation="horizontal" padding="0 4">
            @for (q of quick(); track q) {
              <GridLayout class="quick" pureGlass purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="q" (tap)="use(q)"><Label [text]="q" class="quick-word" verticalAlignment="center"></Label></GridLayout>
            }
          </StackLayout>
        </ScrollView>
      }
      <StackLayout class="box" [pureGlass]="27" iosOverflowSafeArea="false">
        <ng-content select="[above]"></ng-content>
        @if (quote(); as q) {
          <GridLayout columns="*,auto" class="part" margin="10 10 0 10">
            <StackLayout padding="6 0 6 14"><Label [text]="q.who" class="words bold"></Label><Label [text]="q.text" class="words" maxLines="1"></Label></StackLayout>
            <GridLayout col="1" class="round" iosOverflowSafeArea="false" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Do not reply to this" (tap)="dropQuote.emit()"><Image src="sys://xmark" class="sign" width="15" stretch="aspectFit"></Image></GridLayout>
          </GridLayout>
        }
        @if (files().length) {
          <ScrollView orientation="horizontal" scrollBarIndicatorVisible="false" margin="10 10 0 10">
            <StackLayout orientation="horizontal">
              @for (f of files(); track $index) {
                <GridLayout columns="auto,auto,auto" class="part" marginRight="8">
                  @if (f.picture) { <Image [src]="f.picture" class="thumb" stretch="aspectFill" marginLeft="4"></Image> }
                  <StackLayout col="1" [marginLeft]="f.picture ? 10 : 14" verticalAlignment="center" maxWidth="170">
                    <Label [text]="f.name" class="words bold" maxLines="1"></Label>
                    @if (f.failed) { <Label text="Did not upload" class="bad"></Label> }
                    @else if (uploading(f)) { <Progress [value]="f.progress * 100" maxValue="100" class="up" [accessibilityLabel]="'Uploading ' + f.name"></Progress> }
                  </StackLayout>
                  <GridLayout col="2" class="round" iosOverflowSafeArea="false" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="'Remove ' + f.name" (tap)="removeFile.emit($index)"><Image src="sys://xmark" class="sign" width="15" stretch="aspectFit"></Image></GridLayout>
                </GridLayout>
              }
            </StackLayout>
          </ScrollView>
        }
        @if (recording()) {
          <GridLayout columns="auto,auto,*,auto" padding="5" iosOverflowSafeArea="false">
            <GridLayout class="round" iosOverflowSafeArea="false" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Throw the recording away" (tap)="dropTalk.emit()"><Image src="sys://trash" class="sign" stretch="aspectFit"></Image></GridLayout>
            <StackLayout col="1" class="live" verticalAlignment="center" margin="0 10 0 8" (loaded)="beat($any($event).object)"></StackLayout>
            <Label col="2" [text]="length()" class="words bold" verticalAlignment="center" [accessibilityLabel]="'Recording, ' + length()"></Label>
            <GridLayout col="3" class="round send ready" iosOverflowSafeArea="false" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Send the recording" (tap)="stopTalk.emit()"><Image src="sys://arrow.up" class="sign" stretch="aspectFit"></Image></GridLayout>
          </GridLayout>
        } @else {
          <GridLayout columns="auto,*,auto" padding="5" iosOverflowSafeArea="false">
            @if (canAttach()) {
              <GridLayout class="round" iosOverflowSafeArea="false" verticalAlignment="bottom" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Add something" (tap)="attach.emit()"><Image src="sys://plus" class="sign" stretch="aspectFit"></Image></GridLayout>
            }
            <TextView col="1" class="writing" [text]="text()" [hint]="hint()" [accessibilityLabel]="hint()" [maxLines]="maxLines" [marginLeft]="canAttach() ? 0 : 10"
              (loaded)="field = $any($event).object" (textChange)="text.set($any($event).object.text ?? '')"></TextView>
            @if (canTalk() && empty()) {
              <GridLayout col="2" class="round" iosOverflowSafeArea="false" verticalAlignment="bottom" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Record a voice message" (tap)="talk.emit()"><Image src="sys://mic" class="sign" stretch="aspectFit"></Image></GridLayout>
            } @else {
              <GridLayout col="2" [class]="ready() ? 'round send ready' : 'round send'" verticalAlignment="bottom" iosOverflowSafeArea="false" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="busy() ? 'Sending' : 'Send'"
                [accessibilityState]="ready() ? null : 'disabled'" (tap)="go()"><Image src="sys://arrow.up" class="sign" stretch="aspectFit"></Image></GridLayout>
            }
          </GridLayout>
        }
      </StackLayout>
    </StackLayout>
  `,
})
export class MessageBoxComponent {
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
  /** The plus button. Show the system's menu of what can be added. */
  readonly attach = output<void>();
  readonly removeFile = output<number>();
  readonly dropQuote = output<void>();
  /** Start recording. */
  readonly talk = output<void>();
  /** Stop and send it. */
  readonly stopTalk = output<void>();
  /** Stop and throw it away. */
  readonly dropTalk = output<void>();

  readonly maxLines = CHAT.maxLines;
  /** The text field, for a page that gives it the keyboard. */
  field?: TextView;
  readonly length = computed(() => clock(this.seconds()));
  readonly empty = computed(() => !this.text().trim() && !this.files().length);
  readonly ready = computed(() => !this.empty() && !this.busy() && !this.files().some((f) => f.failed || this.uploading(f)));

  uploading(file: Attached): boolean { return file.progress !== undefined && file.progress < 1; }

  beat(dot: View): void { repeat(dot, true, 'opacity', 1, 0.3, 0.6); }

  use(words: string): void {
    this.text.set(words);
    this.field?.focus();
  }

  /** The words stay in the box until the page clears them, so a send that fails loses nothing. */
  go(): void {
    if (!this.ready()) return;
    playHaptic('soft');
    this.send.emit(this.text().trim());
  }
}
