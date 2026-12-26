import { Component, ElementRef, NO_ERRORS_SCHEMA, computed, effect, input, output, signal, viewChildren } from '@angular/core';
import type { TextField, View } from '@nativescript/core';
import { PressableDirective } from '../directives/pressable.directive';
import { playHaptic } from '../device/haptics';
import { ASK_WAVE } from '../look';
import { repeat } from '../motion/repeat';

export type AskState = 'ready' | 'listening' | 'thinking' | 'answered' | 'failed';

/**
 * An assistant: ask a question in words or by voice and read the answer in the same card. It only shows what it is given:
 * the page sends the question and passes the answer back. Leave `canTalk` off where there is no speech.
 * What goes with the answer, such as links to the records, goes inside it.
 */
@Component({
  selector: 'pure-ask-card',
  standalone: true,
  imports: [PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .ask.talk { min-height: 320; }
    .ask { padding: 20; border-radius: 22; background-color: var(--pure-surface); }
    .name { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 17; color: var(--pure-text); }
    .question { font-size: 15; color: var(--pure-muted); }
    .answer { font-size: 16; color: var(--pure-text); margin-top: 8; }
    .again { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; height: 44; padding: 0 18; border-radius: 22; border-width: 0; margin-top: 12; color: var(--pure-text); background-color: var(--pure-sunken); text-transform: none; }
    .bar { width: 2; border-radius: 1; margin-right: 3; background-color: var(--pure-accent-text); }
    .mic { width: 56; height: 56; border-radius: 28; background-color: var(--pure-sunken); }
    .mic.on { background-color: var(--pure-accent); }
    .mic-sign { width: 26; height: 26; tint-color: var(--pure-accent-text); }
    .on .mic-sign { tint-color: var(--pure-on-accent); }
    .mic-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-text); margin-top: 8; }
    .entry { height: 50; padding: 3; border-radius: 25; margin-top: 16; background-color: var(--pure-inset); }
    .typed { font-size: 15; border-width: 0; padding: 0 4 0 14; background-color: transparent; color: var(--pure-text); placeholder-color: var(--pure-muted); }
    .go { width: 44; height: 44; border-radius: 22; background-color: var(--pure-sunken); }
    .go.ready { background-color: var(--pure-accent); }
    .go-sign { width: 20; height: 20; tint-color: var(--pure-text); }
    .ready .go-sign { tint-color: var(--pure-on-accent); }
  `,
  template: `
    <GridLayout rows="auto,*,auto,auto" [class]="canTalk() ? 'ask talk' : 'ask'">
      <Label [text]="name()" class="name" accessibilityRole="header"></Label>
      @if (state() === 'answered' || state() === 'failed') {
        <ScrollView row="1" marginTop="10">
          <StackLayout verticalAlignment="center">
            <Label [text]="question()" class="question" textWrap="true"></Label>
            <Label [text]="answer() || (state() === 'failed' ? 'That did not go through. Try again in a moment.' : '')" class="answer" textWrap="true" accessibilityLiveRegion="polite"></Label>
            <ng-content></ng-content>
            @if (state() === 'failed') { <Button text="Try again" class="again" horizontalAlignment="left" purePressable (tap)="again.emit()"></Button> }
          </StackLayout>
        </ScrollView>
      } @else {
        <StackLayout row="1" verticalAlignment="center" accessible="true" [accessibilityLabel]="doing()" accessibilityLiveRegion="polite">
          @if (state() === 'thinking' && question()) { <Label [text]="question()" class="question" textWrap="true" textAlignment="center" marginBottom="8"></Label> }
          <StackLayout orientation="horizontal" height="72" horizontalAlignment="center">
            @for (w of wave; track $index) { <StackLayout #bar class="bar" [height]="w.height" [opacity]="w.opacity" verticalAlignment="center"></StackLayout> }
          </StackLayout>
        </StackLayout>
      }
      @if (canTalk()) {
        <StackLayout row="2" horizontalAlignment="center" marginTop="8" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="micWord()"
          [isUserInteractionEnabled]="state() !== 'thinking'" [opacity]="state() === 'thinking' ? 0.55 : 1" (tap)="speak()">
          <GridLayout [class]="state() === 'listening' ? 'mic on' : 'mic'" horizontalAlignment="center"><Image src="sys://mic" class="mic-sign" stretch="aspectFit" horizontalAlignment="center" verticalAlignment="center"></Image></GridLayout>
          <Label [text]="micWord()" class="mic-word" textAlignment="center"></Label>
        </StackLayout>
      }
      <GridLayout row="3" columns="*,auto" class="entry">
        <TextField #field class="typed" [text]="draft()" [hint]="canTalk() ? 'or type a question' : 'Type a question'" accessibilityLabel="Your question" returnKeyType="send"
          (textChange)="draft.set($any($event).object.text ?? '')" (returnPress)="go($any(field))"></TextField>
        <GridLayout col="1" [class]="ready() ? 'go ready' : 'go'" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="'Ask ' + name()" [accessibilityState]="ready() ? null : 'disabled'" (tap)="go($any(field))">
          <Image src="sys://arrow.up" class="go-sign" stretch="aspectFit" horizontalAlignment="center" verticalAlignment="center"></Image>
        </GridLayout>
      </GridLayout>
    </GridLayout>
  `,
})
export class AskCardComponent {
  /** What the assistant is called. */
  readonly name = input('Assistant');
  readonly state = input<AskState>('ready');
  readonly question = input('');
  readonly answer = input('');
  readonly canTalk = input(false);
  /** A question was typed. */
  readonly ask = output<string>();
  /** The microphone was pressed: start listening, or stop. */
  readonly talk = output<void>();
  /** Ask the same question once more, after it failed. */
  readonly again = output<void>();

  readonly wave = ASK_WAVE;
  readonly draft = signal('');
  readonly ready = computed(() => !!this.draft().trim() && this.state() !== 'thinking');
  readonly micWord = computed(() => (this.state() === 'listening' ? 'Press when done' : 'Press to talk'));
  readonly doing = computed(() => ({ listening: 'Listening', thinking: 'Looking it up' } as Partial<Record<AskState, string>>)[this.state()] ?? 'Ready for a question');
  private readonly bars = viewChildren<ElementRef<View>>('bar');

  constructor() {
    effect(() => {
      const on = this.state() === 'listening' || this.state() === 'thinking';
      const bars = this.bars();
      setTimeout(() => bars.forEach((bar, i) => repeat(bar.nativeElement, on, 'transform.scale.y', 0.35, 1, 0.9, i * 0.09)));
    });
  }

  speak(): void {
    playHaptic('soft');
    this.talk.emit();
  }

  go(field?: TextField): void {
    if (!this.ready()) return;
    this.ask.emit(this.draft().trim());
    this.draft.set('');
    field?.dismissSoftInput();
  }
}
