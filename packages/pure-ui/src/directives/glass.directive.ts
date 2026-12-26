import { Directive, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';
import { Color, View, isIOS } from '@nativescript/core';

/**
 * Liquid Glass behind a view: a native UIVisualEffectView with an interactive UIGlassEffect (iOS 26), under the view's
 * own children. The view itself should have no background so the glass shows. The system makes it solid for people who
 * ask for less transparency.
 *
 * `pureGlass` is a capsule; `[pureGlass]="22"` has corners of 22 points. `glassTint` names a CSS color variable, such as
 * `--pure-picture-glass` over a photo.
 */
@Directive({ selector: '[pureGlass]', standalone: true })
export class GlassDirective implements OnDestroy {
  readonly pureGlass = input<number | 'capsule' | ''>('');
  readonly glassTint = input('');
  private readonly view: View = inject<ElementRef<View>>(ElementRef).nativeElement;
  private effect?: UIVisualEffectView;
  private readonly onLoaded = () => this.attach();
  /** Buttons added later land below the glass, which would hide them and take their taps. */
  private readonly onLayout = () => { if (this.effect) (this.view.ios as UIView | undefined)?.sendSubviewToBack(this.effect); };

  constructor() {
    this.view.on(View.loadedEvent, this.onLoaded);
    this.view.on(View.layoutChangedEvent, this.onLayout);
    effect(() => { this.pureGlass(); this.glassTint(); this.style(); });
  }

  private attach(): void {
    const host = this.view.ios as UIView | undefined;
    if (!isIOS || !host || this.effect || typeof UIGlassEffect === 'undefined') return;
    const effect = UIVisualEffectView.alloc().initWithEffect(null as never);
    effect.frame = host.bounds;
    effect.autoresizingMask = UIViewAutoresizing.FlexibleWidth | UIViewAutoresizing.FlexibleHeight;
    host.insertSubviewAtIndex(effect, 0);
    this.effect = effect;
    this.style();
  }

  private style(): void {
    if (!this.effect) return;
    const glass = UIGlassEffect.effectWithStyle(UIGlassEffectStyle.Regular);
    glass.interactive = true;
    const tint = this.glassTint() && this.view.style.getCssVariable(this.glassTint());
    if (tint) glass.tintColor = new Color(tint).ios;
    this.effect.effect = glass;
    const corner = this.pureGlass();
    this.effect.cornerConfiguration = typeof corner === 'number'
      ? UICornerConfiguration.configurationWithUniformRadius(UICornerRadius.fixedRadius(corner))
      : UICornerConfiguration.capsuleConfiguration();
  }

  ngOnDestroy(): void {
    this.view.off(View.loadedEvent, this.onLoaded);
    this.view.off(View.layoutChangedEvent, this.onLayout);
    this.effect?.removeFromSuperview();
    this.effect = undefined;
  }
}
