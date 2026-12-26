import { Observable } from '@nativescript/core';
import type { TraitsSnapshot } from '../common/types';

export declare const DEFAULT_TRAITS: TraitsSnapshot;
export declare class AppleBarTraits extends Observable implements TraitsSnapshot {
  horizontalSizeClass: TraitsSnapshot['horizontalSizeClass'];
  verticalSizeClass: TraitsSnapshot['verticalSizeClass'];
  isRegular: boolean;
  verticalBarEdge: TraitsSnapshot['verticalBarEdge'];
  layoutDirection: 'ltr' | 'rtl';
  interfaceStyle: 'light' | 'dark';
  contentSizeCategory: string;
  isAccessibilityTextSize: boolean;
  increaseContrast: boolean;
  boldText: boolean;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  voiceOver: boolean;
  snapshot(): TraitsSnapshot;
  assign(s: TraitsSnapshot): (keyof TraitsSnapshot)[];
}
/** iOS only. Attaches an observer to a view controller; returns an idempotent disposer. Android: no-op. */
export declare function observeTraits(
  controller: any,
  onChange: (s: TraitsSnapshot, changed: (keyof TraitsSnapshot)[]) => void,
  fallbackOwner?: any,
): () => void;
export declare function readTraits(tc: any): TraitsSnapshot;
/** Diagnostics: which guarded iOS 26/27 APIs are present at runtime (empty on Android). */
export declare function availabilityReport(): Record<string, boolean>;
