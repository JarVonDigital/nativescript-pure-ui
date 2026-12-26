// AppleSidebar iOS: a UISplitViewController with Apple's sidebar list in one column, and in the other a navigation
// controller around the content. That navigation controller sits straight in the column, so on a Mac its bar is the
// window's toolbar.
import { Color, IOSHelper, LayoutBase, Utils, View } from '@nativescript/core';
import type { AppleBarItem } from '../common/types.ts';
import { reduceMotion, symbolImage } from '../ios/api.ios';
import { BarItemCache, type ToolbarEvents } from '../toolbar/bar-items.ios';
import { applyNavigationItem } from '../toolbar/navigation-item.ios';
import { markedRow, rowToOpen, type SidebarBar, type SidebarFoot, type SidebarLook, type SidebarRow, type SidebarScale } from './common';

export * from './common';

const layout = Utils.layout;
const PRIMARY = 0, SECONDARY = 2; // UISplitViewControllerColumn
const SECTION = 'rows';
/** Room beside the list. The scale is on the window's very edge, so it needs none of its own. */
const EDGE = 10;
/** From a row's icon to its words, so words under an icon row start where its words do. */
const ICON = 22, ICON_GAP = 10;
const FOOT = 52, GROUP_GAP = 9, PAD = 8;
const ui = (css: string): UIColor => new Color(css).ios;

@NativeClass()
class OuterDelegate extends NSObject implements UISplitViewControllerDelegate {
  static ObjCProtocols = [UISplitViewControllerDelegate];
  // A window too narrow for two columns keeps the page.
  splitViewControllerTopColumnForCollapsingToProposedTopColumn(): UISplitViewControllerColumn { return SECONDARY; }
}

@NativeClass()
class SearchUpdater extends NSObject implements UISearchResultsUpdating {
  static ObjCProtocols = [UISearchResultsUpdating];
  changed: ((text: string) => void) | null;
  updateSearchResultsForSearchController(c: UISearchController): void { this.changed?.(String(c.searchBar.text ?? '')); }
}

/** Holds the content, and says when the room beside the sidebar changes. */
@NativeClass()
class HostController extends UIViewController {
  owner: WeakRef<AppleSidebar>;
  viewSafeAreaInsetsDidChange(): void {
    super.viewSafeAreaInsetsDidChange();
    this.owner?.deref()?._roomChanged();
  }
  viewDidAppear(animated: boolean): void {
    super.viewDidAppear(animated);
    this.owner?.deref()?._roomChanged();
  }
  viewDidLayoutSubviews(): void {
    super.viewDidLayoutSubviews();
    this.owner?.deref()?._fitHead();
  }
}

/** The ticks and the needle. It lies in the list, so it scrolls with the rows. */
@NativeClass()
class ScaleView extends UIView {
  look: SidebarScale;
  private ticks: CAReplicatorLayer;
  private needle: CALayer;
  private at: number;

  static withLook(look: SidebarScale): ScaleView {
    const v = ScaleView.alloc().initWithFrame(CGRectZero) as ScaleView;
    v.userInteractionEnabled = false;
    v.layer.zPosition = -1;
    v.ticks = CAReplicatorLayer.layer() as CAReplicatorLayer;
    v.ticks.addSublayer(CALayer.layer());
    v.needle = CALayer.layer();
    v.layer.addSublayer(v.ticks);
    v.layer.addSublayer(v.needle);
    v.draw(look);
    return v;
  }

  draw(look: SidebarScale): void {
    this.look = look;
    const tick = this.ticks.sublayers.objectAtIndex(0) as CALayer;
    tick.frame = CGRectMake(0, 0, look.long, look.thick);
    tick.backgroundColor = ui(look.tick).CGColor;
    this.ticks.instanceTransform = CATransform3DMakeTranslation(0, look.every, 0);
    this.needle.bounds = CGRectMake(0, 0, look.needleLong, look.needleThick);
    this.needle.cornerRadius = look.needleThick / 2;
    this.needle.backgroundColor = ui(look.needle).CGColor;
  }

  reach(height: number): void {
    const { look } = this;
    CATransaction.begin();
    CATransaction.setDisableActions(true);
    this.frame = CGRectMake(0, 0, look.needleLong, height);
    this.ticks.frame = this.bounds;
    this.ticks.instanceCount = Math.max(1, Math.floor((height - look.thick) / look.every) + 1);
    CATransaction.commit();
  }

