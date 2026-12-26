// AppleToolbar iOS: ContentView hosting a UINavigationController whose root controller owns the content.
import { IOSHelper, ListView, ScrollView, Utils, View, WebView, eachDescendant } from '@nativescript/core';
import { expectedVerticalOrder } from '../common/plan.ts';
import { has, reduceMotion } from '../ios/api.ios';
import { observeTraits, readTraits } from '../ios/traits.ios';
import { AppleBarTraits } from '../traits';
import { AppleToolbarBase, registerToolbarProperties } from './common';
import { BarItemCache, ToolbarEvents } from './bar-items.ios';
import { AppleBarContentController } from './content-controller.ios';
import { applyNavigationItem, clearNavigationItem } from './navigation-item.ios';

const layout = Utils.layout;
const EDGE_TOP = 1; // NSDirectionalRectEdge.Top
const EDGE_BOTTOM = 4; // NSDirectionalRectEdge.Bottom

export class AppleToolbar extends AppleToolbarBase implements ToolbarEvents {
  readonly traits = new AppleBarTraits();

  private _nav: UINavigationController | null = null;
  private _root: AppleBarContentController | null = null;
  private _items: BarItemCache | null = null;
  private _dirty = false;
  private _addedAsChildOf: UIViewController | null = null;
  private _traitsOff: (() => void) | null = null;
  private _scrollRef: WeakRef<View> | null = null;
  private _attachedScrollRef: WeakRef<View> | null = null;
  private _seen = new Set<string>();
  private _edgeToEdgeApplied: boolean | null = null;

  get navigationController(): UINavigationController { return this._nav; }
  get rootViewController(): UIViewController { return this._root; }

  createNativeView(): UIView {
    this._items = new BarItemCache(new WeakRef<ToolbarEvents>(this));
    this._root = AppleBarContentController.initWithOwner(new WeakRef(this));
    this._nav = UINavigationController.alloc().initWithRootViewController(this._root);
    (this as any).viewController = this._nav; // TabView.getViewController uses it
    this._nav.navigationBar.prefersLargeTitles = false;
    return this._nav.view;
  }

  initNativeView(): void {
    super.initNativeView();
    this._scheduleApply();
  }

  disposeNativeView(): void {
    this._items?.clear();
    clearNavigationItem(this._root?.navigationItem);
    (this as any).viewController = null;
    this._nav = null;
    this._root = null;
    this._items = null;
    this._scrollRef = null;
    this._attachedScrollRef = null;
    this._edgeToEdgeApplied = null;
    super.disposeNativeView();
  }

  onLoaded(): void {
    super.onLoaded();
    const nav = this._nav;
    if (nav && !nav.parentViewController) {
      const host: any = IOSHelper.getParentWithViewController(this.parent as View)?.viewController;
      if (host instanceof UIViewController && !(host instanceof UITabBarController)) {
        host.addChildViewController(nav);
        nav.didMoveToParentViewController(host);
        this._addedAsChildOf = host;
      }
    }
    if (this._root) {
      this.traits.assign(readTraits(this._root.traitCollection));
      this._traitsOff = observeTraits(this._root, (s, changed) => {
        this.traits.assign(s);
        this.notify({ eventName: AppleToolbarBase.traitsChangeEvent, object: this, traits: s, changed });
      }, this);
    }
    this._scheduleApply();
  }

  onUnloaded(): void {
    this._traitsOff?.();
    this._traitsOff = null;
    if (this._addedAsChildOf && this._nav) {
      this._nav.willMoveToParentViewController(null);
      this._nav.removeFromParentViewController();
      this._addedAsChildOf = null;
    }
    super.onUnloaded();
  }

  _addViewToNativeVisualTree(child: View, atIndex?: number): boolean {
    if (this._root && child.nativeViewProtected) {
      this._root.view.addSubview(child.nativeViewProtected);
      return true;
    }
    return false;
  }

  _removeViewFromNativeVisualTree(child: View): void {
    child.nativeViewProtected?.removeFromSuperview();
    (super._removeViewFromNativeVisualTree as any)?.call(this, child);
  }

  onMeasure(widthMeasureSpec: number, heightMeasureSpec: number): void {
    // Like TabView: take the full offered size; content is measured by the root controller against its safe area.
    const w = layout.getMeasureSpecSize(widthMeasureSpec);
    const h = layout.getMeasureSpecSize(heightMeasureSpec);
    this.setMeasuredDimension(
      View.resolveSizeAndState(w, w, layout.getMeasureSpecMode(widthMeasureSpec), 0),
      View.resolveSizeAndState(h, h, layout.getMeasureSpecMode(heightMeasureSpec), 0),
    );
  }

  requestLayout(): void {
    super.requestLayout();
    // The content lives in the root controller's view (a child of the nav controller's view), which core's
    // requestLayout does not flag; without this, content added or resized after the first pass is never laid out.
    this._root?.view?.setNeedsLayout();
  }

  onLayout(_l: number, _t: number, _r: number, _b: number): void {
    this._root?.view?.setNeedsLayout();
  }

