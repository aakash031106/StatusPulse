import { getEnv } from '../config/env.js';
import { toUtcDayStart } from '../domain/buckets.js';
import { deriveMonitorState } from '../domain/deriveState.js';
import { evaluateResponse } from '../domain/evaluateResponse.js';
import { CheckResult } from '../models/CheckResult.js';
import { DailyStat } from '../models/DailyStat.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';
import { safeHttpRequest } from '../net/safeHttpClient.js';
import { autoResolveActiveIncident, openIncidentIfNeeded } from '../services/incident.js';
import { decryptSecret } from '../utils/secretCipher.js';

export async function runSingleMonitorCheck(
  monitor,
  { manual = false, httpRequest = safeHttpRequest, env = getEnv() } = {}
) {
  const checkedAt = new Date();
  const decryptedHeaders = (monitor.headers || []).map((h) => ({
    key: h.key,
    value: decryptSecret(h.value, env.MONITOR_ENCRYPTION_KEY),
  }));
  const decryptedBody = monitor.body
    ? decryptSecret(monitor.body, env.MONITOR_ENCRYPTION_KEY)
    : '';

  const rawOutcome = await httpRequest(
    {
      url: monitor.url,
      method: monitor.method,
      headers: decryptedHeaders,
      body: decryptedBody,
      timeoutMs: monitor.timeoutMs || 10000,
      rejectRedirects: true,
    },
    { allowPrivateTargets: env.ALLOW_PRIVATE_TARGETS }
  );

  const evaluation = evaluateResponse(rawOutcome, monitor);
  const latencyMs = rawOutcome.latencyMs ?? 0;

  const checkDoc = await CheckResult.create({
    monitorId: monitor._id,
    workspaceId: monitor.workspaceId,
    checkedAt,
    ok: evaluation.ok,
    statusCode: evaluation.statusCode,
    latencyMs,
    errorType: evaluation.errorType,
    errorMessage: evaluation.errorMessage,
  });

  // Update daily statistics atomically for the UTC day
  const utcDay = toUtcDayStart(checkedAt);
  await DailyStat.updateOne(
    { monitorId: monitor._id, date: utcDay },
    {
      $setOnInsert: { workspaceId: monitor.workspaceId },
      $inc: {
        totalChecks: 1,
        okChecks: evaluation.ok ? 1 : 0,
        latencySumMs: evaluation.ok ? latencyMs : 0,
      },
    },
    { upsert: true }
  );

  const activeIncident = await Incident.findOne({
    workspaceId: monitor.workspaceId,
    monitorId: monitor._id,
    isActive: true,
  })
    .select('_id')
    .lean();

  const nextState = deriveMonitorState({
    ok: evaluation.ok,
    previousConsecutiveFailures: monitor.consecutiveFailures || 0,
    previousConsecutiveSuccesses: monitor.consecutiveSuccesses || 0,
    failureThreshold: monitor.failureThreshold || 3,
    recoveryThreshold: monitor.recoveryThreshold || 2,
    hasActiveIncident: Boolean(activeIncident),
    intervalSec: monitor.intervalSec || 60,
    checkedAt,
  });

  const monitorUpdate = {
    lastStatus: nextState.lastStatus,
    lastCheckedAt: checkedAt,
    lastLatencyMs: latencyMs,
    consecutiveFailures: nextState.consecutiveFailures,
    consecutiveSuccesses: nextState.consecutiveSuccesses,
  };
  if (!manual) {
    monitorUpdate.nextCheckAt = nextState.nextCheckAt;
    monitorUpdate.lockedUntil = null;
  }

  await Monitor.updateOne({ _id: monitor._id }, { $set: monitorUpdate });

  let incidentAction = null;
  if (nextState.shouldOpenIncident) {
    const opened = await openIncidentIfNeeded({
      workspaceId: monitor.workspaceId,
      monitor,
      cause: evaluation.errorMessage || `HTTP ${evaluation.statusCode ?? 'error'}`,
      checkedAt,
    });
    if (opened.created) {
      incidentAction = { type: 'opened', incidentId: opened.incident?.id };
    }
  } else if (nextState.shouldResolveIncident) {
    const resolved = await autoResolveActiveIncident({
      workspaceId: monitor.workspaceId,
      monitor,
      checkedAt,
    });
    if (resolved) {
      incidentAction = { type: 'resolved', incidentId: resolved.id };
    }
  }

  return {
    check: {
      id: String(checkDoc._id),
      monitorId: String(monitor._id),
      checkedAt,
      ok: evaluation.ok,
      statusCode: evaluation.statusCode,
      latencyMs,
      errorType: evaluation.errorType,
      errorMessage: evaluation.errorMessage,
    },
    monitorStatus: nextState.lastStatus,
    consecutiveFailures: nextState.consecutiveFailures,
    consecutiveSuccesses: nextState.consecutiveSuccesses,
    incidentAction,
  };
}
