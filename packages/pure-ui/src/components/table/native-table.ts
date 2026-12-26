import { ApplicationSettings, Color, View } from '@nativescript/core';
import { carriedItem } from '../../directives/carry.directive';
import { fitColumns, nextSort, parseSort, sortRows, writeSort, type TableColumn, type TableGroup, type TableRow, type TableSort } from './table-logic';

/** `accent`, `onAccent` and a [text, fill] pair per row tone, as hex: the app's theme. */
export interface TableColors {
  accent: string;
  onAccent: string;
  /** Behind the rows. The system's own when left out. */
  ground?: string;
  tones: Record<string, [string, string]>;
}

const ROW = 28, HEADER = 26, PAD = 12, GAP = 8;
const color = (hex: string) => new Color(hex).ios as UIColor;
const font = (size = 13) => UIFont.systemFontOfSize(size);
const digits = () => UIFont.monospacedDigitSystemFontOfSizeWeight(13, UIFontWeightRegular);

function label(text: string, frame: CGRect, tint: UIColor, right = false): UILabel {
  const l = UILabel.alloc().initWithFrame(frame);
  l.text = text;
  l.textColor = tint;
  l.font = right ? digits() : font();
  l.textAlignment = right ? NSTextAlignment.Right : NSTextAlignment.Left;
  l.lineBreakMode = NSLineBreakMode.ByTruncatingTail;
  return l;
}

function button(title: string, frame: CGRect, run: () => void): UIButton {
  const b = UIButton.buttonWithTypePrimaryAction(UIButtonType.Custom, UIAction.actionWithTitleImageIdentifierHandler('', null as any, null as any, run));
  (b as any).preferredBehavioralStyle = 1; // pad: the Mac's own push button would replace this look
  b.frame = frame;
  b.setTitleForState(title, UIControlState.Normal);
  return b;
}

@NativeClass()
class TableSource extends NSObject implements UITableViewDataSource, UITableViewDelegate, UITableViewDragDelegate {
  static ObjCProtocols = [UITableViewDataSource, UITableViewDelegate, UITableViewDragDelegate];
  owner: WeakRef<NativeTable>;

  numberOfSectionsInTableView(): number { return this.owner.deref()?.shown.length ?? 0; }
  tableViewNumberOfRowsInSection(_: UITableView, section: number): number { return this.owner.deref()?.shown[section]?.rows.length ?? 0; }
  tableViewHeightForHeaderInSection(_: UITableView, section: number): number { return this.owner.deref()?.shown[section]?.title ? 24 : 0; }
  tableViewViewForHeaderInSection(table: UITableView, section: number): UIView {
    const title = this.owner.deref()?.shown[section]?.title;
    if (!title) return null as any;
    const view = UIView.alloc().initWithFrame(CGRectMake(0, 0, table.bounds.size.width, 24));
    view.backgroundColor = this.owner.deref()!.ground;
    const text = label(title, CGRectMake(PAD, 4, table.bounds.size.width - PAD * 2, 18), UIColor.secondaryLabelColor);
    text.font = UIFont.boldSystemFontOfSize(12);
    text.accessibilityTraits = UIAccessibilityTraitHeader;
    view.addSubview(text);
    return view;
  }
  tableViewCellForRowAtIndexPath(table: UITableView, path: NSIndexPath): UITableViewCell {
    return this.owner.deref()!.cell(table, path);
  }
  tableViewItemsForBeginningDragSessionAtIndexPath(_: UITableView, _session: UIDragSession, path: NSIndexPath): NSArray<UIDragItem> {
    const row = this.owner.deref()?.shown[path.section]?.rows[path.row];
    if (row?.carry) return NSArray.arrayWithArray([carriedItem(row.id)] as any);
    const file = row?.drag?.();
    const url = file && NSURL.fileURLWithPath(file);
    const item = url && NSItemProvider.alloc().initWithContentsOfURL(url);
    if (url && item) item.suggestedName = url.URLByDeletingPathExtension.lastPathComponent;
    return NSArray.arrayWithArray((item ? [UIDragItem.alloc().initWithItemProvider(item)] : []) as any);
  }
  tableViewDidSelectRowAtIndexPath(_: UITableView, path: NSIndexPath): void { this.owner.deref()?.picked(path); }
  tableViewContextMenuConfigurationForRowAtIndexPathPoint(_: UITableView, path: NSIndexPath): UIContextMenuConfiguration {
    const actions = this.owner.deref()?.shown[path.section]?.rows[path.row]?.actions;
    if (!actions?.length) return null as any;
    return UIContextMenuConfiguration.configurationWithIdentifierPreviewProviderActionProvider(null as any, null as any, () =>
      UIMenu.menuWithChildren(actions.map((a) => {
        const item = UIAction.actionWithTitleImageIdentifierHandler(a.title, null as any, null as any, () => a.run());
        if (a.destructive) item.attributes = UIMenuElementAttributes.Destructive;
        return item;
      }) as any));
  }
}

