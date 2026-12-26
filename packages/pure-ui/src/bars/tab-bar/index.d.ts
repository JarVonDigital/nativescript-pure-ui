import { TabView, TabViewItem, View, EventData } from '@nativescript/core';
import type {
  MoreTabsPolicy, Rect, TabMinimizeBehavior, TabRole, TraitsSnapshot, ValidationMode,
} from '../common/types';
import { AppleBarTraits } from '../traits';

export interface AppleReselectEventData extends EventData { index: number; tabId: string }
export interface AppleTraitsEventData extends EventData { traits: TraitsSnapshot; changed: (keyof TraitsSnapshot)[] }
export interface AppleContentLayoutEventData extends EventData { frame: Rect }

export declare class AppleTabBarItem extends TabViewItem {
  tabId: string;
  /** SF Symbol; fallback when `iconSource` is absent or cannot be loaded. */
  symbol: string;
  /** Primary icon: `res://asset-name` (template-rendered) or `sys://symbol`. Inherited from TabViewItem. */
  iconSource: string;
  selectedSymbol: string;
  badge: string | number | null;
  appleAccessibilityLabel: string;
  appleAccessibilityHint: string;
  role: TabRole | string;
}

export declare class AppleTabBar extends TabView {
  static reselectEvent: string;
  static traitsChangeEvent: string;
  static contentLayoutChangeEvent: string;
  static sidebarSelectEvent: string;
  /** Extra sidebar rows under headings (iPad and Mac); choosing one sends `sidebarSelect` with its id. */
  /** Indexes of tabs that the sidebar leaves out; they can still be selected in code. */
  hiddenTabs: number[];
  /** Takes tabs out of the bar, by index, for a person who may not open them. Only from the end. */
  setHiddenTabs(hidden: number[]): void;
  /** Hides the system tab bar and sidebar, for an app that draws its own menu. */
  barHidden: boolean;
  /** Icons without names; the name shows while a finger is on the bar (iPhone). On by default on an iPhone, off elsewhere. A side rail is always like this. */
  iconOnly: boolean;
  setSidebarGroups(groups: { id: string; title: string; items: { id: string; title: string; symbol?: string }[] }[]): void;
  /** Marks the open one of those rows ('' for none). */
  setSidebarCurrent(id: string): void;
  items: AppleTabBarItem[];
  minimizeBehavior: TabMinimizeBehavior;
  accessory: View | null;
  moreTabsPolicy: MoreTabsPolicy;
  validation: ValidationMode;
  readonly traits: AppleBarTraits;
  /** Window coordinates of the area not obscured by the tab bar; null before the view is in a window / on Android. */
  getContentLayoutFrame(): Rect | null;
  /** Window coordinates of the visible bar capsule of a floating tab bar; null when unknown (classic bar, Android). */
  getBarFrame(): Rect | null;
  on(eventNames: string, callback: (data: any) => void, thisArg?: any): void;
}
