// AppleSplitView iOS: a UISplitViewController (double column) whose columns are UINavigationControllers.
// Children are NativeScript views tagged with `splitColumn` (column roots) or `splitPage` (pushable pages). Each is
// hosted in its own AppleBarContentController, so UIKit owns navigation: push/pop, the system back button and
// swipes, the iOS 18 zoom transition and collapsing to one stack when the width becomes compact.
import { Color, IOSHelper, ListView, ScrollView, Utils, View, WebView, eachDescendant } from '@nativescript/core';
import type { AppleBarItem, AppleToolbarConfig } from '../common/types.ts';
import { BarItemCache, ToolbarEvents } from '../toolbar/bar-items.ios';
import { AppleBarContentController, appStatusBarStyle } from '../toolbar/content-controller.ios';
import { applyNavigationItem, clearNavigationItem } from '../toolbar/navigation-item.ios';
import { reduceMotion } from '../ios/api.ios';
import { AppleSplitViewBase, SplitColumnRole, SplitPageOptions, SplitPushOptions, pageKeyOf } from './common';
import { ZoomAnimator } from './zoom-animator.ios';

export * from './common';

const layout = Utils.layout;
const EDGE_TOP = 1; // NSDirectionalRectEdge.Top
const EDGE_BOTTOM = 4; // NSDirectionalRectEdge.Bottom
const COLUMN = { primary: 0, secondary: 2 } as const; // UISplitViewControllerColumn

function toUIColor(value: any): UIColor | null {
  if (!value) return null;
  return value instanceof UIColor ? value : new Color(value).ios;
}

const isDark = (color: string): boolean => {
  const { r, g, b } = new Color(color);
  return 0.3 * r + 0.59 * g + 0.11 * b < 128;
};

/** Per-item bar appearance whose title (and subtitle) use `color`; the bar keeps its system background. */
function applyBarForeground(item: UINavigationItem, color: string | null): void {
  const ni = item as any;
  if (!color) { ni.standardAppearance = null; ni.scrollEdgeAppearance = null; ni.compactAppearance = null; return; }
  const c = new Color(color).ios;
  const attrs = NSDictionary.dictionaryWithObjectForKey(c, NSForegroundColorAttributeName);
  const make = (transparent: boolean): UINavigationBarAppearance => {
    const a = UINavigationBarAppearance.new();
    if (transparent) a.configureWithTransparentBackground(); else a.configureWithDefaultBackground();
    a.titleTextAttributes = attrs as any;
    a.largeTitleTextAttributes = attrs as any;
    if ('subtitleTextAttributes' in a) (a as any).subtitleTextAttributes = attrs;
    if ('largeSubtitleTextAttributes' in a) (a as any).largeSubtitleTextAttributes = attrs;
    return a;
  };
  ni.standardAppearance = make(false);
  ni.compactAppearance = make(false);
  ni.scrollEdgeAppearance = make(true);
}

/** An opaque toolbar of one colour, in the style its words, buttons and search field read on. */
function applyBarGround(nav: UINavigationController, item: UINavigationItem, color: string): void {
  const a = UINavigationBarAppearance.new();
  // No ground of our own: Apple's glass and its soft edge show what scrolls under them.
  a.configureWithTransparentBackground();
  const ni = item as any;
  ni.standardAppearance = ni.compactAppearance = ni.scrollEdgeAppearance = a;
  nav.navigationBar.overrideUserInterfaceStyle = isDark(color) ? UIUserInterfaceStyle.Dark : UIUserInterfaceStyle.Light;
}

interface Page {
  key: string;
  view: View;
  vc: AppleBarContentController;
  /** Owner object read by AppleBarContentController (content + layout hooks). */
  slot: { content: View; _onRootLayout(): void; _attachScrollView(): void; fullBleed(): boolean };
  events: ToolbarEvents;
  cache: BarItemCache;
  config: AppleToolbarConfig | null;
  seen: Set<string>;
  allowsContentPop: boolean;
  pushed: boolean;
  scroll: WeakRef<View> | null;
  edgeApplied?: boolean;
  /** Laid out to the controller's full bounds (scroll views inset themselves under the bars). */
  fullBleed?: boolean;
  zoomSource?: () => any;
  /** Light title on a dark page: the clock and battery must be light too. */
  lightStatusBar?: boolean;
}

/** What a page's search field in its bar (the window's toolbar on a Mac) shows and reports. */
export interface SplitSearch { text: string; hint: string; changed(text: string): void }

/** UIKit picks the status bar's color from the page, but keeps the old page's dark one after a swipe back. */
@NativeClass()
class ColumnNav extends UINavigationController {
  lightStatusBar: boolean;
  // @ts-expect-error The iOS typings call this a plain property; UIKit asks for it as a method.
  get preferredStatusBarStyle(): UIStatusBarStyle {
    return this.lightStatusBar ? UIStatusBarStyle.LightContent : appStatusBarStyle();
  }
}

@NativeClass()
class SearchUpdater extends NSObject implements UISearchResultsUpdating {
  static ObjCProtocols = [UISearchResultsUpdating];
  search: SplitSearch;
  updateSearchResultsForSearchController(c: UISearchController): void { this.search?.changed(String(c.searchBar.text ?? '')); }
}

