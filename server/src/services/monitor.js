import { getEnv } from '../config/env.js';
import { validateTargetUrl } from '../domain/urlPolicy.js';
import { CheckResult } from '../models/CheckResult.js';
import { DailyStat } from '../models/DailyStat.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';
import { AppError } from '../utils/AppError.js';
import { encryptSecret } from '../utils/secretCipher.js';
import { escapeRegex } from '../validators/common.js';
import { runSingleMonitorCheck } from '../jobs/checker.js';

const MASKED_SECRET = '********';
const activeManualChecks = new Set();

export function serializeMonitor(doc) {
  return {
    id: String(doc._id),
    workspaceId: String(doc.workspaceId),
    name: doc.name,
    url: doc.url,
    method: doc.method,
    headers: (doc.headers || []).map((h) => ({
      key: h.key,
      value: MASKED_SECRET,
    })),
    hasBody: Boolean(doc.body && doc.body.length > 0),
    expectedStatus: doc.expectedStatus,
    assertContains: doc.assertContains || '',
    timeoutMs: doc.timeoutMs,
    intervalSec: doc.intervalSec,
    failureThreshold: doc.failureThreshold,
    recoveryThreshold: doc.recoveryThreshold,
    isPublic: doc.isPublic,
    status: doc.status,
    lastStatus: doc.lastStatus,
    lastCheckedAt: doc.lastCheckedAt,
    lastLatencyMs: doc.lastLatencyMs,
    consecutiveFailures: doc.consecutiveFailures,
    consecutiveSuccesses: doc.consecutiveSuccesses,
    nextCheckAt: doc.nextCheckAt,
    createdBy: String(doc.createdBy),
    createdAt: doc.createdAt,
  };
}

function mergeMaskedHeaders(incomingHeaders, existingHeaders = [], encryptionKey) {
  const existingMap = new Map();
  for (const h of existingHeaders) {
    existingMap.set(h.key.toLowerCase(), h.value);
  }
  return incomingHeaders.map((h) => {
    const cleanKey = h.key.trim();
    if (h.value === '' || h.value === MASKED_SECRET) {
      const prev = existingMap.get(cleanKey.toLowerCase());
      if (prev !== undefined) {
        return { key: cleanKey, value: prev };
      }
    }
    return { key: cleanKey, value: encryptSecret(h.value, encryptionKey) };
  });
}

export async function createMonitor(workspaceId, userId, data) {
  const env = getEnv();
  const count = await Monitor.countDocuments({ workspaceId });
  if (count >= env.MAX_MONITORS_PER_WORKSPACE) {
    throw new AppError(
      400,
      'MONITOR_LIMIT_REACHED',
      `Maximum ${env.MAX_MONITORS_PER_WORKSPACE} monitors allowed per workspace`
    );
  }

  const urlCheck = validateTargetUrl(data.url, {
    allowPrivateTargets: env.ALLOW_PRIVATE_TARGETS,
  });
  if (!urlCheck.valid) {
    throw new AppError(400, 'INVALID_MONITOR_URL', urlCheck.reason);
  }

  const encryptedHeaders = (data.headers || []).map((h) => ({
    key: h.key.trim(),
    value: encryptSecret(h.value, env.MONITOR_ENCRYPTION_KEY),
  }));
  const encryptedBody =
    data.method === 'POST' && data.body
      ? encryptSecret(data.body, env.MONITOR_ENCRYPTION_KEY)
      : '';

  const monitor = await Monitor.create({
    workspaceId,
    name: data.name.trim(),
    url: urlCheck.url,
    method: data.method,
    headers: encryptedHeaders,
    body: encryptedBody,
    expectedStatus: data.expectedStatus,
    assertContains: data.assertContains || '',
    timeoutMs: data.timeoutMs,
    intervalSec: data.intervalSec,
    failureThreshold: data.failureThreshold,
    recoveryThreshold: data.recoveryThreshold,
    isPublic: data.isPublic,
    status: 'active',
    lastStatus: 'unknown',
    nextCheckAt: new Date(),
    createdBy: userId,
  });

  return serializeMonitor(monitor.toObject());
}

const ALLOWED_SORT_FIELDS = {
  createdAt: 'createdAt',
  name: 'name',
  lastCheckedAt: 'lastCheckedAt',
  lastLatencyMs: 'lastLatencyMs',
};

