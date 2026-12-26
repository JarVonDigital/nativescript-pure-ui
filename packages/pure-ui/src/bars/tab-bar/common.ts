// Shared property definitions for AppleTabBar / AppleTabBarItem (no platform globals).
import { Property } from '@nativescript/core';
import type { MoreTabsPolicy, TabMinimizeBehavior, ValidationMode } from '../common/types.ts';

const refresh = (target: any) => target._appleItemChanged?.();

export const tabIdProperty = new Property<any, string>({ name: 'tabId', defaultValue: '' });
export const symbolProperty = new Property<any, string>({ name: 'symbol', defaultValue: undefined, valueChanged: refresh });
export const selectedSymbolProperty = new Property<any, string>({ name: 'selectedSymbol', defaultValue: undefined, valueChanged: refresh });
export const badgeProperty = new Property<any, string | number | null>({
  name: 'badge', defaultValue: null, valueChanged: refresh,
});
export const accessibilityHintProperty = new Property<any, string>({ name: 'appleAccessibilityHint', defaultValue: undefined, valueChanged: refresh });
export const appleAccessibilityLabelProperty = new Property<any, string>({ name: 'appleAccessibilityLabel', defaultValue: undefined, valueChanged: refresh });

export const minimizeBehaviorProperty = new Property<any, TabMinimizeBehavior>({
  name: 'minimizeBehavior', defaultValue: 'automatic',
  valueChanged: (t, _o, v) => { t.iosTabBarMinimizeBehavior = v; },
});
export const accessoryProperty = new Property<any, any>({
  name: 'accessory', defaultValue: null,
  valueChanged: (t, _o, v) => { t.iosBottomAccessory = v; },
});
export const moreTabsPolicyProperty = new Property<any, MoreTabsPolicy>({ name: 'moreTabsPolicy', defaultValue: 'warn' });
export const validationProperty = new Property<any, ValidationMode>({ name: 'validation', defaultValue: 'warn' });

export const REENTRANT_EVENTS = {
  reselect: 'reselect',
  traitsChange: 'traitsChange',
  contentLayoutChange: 'contentLayoutChange',
} as const;

export function badgeString(b: string | number | null | undefined): string | null {
  if (b == null || b === '') return null;
  return typeof b === 'number' ? String(b) : b;
}