@NativeClass()
class SplitDelegate extends NSObject implements UISplitViewControllerDelegate {
  static ObjCProtocols = [UISplitViewControllerDelegate];
  owner: WeakRef<AppleSplitView>;
  static initWithOwner(owner: WeakRef<AppleSplitView>): SplitDelegate {
    const d = SplitDelegate.new() as SplitDelegate;
    d.owner = owner;
    return d;
  }
  splitViewControllerTopColumnForCollapsingToProposedTopColumn(_svc: UISplitViewController, proposed: UISplitViewControllerColumn): UISplitViewControllerColumn {
    const o = this.owner?.deref();
    return o ? COLUMN[o.collapseTo()] : proposed;
  }
  splitViewControllerDisplayModeForExpandingToProposedDisplayMode(_svc: UISplitViewController, proposed: UISplitViewControllerDisplayMode): UISplitViewControllerDisplayMode {
    const o = this.owner?.deref();
    if (o) o._expanding = true;
    return proposed;
  }
  splitViewControllerWillChangeToDisplayMode(_svc: UISplitViewController, mode: UISplitViewControllerDisplayMode): void {
    const o = this.owner?.deref();
    o?.notify({ eventName: AppleSplitViewBase.primaryOverlayChangeEvent, object: o, open: mode === UISplitViewControllerDisplayMode.OneOverSecondary });
  }
  splitViewControllerDidCollapse(_svc: UISplitViewController): void { this.owner?.deref()?._collapsedChanged(true); }
  splitViewControllerDidExpand(_svc: UISplitViewController): void { this.owner?.deref()?._collapsedChanged(false); }
}

// UIKit turns the edge swipe off with a hidden bar; this allows it while there is a page to go back to.
@NativeClass()
class PopDelegate extends NSObject implements UIGestureRecognizerDelegate {
  static ObjCProtocols = [UIGestureRecognizerDelegate];
  nav: WeakRef<UINavigationController>;
  gestureRecognizerShouldBegin(): boolean { return (this.nav?.deref()?.viewControllers.count ?? 0) > 1; }
}

// No animationController method on this delegate: defining one turns the swipe-back gestures off on iOS 26.
@NativeClass()
class NavDelegate extends NSObject implements UINavigationControllerDelegate {
  static ObjCProtocols = [UINavigationControllerDelegate];
  owner: WeakRef<AppleSplitView>;
  static initWithOwner(owner: WeakRef<AppleSplitView>): NavDelegate {
    const d = NavDelegate.new() as NavDelegate;
    d.owner = owner;
    return d;
  }
  navigationControllerWillShowViewControllerAnimated(nav: UINavigationController, vc: UIViewController, _animated: boolean): void {
    this.owner?.deref()?._willShow(nav, vc);
  }
  navigationControllerDidShowViewControllerAnimated(nav: UINavigationController, _vc: UIViewController, _animated: boolean): void {
    this.owner?.deref()?._didShow(nav);
  }
}

/** NavDelegate plus the in-column zoom, for `zoomInColumns` only: its extra method turns UIKit's edge swipe off. */
@NativeClass()
class ZoomNavDelegate extends NSObject implements UINavigationControllerDelegate {
  static ObjCProtocols = [UINavigationControllerDelegate];
  owner: WeakRef<AppleSplitView>;
  static initWithOwner(owner: WeakRef<AppleSplitView>): ZoomNavDelegate {
    const d = ZoomNavDelegate.new() as ZoomNavDelegate;
    d.owner = owner;
    return d;
  }
  navigationControllerWillShowViewControllerAnimated(nav: UINavigationController, vc: UIViewController, _animated: boolean): void {
    this.owner?.deref()?._willShow(nav, vc);
  }
  navigationControllerDidShowViewControllerAnimated(nav: UINavigationController, _vc: UIViewController, _animated: boolean): void {
    this.owner?.deref()?._didShow(nav);
  }
  navigationControllerAnimationControllerForOperationFromViewControllerToViewController(
    nav: UINavigationController, operation: UINavigationControllerOperation, fromVC: UIViewController, toVC: UIViewController,
  ): UIViewControllerAnimatedTransitioning {
    return this.owner?.deref()?._animatorFor(nav, operation, fromVC, toVC) ?? null;
  }
}

const EDGE_ZONE = 28; // points from the leading screen edge
const isRTL = (): boolean => UIApplication.sharedApplication.userInterfaceLayoutDirection === UIUserInterfaceLayoutDirection.RightToLeft;

