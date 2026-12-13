import mongoose from 'mongoose';
import { buildUtcDayRange, getPeriodStart, toUtcDateKey } from '../domain/buckets.js';
import { calculateAverageLatency, calculateUptimePercentage } from '../domain/uptime.js';
import { CheckResult } from '../models/CheckResult.js';
import { DailyStat } from '../models/DailyStat.js';
import { Monitor } from '../models/Monitor.js';
import { AppError } from '../utils/AppError.js';

async function ensureMonitorInWorkspace(workspaceId, monitorId) {
  const monitor = await Monitor.findOne({ _id: monitorId, workspaceId })
    .select('_id name')
    .lean();
  if (!monitor) {
    throw new AppError(404, 'MONITOR_NOT_FOUND', 'Monitor not found');
  }
  return monitor;
}

export async function getMonitorChecks(
  workspaceId,
  monitorId,
  { page = 1, limit = 20, period = '24h', ok = 'all' }
) {
  await ensureMonitorInWorkspace(workspaceId, monitorId);

  const filter = {
    workspaceId: new mongoose.Types.ObjectId(workspaceId),
    monitorId: new mongoose.Types.ObjectId(monitorId),
  };

  if (period !== 'all') {
    filter.checkedAt = { $gte: getPeriodStart(period) };
  }
  if (ok === 'true') filter.ok = true;
  if (ok === 'false') filter.ok = false;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    CheckResult.find(filter).sort({ checkedAt: -1 }).skip(skip).limit(limit).lean(),
    CheckResult.countDocuments(filter),
  ]);

  return {
    items: items.map((c) => ({
      id: String(c._id),
      monitorId: String(c.monitorId),
      checkedAt: c.checkedAt,
      ok: c.ok,
      statusCode: c.statusCode,
      latencyMs: c.latencyMs,
      errorType: c.errorType,
      errorMessage: c.errorMessage,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function aggregateRawWindow(workspaceObjId, monitorObjId, since) {
  const [row] = await CheckResult.aggregate([
    {
      $match: {
        workspaceId: workspaceObjId,
        monitorId: monitorObjId,
        checkedAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: null,
        totalChecks: { $sum: 1 },
        okChecks: { $sum: { $cond: ['$ok', 1, 0] } },
        latencySumMs: { $sum: { $cond: ['$ok', '$latencyMs', 0] } },
      },
    },
  ]);

  const totalChecks = row?.totalChecks || 0;
  const okChecks = row?.okChecks || 0;
  const latencySumMs = row?.latencySumMs || 0;
  return {
    totalChecks,
    okChecks,
    failedChecks: totalChecks - okChecks,
    uptimePercentage: calculateUptimePercentage(okChecks, totalChecks),
    avgLatencyMs: calculateAverageLatency(latencySumMs, okChecks),
  };
}

async function aggregate90dWindow(workspaceObjId, monitorObjId, now) {
  const { startDate } = buildUtcDayRange(90, now);
  const [rollupRow] = await DailyStat.aggregate([
    {
      $match: {
        workspaceId: workspaceObjId,
        monitorId: monitorObjId,
        date: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: null,
        totalChecks: { $sum: '$totalChecks' },
        okChecks: { $sum: '$okChecks' },
        latencySumMs: { $sum: '$latencySumMs' },
      },
    },
  ]);

  if (rollupRow && rollupRow.totalChecks > 0) {
    const totalChecks = rollupRow.totalChecks;
    const okChecks = rollupRow.okChecks;
    return {
      totalChecks,
      okChecks,
      failedChecks: totalChecks - okChecks,
      uptimePercentage: calculateUptimePercentage(okChecks, totalChecks),
      avgLatencyMs: calculateAverageLatency(rollupRow.latencySumMs, okChecks),
      source: 'daily_rollup',
    };
  }

  // Bounded 30-day raw fallback if daily rollups have not yet populated
  const fallback = await aggregateRawWindow(
    workspaceObjId,
    monitorObjId,
    getPeriodStart('30d', now)
  );
  return { ...fallback, source: 'raw_30d_fallback' };
}

export async function getMonitorStats(workspaceId, monitorId, { period = '24h' } = {}) {
  await ensureMonitorInWorkspace(workspaceId, monitorId);

  const now = new Date();
  const workspaceObjId = new mongoose.Types.ObjectId(workspaceId);
  const monitorObjId = new mongoose.Types.ObjectId(monitorId);
  const periodStart = getPeriodStart(period, now);

  const [summary24h, summary7d, summary30d, summary90d, dailyRaw, latencyPoints, statusBuckets] =
    await Promise.all([
      aggregateRawWindow(workspaceObjId, monitorObjId, getPeriodStart('24h', now)),
      aggregateRawWindow(workspaceObjId, monitorObjId, getPeriodStart('7d', now)),
      aggregateRawWindow(workspaceObjId, monitorObjId, getPeriodStart('30d', now)),
      aggregate90dWindow(workspaceObjId, monitorObjId, now),
      period === '90d'
        ? DailyStat.find({
            workspaceId: workspaceObjId,
            monitorId: monitorObjId,
            date: { $gte: buildUtcDayRange(90, now).startDate },
          })
            .sort({ date: 1 })
            .lean()
        : CheckResult.aggregate([
            {
              $match: {
                workspaceId: workspaceObjId,
                monitorId: monitorObjId,
                checkedAt: { $gte: periodStart },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: { format: '%Y-%m-%d', date: '$checkedAt', timezone: 'UTC' },
                },
                totalChecks: { $sum: 1 },
                okChecks: { $sum: { $cond: ['$ok', 1, 0] } },
                latencySumMs: { $sum: { $cond: ['$ok', '$latencyMs', 0] } },
              },
            },
            { $sort: { _id: 1 } },
          ]),
      CheckResult.find({
        workspaceId: workspaceObjId,
        monitorId: monitorObjId,
        checkedAt: { $gte: periodStart },
      })
        .select('checkedAt latencyMs ok statusCode')
        .sort({ checkedAt: -1 })
        .limit(60)
        .lean(),
      CheckResult.aggregate([
        {
          $match: {
            workspaceId: workspaceObjId,
            monitorId: monitorObjId,
            checkedAt: { $gte: periodStart },
          },
        },
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  {
                    case: { $and: [{ $gte: ['$statusCode', 200] }, { $lt: ['$statusCode', 300] }] },
                    then: '2xx',
                  },
                  {
                    case: { $and: [{ $gte: ['$statusCode', 300] }, { $lt: ['$statusCode', 400] }] },
                    then: '3xx',
                  },
                  {
                    case: { $and: [{ $gte: ['$statusCode', 400] }, { $lt: ['$statusCode', 500] }] },
                    then: '4xx',
                  },
                  {
                    case: { $gte: ['$statusCode', 500] },
                    then: '5xx',
                  },
                ],
                default: 'network_error',
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

  const dailyUptime = dailyRaw.map((entry) => {
    const dateKey = entry.date ? toUtcDateKey(entry.date) : entry._id;
    return {
      date: dateKey,
      totalChecks: entry.totalChecks,
      okChecks: entry.okChecks,
      uptimePercentage: calculateUptimePercentage(entry.okChecks, entry.totalChecks),
      avgLatencyMs: calculateAverageLatency(entry.latencySumMs, entry.okChecks),
    };
  });

  const activeSummary =
    period === '24h'
      ? summary24h
      : period === '7d'
        ? summary7d
        : period === '30d'
          ? summary30d
          : summary90d;

  return {
    period,
    summary: activeSummary,
    windows: {
      '24h': summary24h,
      '7d': summary7d,
      '30d': summary30d,
      '90d': summary90d,
    },
    dailyUptime,
    latencyHistory: latencyPoints.reverse().map((p) => ({
      checkedAt: p.checkedAt,
      latencyMs: p.latencyMs,
      ok: p.ok,
      statusCode: p.statusCode,
    })),
    statusDistribution: statusBuckets.map((b) => ({
      bucket: b._id,
      count: b.count,
    })),
  };
}
