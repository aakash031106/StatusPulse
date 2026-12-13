import mongoose from 'mongoose';

const channelSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    type: {
      type: String,
      enum: ['webhook'],
      default: 'webhook',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
    },
    secret: {
      type: String,
      required: true,
    },
    events: {
      type: [
        {
          type: String,
          enum: ['incident.opened', 'incident.resolved'],
        },
      ],
      default: ['incident.opened', 'incident.resolved'],
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    lastDeliveryAt: {
      type: Date,
      default: null,
    },
    lastDeliveryStatus: {
      type: String,
      default: null,
      maxlength: 200,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

// Lookup notification channels scoped by workspace
channelSchema.index({ workspaceId: 1 });

export const Channel = mongoose.model('Channel', channelSchema);
