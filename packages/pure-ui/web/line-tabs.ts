import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** Words that filter the list under them, on the line that starts it. */
@Component({
  selector: 'pure-line-tabs',
  template: `@for (tab of tabs(); track tab) {<button type="button" [attr.aria-pressed]="$index === current()" (click)="current.set($index)">{{ tab }}</button>}`,
  styles: `
    :host { display: flex; gap: 1.6rem; padding: 0 1.5rem; border-bottom: 1px solid var(--pure-border); overflow-x: auto; scrollbar-width: none; }
    button { flex: none; min-width: 44px; text-align: left; height: 48px; margin: 0; padding: 3px 0 0; border: 0; border-bottom: 3px solid transparent; background: none; font: inherit; font-weight: 600; color: var(--pure-muted); cursor: pointer; }
    button:hover { color: var(--pure-text); }
    button[aria-pressed='true'] { color: var(--pure-text); border-bottom-color: var(--pure-accent-text); }
    button:focus-visible { outline-offset: -2px; }
    @media (max-width: 760px) { :host { padding-inline: 1rem; } }
  `,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PureLineTabs {
  readonly tabs = input.required<readonly string[]>();
  readonly current = model(0);
  readonly label = input('Show');
}
