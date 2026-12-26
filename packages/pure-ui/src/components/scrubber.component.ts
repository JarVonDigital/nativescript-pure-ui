import { Component, NO_ERRORS_SCHEMA, NgZone, effect, inject, input, output, untracked } from '@angular/core';
import { isIOS } from '@nativescript/core';
import { clock, scrubTimes } from './scrub-time';

/**
 * One slim line: elapsed time, the system's thumbless slider, remaining time. Dragging previews the time; the seek
 * happens when the finger lifts. UIKit only, so it can also be hosted at window level (over the content's web view).
 */
export class NativeScrubber {
  readonly view: UIStackView;
  private readonly slider = UISlider.new();
  private readonly elapsed = this.label();
  private readonly remaining = this.label();
  private dragging = false;
  private position = 0;
  private duration = 0;

  constructor(onSeek: (seconds: number) => void) {
    const s = this.slider;
    s.sliderStyle = UISliderStyle.Thumbless;
    s.accessibilityLabel = 'Playback position';
    const on = (events: UIControlEvents, run: () => void) => s.addActionForControlEvents(UIAction.actionWithHandler(run), events);
    on(UIControlEvents.TouchDown, () => { this.dragging = true; });
    // VoiceOver adjusts the value without a touch: that seeks at once.
    on(UIControlEvents.ValueChanged, () => { if (this.dragging) this.times(s.value); else onSeek(s.value); });
    on(UIControlEvents.TouchUpInside | UIControlEvents.TouchUpOutside, () => { this.dragging = false; onSeek(s.value); });
    on(UIControlEvents.TouchCancel, () => { this.dragging = false; this.set(this.position, this.duration); });
    this.view = UIStackView.alloc().initWithArrangedSubviews([this.elapsed, s, this.remaining] as any);
    this.view.alignment = UIStackViewAlignment.Center;
    this.view.spacing = 10;
  }

  private label(): UILabel {
    const l = UILabel.new();
    l.font = UIFont.monospacedDigitSystemFontOfSizeWeight(13, UIFontWeightRegular);
    l.textColor = UIColor.secondaryLabelColor;
    l.isAccessibilityElement = false; // the slider speaks both times
    l.setContentHuggingPriorityForAxis(1000, UILayoutConstraintAxis.Horizontal);
    l.setContentCompressionResistancePriorityForAxis(1000, UILayoutConstraintAxis.Horizontal);
    return l;
  }

  private times(position: number, status = ''): void {
    const t = scrubTimes(position, this.duration);
    this.elapsed.text = t.elapsed;
    this.remaining.text = status || t.remaining;
    this.slider.accessibilityValue = status || `${t.elapsed} of ${clock(this.duration)}`;
  }

  /** `status` replaces the remaining time (loading, unavailable). Nothing moves under a finger that is dragging. */
  set(position: number, duration: number, status = ''): void {
    this.position = position;
    this.duration = duration;
    if (this.dragging) return;
    this.slider.enabled = duration > 0;
    this.slider.maximumValue = Math.max(duration, 1);
    this.slider.value = position;
    this.times(position, status);
  }

  tint(hex: UIColor): void { this.slider.minimumTrackTintColor = hex; }
}

/** The scrubber inside a NativeScript layout. Times are in seconds. */
@Component({
  selector: 'pure-scrubber',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  template: `<Placeholder height="32" (creatingView)="create($any($event))"></Placeholder>`,
})
export class ScrubberComponent {
  readonly position = input(0);
  readonly duration = input(0);
  readonly status = input('');
  readonly seek = output<number>();
  private readonly zone = inject(NgZone);
  private native?: NativeScrubber;

  constructor() {
    effect(() => { this.position(); this.duration(); this.status(); untracked(() => this.sync()); });
  }

  create(e: { view: unknown }): void {
    if (!isIOS) return;
    this.native = new NativeScrubber((s) => this.zone.run(() => this.seek.emit(s)));
    e.view = this.native.view;
    this.sync();
  }

  private sync(): void { this.native?.set(this.position(), this.duration(), this.status()); }
}
