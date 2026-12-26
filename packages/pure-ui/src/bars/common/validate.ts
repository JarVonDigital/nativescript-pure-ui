import type {
  AppleBarGroup, AppleBarItem, AppleMenuItem, AppleTabItemConfig, AppleToolbarConfig, MoreTabsPolicy, ValidationIssue,
} from './types.ts';
import { MAX_PROMINENT, MAX_TABS_BEFORE_MORE, MAX_TOOLBAR_GROUPS, RESERVED_ELLIPSIS_SYMBOLS, TITLE_MAX_GRAPHEMES } from './tokens.ts';

export function graphemeLength(s: string): number {
  // NativeScript's V8 iOS runtime has no global Intl: guard the reference itself.
  const Seg = typeof Intl !== 'undefined' ? (Intl as any).Segmenter : undefined;
  if (typeof Seg === 'function') {
    let n = 0;
    for (const _ of new Seg(undefined, { granularity: 'grapheme' }).segment(s)) n++;
    return n;
  }
  return Array.from(s).length;
}

const blank = (s: string | undefined | null) => !s || s.trim().length === 0;

export function checkTitle(title: string, appName: string | undefined, path: string): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const t = (title ?? '').trim();
  if (!t) return out;
  if (graphemeLength(t) > TITLE_MAX_GRAPHEMES) {
    out.push({ level: 'warning', code: 'title-too-long', path, message: `title "${t}" is longer than ${TITLE_MAX_GRAPHEMES} characters (HIG)` });
  }
  if (appName && t.toLocaleLowerCase() === appName.trim().toLocaleLowerCase()) {
    out.push({ level: 'error', code: 'title-is-app-name', path, message: 'title must not be the app name (HIG)' });
  }
  return out;
}

export function validateTabItems(
  items: AppleTabItemConfig[], opts: { moreTabsPolicy?: MoreTabsPolicy } = {},
): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const seen = new Set<string>();
  items.forEach((it, i) => {
    const p = `items[${i}]`;
    if (blank(it.title)) out.push({ level: 'error', code: 'missing-title', path: p, message: 'tab needs a non-empty title' });
    if (!it.symbol && !it.iconSource) out.push({ level: 'error', code: 'tab-missing-icon', path: p, message: 'tab needs a symbol or iconSource' });
    if (seen.has(it.tabId)) out.push({ level: 'error', code: 'duplicate-id', path: p, message: `duplicate tabId "${it.tabId}"` });
    seen.add(it.tabId);
  });
  const policy = opts.moreTabsPolicy ?? 'warn';
  if (policy !== 'system' && items.length > MAX_TABS_BEFORE_MORE) {
    out.push({
      level: policy === 'throw' ? 'error' : 'warning', code: 'too-many-tabs', path: 'items',
      message: `${items.length} tabs; more than ${MAX_TABS_BEFORE_MORE} overflows into More (HIG: avoid overflow)`,
    });
  }
  return out;
}

function menuDepth(items: AppleMenuItem[], depth: number, ids: (id: string, path: string) => void, path: string, out: ValidationIssue[]) {
  items.forEach((m, i) => {
    const p = `${path}[${i}]`;
    ids(m.id, p);
    if (m.children?.length) {
      if (depth + 1 > 2) out.push({ level: 'error', code: 'menu-too-deep', path: p, message: 'menu nesting deeper than 2 levels' });
      else menuDepth(m.children, depth + 1, ids, `${p}.children`, out);
    }
  });
}

export function validateToolbar(config: AppleToolbarConfig, opts: { appName?: string } = {}): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const ids = new Set<string>();
  const addId = (id: string, path: string) => {
    if (ids.has(id)) out.push({ level: 'error', code: 'duplicate-id', path, message: `duplicate id "${id}"` });
    ids.add(id);
  };
  if (config.title) out.push(...checkTitle(config.title, opts.appName, 'title'));
  const sections: ['leading' | 'center' | 'trailing', AppleBarGroup[]][] = [
    ['leading', config.leading ?? []], ['center', config.center ?? []], ['trailing', config.trailing ?? []],
  ];
  let groupCount = 0;
  let prominent = 0;
  for (const [name, groups] of sections) {
    groupCount += groups.length;
    groups.forEach((g, gi) => {
      const gp = `${name}[${gi}]`;
      addId(g.id, gp);
      if (!g.items.some((x) => !x.hidden)) out.push({ level: 'warning', code: 'empty-group', path: gp, message: 'group has no visible items' });
      g.items.forEach((it: AppleBarItem, ii) => {
        const p = `${gp}.items[${ii}]`;
        addId(it.id, p);
        if (blank(it.title)) out.push({ level: 'error', code: 'missing-title', path: p, message: 'item needs a non-empty title (VoiceOver, overflow)' });
        if (!it.symbol && it.display !== 'text' && !it.systemItem) {
          out.push({ level: 'error', code: 'missing-symbol', path: p, message: 'item needs a symbol unless display is "text" or systemItem is set' });
        }
        if (it.symbol && RESERVED_ELLIPSIS_SYMBOLS.includes(it.symbol)) {
          out.push({ level: 'warning', code: 'reserved-ellipsis', path: p, message: 'ellipsis symbols are reserved for the system overflow' });
        }
        if (it.display === 'text' && !it.systemItem && /^(back|close)$/i.test((it.title ?? '').trim())) {
          out.push({ level: 'error', code: 'text-navigation', path: p, message: 'use the navigation property, not a text Back/Close button' });
        }
        if (it.prominent) {
          prominent++;
          if (name !== 'trailing') out.push({ level: 'error', code: 'prominent-not-trailing', path: p, message: 'prominent action must be trailing' });
        }
        if (it.badge != null && it.badge !== '' && it.visibilityPriority === 'low') {
          out.push({ level: 'warning', code: 'badge-low-priority', path: p, message: 'badged items should stay visible longer' });
        }
        if (it.menu) menuDepth(it.menu.items, 1, addId, `${p}.menu.items`, out);
      });
    });
  }
  if (prominent > MAX_PROMINENT) out.push({ level: 'error', code: 'multiple-prominent', path: 'trailing', message: 'only one prominent action is allowed' });
  if (groupCount > MAX_TOOLBAR_GROUPS) {
    out.push({ level: 'error', code: 'too-many-groups', path: 'groups', message: `${groupCount} groups; maximum is ${MAX_TOOLBAR_GROUPS}` });
  }
  if (config.overflow) menuDepth(config.overflow.items, 1, addId, 'overflow.items', out);
  return out;
}

/** Applies a validation mode. Returns the issues to log (warn) and throws for errors in 'throw' mode. */
export function reportIssues(
  issues: ValidationIssue[], mode: 'warn' | 'throw' | 'off', seen: Set<string>,
  log: (msg: string) => void = (m) => console.warn(m),
): void {
  if (mode === 'off') return;
  const errors = issues.filter((i) => i.level === 'error');
  for (const i of issues) {
    const key = `${i.code}@${i.path}`;
    if (mode === 'throw' && i.level === 'error') continue;
    if (seen.has(key)) continue;
    seen.add(key);
    log(`[pure-ui] ${i.code} at ${i.path}: ${i.message}`);
  }
  if (mode === 'throw' && errors.length) {
    throw new Error('[pure-ui] ' + errors.map((e) => `${e.code} at ${e.path}: ${e.message}`).join('; '));
  }
}