@NativeClass()
class HoverTarget extends NSObject {
  static ObjCExposedMethods = {
    hover: { returns: interop.types.void, params: [UIHoverGestureRecognizer] },
    tapped: { returns: interop.types.void, params: [UITapGestureRecognizer] },
  };
  owner: WeakRef<NativeTable>;
  hover(g: UIHoverGestureRecognizer): void { this.owner.deref()?.hover(g); }
  tapped(g: UITapGestureRecognizer): void { this.owner.deref()?.tapped(g); }
}

/** The header row over a UITableView. */
@NativeClass()
class TableContainer extends UIView {
  owner: WeakRef<NativeTable>;
  layoutSubviews(): void {
    super.layoutSubviews();
    this.owner.deref()?.place();
  }
  didMoveToWindow(): void {
    super.didMoveToWindow();
    this.owner.deref()?.arrived();
  }
  traitCollectionDidChange(previous: UITraitCollection): void {
    super.traitCollectionDidChange(previous);
    // Another window came forward, or back: the selection turns grey or blue again.
    if (previous && (previous as any).activeAppearance !== (this.traitCollection as any).activeAppearance) this.owner.deref()?.reload();
  }
}

/**
 * A desktop table: column headers that sort, 28 pt rows, one line each. Events: `select` (a click or `move`),
 * `open` (a double click), `toggle` (a done box), `step` (minus or plus), each with `id`.
 */
export class NativeTable extends View {
  static selectEvent = 'select';
  static openEvent = 'open';
  static toggleEvent = 'toggle';
  static stepEvent = 'step';

  private columns: readonly TableColumn[] = [];
  private groups: readonly TableGroup[] = [];
  private selected = '';
  private colors: TableColors = { accent: '#007aff', onAccent: '#ffffff', tones: {} };
  private remember = '';
  private sort: TableSort | null = null;
  shown: TableGroup[] = [];
  private fitted: ReturnType<typeof fitColumns> = [];
  private table?: UITableView;
  private header?: UIView;
  private source?: TableSource;
  private hoverTarget?: HoverTarget;
  private hovered = '';
  private drawnAt = 0;
  private inset = 0;

  createNativeView(): UIView {
    const owner = new WeakRef(this);
    const root = TableContainer.new() as TableContainer;
    root.owner = owner;
    const table = UITableView.alloc().initWithFrameStyle(CGRectZero, UITableViewStyle.Plain);
    this.source = TableSource.new() as TableSource;
    this.source.owner = owner;
    table.dataSource = this.source;
    table.delegate = this.source;
    table.dragDelegate = this.source;
    table.dragInteractionEnabled = true;
    table.rowHeight = ROW;
    table.estimatedRowHeight = 0;
    table.sectionHeaderTopPadding = 0;
    // Not UIKit's focus system: it crashes when a row takes focus while the table rebuilds. The app's Up and Down
    // commands call `NativeTable.front?.move()` instead.
    table.allowsFocus = false;
    table.separatorStyle = UITableViewCellSeparatorStyle.None;
    table.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentBehavior.Never;
    this.hoverTarget = HoverTarget.new() as HoverTarget;
    this.hoverTarget.owner = owner;
    table.addGestureRecognizer(UIHoverGestureRecognizer.alloc().initWithTargetAction(this.hoverTarget, 'hover'));
    // Clicks are counted here: without the focus system a Mac runs the delegate's primary action on a single click,
    // and without a primary action it may not select at all.
    for (const taps of [1, 2]) {
      const click = UITapGestureRecognizer.alloc().initWithTargetAction(this.hoverTarget, 'tapped');
      click.numberOfTapsRequired = taps;
      click.cancelsTouchesInView = false;
      click.delaysTouchesEnded = false;
      table.addGestureRecognizer(click);
    }
    this.header = UIView.new();
    this.table = table;
    root.backgroundColor = UIColor.systemBackgroundColor;
    root.addSubview(this.header);
    root.addSubview(table);
    return root;
  }

