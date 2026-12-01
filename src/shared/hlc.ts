/**
 * Hybrid logical clock. Format `${physicalMs base36, 9 chars}:${counter base36, 4 chars}:${nodeId}`,
 * so plain string comparison orders clocks.
 */
export class Hlc {
  readonly nodeId: string;
  private readonly now: () => number;
  private last = 0;
  private counter = 0;

  constructor(nodeId: string, now: () => number = Date.now) {
    this.nodeId = nodeId;
    this.now = now;
  }

  static format(ms: number, counter: number, nodeId: string): string {
    return `${Math.floor(ms).toString(36).padStart(9, '0')}:${counter.toString(36).padStart(4, '0')}:${nodeId}`;
  }

  static parse(h: string): { ms: number; counter: number; nodeId: string } {
    const [ms = '0', counter = '0', ...node] = h.split(':');
    return { ms: parseInt(ms, 36), counter: parseInt(counter, 36), nodeId: node.join(':') };
  }

  static physical(h: string): number {
    return Hlc.parse(h).ms;
  }

  static compare(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  static max(...clocks: (string | undefined)[]): string {
    return clocks.reduce<string>((m, c) => (c != null && c > m ? c : m), '');
  }

  /** Re-stamps a clock whose physical part is beyond `maxPhysical` (keeps counter and node). */
  static clamp(h: string, maxPhysical: number): string {
    const p = Hlc.parse(h);
    return p.ms > maxPhysical ? Hlc.format(maxPhysical, p.counter, p.nodeId) : h;
  }

  /** Rebuilds a clock that continues after the last clock it produced. */
  static restore(nodeId: string, lastClock: string | undefined, now: () => number = Date.now): Hlc {
    const h = new Hlc(nodeId, now);
    if (lastClock) {
      const p = Hlc.parse(lastClock);
      h.last = p.ms;
      h.counter = p.counter;
    }
    return h;
  }

  /** Clock for a local event. */
  tick(): string {
    const wall = this.now();
    if (wall > this.last) {
      this.last = wall;
      this.counter = 0;
    } else {
      this.counter++;
    }
    return Hlc.format(this.last, this.counter, this.nodeId);
  }

  /** Folds a clock received from elsewhere into this clock. */
  receive(remote: string): void {
    const r = Hlc.parse(remote);
    const wall = this.now();
    const p = Math.max(wall, this.last, r.ms);
    if (p === this.last && p === r.ms) this.counter = Math.max(this.counter, r.counter) + 1;
    else if (p === this.last) this.counter++;
    else if (p === r.ms) this.counter = r.counter + 1;
    else this.counter = 0;
    this.last = p;
  }

  current(): string {
    return Hlc.format(this.last, this.counter, this.nodeId);
  }
}
