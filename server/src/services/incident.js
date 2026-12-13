import { escapeRegex } from '../validators/common.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';
import { AppError } from '../utils/AppError.js';
import { dispatchIncidentEvent } from './notification.js';
import { logger } from '../config/logger.js';

function serializeIncident(doc, monitorMap = null) {
  const monitorRef = doc.monitorId;
  const monitorIdStr =
    monitorRef && typeof monitorRef === 'object' && monitorRef._id
      ? String(monitorRef._id)
      : String(monitorRef);

  let monitorSummary;
  if (monitorRef && typeof monitorRef === 'object' && monitorRef.name) {
    monitorSummary = {
      id: String(monitorRef._id),
      name: monitorRef.name,
      lastStatus: monitorRef.lastStatus,
    };
  } else if (monitorMap && monitorMap.has(monitorIdStr)) {
    const m = monitorMap.get(monitorIdStr);
    monitorSummary = { id: String(m._id), name: m.name, lastStatus: m.lastStatus };
  }

  return {
    id: String(doc._id),
    workspaceId: String(doc.workspaceId),
    monitorId: monitorIdStr,
    monitor: monitorSummary,
    title: doc.title,
    status: doc.status,
    isActive: doc.isActive,
    startedAt: doc.startedAt,
    acknowledgedAt: doc.acknowledgedAt,
    acknowledgedBy: doc.acknowledgedBy ? String(doc.acknowledgedBy) : null,
    resolvedAt: doc.resolvedAt,
    resolvedBy: doc.resolvedBy ? String(doc.resolvedBy) : null,
    autoResolved: doc.autoResolved,
    cause: doc.cause,
    timeline: (doc.timeline || []).map((entry) => ({
      type: entry.type,
      message: entry.message,
      authorId: entry.authorId ? String(entry.authorId) : null,
      at: entry.at,
    })),
  };
}

export async function openIncidentIfNeeded({ workspaceId, monitor, cause, checkedAt }) {
  const title = `${monitor.name} is down`;
  const cleanCause = (cause || 'Consecutive health checks failed').slice(0, 500);

  try {
    const incident = await Incident.create({
      workspaceId,
      monitorId: monitor._id,
      title,
      status: 'open',
      isActive: true,
      startedAt: checkedAt,
      cause: cleanCause,
      timeline: [
        {
          type: 'detected',
          message: `Incident opened after ${monitor.failureThreshold} consecutive failures: ${cleanCause}`,
          authorId: null,
          at: checkedAt,
        },
      ],
    });

    dispatchIncidentEvent({
      workspaceId,
      incidentId: incident._id,
      eventType: 'incident.opened',
      payload: {
        incidentId: String(incident._id),
        monitorId: String(monitor._id),
        monitorName: monitor.name,
        title: incident.title,
        status: incident.status,
        cause: incident.cause,
        startedAt: incident.startedAt,
      },
    }).catch((err) => {
      logger.warn({ err: err?.message }, 'Webhook dispatch failed on incident.opened');
    });

    return { incident: serializeIncident(incident.toObject()), created: true };
  } catch (err) {
    if (err?.code === 11000) {
      const existing = await Incident.findOne({
        workspaceId,
        monitorId: monitor._id,
        isActive: true,
      }).lean();
      return {
        incident: existing ? serializeIncident(existing) : null,
        created: false,
      };
    }
    throw err;
  }
}

export async function autoResolveActiveIncident({ workspaceId, monitor, checkedAt }) {
  const updated = await Incident.findOneAndUpdate(
    {
      workspaceId,
      monitorId: monitor._id,
      isActive: true,
    },
    {
      $set: {
        status: 'resolved',
        isActive: false,
        resolvedAt: checkedAt,
        resolvedBy: null,
        autoResolved: true,
      },
      $push: {
        timeline: {
          $each: [
            {
              type: 'recovered',
              message: `Monitor passed ${monitor.recoveryThreshold} consecutive health checks`,
              authorId: null,
              at: checkedAt,
            },
            {
              type: 'resolved',
              message: 'Incident automatically resolved upon monitor recovery',
              authorId: null,
              at: checkedAt,
            },
          ],
          $slice: -200,
        },
      },
    },
    { returnDocument: 'after' }
  )
    .populate('monitorId', 'name lastStatus')
    .lean();

  if (!updated) {
    return null;
  }

  dispatchIncidentEvent({
    workspaceId,
    incidentId: updated._id,
    eventType: 'incident.resolved',
    payload: {
      incidentId: String(updated._id),
      monitorId: String(monitor._id),
      monitorName: monitor.name,
      title: updated.title,
      status: updated.status,
      autoResolved: true,
      resolvedAt: updated.resolvedAt,
    },
  }).catch((err) => {
    logger.warn({ err: err?.message }, 'Webhook dispatch failed on incident.resolved');
  });

  return serializeIncident(updated);
}