  get ground(): UIColor { return this.colors.ground ? color(this.colors.ground) : UIColor.systemBackgroundColor; }

  show(columns: readonly TableColumn[], groups: readonly TableGroup[], selected: string, colors: TableColors, id: string): void {
    if (id !== this.remember) {
      this.remember = id;
      this.sort = parseSort(ApplicationSettings.getString(`table.${id}.sort`, ''));
    }
    const moved = selected !== this.selected;
    const same = columns === this.columns && groups === this.groups && colors === this.colors;
    Object.assign(this, { columns, groups, selected, colors });
    (this.nativeViewProtected as UIView).backgroundColor = this.table!.backgroundColor = this.ground;
    // Only the marked row changed: reloading would take the keyboard's place in the list away.
    if (same) this.repaint();
    else {
      this.drawnAt = 0;
      this.arrange();
      this.place();
    }
    if (moved) this.reveal();
    if (NativeTable.front === this) NativeTable.marked?.();
  }

  private arrange(): void {
    this.shown = this.groups.map((g) => ({ title: g.title, rows: sortRows(g.rows, this.sort) })).filter((g) => g.rows.length);
  }

  place(): void {
    const root = this.nativeViewProtected as UIView | undefined;
    if (!root || !this.table || !this.header) return;
    const { width, height } = root.bounds.size, top = root.safeAreaInsets.top;
    this.header.frame = CGRectMake(0, top, width, HEADER);
    this.table.frame = CGRectMake(0, top + HEADER, width, Math.max(0, height - top - HEADER));
    if (width === this.drawnAt || !width) return;
    this.drawnAt = width;
    // The Mac insets a table's rows; the header starts where they do.
    this.table.reloadData();
    this.inset = this.shown.length ? this.table.rectForRowAtIndexPath(NSIndexPath.indexPathForRowInSection(0, 0)).origin.x : this.inset;
    this.fitted = fitColumns(this.columns, width - this.inset * 2 - PAD * 2 - GAP * Math.max(0, this.columns.length - 1));
    this.drawHeader();
    this.reload();
  }

  private drawHeader(): void {
    const header = this.header!;
    header.subviews.enumerateObjectsUsingBlock((v: UIView) => v.removeFromSuperview());
    let x = this.inset + PAD;
    for (const { column, width } of this.fitted) {
      const on = this.sort?.key === column.key;
      const b = button(column.title + (on ? (this.sort!.down ? ' ↓' : ' ↑') : ''), CGRectMake(x, 0, width, HEADER), () => this.sortBy(column.key));
      b.titleLabel.font = on ? UIFont.boldSystemFontOfSize(11) : font(11);
      b.setTitleColorForState(on ? UIColor.labelColor : UIColor.secondaryLabelColor, UIControlState.Normal);
      b.contentHorizontalAlignment = column.align === 'right' ? UIControlContentHorizontalAlignment.Right : UIControlContentHorizontalAlignment.Left;
      b.enabled = column.sort !== false;
      b.accessibilityLabel = `${column.title}, column header${on ? (this.sort!.down ? ', sorted descending' : ', sorted ascending') : ''}`;
      header.addSubview(b);
      x += width + GAP;
    }
    const line = UIView.alloc().initWithFrame(CGRectMake(0, HEADER - 0.5, this.drawnAt, 0.5));
    line.backgroundColor = UIColor.separatorColor;
    header.addSubview(line);
  }

  private sortBy(key: string): void {
    this.sort = nextSort(this.sort, key);
    ApplicationSettings.setString(`table.${this.remember}.sort`, writeSort(this.sort));
    this.arrange();
    this.drawHeader();
    this.reload();
  }

  reload(): void {
    this.table?.reloadData();
    this.mark();
  }

  /** The table's own selection, so the arrows start from the marked row. */
  private mark(): void {
    const path = this.pathOf(this.selected);
    if (path) this.table?.selectRowAtIndexPathAnimatedScrollPosition(path, false, UITableViewScrollPosition.None);
  }

