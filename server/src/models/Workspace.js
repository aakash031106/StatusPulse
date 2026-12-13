import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
      maxlength: 80,
    },
    statusPage: {
      enabled: { type: Boolean, default: false },
      title: { type: String, trim: true, maxlength: 120, default: '' },
      description: { type: String, trim: true, maxlength: 500, default: '' },
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

// Enforce globally unique public status page slugs
workspaceSchema.index({ slug: 1 }, { unique: true });

export const Workspace = mongoose.model('Workspace', workspaceSchema);
