import { registerElement } from '@nativescript/angular';
import { CSSType } from '@nativescript/core';
import { AppleTabBar, AppleTabBarItem } from '../tab-bar';
import { AppleToolbar } from '../toolbar';
import { AppleSplitView } from '../split';
import { AppleSidebar } from '../sidebar';

let done = false;
export function registerAppleBars(): void {
  if (done) return;
  done = true;
  const tags = {
    'pure-tab-bar': AppleTabBar, 'pure-tab-bar-item': AppleTabBarItem, 'pure-toolbar': AppleToolbar,
    'pure-split-view': AppleSplitView, 'pure-sidebar': AppleSidebar,
  };
  for (const [tag, type] of Object.entries(tags)) {
    registerElement(tag, () => type as any);
    CSSType(tag)(type); // so app.css can style it by the same name
  }
}
registerAppleBars();
