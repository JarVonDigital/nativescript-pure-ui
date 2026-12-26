import { Component, ElementRef, NO_ERRORS_SCHEMA, effect, input, output, signal, viewChild } from '@angular/core';
import { registerElement } from '@nativescript/angular';
import { NativeTable, type TableColors } from './native-table';
import type { TableColumn, TableGroup } from './table-logic';

registerElement('PureNativeTable', () => NativeTable as any);

/** A desktop table with plain inputs. It scrolls itself, so give it a `*` row, not a place inside a ScrollView. */
@Component({
  selector: 'pure-table',
  schemas: [NO_ERRORS_SCHEMA],
  template: `<PureNativeTable #view (loaded)="ready()" (select)="selectRow.emit($any($event).id)" (open)="openRow.emit($any($event).id)"
    (toggle)="toggle.emit($any($event).id)" (step)="step.emit({ id: $any($event).id, by: $any($event).by })"></PureNativeTable>`,
})
export class DataTableComponent {
  /** Names the table, so its sort is remembered. */
  readonly tableId = input.required<string>();
  readonly columns = input.required<readonly TableColumn[]>();
  readonly groups = input.required<readonly TableGroup[]>();
  readonly selected = input('');
  readonly colors = input.required<TableColors>();
  readonly selectRow = output<string>();
  readonly openRow = output<string>();
  readonly toggle = output<string>();
  readonly step = output<{ id: string; by: number }>();
  private readonly view = viewChild<ElementRef<NativeTable>>('view');
  private readonly loaded = signal(0);

  constructor() {
    effect(() => {
      const view = this.view()?.nativeElement;
      if (this.loaded() && view) view.show(this.columns(), this.groups(), this.selected(), this.colors(), this.tableId());
    });
  }

  ready(): void { this.loaded.update((n) => n + 1); }
}