export async function listIncidents(workspaceId, { page = 1, limit = 20, status = 'all', monitorId, search }) {
  const filter = { workspaceId };
  if (status !== 'all') {
    filter.status = status;
  }
  if (monitorId) {
    filter.monitorId = monitorId;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { cause: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Incident.find(filter)
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('monitorId', 'name lastStatus')
      .lean(),
    Incident.countDocuments(filter),
  ]);

  return {
    items: items.map((doc) => serializeIncident(doc)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getIncidentById(workspaceId, incidentId) {
  const incident = await Incident.findOne({ _id: incidentId, workspaceId })
    .populate('monitorId', 'name lastStatus')
    .lean();

  if (!incident) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
  }
  return serializeIncident(incident);
}

export async function acknowledgeIncident(workspaceId, incidentId, actorId, message) {
  const now = new Date();
  const note = message?.trim() || 'Incident acknowledged by team member';

  const updated = await Incident.findOneAndUpdate(
    {
      _id: incidentId,
      workspaceId,
      isActive: true,
      status: 'open',
    },
    {
      $set: {
        status: 'acknowledged',
        acknowledgedAt: now,
        acknowledgedBy: actorId,
      },
      $push: {
        timeline: {
          $each: [
            {
              type: 'acknowledged',
              message: note,
              authorId: actorId,
              at: now,
            },
          ],
          $slice: -200,
        },
      },
    },
    { returnDocument: 'after' }
  )
    .populate('monitorId', 'name lastStatus')
    .lean();

  if (!updated) {
    const existing = await Incident.findOne({ _id: incidentId, workspaceId })
      .select('status isActive')
      .lean();
    if (!existing) {
      throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
    }
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot acknowledge an incident in "${existing.status}" state`
    );
  }

  return serializeIncident(updated);
}

export async function addIncidentNote(workspaceId, incidentId, actorId, message) {
  const now = new Date();
  const updated = await Incident.findOneAndUpdate(
    {
      _id: incidentId,
      workspaceId,
      'timeline.199': { $exists: false },
    },
    {
      $push: {
        timeline: {
          type: 'note',
          message: message.trim(),
          authorId: actorId,
          at: now,
        },
      },
    },
    { returnDocument: 'after' }
  )
    .populate('monitorId', 'name lastStatus')
    .lean();

  if (!updated) {
    const existing = await Incident.findOne({ _id: incidentId, workspaceId })
      .select('_id timeline')
      .lean();
    if (!existing) {
      throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
    }
    throw new AppError(
      409,
      'TIMELINE_LIMIT_REACHED',
      'Incident timeline has reached the 200 entry limit'
    );
  }

  return serializeIncident(updated);
}

export async function resolveIncident(workspaceId, incidentId, actorId, message) {
  const now = new Date();
  const note = message?.trim() || 'Incident manually resolved';

  const updated = await Incident.findOneAndUpdate(
    {
      _id: incidentId,
      workspaceId,
      isActive: true,
      status: { $in: ['open', 'acknowledged'] },
    },
    {
      $set: {
        status: 'resolved',
        isActive: false,
        resolvedAt: now,
        resolvedBy: actorId,
        autoResolved: false,
      },
      $push: {
        timeline: {
          $each: [
            {
              type: 'resolved',
              message: note,
              authorId: actorId,
              at: now,
            },
          ],
          $slice: -200,
        },
      },
    },
    { returnDocument: 'after' }
  )
    .populate('monitorId', 'name lastStatus')
    .lean();

  if (!updated) {
    const existing = await Incident.findOne({ _id: incidentId, workspaceId })
      .select('status isActive')
      .lean();
    if (!existing) {
      throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
    }
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      'Incident is already resolved'
    );
  }

  // Also reset monitor failure counters cleanly if currently down
  const monitor = await Monitor.findOneAndUpdate(
    { _id: updated.monitorId?._id || updated.monitorId, workspaceId },
    {
      $set: {
        consecutiveFailures: 0,
        lastStatus: 'operational',
      },
    },
    { returnDocument: 'after' }
  ).lean();

  dispatchIncidentEvent({
    workspaceId,
    incidentId: updated._id,
    eventType: 'incident.resolved',
    payload: {
      incidentId: String(updated._id),
      monitorId: String(updated.monitorId?._id || updated.monitorId),
      monitorName: monitor?.name || updated.monitorId?.name || 'Monitor',
      title: updated.title,
      status: updated.status,
      autoResolved: false,
      resolvedAt: updated.resolvedAt,
    },
  }).catch((err) => {
    logger.warn({ err: err?.message }, 'Webhook dispatch failed on manual incident.resolved');
  });

  return serializeIncident(updated);
}