  private repaint(): void {
    this.table?.indexPathsForVisibleRows?.enumerateObjectsUsingBlock((p: NSIndexPath) => {
      const cell = this.table!.cellForRowAtIndexPath(p);
      if (cell) this.draw(cell, p);
    });
  }

  cell(table: UITableView, path: NSIndexPath): UITableViewCell {
    const cell = table.dequeueReusableCellWithIdentifier('row') ?? UITableViewCell.alloc().initWithStyleReuseIdentifier(UITableViewCellStyle.Default, 'row');
    this.draw(cell, path);
    return cell;
  }

  private draw(cell: UITableViewCell, path: NSIndexPath): void {
    const row = this.shown[path.section].rows[path.row];
    cell.selectionStyle = UITableViewCellSelectionStyle.None;
    cell.contentView.subviews.enumerateObjectsUsingBlock((v: UIView) => v.removeFromSuperview());
    const on = row.id === this.selected;
    const active = (this.nativeViewProtected as UIView).traitCollection['activeAppearance'] !== 0;
    const strong = on && active;
    this.fill(cell, row, path.row);
    const text = strong ? color(this.colors.onAccent) : UIColor.labelColor;
    let x = PAD;
    for (const { column, width } of this.fitted) {
      const value = row.cells[column.key] ?? '', frame = CGRectMake(x, 0, width, ROW);
      if (column.kind === 'check') {
        const done = value === 'true';
        const box = button(done ? '✓' : '', CGRectMake(x, (ROW - 16) / 2, 16, 16), () => this.send(NativeTable.toggleEvent, row.id));
        box.layer.cornerRadius = 8;
        box.layer.borderWidth = done ? 0 : 1.5;
        box.layer.borderColor = (strong ? color(this.colors.onAccent) : UIColor.systemGrayColor).CGColor;
        box.backgroundColor = done ? (strong ? color(this.colors.onAccent) : color(this.colors.accent)) : UIColor.clearColor;
        box.setTitleColorForState(strong ? color(this.colors.accent) : color(this.colors.onAccent), UIControlState.Normal);
        box.titleLabel.font = UIFont.boldSystemFontOfSize(11);
        box.accessibilityLabel = `Done, ${done ? 'checked' : 'not checked'}`;
        cell.contentView.addSubview(box);
      } else if (column.kind === 'stepper') {
        cell.contentView.addSubview(label(value, CGRectMake(x + 24, 0, width - 48, ROW), text, true));
        for (const [title, by, at] of [['−', -1, x], ['+', 1, x + width - 20]] as const) {
          const b = button(title, CGRectMake(at, 4, 20, 20), () => this.send(NativeTable.stepEvent, row.id, by));
          b.setTitleColorForState(text, UIControlState.Normal);
          b.layer.cornerRadius = 5;
          b.layer.borderWidth = 0.5;
          b.layer.borderColor = UIColor.separatorColor.CGColor;
          b.accessibilityLabel = by < 0 ? 'One fewer' : 'One more';
          cell.contentView.addSubview(b);
        }
      } else if (column.kind === 'tag' && value) {
        const [fg, bg] = this.colors.tones[row.tone ?? ''] ?? this.colors.tones[''] ?? ['#000000', '#eeeeee'];
        const pill = label(value, CGRectZero, color(fg));
        pill.font = UIFont.boldSystemFontOfSize(11);
        pill.textAlignment = NSTextAlignment.Center;
        pill.frame = CGRectMake(x, 5, Math.min(width, Math.ceil(pill.intrinsicContentSize.width) + 14), 18);
        // The layer's own fill: a label's background can be drawn square on a Mac.
        pill.layer.backgroundColor = color(bg).CGColor;
        pill.layer.cornerRadius = 9;
        cell.contentView.addSubview(pill);
      } else cell.contentView.addSubview(label(value, frame, text, column.align === 'right'));
      x += width + GAP;
    }
    const controls = this.fitted.some((f) => f.column.kind === 'check' || f.column.kind === 'stepper');
    cell.isAccessibilityElement = !controls;
    cell.accessibilityLabel = this.columns.filter((c) => c.kind !== 'check' && row.cells[c.key]).map((c) => `${c.title} ${row.cells[c.key]}`).join(', ');
    cell.accessibilityTraits = UIAccessibilityTraitButton | (on ? UIAccessibilityTraitSelected : 0);
  }

