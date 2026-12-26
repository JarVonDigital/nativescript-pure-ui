/** Column fitting and row sorting for the desktop table. No imports: it runs under Node in tests too. */

export interface TableColumn {
  key: string;
  title: string;
  /** A fixed width in points; leave out for a column that shares what is left. */
  width?: number;
  /** Share of the spare width (default 1 when there is no `width`). */
  flex?: number;
  /** Narrowest a flexible column gets. */
  min?: number;
  /** The higher, the sooner it goes in a narrow table. 0 or nothing: never. */
  drop?: number;
  align?: 'right';
  /** 'tag' is a small pill, 'check' a done box, 'stepper' the value between minus and plus. */
  kind?: 'tag' | 'check' | 'stepper';
  /** Off for a column whose order means nothing. */
  sort?: false;
}

export interface TableRow {
  id: string;
  cells: Record<string, string>;
  /** What to sort by where the text would sort wrongly, such as cents or an ISO day. */
  order?: Record<string, string | number>;
  /** Colour of the tag cell. */
  tone?: string;
  actions?: readonly { title: string; run: () => void; destructive?: boolean }[];
  /** Makes the file this row gives when it is dragged to another app, and says its path. */
  drag?: () => string;
  /** Can be picked up and let go on a `pureCarryTo` in this app. */
  carry?: boolean;
}

export interface TableGroup { title: string; rows: TableRow[] }

export interface TableSort { key: string; down: boolean }

const least = (c: TableColumn) => c.width ?? c.min ?? 100;

/** The columns that fit in `width`, each with its width. */
export function fitColumns(columns: readonly TableColumn[], width: number): { column: TableColumn; width: number }[] {
  const kept = [...columns];
  while (kept.reduce((n, c) => n + least(c), 0) > width) {
    const worst = kept.reduce<TableColumn | undefined>((w, c) => ((c.drop ?? 0) > (w?.drop ?? 0) ? c : w), undefined);
    if (!worst) break;
    kept.splice(kept.indexOf(worst), 1);
  }
  const share = (c: TableColumn) => (c.width === undefined ? c.flex ?? 1 : 0);
  const spare = Math.max(0, width - kept.reduce((n, c) => n + least(c), 0));
  const shares = kept.reduce((n, c) => n + share(c), 0);
  return kept.map((c) => ({ column: c, width: Math.floor(least(c) + (shares ? (spare * share(c)) / shares : 0)) }));
}

/** Click the sorted column to turn it round; a third click goes back to the list's own order. */
export function nextSort(sort: TableSort | null, key: string): TableSort | null {
  if (sort?.key !== key) return { key, down: false };
  return sort.down ? null : { key, down: true };
}

export function sortRows(rows: readonly TableRow[], sort: TableSort | null): TableRow[] {
  if (!sort) return [...rows];
  const value = (r: TableRow) => r.order?.[sort.key] ?? (r.cells[sort.key] ?? '').toLowerCase();
  return [...rows].sort((a, b) => {
    const x = value(a), y = value(b);
    // Empty values stay at the end, whichever way round.
    if (x === '' || y === '') return (x === '' ? 1 : 0) - (y === '' ? 1 : 0);
    const n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return sort.down ? -n : n;
  });
}

export function parseSort(text: string): TableSort | null {
  const [key, way] = text.split(':');
  return key ? { key, down: way === 'down' } : null;
}

export const writeSort = (sort: TableSort | null) => (sort ? `${sort.key}:${sort.down ? 'down' : 'up'}` : '');
