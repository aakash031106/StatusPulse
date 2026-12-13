import { buildUtcDayRange, getPeriodStart, toUtcDateKey } from '../domain/buckets.js';
import { calculateUptimePercentage } from '../domain/uptime.js';
import { CheckResult } from '../models/CheckResult.js';
import { DailyStat } from '../models/DailyStat.js';
import { Incident } from '../models/Incident.js';
import { Monitor } from '../models/Monitor.js';
import { Workspace } from '../models/Workspace.js';
import { AppError } from '../utils/AppError.js';

function computeOverallPublicStatus(monitors) {
  if (monitors.length === 0) return 'operational';
  const active = monitors.filter((m) => m.status === 'active');
  if (active.length === 0) return 'operational';
  if (active.some((m) => m.lastStatus === 'down')) return 'major_outage';
  if (active.some((m) => m.lastStatus === 'degraded')) return 'degraded';
  return 'operational';
}

export async function getPublicStatusBySlug(slug) {
  const workspace = await Workspace.findOne({ slug: slug.toLowerCase().trim() }).lean();
  if (!workspace || !workspace.statusPage?.enabled) {
    throw new AppError(404, 'STATUS_PAGE_NOT_FOUND', 'Public status page not found');
  }

  // Strictly select non-sensitive fields only (no URLs, headers, bodies, or internal IDs)
  const publicMonitors = await Monitor.find({
    workspaceId: workspace._id,
    isPublic: true,
  })
    .select('_id name status lastStatus lastCheckedAt lastLatencyMs')
    .sort({ createdAt: 1 })
    .lean();

  const monitorIds = publicMonitors.map((m) => m._id);
  const monitorNameMap = new Map(publicMonitors.map((m) => [String(m._id), m.name]));

  const now = new Date();
  const { startDate: start90d } = buildUtcDayRange(90, now);

  const [dailyRows, recentIncidents] = await Promise.all([
    monitorIds.length > 0
      ? DailyStat.find({
          workspaceId: workspace._id,
          monitorId: { $in: monitorIds },
          date: { $gte: start90d },
        })
          .sort({ date: 1 })
          .lean()
      : [],
    monitorIds.length > 0
      ? Incident.find({
          workspaceId: workspace._id,
          monitorId: { $in: monitorIds },
        })
          .select('_id monitorId title status isActive startedAt resolvedAt autoResolved')
          .sort({ startedAt: -1 })
          .limit(20)
          .lean()
      : [],
  ]);

  const dailyByMonitor = new Map();
  for (const row of dailyRows) {
    const key = String(row.monitorId);
    if (!dailyByMonitor.has(key)) dailyByMonitor.set(key, []);
    dailyByMonitor.get(key).push({
      date: toUtcDateKey(row.date),
      totalChecks: row.totalChecks,
      okChecks: row.okChecks,
      uptimePercentage: calculateUptimePercentage(row.okChecks, row.totalChecks),
    });
  }

  // Explicitly bounded 30-day raw-data fallback for monitors lacking daily rollups
  const monitorsMissingRollups = monitorIds.filter((id) => !dailyByMonitor.has(String(id)));
  const fallbackByMonitor = new Map();
  if (monitorsMissingRollups.length > 0) {
    const rawFallback = await CheckResult.aggregate([
      {
        $match: {
          workspaceId: workspace._id,
          monitorId: { $in: monitorsMissingRollups },
          checkedAt: { $gte: getPeriodStart('30d', now) },
        },
      },
      {
        $group: {
          _id: {
            monitorId: '$monitorId',
            date: {
              $dateToString: { format: '%Y-%m-%d', date: '$checkedAt', timezone: 'UTC' },
            },
          },
          totalChecks: { $sum: 1 },
          okChecks: { $sum: { $cond: ['$ok', 1, 0] } },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]);

    for (const row of rawFallback) {
      const mId = String(row._id.monitorId);
      if (!fallbackByMonitor.has(mId)) fallbackByMonitor.set(mId, []);
      fallbackByMonitor.get(mId).push({
        date: row._id.date,
        totalChecks: row.totalChecks,
        okChecks: row.okChecks,
        uptimePercentage: calculateUptimePercentage(row.okChecks, row.totalChecks),
      });
    }
  }

  const services = publicMonitors.map((m) => {
    const id = String(m._id);
    const hasRollup = dailyByMonitor.has(id);
    const history = hasRollup ? dailyByMonitor.get(id) : fallbackByMonitor.get(id) || [];
    const totalChecks = history.reduce((acc, d) => acc + d.totalChecks, 0);
    const okChecks = history.reduce((acc, d) => acc + d.okChecks, 0);

    return {
      id,
      name: m.name,
      status: m.status === 'paused' ? 'paused' : m.lastStatus,
      lastCheckedAt: m.lastCheckedAt,
      lastLatencyMs: m.lastLatencyMs,
      uptimePercentage: calculateUptimePercentage(okChecks, totalChecks),
      historySource: hasRollup ? 'daily_rollup_90d' : 'raw_fallback_30d',
      dailyHistory: history,
    };
  });

  return {
    workspace: {
      slug: workspace.slug,
      title: workspace.statusPage?.title || workspace.name,
      description: workspace.statusPage?.description || '',
    },
    overallStatus: computeOverallPublicStatus(publicMonitors),
    monitors: services,
    incidents: recentIncidents.map((inc) => ({
      id: String(inc._id),
      monitorId: String(inc.monitorId),
      monitorName: monitorNameMap.get(String(inc.monitorId)) || 'Service',
      title: inc.title,
      status: inc.status,
      isActive: inc.isActive,
      startedAt: inc.startedAt,
      resolvedAt: inc.resolvedAt,
      autoResolved: inc.autoResolved,
    })),
    generatedAt: now.toISOString(),
  };
}
