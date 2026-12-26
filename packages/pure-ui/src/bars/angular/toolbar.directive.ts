import { Directive, ElementRef, OnDestroy, effect, inject, input, output } from '@angular/core';
import type {
  AppleBarGroup, AppleOverflowConfig, AppleToolbarConfig, BarMinimizeBehavior, BarMinimizeRestoration, InterfaceStyle,
  NavigationControl, ScrollEdgeEffectStyle, TitleDisplay, TraitsSnapshot, ValidationMode, VerticalCompression,
} from '../common/types.ts';
import { AppleToolbar } from '../toolbar';
import './register';

@Directive({ selector: 'pure-toolbar', standalone: true, exportAs: 'pureToolbar' })
export class AppleToolbarDirective implements OnDestroy {
  readonly toolbar: AppleToolbar = inject<ElementRef<AppleToolbar>>(ElementRef).nativeElement;

  /** When set, the whole config is applied in one native update; the individual inputs are then ignored. */
  readonly config = input<AppleToolbarConfig | null>(null);
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly titleDisplay = input<TitleDisplay>('automatic');
  readonly navigation = input<NavigationControl>('none');
  readonly navigationTitle = input<string>('');
  readonly leading = input<AppleBarGroup[]>([]);
  readonly center = input<AppleBarGroup[]>([]);
  readonly trailing = input<AppleBarGroup[]>([]);
  readonly overflow = input<AppleOverflowConfig | null>(null);
  readonly verticalCompression = input<VerticalCompression>('automatic');
  readonly scrollEdgeEffect = input<ScrollEdgeEffectStyle>('automatic');
  readonly minimizeBehavior = input<BarMinimizeBehavior>('automatic');
  readonly minimizeRestoration = input<BarMinimizeRestoration>('automatic');
  readonly barHidden = input<boolean>(false);
  readonly interfaceStyle = input<InterfaceStyle>('system');
  readonly edgeToEdge = input<boolean>(false);
  readonly validation = input<ValidationMode>('warn');

  readonly itemTap = output<{ id: string; selected?: boolean }>();
  readonly menuItemTap = output<{ id: string; menuOwnerId: string }>();
  readonly navigationTap = output<'back' | 'close'>();
  readonly traitsChange = output<TraitsSnapshot>();

  private readonly onItem = (e: any) => this.itemTap.emit({ id: e.id, selected: e.selected });
  private readonly onMenu = (e: any) => this.menuItemTap.emit({ id: e.id, menuOwnerId: e.menuOwnerId });
  private readonly onNav = (e: any) => this.navigationTap.emit(e.kind);
  private readonly onTraits = (e: any) => this.traitsChange.emit(e.traits);

  constructor() {
    const t = this.toolbar;
    t.on(AppleToolbar.itemTapEvent, this.onItem);
    t.on(AppleToolbar.menuItemTapEvent, this.onMenu);
    t.on(AppleToolbar.navigationTapEvent, this.onNav);
    t.on(AppleToolbar.traitsChangeEvent, this.onTraits);
    effect(() => { t.validation = this.validation(); });
    effect(() => {
      const c = this.config();
      if (c) { t.applyConfig(c); return; }
      t.applyConfig({
        title: this.title(), subtitle: this.subtitle(), titleDisplay: this.titleDisplay(), navigation: this.navigation(),
        navigationTitle: this.navigationTitle(), leading: this.leading(), center: this.center(), trailing: this.trailing(),
        overflow: this.overflow(), verticalCompression: this.verticalCompression(), scrollEdgeEffect: this.scrollEdgeEffect(),
        minimizeBehavior: this.minimizeBehavior(), minimizeRestoration: this.minimizeRestoration(),
        barHidden: this.barHidden(), interfaceStyle: this.interfaceStyle(), edgeToEdge: this.edgeToEdge(),
      });
    });
  }

  ngOnDestroy(): void {
    const t = this.toolbar;
    t.off(AppleToolbar.itemTapEvent, this.onItem);
    t.off(AppleToolbar.menuItemTapEvent, this.onMenu);
    t.off(AppleToolbar.navigationTapEvent, this.onNav);
    t.off(AppleToolbar.traitsChangeEvent, this.onTraits);
  }
}
