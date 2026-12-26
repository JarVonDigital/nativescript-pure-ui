// AppleTabBar: TabView subclass that adds SF Symbols, badges, reselect, traits and content layout frame.
import { Application, IOSHelper, TabView, TabViewItem, type View } from '@nativescript/core';
import type { Rect, TabRole } from '../common/types.ts';
import { reportIssues, validateTabItems } from '../common/validate.ts';
import { AppleBarTraits } from '../traits';
import { has, iconImage, symbolImage } from '../ios/api.ios';
import { contentLayoutFrame, tabBarCapsuleFrame } from '../ios/tab-geometry.ios';
import { observeTraits, readTraits } from '../ios/traits.ios';
import { TabNameLabel } from './tab-name-label.ios';
import {
  accessibilityHintProperty, accessoryProperty, appleAccessibilityLabelProperty, badgeProperty, badgeString,
  minimizeBehaviorProperty, moreTabsPolicyProperty, selectedSymbolProperty, symbolProperty, tabIdProperty, validationProperty,
} from './common';

export class AppleTabBarItem extends TabViewItem {
  declare tabId: string;
  declare symbol: string;
  declare selectedSymbol: string;
  declare badge: string | number | null;
  declare appleAccessibilityLabel: string;
  declare appleAccessibilityHint: string;
  declare role: TabRole | string;

  _appleItemChanged(): void {
    // Re-run core's icon/title update, then re-apply extras (core _update rebuilds image/title only).
    this._update();
  }

  _update(): void {
    (TabViewItem.prototype as any)._update.call(this);
    const parent = this.parent as AppleTabBar;
    const index = parent?.items?.indexOf(this) ?? -1;
    if (parent && index >= 0) parent._applyTabExtras(index);
  }
}
tabIdProperty.register(AppleTabBarItem);
symbolProperty.register(AppleTabBarItem);
selectedSymbolProperty.register(AppleTabBarItem);
badgeProperty.register(AppleTabBarItem);
appleAccessibilityLabelProperty.register(AppleTabBarItem);
accessibilityHintProperty.register(AppleTabBarItem);

/** Puts the badge at the slim bar's icon's top right. There UIKit counts from the right, so less is further out. */
const SLIM_BADGE = -22;

const isPhone = () => UIDevice.currentDevice.userInterfaceIdiom === UIUserInterfaceIdiom.Phone;

/** The icon drawn `by` points further left than the bar puts it. UIKit swaps an SF Symbol for its filled one and drops the shift, so a symbol goes in as a plain drawing. */
function shifted(icon: UIImage, by: number): UIImage {
  if (!icon || !by) return icon;
  const { width, height } = icon.size;
  const flat = !icon.symbolImage ? icon : UIGraphicsImageRenderer.alloc().initWithSize(icon.size)
    .imageWithActions(() => icon.drawInRect(CGRectMake(0, 0, width, height))).imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate);
  return flat.imageWithAlignmentRectInsets({ top: 0, left: by, bottom: 0, right: -by });
}

/** How far right of its button's middle the first tab's icon is, or null before there is one. */
function iconOffset(view: UIView): number | null {
  for (let i = 0; i < view.subviews.count; i++) {
    const v = view.subviews.objectAtIndex(i);
    if (v instanceof UIImageView && view instanceof UIControl) return v.center.x - view.bounds.size.width / 2;
    const found = iconOffset(v);
    if (found !== null) return found;
  }
  return null;
}

export interface SidebarGroup { id: string; title: string; items: { id: string; title: string; symbol?: string }[] }
const SIDEBAR = 'sidebar.';