// Collapsed, the content is a navigation controller nested in the primary one, and UIKit's own back gesture does
// not pop it. This left-edge swipe does what the back button does (it does not follow the finger).
@NativeClass()
class EdgeBack extends NSObject implements UIGestureRecognizerDelegate {
  static ObjCProtocols = [UIGestureRecognizerDelegate];
  static ObjCExposedMethods = { onPan: { returns: interop.types.void, params: [UIGestureRecognizer] } };
  owner: WeakRef<AppleSplitView>;
  static initWithOwner(owner: WeakRef<AppleSplitView>): EdgeBack {
    const t = EdgeBack.new() as EdgeBack;
    t.owner = owner;
    return t;
  }
  onPan(g: UIGestureRecognizer): void {
    if (g.state === UIGestureRecognizerState.Began) this.owner?.deref()?._popSecondary();
  }
  // A plain pan limited to the leading edge: UIScreenEdgePanGestureRecognizer never begins on iPhone Duo.
  gestureRecognizerShouldReceiveTouch(g: UIGestureRecognizer, touch: UITouch): boolean {
    const x = touch.locationInView(null).x, width = g.view?.window?.bounds.size.width ?? 0;
    return !!this.owner?.deref()?.collapsed && (isRTL() ? x >= width - EDGE_ZONE : x <= EDGE_ZONE);
  }
  gestureRecognizerShouldBegin(g: UIGestureRecognizer): boolean {
    const v = (g as UIPanGestureRecognizer).velocityInView(g.view);
    return (isRTL() ? -v.x : v.x) > Math.abs(v.y);
  }
  // The content's scroll views wait, so the page does not move under the swipe.
  gestureRecognizerShouldBeRequiredToFailByGestureRecognizer(_g: UIGestureRecognizer, other: UIGestureRecognizer): boolean {
    return other instanceof UIPanGestureRecognizer;
  }
}

export class AppleSplitView extends AppleSplitViewBase {
  private _split: UISplitViewController | null = null;
  private _navs: Record<SplitColumnRole, UINavigationController | null> = { primary: null, secondary: null };
  private _splitDelegate: SplitDelegate | null = null;
  private _navDelegate: NavDelegate | ZoomNavDelegate | null = null;
  private _edgeBack: EdgeBack | null = null;
  /** While a bar is hidden: our swipe delegate, and UIKit's own to put back. */
  private _pops = new Map<UINavigationController, { ours: PopDelegate; theirs: UIGestureRecognizerDelegate }>();
  private _pages = new Map<string, Page>();
  private _addedAsChildOf: UIViewController | null = null;
  private _secondaryOnStack = false;
  /** Set while UIKit expands: it takes the content off the single stack before `collapsed` turns false. */
  _expanding = false;
  private _dirty = false;
  private _primaryHidden = false;
  /** Set before it is shown when it sits in a navigation controller, whose bar would clash with these. */
  startsBare = false;
  zoomInColumns = false;
  private _primaryOverlay = false;

  get collapsed(): boolean { return !!this._split?.collapsed; }
  get splitViewController(): UISplitViewController | null { return this._split; }

  createNativeView(): UIView {
    const owner = new WeakRef(this);
    const split = UISplitViewController.alloc().initWithStyle(UISplitViewControllerStyle.DoubleColumn);
    this._splitDelegate = SplitDelegate.initWithOwner(owner);
    this._navDelegate = this.zoomInColumns ? ZoomNavDelegate.initWithOwner(owner) : NavDelegate.initWithOwner(owner);
    split.delegate = this._splitDelegate;
    split.preferredSplitBehavior = UISplitViewControllerSplitBehavior.Tile;
    split.preferredDisplayMode = UISplitViewControllerDisplayMode.OneBesideSecondary;
    split.displayModeButtonVisibility = UISplitViewControllerDisplayModeButtonVisibility.Never;
    split.presentsWithGesture = false;
    split.preferredPrimaryColumnWidth = this.primaryColumnWidth;
    split.maximumPrimaryColumnWidth = this.primaryColumnWidth;
    for (const column of ['primary', 'secondary'] as SplitColumnRole[]) {
      const nav = ColumnNav.new() as ColumnNav;
      nav.delegate = this._navDelegate;
      nav.navigationBar.prefersLargeTitles = true;
      nav.navigationBarHidden = this.startsBare;
      split.setViewControllerForColumn(nav, COLUMN[column]);
      if (this.zoomInColumns && column === 'secondary') {
        this._edgeBack = EdgeBack.initWithOwner(owner);
        const rec = UIPanGestureRecognizer.alloc().initWithTargetAction(this._edgeBack, 'onPan');
        rec.maximumNumberOfTouches = 1;
        rec.delegate = this._edgeBack;
        nav.view.addGestureRecognizer(rec);
      }
      this._navs[column] = nav;
    }
    this._split = split;
    (this as any).viewController = split; // AppleTabBar hosts the tab's controller
    return split.view;
  }

  disposeNativeView(): void {
    for (const p of this._pages.values()) { p.cache.clear(); clearNavigationItem(p.vc.navigationItem); }
    this._pages.clear();
    this._pops.clear();
    for (const nav of Object.values(this._navs)) if (nav) nav.delegate = null;
    if (this._split) this._split.delegate = null;
    (this as any).viewController = null;
    this._split = null;
    this._navs = { primary: null, secondary: null };
    this._splitDelegate = this._navDelegate = this._edgeBack = null;
    super.disposeNativeView();
  }

  onLoaded(): void {
    super.onLoaded();
    const split = this._split;
    if (split && !split.parentViewController) {
      const host: any = IOSHelper.getParentWithViewController(this.parent as View)?.viewController;
      if (host instanceof UIViewController && !(host instanceof UITabBarController)) {
        host.addChildViewController(split);
        split.didMoveToParentViewController(host);
        this._addedAsChildOf = host;
      }
    }
    this._scheduleApply();
  }

  onUnloaded(): void {
    if (this._addedAsChildOf && this._split) {
      this._split.willMoveToParentViewController(null);
      this._split.removeFromParentViewController();
      this._addedAsChildOf = null;
    }
    super.onUnloaded();
  }

