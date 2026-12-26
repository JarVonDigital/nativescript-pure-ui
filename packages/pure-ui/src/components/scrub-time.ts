/** Seconds as m:ss (h:mm:ss from an hour). */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s % 60).padStart(2, '0');
}

/** Elapsed and remaining time as a player shows them. They always add up to the whole length. */
export function scrubTimes(position: number, duration: number): { elapsed: string; remaining: string } {
  const at = Math.floor(Math.max(0, Math.min(position, duration)) || 0);
  return { elapsed: clock(at), remaining: duration > 0 ? '-' + clock(Math.floor(duration) - at) : '' };
}
