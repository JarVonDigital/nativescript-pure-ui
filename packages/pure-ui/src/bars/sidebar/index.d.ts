import { LayoutBase } from '@nativescript/core';
import type { SidebarBar, SidebarFoot, SidebarLook, SidebarRow } from './common';

export * from './common';

/**
 * Apple's own sidebar (UISplitViewController and its list) beside one content view, with one bar over the content. On a
 * Mac that bar is the window's toolbar, which UIKit only does for a navigation controller that sits straight in the
 * split view's column: bars of split views further in are drawn inside the page instead, so hide those.
 */
export declare class AppleSidebar extends LayoutBase {
  /** Data: { id }. */
  static rowTapEvent: string;
  /** The person opened or closed a row that has rows under it. Data: { closed: string[] }. */
  static closedChangeEvent: string;
  /** Data: { id }. */
  static itemTapEvent: string;
  /** Data: { id, menuOwnerId }. */
  static menuItemTapEvent: string;
  static backTapEvent: string;
  /** The sidebar was shown, hidden or resized: the content's safe area changed, its frame did not. */
  static roomChangeEvent: string;
  /** The keyboard is in the list: the arrow keys are its own. */
  readonly focused: boolean;
  /** What the sidebar and the bar cover of the content, which runs under both. */
  readonly covers: { top: number; left: number; bottom: number; right: number };
  setLook(look: SidebarLook): void;
  /** One width, which the person cannot drag. */
  setWidth(width: number): void;
  setRows(rows: SidebarRow[], closed?: readonly string[]): void;
  /** A row held at the bottom, under the list. Null takes it away. */
  setFoot(foot: SidebarFoot | null): void;
  /** Marks a row. An id that is not in the list marks none. */
  setCurrent(id: string): void;
  /** `navigation: 'back'` shows the system's Back button, which sends `backTap`. */
  setBar(bar: SidebarBar): void;
  /** Off where the app has another menu, as in a narrow window. */
  setShown(shown: boolean): void;
  toggle(): void;
  focusSearch(): void;
  on(eventNames: string, callback: (data: any) => void, thisArg?: any): void;
}
