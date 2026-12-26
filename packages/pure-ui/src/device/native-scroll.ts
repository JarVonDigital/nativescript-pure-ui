import { ListView, ScrollView, isIOS } from '@nativescript/core';

/**
 * No blurred headers: iOS 26 blurs content scrolling under any header (the scroll view's top edge effect). Every
 * ScrollView (a native UIScrollView) and ListView (a UITableView) has that top edge hidden, unless the view sets
 * iosScrollEdgeEffect itself (e.g. 'hard' under a collapsing title). Side and bottom edges keep the system
 * effect, so shelves still fade under the tab rail.
 *
 * Vertical lists use UIKit's own (automatic) inset adjustment: content runs under the bars and the tab rail, as in
 * system apps (e.g. Today's shelves pass under the rail); a view that sets iosContentInsetAdjustmentBehavior keeps it.
 */
export function installNativeScrollViews(): void {
  if (!isIOS) return;
  ScrollView.on(ScrollView.loadedEvent, (e) => {
    const sv = e.object as ScrollView;
    if (sv.orientation !== 'horizontal' && sv.iosContentInsetAdjustmentBehavior === 'never') sv.iosContentInsetAdjustmentBehavior = 'automatic';
    if (sv.iosScrollEdgeEffect === 'automatic') hideTopEdge(sv.ios as UIScrollView);
  });
  ListView.on(ListView.loadedEvent, (e) => hideTopEdge((e.object as ListView).ios as UITableView | undefined));
}

function hideTopEdge(scroll: UIScrollView | undefined): void {
  const edge = (scroll as any)?.topEdgeEffect as { hidden: boolean } | undefined;
  if (edge) edge.hidden = true;
}
