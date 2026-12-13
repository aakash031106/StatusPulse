import mongoose from 'mongoose';

const headerSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 128 },
    value: { type: String, required: true, maxlength: 4096 },
  },
  { _id: false }
);

const monitorSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
    },
    method: {
      type: String,
      enum: ['GET', 'HEAD', 'POST'],
      default: 'GET',
    },
    headers: {
      type: [headerSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 10,
        message: 'Maximum 10 headers allowed per monitor',
      },
    },
    body: {
      type: String,
      default: '',
      validate: {
        // Plaintext limit of 10 KB is enforced by Zod; allow headroom for enc:v1 AES-GCM envelope
        validator: (val) => Buffer.byteLength(val || '', 'utf8') <= 16384,
        message: 'Monitor request body exceeds storage limit',
      },
    },
    expectedStatus: {
      min: { type: Number, default: 200, min: 100, max: 599 },
      max: { type: Number, default: 299, min: 100, max: 599 },
    },
    assertContains: {
      type: String,
      default: '',
      maxlength: 200,
    },
    timeoutMs: {
      type: Number,
      default: 10000,
      min: 1000,
      max: 30000,
    },
    intervalSec: {
      type: Number,
      enum: [60, 300, 900],
      default: 60,
    },
    failureThreshold: {
      type: Number,
      default: 3,
      min: 1,
      max: 10,
    },
    recoveryThreshold: {
      type: Number,
      default: 2,
      min: 1,
      max: 10,
    },
    isPublic: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ['active', 'paused'],
      default: 'active',
    },
    lastStatus: {
      type: String,
      enum: ['unknown', 'operational', 'degraded', 'down'],
      default: 'unknown',
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastLatencyMs: {
      type: Number,
      default: null,
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    consecutiveSuccesses: {
      type: Number,
      default: 0,
      min: 0,
    },
    nextCheckAt: {
      type: Date,
      default: Date.now,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

// Workspace listing sorted by newest monitors first
monitorSchema.index({ workspaceId: 1, createdAt: -1 });
// Background scheduler due-monitor claiming query
monitorSchema.index({ status: 1, nextCheckAt: 1 });

export const Monitor = mongoose.model('Monitor', monitorSchema);
