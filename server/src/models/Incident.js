import mongoose from 'mongoose';

const timelineEntrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['detected', 'acknowledged', 'note', 'recovered', 'resolved'],
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    at: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'resolved'],
      default: 'open',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    autoResolved: {
      type: Boolean,
      default: false,
    },
    cause: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 200,
        message: 'Incident timeline cannot exceed 200 entries',
      },
    },
  },
  { versionKey: false }
);

// Workspace incident list sorted by most recent
incidentSchema.index({ workspaceId: 1, startedAt: -1 });
// Mandatory partial unique index guaranteeing at most one active incident per monitor
incidentSchema.index(
  { monitorId: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

export const Incident = mongoose.model('Incident', incidentSchema);
