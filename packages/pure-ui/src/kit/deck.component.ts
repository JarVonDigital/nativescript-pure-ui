import { NgTemplateOutlet } from '@angular/common';
import {
  Component, ElementRef, NO_ERRORS_SCHEMA, OnDestroy, TemplateRef, computed, contentChild, effect, input, model, output, untracked, viewChild, viewChildren,
} from '@angular/core';
import type { View } from '@nativescript/core';
import { PressableDirective } from '../directives/pressable.directive';
import { TicksDirective } from '../directives/ticks.directive';
import { playHaptic } from '../device/haptics';
import { MOVE } from '../look/look';
import { PULL, pullLook, pullNeedle } from '../look/pull';
import { FADE_DURATION, reduceMotion } from '../motion/motion';
import { DeckPan, type Step } from './deck-pan';
import { reach } from './deck-stops';

/** VoiceOver's one element for a block: swipe up or down for the next item. */
@NativeClass()
class DeckVoice extends UIView {
  step: (by: 1 | -1) => void;
  accessibilityIncrement(): void { this.step?.(1); }
  accessibilityDecrement(): void { this.step?.(-1); }
}

/** Layout sets a view's frame, which loses a transform set natively unless NativeScript is told there is one. */
const keepTransform = (view: View) => { (view as unknown as { _isTransformed: boolean })._isTransformed = true; };

const animate = (seconds: number, [a, b, c, d]: readonly number[], run: () => void) => {
  const animator = UIViewPropertyAnimator.alloc().initWithDurationControlPoint1ControlPoint2Animations(seconds, CGPointMake(a, b), CGPointMake(c, d), run);
  animator.startAnimation();
  return animator;
};

/**
 * One item at a time in a fixed height: give it `count` and an `<ng-template let-i>` for item `i`, and the height of
 * whatever holds it. With a `title` it has a head with the position and Earlier and Next, and a tick scale with a
 * needle; without one it is the items alone. A swipe moves one item at most; see `look/pull`.
 */
