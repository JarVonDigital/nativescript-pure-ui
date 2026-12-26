import { CORNER } from './look';

/** Sizes for messages. `near` is between bubbles from one person, `apart` between people. */
export const CHAT = { near: 3, apart: 14, padX: 15, padY: 10, line: 22, maxLines: 5, photoWidth: 236, photoHeight: 168, face: 28 } as const;

/** What decides how messages sit together. */
export interface Said {
  mine: boolean;
  /** Who said it, when more than two people talk. */
  by?: string;
  /** Anything that is the same for messages of one day, such as `2026-12-25`. */
  day?: string;
}

/** Whether a message is the first and the last of a run by one person on one day. */
export function bubbleRun(list: readonly Said[], index: number): { first: boolean; last: boolean } {
  const joins = (a?: Said, b?: Said) => !!a && !!b && a.mine === b.mine && (a.by ?? '') === (b.by ?? '') && a.day === b.day;
  return { first: !joins(list[index - 1], list[index]), last: !joins(list[index], list[index + 1]) };
}

/** Corners in the order top left, top right, bottom right, bottom left. Small where a bubble meets its neighbor. */
export function bubbleCorners(mine: boolean, first: boolean, last: boolean): [number, number, number, number] {
  const { bubble: big, tail } = CORNER;
  return mine ? [big, first ? big : tail, last ? tail : big, big] : [first ? big : tail, big, big, last ? tail : big];
}

/** What a message can be answered with in one press. */
export const REACTIONS = ['👍', '❤️', '😂', '🎉'] as const;

/** Seconds as minutes and seconds, such as `0:07`. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
