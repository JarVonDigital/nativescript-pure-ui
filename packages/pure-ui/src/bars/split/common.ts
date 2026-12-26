// Shared base for AppleSplitView: the per-child roles and the push options (no platform globals).
import { LayoutBase, Property, View } from '@nativescript/core';
import type { AppleToolbarConfig, ValidationMode } from '../common/types.ts';

/** The column a child is the root page of. */
export type SplitColumnRole = 'primary' | 'secondary';

/**
 * Which column root a direct child of AppleSplitView is ('primary' or 'secondary'). Set it as a static attribute:
 * the split view reads it when the child is added.
 */
export const splitColumnProperty = new Property<View, string>({ name: 'splitColumn', defaultValue: '' });
splitColumnProperty.register(View);

/** Id of a pushable page: a child hosted in its own controller, outside every stack until `push(id)`. */
export const splitPageProperty = new Property<View, string>({ name: 'splitPage', defaultValue: '' });
splitPageProperty.register(View);

/** Options of a page that can change while it is shown. */
export interface SplitPageOptions {
  /** Background of the page's controller view: a CSS colour string, or a native colour (e.g. a dynamic UIColor). */
  backgroundColor?: string | any;
  /** iOS 26 content-area back swipe. It takes sideways swipes anywhere on the page. Default false. */
  allowsContentPop?: boolean;
  /** Colour of the bar's title and subtitle while this page is on top (e.g. white over a dark page). Null resets. */
  barForeground?: string | null;
  /**
   * Lay the page out to its controller's full bounds instead of the safe area, so a scroll view runs under the bars
   * and a large title can collapse as it scrolls (the scroll view insets its content). Default false.
   */
  fullBleed?: boolean;
}

export interface SplitPushOptions {
  /** Column whose navigation stack receives the page. Default 'primary'. */
  column?: SplitColumnRole;
  /** iOS 18+ zoom transition: the view the page grows out of and shrinks back into. Asked again at dismissal. */
  zoomSource?: () => any;
  /** Background of the page's controller, so the zoom animates the page's real colour. CSS colour string. */
  backgroundColor?: string;
  /** iOS 26 content-area back swipe. It takes sideways swipes anywhere on the page. Default false. */
  allowsContentPop?: boolean;
  animated?: boolean;
}

/** Page key: 'primary', 'secondary', or a splitPage id. */
export function pageKeyOf(view: View): string {
  const column = (view as any).splitColumn as string;
  if (column === 'primary' || column === 'secondary') return column;
  return ((view as any).splitPage as string) || '';
}

export abstract class AppleSplitViewBase extends LayoutBase {
  static itemTapEvent = 'itemTap';
  static menuItemTapEvent = 'menuItemTap';
  static navigationTapEvent = 'navigationTap';
  /** A pushed page left its stack (back button, swipe, zoom dismiss or pop). Data: { page }. */
  static pagePoppedEvent = 'pagePopped';
  /** Collapsed: the secondary column was popped off the single stack. */
  static secondaryDismissedEvent = 'secondaryDismissed';
  /** Data: { collapsed }. */
  static collapsedChangeEvent = 'collapsedChange';
  /** The primary column slides over the secondary one (`open`) or away again; see setPrimaryOverlay. */
  static primaryOverlayChangeEvent = 'primaryOverlayChange';

  /** Width of the primary column in points while expanded. */
  primaryColumnWidth = 320;
  validation: ValidationMode = 'warn';
  appName = '';
  /** Which column stays on top when the split collapses to one stack. */
  collapseTo: () => SplitColumnRole = () => 'primary';

  abstract readonly collapsed: boolean;
  abstract setPageConfig(page: string, config: AppleToolbarConfig | null): void;
  /** An opaque bar ground (CSS colour) with light words and buttons. Safe to call again. */
  abstract setBarGround(color: string): void;
  /**
   * iOS: pages with a `zoomSource` also zoom while two columns show, where UIKit's own zoom is not visible. The edge
   * swipe then goes back without following the finger. Set as a static attribute: it is read when the view is made.
   */
  zoomInColumns = false;
  abstract setPageOptions(page: string, options: SplitPageOptions): void;
  abstract push(page: string, options?: SplitPushOptions): void;
  /** Pops `page` and everything above it. */
  abstract pop(page: string, animated?: boolean): void;
  abstract isShown(page: string): boolean;
  abstract showColumn(column: SplitColumnRole): void;
  /** Expanded only: hide (true) or restore (false) the primary column. */
  abstract setPrimaryHidden(hidden: boolean): void;
  /** Expanded only: put a column away. */
  abstract hideColumn(column: SplitColumnRole): void;
  /** Expanded only: the primary column slides over the secondary instead of sitting beside it. */
  abstract setPrimaryOverlay(overlay: boolean): void;
}
