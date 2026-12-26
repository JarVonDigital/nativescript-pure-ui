import { Directive, ElementRef, OnDestroy, effect, inject, input, output } from '@angular/core';
import type { AppleToolbarConfig, ValidationMode } from '../common/types.ts';
import { AppleSplitView } from '../split';
import type { SplitColumnRole, SplitPageOptions, SplitPushOptions } from '../split/common';
import './register';

/**
 * Angular entry for AppleSplitView. Children (directly or inside a component) tag themselves with
 * `splitColumn="primary|secondary"` or `splitPage="<id>"`. Descendant components can inject this directive
 * to push pages and set their bars.
 */
@Directive({ selector: 'pure-split-view', standalone: true, exportAs: 'pureSplitView' })
export class AppleSplitViewDirective implements OnDestroy {
  readonly split: AppleSplitView = inject<ElementRef<AppleSplitView>>(ElementRef).nativeElement;

  /** Bar config per page key ('primary', 'secondary' or a splitPage id). Keys left out are not touched. */
  readonly pageConfigs = input<Record<string, AppleToolbarConfig | null>>({});
  readonly primaryColumnWidth = input<number>(320);
  readonly validation = input<ValidationMode>('warn');

  readonly itemTap = output<{ page: string; id: string; selected?: boolean }>();
  readonly menuItemTap = output<{ page: string; id: string; menuOwnerId: string }>();
  readonly navigationTap = output<{ page: string; kind: 'back' | 'close' }>();
  readonly pagePopped = output<string>();
  readonly secondaryDismissed = output<void>();
  readonly collapsedChange = output<boolean>();
  readonly primaryOverlayChange = output<boolean>();

  private readonly handlers: [string, (e: any) => void][] = [
    [AppleSplitView.itemTapEvent, (e) => this.itemTap.emit({ page: e.page, id: e.id, selected: e.selected })],
    [AppleSplitView.menuItemTapEvent, (e) => this.menuItemTap.emit({ page: e.page, id: e.id, menuOwnerId: e.menuOwnerId })],
    [AppleSplitView.navigationTapEvent, (e) => this.navigationTap.emit({ page: e.page, kind: e.kind })],
    [AppleSplitView.pagePoppedEvent, (e) => this.pagePopped.emit(e.page)],
    [AppleSplitView.secondaryDismissedEvent, () => this.secondaryDismissed.emit()],
    [AppleSplitView.collapsedChangeEvent, (e) => this.collapsedChange.emit(!!e.collapsed)],
    [AppleSplitView.primaryOverlayChangeEvent, (e) => this.primaryOverlayChange.emit(!!e.open)],
  ];

  constructor() {
    const s = this.split;
    for (const [name, fn] of this.handlers) s.on(name, fn);
    effect(() => { s.validation = this.validation(); });
    effect(() => { s.setPrimaryWidth(this.primaryColumnWidth()); });
    effect(() => {
      const configs = this.pageConfigs();
      for (const key of Object.keys(configs)) s.setPageConfig(key, configs[key]);
    });
  }

  setPageConfig(page: string, config: AppleToolbarConfig | null): void { this.split.setPageConfig(page, config); }
  setPageOptions(page: string, options: SplitPageOptions): void { this.split.setPageOptions(page, options); }
  push(page: string, options?: SplitPushOptions): void { this.split.push(page, options); }
  pop(page: string, animated?: boolean): void { this.split.pop(page, animated); }
  isShown(page: string): boolean { return this.split.isShown(page); }
  showColumn(column: SplitColumnRole): void { this.split.showColumn(column); }
  hideColumn(column: SplitColumnRole): void { this.split.hideColumn(column); }
  setPrimaryHidden(hidden: boolean): void { this.split.setPrimaryHidden(hidden); }
  setPrimaryOverlay(overlay: boolean): void { this.split.setPrimaryOverlay(overlay); }
  get collapsed(): boolean { return this.split.collapsed; }

  ngOnDestroy(): void {
    for (const [name, fn] of this.handlers) this.split.off(name, fn);
  }
}