  // ---- children ----
  _addViewToNativeVisualTree(child: View, _atIndex?: number): boolean {
    const native = child.nativeViewProtected as UIView | undefined;
    const key = pageKeyOf(child);
    if (!native || !key || !this._split) return false;
    if (this._pages.has(key)) {
      console.error(`AppleSplitView: two children use the page key "${key}"; the second is ignored.`);
      return false;
    }
    const page = this._createPage(key, child);
    page.vc.view.addSubview(native);
    if (key === 'primary' || key === 'secondary') {
      this._navs[key]!.setViewControllersAnimated([page.vc] as any, false);
      page.pushed = true;
    }
    this._applyPage(page);
    return true;
  }

  _removeViewFromNativeVisualTree(child: View): void {
    const key = pageKeyOf(child);
    const page = key ? this._pages.get(key) : undefined;
    if (page && page.view === child) {
      const nav = page.vc.navigationController;
      if (nav) {
        const rest = (nav.viewControllers as NSArray<UIViewController>);
        const list: UIViewController[] = [];
        for (let i = 0; i < rest.count; i++) if (rest.objectAtIndex(i) !== page.vc) list.push(rest.objectAtIndex(i));
        nav.setViewControllersAnimated(list as any, false);
      }
      page.cache.clear();
      clearNavigationItem(page.vc.navigationItem);
      this._pages.delete(key);
    }
    child.nativeViewProtected?.removeFromSuperview();
    (super._removeViewFromNativeVisualTree as any)?.call(this, child);
  }

  private _createPage(key: string, view: View): Page {
    const owner = new WeakRef(this);
    const events: ToolbarEvents = {
      itemTap: (id: string, item: AppleBarItem, selected?: boolean) =>
        owner.deref()?.notify({ eventName: AppleSplitViewBase.itemTapEvent, object: owner.deref(), page: key, id, item, selected }),
      menuItemTap: (id: string, menuOwnerId: string) =>
        owner.deref()?.notify({ eventName: AppleSplitViewBase.menuItemTapEvent, object: owner.deref(), page: key, id, menuOwnerId }),
      navigationTap: (kind: 'back' | 'close') =>
        owner.deref()?.notify({ eventName: AppleSplitViewBase.navigationTapEvent, object: owner.deref(), page: key, kind }),
    };
    const page = {
      // Back swipes start at the screen's edge only: from anywhere, they took the swipes meant for rows.
      key, view, events, config: null, seen: new Set<string>(), allowsContentPop: false, pushed: false, scroll: null,
      cache: new BarItemCache(new WeakRef(events)),
    } as unknown as Page;
    page.slot = {
      content: view,
      _onRootLayout: () => { if (this._findScroll(page) !== page.scroll?.deref()) this._attachScroll(page); },
      _attachScrollView: () => this._attachScroll(page),
      fullBleed: () => !!page.fullBleed,
    };
    page.vc = AppleBarContentController.initWithOwner(new WeakRef(page.slot));
    this._pages.set(key, page);
    return page;
  }

  // ---- layout: every page controller lays out its own content against its safe area ----
  onMeasure(widthMeasureSpec: number, heightMeasureSpec: number): void {
    const w = layout.getMeasureSpecSize(widthMeasureSpec);
    const h = layout.getMeasureSpecSize(heightMeasureSpec);
    this.setMeasuredDimension(
      View.resolveSizeAndState(w, w, layout.getMeasureSpecMode(widthMeasureSpec), 0),
      View.resolveSizeAndState(h, h, layout.getMeasureSpecMode(heightMeasureSpec), 0),
    );
  }

  onLayout(_l: number, _t: number, _r: number, _b: number): void { this._relayoutPages(); }

  requestLayout(): void {
    super.requestLayout();
    this._relayoutPages();
  }

  private _relayoutPages(): void {
    if (!this._pages) return;
    for (const p of this._pages.values()) p.vc.view?.setNeedsLayout();
  }

  _setNativeViewFrame(nativeView: UIView, frame: CGRect): void {
    if (IOSHelper.isHostedInView(this)) super._setNativeViewFrame(nativeView, frame);
  }

  protected applySafeAreaInsets(frame: CGRect): CGRect {
    return IOSHelper.extendUnderContainerSafeArea(this.nativeViewProtected, frame);
  }

  // ---- bars ----
  setPageConfig(key: string, config: AppleToolbarConfig | null): void {
    const page = this._pages.get(key);
    if (!page) { this._pendingConfigs.set(key, config); return; }
    page.config = config;
    this._applyPage(page);
  }
  private _pendingConfigs = new Map<string, AppleToolbarConfig | null>();

  private _searches = new Map<string, { controller: UISearchController; updater: SearchUpdater }>();