  /** Puts the needle at `y`, or away when there is no row to point at. */
  point(y: number | null, glide: boolean): void {
    if (y !== null && this.at === y) return;
    const { needle, look } = this, first = typeof this.at !== 'number';
    CATransaction.begin();
    CATransaction.setDisableActions(true);
    needle.hidden = y === null;
    if (y !== null) {
      const shown = needle.presentationLayer() as CALayer | null, from = (shown ?? needle).position.y;
      needle.position = CGPointMake(look.needleLong / 2, y);
      if (glide && !first && !reduceMotion()) {
        const move = CABasicAnimation.animationWithKeyPath('position.y') as CABasicAnimation;
        move.fromValue = from;
        move.toValue = y;
        move.duration = look.seconds;
        const [a, b, c, d] = look.curve;
        move.timingFunction = CAMediaTimingFunction.functionWithControlPoints(a, b, c, d);
        needle.addAnimationForKey(move, 'glide');
      }
      this.at = y;
    } else this.at = undefined!;
    CATransaction.commit();
  }
}

@NativeClass()
class ListController extends UICollectionViewController {
  owner: WeakRef<AppleSidebar>;
  viewDidLayoutSubviews(): void {
    super.viewDidLayoutSubviews();
    this.owner?.deref()?._placeScale(false);
    this.owner?.deref()?._placeFoot();
  }
  collectionViewShouldSelectItemAtIndexPath(_cv: UICollectionView, path: NSIndexPath): boolean {
    return !!this.owner?.deref()?._shouldSelect(path);
  }
  collectionViewDidSelectItemAtIndexPath(_cv: UICollectionView, path: NSIndexPath): void {
    this.owner?.deref()?._selected(path);
  }
}

export class AppleSidebar extends LayoutBase {
  static rowTapEvent = 'rowTap';
  static closedChangeEvent = 'closedChange';
  static itemTapEvent = 'itemTap';
  static menuItemTapEvent = 'menuItemTap';
  static backTapEvent = 'backTap';
  static roomChangeEvent = 'roomChange';

  private _outer: UISplitViewController | null = null;
  private _outerDelegate: OuterDelegate | null = null;
  private _list: ListController | null = null;
  private _nav: UINavigationController | null = null;
  private _host: HostController | null = null;
  private _source: UICollectionViewDiffableDataSource<string, string> | null = null;
  private _cells: UICollectionViewCellRegistration | null = null;
  private _scale: ScaleView | null = null;
  private _search: { controller: UISearchController; updater: SearchUpdater } | null = null;
  private _cache: BarItemCache;
  private _events: ToolbarEvents;
  private _seen = new Set<string>();
  private _rows: SidebarRow[] = [];
  private _byId = new Map<string, SidebarRow>();
  private _under = new Map<string, string>();
  private _closed = new Set<string>();
  private _current = '';
  private _look: SidebarLook = {};
  private _line: UIView | null = null;
  private _hairs: UIView[] = [];
  private _topHair: UIView | null = null;
  /** A closed row that is open while one of its own is the page. */
  private _visit = '';
  private _foot: { view: UIView; hair: UIView; button: UIButton; face: UILabel; words: UILabel; data: SidebarFoot } | null = null;
  private _childOf: UIViewController | null = null;
  private _room = '';