@Component({
  selector: 'pure-deck',
  standalone: true,
  imports: [NgTemplateOutlet, PressableDirective, TicksDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .title { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 16; color: var(--pure-text); }
    .position { font-size: 13; color: var(--pure-muted); margin-right: 4; }
    .arrow { width: 44; height: 44; }
    .sign { width: 16; height: 16; tint-color: var(--pure-text); }
    .rail.down { width: 7; height: auto; margin: 6 0 16 6; }
    .down .needle { width: 12; height: 3; margin-left: -1; }
    .arrow.off { opacity: 0.3; }
    .rail { height: 6; margin: 0 18 14 18; color: var(--pure-border); }
    .needle { width: 3; height: 10; border-radius: 1.5; background-color: var(--pure-accent); }
    .title, .position { ios-a11y-max-font-scale: 1.3; }
  `,
  template: `
    <GridLayout #root rows="auto,*,auto">
      @if (title()) {
        <GridLayout row="0" columns="auto,*,auto,auto,auto" [padding]="axis() === 'y' ? '4 6 0 26' : '4 6 0 18'" height="50">
          <ContentView col="0"><ng-content select="[deckMark]"></ng-content></ContentView>
          <Label col="1" [text]="title()" class="title" verticalAlignment="center" accessibilityRole="header"></Label>
          @if (count() > 1) {
            <Label col="2" [text]="at() + 1 + ' of ' + count()" class="position" verticalAlignment="center" accessibilityHidden="true"></Label>
            <GridLayout col="3" [class]="at() ? 'arrow' : 'arrow off'" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Earlier" (tap)="step(-1)">
              <Image [src]="axis() === 'y' ? 'sys://chevron.up' : 'sys://chevron.left'" class="sign" stretch="aspectFit"></Image>
            </GridLayout>
            <GridLayout col="4" [class]="at() < count() - 1 ? 'arrow' : 'arrow off'" purePressable accessible="true" accessibilityRole="button" accessibilityLabel="Next" (tap)="step(1)">
              <Image [src]="axis() === 'y' ? 'sys://chevron.down' : 'sys://chevron.right'" class="sign" stretch="aspectFit"></Image>
            </GridLayout>
          }
        </GridLayout>
      }
      <GridLayout #stack row="1" (layoutChanged)="resized()">
        @for (i of all(); track i) { <GridLayout #item><ng-container *ngTemplateOutlet="template(); context: { $implicit: i }"></ng-container></GridLayout> }
      </GridLayout>
      @if (title()) {
        @if (axis() === 'y') {
          <GridLayout #rail row="1" class="rail down" pureTicks="down" horizontalAlignment="left" [marginBottom]="railEnd()" [visibility]="count() > 1 ? 'visible' : 'collapse'" (layoutChanged)="place(false)">
            <ContentView #needle class="needle" horizontalAlignment="left" verticalAlignment="top"></ContentView>
          </GridLayout>
        } @else {
          <GridLayout #rail row="2" class="rail" pureTicks="across" [visibility]="count() > 1 ? 'visible' : 'collapse'" (layoutChanged)="place(false)">
            <ContentView #needle class="needle" horizontalAlignment="left" verticalAlignment="center"></ContentView>
          </GridLayout>
        }
      }
    </GridLayout>
  `,
})
export class DeckComponent implements OnDestroy {
  readonly title = input('');
  readonly count = input.required<number>();
  readonly index = model(0);
  /** The way a swipe inside goes. */
  readonly axis = input<'x' | 'y'>('x');
  /** How far the side scale stops short of the bottom. */
  readonly railEnd = input(16);
  /** A finger, key or button moved it, or a pointer rests on it: keys go here now. */
  readonly used = output<void>();
  readonly template = contentChild.required(TemplateRef);
  readonly at = computed(() => Math.max(0, Math.min(this.index(), this.count() - 1)));
  readonly all = computed(() => Array.from({ length: this.count() }, (_, i) => i));
  private readonly root = viewChild.required<ElementRef<View>>('root');
  private readonly stack = viewChild.required<ElementRef<View>>('stack');
  private readonly items = viewChildren<ElementRef<View>>('item');
  private readonly needle = viewChild<ElementRef<View>>('needle');
  private readonly rail = viewChild<ElementRef<View>>('rail');
  private pan?: DeckPan;
  private voice?: DeckVoice;
  private shownAt = 0;
  private size = '';
  private timer?: ReturnType<typeof setTimeout>;
  private settling: UIViewPropertyAnimator[] = [];

  constructor() {
    effect(() => {
      const at = this.at();
      this.count();
      this.items();
      this.title();
      untracked(() => {
        const moved = at !== this.shownAt;
        this.shownAt = at;
        // The new item's views are there a turn later.
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.listen(); this.place(moved); });
      });
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.pan?.destroy();
  }

  step(by: Step): void {
    const to = Math.max(0, Math.min(this.at() + by, this.count() - 1));
    this.used.emit();
    if (to === this.at()) return this.place(true);
    playHaptic('selection');
    this.index.set(to);
  }

  resized(): void {
    const size = JSON.stringify(this.stack().nativeElement.getActualSize());
    this.listen();
    if (size === this.size) return;
    this.size = size;
    this.place(false);
  }

  private listen(): void {
    const view = this.root().nativeElement, native = view.nativeViewProtected as UIView | undefined;
    if (!native || this.pan) return;
    this.pan = new DeckPan(view, {
      axis: () => this.axis(),
      size: () => { const { width, height } = view.getActualSize(); return reach(this.axis(), width, height); },
      can: (by) => this.at() + by >= 0 && this.at() + by < this.count(),
      grab: () => this.grab(),
      move: (d) => { this.used.emit(); if (!reduceMotion()) this.set(d); },
      end: (by) => this.step(by),
    });
    if (!this.title()) return;
    this.voice = DeckVoice.new() as DeckVoice;
    this.voice.step = (by) => { this.step(by); this.speak(); };
    this.voice.isAccessibilityElement = true;
    this.voice.accessibilityTraits = UIAccessibilityTraitAdjustable;
    native.addSubview(this.voice);
  }

  private speak(): void {
    if (!this.voice) return;
    this.voice.accessibilityLabel = this.title();
    this.voice.accessibilityValue = `${this.at() + 1} of ${this.count()}`;
  }

  /** Puts every item and the needle where the index says, moving from what is on screen. */
  place(moving: boolean): void {
    this.speak();
    // Over the title, left of the buttons.
    if (this.voice) this.voice.frame = CGRectMake(0, 0, Math.max(0, this.root().nativeElement.getActualSize().width - 150), 50);
    const reduced = reduceMotion();
    if (!moving) return this.set(0);
    if (!reduced) return this.set(0, true);
    this.set(0);
    const native = this.stack().nativeElement.nativeViewProtected as UIView | undefined;
    if (!native) return;
    native.alpha = 0;
    UIView.animateWithDurationAnimations(FADE_DURATION, () => { native.alpha = 1; });
  }

  /** Stops a move that is still settling, where it is on screen. */
  private grab(): number {
    const view = this.items()[this.at()]?.nativeElement.nativeViewProtected as UIView | undefined;
    if (!view || !this.settling.some((a) => a.running)) return 0;
    const shown = view.layer.presentationLayer()?.affineTransform();
    this.stopSettling();
    return shown ? (this.axis() === 'x' ? shown.tx : shown.ty) : 0;
  }

  private stopSettling(): void {
    this.settling.forEach((a) => { if (a.running) a.stopAnimation(true); });
    this.settling = [];
  }

  private set(d: number, settling = false): void {
    const stack = this.stack().nativeElement, { width, height } = stack.getActualSize(), at = this.at(), x = this.axis() === 'x';
    const native = stack.nativeViewProtected as UIView | undefined;
    if (!native) return;
    native.clipsToBounds = true;
    const items = () => this.items().forEach((ref, i) => {
      const view = ref.nativeElement.nativeViewProtected as UIView | undefined;
      if (!view) return;
      keepTransform(ref.nativeElement);
      const offset = (i - at) * (x ? width : height) + d, look = pullLook(d), scale = i === at ? look.scale : 1;
      view.transform = CGAffineTransformScale(CGAffineTransformMakeTranslation(x ? offset : 0, x ? 0 : offset), scale, scale);
      view.alpha = i === at ? look.opacity : Math.abs(i - at) > 1 ? 0 : 1;
      view.userInteractionEnabled = i === at;
      view.accessibilityElementsHidden = i !== at;
    });
    const needle = () => {
      const view = this.needle()?.nativeElement.nativeViewProtected as UIView | undefined, rail = this.rail()?.nativeElement;
      if (!view || !rail) return;
      keepTransform(this.needle()!.nativeElement);
      const along = this.count() > 1 ? at / (this.count() - 1) : 0;
      const { move, long } = pullNeedle(d);
      const down = this.axis() === 'y', room = rail.getActualSize(), at_ = along * ((down ? room.height : room.width) - 3) + move;
      view.transform = CGAffineTransformScale(CGAffineTransformMakeTranslation(down ? 0 : at_, down ? at_ : 0), down ? 1 : long / 3, down ? long / 3 : 1);
    };
    if (!settling) { this.stopSettling(); items(); needle(); return; }
    this.settling = [animate(PULL.seconds, MOVE.panel.curve, items), animate(MOVE.needle.seconds, MOVE.needle.curve, needle)];
  }
}