  _setNativeViewFrame(nativeView: UIView, frame: CGRect): void {
    // UIKit lays out the controller's view inside a container controller, not inside a NativeScript view.
    if (IOSHelper.isHostedInView(this)) super._setNativeViewFrame(nativeView, frame);
  }

  protected applySafeAreaInsets(frame: CGRect): CGRect {
    return IOSHelper.extendUnderContainerSafeArea(this.nativeViewProtected, frame);
  }

  // ---- ToolbarEvents ----
  itemTap(id: string, item: any, selected?: boolean): void {
    this.notify({ eventName: AppleToolbarBase.itemTapEvent, object: this, id, item, selected });
  }
  menuItemTap(id: string, menuOwnerId: string): void {
    this.notify({ eventName: AppleToolbarBase.menuItemTapEvent, object: this, id, menuOwnerId });
  }
  navigationTap(kind: 'back' | 'close'): void {
    this.notify({ eventName: AppleToolbarBase.navigationTapEvent, object: this, kind });
  }

  // ---- apply ----
  _scheduleApply(): void {
    if (this._dirty || !this._nav) return;
    this._dirty = true;
    queueMicrotask(() => {
      this._dirty = false;
      this._applyNative();
    });
  }

  setBarHidden(hidden: boolean, animated = true): void {
    this.barHidden = hidden;
    if (!animated && this._nav) this._nav.setNavigationBarHiddenAnimated(hidden, false);
  }

  _applyNative(): void {
    const nav = this._nav;
    const root = this._root;
    const cache = this._items;
    if (!nav || !root || !cache) return;
    this._syncEdgeToEdge();
    const cfg = this.getConfig();

    applyNavigationItem(nav, root.navigationItem, cfg, cache, { validation: this.validation, appName: this.appName, seen: this._seen });

    // 8. hidden
    if (nav.navigationBarHidden !== !!this.barHidden) nav.setNavigationBarHiddenAnimated(!!this.barHidden, !reduceMotion());

    // 9. interface style
    nav.overrideUserInterfaceStyle = ({ system: 0, light: 1, dark: 2 } as any)[this.interfaceStyle] ?? 0;

    // 10. scroll view
    this._attachScrollView();
  }

  /** NativeScript measures the hosted content against UIKit's safe layout guide. Its
   * overflow layout then extends the surface to the controller's measured bounds; the
   * layout's own safe insets keep controls clear of the navigation and tab bars. */
  _syncEdgeToEdge(): void {
    const content = this.content;
    if (!content || this._edgeToEdgeApplied === this.edgeToEdge) return;
    this._edgeToEdgeApplied = this.edgeToEdge;
    content.iosOverflowSafeAreaEnabled = this.edgeToEdge;
    content.iosOverflowSafeArea = this.edgeToEdge;
    content.requestLayout();
    this._root?.view?.setNeedsLayout();
  }

  private _detectScrollView(): View | null {
    if (this.contentScrollView) return this.contentScrollView;
    if (!this.autoDetectScrollView || !this.content) return null;
    const cached = this._scrollRef?.deref();
    const shown = (view: View): boolean => {
      for (let current: View | null = view; current; current = current.parent as View | null) {
        if (current.visibility !== 'visible') return false;
        if (current === this.content) return true;
      }
      return false;
    };
    if (cached && cached.isLoaded && cached.nativeViewProtected && shown(cached)) return cached;
    let found: View | null = null;
    const visit = (v: any): boolean => {
      if ((v instanceof ScrollView || v instanceof ListView || v instanceof WebView) && shown(v)) {
        found = v;
        return false;
      }
      return true;
    };
    if (visit(this.content)) eachDescendant(this.content, visit as any);
    this._scrollRef = found ? new WeakRef(found) : null;
    return found;
  }

  _attachScrollView(): void {
    const root = this._root;
    if (!root) return;
    const v: any = this._detectScrollView();
    if (!v) return;
    let sv: UIScrollView | null = null;
    if (v instanceof ScrollView) sv = v.nativeViewProtected;
    else if (v instanceof ListView) sv = v.ios;
    else if (v instanceof WebView) sv = (v.ios as WKWebView)?.scrollView;
    else sv = v.nativeViewProtected instanceof UIScrollView ? v.nativeViewProtected : null;
    if (!sv) return;
    this._attachedScrollRef = new WeakRef(v);
    // NS ScrollView defaults to adjustment Never; large-title tracking/edge insets need Automatic (verifier fix).
    if (v instanceof ScrollView) sv.contentInsetAdjustmentBehavior = 0;
    if (has(root, 'setContentScrollView:forEdge:')) {
      (root as any).setContentScrollViewForEdge(sv, EDGE_TOP);
      (root as any).setContentScrollViewForEdge(sv, EDGE_BOTTOM);
    }
    IOSHelper.setScrollEdgeEffect(sv, this.scrollEdgeEffect);
  }

  /** Called after every root layout; follow the visible pane when navigation changes it. */
  _onRootLayout(): void {
    if (this._detectScrollView() !== this._attachedScrollRef?.deref()) this._attachScrollView();
  }

  /** Expected order a tester should see in the accessibility tree. */
  expectedOrder(): string[] {
    return expectedVerticalOrder(this.getConfig());
  }
}
registerToolbarProperties(AppleToolbar);
