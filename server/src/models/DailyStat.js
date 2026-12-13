import mongoose from 'mongoose';

const dailyStatSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    totalChecks: {
      type: Number,
      default: 0,
      min: 0,
    },
    okChecks: {
      type: Number,
      default: 0,
      min: 0,
    },
    latencySumMs: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { versionKey: false }
);

// Idempotent daily stat upserts and 90-day uptime queries
dailyStatSchema.index({ monitorId: 1, date: 1 }, { unique: true });
// Automatic 120-day retention cleanup of daily statistics
dailyStatSchema.index({ date: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });

export const DailyStat = mongoose.model('DailyStat', dailyStatSchema);
