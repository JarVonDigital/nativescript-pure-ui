// Public types for the Apple bars. No runtime imports; erasable TypeScript only.

export type SFSymbolName = string;
export type BarVisibilityPriority = 'low' | 'standard' | 'high';
export type TabMinimizeBehavior = 'automatic' | 'never' | 'onScrollDown' | 'onScrollUp';
export type BarMinimizeBehavior = 'automatic' | 'never' | 'onScrollDown' | 'onScrollUp';
export type BarMinimizeRestoration = 'automatic' | 'atScrollEdge';
/** 'navigation' = keep the tab bar, overflow toolbar items (system default). 'task' = minimise the tab bar first. */
export type VerticalCompression = 'automatic' | 'navigation' | 'task';
export type ScrollEdgeEffectStyle = 'automatic' | 'soft' | 'hard' | 'none';
export type TitleDisplay = 'automatic' | 'large' | 'inline';
export type InterfaceStyle = 'system' | 'light' | 'dark';
export type VerticalBarEdge = 'none' | 'leading' | 'trailing';
export type SizeClass = 'unspecified' | 'compact' | 'regular';
export type ValidationMode = 'warn' | 'throw' | 'off';
export type NavigationControl = 'none' | 'back' | 'close';
export type TabRole = 'default' | 'search' | 'prominent';
export type MoreTabsPolicy = 'system' | 'warn' | 'throw';

export interface AppleTabItemConfig {
  tabId: string;
  title: string;
  symbol?: SFSymbolName;
  selectedSymbol?: SFSymbolName;
  iconSource?: string;
  badge?: string | number | null;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  role?: TabRole;
}

export interface AppleMenuItem {
  id: string;
  title: string;
  symbol?: SFSymbolName;
  destructive?: boolean;
  checked?: boolean;
  disabled?: boolean;
  children?: AppleMenuItem[];
}

export interface AppleBarMenu {
  title?: string;
  items: AppleMenuItem[];
}

export interface AppleBarItem {
  id: string;
  title: string;
  symbol?: SFSymbolName;
  display?: 'symbol' | 'text';
  systemItem?: 'close' | 'done' | 'cancel' | 'edit' | 'add' | 'search' | 'share' | 'compose' | 'undo' | 'redo';
  prominent?: boolean;
  /** No glass behind it: the icon alone (iOS 26). */
  plain?: boolean;
  visibilityPriority?: BarVisibilityPriority;
  badge?: number | string | 'indicator' | null;
  toggles?: boolean;
  selected?: boolean;
  enabled?: boolean;
  hidden?: boolean;
  menu?: AppleBarMenu;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityValue?: string;
}

export interface AppleBarGroup {
  id: string;
  items: AppleBarItem[];
  visibilityPriority?: BarVisibilityPriority;
  representative?: { title: string; symbol: SFSymbolName };
  alwaysAvailable?: boolean;
}

export interface AppleOverflowConfig {
  title?: string;
  items: AppleMenuItem[];
}

/** The page header, `pure-page-header`, in Apple's bar: where you are, and the pages of that place. */
export interface AppleBarHead {
  name?: string;
  /** A page with a `symbol` is that icon, with its label read aloud. */
  pages: readonly { id: string; label: string; symbol?: SFSymbolName }[];
  /** The id of the open page. */
  current?: string;
  opened: (id: string) => void;
  /** The app's fonts and colors: `text` for the name and the open page, `muted` for the rest, `accent` for the line under it. */
  look?: { font?: string; nameFont?: string; accent?: string; text?: string; muted?: string; line?: string };
  /** Room before the name, so it starts where the page's own words do. */
  inset?: number;
}

export interface AppleToolbarConfig {
  title?: string;
  /** Drawn at the start of the bar in place of the title, which Back and VoiceOver still use. On a Mac the app also hides
   *  its window's title (`titlebar.titleVisibility`). iOS only. */
  head?: AppleBarHead | null;
  subtitle?: string;
  titleDisplay?: TitleDisplay;
  /** Draw the title and subtitle in no color: the bar keeps its size and VoiceOver still reads them. iOS only. */
  titleHidden?: boolean;
  navigation?: NavigationControl;
  navigationTitle?: string;
  leading?: AppleBarGroup[];
  center?: AppleBarGroup[];
  trailing?: AppleBarGroup[];
  overflow?: AppleOverflowConfig | null;
  verticalCompression?: VerticalCompression;
  scrollEdgeEffect?: ScrollEdgeEffectStyle;
  minimizeBehavior?: BarMinimizeBehavior;
  minimizeRestoration?: BarMinimizeRestoration;
  barHidden?: boolean;
  interfaceStyle?: InterfaceStyle;
  /** Extend the content surface beneath iOS bars while keeping layout insets for controls. iOS only. */
  edgeToEdge?: boolean;
  /** The page takes the bar's own room too: for a page that draws its head itself while the bar's buttons are in a Duo's rail. Split view only. */
  underBar?: boolean;
}

export type ValidationCode =
  | 'missing-title' | 'missing-symbol' | 'duplicate-id' | 'too-many-groups' | 'multiple-prominent'
  | 'prominent-not-trailing' | 'reserved-ellipsis' | 'text-navigation' | 'title-too-long' | 'title-is-app-name'
  | 'too-many-tabs' | 'tab-missing-icon' | 'menu-too-deep' | 'empty-group' | 'badge-low-priority';

export interface ValidationIssue {
  level: 'error' | 'warning';
  code: ValidationCode;
  message: string;
  path: string;
}

export interface TraitsSnapshot {
  horizontalSizeClass: SizeClass;
  verticalSizeClass: SizeClass;
  isRegular: boolean;
  verticalBarEdge: VerticalBarEdge;
  layoutDirection: 'ltr' | 'rtl';
  interfaceStyle: 'light' | 'dark';
  contentSizeCategory: string;
  isAccessibilityTextSize: boolean;
  increaseContrast: boolean;
  boldText: boolean;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  voiceOver: boolean;
}

export interface FloatingControlButtonSpec {
  id: string;
  title: string;
  /** SF Symbol; fallback when `iconSource` is absent or cannot be loaded. At least one of the two is needed. */
  symbol?: SFSymbolName;
  /** Primary icon: `res://asset-name` (template-rendered asset) or `sys://symbol`. */
  iconSource?: string;
  enabled?: boolean;
  selected?: boolean;
  accessibilityValue?: string;
  /** Text shown instead of an icon (a pill segment, e.g. a clock). Update freely: it is not part of the rebuild signature. */
  label?: string;
  /** Segment width in points (default: the square hit target). */
  width?: number;
}
export interface FloatingControlSpec {
  id: string;
  buttons: FloatingControlButtonSpec[];
  accessibilityLabel?: string;
  accessibilityValue?: string;
  anchor: 'center' | 'trailing';
  /** Optional horizontal displacement in window points, applied before edge clamping. */
  horizontalOffset?: number;
  /** Optional displacement as a fraction of the current app window width (re-evaluated on every layout). */
  horizontalOffsetRatio?: number;
  /** Align the grouped controls just inside this fraction of the app window width. */
  groupTrailingEdgeRatio?: number;
  /** iPad (sidebarIdiom): window-coordinate x range the control must stay inside (centre -> its centre, trailing -> its trailing edge). */
  region?: { x: number; width: number };
}

export interface Rect { x: number; y: number; width: number; height: number }
export interface Insets { top: number; left: number; bottom: number; right: number }