  createNativeView(): UIView {
    const owner = new WeakRef(this);
    const outer = UISplitViewController.alloc().initWithStyle(UISplitViewControllerStyle.DoubleColumn);
    this._outerDelegate = OuterDelegate.new() as OuterDelegate;
    outer.delegate = this._outerDelegate;
    outer.primaryBackgroundStyle = UISplitViewControllerBackgroundStyle.Sidebar;
    outer.preferredSplitBehavior = UISplitViewControllerSplitBehavior.Tile;
    outer.preferredDisplayMode = UISplitViewControllerDisplayMode.OneBesideSecondary;
    outer.minimumPrimaryColumnWidth = 190;
    outer.preferredPrimaryColumnWidth = 220;
    outer.maximumPrimaryColumnWidth = 300;
    if (!NSProcessInfo.processInfo.macCatalystApp) {
      outer.presentsWithGesture = false; // on a Mac this would take its sidebar button away
      outer.displayModeButtonVisibility = UISplitViewControllerDisplayModeButtonVisibility.Never;
    }

    const sections = (_: number, env: NSCollectionLayoutEnvironment) => {
      const section = NSCollectionLayoutSection.sectionWithListConfigurationLayoutEnvironment(
        UICollectionLayoutListConfiguration.alloc().initWithAppearance(UICollectionLayoutListAppearance.Sidebar), env);
      const i = section.contentInsets;
      section.contentInsets = { top: i.top + (owner.deref()?._look.hair ? GROUP_GAP : 0), bottom: i.bottom, leading: EDGE, trailing: EDGE };
      return section;
    };
    const list = ListController.alloc().initWithCollectionViewLayout(UICollectionViewCompositionalLayout.alloc().initWithSectionProvider(sections)) as ListController;
    list.owner = owner;
    list.clearsSelectionOnViewWillAppear = false;
    list.collectionView.selectionFollowsFocus = true;
    this._list = list;
    this._cells = UICollectionViewCellRegistration.registrationWithCellClassConfigurationHandler(UICollectionViewListCell.class() as any,
      (cell, _path, id) => owner.deref()?._drawRow(cell as UICollectionViewListCell, String(id)));
    this._source = UICollectionViewDiffableDataSource.alloc<string, string>().initWithCollectionViewCellProvider(list.collectionView,
      (cv, path, id) => cv.dequeueConfiguredReusableCellWithRegistrationForIndexPathItem(owner.deref()!._cells!, path, id));
    const handlers = UICollectionViewDiffableDataSourceSectionSnapshotHandlers.new<string>();
    handlers.willCollapseItemHandler = (id) => owner.deref()?._opened(String(id), false);
    handlers.willExpandItemHandler = (id) => owner.deref()?._opened(String(id), true);
    this._source.sectionSnapshotHandlers = handlers;

    this._host = HostController.new() as HostController;
    this._host.owner = owner;
    this._host.extendedLayoutIncludesOpaqueBars = true;
    this._host.navigationItem.hidesBackButton = true;
    this._host.navigationItem.backAction = UIAction.actionWithTitleImageIdentifierHandler('', null, null, () => {
      const me = owner.deref();
      me?.notify({ eventName: AppleSidebar.backTapEvent, object: me });
    });
    this._nav = UINavigationController.new();
    // An empty page below, so the bar has a real Back button to show when there is somewhere to go.
    this._nav.viewControllers = NSArray.arrayWithArray([UIViewController.new(), this._host] as any) as any;
    // A Mac has neither.
    for (const swipe of [this._nav.interactivePopGestureRecognizer, (this._nav as any).interactiveContentPopGestureRecognizer]) if (swipe) swipe.enabled = false;
    this._nav.navigationBarHidden = true; // until setBar

    outer.setViewControllerForColumn(list, PRIMARY as any);
    outer.setViewControllerForColumn(this._nav, SECONDARY as any);
    this._outer = outer;
    this._events = {
      itemTap: (id: string, _item: AppleBarItem) => { const me = owner.deref(); me?.notify({ eventName: AppleSidebar.itemTapEvent, object: me, id }); },
      menuItemTap: (id: string, menuOwnerId: string) => { const me = owner.deref(); me?.notify({ eventName: AppleSidebar.menuItemTapEvent, object: me, id, menuOwnerId }); },
      navigationTap: () => undefined,
    };
    this._cache = new BarItemCache(new WeakRef(this._events), true);
    (this as any).viewController = outer;
    return outer.view;
  }

  disposeNativeView(): void {
    this._cache?.clear();
    if (this._outer) this._outer.delegate = null;
    (this as any).viewController = null;
    this._outer = this._list = this._nav = this._host = this._source = this._cells = this._scale = this._search = this._outerDelegate = null;
    super.disposeNativeView();
  }

  onLoaded(): void {
    super.onLoaded();
    const outer = this._outer;
    if (!outer || outer.parentViewController) return;
    const parent: any = IOSHelper.getParentWithViewController(this.parent as View)?.viewController;
    if (!(parent instanceof UIViewController)) return;
    parent.addChildViewController(outer);
    outer.didMoveToParentViewController(parent);
    this._childOf = parent;
  }

  onUnloaded(): void {
    if (this._childOf && this._outer) {
      this._outer.willMoveToParentViewController(null);
      this._outer.removeFromParentViewController();
      this._childOf = null;
    }
    super.onUnloaded();
  }

  // ---- the content ----
  _addViewToNativeVisualTree(child: View): boolean {
    const native = child.nativeViewProtected as UIView | undefined, host = this._host;
    if (!native || !host) return false;
    const vc = child.ios instanceof UIViewController ? child.ios : (child as any).viewController as UIViewController | undefined;
    if (vc) host.addChildViewController(vc);
    native.frame = host.view.bounds;
    native.autoresizingMask = UIViewAutoresizing.FlexibleWidth | UIViewAutoresizing.FlexibleHeight;
    host.view.addSubview(native);
    vc?.didMoveToParentViewController(host);
    return true;
  }

