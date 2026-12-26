// UIBarButtonItem / group / menu factory with an id cache. Handlers capture only a WeakRef owner.
import type { AppleBarGroup, AppleBarItem, AppleBarMenu, AppleMenuItem } from '../common/types.ts';
import { planGroupSegments, resolvePriority } from '../common/plan.ts';
import type { AppleBarHead } from '../common/types.ts';
import { PageHead } from './page-head.ios';
import { has, makeBadge, priorityValue, sizedImage, symbolImage } from '../ios/api.ios';

// UIBarButtonSystemItem raw values (types-ios const enum, kept as literals for isolatedModules safety).
const SYSTEM_ITEM: Record<NonNullable<AppleBarItem['systemItem']>, number> = {
  done: 0, cancel: 1, edit: 2, add: 4, compose: 7, share: 9, search: 12, undo: 21, redo: 22, close: 24,
};
const STYLE_PLAIN = 0;
const STYLE_PROMINENT = 2; // UIBarButtonItemStyle.Prominent on iOS 26 (was Done before 26; value works on all)
const ATTR_DISABLED = 1;
const ATTR_DESTRUCTIVE = 2;
const STATE_OFF = 0;
const STATE_ON = 1;
const MENU_INLINE = 1;

export interface ToolbarEvents {
  itemTap(id: string, item: AppleBarItem, selected?: boolean): void;
  menuItemTap(id: string, menuOwnerId: string): void;
  navigationTap(kind: 'back' | 'close'): void;
}

/**
 * On a Mac a bar item's image ends the app ("Could not use object ... as NSImage") unless the app puts back the part of
 * UIKit that TNSWidgets replaces (this app: App_Resources/iOS/src/MacImages.m). So there items show their titles, and only
 * AppleSidebar's bar, which needs such an app, asks for images.
 */
const onMac = () => NSProcessInfo.processInfo.macCatalystApp;

interface Entry { barItem: UIBarButtonItem; shape: string }

export class BarItemCache {
  private entries = new Map<string, Entry>();
  private latest = new Map<string, AppleBarItem>();
  private navItems = new Map<string, UIBarButtonItem>();

  constructor(private events: WeakRef<ToolbarEvents>, private readonly images = !onMac()) {}

  private image(name: string | undefined): UIImage | null { return this.images ? symbolImage(name) : null; }

  private shape(item: AppleBarItem): string {
    return [item.systemItem ?? '', item.display ?? 'symbol', item.menu ? 'menu' : 'action'].join('|');
  }

  get(item: AppleBarItem, group: AppleBarGroup): UIBarButtonItem {
    this.latest.set(item.id, item);
    const shape = this.shape(item);
    let entry = this.entries.get(item.id);
    if (!entry || entry.shape !== shape) {
      entry && this.release(entry.barItem);
      entry = { barItem: this.create(item), shape };
      this.entries.set(item.id, entry);
    }
    this.update(entry.barItem, item, group);
    return entry.barItem;
  }

  private action(item: AppleBarItem, image: UIImage | null): UIAction {
    const id = item.id;
    return UIAction.actionWithTitleImageIdentifierHandler(item.title || id, image, id, () => {
      const cur = this.latest.get(id) ?? item;
      const sel = cur.toggles ? !cur.selected : undefined;
      if (cur.toggles) {
        const be = this.entries.get(id)?.barItem;
        if (be) be.selected = !!sel; // immediate feedback; the app re-sets `selected` (idempotent)
      }
      this.events.deref()?.itemTap(id, cur, sel);
    });
  }

  private create(item: AppleBarItem): UIBarButtonItem {
    const image = item.display === 'text' ? null : this.image(item.symbol);
    if (item.menu) {
      const menu = this.menu(item.id, item.menu);
      return !image
        ? UIBarButtonItem.alloc().initWithTitleMenu(item.title || item.id, menu)
        : UIBarButtonItem.alloc().initWithImageMenu(image, menu);
    }
    const act = this.action(item, image);
    if (item.systemItem) {
      return UIBarButtonItem.alloc().initWithBarButtonSystemItemPrimaryAction(SYSTEM_ITEM[item.systemItem] as any, act);
    }
    return UIBarButtonItem.alloc().initWithPrimaryAction(act);
  }

  private update(b: UIBarButtonItem, item: AppleBarItem, group: AppleBarGroup): void {
    if (!item.systemItem) {
      b.title = item.title || item.id;
      b.image = item.display === 'text' ? null : this.image(item.symbol);
      // Without glass around them, a button with a menu and one without get two sizes.
      if (item.plain && b.image) b.image = sizedImage(b.image, 15, item.menu ? 0 : 36); // a Mac's toolbar stretches a drawing to 36 when there is no glass and no menu
    }
    b.style = (item.prominent ? STYLE_PROMINENT : STYLE_PLAIN) as any;
    b.enabled = item.enabled !== false;
    if (has(b, 'setHidesSharedBackground:')) b.hidesSharedBackground = !!item.plain;
    if (has(b, 'setHidden:')) (b as any).hidden = !!item.hidden;
    if (item.toggles || item.selected != null) b.selected = !!item.selected;
    b.accessibilityLabel = item.accessibilityLabel ?? item.title ?? item.id;
    b.accessibilityHint = item.accessibilityHint ?? null;
    b.accessibilityValue = item.accessibilityValue ?? null;
    if (item.menu) b.menu = this.menu(item.id, item.menu);
    const p = priorityValue(resolvePriority(group, item));
    if (p !== undefined && has(b, 'setVisibilityPriority:')) (b as any).visibilityPriority = p;
    if (has(b, 'setBadge:')) (b as any).badge = makeBadge(item.badge);
  }