  /** Gives a page's bar a search field, or takes it away with `null`. */
  setPageSearch(key: string, search: SplitSearch | null): void {
    const page = this._pages.get(key);
    if (!page) return;
    const item = page.vc.navigationItem as any;
    let entry = this._searches.get(key);
    if (!search) {
      if (entry) item.searchController = null;
      this._searches.delete(key);
      return;
    }
    if (!entry) {
      const controller = UISearchController.alloc().initWithSearchResultsController(null);
      controller.obscuresBackgroundDuringPresentation = false;
      controller.hidesNavigationBarDuringPresentation = false;
      const updater = SearchUpdater.new() as SearchUpdater;
      entry = { controller, updater };
      this._searches.set(key, entry);
    }
    const { controller, updater } = entry;
    updater.search = search;
    controller.searchBar.placeholder = search.hint;
    if (String(controller.searchBar.text ?? '') !== search.text) controller.searchBar.text = search.text;
    if (!controller.searchResultsUpdater) controller.searchResultsUpdater = updater;
    if (item.searchController !== controller) {
      item.preferredSearchBarPlacement = 1; // integrated: beside the bar's buttons
      item.hidesSearchBarWhenScrolling = false;
      item.searchController = controller;
    }
  }

  /** Puts the typing cursor in that page's search field. */
  focusSearch(key: string): void { this._searches.get(key)?.controller.searchBar.searchTextField.becomeFirstResponder(); }

  setPageOptions(key: string, options: SplitPageOptions): void {
    const page = this._pages.get(key);
    if (!page) return;
    if (options.backgroundColor !== undefined) page.vc.view.backgroundColor = toUIColor(options.backgroundColor);
    if (options.barForeground !== undefined) {
      applyBarForeground(page.vc.navigationItem, options.barForeground);
      page.lightStatusBar = !!options.barForeground && !isDark(options.barForeground);
      const nav = page.vc.navigationController;
      if (nav?.topViewController === page.vc) this._syncStatusBar(nav, page.vc);
    }
    if (options.fullBleed !== undefined && options.fullBleed !== page.fullBleed) {
      page.fullBleed = options.fullBleed;
      // The page no longer pads its children by the safe area; its scroll views inset their own content.
      (page.view as any).iosIgnoreSafeArea = options.fullBleed;
      page.view.requestLayout();
      page.vc.view.setNeedsLayout();
    }
    if (options.allowsContentPop !== undefined) {
      page.allowsContentPop = options.allowsContentPop;
      const nav = page.vc.navigationController as any;
      if (nav?.topViewController === page.vc && nav.interactiveContentPopGestureRecognizer) nav.interactiveContentPopGestureRecognizer.enabled = page.allowsContentPop;
    }
  }

  private _barGround = '';
  setBarGround(color: string): void {
    if (color === this._barGround) return;
    this._barGround = color;
    this._scheduleApply();
  }

  _scheduleApply(): void {
    if (this._dirty) return;
    this._dirty = true;
    queueMicrotask(() => {
      this._dirty = false;
      for (const p of this._pages.values()) this._applyPage(p);
    });
  }

  private _applyPage(page: Page): void {
    if (this._pendingConfigs.has(page.key)) {
      page.config = this._pendingConfigs.get(page.key) ?? null;
      this._pendingConfigs.delete(page.key);
    }
    const cfg = page.config;
    const nav = page.vc.navigationController ?? this._navs.primary;
    if (!cfg || !nav) return;
    applyNavigationItem(nav, page.vc.navigationItem, cfg, page.cache, {
      validation: this.validation, appName: this.appName, seen: page.seen, ownsLargeTitles: false,
    });
    // Like AppleToolbar._syncEdgeToEdge: apply on first config too (the layout's own default may already match).
    const edge = !!cfg.edgeToEdge;
    const content = page.view;
    if (page.edgeApplied !== edge) {
      page.edgeApplied = edge;
      content.iosOverflowSafeAreaEnabled = edge;
      content.iosOverflowSafeArea = edge;
      content.requestLayout();
    }
    // More than any bar is high: UIKit stops at no inset at all.
    const up = cfg.underBar ? -200 : 0;
    if (page.vc.additionalSafeAreaInsets.top !== up) page.vc.additionalSafeAreaInsets = new UIEdgeInsets({ top: up, left: 0, bottom: 0, right: 0 });
    if (this._barGround) applyBarGround(nav, page.vc.navigationItem, this._barGround);
    // The controller behind the content takes its color, so no white bands show at the edges.
    const background = (content.style.backgroundColor as any)?.ios;
    if (background) page.vc.view.backgroundColor = background;
    this._syncBarHidden();
    this._attachScroll(page);
  }

  /** The content's `barHidden`. Collapsed, the two stacks are nested and UIKit hides both bars together, so they must agree. */
  private _syncBarHidden(animate = true): void {
    const hidden = !!this._pages.get('secondary')?.config?.barHidden;
    const { primary, secondary } = this._navs;
    // Any page may hide its own bar with `barHidden`; it applies while that page is on top.
    const ownHidden = (nav: UINavigationController | null) => [...this._pages.values()].some((p) => p.key !== 'secondary' && p.vc === nav?.topViewController && !!p.config?.barHidden);
    const primaryHidden = (hidden && this.collapsed && this._secondaryVisibleWhileCollapsed()) || ownHidden(primary);
    // Animating while UIKit still merges or splits the stacks fails a UINavigationBar assertion (crash on iOS 26).
    const animated = animate && !this._held && !!this._split?.view.window && !reduceMotion();
    if (primary && primary.navigationBarHidden !== primaryHidden) primary.setNavigationBarHiddenAnimated(primaryHidden, animated);
    const secondaryHidden = this.collapsed ? primaryHidden : hidden || ownHidden(secondary);
    if (secondary && secondary.navigationBarHidden !== secondaryHidden) {
      secondary.setNavigationBarHiddenAnimated(secondaryHidden, animated);
      if (!this.collapsed) setTimeout(() => this._refreshColumnInsets(), 0); // after the host has moved its tab bar too
    }
    this._syncPop(primary);
    this._syncPop(secondary);
  }

