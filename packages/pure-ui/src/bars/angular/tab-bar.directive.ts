import { AfterViewInit, Directive, ElementRef, OnChanges, OnDestroy, OnInit, TemplateRef, ViewContainerRef, effect, inject, input, output } from '@angular/core';
import { isInvisibleNode } from '@nativescript/angular';
import type { View } from '@nativescript/core';
import type {
  AppleTabItemConfig, MoreTabsPolicy, Rect, TabMinimizeBehavior, TraitsSnapshot,
} from '../common/types.ts';
import { AppleTabBar, AppleTabBarItem } from '../tab-bar';
import './register';

@Directive({ selector: 'pure-tab-bar', standalone: true, exportAs: 'pureTabBar' })
export class AppleTabBarDirective implements AfterViewInit, OnDestroy {
  readonly tabBar: AppleTabBar = inject<ElementRef<AppleTabBar>>(ElementRef).nativeElement;

  readonly selectedIndex = input<number | undefined>();
  readonly minimizeBehavior = input<TabMinimizeBehavior>('automatic');
  readonly accessory = input<View | null>(null);
  readonly moreTabsPolicy = input<MoreTabsPolicy>('warn');

  readonly selectedIndexChange = output<number>();
  readonly reselect = output<{ index: number; tabId: string }>();
  readonly traitsChange = output<TraitsSnapshot>();
  readonly contentLayoutChange = output<Rect>();

  private viewInitialized = false;
  private readonly onSelected = (e: any) => this.selectedIndexChange.emit(e.newIndex);
  private readonly onReselect = (e: any) => this.reselect.emit({ index: e.index, tabId: e.tabId });
  private readonly onTraits = (e: any) => this.traitsChange.emit(e.traits);
  private readonly onContent = (e: any) => this.contentLayoutChange.emit(e.frame);

  constructor() {
    const tb = this.tabBar;
    // Angular binds `(selectedIndexChange)` to BOTH this directive output and the native element event of the same
    // name (core's selectedIndex PropertyChangeData), so the handler ran twice (object, then number). Drop the
    // native property-change notification on this instance; the output is the single source (number only).
    const notify = tb.notify.bind(tb);
    tb.notify = ((data: any) => {
      if (data?.eventName === 'selectedIndexChange') return;
      notify(data);
    }) as typeof tb.notify;
    tb.on('selectedIndexChanged', this.onSelected);
    tb.on(AppleTabBar.reselectEvent, this.onReselect);
    tb.on(AppleTabBar.traitsChangeEvent, this.onTraits);
    tb.on(AppleTabBar.contentLayoutChangeEvent, this.onContent);
    effect(() => { tb.minimizeBehavior = this.minimizeBehavior(); });
    effect(() => { tb.accessory = this.accessory(); });
    effect(() => { tb.moreTabsPolicy = this.moreTabsPolicy(); });
    effect(() => {
      const i = this.selectedIndex();
      if (this.viewInitialized && i != null && tb.selectedIndex !== i) tb.selectedIndex = i;
    });
  }

  ngAfterViewInit(): void {
    this.viewInitialized = true;
    const i = this.selectedIndex();
    if (i != null) this.tabBar.selectedIndex = i;
  }

  ngOnDestroy(): void {
    const tb = this.tabBar;
    tb.off('selectedIndexChanged', this.onSelected);
    tb.off(AppleTabBar.reselectEvent, this.onReselect);
    tb.off(AppleTabBar.traitsChangeEvent, this.onTraits);
    tb.off(AppleTabBar.contentLayoutChangeEvent, this.onContent);
  }
}

/** `*pureTab="{ tabId, title, symbol, ... }"`: one tab whose content is the template root view. */
@Directive({ selector: '[pureTab]', standalone: true })
export class AppleTabDirective implements OnInit, OnChanges, OnDestroy {
  readonly config = input.required<AppleTabItemConfig>({ alias: 'pureTab' });

  private readonly owner = inject(AppleTabBarDirective, { host: true });
  private readonly templateRef = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly viewContainer = inject(ViewContainerRef);
  private item: AppleTabBarItem | null = null;

  ngOnInit(): void {
    this.item = new AppleTabBarItem();
    this.apply();
    const viewRef = this.viewContainer.createEmbeddedView(this.templateRef);
    const real = (viewRef.rootNodes as any[]).filter((n) => !isInvisibleNode(n));
    if (real.length > 0) {
      this.item.view = real[0];
      this.owner.tabBar.items = (this.owner.tabBar.items ?? []).concat([this.item]);
    }
  }

  ngOnChanges(): void {
    if (this.item) this.apply();
  }

  ngOnDestroy(): void {
    const tb = this.owner.tabBar;
    if (this.item && tb.items) tb.items = tb.items.filter((i) => i !== this.item);
    this.item = null;
  }

  private apply(): void {
    const c = this.config();
    const it = this.item!;
    it.tabId = c.tabId;
    it.title = c.title;
    if (c.iconSource) it.iconSource = c.iconSource;
    it.symbol = c.symbol;
    it.selectedSymbol = c.selectedSymbol;
    it.badge = c.badge ?? null;
    it.appleAccessibilityLabel = c.accessibilityLabel;
    it.appleAccessibilityHint = c.accessibilityHint;
    if (c.role) it.role = c.role;
  }
}