  _removeViewFromNativeVisualTree(child: View): void {
    const vc = child.ios instanceof UIViewController ? child.ios : (child as any).viewController as UIViewController | undefined;
    vc?.willMoveToParentViewController(null);
    child.nativeViewProtected?.removeFromSuperview();
    vc?.removeFromParentViewController();
    (super._removeViewFromNativeVisualTree as any)?.call(this, child);
  }

  onMeasure(widthMeasureSpec: number, heightMeasureSpec: number): void {
    const w = layout.getMeasureSpecSize(widthMeasureSpec), h = layout.getMeasureSpecSize(heightMeasureSpec);
    this.eachLayoutChild((child) => View.measureChild(this, child, layout.makeMeasureSpec(w, layout.EXACTLY), layout.makeMeasureSpec(h, layout.EXACTLY)));
    this.setMeasuredDimension(w, h);
  }

  onLayout(left: number, top: number, right: number, bottom: number): void {
    this.eachLayoutChild((child) => View.layoutChild(this, child, 0, 0, right - left, bottom - top));
  }

  // The split view runs under the title bar and the clock; its columns keep their own content clear of them.
  protected applySafeAreaInsets(frame: CGRect): CGRect {
    return IOSHelper.extendUnderContainerSafeArea(this.nativeViewProtected, frame);
  }

  get covers(): { top: number; left: number; bottom: number; right: number } {
    const i = this._host?.view.safeAreaInsets;
    return { top: i?.top ?? 0, left: i?.left ?? 0, bottom: i?.bottom ?? 0, right: i?.right ?? 0 };
  }

  /** A header may have what the search field, the button for what does not fit, and Back leave. */
  _fitHead(): void {
    const view = this._host?.view;
    if (view?.window) this._cache.fitHead(view.bounds.size.width - view.safeAreaInsets.left - (this._search ? 300 : 130) - (this._backShown ? 50 : 0));
  }
  private _backShown = false;

  _roomChanged(): void {
    // Behind a full-screen page the host is out of the window and says 0; what it covers there has not changed.
    if (!this._host?.view.window) return;
    const i = this._host.view.safeAreaInsets, room = [i.top, i.left, i.right, i.bottom].join();
    if (room === this._room) return;
    this._room = room;
    // A turn later, when the views inside have been told as well.
    setTimeout(() => this.notify({ eventName: AppleSidebar.roomChangeEvent, object: this }), 0);
  }

  // ---- the list ----
  setLook(look: SidebarLook): void {
    this._look = look;
    const { _list: list, _nav: nav, _host: host } = this;
    if (!list || !nav || !host) return;
    const style = look.dark ? UIUserInterfaceStyle.Dark : UIUserInterfaceStyle.Light;
    list.overrideUserInterfaceStyle = style;
    nav.navigationBar.overrideUserInterfaceStyle = style;
    if (look.side) list.view.backgroundColor = list.collectionView.backgroundColor = ui(look.side);
    if (look.ground) host.view.backgroundColor = nav.view.backgroundColor = ui(look.ground);
    if (look.line && !this._line) {
      const line = (this._line = UIView.new()), side = nav.view.safeAreaLayoutGuide;
      line.userInteractionEnabled = false;
      line.translatesAutoresizingMaskIntoConstraints = false;
      nav.view.addSubview(line);
      NSLayoutConstraint.activateConstraints([
        line.leadingAnchor.constraintEqualToAnchor(side.leadingAnchor), line.widthAnchor.constraintEqualToConstant(1),
        line.topAnchor.constraintEqualToAnchor(nav.view.topAnchor), line.bottomAnchor.constraintEqualToAnchor(nav.view.bottomAnchor),
      ] as any);
    }
    if (this._line) this._line.backgroundColor = look.line ? ui(look.line) : UIColor.clearColor;
    if (look.scale && !this._scale) {
      this._scale = ScaleView.withLook(look.scale);
      list.collectionView.addSubview(this._scale);
    } else if (look.scale) this._scale!.draw(look.scale);
    list.collectionView.collectionViewLayout.invalidateLayout();
    if (this._foot) this.setFoot(this._foot.data);
    this._redraw();
  }

