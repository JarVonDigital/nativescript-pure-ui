// Android: core Material TabView; SF Symbol, badge, minimise and accessory are ignored (plan F).
import { TabView, TabViewItem } from '@nativescript/core';
import type { Rect } from '../common/types.ts';
import { AppleBarTraits } from '../traits';
import {
  accessibilityHintProperty, accessoryProperty, appleAccessibilityLabelProperty, badgeProperty, minimizeBehaviorProperty,
  moreTabsPolicyProperty, selectedSymbolProperty, symbolProperty, tabIdProperty, validationProperty,
} from './common';

export class AppleTabBarItem extends TabViewItem {
  declare tabId: string;
  declare symbol: string;
  declare selectedSymbol: string;
  declare badge: string | number | null;
  declare appleAccessibilityLabel: string;
  declare appleAccessibilityHint: string;
}
tabIdProperty.register(AppleTabBarItem);
symbolProperty.register(AppleTabBarItem);
selectedSymbolProperty.register(AppleTabBarItem);
badgeProperty.register(AppleTabBarItem);
appleAccessibilityLabelProperty.register(AppleTabBarItem);
accessibilityHintProperty.register(AppleTabBarItem);

export class AppleTabBar extends TabView {
  iconOnly = false;
  static sidebarSelectEvent = 'sidebarSelect';
  setSidebarGroups(_groups: unknown[]): void {}
  setSidebarCurrent(_id: string): void {}
  static reselectEvent = 'reselect';
  static traitsChangeEvent = 'traitsChange';
  static contentLayoutChangeEvent = 'contentLayoutChange';
  readonly traits = new AppleBarTraits();
  declare minimizeBehavior: any;
  declare accessory: any;
  declare moreTabsPolicy: any;
  declare validation: any;
  getBarFrame(): Rect | null {
    return null;
  }

  getContentLayoutFrame(): Rect | null {
    return null;
  }
}
minimizeBehaviorProperty.register(AppleTabBar);
accessoryProperty.register(AppleTabBar);
moreTabsPolicyProperty.register(AppleTabBar);
validationProperty.register(AppleTabBar);
