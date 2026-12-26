// Single place for iOS availability checks and guarded wrappers.
import type { AppleBarItem, BarVisibilityPriority } from '../common/types.ts';

/** Runtime OS version, e.g. 27.2. Never use alone for 27.x features: also check selectors with has(). */
export const sdk = (): number => parseFloat(UIDevice.currentDevice.systemVersion);

export function has(obj: any, selector: string): boolean {
  return !!obj && typeof obj.respondsToSelector === 'function' && obj.respondsToSelector(selector) === true;
}

export function setIfSupported(target: any, setter: string, apply: () => void): boolean {
  if (!has(target, setter)) return false;
  apply();
  return true;
}

const warned = new Set<string>();
export function warnOnce(key: string, msg: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn('[pure-ui] ' + msg);
}

export function symbolImage(name: string | undefined | null): UIImage | null {
  if (!name) return null;
  const img = UIImage.systemImageNamed(name);
  if (!img) warnOnce('sym:' + name, `SF Symbol "${name}" not found`);
  return img ?? null;
}

/** The icon at `points`, in the middle of a clear square of `room`. An app's own drawing does not follow a symbol configuration, so it is drawn at that size. */
export function sizedImage(img: UIImage, points: number, room = 0): UIImage {
  if (img.symbolImage) return img.imageByApplyingSymbolConfiguration(UIImageSymbolConfiguration.configurationWithPointSizeWeight(points, UIImageSymbolWeight.Regular))!;
  const edge = points + 3, all = Math.max(edge, room), off = (all - edge) / 2; // a symbol is drawn a little larger than its point size
  return UIGraphicsImageRenderer.alloc().initWithSize(CGSizeMake(all, all))
    .imageWithActions(() => img.drawInRect(CGRectMake(off, off, edge, edge)))
    .imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate);
}

/**
 * Primary image for an icon: `iconSource` (`res://name` = asset-catalog / bundle image, `sys://name` = SF Symbol) first,
 * then the SF Symbol `symbol` as fallback. Asset images are always returned as template images so the system tints them.
 */
export function iconImage(iconSource: string | undefined | null, symbol?: string | null, config?: UIImageConfiguration | null): UIImage | null {
  if (iconSource) {
    let img: UIImage | null = null;
    if (iconSource.startsWith('sys://')) {
      const name = iconSource.slice('sys://'.length);
      img = (config ? UIImage.systemImageNamedWithConfiguration(name, config as UIImageSymbolConfiguration) : UIImage.systemImageNamed(name)) ?? null;
    } else if (iconSource.startsWith('res://')) {
      img = UIImage.imageNamed(iconSource.slice('res://'.length)) ?? null;
      if (img) img = img.imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate);
    }
    if (img) return img;
    warnOnce('icon:' + iconSource, `icon "${iconSource}" not found${symbol ? ', falling back to SF Symbol' : ''}`);
  }
  if (!symbol) return null;
  if (config) {
    const img = UIImage.systemImageNamedWithConfiguration(symbol, config as UIImageSymbolConfiguration);
    if (!img) warnOnce('sym:' + symbol, `SF Symbol "${symbol}" not found`);
    return img ?? null;
  }
  return symbolImage(symbol);
}

// Numeric values (UIBarButtonItem.h:66-70): resolved from the runtime constants, never assumed.
export function priorityValue(p: BarVisibilityPriority): number | undefined {
  switch (p) {
    case 'low': return typeof UIBarButtonItemVisibilityPriorityLow !== 'undefined' ? UIBarButtonItemVisibilityPriorityLow : undefined;
    case 'high': return typeof UIBarButtonItemVisibilityPriorityHigh !== 'undefined' ? UIBarButtonItemVisibilityPriorityHigh : undefined;
    default: return typeof UIBarButtonItemVisibilityPriorityStandard !== 'undefined' ? UIBarButtonItemVisibilityPriorityStandard : undefined;
  }
}

export function makeBadge(b: AppleBarItem['badge']): UIBarButtonItemBadge | null {
  if (b == null || b === '') return null;
  if (typeof UIBarButtonItemBadge === 'undefined') return null;
  if (b === 'indicator') return UIBarButtonItemBadge.indicatorBadge();
  if (typeof b === 'number') return UIBarButtonItemBadge.badgeWithCount(b);
  return UIBarButtonItemBadge.badgeWithString(String(b));
}

export const reduceMotion = (): boolean => UIAccessibilityIsReduceMotionEnabled();
export const reduceTransparency = (): boolean => UIAccessibilityIsReduceTransparencyEnabled();
export const increaseContrast = (): boolean => UIAccessibilityDarkerSystemColorsEnabled();
export const boldText = (): boolean => UIAccessibilityIsBoldTextEnabled();
export const voiceOver = (): boolean => UIAccessibilityIsVoiceOverRunning();

export function appName(): string {
  const d = NSBundle.mainBundle.objectForInfoDictionaryKey('CFBundleDisplayName');
  const n = NSBundle.mainBundle.objectForInfoDictionaryKey('CFBundleName');
  return String(d ?? n ?? '');
}

// Ordinal values from the 27.2 headers (explicit = 0 start, cases in order). R10: the demo logs raw values.
export const VBCB = { automatic: 0, prefersBarItems: 1, prefersTabBar: 2 } as const;
export const VERTICAL_EDGE = ['none', 'leading', 'trailing'] as const;
export const MINIMIZATION_BEHAVIOR = { automatic: 0, never: 1, onScrollDown: 2, onScrollUp: 3 } as const;
export const MINIMIZATION_RESTORATION = { automatic: 0, atScrollEdge: 1 } as const;

/** Availability report used by the demo screen (T3 DoD). */
export function availabilityReport(): Record<string, boolean> {
  const item = UIBarButtonItem.alloc().init();
  const ni = UINavigationItem.alloc().initWithTitle('x');
  const tc = UITraitCollection.currentTraitCollection;
  const tbc = UITabBarController.alloc().init();
  return {
    'UIBarButtonItem.visibilityPriority': has(item, 'setVisibilityPriority:'),
    'UIBarButtonItem.badge': has(item, 'setBadge:'),
    'UINavigationItem.verticalBarCompressionBehavior': has(ni, 'setVerticalBarCompressionBehavior:'),
    'UINavigationItem.navigationBarMinimization': has(ni, 'setNavigationBarMinimization:'),
    'UINavigationItem.subtitle': has(ni, 'setSubtitle:'),
    'UITraitCollection.verticalBarEdge': has(tc, 'verticalBarEdge'),
    'UITabBarController.contentLayoutGuide': has(tbc, 'contentLayoutGuide'),
    'UITabBarController.tabBarMinimizeBehavior': has(tbc, 'setTabBarMinimizeBehavior:'),
    'UITabBarController.performBatchUpdates': has(tbc, 'performBatchUpdates:'),
    'UIBarMinimization class': typeof UIBarMinimization !== 'undefined',
    'UIGlassEffect class': typeof UIGlassEffect !== 'undefined',
    'UIBarButtonItemBadge class': typeof UIBarButtonItemBadge !== 'undefined',
    'UIBarButtonItemVisibilityPriorityHigh const': typeof UIBarButtonItemVisibilityPriorityHigh !== 'undefined',
    'registerForTraitChanges': has(tbc, 'registerForTraitChanges:withHandler:'),
  };
}
