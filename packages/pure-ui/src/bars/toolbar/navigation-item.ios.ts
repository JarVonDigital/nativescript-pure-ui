// Applies an AppleToolbarConfig to one UINavigationItem. Shared by AppleToolbar (its root controller) and
// AppleSplitView (every page it hosts), so each pushed controller can carry its own bar.
import { normalizeTrailing } from '../common/plan.ts';
import type { AppleToolbarConfig, ValidationMode } from '../common/types.ts';
import { reportIssues, validateToolbar } from '../common/validate.ts';
import { MINIMIZATION_BEHAVIOR, MINIMIZATION_RESTORATION, VBCB, appName as bundleAppName, setIfSupported } from '../ios/api.ios';
import type { BarItemCache } from './bar-items.ios';

export interface NavigationItemContext {
  validation: ValidationMode;
  appName?: string;
  /** Issue keys already reported, so each warning prints once per owner. */
  seen: Set<string>;
  /** False when several pages share the navigation controller: it then keeps prefersLargeTitles on and each item picks. */
  ownsLargeTitles?: boolean;
}

/** Title, title display, item groups, overflow, compression and minimisation. Bar visibility and style are the caller's. */
export function applyNavigationItem(
  nav: UINavigationController, item: UINavigationItem, cfg: AppleToolbarConfig, cache: BarItemCache, ctx: NavigationItemContext,
): void {
  const ni = item as any;

  // 1. title
  ni.title = cfg.title || null;
  setIfSupported(ni, 'setSubtitle:', () => { ni.subtitle = (!cfg.head && cfg.subtitle) || null; });

  // 2. title display
  const td = cfg.titleDisplay ?? 'automatic';
  if (ctx.ownsLargeTitles !== false) nav.navigationBar.prefersLargeTitles = td !== 'inline';
  // Sharing a controller that prefers large titles, 'inline' must be Never (2): Inline (3) still shows it large.
  ni.largeTitleDisplayMode = { automatic: 0, large: 1, inline: ctx.ownsLargeTitles === false ? 2 : 3 }[td] ?? 0;

  // Left alone when unset, so a page's own bar colors (split barForeground) survive.
  if (cfg.titleHidden !== undefined) {
    const clear = cfg.titleHidden ? UINavigationBarAppearance.new() : null;
    if (clear) {
      const attrs = NSDictionary.dictionaryWithObjectForKey(UIColor.clearColor, NSForegroundColorAttributeName) as any;
      clear.configureWithTransparentBackground();
      clear.titleTextAttributes = attrs;
      setIfSupported(clear as any, 'setSubtitleTextAttributes:', () => { (clear as any).subtitleTextAttributes = attrs; });
    }
    ni.standardAppearance = ni.compactAppearance = ni.scrollEdgeAppearance = clear;
  }

  // 3. validation
  reportIssues(validateToolbar(cfg, { appName: ctx.appName || bundleAppName() }), ctx.validation, ctx.seen);

  // 4. groups (navigation group first, in its own section)
  const live = new Set<string>();
  const mark = (gs: any[]) => gs.forEach((g) => g.items.forEach((i: any) => live.add(i.id)));
  mark(cfg.leading ?? []); mark(cfg.center ?? []); mark(cfg.trailing ?? []);
  const lead: UIBarButtonItemGroup[] = [];
  if (cfg.navigation === 'back' || cfg.navigation === 'close') {
    const kind = cfg.navigation;
    const nb = cache.navigation(kind, cfg.navigationTitle || (kind === 'back' ? 'Back' : 'Close'));
    lead.push(UIBarButtonItemGroup.alloc().initWithBarButtonItemsRepresentativeItem([nb] as any, null));
  }
  if (cfg.head) {
    const head = UIBarButtonItemGroup.alloc().initWithBarButtonItemsRepresentativeItem([cache.head(cfg.head)] as any, null);
    head.alwaysAvailable = true; // the overflow menu cannot show it
    lead.push(head);
  }
  // An empty view in the title's place keeps the name from being drawn twice.
  if (!!cfg.head !== !!ni.titleView) ni.titleView = cfg.head ? UIView.new() : null;
  for (const g of cfg.leading ?? []) lead.push(...cache.groups(g));
  const center = (cfg.center ?? []).flatMap((g) => cache.groups(g));
  const trail = normalizeTrailing(cfg.trailing ?? []).flatMap((g) => cache.groups(g));
  ni.leadingItemGroups = lead as any;
  ni.centerItemGroups = center as any;
  ni.trailingItemGroups = trail as any;
  cache.prune(live);

  // 5. overflow
  const ov = cfg.overflow;
  if (ov?.items?.length) {
    const menu = cache.overflowMenu(ov.title, ov.items);
    ni.additionalOverflowItems = UIDeferredMenuElement.elementWithUncachedProvider((completion: any) => {
      completion(NSArray.arrayWithArray([menu] as any));
    });
  } else {
    ni.additionalOverflowItems = null;
  }

  // 6. vertical compression (iOS 27.1)
  setIfSupported(ni, 'setVerticalBarCompressionBehavior:', () => {
    const v = cfg.verticalCompression;
    ni.verticalBarCompressionBehavior = v === 'task' ? VBCB.prefersBarItems : v === 'navigation' ? VBCB.prefersTabBar : VBCB.automatic;
  });

  // 7. minimisation (iOS 27.0): property is `copy`, always assign a fresh object
  if (typeof UIBarMinimization !== 'undefined') {
    setIfSupported(ni, 'setNavigationBarMinimization:', () => {
      const m = UIBarMinimization.new();
      m.minimizationBehavior = MINIMIZATION_BEHAVIOR[cfg.minimizeBehavior ?? 'automatic'] ?? 0;
      m.restorationBehavior = MINIMIZATION_RESTORATION[cfg.minimizeRestoration ?? 'automatic'] ?? 0;
      ni.navigationBarMinimization = m;
    });
  }
}

/** Clears what applyNavigationItem set, before the item's owner is disposed. */
export function clearNavigationItem(item: UINavigationItem | null | undefined): void {
  const ni = item as any;
  if (!ni) return;
  ni.additionalOverflowItems = null;
  ni.leadingItemGroups = NSArray.new();
  ni.centerItemGroups = NSArray.new();
  ni.trailingItemGroups = NSArray.new();
}
