// Shared base for AppleToolbar: property definitions, config snapshot/apply (no platform globals).
import { ContentView, Property, View } from '@nativescript/core';
import type {
  AppleBarGroup, AppleOverflowConfig, AppleToolbarConfig, BarMinimizeBehavior, BarMinimizeRestoration, InterfaceStyle,
  NavigationControl, ScrollEdgeEffectStyle, TitleDisplay, ValidationMode, VerticalCompression,
} from '../common/types.ts';

function prop<T>(name: string, defaultValue: T) {
  return new Property<AppleToolbarBase, T>({
    name,
    defaultValue,
    equalityComparer: (a: any, b: any) => a === b,
    valueChanged: (target) => target._scheduleApply(),
  });
}

export const titleProperty = prop<string>('title', '');
export const subtitleProperty = prop<string>('subtitle', '');
export const titleDisplayProperty = prop<TitleDisplay>('titleDisplay', 'automatic');
export const titleHiddenProperty = prop<boolean>('titleHidden', false);
export const navigationProperty = prop<NavigationControl>('navigation', 'none');
export const navigationTitleProperty = prop<string>('navigationTitle', '');
export const leadingProperty = prop<AppleBarGroup[]>('leading', []);
export const centerProperty = prop<AppleBarGroup[]>('center', []);
export const trailingProperty = prop<AppleBarGroup[]>('trailing', []);
export const overflowProperty = prop<AppleOverflowConfig | null>('overflow', null);
export const verticalCompressionProperty = prop<VerticalCompression>('verticalCompression', 'automatic');
export const scrollEdgeEffectProperty = prop<ScrollEdgeEffectStyle>('scrollEdgeEffect', 'automatic');
export const minimizeBehaviorProperty = prop<BarMinimizeBehavior>('minimizeBehavior', 'automatic');
export const minimizeRestorationProperty = prop<BarMinimizeRestoration>('minimizeRestoration', 'automatic');
export const barHiddenProperty = prop<boolean>('barHidden', false);
export const interfaceStyleProperty = prop<InterfaceStyle>('interfaceStyle', 'system');
export const edgeToEdgeProperty = prop<boolean>('edgeToEdge', false);
export const contentScrollViewProperty = prop<View | null>('contentScrollView', null);
export const autoDetectScrollViewProperty = prop<boolean>('autoDetectScrollView', true);
export const validationProperty = prop<ValidationMode>('validation', 'warn');
export const appNameProperty = prop<string>('appName', '');

const ALL = [
  titleProperty, subtitleProperty, titleDisplayProperty, titleHiddenProperty, navigationProperty, navigationTitleProperty, leadingProperty,
  centerProperty, trailingProperty, overflowProperty, verticalCompressionProperty, scrollEdgeEffectProperty,
  minimizeBehaviorProperty, minimizeRestorationProperty, barHiddenProperty, interfaceStyleProperty, edgeToEdgeProperty,
  contentScrollViewProperty, autoDetectScrollViewProperty, validationProperty, appNameProperty,
];

export function registerToolbarProperties(cls: { prototype: AppleToolbarBase }): void {
  for (const p of ALL) p.register(cls);
}

export class AppleToolbarBase extends ContentView {
  static itemTapEvent = 'itemTap';
  static menuItemTapEvent = 'menuItemTap';
  static navigationTapEvent = 'navigationTap';
  static traitsChangeEvent = 'traitsChange';

  declare title: string;
  declare subtitle: string;
  declare titleDisplay: TitleDisplay;
  declare titleHidden: boolean;
  declare navigation: NavigationControl;
  declare navigationTitle: string;
  declare leading: AppleBarGroup[];
  declare center: AppleBarGroup[];
  declare trailing: AppleBarGroup[];
  declare overflow: AppleOverflowConfig | null;
  declare verticalCompression: VerticalCompression;
  declare scrollEdgeEffect: ScrollEdgeEffectStyle;
  declare minimizeBehavior: BarMinimizeBehavior;
  declare minimizeRestoration: BarMinimizeRestoration;
  declare barHidden: boolean;
  declare interfaceStyle: InterfaceStyle;
  declare edgeToEdge: boolean;
  declare contentScrollView: View | null;
  declare autoDetectScrollView: boolean;
  declare validation: ValidationMode;
  declare appName: string;

  private _batching = false;

  /** Coalesces property changes into one native update (overridden per platform). */
  _scheduleApply(): void {}

  getConfig(): AppleToolbarConfig {
    return {
      title: this.title, subtitle: this.subtitle, titleDisplay: this.titleDisplay, titleHidden: this.titleHidden, navigation: this.navigation,
      navigationTitle: this.navigationTitle, leading: this.leading, center: this.center, trailing: this.trailing,
      overflow: this.overflow, verticalCompression: this.verticalCompression, scrollEdgeEffect: this.scrollEdgeEffect,
      minimizeBehavior: this.minimizeBehavior, minimizeRestoration: this.minimizeRestoration, barHidden: this.barHidden,
      interfaceStyle: this.interfaceStyle, edgeToEdge: this.edgeToEdge,
    };
  }

  /** Sets every config property (missing ones reset to defaults) in one batch: one native update. */
  applyConfig(c: AppleToolbarConfig): void {
    this._batching = true;
    try {
      this.title = c.title ?? '';
      this.subtitle = c.subtitle ?? '';
      this.titleDisplay = c.titleDisplay ?? 'automatic';
      this.titleHidden = c.titleHidden ?? false;
      this.navigation = c.navigation ?? 'none';
      this.navigationTitle = c.navigationTitle ?? '';
      this.leading = c.leading ?? [];
      this.center = c.center ?? [];
      this.trailing = c.trailing ?? [];
      this.overflow = c.overflow ?? null;
      this.verticalCompression = c.verticalCompression ?? 'automatic';
      this.scrollEdgeEffect = c.scrollEdgeEffect ?? 'automatic';
      this.minimizeBehavior = c.minimizeBehavior ?? 'automatic';
      this.minimizeRestoration = c.minimizeRestoration ?? 'automatic';
      this.barHidden = c.barHidden ?? false;
      this.interfaceStyle = c.interfaceStyle ?? 'system';
      this.edgeToEdge = c.edgeToEdge ?? false;
    } finally {
      this._batching = false;
    }
  }

  setBarHidden(hidden: boolean, _animated = true): void {
    this.barHidden = hidden;
  }
}
