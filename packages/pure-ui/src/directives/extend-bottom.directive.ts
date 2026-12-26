import { AfterViewInit, Directive, ElementRef, OnDestroy } from '@angular/core';
import { LayoutBase, View, isIOS } from '@nativescript/core';

/**
 * Lets a list/scroll view run to the physical bottom edge of the screen. The tab host lays pages out
 * inside the bottom safe area; this grows the view by that gap (negative bottom margin) and adds the same
 * amount as scroll inset, so the last row can still scroll clear of the home indicator.
 *
 * A ScrollView that ignores the safe area (to run under its bar) also loses the side insets, such as the
 * vertical bar column on iPhone Duo's outer display, so its content is padded by them.
 */
@Directive({ selector: '[pureExtendBottom]', standalone: true })
export class ExtendBottomDirective implements AfterViewInit, OnDestroy {
  private view?: View;
  private extra = 0;
  private readonly onLayout = () => this.update();

  constructor(private el: ElementRef) {}

  ngAfterViewInit(): void {
    if (!isIOS) return;
    this.view = this.el.nativeElement as View;
    this.view.on('loaded', this.onLayout);
    this.view.on('layoutChanged', this.onLayout);
    this.update();
  }

  ngOnDestroy(): void {
    this.view?.off('loaded', this.onLayout);
    this.view?.off('layoutChanged', this.onLayout);
  }

  private update(): void {
    const view = this.view;
    const parent = view?.parent as View | undefined;
    const pv = parent?.ios as UIView | undefined;
    const window = pv?.window;
    if (!view || !pv || !window) return;
    const content = (view as any).content as LayoutBase | undefined;
    if (view.iosIgnoreSafeArea && content) {
      const safe = (view.ios as UIView).safeAreaInsets;
      content.paddingLeft = safe.left;
      content.paddingRight = safe.right;
    }
    // Measured on the (unchanged) parent so our own margin can't feed back into the result.
    const rect = pv.convertRectToView(pv.bounds, null as any);
    const extra = Math.max(0, window.bounds.size.height - CGRectGetMaxY(rect));
    if (Math.abs(extra - this.extra) < 0.5) return;
    this.extra = extra;
    view.marginBottom = -extra;
    const sv = view.ios as UIScrollView | undefined;
    if (sv?.contentInset) {
      const inset = sv.contentInset;
      sv.contentInset = { top: inset.top, left: inset.left, bottom: extra, right: inset.right } as UIEdgeInsets;
    }
  }
}
