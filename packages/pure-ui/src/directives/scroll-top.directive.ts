import { Directive, ElementRef, Input, OnChanges, type SimpleChanges } from '@angular/core';
import { View, isIOS } from '@nativescript/core';

/**
 * Sends a list/scroll view back to the top whenever its bound value changes. Lists live in panes that stay mounted
 * (and the same view is reused for different content), so without this a list opens wherever the last one was
 * scrolled. Bind whatever identifies the content: `[pureScrollTop]="[rows(), showBrowse()]"`.
 */
@Directive({ selector: '[pureScrollTop]', standalone: true })
export class ScrollTopDirective implements OnChanges {
  @Input() pureScrollTop: unknown;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private el: ElementRef) {}

  ngOnChanges(c: SimpleChanges): void {
    if (c['pureScrollTop']?.firstChange) return;
    clearTimeout(this.timer);
    // After the new rows have been laid out, so the offset is not clamped against the old content size.
    this.timer = setTimeout(() => this.toTop(), 0);
  }

  private toTop(): void {
    if (!isIOS) return;
    const sv = (this.el.nativeElement as View).ios as UIScrollView | undefined;
    if (!sv?.setContentOffsetAnimated) return;
    sv.setContentOffsetAnimated(CGPointMake(0, -sv.adjustedContentInset.top), false);
  }
}
