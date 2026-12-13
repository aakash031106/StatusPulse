import { describe, expect, it } from 'vitest';
import { buildUtcDayRange, getPeriodStart, toUtcDateKey, toUtcDayStart } from '../../src/domain/buckets.js';
import { calculateAverageLatency, calculateUptimePercentage } from '../../src/domain/uptime.js';

describe('uptime & UTC bucket helpers', () => {
  it('returns null when totalChecks is 0 instead of fabricating uptime', () => {
    expect(calculateUptimePercentage(0, 0)).toBeNull();
    expect(calculateAverageLatency(0, 0)).toBeNull();
  });

  it('calculates uptime percentage and average latency accurately', () => {
    expect(calculateUptimePercentage(199, 200)).toBe(99.5);
    expect(calculateUptimePercentage(3, 3)).toBe(100);
    expect(calculateAverageLatency(450, 3)).toBe(150);
  });

  it('computes UTC day boundaries and date keys accurately', () => {
    const dt = new Date('2026-12-13T23:59:59.999Z');
    expect(toUtcDayStart(dt).toISOString()).toBe('2026-12-13T00:00:00.000Z');
    expect(toUtcDateKey(dt)).toBe('2026-12-13');

    const range = buildUtcDayRange(3, dt);
    expect(range.keys).toEqual(['2026-12-11', '2026-12-12', '2026-12-13']);
    expect(getPeriodStart('24h', dt).toISOString()).toBe('2026-12-12T23:59:59.999Z');
  });
});
