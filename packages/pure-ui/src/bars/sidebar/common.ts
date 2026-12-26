// Shared types of AppleSidebar (no platform globals).
import type { AppleToolbarConfig } from '../common/types.ts';

export interface SidebarRow {
  id: string;
  title: string;
  /** SF Symbol. */
  symbol?: string;
  badge?: number;
  /** Rows that open under this one. Choosing it opens the first of them. */
  children?: SidebarRow[];
  /** A hairline above it: a new group starts here. */
  starts?: boolean;
}

/** The row held at the sidebar's bottom: who is signed in, with a cog. Pressing it sends a rowTap with its id. */
export interface SidebarFoot {
  id: string;
  title: string;
  initials: string;
  /** What VoiceOver says. */
  label: string;
  /** CSS colors of the round initials. */
  face: string;
  word: string;
}

/** A line of ticks down the sidebar's leading edge, with a needle that glides to the open row. */
export interface SidebarScale {
  every: number;
  long: number;
  thick: number;
  needleLong: number;
  needleThick: number;
  seconds: number;
  curve: readonly [number, number, number, number];
  /** CSS colors. */
  tick: string;
  needle: string;
}

export interface SidebarLook {
  scale?: SidebarScale;
  /** Font name for the rows; the system's when left out. The size is always the system's. */
  font?: string;
  /** CSS color behind the content, seen through the window's toolbar. */
  ground?: string;
  /** CSS color of the sidebar itself; Apple's material when left out. */
  side?: string;
  /** CSS color of the hairlines between groups. */
  hair?: string;
  /** CSS color of the open row's words and icon. It then has no gray box; the needle and the color say where you are. */
  mark?: string;
  /** CSS color of the round behind a count, with white digits; the plain gray count when left out. */
  badge?: string;
  /** CSS color of a hairline between the sidebar and the content; none when left out. */
  line?: string;
  /** The ground is dark: words and glass of the sidebar and the toolbar are drawn light. */
  dark?: boolean;
}

export interface SidebarBar extends AppleToolbarConfig {
  search?: { text: string; hint: string; changed(text: string): void } | null;
}

/** The row to mark for `current`: itself, or the row it is under while that one is closed. '' when there is none. */
export function markedRow(rows: readonly SidebarRow[], current: string, closed: ReadonlySet<string>): string {
  for (const row of rows) {
    if (row.id === current) return row.id;
    if (row.children?.some((c) => c.id === current)) return closed.has(row.id) ? row.id : current;
  }
  return '';
}

/** What choosing a row opens: the row itself, or the first under it. Nothing when one of those is open already. */
export function rowToOpen(rows: readonly SidebarRow[], id: string, current: string): string {
  const row = rows.find((r) => r.id === id);
  if (!row?.children?.length) return id;
  return row.children.some((c) => c.id === current) ? '' : row.children[0].id;
}
