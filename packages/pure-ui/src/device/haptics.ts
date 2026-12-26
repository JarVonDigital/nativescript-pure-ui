// iOS haptics No-ops off iOS.
import { isIOS } from '@nativescript/core';

export type HapticKind = 'prepare' | 'selection' | 'soft' | 'rigid' | 'success' | 'warning';

let selection: UISelectionFeedbackGenerator | undefined;
let soft: UIImpactFeedbackGenerator | undefined;
let rigid: UIImpactFeedbackGenerator | undefined;
let notice: UINotificationFeedbackGenerator | undefined;
let last = 0;

export function playHaptic(kind: HapticKind): void {
  if (!isIOS) return;
  const now = Date.now();
  if (kind !== 'prepare' && now - last < 25) return; // rate-limit
  try {
    if (kind === 'prepare') {
      selection ??= UISelectionFeedbackGenerator.new();
      selection.prepare();
      return;
    }
    last = now;
    if (kind === 'selection') { selection ??= UISelectionFeedbackGenerator.new(); selection.selectionChanged(); selection.prepare(); }
    else if (kind === 'soft') { soft ??= UIImpactFeedbackGenerator.alloc().initWithStyle(UIImpactFeedbackStyle.Light); soft.impactOccurred(); }
    else if (kind === 'success' || kind === 'warning') { notice ??= UINotificationFeedbackGenerator.new(); notice.notificationOccurred(kind === 'success' ? UINotificationFeedbackType.Success : UINotificationFeedbackType.Warning); }
    else { rigid ??= UIImpactFeedbackGenerator.alloc().initWithStyle(UIImpactFeedbackStyle.Rigid); rigid.impactOccurred(); }
  } catch { /* haptics unavailable */ }
}
