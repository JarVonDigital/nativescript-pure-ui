import { EventData, LayoutBase } from '@nativescript/core';
import type { AppleBarItem, AppleToolbarConfig, ValidationMode } from '../common/types';
import type { SplitColumnRole, SplitPageOptions, SplitPushOptions } from './common';

export * from './common';

export interface AppleSplitPageEventData extends EventData { page: string }
export interface AppleSplitItemTapEventData extends AppleSplitPageEventData { id: string; item: AppleBarItem; selected?: boolean }
export interface AppleSplitMenuItemTapEventData extends AppleSplitPageEventData { id: string; menuOwnerId: string }
export interface AppleSplitNavigationTapEventData extends AppleSplitPageEventData { kind: 'back' | 'close' }

/**
 * Native split view (UISplitViewController, double column) with one navigation stack per column.
 * Direct children (also through a component's proxy) carry `splitColumn="primary|secondary"` or `splitPage="<id>"`.
 */
export declare class AppleSplitView extends LayoutBase {
  static itemTapEvent: string;
  static menuItemTapEvent: string;
  static navigationTapEvent: string;
  static pagePoppedEvent: string;
  static secondaryDismissedEvent: string;
  static collapsedChangeEvent: string;
  static primaryOverlayChangeEvent: string;
  primaryColumnWidth: number;
  validation: ValidationMode;
  appName: string;
  collapseTo: () => SplitColumnRole;
  readonly collapsed: boolean;
  /** iOS only; null on Android. */
  readonly splitViewController?: any;
  setPageConfig(page: string, config: AppleToolbarConfig | null): void;
  setBarGround(color: string): void;
  /** iOS: no bars from the start. For a split view inside a navigation controller, whose bar would clash with these. */
  startsBare: boolean;
  /** iOS: pages with a `zoomSource` also zoom while two columns show. Set it as a static attribute. */
  zoomInColumns: boolean;
  setPageOptions(page: string, options: SplitPageOptions): void;
  push(page: string, options?: SplitPushOptions): void;
  pop(page: string, animated?: boolean): void;
  isShown(page: string): boolean;
  showColumn(column: SplitColumnRole): void;
  hideColumn(column: SplitColumnRole): void;
  setPrimaryHidden(hidden: boolean): void;
  /** True: the primary column slides over the secondary (button or edge swipe) instead of sitting beside it. */
  setPrimaryOverlay(overlay: boolean): void;
  setPrimaryWidth(width: number): void;
  /** iOS: a list column the person can drag between `min` and `max`. */
  setPrimaryRange(min: number, preferred: number, max: number): void;
  /** Exactly these pages in each column, bottom first ('primary' and 'secondary' are pages too). */
  arrange(primary: string[], secondary: string[], animated?: boolean, zoomFrom?: () => UIView | null): void;
  /** iOS: the next `arrange` fades in place instead of moving. */
  hold(): void;
  scrollToTop(): void;
  /** iOS: a search field in a page's bar (the window toolbar on a Mac), or `null` to take it away. */
  setPageSearch(page: string, search: { text: string; hint: string; changed(text: string): void } | null): void;
  focusSearch(page: string): void;
  on(eventNames: string, callback: (data: any) => void, thisArg?: any): void;
}
