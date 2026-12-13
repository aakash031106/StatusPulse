import { getEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { validateTargetUrl } from '../domain/urlPolicy.js';
import { Channel } from '../models/Channel.js';
import { safeHttpRequest } from '../net/safeHttpClient.js';
import { AppError } from '../utils/AppError.js';
import {
  generateEventId,
  generateWebhookSecret,
  signWebhookPayload,
} from '../utils/hmac.js';

const MAX_CHANNELS_PER_WORKSPACE = 5;
const DELIVERED_EVENT_CACHE_MAX = 500;
const deliveredEventKeys = new Set();

function recordDeliveredKey(key) {
  if (deliveredEventKeys.size >= DELIVERED_EVENT_CACHE_MAX) {
    const first = deliveredEventKeys.values().next().value;
    deliveredEventKeys.delete(first);
  }
  deliveredEventKeys.add(key);
}

function serializeChannel(doc, includeSecret = false) {
  const result = {
    id: String(doc._id),
    workspaceId: String(doc.workspaceId),
    type: doc.type,
    name: doc.name,
    url: doc.url,
    events: doc.events,
    enabled: doc.enabled,
    lastDeliveryAt: doc.lastDeliveryAt,
    lastDeliveryStatus: doc.lastDeliveryStatus,
    createdAt: doc.createdAt,
  };
  if (includeSecret) {
    result.secret = doc.secret;
  }
  return result;
}

export async function listChannels(workspaceId) {
  const channels = await Channel.find({ workspaceId })
    .select('-secret')
    .sort({ createdAt: -1 })
    .lean();
  return channels.map((c) => serializeChannel(c, false));
}

export async function createChannel(workspaceId, data) {
  const count = await Channel.countDocuments({ workspaceId });
  if (count >= MAX_CHANNELS_PER_WORKSPACE) {
    throw new AppError(
      400,
      'CHANNEL_LIMIT_REACHED',
      `Maximum ${MAX_CHANNELS_PER_WORKSPACE} webhook channels allowed per workspace`
    );
  }

  const env = getEnv();
  const urlCheck = validateTargetUrl(data.url, {
    allowPrivateTargets: env.ALLOW_PRIVATE_TARGETS,
  });
  if (!urlCheck.valid) {
    throw new AppError(400, 'INVALID_WEBHOOK_URL', urlCheck.reason);
  }

  const secret = generateWebhookSecret(32);
  const channel = await Channel.create({
    workspaceId,
    type: 'webhook',
    name: data.name.trim(),
    url: urlCheck.url,
    secret,
    events: data.events,
    enabled: data.enabled,
  });

  // Secret is returned ONLY once on creation
  return serializeChannel(channel.toObject(), true);
}

export async function updateChannel(workspaceId, channelId, updates) {
  const updateFields = {};
  if (updates.name !== undefined) updateFields.name = updates.name.trim();
  if (updates.events !== undefined) updateFields.events = updates.events;
  if (updates.enabled !== undefined) updateFields.enabled = updates.enabled;
  if (updates.url !== undefined) {
    const env = getEnv();
    const urlCheck = validateTargetUrl(updates.url, {
      allowPrivateTargets: env.ALLOW_PRIVATE_TARGETS,
    });
    if (!urlCheck.valid) {
      throw new AppError(400, 'INVALID_WEBHOOK_URL', urlCheck.reason);
    }
    updateFields.url = urlCheck.url;
  }

  const channel = await Channel.findOneAndUpdate(
    { _id: channelId, workspaceId },
    { $set: updateFields },
    { returnDocument: 'after', runValidators: true }
  )
    .select('-secret')
    .lean();

  if (!channel) {
    throw new AppError(404, 'CHANNEL_NOT_FOUND', 'Webhook channel not found');
  }

  return serializeChannel(channel, false);
}

export async function deleteChannel(workspaceId, channelId) {
  const deleted = await Channel.findOneAndDelete({ _id: channelId, workspaceId }).lean();
  if (!deleted) {
    throw new AppError(404, 'CHANNEL_NOT_FOUND', 'Webhook channel not found');
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deliverSingleWebhook(
  channel,
  eventType,
  payload,
  { allowPrivateTargets, requestFn = safeHttpRequest, retryDelaysMs = [250, 750] }
) {
  const eventId = generateEventId();
  const timestamp = new Date().toISOString();
  const bodyObj = {
    id: eventId,
    event: eventType,
    timestamp,
    data: payload,
  };
  const rawBody = JSON.stringify(bodyObj);
  const signature = signWebhookPayload(channel.secret, rawBody);

  const headers = [
    { key: 'Content-Type', value: 'application/json' },
    { key: 'X-StatusPulse-Event', value: eventType },
    { key: 'X-StatusPulse-Delivery', value: eventId },
    { key: 'X-StatusPulse-Timestamp', value: timestamp },
    { key: 'X-StatusPulse-Signature', value: `sha256=${signature}` },
  ];

  let lastStatusText = 'failed';
  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    const res = await requestFn(
      {
        url: channel.url,
        method: 'POST',
        headers,
        body: rawBody,
        timeoutMs: 5000,
        rejectRedirects: true,
      },
      { allowPrivateTargets }
    );

    if (res.ok && res.statusCode >= 200 && res.statusCode < 300) {
      lastStatusText = `delivered (${res.statusCode})`;
      await Channel.updateOne(
        { _id: channel._id },
        {
          $set: {
            lastDeliveryAt: new Date(),
            lastDeliveryStatus: lastStatusText,
          },
        }
      );
      return { delivered: true, status: lastStatusText };
    }

    lastStatusText = res.statusCode
      ? `failed (HTTP ${res.statusCode})`
      : `failed (${res.errorType || 'NETWORK_ERROR'})`;

    if (attempt < retryDelaysMs.length) {
      await sleep(retryDelaysMs[attempt]);
    }
  }

  logger.warn(
    { channelId: String(channel._id), eventType, status: lastStatusText },
    'Webhook delivery failed after retries'
  );

  await Channel.updateOne(
    { _id: channel._id },
    {
      $set: {
        lastDeliveryAt: new Date(),
        lastDeliveryStatus: lastStatusText,
      },
    }
  );
  return { delivered: false, status: lastStatusText };
}

export async function dispatchIncidentEvent({
  workspaceId,
  incidentId,
  eventType,
  payload,
  requestFn,
  retryDelaysMs,
}) {
  const dedupeKey = `${String(incidentId)}:${eventType}`;
  if (deliveredEventKeys.has(dedupeKey)) {
    return [];
  }
  recordDeliveredKey(dedupeKey);

  const channels = await Channel.find({
    workspaceId,
    enabled: true,
    events: eventType,
  }).lean();

  if (channels.length === 0) {
    return [];
  }

  const allowPrivateTargets = getEnv().ALLOW_PRIVATE_TARGETS;
  const results = await Promise.allSettled(
    channels.map((ch) =>
      deliverSingleWebhook(ch, eventType, payload, {
        allowPrivateTargets,
        requestFn,
        retryDelaysMs,
      })
    )
  );
  return results;
}

export function clearDeliveredEventCache() {
  deliveredEventKeys.clear();
}
