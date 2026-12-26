import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';
import { Color, View, isIOS } from '@nativescript/core';
import { TICKS } from '../look';

/** The thermostat's ticks, drawn along a view in its own `color`. One layer, however many ticks. */
@Directive({ selector: '[pureTicks]', standalone: true })
export class TicksDirective implements OnDestroy {
  /** Which way the scale runs. */
  readonly pureTicks = input<'down' | 'across'>('down');
  private readonly view: View = inject<ElementRef<View>>(ElementRef).nativeElement;
  private layer?: CAReplicatorLayer;
  private readonly draw = () => {
    const host = this.view.ios as UIView | undefined;
    if (!isIOS || !host) return;
    const { width, height } = host.bounds.size;
    const down = this.pureTicks() === 'down';
    const length = down ? height : width;
    if (!length) return;
    if (!this.layer) {
      this.layer = CAReplicatorLayer.layer() as CAReplicatorLayer;
      this.layer.addSublayer(CALayer.layer());
      host.layer.addSublayer(this.layer);
    }
    const tick = this.layer.sublayers.objectAtIndex(0) as CALayer;
    CATransaction.begin();
    CATransaction.setDisableActions(true);
    this.layer.frame = host.bounds;
    this.layer.instanceCount = Math.floor((length - TICKS.thick) / TICKS.every) + 1;
    this.layer.instanceTransform = CATransform3DMakeTranslation(down ? 0 : TICKS.every, down ? TICKS.every : 0, 0);
    tick.frame = down ? CGRectMake(0, 0, TICKS.long, TICKS.thick) : CGRectMake(0, 0, TICKS.thick, TICKS.long);
    tick.backgroundColor = ((this.view.color as Color | undefined) ?? new Color('#8e9399')).ios.CGColor;
    CATransaction.commit();
  };

  constructor() {
    this.view.on(View.loadedEvent, this.draw);
    this.view.on(View.layoutChangedEvent, this.draw);
    this.view.style.on('colorChange', this.draw);
  }

  ngOnDestroy(): void {
    this.view.off(View.loadedEvent, this.draw);
    this.view.off(View.layoutChangedEvent, this.draw);
    this.view.style.off('colorChange', this.draw);
  }
}
