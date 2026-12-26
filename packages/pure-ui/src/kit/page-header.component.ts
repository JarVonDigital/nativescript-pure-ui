import { Component, NO_ERRORS_SCHEMA, input, output } from '@angular/core';
import { PressableDirective } from '../directives/pressable.directive';
import { playHaptic } from '../device/haptics';

export interface HeaderPage { id: string; label: string }
/** `icon` is an SF Symbol's name, which the app may draw its own way. */
export interface HeaderTool extends HeaderPage { icon: string; on?: boolean }

/**
 * The line at the top of a page: where you are, the pages of that place, and a few icons. Flat, with a line under the open
 * page and no boxes. The web has the same one. Where a page has Apple's bar with room in it, give that bar a `head` instead.
 */
@Component({
  selector: 'pure-page-header',
  standalone: true,
  imports: [PressableDirective],
  schemas: [NO_ERRORS_SCHEMA],
  styles: `
    .head-name { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 20; color: var(--pure-text); margin-left: 14; }
    .head-rule { width: 1; height: 24; background-color: var(--pure-border); margin: 0 2 0 20; }
    .head-rule.head-first { margin-left: 4; }
    .head-page { min-width: 44; height: 44; padding: 0 10; }
    .head-word { font-family: var(--pure-font-strong); font-weight: var(--pure-weight-strong); font-size: 15; color: var(--pure-muted); }
    .head-word.on { color: var(--pure-text); }
    .head-sign { width: 20; height: 20; tint-color: var(--pure-muted); }
    .head-sign.on { tint-color: var(--pure-text); }
    .head-line { height: 3; background-color: var(--pure-accent-text); }
    /* A photo is dark in both looks. */
    .head-photo .head-word, .head-photo .head-name { color: #ffffff; }
    .head-photo .head-sign { tint-color: #ffffff; }
    .head-photo .head-line, .head-photo .head-rule { background-color: #ffffff; }
    .head-photo .head-quiet { opacity: 0.76; }
    .head-photo .head-rule { opacity: 0.4; }
  `,
  template: `
    <ScrollView orientation="horizontal" scrollBarIndicatorVisible="false" height="44" [class]="photo() ? 'head-photo' : ''">
      <StackLayout orientation="horizontal">
        @if (name()) { <Label [text]="name()" class="head-name" verticalAlignment="center" accessibilityRole="header"></Label> }
        @if (name() || divided()) { <StackLayout [class]="name() ? 'head-rule' : 'head-rule head-first'" verticalAlignment="center"></StackLayout> }
        @for (p of pages(); track p.id) {
          <GridLayout rows="*,3" class="head-page" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="p.label" [accessibilityState]="p.id === current() ? 'selected' : null" (tap)="press(p)">
            <Label rowSpan="2" [text]="p.label" [class]="p.id === current() ? 'head-word on' : 'head-word head-quiet'" textAlignment="center" verticalAlignment="center"></Label>
            @if (p.id === current()) { <StackLayout row="1" class="head-line"></StackLayout> }
          </GridLayout>
        }
        @for (t of tools(); track t.id) {
          <GridLayout rows="*,3" class="head-page" purePressable accessible="true" accessibilityRole="button" [accessibilityLabel]="t.label" [accessibilityState]="t.on ? 'selected' : null" (tap)="press(t)">
            <Image rowSpan="2" [src]="'sys://' + t.icon" [class]="t.on ? 'head-sign on' : 'head-sign head-quiet'" stretch="aspectFit" horizontalAlignment="center" verticalAlignment="center"></Image>
            @if (t.on) { <StackLayout row="1" class="head-line"></StackLayout> }
          </GridLayout>
        }
      </StackLayout>
    </ScrollView>
  `,
})
export class PurePageHeader {
  readonly name = input('');
  readonly pages = input<readonly HeaderPage[]>([]);
  /** The id of the open page. */
  readonly current = input<string>();
  readonly tools = input<readonly HeaderTool[]>([]);
  /** It lies on a photo. */
  readonly photo = input(false);
  /** The page draws its name itself, beside this row: starts with the thin line. */
  readonly divided = input(false);
  /** A page or an icon was pressed. Pressing the open page says nothing. */
  readonly opened = output<HeaderPage | HeaderTool>();

  protected press(item: HeaderPage | HeaderTool): void {
    if (item.id === this.current() || (item as HeaderTool).on) return;
    playHaptic('selection');
    this.opened.emit(item);
  }
}