  /** The row at the bottom, or none. It stays while the list scrolls behind it. */
  setFoot(foot: SidebarFoot | null): void {
    const list = this._list, look = this._look;
    if (!list) return;
    if (!foot) {
      this._foot?.view.removeFromSuperview();
      this._foot = null;
      return this._placeFoot();
    }
    if (!this._foot) {
      const owner = new WeakRef(this), view = UIView.new(), hair = UIView.new(), face = UILabel.new(), words = UILabel.new();
      const button = UIButton.buttonWithConfigurationPrimaryAction(UIButtonConfiguration.plainButtonConfiguration(), UIAction.actionWithHandler(() => {
        const me = owner.deref();
        if (me?._foot) me.notify({ eventName: AppleSidebar.rowTapEvent, object: me, id: me._foot.data.id });
      }));
      const cog = UIImageView.alloc().initWithImage(symbolImage('gearshape')!);
      cog.tintColor = UIColor.secondaryLabelColor;
      cog.contentMode = UIViewContentMode.ScaleAspectFit;
      face.textAlignment = NSTextAlignment.Center;
      face.clipsToBounds = true;
      face.layer.cornerRadius = 12;
      for (const v of [button, face, words, cog, hair]) { v.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(v); }
      NSLayoutConstraint.activateConstraints([
        hair.topAnchor.constraintEqualToAnchor(view.topAnchor), hair.leadingAnchor.constraintEqualToAnchor(view.leadingAnchor),
        hair.trailingAnchor.constraintEqualToAnchor(view.trailingAnchor), hair.heightAnchor.constraintEqualToConstant(1),
        button.topAnchor.constraintEqualToAnchorConstant(view.topAnchor, 1), button.bottomAnchor.constraintEqualToAnchor(view.bottomAnchor),
        button.leadingAnchor.constraintEqualToAnchor(view.leadingAnchor), button.trailingAnchor.constraintEqualToAnchor(view.trailingAnchor),
        face.widthAnchor.constraintEqualToConstant(24), face.heightAnchor.constraintEqualToConstant(24),
        face.centerYAnchor.constraintEqualToAnchor(view.centerYAnchor), face.leadingAnchor.constraintEqualToAnchorConstant(view.leadingAnchor, EDGE + 8 - 1),
        words.centerYAnchor.constraintEqualToAnchor(view.centerYAnchor), words.leadingAnchor.constraintEqualToAnchorConstant(view.leadingAnchor, EDGE + 8 + ICON + ICON_GAP),
        words.trailingAnchor.constraintLessThanOrEqualToAnchorConstant(cog.leadingAnchor, -8),
        cog.widthAnchor.constraintEqualToConstant(18), cog.heightAnchor.constraintEqualToConstant(18),
        cog.centerYAnchor.constraintEqualToAnchor(view.centerYAnchor), cog.trailingAnchor.constraintEqualToAnchorConstant(view.trailingAnchor, -(EDGE + 8)),
      ] as any);
      list.view.addSubview(view);
      this._foot = { view, hair, button, face, words, data: foot };
    }
    const { view, hair, button, face, words } = this._foot;
    this._foot.data = foot;
    view.backgroundColor = look.side ? ui(look.side) : UIColor.clearColor;
    hair.backgroundColor = look.hair ? ui(look.hair) : UIColor.separatorColor;
    face.text = foot.initials;
    face.backgroundColor = ui(foot.face);
    face.textColor = ui(foot.word);
    const small = UIFont.systemFontOfSizeWeight(10, UIFontWeightSemibold), size = UIFont.preferredFontForTextStyle(UIFontTextStyleBody).pointSize;
    face.font = (look.font && UIFont.fontWithNameSize(look.font, 10)) || small;
    words.text = foot.title;
    words.font = (look.font && UIFont.fontWithNameSize(look.font, size)) || UIFont.systemFontOfSize(size);
    button.accessibilityLabel = foot.label;
    this._placeFoot();
  }

  _placeFoot(): void {
    const list = this._list, foot = this._foot;
    if (!list) return;
    const { width, height } = list.view.bounds.size, below = foot ? FOOT : 0, cv = list.collectionView;
    if (foot) foot.view.frame = CGRectMake(0, height - FOOT, width, FOOT);
    if (this._look.hair) {
      // Under the window's buttons.
      const top = (this._topHair ??= UIView.new());
      if (!top.superview) list.view.addSubview(top);
      top.backgroundColor = ui(this._look.hair);
      top.frame = CGRectMake(0, list.view.safeAreaInsets.top, width, 1);
    }
    if (cv.contentInset.bottom !== below) cv.contentInset = { top: 0, left: 0, bottom: below, right: 0 };
  }

  /** One width, which the person cannot drag. */
  setWidth(width: number): void {
    const outer = this._outer;
    if (outer) outer.minimumPrimaryColumnWidth = outer.preferredPrimaryColumnWidth = outer.maximumPrimaryColumnWidth = width;
  }