  private _syncPop(nav: UINavigationController | null): void {
    if (this.zoomInColumns) return; // EdgeBack does this there; two swipes would go back two pages
    const swipe = nav?.interactivePopGestureRecognizer, saved = nav && this._pops.get(nav);
    if (!swipe || nav!.navigationBarHidden === !!saved) return;
    if (saved) {
      swipe.delegate = saved.theirs;
      this._pops.delete(nav!);
      return;
    }
    const ours = PopDelegate.new() as PopDelegate;
    ours.nav = new WeakRef(nav!);
    this._pops.set(nav!, { ours, theirs: swipe.delegate });
    swipe.delegate = ours;
  }

  /** iPad: the columns keep a hidden top tab strip's inset (and miss a returning one) until the display mode changes. */
  private _refreshColumnInsets(): void {
    const split = this._split;
    if (!split || split.preferredDisplayMode !== UISplitViewControllerDisplayMode.SecondaryOnly) return;
    UIView.performWithoutAnimation(() => {
      // "Beside" in overlay mode would leave the list docked instead of flying out.
      split.preferredDisplayMode = this._primaryOverlay ? UISplitViewControllerDisplayMode.OneOverSecondary : UISplitViewControllerDisplayMode.OneBesideSecondary;
      split.preferredDisplayMode = UISplitViewControllerDisplayMode.SecondaryOnly;
    });
  }

  private _findScroll(page: Page): View | null {
    const root = page.view;
    const shown = (view: View): boolean => {
      for (let v: View | null = view; v; v = v.parent as View | null) {
        if (v.visibility !== 'visible') return false;
        if (v === root) return true;
      }
      return false;
    };
    let found: View | null = null;
    const visit = (v: any): boolean => {
      if ((v instanceof ScrollView || v instanceof ListView || v instanceof WebView) && shown(v)) { found = v; return false; }
      return true;
    };
    if (visit(root)) eachDescendant(root, visit as any);
    return found;
  }

  private _attachScroll(page: Page): void {
    const v: any = this._findScroll(page);
    if (!v) return;
    let sv: UIScrollView | null = null;
    if (v instanceof ScrollView) sv = v.nativeViewProtected;
    else if (v instanceof ListView) sv = v.ios;
    else if (v instanceof WebView) sv = (v.ios as WKWebView)?.scrollView;
    if (!sv) return;
    page.scroll = new WeakRef(v);
    if (v instanceof ScrollView) sv.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentBehavior.Automatic;
    page.vc.setContentScrollViewForEdge(sv, EDGE_TOP);
    page.vc.setContentScrollViewForEdge(sv, EDGE_BOTTOM);
    IOSHelper.setScrollEdgeEffect(sv, (page.config?.scrollEdgeEffect ?? 'automatic') as any);
  }

  // ---- navigation ----
  push(key: string, options: SplitPushOptions = {}): void {
    const page = this._pages.get(key);
    const nav = this._navs[options.column ?? 'primary'];
    if (!page || !nav || key === 'primary' || key === 'secondary') return;
    if (page.vc.navigationController) return; // already on a stack
    if (options.backgroundColor) page.vc.view.backgroundColor = toUIColor(options.backgroundColor);
    if (options.allowsContentPop !== undefined) page.allowsContentPop = options.allowsContentPop;
    const source = options.zoomSource;
    page.zoomSource = source;
    page.pushed = true;
    this._syncZoom(page);
    this._applyPage(page);
    nav.pushViewControllerAnimated(page.vc, options.animated !== false);
  }

  pop(key: string, animated = true): void {
    const page = this._pages.get(key);
    const nav = page?.vc.navigationController;
    if (!page || !nav) return;
    const stack = nav.viewControllers as NSArray<UIViewController>;
    const index = stack.indexOfObject(page.vc);
    if (index === NSNotFound || index === 0) return;
    nav.popToViewControllerAnimated(stack.objectAtIndex(index - 1), animated);
  }

