import { AfterViewInit, Directive, ElementRef } from '@angular/core';
import { ListView, isIOS } from '@nativescript/core';

type MeasureFn = (this: StableListView, widthMeasureSpec: number, heightMeasureSpec: number) => void;
type StableListView = ListView & { widthMeasureSpec: number };

/**
 * Stops a ListView from reloading its table when only its height changes.
 *
 * NativeScript's iOS ListView.measure() calls reloadData() whenever either measure spec changes. Rows are laid
 * out against the width only, but a large navigation title collapsing while the list scrolls changes the list's
 * height every frame. VERIFIED on the iPhone Duo simulator (Library > Books & Brochures): one scroll produced ~20
 * height-only re-measures, each reloading the table, and the content offset oscillated (40 -> 32 -> 24 -> 36 ...),
 * which is the visible jumping. Width changes (rotation, folding, split panes) still reload as before.
 */
@Directive({ selector: 'ListView[pureStableRows]', standalone: true })
export class StableRowsDirective implements AfterViewInit {
  constructor(private el: ElementRef) {}

  ngAfterViewInit(): void {
    if (!isIOS) return;
    const lv = this.el.nativeElement as StableListView;
    const listMeasure = lv.measure as MeasureFn;
    // The View measure ListView.measure wraps (it adds only the reload).
    const viewMeasure = Object.getPrototypeOf(ListView.prototype).measure as MeasureFn;
    lv.measure = function (this: StableListView, widthMeasureSpec: number, heightMeasureSpec: number): void {
      if (this._currentHeightMeasureSpec !== undefined && this._currentWidthMeasureSpec === widthMeasureSpec) {
        this.widthMeasureSpec = widthMeasureSpec;
        viewMeasure.call(this, widthMeasureSpec, heightMeasureSpec);
        return;
      }
      listMeasure.call(this, widthMeasureSpec, heightMeasureSpec);
    };
  }
}
