import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, forwardRef, inject, input, model, output, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { PureIcon } from './icon';
import { beside } from './beside';

export interface PickOption {
  id: string;
  label: string;
  about?: string;
  /** Other words it is found by, such as a nickname. */
  also?: string;
}

const MOST = 50;
let next = 0;

/**
 * Type to find, in place of a long select: `<pure-pick label="Who" [options]="people" [(value)]="personId" />`, or with
 * `formControlName`. With `make`, what was typed can become a new one: `make="New person" (made)="add($event)"`.
 */
@Component({
  selector: 'pure-pick',
  imports: [PureIcon],
  template: `
    <label [for]="id">{{ label() }}</label>
    <div class="box" #box>
      <input
        #field [id]="id" role="combobox" autocomplete="off" spellcheck="false" aria-autocomplete="list" [attr.aria-controls]="id + '-list'" [attr.aria-expanded]="open()" [attr.aria-activedescendant]="open() && rows().length ? id + '-' + at() : null"
        [value]="text()" [placeholder]="placeholder()" [disabled]="disabled()" (input)="type(field.value)" (click)="show()" (keydown)="key($event)" (blur)="leave()"
      />
      <pure-icon name="nav-arrow-down" />
    </div>
    <div #list class="list" popover="manual" role="listbox" [id]="id + '-list'" [attr.aria-label]="label()" (pointerdown)="$event.preventDefault()">
      @for (r of rows(); track r.id) {
        <div class="row" role="option" [id]="id + '-' + $index" [class.at]="$index === at()" [attr.aria-selected]="r.id === value()" (pointermove)="at.set($index)" (click)="choose(r)">
          <span><strong>{{ r.label }}</strong>@if (r.about) {<small>{{ r.about }}</small>}</span>
          @if (r.id && r.id === value()) {<pure-icon name="check" />}
        </div>
      } @empty {<p>{{ nothing() }}</p>}
    </div>
  `,
  styles: `
    :host { display: grid; gap: 0.3rem; min-width: 0; }
    label { font-size: 0.85rem; font-weight: 600; color: var(--pure-muted); }
    .box { position: relative; display: grid; align-items: center; --icon-size: 18px; }
    input { width: 100%; min-height: var(--pure-press); padding: 0.5rem 2.4rem 0.5rem 0.75rem; border: 1px solid var(--pure-field-border); border-radius: var(--pure-radius-small); background: var(--pure-surface); color: var(--pure-text); font: inherit; text-overflow: ellipsis; }
    .box pure-icon { position: absolute; right: 12px; pointer-events: none; color: var(--pure-muted); }
    .list { position: fixed; inset: auto; margin: 0; max-height: min(320px, 45dvh); overflow-y: auto; overscroll-behavior: contain; padding: 6px; border: 0; border-radius: 16px; background: var(--pure-surface); color: var(--pure-text); box-shadow: var(--pure-lift), 0 0 0 1px var(--pure-border); --icon-size: 18px; }
    .row { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 6px 12px; border-radius: 10px; cursor: pointer; }
    .row.at { background: var(--pure-inset); }
    .row > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    strong { font-weight: 600; }
    small { display: block; color: var(--pure-muted); font-size: 0.85rem; }
    p { margin: 0; padding: 12px; color: var(--pure-muted); }
    @media (pointer: coarse) { input { font-size: 16px; } .row { min-height: 48px; } }
  `,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PurePick), multi: true }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurePick implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly options = input.required<readonly PickOption[]>();
  readonly value = model<string>('');
  readonly placeholder = input('Type to find');
  readonly nothing = input('Nothing matches.');
  /** Offers what was typed as a new one, under this name. */
  readonly make = input<string>();
  readonly made = output<string>();

  protected readonly id = `pure-pick-${++next}`;
  protected readonly open = signal(false);
  protected readonly at = signal(0);
  protected readonly disabled = signal(false);
  /** What is being typed. Undefined: nothing, so the choice's own name shows. */
  private readonly typed = signal<string | undefined>(undefined);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private changed: (value: string) => void = () => undefined;
  private touched: () => void = () => undefined;

  protected readonly text = computed(() => this.typed() ?? this.options().find((o) => o.id === this.value())?.label ?? '');
  protected readonly rows = computed<(PickOption & { fresh?: boolean })[]>(() => {
    const typed = (this.typed() ?? '').trim();
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    const found = this.options().filter((o) => {
      const own = `${o.label} ${o.also ?? ''}`.toLowerCase();
      return words.every((w) => own.includes(w));
    });
    const make = this.make();
    return [...found.slice(0, MOST), ...(make && typed ? [{ id: '\0new', label: `${make}: ${typed}`, fresh: true }] : [])];
  });

  constructor() {
    // The list grows and shrinks as people type.
    effect(() => {
      this.rows();
      if (this.open()) requestAnimationFrame(() => this.place());
    });
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
    this.typed.set(undefined);
  }
  registerOnChange(fn: (value: string) => void): void {
    this.changed = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.touched = fn;
  }
  setDisabledState(off: boolean): void {
    this.disabled.set(off);
  }

  protected type(text: string): void {
    this.typed.set(text);
    this.at.set(0);
    this.show(false);
  }

  protected show(all = true): void {
    if (this.open()) return;
    this.at.set(all ? Math.max(0, this.rows().findIndex((r) => r.id === this.value())) : 0);
    this.open.set(true);
    this.list().nativeElement.showPopover();
    this.place();
    if (all) this.host.querySelector('input')?.select();
  }

  private place(): void {
    if (!this.open()) return;
    beside(this.list().nativeElement, this.box().nativeElement.getBoundingClientRect(), { width: true });
  }

  private hide(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.list().nativeElement.hidePopover();
  }

  protected choose(row: PickOption & { fresh?: boolean }): void {
    const typed = (this.typed() ?? '').trim();
    this.typed.set(undefined);
    this.hide();
    if (row.fresh) return this.made.emit(typed);
    this.value.set(row.id);
    this.changed(row.id);
  }

  protected leave(): void {
    this.typed.set(undefined);
    this.hide();
    this.touched();
  }

  protected key(event: KeyboardEvent): void {
    const count = this.rows().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) return this.show();
      if (count) this.at.update((a) => (a + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
      requestAnimationFrame(() => this.list().nativeElement.querySelector('.at')?.scrollIntoView({ block: 'nearest' }));
    } else if (event.key === 'Enter' && this.open()) {
      event.preventDefault();
      const row = this.rows()[this.at()];
      if (row) this.choose(row);
    } else if (event.key === 'Escape' && this.open()) {
      // Only the list closes, not the dialog it is in.
      event.preventDefault();
      event.stopPropagation();
      this.typed.set(undefined);
      this.hide();
    }
  }
}
