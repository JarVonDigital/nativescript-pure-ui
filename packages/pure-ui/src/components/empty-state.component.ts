import { Component, NO_ERRORS_SCHEMA, input, output } from '@angular/core';

@Component({
  selector: 'pure-empty',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <StackLayout class="empty" [verticalAlignment]="alignment()">
      <Image [src]="icon()" class="empty-icon" stretch="aspectFit"></Image>
      <Label [text]="title()" class="empty-title" textWrap="true"></Label>
      <Label [text]="body()" class="empty-body" textWrap="true"></Label>
      @if (action()) {
        <Label [text]="action()" class="primary-btn pill" (tap)="act.emit()"></Label>
      }
    </StackLayout>
  `,
})
export class EmptyStateComponent {
  /** Image source of the picture above the title (`res://…`, `sys://…`). */
  icon = input('');
  title = input('');
  body = input('');
  action = input('');
  alignment = input<'top' | 'center'>('center');
  act = output<void>();
}
