import { toUtcDayStart } from '../domain/buckets.js';
import { CheckResult } from '../models/CheckResult.js';
import { DailyStat } from '../models/DailyStat.js';

export async function runDailyRollup({ daysBack = 2, now = new Date() } = {}) {
  const endDay = toUtcDayStart(now);
  const startDay = new Date(endDay.getTime() - (daysBack - 1) * 24 * 60 * 60 * 1000);

  const aggregated = await CheckResult.aggregate([
    {
      $match: {
        checkedAt: { $gte: startDay },
      },
    },
    {
      $group: {
        _id: {
          workspaceId: '$workspaceId',
          monitorId: '$monitorId',
          dayStr: {
            $dateToString: { format: '%Y-%m-%d', date: '$checkedAt', timezone: 'UTC' },
          },
        },
        totalChecks: { $sum: 1 },
        okChecks: { $sum: { $cond: ['$ok', 1, 0] } },
        latencySumMs: { $sum: { $cond: ['$ok', '$latencyMs', 0] } },
      },
    },
  ]);

  if (aggregated.length === 0) {
    return { upsertedCount: 0, modifiedCount: 0, matchedCount: 0 };
  }

  const ops = aggregated.map((row) => ({
    updateOne: {
      filter: {
        monitorId: row._id.monitorId,
        date: new Date(`${row._id.dayStr}T00:00:00.000Z`),
      },
      update: {
        $set: {
          workspaceId: row._id.workspaceId,
          totalChecks: row.totalChecks,
          okChecks: row.okChecks,
          latencySumMs: row.latencySumMs,
        },
      },
      upsert: true,
    },
  }));

  const res = await DailyStat.bulkWrite(ops, { ordered: false });
  return {
    upsertedCount: res.upsertedCount || 0,
    modifiedCount: res.modifiedCount || 0,
    matchedCount: res.matchedCount || 0,
  };
}