/** Fills the sidebar row of the section that is open (those rows are never selected) and names the tabs of an icons-only bar. */
@NativeClass()
class SidebarDelegate extends NSObject {
  static ObjCProtocols = [UITabBarControllerSidebarDelegate];
  current = '';
  tabBarControllerSidebarItemForRequest(tbc: UITabBarController, sidebar: any, request: any): any {
    const item = (UITabSidebarItem as any).itemFromRequest(request);
    this.tabBarControllerSidebarUpdateItem(tbc, sidebar, item);
    return item;
  }
  tabBarControllerSidebarUpdateItem(_tbc: UITabBarController, _sidebar: any, item: any): void {
    const id: string | undefined = item.tab?.identifier;
    // With a section open, only the section is marked: the tab holding it is drawn like any other row.
    const holder = !!this.current && !id?.startsWith(SIDEBAR) && item.tab === _tbc.selectedTab;
    if (!holder && !id?.startsWith(SIDEBAR)) {
      const plain = item.defaultContentConfiguration();
      if (item.tab && !item.tab.title) plain.text = item.tab.accessibilityLabel;
      item.contentConfiguration = plain;
      item.backgroundConfiguration = item.defaultBackgroundConfiguration(); // keeps the selected tab's fill
      return;
    }
    const on = id === this.current;
    const content = item.defaultContentConfiguration();
    if (item.tab && !item.tab.title) content.text = item.tab.accessibilityLabel;
    const background = UIBackgroundConfiguration.listCellConfiguration();
    if (on) {
      content.textProperties.color = _tbc.view.tintColor;
      content.textProperties.font = UIFont.preferredFontForTextStyle(UIFontTextStyleHeadline);
      background.backgroundColor = UIColor.secondarySystemFillColor;
      background.cornerRadius = 22;
    } else {
      background.backgroundColor = UIColor.clearColor;
    }
    item.contentConfiguration = content;
    item.backgroundConfiguration = background;
  }
}

@NativeClass()
class AppleTabBarDelegate extends NSObject implements UITabBarControllerDelegate {
  static ObjCProtocols = [UITabBarControllerDelegate];
  private _owner: WeakRef<any>;

  static initWithOwner(owner: WeakRef<any>): AppleTabBarDelegate {
    const d = AppleTabBarDelegate.new() as AppleTabBarDelegate;
    d._owner = owner;
    return d;
  }

  tabBarControllerShouldSelectViewController(tbc: UITabBarController, vc: UIViewController): boolean {
    return this._shouldSelect(tbc, tbc.selectedViewController === vc, vc);
  }

  tabBarControllerDidSelectViewController(tbc: UITabBarController, vc: UIViewController): void {
    this._didSelect(tbc, vc);
  }

  tabBarControllerShouldSelectTab(tbc: UITabBarController, tab: UITab): boolean {
    // A sidebar row that is not a tab of its own: report it and leave the selection alone.
    if (tab.identifier?.startsWith(SIDEBAR)) {
      const owner: any = this._owner?.deref();
      // Portrait lays the sidebar over the page: close it first, or the new page's bar lands under the tab bar.
      const size = tbc.view.bounds.size;
      const covers = size.height > size.width && !(tbc as any).sidebar.hidden;
      if (covers) (tbc as any).sidebar.hidden = true;
      const id = tab.identifier.slice(SIDEBAR.length);
      // shortcut: a fixed wait for the sidebar to slide away; UIKit offers no completion for it.
      setTimeout(() => owner?.notify({ eventName: AppleTabBar.sidebarSelectEvent, object: owner, id }), covers ? 500 : 0);
      return false;
    }
    if (tbc.viewControllers) return true;
    return this._shouldSelect(tbc, (tbc as any).selectedTab === tab, tab.viewController);
  }

  tabBarControllerDidSelectTabPreviousTab(tbc: UITabBarController, selected: UITab, _previous: UITab): void {
    if (tbc.viewControllers) return;
    this._didSelect(tbc, selected.viewController);
  }

  private _shouldSelect(tbc: UITabBarController, alreadySelected: boolean, vc: UIViewController): boolean {
    const owner: any = this._owner?.deref();
    if (owner) {
      owner._handleTwoNavigationBars(false);
      if (alreadySelected) {
        const index = owner._indexOfViewController(tbc, vc);
        owner.notify({ eventName: AppleTabBar.reselectEvent, object: owner, index, tabId: owner.items?.[index]?.tabId });
      }
    }
    return !alreadySelected;
  }

