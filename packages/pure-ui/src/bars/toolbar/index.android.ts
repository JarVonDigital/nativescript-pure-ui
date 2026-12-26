// Android fallback: a GridLayout with a title/button row above the content (plan F).
// iOS-only features (priority, compression, minimise, scroll edge, interface style) are ignored.
import { Button, Dialogs, GridLayout, ItemSpec, Label, StackLayout, View } from '@nativescript/core';
import type { AppleBarGroup, AppleBarItem, AppleMenuItem } from '../common/types.ts';
import { AppleBarTraits } from '../traits';
import { AppleToolbarBase, registerToolbarProperties } from './common';

export class AppleToolbar extends GridLayout {
  static itemTapEvent = 'itemTap';
  static menuItemTapEvent = 'menuItemTap';
  static navigationTapEvent = 'navigationTap';
  static traitsChangeEvent = 'traitsChange';
  readonly traits = new AppleBarTraits();
  readonly navigationController: any = undefined;
  readonly rootViewController: any = undefined;
  declare title: string;
  declare navigation: string;
  declare navigationTitle: string;
  declare leading: AppleBarGroup[];
  declare center: AppleBarGroup[];
  declare trailing: AppleBarGroup[];
  declare overflow: { title?: string; items: AppleMenuItem[] } | null;
  declare barHidden: boolean;

  private _row: StackLayout;
  private _dirty = false;

  constructor() {
    super();
    this.addRow(new ItemSpec(1, 'auto'));
    this.addRow(new ItemSpec(1, 'star'));
    this._row = new StackLayout();
    this._row.orientation = 'horizontal';
    GridLayout.setRow(this._row, 0);
    super.addChild(this._row);
  }

  addChild(child: View): void {
    if (child !== this._row) GridLayout.setRow(child, 1);
    super.addChild(child);
  }

  insertChild(child: View, atIndex: number): boolean {
    if (child !== this._row) GridLayout.setRow(child, 1);
    return super.insertChild(child, atIndex);
  }

  /** Mirrors the iOS API: the single content view. */
  get content(): View | null {
    let found: View | null = null;
    this.eachChildView((c) => { if (c !== this._row) { found = c; return false; } return true; });
    return found;
  }
  set content(v: View | null) {
    if (v) this.addChild(v);
  }

  _scheduleApply(): void {
    if (this._dirty) return;
    this._dirty = true;
    queueMicrotask(() => { this._dirty = false; this._rebuild(); });
  }

  private _rebuild(): void {
    const row = this._row;
    row.removeChildren();
    row.visibility = this.barHidden ? 'collapse' : 'visible';
    const fire = (it: AppleBarItem) =>
      this.notify({ eventName: AppleToolbar.itemTapEvent, object: this, id: it.id, item: it, selected: it.toggles ? !it.selected : undefined });
    if (this.navigation && this.navigation !== 'none') {
      const b = new Button();
      b.text = this.navigationTitle || (this.navigation === 'back' ? 'Back' : 'Close');
      b.on('tap', () => this.notify({ eventName: AppleToolbar.navigationTapEvent, object: this, kind: this.navigation }));
      row.addChild(b);
    }
    if (this.title) {
      const l = new Label();
      l.text = this.title;
      row.addChild(l);
    }
    const add = (gs: AppleBarGroup[]) => (gs ?? []).forEach((g) => g.items.filter((i) => !i.hidden).forEach((it) => {
      const b = new Button();
      b.text = it.title;
      b.isEnabled = it.enabled !== false;
      b.on('tap', () => (it.menu ? this._showMenu(it.id, it.menu.items) : fire(it)));
      row.addChild(b);
    }));
    add(this.leading); add(this.center); add(this.trailing);
    const ov = this.overflow;
    if (ov?.items?.length) {
      const b = new Button();
      b.text = 'More';
      b.on('tap', () => this._showMenu('overflow', ov.items));
      row.addChild(b);
    }
  }

  private _showMenu(ownerId: string, items: AppleMenuItem[]): void {
    Dialogs.action({ actions: items.map((i) => i.title), cancelButtonText: 'Cancel' }).then((choice) => {
      const hit = items.find((i) => i.title === choice);
      if (hit) this.notify({ eventName: AppleToolbar.menuItemTapEvent, object: this, id: hit.id, menuOwnerId: ownerId });
    });
  }

  setBarHidden(hidden: boolean, _animated = true): void { this.barHidden = hidden; }
}

// Share config helpers with the iOS base class (same property objects, same getConfig/applyConfig).
for (const name of ['getConfig', 'applyConfig']) {
  (AppleToolbar.prototype as any)[name] = (AppleToolbarBase.prototype as any)[name];
}
registerToolbarProperties(AppleToolbar as any);
