// Android fallback: a GridLayout showing one page at a time (the top of a single stack). No bars: the app's own
// Android paths provide navigation. Pages reach it through _addViewToNativeVisualTree, also via proxy containers.
import { GridLayout, View } from '@nativescript/core';
import type { AppleToolbarConfig } from '../common/types.ts';
import { AppleSplitViewBase, SplitColumnRole, SplitPageOptions, SplitPushOptions, pageKeyOf } from './common';

export * from './common';

export class AppleSplitView extends GridLayout {
  static itemTapEvent = AppleSplitViewBase.itemTapEvent;
  static menuItemTapEvent = AppleSplitViewBase.menuItemTapEvent;
  static navigationTapEvent = AppleSplitViewBase.navigationTapEvent;
  static pagePoppedEvent = AppleSplitViewBase.pagePoppedEvent;
  static secondaryDismissedEvent = AppleSplitViewBase.secondaryDismissedEvent;
  static collapsedChangeEvent = AppleSplitViewBase.collapsedChangeEvent;

  primaryColumnWidth = 320;
  validation = 'warn';
  appName = '';
  collapseTo: () => SplitColumnRole = () => 'primary';
  readonly collapsed = true;
  private _stack: string[] = ['primary'];
  private _views = new Map<string, View>();

  _addViewToNativeVisualTree(child: View, atIndex?: number): boolean {
    const key = pageKeyOf(child);
    if (key) this._views.set(key, child);
    const ok = super._addViewToNativeVisualTree(child, atIndex);
    this._sync();
    return ok;
  }

  setPageConfig(_page: string, _config: AppleToolbarConfig | null): void {}
  setPageOptions(_page: string, _options: SplitPageOptions): void {}
  push(page: string, _options?: SplitPushOptions): void { if (!this._stack.includes(page)) { this._stack.push(page); this._sync(); } }
  pop(page: string, _animated?: boolean): void {
    const i = this._stack.indexOf(page);
    if (i <= 0) return;
    const popped = this._stack.splice(i);
    this._sync();
    for (const p of popped) {
      if (p === 'secondary') this.notify({ eventName: AppleSplitViewBase.secondaryDismissedEvent, object: this });
      else this.notify({ eventName: AppleSplitViewBase.pagePoppedEvent, object: this, page: p });
    }
  }
  isShown(page: string): boolean { return this._stack.includes(page); }
  showColumn(column: SplitColumnRole): void { if (column === 'secondary') this.push('secondary'); }
  hideColumn(_column: SplitColumnRole): void {}
  setPrimaryHidden(_hidden: boolean): void {}
  setPrimaryOverlay(_overlay: boolean): void {}
  setPrimaryWidth(width: number): void { this.primaryColumnWidth = width; }
  arrange(primary: string[], _secondary: string[], _animated?: boolean): void { this._stack = [...primary]; this._sync(); }
  /** Pages change at once here, so there is nothing to fade. */
  hold(): void {}
  scrollToTop(): void {}

  private _sync(): void {
    const top = this._stack[this._stack.length - 1];
    for (const [key, v] of this._views) v.visibility = key === top ? 'visible' : 'collapse';
  }
}
