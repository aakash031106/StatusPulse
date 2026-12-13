import mongoose from 'mongoose';
import { getPeriodStart } from '../domain/buckets.js';
import { calculateAverageLatency, calculateUptimePercentage } from '../domain/uptime.js';
import { CheckResult } from '../models/CheckResult.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';

export async function getWorkspaceOverview(workspaceId) {
  const workspaceObjId = new mongoose.Types.ObjectId(workspaceId);
  const since24h = getPeriodStart('24h');

  const [monitors, openIncidentsCount, checkAgg, recentIncidents, recentChecks] = await Promise.all([
    Monitor.find({ workspaceId: workspaceObjId })
      .select('_id name status lastStatus lastCheckedAt lastLatencyMs')
      .lean(),
    Incident.countDocuments({ workspaceId: workspaceObjId, isActive: true }),
    CheckResult.aggregate([
      {
        $match: {
          workspaceId: workspaceObjId,
          checkedAt: { $gte: since24h },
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
    ]),
    Incident.find({ workspaceId: workspaceObjId })
      .sort({ startedAt: -1 })
      .limit(5)
      .populate('monitorId', 'name lastStatus')
      .lean(),
    CheckResult.find({ workspaceId: workspaceObjId })
      .sort({ checkedAt: -1 })
      .limit(15)
      .populate('monitorId', 'name')
      .lean(),
  ]);

  let operationalMonitors = 0;
  let degradedMonitors = 0;
  let downMonitors = 0;
  let pausedMonitors = 0;
  let unknownMonitors = 0;

  for (const m of monitors) {
    if (m.status === 'paused') {
      pausedMonitors += 1;
    } else if (m.lastStatus === 'operational') {
      operationalMonitors += 1;
    } else if (m.lastStatus === 'degraded') {
      degradedMonitors += 1;
    } else if (m.lastStatus === 'down') {
      downMonitors += 1;
    } else {
      unknownMonitors += 1;
    }
  }

  const agg = checkAgg[0] || { totalChecks: 0, okChecks: 0, latencySumMs: 0 };

  return {
    counts: {
      totalMonitors: monitors.length,
      operationalMonitors,
      degradedMonitors,
      downMonitors,
      pausedMonitors,
      unknownMonitors,
      openIncidents: openIncidentsCount,
    },
    metrics24h: {
      totalChecks: agg.totalChecks,
      okChecks: agg.okChecks,
      overallUptime: calculateUptimePercentage(agg.okChecks, agg.totalChecks),
      averageLatencyMs: calculateAverageLatency(agg.latencySumMs, agg.okChecks),
    },
    recentIncidents: recentIncidents.map((inc) => ({
      id: String(inc._id),
      monitorId: String(inc.monitorId?._id || inc.monitorId),
      monitorName: inc.monitorId?.name || 'Monitor',
      title: inc.title,
      status: inc.status,
      isActive: inc.isActive,
      startedAt: inc.startedAt,
      resolvedAt: inc.resolvedAt,
      cause: inc.cause,
    })),
    recentActivity: recentChecks.map((c) => ({
      id: String(c._id),
      monitorId: String(c.monitorId?._id || c.monitorId),
      monitorName: c.monitorId?.name || 'Monitor',
      checkedAt: c.checkedAt,
      ok: c.ok,
      statusCode: c.statusCode,
      latencyMs: c.latencyMs,
      errorType: c.errorType,
    })),
  };
}

export async function getWorkspaceOverviewStats(workspaceId, { period = '7d' } = {}) {
  const workspaceObjId = new mongoose.Types.ObjectId(workspaceId);
  const since = getPeriodStart(period);

  const [dailyTrends, hourlyLatency, statusDist] = await Promise.all([
    CheckResult.aggregate([
      {
        $match: {
          workspaceId: workspaceObjId,
          checkedAt: { $gte: since },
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
    CheckResult.aggregate([
      {
        $match: {
          workspaceId: workspaceObjId,
          checkedAt: { $gte: getPeriodStart('24h') },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%dT%H:00Z', date: '$checkedAt', timezone: 'UTC' },
          },
          totalChecks: { $sum: 1 },
          okChecks: { $sum: { $cond: ['$ok', 1, 0] } },
          latencySumMs: { $sum: { $cond: ['$ok', '$latencyMs', 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Monitor.aggregate([
      { $match: { workspaceId: workspaceObjId } },
      {
        $group: {
          _id: {
            $cond: [{ $eq: ['$status', 'paused'] }, 'paused', '$lastStatus'],
          },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  return {
    period,
    uptimeTrends: dailyTrends.map((d) => ({
      date: d._id,
      totalChecks: d.totalChecks,
      okChecks: d.okChecks,
      uptimePercentage: calculateUptimePercentage(d.okChecks, d.totalChecks),
      avgLatencyMs: calculateAverageLatency(d.latencySumMs, d.okChecks),
    })),
    latencyTrends: hourlyLatency.map((h) => ({
      bucket: h._id,
      totalChecks: h.totalChecks,
      avgLatencyMs: calculateAverageLatency(h.latencySumMs, h.okChecks),
    })),
    statusDistribution: statusDist.map((s) => ({
      status: s._id,
      count: s.count,
    })),
  };
}