  private _didSelect(tbc: UITabBarController, vc: UIViewController): void {
    const owner: any = this._owner?.deref();
    if (!owner) return;
    const moreNav = tbc.moreNavigationController;
    if (moreNav && owner.moreNavigationControllerDelegate && moreNav.delegate !== owner.moreNavigationControllerDelegate) {
      moreNav.delegate = owner.moreNavigationControllerDelegate;
    }
    owner._onViewControllerShown(tbc, vc);
  }
}

/** Fills the controller's view: UIKit resizes a root tab bar controller (iPad rotation, window resize) without telling NativeScript. */
@NativeClass()
class SizeProbe extends UIView {
  onSize: () => void;
  onWindow: (window: UIWindow) => void;
  didMoveToWindow(): void {
    super.didMoveToWindow();
    if (this.window) this.onWindow?.(this.window);
  }
  layoutSubviews(): void {
    super.layoutSubviews();
    this.onSize?.();
  }
}

export class AppleTabBar extends TabView {
  private _probe: SizeProbe | null = null;
  private _nameLabel: TabNameLabel | null = null;
  static reselectEvent = 'reselect';
  static sidebarSelectEvent = 'sidebarSelect';
  private _groups: SidebarGroup[] = [];
  /** Indexes of tabs that the sidebar leaves out; they can still be selected in code. */
  hiddenTabs: number[] = [];
  private _barHidden?: boolean;
  private _iconOnly = isPhone();
  get iconOnly(): boolean { return this._iconOnly; }
  set iconOnly(on: boolean) {
    const next = (on as unknown) !== 'false' && !!on; // written as iconOnly="false" it arrives as text
    if (next === this._iconOnly) return;
    this._iconOnly = next;
    if (this.ios && this.items?.length) this._applyAllTabExtras();
  }
  private _adopted = false;
  /** Hides the system tab bar and sidebar, for an app that draws its own menu. */
  get barHidden(): boolean { return !!this._barHidden; }
  set barHidden(hidden: boolean) { this._barHidden = !!hidden; this._applyBarHidden(); }
  static traitsChangeEvent = 'traitsChange';
  static contentLayoutChangeEvent = 'contentLayoutChange';

  readonly traits = new AppleBarTraits();
  declare items: AppleTabBarItem[];
  declare minimizeBehavior: any;
  declare accessory: any;
  declare moreTabsPolicy: any;
  declare validation: any;

  private _appleDelegate: AppleTabBarDelegate | null = null;
  private _traitsOff: (() => void) | null = null;
  private _lastContentFrame = '';
  private _frameTimer: any = null;
  private _watchedView: any = null;
  private _validationSeen = new Set<string>();
  private _onLayout = () => this._checkContentFrame();

  constructor() {
    super();
    // setViewControllers is private in core's typings; wrap the instance method so extras run after tabs are built.
    const self: any = this;
    const orig = self.setViewControllers;
    self.setViewControllers = (items: AppleTabBarItem[]) => {
      orig.call(this, items);
      this._takeOutHidden();
      this._applyAllTabExtras();
      this._validate();
    };
  }

  initNativeView(): void {
    super.initNativeView();
    // Core assigns _ios.delegate = _delegate in onLoaded; installing ours here makes core use it (R2).
    this._appleDelegate = AppleTabBarDelegate.initWithOwner(new WeakRef(this));
    (this as any)._delegate = this._appleDelegate;
  }

  disposeNativeView(): void {
    this._detach();
    this._appleDelegate = null;
    super.disposeNativeView();
  }

