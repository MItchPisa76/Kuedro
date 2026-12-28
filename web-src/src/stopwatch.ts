// A stopwatch that can be stopped and started again, without the page: who uses it says at every moment whether
// it runs (app/timer.ts: the challenge's). Times in milliseconds.

export class Stopwatch {
  /** the time passed while it ran */
  ms = 0;
  /** the last moment it was seen running; null: it is stopped */
  private last: number | null = null;

  /** The moment is `now`: the time since the last call counts only if it was running then too. */
  tick(now: number, running: boolean) {
    if (running && this.last !== null) this.ms += Math.max(0, now - this.last);
    this.last = running ? now : null;
  }
  /** Stopped, at this time (0: from the start). */
  set(ms = 0) { this.ms = ms; this.last = null; }
}

/** 65000 → «1:05», 3665000 → «1:01:05». */
export function timeText(ms: number): string {
  const s = Math.floor(ms / 1000), two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return (h ? `${h}:${two(m)}` : String(m)) + ":" + two(s % 60);
}
