export * from './common';
import type { TraitsSnapshot } from '../common/types.ts';
import { DEFAULT_TRAITS } from './common';

export function readTraits(_tc?: any): TraitsSnapshot {
  return { ...DEFAULT_TRAITS };
}
/** Android: static defaults; traitsChange never fires. */
export function observeTraits(_controller?: any, _onChange?: any, _fallbackOwner?: any): () => void {
  return () => {};
}
export function availabilityReport(): Record<string, boolean> {
  return {};
}