export async function listMonitors(
  workspaceId,
  { page = 1, limit = 20, search, status = 'all', lastStatus = 'all', sortBy = 'createdAt', sortOrder = 'desc' }
) {
  const filter = { workspaceId };
  if (status !== 'all') {
    filter.status = status;
  }
  if (lastStatus !== 'all') {
    filter.lastStatus = lastStatus;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { url: regex }];
  }

  const sortField = ALLOWED_SORT_FIELDS[sortBy] || 'createdAt';
  const dir = sortOrder === 'asc' ? 1 : -1;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Monitor.find(filter)
      .sort({ [sortField]: dir, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Monitor.countDocuments(filter),
  ]);

  return {
    items: items.map(serializeMonitor),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getMonitorById(workspaceId, monitorId) {
  const monitor = await Monitor.findOne({ _id: monitorId, workspaceId }).lean();
  if (!monitor) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }
  return serializeMonitor(monitor);
}

export async function updateMonitor(workspaceId, monitorId, updates) {
  const existing = await Monitor.findOne({ _id: monitorId, workspaceId });
  if (!existing) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }

  const env = getEnv();
  if (updates.url !== undefined) {
    const urlCheck = validateTargetUrl(updates.url, {
      allowPrivateTargets: env.ALLOW_PRIVATE_TARGETS,
    });
    if (!urlCheck.valid) {
      throw new AppError(400, 'INVALID_MONITOR_URL', urlCheck.reason);
    }
    existing.url = urlCheck.url;
  }

  const nextMethod = updates.method ?? existing.method;
  if (updates.body !== undefined && updates.body.length > 0 && nextMethod !== 'POST') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Request body is only allowed for POST monitors');
  }

  if (updates.name !== undefined) existing.name = updates.name.trim();
  if (updates.method !== undefined) {
    existing.method = updates.method;
    if (updates.method !== 'POST') {
      existing.body = '';
    }
  }
  if (updates.body !== undefined) {
    existing.body =
      nextMethod === 'POST' && updates.body
        ? encryptSecret(updates.body, env.MONITOR_ENCRYPTION_KEY)
        : '';
  }
  if (updates.headers !== undefined) {
    existing.headers = mergeMaskedHeaders(
      updates.headers,
      existing.headers,
      env.MONITOR_ENCRYPTION_KEY
    );
  }
  if (updates.expectedStatus !== undefined) existing.expectedStatus = updates.expectedStatus;
  if (updates.assertContains !== undefined) existing.assertContains = updates.assertContains;
  if (updates.timeoutMs !== undefined) existing.timeoutMs = updates.timeoutMs;
  if (updates.intervalSec !== undefined) existing.intervalSec = updates.intervalSec;
  if (updates.failureThreshold !== undefined) existing.failureThreshold = updates.failureThreshold;
  if (updates.recoveryThreshold !== undefined) existing.recoveryThreshold = updates.recoveryThreshold;
  if (updates.isPublic !== undefined) existing.isPublic = updates.isPublic;

  await existing.save();
  return serializeMonitor(existing.toObject());
}

export async function deleteMonitor(workspaceId, monitorId) {
  const deleted = await Monitor.findOneAndDelete({ _id: monitorId, workspaceId }).lean();
  if (!deleted) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }
  await Promise.all([
    CheckResult.deleteMany({ monitorId, workspaceId }),
    Incident.deleteMany({ monitorId, workspaceId }),
    DailyStat.deleteMany({ monitorId, workspaceId }),
  ]);
}

export async function pauseMonitor(workspaceId, monitorId) {
  const monitor = await Monitor.findOneAndUpdate(
    { _id: monitorId, workspaceId },
    { $set: { status: 'paused', lockedUntil: null } },
    { returnDocument: 'after' }
  ).lean();

  if (!monitor) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }
  return serializeMonitor(monitor);
}

export async function resumeMonitor(workspaceId, monitorId) {
  const monitor = await Monitor.findOneAndUpdate(
    { _id: monitorId, workspaceId },
    { $set: { status: 'active', nextCheckAt: new Date(), lockedUntil: null } },
    { returnDocument: 'after' }
  ).lean();

  if (!monitor) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }
  return serializeMonitor(monitor);
}

export async function checkMonitorNow(workspaceId, monitorId) {
  const key = String(monitorId);
  if (activeManualChecks.has(key)) {
    throw new AppError(
      409,
      'CHECK_IN_PROGRESS',
      'A manual check for this monitor is already in progress'
    );
  }

  const monitor = await Monitor.findOne({ _id: monitorId, workspaceId }).lean();
  if (!monitor) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }

  if (monitor.status === 'paused') {
    throw new AppError(
      409,
      'MONITOR_PAUSED',
      'Cannot run a check on a paused monitor. Resume the monitor first.'
    );
  }

  activeManualChecks.add(key);
  try {
    const result = await runSingleMonitorCheck(monitor, { manual: true });
    return result;
  } finally {
    activeManualChecks.delete(key);
  }
}