  setRows(rows: SidebarRow[], closed?: readonly string[]): void {
    const shape = (all: readonly SidebarRow[]) => all.map((r) => [r.id, r.starts, r.children?.map((c) => c.id)]);
    const same = JSON.stringify(shape(rows)) === JSON.stringify(shape(this._rows));
    this._rows = rows;
    this._byId = new Map(rows.flatMap((r) => [r, ...(r.children ?? [])]).map((r) => [r.id, r]));
    this._under = new Map(rows.flatMap((r) => (r.children ?? []).map((c): [string, string] => [c.id, r.id])));
    if (same) return this._redraw();
    if (closed) this._closed = new Set(closed);
    this._visit = '';
    this._goIn(this._under.get(this._current) ?? '', false);
    const snap = NSDiffableDataSourceSectionSnapshot.new<string>();
    for (const row of rows) {
      snap.appendItems([row.id]);
      if (!row.children?.length) continue;
      snap.appendItemsIntoParentItem(row.children.map((c) => c.id), row.id);
      if (!this._closed.has(row.id)) snap.expandItems([row.id]);
    }
    this._source!.applySnapshotToSectionAnimatingDifferences(snap, SECTION, false);
    this._mark(false);
  }

  setCurrent(id: string): void {
    const moved = id !== this._current;
    this._current = id;
    if (moved) this._goIn(this._under.get(id) ?? '');
    this._mark(true);
  }

  get focused(): boolean {
    const cv = this._list?.collectionView;
    if (!cv?.window) return false;
    const item = UIFocusSystem.focusSystemForEnvironment(cv)?.focusedItem as any;
    return item instanceof UIView && item.isDescendantOfView(cv);
  }

  _drawRow(cell: UICollectionViewListCell, id: string): void {
    const row = this._byId.get(id);
    if (!row) return;
    const content = cell.defaultContentConfiguration();
    content.text = row.title;
    if (row.symbol) content.image = symbolImage(row.symbol)!;
    const font = this._look.font && UIFont.fontWithNameSize(this._look.font, content.textProperties.font.pointSize);
    if (font) content.textProperties.font = font;
    const under = this._under.has(id), { mark } = this._look, open = !!mark && (id === this._current || !!row.children?.some((c) => c.id === this._current));
    content.imageProperties.reservedLayoutSize = CGSizeMake(ICON, 0);
    content.imageToTextPadding = ICON_GAP;
    const m = content.directionalLayoutMargins;
    // An app's own drawing is taller than the words, where a symbol sits on their line: less room around it keeps every row one height.
    const own = content.image && !content.image.symbolImage ? Math.max(0, (content.image.size.height - 16) / 2) : 0, pad = PAD - own;
    content.directionalLayoutMargins = { top: pad + (row.starts ? GROUP_GAP * 2 : 0), leading: 8 + (under ? ICON + ICON_GAP : 0), bottom: pad, trailing: m.trailing };
    if (mark) {
      content.textProperties.color = open ? ui(mark) : UIColor.labelColor;
      content.imageProperties.tintColor = open ? ui(mark) : UIColor.labelColor;
      const plain = UIBackgroundConfiguration.clearConfiguration();
      cell.backgroundConfiguration = plain;
    }
    cell.contentConfiguration = content;
    cell.indentationWidth = 0; // the outline's own step would come on top of the margin above
    const extras: UICellAccessory[] = [];
    if (row.badge && this._look.badge) {
      const count = UILabel.new();
      count.text = String(row.badge);
      count.font = UIFont.monospacedDigitSystemFontOfSizeWeight(11, UIFontWeightSemibold);
      count.textAlignment = NSTextAlignment.Center;
      count.textColor = UIColor.whiteColor;
      count.backgroundColor = ui(this._look.badge);
      count.layer.cornerRadius = 9;
      count.clipsToBounds = true;
      count.frame = CGRectMake(0, 0, Math.max(18, Math.ceil(count.intrinsicContentSize.width) + 10), 18);
      const place = UICellAccessoryCustomView.alloc().initWithCustomViewPlacement(count, UICellAccessoryPlacement.Trailing);
      place.maintainsFixedSize = true;
      extras.push(place);
    } else if (row.badge) extras.push(UICellAccessoryLabel.alloc().initWithText(String(row.badge)));
    if (row.children?.length) {
      // Apple's own arrow is before the icon, which pushes that icon out of line with the others.
      const shut = this._closed.has(id), owner = new WeakRef(this), look = UIButtonConfiguration.plainButtonConfiguration();
      look.image = symbolImage(shut ? 'chevron.right' : 'chevron.down')!;
      look.preferredSymbolConfigurationForImage = UIImageSymbolConfiguration.configurationWithPointSizeWeight(9, UIImageSymbolWeight.Semibold);
      look.baseForegroundColor = UIColor.secondaryLabelColor;
      const low = row.starts ? GROUP_GAP * 2 : 0; // level with the words, which are under the gap
      const arrow = UIButton.buttonWithConfigurationPrimaryAction(look, UIAction.actionWithHandler(() => owner.deref()?._turn(id)));
      arrow.frame = CGRectMake(0, low, 24, 24);
      const holder = UIView.alloc().initWithFrame(CGRectMake(0, 0, 24, 24 + low));
      holder.addSubview(arrow);
      arrow.accessibilityLabel = `${shut ? 'Show' : 'Hide'} what is in ${row.title}`;
      const place = UICellAccessoryCustomView.alloc().initWithCustomViewPlacement(holder, UICellAccessoryPlacement.Trailing);
      place.reservedLayoutWidth = 24;
      place.maintainsFixedSize = true;
      extras.push(place);
    }
    cell.accessories = extras as any;
    cell.accessibilityLabel = row.badge ? `${row.title}, ${row.badge} new` : row.title;
  }