  onLoaded(): void {
    // Seed traits BEFORE super.onLoaded(): that emits the `loaded` event, whose listeners (the app's size class)
    // read `traits` straight away and would otherwise see the defaults (compact) until the first trait change.
    const c0 = this.ios;
    if (c0) this.traits.assign(readTraits(c0.traitCollection));
    super.onLoaded();
    const c = this.ios;
    if (c) {
      this._traitsOff = observeTraits(c, (s, changed) => {
        this.traits.assign(s);
        // A turn later: names set inside the trait change reach only the first tab, and tabs replaced inside the trait change leave UIKit showing one tab's page under another's name.
        if (changed.includes('verticalBarEdge')) setTimeout(() => this._applyAllTabExtras(), 0);
        else if (changed.includes('horizontalSizeClass')) setTimeout(() => this._applySidebarGroups(), 0);
        if (changed.includes('horizontalSizeClass') || changed.includes('verticalBarEdge')) this._wakeRail();
        this.notify({ eventName: AppleTabBar.traitsChangeEvent, object: this, traits: s, changed });
        this._scheduleFrameCheck();
      }, this);
    }
    if (c) {
      const probe = SizeProbe.alloc().initWithFrame(c.view.bounds) as SizeProbe;
      const owner = new WeakRef(this);
      probe.onSize = () => owner.deref()?._scheduleFrameCheck();
      probe.onWindow = (w) => owner.deref()?._watchWidth(w);
      probe.autoresizingMask = UIViewAutoresizing.FlexibleWidth | UIViewAutoresizing.FlexibleHeight;
      probe.userInteractionEnabled = false;
      c.view.insertSubviewAtIndex(probe, 0);
      this._probe = probe;
      if (isPhone()) this._nameLabel = new TabNameLabel(c, () => this.getBarFrame(), () => (this._railed() || this.iconOnly ? (this.items ?? []).map((i) => i.title ?? '') : []));
    }
    this._adopt();
    this._applyBarHidden();
    this.on('layoutChanged', this._onLayout);
    this.on(TabView.selectedIndexChangedEvent, this._onLayout);
    this._scheduleFrameCheck();
  }

  /** UIKit moves the bars to a Duo's rail only for a controller in the window's tree, and NativeScript adds just the view when this is inside another layout. */
  private _adopt(): void {
    const c = this.ios as UITabBarController;
    if (!c || c.parentViewController) return;
    const parent: any = IOSHelper.getParentWithViewController(this.parent as View)?.viewController ?? Application.ios.window?.rootViewController;
    if (!(parent instanceof UIViewController) || parent === c) return;
    parent.addChildViewController(c);
    c.didMoveToParentViewController(parent);
    this._adopted = true;
  }

  private _wakeTimer: any = null;
  /**
   * Unfolding or turning a Duo takes the rail, with the tabs and the page's buttons, off the screen and UIKit (27.2) does not put it back
   * for a tab bar that is not the window's root. Hiding and showing the bar does. After the fold: during it nothing happens.
   */
  private _wakeRail(): void {
    clearTimeout(this._wakeTimer);
    this._wakeTimer = setTimeout(() => {
      const c: any = this.ios;
      if (!c || this._barHidden || !this._railed() || c.view.window?.rootViewController === c) return;
      c.setTabBarHiddenAnimated(true, false);
      setTimeout(() => { if (!this._barHidden) c.setTabBarHiddenAnimated(false, false); this._scheduleFrameCheck(); }, 0);
    }, 350);
  }

  onUnloaded(): void {
    clearTimeout(this._wakeTimer);
    this._detach();
    if (this._adopted) {
      this._adopted = false;
      (this.ios as UITabBarController | undefined)?.willMoveToParentViewController(null as any);
      (this.ios as UITabBarController | undefined)?.removeFromParentViewController();
    }
    super.onUnloaded();
  }

  private _detach(): void {
    this._traitsOff?.();
    this._traitsOff = null;
    this._nameLabel?.dispose();
    this._nameLabel = null;
    this._probe?.removeFromSuperview();
    this._probe = null;
    this.off('layoutChanged', this._onLayout);
    this.off(TabView.selectedIndexChangedEvent, this._onLayout);
    if (this._frameTimer != null) { clearTimeout(this._frameTimer); this._frameTimer = null; }
  }

  getContentLayoutFrame(): Rect | null {
    return contentLayoutFrame(this.ios);
  }

  /** Window coordinates of the visible bar capsule (floating tab bar); null when unknown / classic bar. */
  getBarFrame(): Rect | null {
    return tabBarCapsuleFrame(this.ios);
  }

  private _scheduleFrameCheck(): void {
    if (this._frameTimer != null) clearTimeout(this._frameTimer);
    // UIKit installs the selected tab after selectedIndexChanged, so read once more on the next run loop.
    this._frameTimer = setTimeout(() => { this._frameTimer = null; this._centerIcons(); this._checkContentFrame(); }, 0);
  }

