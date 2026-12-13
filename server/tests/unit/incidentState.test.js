import { describe, expect, it } from 'vitest';
import { deriveMonitorState } from '../../src/domain/deriveState.js';

describe('deriveMonitorState incident & recovery transitions', () => {
  const now = new Date('2026-12-13T10:00:00.000Z');

  it('marks degraded before failureThreshold and opens incident at threshold', () => {
    const f1 = deriveMonitorState({
      ok: false,
      previousConsecutiveFailures: 0,
      failureThreshold: 3,
      hasActiveIncident: false,
      checkedAt: now,
    });
    expect(f1.consecutiveFailures).toBe(1);
    expect(f1.lastStatus).toBe('degraded');
    expect(f1.shouldOpenIncident).toBe(false);

    const f3 = deriveMonitorState({
      ok: false,
      previousConsecutiveFailures: 2,
      failureThreshold: 3,
      hasActiveIncident: false,
      checkedAt: now,
    });
    expect(f3.consecutiveFailures).toBe(3);
    expect(f3.lastStatus).toBe('down');
    expect(f3.shouldOpenIncident).toBe(true);
  });

  it('does not open duplicate incident when an active incident already exists', () => {
    const f4 = deriveMonitorState({
      ok: false,
      previousConsecutiveFailures: 3,
      failureThreshold: 3,
      hasActiveIncident: true,
      checkedAt: now,
    });
    expect(f4.shouldOpenIncident).toBe(false);
    expect(f4.lastStatus).toBe('down');
  });

  it('resolves active incident only after recoveryThreshold consecutive successes', () => {
    const s1 = deriveMonitorState({
      ok: true,
      previousConsecutiveSuccesses: 0,
      recoveryThreshold: 2,
      hasActiveIncident: true,
      checkedAt: now,
    });
    expect(s1.consecutiveSuccesses).toBe(1);
    expect(s1.shouldResolveIncident).toBe(false);
    expect(s1.lastStatus).toBe('degraded');

    const s2 = deriveMonitorState({
      ok: true,
      previousConsecutiveSuccesses: 1,
      recoveryThreshold: 2,
      hasActiveIncident: true,
      checkedAt: now,
    });
    expect(s2.consecutiveSuccesses).toBe(2);
    expect(s2.shouldResolveIncident).toBe(true);
    expect(s2.lastStatus).toBe('operational');
    expect(s2.nextCheckAt.toISOString()).toBe('2026-12-13T10:01:00.000Z');
  });
});
