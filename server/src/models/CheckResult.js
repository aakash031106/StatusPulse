import mongoose from 'mongoose';

const checkResultSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    ok: {
      type: Boolean,
      required: true,
    },
    statusCode: {
      type: Number,
      default: null,
    },
    latencyMs: {
      type: Number,
      required: true,
      min: 0,
    },
    errorType: {
      type: String,
      enum: [
        null,
        'DNS_ERROR',
        'TIMEOUT',
        'CONNECTION_ERROR',
        'TLS_ERROR',
        'HTTP_ERROR',
        'RESPONSE_MISMATCH',
        'INVALID_RESPONSE',
      ],
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
      maxlength: 500,
    },
  },
  { versionKey: false }
);

// Paginated per-monitor check history & latency trends
checkResultSchema.index({ monitorId: 1, checkedAt: -1 });
// Workspace-wide overview analytics & daily rollup aggregation
checkResultSchema.index({ workspaceId: 1, checkedAt: 1 });
// Automatic 30-day retention cleanup of raw check results
checkResultSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const CheckResult = mongoose.model('CheckResult', checkResultSchema);