  private pageHead?: PageHead;
  head(head: AppleBarHead): UIBarButtonItem {
    this.pageHead ??= new PageHead();
    this.pageHead.update(head);
    return this.pageHead.item;
  }

  /** The most room the bar has for its header. */
  fitHead(room: number): void { this.pageHead?.fit(room); }

  navigation(kind: 'back' | 'close', title: string): UIBarButtonItem {
    let b = this.navItems.get(kind);
    const fire = () => this.events.deref()?.navigationTap(kind);
    if (!b) {
      if (kind === 'close') {
        b = UIBarButtonItem.alloc().initWithBarButtonSystemItemPrimaryAction(SYSTEM_ITEM.close as any, UIAction.actionWithTitleImageIdentifierHandler(title, null, '__nav_close', fire));
      } else {
        // chevron.backward mirrors automatically in RTL; symbol only, never a text "Back" (HIG)
        b = UIBarButtonItem.alloc().initWithPrimaryAction(UIAction.actionWithTitleImageIdentifierHandler(title, this.image('chevron.backward'), '__nav_back', fire));
        b.title = title;
        b.image = this.image('chevron.backward');
      }
      this.navItems.set(kind, b);
    }
    b.accessibilityLabel = title;
    return b;
  }

  menu(ownerId: string, menu: AppleBarMenu): UIMenu {
    return UIMenu.menuWithTitleChildren(menu.title ?? '', this.menuElements(ownerId, menu.items) as any);
  }

  menuElements(ownerId: string, items: AppleMenuItem[]): UIMenuElement[] {
    return items.map((m) => {
      if (m.children?.length) {
        return UIMenu.menuWithTitleChildren(m.title, this.menuElements(ownerId, m.children) as any);
      }
      const a = UIAction.actionWithTitleImageIdentifierHandler(m.title, this.image(m.symbol), m.id, () => {
        this.events.deref()?.menuItemTap(m.id, ownerId);
      });
      let attrs = 0;
      if (m.destructive) attrs |= ATTR_DESTRUCTIVE;
      if (m.disabled) attrs |= ATTR_DISABLED;
      a.attributes = attrs as any;
      a.state = (m.checked ? STATE_ON : STATE_OFF) as any;
      return a;
    });
  }

  /** Inline section for the system overflow menu. */
  overflowMenu(title: string | undefined, items: AppleMenuItem[]): UIMenu {
    return UIMenu.menuWithTitleImageIdentifierOptionsChildren(title ?? '', null, null, MENU_INLINE as any, this.menuElements('overflow', items) as any);
  }

  /** One UIBarButtonItemGroup per text/symbol segment, with the system fixed space between segments (iOS 26+). */
  groups(group: AppleBarGroup): UIBarButtonItemGroup[] {
    const segments = planGroupSegments(group);
    const out: UIBarButtonItemGroup[] = [];
    const canSpace = typeof (UIBarButtonItemGroup as any).groupWithFixedSpace === 'function';
    segments.forEach((seg, i) => {
      if (i > 0 && canSpace) out.push(UIBarButtonItemGroup.groupWithFixedSpace());
      const items = seg.items.map((it) => this.get(it, group));
      let rep: UIBarButtonItem | null = null;
      if (group.representative) {
        rep = UIBarButtonItem.alloc().init();
        rep.title = group.representative.title;
        rep.image = this.image(group.representative.symbol);
      }
      const g = UIBarButtonItemGroup.alloc().initWithBarButtonItemsRepresentativeItem(items as any, rep as any);
      if (group.alwaysAvailable != null) g.alwaysAvailable = !!group.alwaysAvailable;
      out.push(g);
    });
    return out;
  }

  /** Drop entries whose ids are no longer in use. */
  prune(liveIds: Set<string>): void {
    for (const [id, e] of this.entries) {
      if (!liveIds.has(id)) { this.release(e.barItem); this.entries.delete(id); this.latest.delete(id); }
    }
  }

  private release(b: UIBarButtonItem): void {
    try { b.primaryAction = null; b.menu = null; } catch (_) { /* already released */ }
  }

  clear(): void {
    for (const e of this.entries.values()) this.release(e.barItem);
    for (const b of this.navItems.values()) this.release(b);
    this.entries.clear();
    this.latest.clear();
    this.navItems.clear();
    this.pageHead = undefined;
  }
}
