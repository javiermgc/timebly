import { describe, expect, it } from 'vitest';
import { validSettings, zDate, zLengthMin, zPush, zTitle } from './schemas.ts';
import { DEFAULT_SETTINGS } from './types.ts';
import { createOp, uuid } from './test-utils.ts';

describe('schemas', () => {
  it('validates titles', () => {
    expect(zTitle.safeParse('  a  ').data).toBe('a');
    expect(zTitle.safeParse('   ').success).toBe(false);
    expect(zTitle.safeParse('x'.repeat(201)).success).toBe(false);
    expect(zTitle.safeParse('<b>x</b>').data).toBe('<b>x</b>');
  });

  it('validates dates and lengths', () => {
    expect(zDate.safeParse('2026-12-01').success).toBe(true);
    expect(zDate.safeParse('2026-02-30').success).toBe(false);
    expect(zLengthMin.safeParse(17).success).toBe(false);
    expect(zLengthMin.safeParse(25).success).toBe(true);
    expect(zLengthMin.safeParse(605).success).toBe(false);
  });

  it('validates pushes', () => {
    expect(zPush.safeParse({ clientId: 'c1', ops: [createOp(uuid(), { title: 'A' })] }).success).toBe(true);
    expect(zPush.safeParse({ clientId: 'c1', ops: [] }).success).toBe(false);
    const bad = createOp(uuid(), { title: 'A', lengthMin: 17 });
    expect(zPush.safeParse({ clientId: 'c1', ops: [bad] }).success).toBe(false);
  });

  it('checks the day span of merged settings', () => {
    expect(validSettings(DEFAULT_SETTINGS)).toBe(true);
    expect(validSettings({ ...DEFAULT_SETTINGS, dayStartHour: 20 })).toBe(false);
  });
});
