// Trait + accessibility observer.
import { Application, IOSHelper } from '@nativescript/core';
import type { SizeClass, TraitsSnapshot } from '../common/types.ts';
import { DEFAULT_TRAITS } from '../traits/common';
import {
  VERTICAL_EDGE, boldText, has, increaseContrast, reduceMotion, reduceTransparency, voiceOver,
} from './api.ios';

const sizeClass = (v: number): SizeClass => (v === 1 ? 'compact' : v === 2 ? 'regular' : 'unspecified');

export function readTraits(tc: UITraitCollection): TraitsSnapshot {
  const cat = tc?.preferredContentSizeCategory ?? DEFAULT_TRAITS.contentSizeCategory;
  const h = sizeClass(tc?.horizontalSizeClass ?? 0);
  let edge: TraitsSnapshot['verticalBarEdge'] = 'none';
  if (tc && has(tc, 'verticalBarEdge')) edge = VERTICAL_EDGE[(tc as any).verticalBarEdge] ?? 'none';
  return {
    horizontalSizeClass: h,
    verticalSizeClass: sizeClass(tc?.verticalSizeClass ?? 0),
    isRegular: h === 'regular',
    verticalBarEdge: edge,
    layoutDirection: tc?.layoutDirection === UITraitEnvironmentLayoutDirection.RightToLeft ? 'rtl' : 'ltr',
    interfaceStyle: tc?.userInterfaceStyle === UIUserInterfaceStyle.Dark ? 'dark' : 'light',
    contentSizeCategory: String(cat),
    isAccessibilityTextSize: !!cat && UIContentSizeCategoryIsAccessibilityCategory(cat),
    increaseContrast: increaseContrast(),
    boldText: boldText(),
    reduceMotion: reduceMotion(),
    reduceTransparency: reduceTransparency(),
    voiceOver: voiceOver(),
  };
}

const A11Y_NOTIFICATIONS = [
  'UIAccessibilityReduceMotionStatusDidChangeNotification',
  'UIAccessibilityReduceTransparencyStatusDidChangeNotification',
  'UIAccessibilityDarkerSystemColorsStatusDidChangeNotification',
  'UIAccessibilityBoldTextStatusDidChangeNotification',
  'UIAccessibilityVoiceOverStatusDidChangeNotification',
];

function traitTypes(): any[] {
  const t: any[] = [
    UITraitHorizontalSizeClass, UITraitVerticalSizeClass, UITraitLayoutDirection, UITraitUserInterfaceStyle,
    UITraitPreferredContentSizeCategory, UITraitAccessibilityContrast, UITraitLegibilityWeight,
  ].filter((x) => x != null);
  const extra = (UITraitCollection as any).systemTraitsAffectingVerticalBarEdge;
  if (extra && typeof extra.count === 'number') {
    for (let i = 0; i < extra.count; i++) t.push(extra.objectAtIndex(i));
  }
  return t;
}

/**
 * Observes trait + accessibility changes. `onChange` is invoked only when at least one key differs from the
 * previous snapshot. `fallbackOwner` is the NS view used for the iOS 16 path (no registerForTraitChanges).
 */
export function observeTraits(
  controller: UIViewController,
  onChange: (s: TraitsSnapshot, changed: (keyof TraitsSnapshot)[]) => void,
  fallbackOwner?: any,
): () => void {
  let disposed = false;
  let last = readTraits(controller.traitCollection);
  const emit = () => {
    if (disposed) return;
    const next = readTraits(controller.traitCollection);
    const changed = (Object.keys(next) as (keyof TraitsSnapshot)[]).filter((k) => next[k] !== last[k]);
    if (!changed.length) return;
    last = next;
    onChange(next, changed);
  };

  let reg: any = null;
  const nsListeners: [string, () => void][] = [];
  if (has(controller, 'registerForTraitChanges:withHandler:')) {
    reg = (controller as any).registerForTraitChangesWithHandler(traitTypes(), () => emit());
  } else if (fallbackOwner) {
    for (const ev of [IOSHelper.traitCollectionColorAppearanceChangedEvent, IOSHelper.traitCollectionLayoutDirectionChangedEvent, 'layoutChanged']) {
      fallbackOwner.on(ev, emit);
      nsListeners.push([ev, emit]);
    }
  }
  const observers: [any, string][] = A11Y_NOTIFICATIONS.map((name) => [Application.ios.addNotificationObserver(name, () => emit()), name]);

  // Report the initial state once so consumers get a seed through the same path.
  return () => {
    if (disposed) return;
    disposed = true;
    if (reg != null && has(controller, 'unregisterForTraitChanges:')) {
      try { (controller as any).unregisterForTraitChanges(reg); } catch (_) { /* controller already gone */ }
    }
    reg = null;
    for (const [o, n] of observers) Application.ios.removeNotificationObserver(o, n);
    for (const [ev, fn] of nsListeners) fallbackOwner?.off(ev, fn);
  };
}
