import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ModalDialogParams } from '@nativescript/angular';
import { SheetHeaderComponent } from './sheet-header.component';

export interface EditField { key: string; label: string; value?: string; multiline?: boolean }
export interface EditContext { title: string; fields: EditField[]; deletable?: boolean }

/** Generic sheet to create/edit text fields. Closes with {key:value} or {__delete:true}; undefined on cancel. */
@Component({
  selector: 'pure-text-edit',
  standalone: true,
  imports: [SheetHeaderComponent],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <GridLayout rows="auto,*" class="sheet">
      <pure-sheet-header row="0" [title]="ctx.title" leading="Cancel" trailing="Save" (lead)="cancel()" (trail)="save()"></pure-sheet-header>
      <ScrollView row="1">
        <StackLayout class="form">
          @for (f of ctx.fields; track f.key) {
            <Label [text]="f.label" class="form-label"></Label>
            @if (f.multiline) {
              <TextView class="input multi" [text]="values()[f.key]" (textChange)="set(f.key, $event)" hint=""></TextView>
            } @else {
              <TextField class="input" [text]="values()[f.key]" (textChange)="set(f.key, $event)" returnKeyType="done"></TextField>
            }
          }
          @if (ctx.deletable) {
            <Label text="Delete" class="link destructive" (tap)="del()"></Label>
          }
        </StackLayout>
      </ScrollView>
    </GridLayout>
  `,
})
export class TextEditComponent {
  ctx: EditContext;
  values = signal<Record<string, string>>({});
  constructor(private params: ModalDialogParams) {
    this.ctx = params.context as EditContext;
    const v: Record<string, string> = {};
    for (const f of this.ctx.fields) v[f.key] = f.value ?? '';
    this.values.set(v);
  }
  set(key: string, ev: any): void {
    const text = ev?.object?.text ?? '';
    this.values.update((v) => ({ ...v, [key]: text }));
  }
  save(): void { this.params.closeCallback(this.values()); }
  cancel(): void { this.params.closeCallback(undefined); }
  del(): void { this.params.closeCallback({ __delete: true }); }
}