  private _redraw(): void {
    // Drawn by hand: UIKit throws when a list with a diffable source is asked to redraw rows, and that stops the page too.
    // Rows out of sight are drawn as they come in.
    const list = this._list?.collectionView, paths = list?.indexPathsForVisibleItems;
    for (let i = 0; i < (paths?.count ?? 0); i++) {
      const path = paths!.objectAtIndex(i), cell = list!.cellForItemAtIndexPath(path), id = this._source!.itemIdentifierForIndexPath(path);
      if (cell && id) this._drawRow(cell as UICollectionViewListCell, id);
    }
  }

  /** The person opened or closed a row. */
  _opened(id: string, open: boolean): void {
    if (this._visit === id) this._visit = '';
    if (open) this._closed.delete(id); else this._closed.add(id);
    this.notify({ eventName: AppleSidebar.closedChangeEvent, object: this, closed: [...this._closed, ...(this._visit ? [this._visit] : [])] });
    setTimeout(() => this._mark(true), 0); // once the rows have their new places
  }

  private _idAt(path: NSIndexPath): string { return String(this._source?.itemIdentifierForIndexPath(path) ?? ''); }

  _shouldSelect(path: NSIndexPath): boolean {
    const id = this._idAt(path), row = this._byId.get(id);
    if (!row?.children?.length) return true;
    // A row with rows under it is not a page. The arrow keys pass over it while one of its own is open.
    const opens = rowToOpen(this._rows, id, this._current);
    if (opens) this._goIn(id);
    else if (this._closed.has(id)) this._expand(id);
    if (opens) this.notify({ eventName: AppleSidebar.rowTapEvent, object: this, id: opens });
    return false;
  }

  _selected(path: NSIndexPath): void {
    const id = this._idAt(path);
    this._placeScale(true);
    this.notify({ eventName: AppleSidebar.rowTapEvent, object: this, id });
  }

  private _expand(id: string, open = true): void {
    const snap = this._source!.snapshotForSection(SECTION);
    if (open) snap.expandItems([id]); else snap.collapseItems([id]);
    this._source!.applySnapshotToSectionAnimatingDifferences(snap, SECTION, !reduceMotion());
    this._opened(id, open);
  }

  /** Opens the row the page is under, and closes the one before it again if it was closed before the visit. */
  private _goIn(id: string, show = true): void {
    const left = this._visit === id ? '' : this._visit, enter = this._closed.has(id) ? id : '';
    if (left) { this._closed.add(left); this._visit = ''; }
    if (enter) { this._closed.delete(enter); this._visit = enter; }
    if (!show || (!left && !enter)) return;
    const snap = this._source!.snapshotForSection(SECTION);
    if (left) snap.collapseItems([left]);
    if (enter) snap.expandItems([enter]);
    this._source!.applySnapshotToSectionAnimatingDifferences(snap, SECTION, !reduceMotion());
    setTimeout(() => this._mark(true), 0); // once the rows have their new places
  }

  /** The arrow alone opens and closes; the row goes there. */
  _turn(id: string): void { this._expand(id, this._closed.has(id)); }