  /**
   * Puts exactly these pages in each column, bottom first; 'primary' and 'secondary' are pages too. UIKit animates the
   * difference as a push or a pop, so Back and the swipe then go up one page at a time.
   */
  arrange(primary: string[], secondary: string[], animated = true, zoomFrom?: () => UIView | null): void {
    // Less motion: the page fades instead of moving.
    if (animated && reduceMotion()) this.hold();
    if (this._held) animated = false;
    const set = (nav: UINavigationController | null, keys: string[]) => {
      if (!nav) return;
      const pages = keys.map((k) => this._pages.get(k)).filter((p): p is Page => !!p);
      const now = nav.viewControllers as NSArray<UIViewController>;
      if (now.count === pages.length && pages.every((p, i) => now.objectAtIndex(i) === p.vc)) return;
      const top = pages.at(-1)!, isPush = pages.length === now.count + 1 && pages.slice(0, -1).every((p, i) => now.objectAtIndex(i) === p.vc);
      // With less motion there is no zoom, and Apple's plain swipe back is the one that works.
      if (isPush) { top.zoomSource = reduceMotion() ? undefined : zoomFrom; this._syncZoom(top); }
      for (const p of pages) { p.pushed = true; this._applyPage(p); }
      // UIKit reads a page's own transition on a push, and the swipe back follows it.
      if (isPush && animate && nav.view.window && !reduceMotion()) return nav.pushViewControllerAnimated(top.vc, true);
      nav.setViewControllersAnimated(NSArray.arrayWithArray(pages.map((p) => p.vc) as any) as any, animate && !!nav.view.window && !reduceMotion());
    };
    const { primary: a, secondary: b } = this._navs;
    // A controller can be in one stack only, so the column that gives pages up goes first.
    const takes = (nav: UINavigationController | null, keys: string[]) =>
      keys.some((k) => { const vc = this._pages.get(k)?.vc; return !!vc?.navigationController && vc.navigationController !== nav; });
    // A page changing columns must not slide: the column it leaves still holds its bar item until the slide ends, and two
    // navigation bars with one item lay each other out for ever (the app hangs at 100% CPU).
    const animate = animated && !takes(a, primary) && !takes(b, secondary);
    // When the columns swap pages, one lets go of everything first.
    this._arranging = true;
    if (takes(a, primary) && takes(b, secondary)) a!.setViewControllersAnimated(NSArray.array() as any, false);
    if (takes(a, primary)) { set(b, secondary); set(a, primary); }
    else { set(a, primary); set(b, secondary); }
    this._arranging = false;
    this._refreshPresses();
    this._letGo();
  }

  private _held: UIView | null = null;
  /** Keeps what the columns show on screen while a page is changed for another at the same level; the next `arrange` fades it away. */
  hold(): void {
    const all = this._split?.view;
    if (!all?.window || this._held) return;
    const picture = all.snapshotViewAfterScreenUpdates(false);
    if (!picture) return;
    picture.userInteractionEnabled = false;
    all.addSubview(picture);
    this._held = picture;
    // No `arrange` came: the picture must not stay over the page.
    setTimeout(() => { if (this._held === picture) this._letGo(); }, 500);
  }
  private _letGo(): void {
    const picture = this._held;
    if (!picture) return;
    // Two frames, for the new page to be drawn under it.
    setTimeout(() => {
      if (this._held !== picture) return;
      this._held = null;
      UIView.animateWithDurationDelayOptionsAnimationsCompletion(0.22, 0, UIViewAnimationOptions.CurveEaseInOut | UIViewAnimationOptions.AllowUserInteraction, () => { picture.alpha = 0; }, () => picture.removeFromSuperview());
    }, 34);
  }

  /** Between two columns a page is on no stack for a moment, which is not somebody closing it. */
  private _arranging = false;

  /** Scrolls the page on top of each column to its start. */
  scrollToTop(): void {
    for (const nav of Object.values(this._navs)) {
      const page = [...this._pages.values()].find((p) => p.vc === nav?.topViewController);
      const sv = (page?.scroll?.deref() as any)?.nativeViewProtected as UIScrollView | undefined;
      if (sv) sv.setContentOffsetAnimated(CGPointMake(0, -sv.adjustedContentInset.top), !reduceMotion());
    }
  }

  isShown(key: string): boolean {
    return !!this._pages.get(key)?.vc.navigationController;
  }

  showColumn(column: SplitColumnRole): void {
    this._split?.showColumn(COLUMN[column]);
    // Only didShow can confirm a push. A pending primary transition may still report
    // its own stack before UIKit adds the secondary, which is not a dismissal.
  }

  hideColumn(column: SplitColumnRole): void {
    if (!this.collapsed) this._split?.hideColumn(COLUMN[column]);
  }

  setPrimaryHidden(hidden: boolean): void {
    this._primaryHidden = hidden;
    this._syncDisplayMode();
  }

  /** A list column the person can drag between `min` and `max` (a Mac's divider). */
  setPrimaryRange(min: number, preferred: number, max: number): void {
    const split = this._split;
    if (!split) return;
    split.minimumPrimaryColumnWidth = min;
    split.maximumPrimaryColumnWidth = max;
    split.preferredPrimaryColumnWidth = preferred;
  }

  /** The list column's width while expanded. */
  setPrimaryWidth(width: number): void {
    this.primaryColumnWidth = width;
    const split = this._split;
    if (!split) return;
    split.maximumPrimaryColumnWidth = width;
    split.preferredPrimaryColumnWidth = width;
  }

  setPrimaryOverlay(overlay: boolean): void {
    this._primaryOverlay = overlay;
    this._syncDisplayMode();
  }

  private _syncDisplayMode(): void {
    const split = this._split;
    if (!split) return;
    const overlay = this._primaryOverlay;
    split.preferredSplitBehavior = overlay ? UISplitViewControllerSplitBehavior.Overlay : UISplitViewControllerSplitBehavior.Tile;
    split.presentsWithGesture = overlay;
    split.preferredDisplayMode = overlay || this._primaryHidden ? UISplitViewControllerDisplayMode.SecondaryOnly : UISplitViewControllerDisplayMode.OneBesideSecondary;
  }

  _popSecondary(): void {
    if (this.collapsed) this._navs.primary?.popViewControllerAnimated(true);
  }

