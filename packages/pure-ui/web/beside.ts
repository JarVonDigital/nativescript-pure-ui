/** Puts something fixed under what it belongs to, or over it when there is no room, always inside the window. */
export function beside(thing: HTMLElement, at: DOMRect, options: { gap?: number; width?: boolean; /** Over it when it is low on the screen, where a phone's menu lies. */ clear?: boolean } = {}): void {
  const gap = options.gap ?? 6;
  if (options.width) thing.style.width = `${at.width}px`;
  const { offsetWidth: width, offsetHeight: height } = thing;
  const left = at.left + width > innerWidth - 12 ? at.right - width : at.left;
  const low = at.bottom + gap + height > innerHeight - 12 && at.top > innerHeight - at.bottom;
  const top = low || (options.clear && at.top > innerHeight * 0.6) ? at.top - gap - height : at.bottom + gap;
  thing.style.left = `${Math.max(12, Math.min(left, innerWidth - width - 12))}px`;
  thing.style.top = `${Math.max(12, Math.min(top, innerHeight - height - 12))}px`;
}
