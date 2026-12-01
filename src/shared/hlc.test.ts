import { describe, expect, it } from 'vitest';
import { Hlc } from './hlc.ts';

describe('Hlc', () => {
  it('orders ticks within the same millisecond by counter', () => {
    const h = new Hlc('a', () => 1000);
    const t1 = h.tick();
    const t2 = h.tick();
    expect(Hlc.compare(t1, t2)).toBeLessThan(0);
    expect(Hlc.physical(t1)).toBe(1000);
  });

  it('never goes backwards when the wall clock does', () => {
    let wall = 5000;
    const h = new Hlc('a', () => wall);
    const t1 = h.tick();
    wall = 4000;
    expect(Hlc.compare(h.tick(), t1)).toBeGreaterThan(0);
  });

  it('folds received clocks in', () => {
    const h = new Hlc('a', () => 1000);
    h.receive(new Hlc('b', () => 5000).tick());
    const t = h.tick();
    expect(Hlc.physical(t)).toBe(5000);
    expect(Hlc.compare(t, Hlc.format(5000, 0, 'b'))).toBeGreaterThan(0);
  });

  it('compares as plain strings', () => {
    expect(Hlc.format(1, 0, 'a') < Hlc.format(2, 0, 'a')).toBe(true);
    expect(Hlc.format(36 ** 5, 0, 'a') > Hlc.format(36 ** 5 - 1, 9, 'z')).toBe(true);
  });

  it('clamps clocks that are too far ahead', () => {
    const future = new Hlc('x', () => 9e12).tick();
    expect(Hlc.physical(Hlc.clamp(future, 2000))).toBe(2000);
    const fine = Hlc.format(1500, 3, 'x');
    expect(Hlc.clamp(fine, 2000)).toBe(fine);
  });

  it('restores its state from the last clock it produced', () => {
    const a = new Hlc('a', () => 1000);
    a.tick();
    const last = a.tick();
    const b = Hlc.restore('a', last, () => 1000);
    expect(Hlc.compare(b.tick(), last)).toBeGreaterThan(0);
  });
});
