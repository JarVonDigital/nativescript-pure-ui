import type { FloatingControlSpec } from '../common/types.ts';

/** Android: no-op host with the same signature. */
export class FloatingControlHost {
  onButtonTap: ((controlId: string, buttonId: string) => void) | null = null;
  constructor(_tabBar?: any, _options?: any) {}
  set(_spec: FloatingControlSpec | null): void {}
  remove(_id: string, _animated?: boolean): void {}
  relayout(): void {}
  setCovered(_covered: boolean): void {}
  bottomClearance(): { height: number; x: number; width: number } | null { return null; }
  dispose(): void {}
}
