// The page header inside Apple's own bar: the place's name, a thin line, and its pages with a line under the open one.
import { Color } from '@nativescript/core';
import type { AppleBarHead } from '../common/types.ts';
import { MOVE } from '../../look/look.ts';
import { has, symbolImage } from '../ios/api.ios';

const HEIGHT = 44, NAME = 20, WORD = 14, PAD = 14, GAP = 4, LINE = 3, BESIDE = 20, ICON = 20;
const color = (css: string | undefined, other: UIColor): UIColor => (css ? new Color(css).ios : other);
const font = (name: string | undefined, size: number) => (name && UIFont.fontWithNameSize(name, size)) || UIFont.systemFontOfSizeWeight(size, UIFontWeightSemibold);

/** One per bar. It is kept while the page changes, so its line can slide from the page before. */
export class PageHead {
  readonly item: UIBarButtonItem;
  private readonly view = UIView.new();
  private readonly name = UILabel.new();
  private readonly hair = UIView.new();
  private readonly row = UIScrollView.new();
  private readonly line = UIView.new();
  private readonly width: NSLayoutConstraint;
  private readonly start: NSLayoutConstraint;
  private full = 1;
  private room = Infinity;
  private buttons: UIButton[] = [];
  private set = '';
  private opened: (id: string) => void = () => {};

  constructor() {
    const { view, name, hair, row, line } = this;
    [name, hair, row].forEach((v) => view.addSubview(v));
    row.addSubview(line);
    row.showsHorizontalScrollIndicator = false;
    // Bars leave a page's own top alone only when nothing in them answers a tap on the clock.
    row.scrollsToTop = false;
    name.accessibilityTraits = UIAccessibilityTraitHeader;
    view.translatesAutoresizingMaskIntoConstraints = false;
    view.heightAnchor.constraintEqualToConstant(HEIGHT).active = true;
    this.width = view.widthAnchor.constraintEqualToConstant(1);
    this.width.active = true;
    row.translatesAutoresizingMaskIntoConstraints = false;
    this.start = row.leadingAnchor.constraintEqualToAnchor(view.leadingAnchor);
    for (const c of [this.start, row.trailingAnchor.constraintEqualToAnchor(view.trailingAnchor), row.topAnchor.constraintEqualToAnchor(view.topAnchor), row.bottomAnchor.constraintEqualToAnchor(view.bottomAnchor)]) c.active = true;
    this.item = UIBarButtonItem.alloc().initWithCustomView(view);
    // Words, not a button: no glass around them.
    if (has(this.item, 'setHidesSharedBackground:')) this.item.hidesSharedBackground = true;
  }

  update(head: AppleBarHead): void {
    this.opened = head.opened;
    const set = JSON.stringify([head.name, head.pages, head.look, head.inset]), same = set === this.set;
    this.set = set;
    if (!same) this.build(head);
    const at = head.pages.findIndex((p) => p.id === head.current);
    const text = color(head.look?.text, UIColor.labelColor), muted = color(head.look?.muted, UIColor.secondaryLabelColor);
    this.buttons.forEach((b, i) => {
      b.tintColor = i === at ? text : muted;
      b.setTitleColorForState(b.tintColor, UIControlState.Normal);
      b.accessibilityTraits = UIAccessibilityTraitButton | (i === at ? UIAccessibilityTraitSelected : 0);
    });
    const open = this.buttons[at], line = this.line;
    line.hidden = !open;
    if (!open) return;
    const to = CGRectMake(open.frame.origin.x + PAD, HEIGHT - LINE, open.frame.size.width - PAD * 2, LINE);
    if (!same || UIAccessibilityIsReduceMotionEnabled() || !line.window) line.frame = to;
    else UIView.animateWithDurationDelayOptionsAnimationsCompletion(MOVE.fold, 0, UIViewAnimationOptions.CurveEaseInOut | UIViewAnimationOptions.BeginFromCurrentState, () => { line.frame = to; }, null as any);
    // Before the bar has given it its new width, a row that fits would scroll as if it did not.
    if (this.full <= this.room) this.row.contentOffset = CGPointZero;
    else this.row.scrollRectToVisibleAnimated(open.frame, same);
  }

  /** The most a bar has for it. The pages then scroll, as a bar puts what does not fit in a menu that cannot show it. */
  fit(room: number): void {
    this.room = room;
    const width = Math.min(this.full, Math.max(room, 1));
    if (this.width.constant !== width) this.width.constant = width;
  }

  private build({ name = '', pages, look, inset = 0 }: AppleBarHead): void {
    this.line.backgroundColor = color(look?.accent, this.view.tintColor);
    this.hair.backgroundColor = color(look?.line, UIColor.separatorColor);
    this.name.textColor = color(look?.text, UIColor.labelColor);
    this.name.text = name;
    this.name.font = font(look?.nameFont, NAME);
    const wide = Math.ceil(this.name.intrinsicContentSize.width);
    this.name.frame = CGRectMake(inset, 0, wide, HEIGHT);
    let x = inset + wide;
    this.hair.hidden = !name || !pages.length;
    if (!this.hair.hidden) {
      this.hair.frame = CGRectMake(x + BESIDE, (HEIGHT - 24) / 2, 1, 24);
      x += BESIDE + 1 + 2;
    }
    this.buttons.forEach((b) => b.removeFromSuperview());
    let end = 0;
    this.buttons = pages.map((p) => {
      const b = UIButton.buttonWithType(UIButtonType.Custom), icon = p.symbol ? symbolImage(p.symbol) : null;
      b.preferredBehavioralStyle = 1; // UIBehavioralStyle.Pad: the Mac's own redraws it as a push button
      b.accessibilityLabel = p.label;
      let w = HEIGHT;
      if (icon) {
        const drawn = UIGraphicsImageRenderer.alloc().initWithSize(CGSizeMake(ICON, ICON)).imageWithActions(() => icon.drawInRect(CGRectMake(0, 0, ICON, ICON)));
        b.setImageForState(drawn.imageWithRenderingMode(UIImageRenderingMode.AlwaysTemplate), UIControlState.Normal);
      } else {
        b.titleLabel.font = font(look?.font, WORD);
        b.setTitleForState(p.label, UIControlState.Normal);
        w = Math.max(HEIGHT, Math.ceil(b.titleLabel.intrinsicContentSize.width) + PAD * 2);
      }
      b.frame = CGRectMake(end, 0, w, HEIGHT);
      b.addActionForControlEvents(UIAction.actionWithHandler(() => this.opened(p.id)), UIControlEvents.PrimaryActionTriggered);
      this.row.addSubview(b);
      end += w + GAP;
      return b;
    });
    end = Math.max(0, end - GAP);
    this.start.constant = x;
    this.row.contentSize = CGSizeMake(end, HEIGHT);
    this.full = x + end;
    this.fit(this.room);
  }
}