  // ---- delegate hooks ----
  /** While a page opens or closes, only the page being shown takes presses: a quick one would reach a button of the page it covers. */
  private _takesPresses(nav: UINavigationController, shown: UIViewController): void {
    for (const p of this._pages.values()) if (p.vc.navigationController === nav || p.vc === shown) p.vc.view.userInteractionEnabled = p.vc === shown;
  }

  /** Folding and arranging move pages between the columns, and UIKit does not report each of them. */
  private _refreshPresses(): void {
    const { primary, secondary } = this._navs;
    for (const nav of [primary, secondary]) if (nav?.topViewController) this._takesPresses(nav, nav.topViewController);
  }

  _willShow(nav: UINavigationController, vc: UIViewController): void {
    this._takesPresses(nav, vc);
    for (const p of this._pages.values()) {
      const rec = (nav as any).interactiveContentPopGestureRecognizer as UIGestureRecognizer | undefined;
      if (p.vc === vc) { if (rec) rec.enabled = p.allowsContentPop; break; }
    }
    this._syncBarHidden(!this._arranging);
    this._syncStatusBar(nav, vc);
  }

  private _syncStatusBar(nav: UINavigationController, vc: UIViewController): void {
    const light = [...this._pages.values()].some((p) => p.vc === vc && !!p.lightStatusBar);
    if ((nav as ColumnNav).lightStatusBar === light) return;
    (nav as ColumnNav).lightStatusBar = light;
    nav.setNeedsStatusBarAppearanceUpdate();
  }

  /**
   * Expanded split: UIKit's zoom is drawn outside the floating sidebar, so zoom pages animate in place instead.
   * Collapsed (one stack, full screen) keeps the native zoom. An interactive back swipe keeps the system pop.
   */
  _animatorFor(nav: UINavigationController, operation: UINavigationControllerOperation, fromVC: UIViewController, toVC: UIViewController): UIViewControllerAnimatedTransitioning | null {
    if (this.collapsed) return null;
    const pageVc = operation === UINavigationControllerOperation.Push ? toVC : fromVC;
    let page: Page | undefined;
    for (const p of this._pages.values()) if (p.vc === pageVc) { page = p; break; }
    const source = page?.zoomSource;
    if (!page || !source) return null;
    if (operation === UINavigationControllerOperation.Pop) {
      const active = (r: UIGestureRecognizer | null | undefined) => !!r && (r.state === UIGestureRecognizerState.Began || r.state === UIGestureRecognizerState.Changed);
      if (active(nav.interactivePopGestureRecognizer) || active((nav as any).interactiveContentPopGestureRecognizer)) return null;
    }
    return ZoomAnimator.create(operation === UINavigationControllerOperation.Push, fromVC, toVC, () => (source() as UIView) ?? null, page.vc.view.backgroundColor);
  }

  _didShow(nav: UINavigationController): void {
    if (nav.topViewController) this._takesPresses(nav, nav.topViewController);
    if (this._arranging) return;
    // A swipe back that was let go of puts the old page, and its bar setting, back.
    this._syncBarHidden(false);
    this._syncStatusBar(nav, nav.topViewController);
    for (const p of this._pages.values()) {
      if (p.key === 'primary' || p.key === 'secondary' || !p.pushed) continue;
      if (!p.vc.navigationController) {
        p.pushed = false;
        p.vc.preferredTransition = null;
        this.notify({ eventName: AppleSplitViewBase.pagePoppedEvent, object: this, page: p.key });
      }
    }
    if (this.collapsed && nav === this._navs.primary) {
      const onStack = this._secondaryVisibleWhileCollapsed();
      if (this._secondaryOnStack && !onStack && !this._expanding) this.notify({ eventName: AppleSplitViewBase.secondaryDismissedEvent, object: this });
      this._secondaryOnStack = onStack;
      this._syncBarHidden();
    }
  }

  private _secondaryVisibleWhileCollapsed(): boolean {
    const primary = this._navs.primary, secondary = this._navs.secondary, root = this._pages.get('secondary')?.vc;
    if (!primary) return false;
    const stack = primary.viewControllers as NSArray<UIViewController>;
    return (!!secondary && stack.containsObject(secondary)) || (!!root && stack.containsObject(root));
  }

  /**
   * Collapsed: UIKit's own zoom (preferredTransition). Expanded: a plain push, or ZoomAnimator with `zoomInColumns`.
   */
  private _syncZoom(page: Page): void {
    const source = page.zoomSource;
    page.vc.preferredTransition = source && this.collapsed
      ? UIViewControllerTransition.zoomWithOptionsSourceViewProvider(UIZoomTransitionOptions.new(), () => {
          try { return (source() as UIView) ?? null; } catch (e) { console.error('AppleSplitView zoom source failed', e); return null; }
        })
      : null;
  }

  _collapsedChanged(collapsed: boolean): void {
    this._expanding = false;
    for (const p of this._pages.values()) if (p.zoomSource) this._syncZoom(p);
    this._secondaryOnStack = collapsed && this._secondaryVisibleWhileCollapsed();
    this._syncBarHidden(false);
    for (const p of this._pages.values()) this._applyPage(p);
    this._relayoutPages();
    this._refreshPresses();
    this.notify({ eventName: AppleSplitViewBase.collapsedChangeEvent, object: this, collapsed });
  }
}
