import { describe, expect, it } from 'vitest';
import { DEFAULT_PORT, resolvePort } from '../../src/server/port.ts';

describe('resolvePort', () => {
  it('defaults to 9889 when PORT is unset or blank', () => {
    expect(DEFAULT_PORT).toBe(9889);
    expect(resolvePort({})).toBe(9889);
    expect(resolvePort({ PORT: '' })).toBe(9889);
    expect(resolvePort({ PORT: '  ' })).toBe(9889);
  });

  it('uses PORT when set', () => {
    expect(resolvePort({ PORT: '3000' })).toBe(3000);
    expect(resolvePort({ PORT: ' 8137 ' })).toBe(8137);
  });

  it('rejects values that are not a valid port', () => {
    expect(() => resolvePort({ PORT: 'abc' })).toThrow(/Invalid PORT/);
    expect(() => resolvePort({ PORT: '70000' })).toThrow(/Invalid PORT/);
    expect(() => resolvePort({ PORT: '80.5' })).toThrow(/Invalid PORT/);
  });
});
