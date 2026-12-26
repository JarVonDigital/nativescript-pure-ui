import { ContentView, EventData, View } from '@nativescript/core';
import type {
  AppleBarGroup, AppleBarItem, AppleOverflowConfig, AppleToolbarConfig, BarMinimizeBehavior, BarMinimizeRestoration,
  InterfaceStyle, NavigationControl, ScrollEdgeEffectStyle, TitleDisplay, TraitsSnapshot, ValidationMode, VerticalCompression,
} from '../common/types';
import { AppleBarTraits } from '../traits';

export interface AppleItemTapEventData extends EventData { id: string; item: AppleBarItem; selected?: boolean }
export interface AppleMenuItemTapEventData extends EventData { id: string; menuOwnerId: string }
export interface AppleNavigationTapEventData extends EventData { kind: 'back' | 'close' }
export interface AppleToolbarTraitsEventData extends EventData { traits: TraitsSnapshot; changed: (keyof TraitsSnapshot)[] }

export declare class AppleToolbar extends ContentView {
  static itemTapEvent: string;
  static menuItemTapEvent: string;
  static navigationTapEvent: string;
  static traitsChangeEvent: string;
  title: string;
  subtitle: string;
  titleDisplay: TitleDisplay;
  titleHidden: boolean;
  navigation: NavigationControl;
  navigationTitle: string;
  leading: AppleBarGroup[];
  center: AppleBarGroup[];
  trailing: AppleBarGroup[];
  overflow: AppleOverflowConfig | null;
  verticalCompression: VerticalCompression;
  scrollEdgeEffect: ScrollEdgeEffectStyle;
  minimizeBehavior: BarMinimizeBehavior;
  minimizeRestoration: BarMinimizeRestoration;
  barHidden: boolean;
  interfaceStyle: InterfaceStyle;
  edgeToEdge: boolean;
  contentScrollView: View | null;
  autoDetectScrollView: boolean;
  validation: ValidationMode;
  appName: string;
  readonly traits: AppleBarTraits;
  /** iOS only; undefined on Android. */
  readonly navigationController: any;
  readonly rootViewController: any;
  getConfig(): AppleToolbarConfig;
  applyConfig(config: AppleToolbarConfig): void;
  setBarHidden(hidden: boolean, animated?: boolean): void;
  on(eventNames: string, callback: (data: any) => void, thisArg?: any): void;
}
