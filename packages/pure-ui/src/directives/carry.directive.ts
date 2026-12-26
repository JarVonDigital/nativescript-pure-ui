import { Directive, ElementRef, OnDestroy, OnInit, booleanAttribute, inject, input, output } from '@angular/core';
import type { View } from '@nativescript/core';

/** Where it was let go: `x` and `y` are the thing's own top left corner in the place, not the finger. */
export interface Carried { id: string; x: number; y: number }

/** Raised on the place's view with `held`. */
export const CARRIED = 'pureCarried';
/** Room for a title that stays at the top of a scrolled list. */
const HELD_TOP = 116;
const TYPE = 'com.jarvondigital.pure-ui.carried';

/** What is carried stays in this app: another app sees that something is held, and not what. */
export function carriedItem(id: string, at?: CGPoint): UIDragItem {
  const provider = NSItemProvider.new();
  provider.registerDataRepresentationForTypeIdentifierVisibilityLoadHandler(TYPE, NSItemProviderRepresentationVisibility.OwnProcess, (done) => {
    done(NSData.new(), null as any);
    return null as any;
  });
  const item = UIDragItem.alloc().initWithItemProvider(provider);
  item.localObject = JSON.stringify({ id, x: at?.x ?? 0, y: at?.y ?? 0 });
  return item;
}

function heldIn(session: UIDropSession): Carried | undefined {
  const items = session.localDragSession?.items;
  if (!items?.count || !session.hasItemsConformingToTypeIdentifiers([TYPE] as any)) return undefined;
  try { return JSON.parse(String(items.objectAtIndex(0).localObject)); } catch { return undefined; }
}

@NativeClass()
class CarryDelegate extends NSObject implements UIDragInteractionDelegate, UIDropInteractionDelegate {
  static ObjCProtocols = [UIDragInteractionDelegate, UIDropInteractionDelegate];
  owner?: WeakRef<CarryDirective>;
  place?: WeakRef<CarryToDirective>;

  dragInteractionItemsForBeginningSession(interaction: UIDragInteraction, session: UIDragSession): NSArray<UIDragItem> {
    const id = this.owner?.deref()?.pureCarry();
    return NSArray.arrayWithArray((id ? [carriedItem(id, session.locationInView(interaction.view))] : []) as any);
  }
  /**
   * Holding something near a list's edge scrolls it, and iOS counts the whole top inset as that edge. A list under a
   * tall picture would run away from the finger, so while something is held the inset is what it has scrolled to.
   */
  private list?: { view: UIScrollView; top: number; held: number };
  dragInteractionSessionWillBegin(interaction: UIDragInteraction): void {
    let v: UIView | null = interaction.view;
    while (v && !(v instanceof UIScrollView && v.contentInset.top > 0)) v = v.superview;
    if (!v) return;
    const view = v as UIScrollView, { top, left, bottom, right } = view.contentInset;
    const held = Math.min(top, Math.max(HELD_TOP, -view.contentOffset.y));
    this.list = { view, top, held };
    view.contentInset = { top: held, left, bottom, right };
  }
  dragInteractionSessionDidEndWithOperation(): void {
    const list = this.list;
    this.list = undefined;
    if (!list || list.view.contentInset.top !== list.held) return; // laid out again meanwhile
    const { left, bottom, right } = list.view.contentInset;
    list.view.contentInset = { top: list.top, left, bottom, right };
  }
  // Without this a drag on the Mac says "copy".
  dragInteractionSessionAllowsMoveOperation(): boolean { return true; }

  dropInteractionCanHandleSession(_i: UIDropInteraction, session: UIDropSession): boolean {
    return !!this.place?.deref()?.pureCarryTo() && !!heldIn(session);
  }
  dropInteractionSessionDidEnter(): void { this.place?.deref()?.mark(true); }
  dropInteractionSessionDidExit(): void { this.place?.deref()?.mark(false); }
  dropInteractionSessionDidEnd(): void { this.place?.deref()?.mark(false); }
  dropInteractionSessionDidUpdate(): UIDropProposal { return UIDropProposal.alloc().initWithDropOperation(UIDropOperation.Move); }
  dropInteractionPerformDrop(interaction: UIDropInteraction, session: UIDropSession): void {
    const held = heldIn(session), at = session.locationInView(interaction.view);
    if (held) this.place?.deref()?.took({ id: held.id, x: at.x - held.x, y: at.y - held.y });
  }
}

/** Follows the native view, which can be made again. */
@Directive()
abstract class Interacts implements OnInit, OnDestroy {
  protected readonly view = inject<ElementRef<View>>(ElementRef).nativeElement;
  protected on?: UIView;
  /** UIKit keeps only a weak hold on it. */
  protected readonly delegate = CarryDelegate.new() as CarryDelegate;
  protected abstract make(): UIInteraction;

  private readonly attach = () => {
    const native = this.view.nativeViewProtected as UIView | undefined;
    if (!native || native === this.on) return;
    this.on = native;
    native.userInteractionEnabled = true;
    native.addInteraction(this.make());
  };
  ngOnInit(): void { this.view.on('loaded', this.attach); if (this.view.isLoaded) this.attach(); }
  ngOnDestroy(): void { this.view.off('loaded', this.attach); }
}

/** Can be picked up: with a mouse by moving, with a finger by holding. The words say which one it is; '' cannot be. */
@Directive({ selector: '[pureCarry]', standalone: true })
export class CarryDirective extends Interacts {
  readonly pureCarry = input('');
  protected make(): UIInteraction {
    this.delegate.owner = new WeakRef(this);
    const drag = UIDragInteraction.alloc().initWithDelegate(this.delegate);
    drag.enabled = true; // off by default on an iPhone
    return drag;
  }
}

/** Takes what is carried here. */
@Directive({ selector: '[pureCarryTo]', standalone: true })
export class CarryToDirective extends Interacts {
  readonly pureCarryTo = input(true, { transform: booleanAttribute });
  readonly carried = output<Carried>();
  took(held: Carried): void { this.view.notify({ eventName: CARRIED, object: this.view, held } as any); }
  protected make(): UIInteraction {
    this.delegate.place = new WeakRef(this);
    return UIDropInteraction.alloc().initWithDelegate(this.delegate);
  }

  /** Let go here. As an event on the view, so a test can do it too. */
  constructor() {
    super();
    this.view.on(CARRIED, (e) => this.carried.emit((e as unknown as { held: Carried }).held));
  }

  /** A tint while something is held over it. The place has no color of its own. */
  mark(over: boolean): void {
    if (this.on) this.on.backgroundColor = over ? this.on.tintColor.colorWithAlphaComponent(0.16) : UIColor.clearColor;
  }
}
