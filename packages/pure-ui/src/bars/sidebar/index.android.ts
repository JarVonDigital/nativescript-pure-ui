// Android fallback: just the content. The app draws its own menu there.
import { GridLayout } from '@nativescript/core';
import type { SidebarBar, SidebarFoot, SidebarLook, SidebarRow } from './common';

export * from './common';

export class AppleSidebar extends GridLayout {
  static rowTapEvent = 'rowTap';
  static closedChangeEvent = 'closedChange';
  static itemTapEvent = 'itemTap';
  static menuItemTapEvent = 'menuItemTap';
  static backTapEvent = 'backTap';
  static roomChangeEvent = 'roomChange';
  readonly focused = false;
  readonly covers = { top: 0, left: 0, bottom: 0, right: 0 };
  setLook(_look: SidebarLook): void {}
  setWidth(_width: number): void {}
  setRows(_rows: SidebarRow[], _closed?: readonly string[]): void {}
  setFoot(_foot: SidebarFoot | null): void {}
  setCurrent(_id: string): void {}
  setBar(_bar: SidebarBar): void {}
  setShown(_shown: boolean): void {}
  toggle(): void {}
  focusSearch(): void {}
}