  /** Selects the row of the open page. */
  private _mark(glide: boolean): void {
    const cv = this._list?.collectionView, id = markedRow(this._rows, this._current, this._closed);
    if (!cv) return;
    const path = id ? this._source!.indexPathForItemIdentifier(id) : null;
    cv.selectItemAtIndexPathAnimatedScrollPosition(path as any, false, UICollectionViewScrollPosition.None);
    if (path && cv.window) cv.scrollToItemAtIndexPathAtScrollPositionAnimated(path, UICollectionViewScrollPosition.None, false);
    this._redraw();
    this._placeScale(glide);
  }

  _placeScale(glide: boolean): void {
    const cv = this._list?.collectionView, scale = this._scale;
    if (!cv || !scale) return;
    scale.reach(Math.max(cv.contentSize.height, 1));
    const path = cv.indexPathsForSelectedItems?.firstObject as NSIndexPath | undefined;
    const at = path && cv.layoutAttributesForItemAtIndexPath(path);
    const low = path && this._byId.get(this._idAt(path))?.starts ? GROUP_GAP : 0;
    scale.point(at ? at.center.y + low : null, glide);
    this._placeHairs();
  }

  /** The lines between groups lie in the list, so they scroll with the rows. */
  private _placeHairs(): void {
    const cv = this._list!.collectionView, starts = this._rows.filter((r) => r.starts);
    while (this._hairs.length < starts.length) {
      const hair = UIView.new();
      hair.userInteractionEnabled = false;
      cv.addSubview(hair);
      this._hairs.push(hair);
    }
    this._hairs.forEach((hair, i) => {
      const path = starts[i] && this._source!.indexPathForItemIdentifier(starts[i].id), at = path && cv.layoutAttributesForItemAtIndexPath(path);
      hair.hidden = !at;
      if (!at) return;
      hair.backgroundColor = this._look.hair ? ui(this._look.hair) : UIColor.separatorColor;
      hair.frame = CGRectMake(0, at.frame.origin.y + GROUP_GAP, cv.bounds.size.width, 1);
    });
  }

  // ---- the bar ----
  setBar(bar: SidebarBar): void {
    const nav = this._nav, item = this._host?.navigationItem;
    if (!nav || !item) return;
    const { search, navigation, ...config } = bar;
    applyNavigationItem(nav, item, { titleDisplay: 'inline', ...config }, this._cache, { validation: 'off', seen: this._seen });
    item.hidesBackButton = navigation !== 'back';
    this._setSearch(item, search ?? null);
    this._backShown = navigation === 'back';
    this._fitHead();
    if (nav.navigationBarHidden !== !!bar.barHidden) nav.setNavigationBarHiddenAnimated(!!bar.barHidden, false);
  }

  private _setSearch(item: UINavigationItem, search: SidebarBar['search']): void {
    if (!search) {
      if (this._search) {
        // Before the field goes: emptying it afterwards would search the next page.
        this._search.updater.changed = null;
        item.searchController = null;
        this._search = null;
      }
      return;
    }
    if (!this._search) {
      const controller = UISearchController.alloc().initWithSearchResultsController(null);
      controller.obscuresBackgroundDuringPresentation = false;
      controller.hidesNavigationBarDuringPresentation = false;
      const updater = SearchUpdater.new() as SearchUpdater;
      this._search = { controller, updater };
    }
    const { controller, updater } = this._search;
    controller.searchBar.placeholder = search.hint;
    if (String(controller.searchBar.text ?? '') !== search.text) {
      updater.changed = null;
      controller.searchBar.text = search.text;
    }
    updater.changed = search.changed;
    if (!controller.searchResultsUpdater) controller.searchResultsUpdater = updater;
    if (item.searchController !== controller) {
      item.preferredSearchBarPlacement = 1; // integrated: in the bar, after its buttons
      item.hidesSearchBarWhenScrolling = false;
      item.searchController = controller;
    }
  }

  focusSearch(): void { this._search?.controller.searchBar.searchTextField.becomeFirstResponder(); }

  setShown(shown: boolean): void {
    const mode = shown ? UISplitViewControllerDisplayMode.OneBesideSecondary : UISplitViewControllerDisplayMode.SecondaryOnly;
    if (this._outer && this._outer.preferredDisplayMode !== mode) this._outer.preferredDisplayMode = mode;
  }

  toggle(): void {
    const outer = this._outer;
    if (!outer) return;
    const hidden = outer.displayMode === UISplitViewControllerDisplayMode.SecondaryOnly;
    const go = () => { if (hidden) outer.showColumn(PRIMARY as any); else outer.hideColumn(PRIMARY as any); };
    if (reduceMotion()) UIView.performWithoutAnimation(go); else go();
  }
}