  private _checkContentFrame(): void {
    const f = this.getContentLayoutFrame();
    if (!f) return;
    const size = this.ios.view.bounds.size;
    const key = [f.x, f.y, f.width, f.height, size.width, size.height].map(Math.round).join(',');
    if (key === this._lastContentFrame) return;
    this._lastContentFrame = key;
    this.notify({ eventName: AppleTabBar.contentLayoutChangeEvent, object: this, frame: f });
  }

  _getIcon(item: any): UIImage {
    if (item instanceof AppleTabBarItem && (item.iconSource || item.symbol)) {
      // iconSource (Iconoir asset) is the primary image; the SF Symbol is only the fallback. Both are template images.
      const cache = (this as any)._iconsCache as Record<string, UIImage>;
      const key = 'ico:' + (item.iconSource ?? '') + '|' + (item.symbol ?? '');
      if (!cache[key]) {
        const img = iconImage(item.iconSource, item.symbol);
        if (img) cache[key] = img.imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate);
      }
      if (cache[key]) return cache[key];
    }
    return (TabView.prototype as any)._getIcon.call(this, item);
  }

  /** Extra rows for the sidebar (iPad and Mac), under headings. Choosing one sends `sidebarSelect`. */
  setSidebarGroups(groups: SidebarGroup[]): void {
    this._groups = groups;
    this._applySidebarGroups();
  }

  private _watched?: UIWindow;

  /**
   * A narrow window has only the app's own tabs. With the sidebar's groups counted, UIKit wraps the rest in a More list
   * of its own, moves the split views into it and throws. A window's traits change before its controllers' do, so
   * removing the groups from here is in time. Hiding them is not enough: that list shows them anyway.
   */
  _watchWidth(window: UIWindow): void {
    if (isPhone() || this._watched === window) return;
    this._watched = window;
    const owner = new WeakRef(this);
    (window as any).registerForTraitChangesWithHandler([UITraitHorizontalSizeClass.class()], () => owner.deref()?._applySidebarGroups());
    this._applySidebarGroups();
  }

  private _sidebarDelegate?: SidebarDelegate;

  /** Takes tabs out of the bar, by index. Only from the end: NativeScript finds a page by its place in the bar. */
  setHiddenTabs(hidden: number[]): void {
    this.hiddenTabs = hidden;
    // NativeScript puts every tab back; then the hidden ones come out.
    if (this.ios && this.items?.length) (this as any).setViewControllers(this.items);
  }

  /** After the tabs are built. `hidden` alone leaves a tab in an iPhone's bar, so it is taken out. */
  private _takeOutHidden(): void {
    const c: any = this.ios;
    if (!c || !this.hiddenTabs.length || !isPhone()) return;
    const key = c.tabs?.count ? 'tabs' : 'viewControllers', all = c[key] as NSArray<any> | null, kept: any[] = [];
    for (let i = 0; i < (all?.count ?? 0); i++) if (!this.hiddenTabs.includes(i)) kept.push(all!.objectAtIndex(i));
    if (kept.length && kept.length !== all!.count) c[key] = NSArray.arrayWithArray(kept);
  }

  /** Which of those rows is open, or '' for none. */
  setSidebarCurrent(id: string): void {
    const c: any = this.ios;
    if (!c || isPhone() || !c.tabs?.count) return;
    this._sidebarDelegate ??= SidebarDelegate.new() as SidebarDelegate;
    this._sidebarDelegate.current = id ? SIDEBAR + id : '';
    c.sidebar.delegate = this._sidebarDelegate;
    // A badge set and lifted is what makes the sidebar ask for its rows again; reconfigureItemForTab alone did not.
    for (let i = 0; i < c.tabs.count; i++) {
      c.sidebar.reconfigureItemForTab(c.tabs.objectAtIndex(i));
      const rows = c.tabs.objectAtIndex(i).children;
      for (let j = 0; j < (rows?.count ?? 0); j++) {
        const row = rows.objectAtIndex(j);
        row.badgeValue = ' ';
        row.badgeValue = null;
        c.sidebar.reconfigureItemForTab(row);
      }
    }
  }

  private _applySidebarGroups(): void {
    const c: any = this.ios;
    if (!c || isPhone() || !c.tabs?.count) return;
    const tabs: UITab[] = [];
    for (let i = 0; i < c.tabs.count; i++) {
      const tab = c.tabs.objectAtIndex(i) as UITab;
      if (!tab.identifier?.startsWith(SIDEBAR)) tabs.push(tab);
    }
    const none = () => UIViewController.new();
    // Narrow while either says so: the window turns first (groups must go then), the controller last (they return then).
    const narrow = [this._watched?.traitCollection, c.traitCollection].some((t) => t?.horizontalSizeClass === UIUserInterfaceSizeClass.Compact);
    for (const g of narrow ? [] : this._groups) {
      const rows = g.items.map((item) => UITab.alloc().initWithTitleImageIdentifierViewControllerProvider(item.title, symbolImage(item.symbol) as any, SIDEBAR + item.id, none));
      const group = UITabGroup.alloc().initWithTitleImageIdentifierChildrenViewControllerProvider(g.title, null as any, SIDEBAR + 'group.' + g.id, NSArray.arrayWithArray(rows) as any, none);
      group.preferredPlacement = 6 as any; // UITabPlacement.SidebarOnly
      tabs.push(group);
    }
    if (tabs.length !== c.tabs.count || this._groups.length) c.tabs = NSArray.arrayWithArray(tabs as any);
    tabs.forEach((tab: any) => { if (has(tab, 'setHidden:')) tab.hidden = false; });
    for (const i of this.hiddenTabs) { const tab: any = tabs[i]; if (tab && has(tab, 'setHidden:')) tab.hidden = true; }
  }

  private _applyBarHidden(): void {
    const c: any = this.ios;
    // Never set: the app may hide the bar itself.
    if (this._barHidden === undefined || !c || !has(c, 'setTabBarHidden:animated:')) return;
    if (this._barHidden && !isPhone() && c.sidebar) c.sidebar.hidden = true;
    if (c.tabBarHidden !== this._barHidden) c.setTabBarHiddenAnimated(this._barHidden, false);
  }

  private _slim = false;
  /**
   * Icons alone still get the height of icons with names (62 points). The system's bar for a wide, low screen is its slim one (44): the width does it on an iPhone, the height on an open Duo.
   * Taken away again in a rail.
   */
  private _applySlim(): void {
    const bar: any = this.ios?.tabBar, slim = this.iconOnly && isPhone() && !this._railed();
    if (!bar || slim === this._slim) return;
    this._slim = slim;
    const traits = bar.traitOverrides;
    if (slim) {
      traits.horizontalSizeClass = UIUserInterfaceSizeClass.Regular;
      traits.verticalSizeClass = UIUserInterfaceSizeClass.Compact;
    } else for (const t of [UITraitHorizontalSizeClass, UITraitVerticalSizeClass]) traits.removeTrait(t.class());
    const look = bar.standardAppearance.copy() as UITabBarAppearance;
    for (const state of [look.compactInlineLayoutAppearance.normal, look.compactInlineLayoutAppearance.selected]) state.badgePositionAdjustment = { horizontal: slim ? SLIM_BADGE : 0, vertical: 0 };
    bar.standardAppearance = bar.scrollEdgeAppearance = look;
    // Turned from a rail, the system has already given the bar its tall height and keeps it, and the slim one hangs at its top.
    bar.updateTraitsIfNeeded();
    if (!this._railed()) {
      const view = this.ios!.view, { width } = bar.frame.size, { height } = bar.sizeThatFits(CGSizeMake(width, 0));
      bar.frame = CGRectMake(bar.frame.origin.x, view.bounds.size.height - height, width, height);
      view.setNeedsLayout();
    }
  }

  private _iconOff = 0;
  /** The slim bar keeps room for the missing name and puts the icons about 3 points off. Measured once each time the bar turns slim: again after every layout would never end. */
  private _centerIcons(): void {
    const bar = this.ios?.tabBar as UITabBar | undefined;
    if (!bar?.window || this._slim === !!this._iconOff) return;
    if (this._slim) { // measured before the bar has turned slim, the icons look centered
      bar.updateTraitsIfNeeded();
      bar.layoutIfNeeded();
    }
    const off = this._slim ? iconOffset(bar) ?? 0 : 0;
    if (this._slim && Math.abs(off) < 0.5) return;
    this._iconOff = off;
    this._applyAllTabExtras();
  }

  private _applyAllTabExtras(): void {
    const items = this.items ?? [];
    const apply = () => items.forEach((_, i) => this._applyTabExtras(i));
    const c: any = this.ios;
    if (c && has(c, 'performBatchUpdates:')) c.performBatchUpdates(apply);
    else apply();
    this._applySlim();
    this._scheduleFrameCheck();
    this._applySidebarGroups();
    this._applyBarHidden();
  }

  private _railed(): boolean {
    return isPhone() && this.traits.verticalBarEdge !== 'none';
  }

  /** Badge, selected image and accessibility identifiers for the tab at `index` (after core built the tabs). */
  _applyTabExtras(index: number): void {
    const c = this.ios;
    const item = this.items?.[index];
    if (!c || !item) return;
    const badge = badgeString(item.badge);
    const tabs = (c as any).tabs;
    if (tabs && tabs.count > 0 && typeof c.tabForIdentifier === 'function') {
      const tab: any = c.tabForIdentifier(String(index));
      if (!tab) return;
      tab.badgeValue = badge;
      // A side rail (iPhone Duo) shows icons only; VoiceOver keeps the name. Elsewhere the names show.
      if (item.title && has(tab, 'setAccessibilityLabel:')) tab.accessibilityLabel = item.title;
      if (isPhone() && has(tab, 'setImage:')) tab.image = shifted(this._getIcon(item), this._iconOff);
      if (has(tab, 'setTitle:')) tab.title = this.iconOnly ? '' : item.title;
      if (this.iconOnly && !isPhone() && !this._sidebarDelegate) {
        this._sidebarDelegate = SidebarDelegate.new() as SidebarDelegate;
        (c as any).sidebar.delegate = this._sidebarDelegate;
      }
      if (item.selectedSymbol && has(tab, 'setSelectedImage:')) {
        const img = symbolImage(item.selectedSymbol);
        if (img) tab.selectedImage = shifted(img.imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate), this._iconOff);
      }
      if (item.tabId && has(tab, 'setAccessibilityIdentifier:')) tab.accessibilityIdentifier = 'tab.' + item.tabId;
    } else {
      const vc = (c.viewControllers as NSArray<UIViewController>)?.objectAtIndex?.(index);
      const tbi = vc?.tabBarItem;
      if (!tbi) return;
      tbi.badgeValue = badge;
      if (item.selectedSymbol) {
        const img = symbolImage(item.selectedSymbol);
        if (img) tbi.selectedImage = shifted(img, this._iconOff);
      }
      tbi.accessibilityLabel = item.appleAccessibilityLabel ?? item.title;
      // iOS 26: core assigns viewControllers, which empties `tabs`, so the name has to go here instead.
      if (isPhone()) tbi.image = shifted(this._getIcon(item), this._iconOff);
      tbi.title = this.iconOnly && isPhone() ? '' : item.title;
      tbi.accessibilityHint = item.appleAccessibilityHint;
    }
  }

  private _validate(): void {
    const mode = this.validation ?? 'warn';
    const items = (this.items ?? []).map((i) => ({
      tabId: i.tabId, title: i.title, symbol: i.symbol, iconSource: i.iconSource,
    }));
    reportIssues(validateTabItems(items, { moreTabsPolicy: this.moreTabsPolicy ?? 'warn' }), mode, this._validationSeen);
  }
}
minimizeBehaviorProperty.register(AppleTabBar);
accessoryProperty.register(AppleTabBar);
moreTabsPolicyProperty.register(AppleTabBar);
validationProperty.register(AppleTabBar);
