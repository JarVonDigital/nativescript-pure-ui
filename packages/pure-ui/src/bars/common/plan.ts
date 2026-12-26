import type { AppleBarGroup, AppleBarItem, AppleToolbarConfig, BarVisibilityPriority } from './types.ts';

const RANK: Record<BarVisibilityPriority, number> = { low: 0, standard: 1, high: 2 };

export function resolvePriority(group: AppleBarGroup, item: AppleBarItem): BarVisibilityPriority {
  if (item.visibilityPriority) return item.visibilityPriority;
  if (item.badge != null && item.badge !== '') return 'high';
  return group.visibilityPriority ?? 'standard';
}

export type GroupSegment = { kind: 'symbol' | 'text'; items: AppleBarItem[] };

export function planGroupSegments(group: AppleBarGroup): GroupSegment[] {
  const out: GroupSegment[] = [];
  for (const it of group.items) {
    const kind = it.display === 'text' && !it.systemItem ? 'text' : 'symbol';
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.items.push(it);
    else out.push({ kind, items: [it] });
  }
  return out;
}

export function normalizeTrailing(groups: AppleBarGroup[]): AppleBarGroup[] {
  const copy = groups.map((g) => ({ ...g, items: [...g.items] }));
  let prominent: AppleBarItem | null = null;
  for (const g of copy) {
    const i = g.items.findIndex((x) => x.prominent);
    if (i >= 0) { prominent = g.items.splice(i, 1)[0]; break; }
  }
  if (!prominent) return copy;
  if (!copy.length) return copy;
  copy[copy.length - 1].items.push(prominent);
  return copy;
}

const navId = (c: AppleToolbarConfig) =>
  c.navigation === 'back' ? ['__nav_back'] : c.navigation === 'close' ? ['__nav_close'] : [];

export function expectedVerticalOrder(config: AppleToolbarConfig): string[] {
  const vis = (gs: AppleBarGroup[] | undefined) => (gs ?? []).flatMap((g) => g.items.filter((i) => !i.hidden));
  const trailing = vis(config.trailing);
  const prominent = trailing.find((i) => i.prominent);
  return [
    ...navId(config),
    ...(prominent ? [prominent.id] : []),
    ...vis(config.leading).map((i) => i.id),
    ...vis(config.center).map((i) => i.id),
    ...trailing.filter((i) => !i.prominent).map((i) => i.id),
  ];
}

export function predictOverflowOrder(config: AppleToolbarConfig): string[] {
  const order = expectedVerticalOrder(config);
  const prio = new Map<string, BarVisibilityPriority>();
  const prominentIds = new Set<string>();
  for (const gs of [config.leading, config.center, config.trailing]) {
    for (const g of gs ?? []) for (const it of g.items) {
      prio.set(it.id, resolvePriority(g, it));
      if (it.prominent) prominentIds.add(it.id);
    }
  }
  const cand = order.filter((id) => prio.has(id) && !prominentIds.has(id));
  return cand
    .map((id) => ({ id, pos: order.indexOf(id), r: RANK[prio.get(id)!] }))
    .sort((a, b) => a.r - b.r || b.pos - a.pos)
    .map((x) => x.id);
}
