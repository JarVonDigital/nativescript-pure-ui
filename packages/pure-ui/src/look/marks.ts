/** The ticks of a ring, lit from the top round: 40 of them, so 1 of 4 lights 10. Anything done lights at least one. */
export function ringTicks(value: number, total: number, count = 40): boolean[] {
  const share = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
  const lit = share > 0 ? Math.max(1, share < 1 ? Math.min(count - 1, Math.round(share * count)) : count) : 0;
  return Array.from({ length: count }, (_, i) => i < lit);
}

/** Heights in percent for a row of bars. The busiest day fills its track. */
export function barHeights(values: readonly number[]): number[] {
  const most = Math.max(1, ...values);
  return values.map((v) => Math.round((Math.max(0, v) / most) * 100));
}

/** The still sound wave on the app's Ask card: tallest in the middle, fading to the sides. */
export const ASK_WAVE: readonly { height: number; opacity: number }[] = Array.from({ length: 35 }, (_, i) => {
  const away = Math.abs(i - 17);
  return { height: Math.round(8 + Math.max(0, 1 - away / 19) * (26 + 38 * Math.abs(Math.sin(i * 1.35)))), opacity: Math.max(0.25, 1 - away / 22) };
});