  private fill(cell: UITableViewCell, row: TableRow, index: number): void {
    const active = (this.nativeViewProtected as UIView).traitCollection['activeAppearance'] !== 0;
    cell.backgroundColor = row.id === this.selected ? (active ? color(this.colors.accent) : UIColor.systemGray4Color)
      : row.id === this.hovered ? UIColor.tertiarySystemFillColor
        : index % 2 ? UIColor.quaternarySystemFillColor.colorWithAlphaComponent(0.04) : this.ground;
  }

  hover(g: UIHoverGestureRecognizer): void {
    const table = this.table!;
    const path = g.state === UIGestureRecognizerState.Ended || g.state === UIGestureRecognizerState.Cancelled ? null : table.indexPathForRowAtPoint(g.locationInView(table));
    const id = path ? this.shown[path.section]?.rows[path.row]?.id ?? '' : '';
    if (id === this.hovered) return;
    const before = this.pathOf(this.hovered);
    this.hovered = id;
    for (const p of [before, path]) {
      const cell = p && table.cellForRowAtIndexPath(p);
      if (cell) this.fill(cell, this.shown[p!.section].rows[p!.row], p!.row);
    }
  }

  private pathOf(id: string): NSIndexPath | null {
    for (let s = 0; s < this.shown.length; s++) {
      const r = this.shown[s].rows.findIndex((row) => row.id === id);
      if (r >= 0) return NSIndexPath.indexPathForRowInSection(r, s);
    }
    return null;
  }

  private reveal(): void {
    const path = this.pathOf(this.selected);
    if (path && this.drawnAt) this.table?.scrollToRowAtIndexPathAtScrollPositionAnimated(path, UITableViewScrollPosition.None, false);
  }

  private send(eventName: string, id: string, by?: number): void { this.notify({ eventName, object: this as any, id, by }); }

  /** The table on screen, the one the arrow keys move in. */
  static front: NativeTable | null = null;
  get current(): string { return this.selected; }

  arrived(): void {
    if ((this.nativeViewProtected as UIView | undefined)?.window) NativeTable.front = this;
    else if (NativeTable.front === this) NativeTable.front = null;
    NativeTable.marked?.();
  }

  /** Told when another row is marked, or what it offers may have changed. */
  static marked: (() => void) | null = null;
  /** What the marked row of the table on screen offers. */
  static offers(): NonNullable<TableRow['actions']> {
    const t = NativeTable.front;
    return t?.shown.flatMap((g) => g.rows).find((r) => r.id === t.selected)?.actions ?? [];
  }

  /** Marks the row `by` places on, as a click would. */
  move(by: number): void {
    const rows = this.shown.flatMap((g) => g.rows), at = rows.findIndex((r) => r.id === this.selected);
    const next = rows[at < 0 ? (by > 0 ? 0 : rows.length - 1) : at + by];
    if (!next) return;
    this.picked(this.pathOf(next.id)!);
    this.mark();
    this.reveal();
  }

  /** A click, or `move`. */
  picked(path: NSIndexPath): void {
    const id = this.shown[path.section]?.rows[path.row]?.id;
    if (!id || id === this.selected) return;
    this.selected = id;
    this.repaint();
    NativeTable.marked?.();
    this.send(NativeTable.selectEvent, id);
  }

  tapped(g: UITapGestureRecognizer): void {
    const path = this.table!.indexPathForRowAtPoint(g.locationInView(this.table!));
    if (!path) return;
    if (g.numberOfTapsRequired === 2) return this.opened(path);
    // A done box or a stepper has its own action.
    const hit = this.table!.hitTestWithEvent(g.locationInView(this.table!), null as any);
    if (hit instanceof UIButton) return;
    // A click on the marked row counts too: a narrow window shows its record only when asked.
    const id = this.shown[path.section]?.rows[path.row]?.id;
    if (id && id === this.selected) this.send(NativeTable.selectEvent, id);
    else this.picked(path);
    this.mark();
  }

  opened(path: NSIndexPath): void {
    const id = this.shown[path.section]?.rows[path.row]?.id;
    if (id) this.send(NativeTable.openEvent, id);
  }
}
