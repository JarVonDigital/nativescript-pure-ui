import type { FloatingControlSpec } from '../common/types';
import type { AppleTabBar } from '../tab-bar';

export type { FloatingControlSpec, FloatingControlButtonSpec } from '../common/types';

/** Window-level glass capsule(s) docked from the tab bar's public contentLayoutGuide.  */
export declare class FloatingControlHost {
  constructor(tabBar: AppleTabBar, options?: { glassStyle?: 'regular' | 'clear'; dimForClear?: boolean; portraitDock?: boolean; sidebarIdiom?: boolean });
  /** Create or update control `spec.id`; `null` removes all. */
  set(spec: FloatingControlSpec | null): void;
  /** Remove control `id`. `animated` springs it away instead of cutting. New controls always pop in with a spring. */
  remove(id: string, animated?: boolean): void;
  onButtonTap: ((controlId: string, buttonId: string) => void) | null;
  relayout(): void;
  /** Hide every control while something in the page covers it (a fly-out list), as under a sheet. */
  setCovered(covered: boolean): void;
  /**
   * Window region the visible controls cover at the bottom edge: `height` from the window bottom up to the top of the
   * highest control, and the x-range they span. Null when none are showing. Content scrolling beneath them should keep
   * its last lines above `height` (and may fade under it).
   */
  bottomClearance(): { height: number; x: number; width: number } | null;
  dispose(): void;
}
