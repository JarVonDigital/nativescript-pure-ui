import { Observable } from '@nativescript/core';
import type { SizeClass, TraitsSnapshot, VerticalBarEdge } from '../common/types.ts';

export const DEFAULT_TRAITS: TraitsSnapshot = {
  horizontalSizeClass: 'unspecified',
  verticalSizeClass: 'unspecified',
  isRegular: false,
  verticalBarEdge: 'none',
  layoutDirection: 'ltr',
  interfaceStyle: 'light',
  contentSizeCategory: 'UICTContentSizeCategoryL',
  isAccessibilityTextSize: false,
  increaseContrast: false,
  boldText: false,
  reduceMotion: false,
  reduceTransparency: false,
  voiceOver: false,
};

export class AppleBarTraits extends Observable implements TraitsSnapshot {
  horizontalSizeClass: SizeClass = DEFAULT_TRAITS.horizontalSizeClass;
  verticalSizeClass: SizeClass = DEFAULT_TRAITS.verticalSizeClass;
  isRegular = DEFAULT_TRAITS.isRegular;
  verticalBarEdge: VerticalBarEdge = DEFAULT_TRAITS.verticalBarEdge;
  layoutDirection: 'ltr' | 'rtl' = DEFAULT_TRAITS.layoutDirection;
  interfaceStyle: 'light' | 'dark' = DEFAULT_TRAITS.interfaceStyle;
  contentSizeCategory = DEFAULT_TRAITS.contentSizeCategory;
  isAccessibilityTextSize = DEFAULT_TRAITS.isAccessibilityTextSize;
  increaseContrast = DEFAULT_TRAITS.increaseContrast;
  boldText = DEFAULT_TRAITS.boldText;
  reduceMotion = DEFAULT_TRAITS.reduceMotion;
  reduceTransparency = DEFAULT_TRAITS.reduceTransparency;
  voiceOver = DEFAULT_TRAITS.voiceOver;

  snapshot(): TraitsSnapshot {
    const o: any = {};
    for (const k of Object.keys(DEFAULT_TRAITS)) o[k] = (this as any)[k];
    return o as TraitsSnapshot;
  }

  /** Copies a snapshot in and notifies per changed key. Returns changed keys. */
  assign(s: TraitsSnapshot): (keyof TraitsSnapshot)[] {
    const changed: (keyof TraitsSnapshot)[] = [];
    for (const k of Object.keys(DEFAULT_TRAITS) as (keyof TraitsSnapshot)[]) {
      if ((this as any)[k] !== s[k]) {
        (this as any)[k] = s[k];
        changed.push(k);
        this.notifyPropertyChange(k, s[k]);
      }
    }
    return changed;
  }
}
