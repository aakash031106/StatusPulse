import * as notificationService from '../services/notification.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listChannels = asyncHandler(async (req, res) => {
  const channels = await notificationService.listChannels(req.user.workspaceId);
  res.status(200).json({ channels });
});

export const createChannel = asyncHandler(async (req, res) => {
  const channel = await notificationService.createChannel(req.user.workspaceId, req.body);
  res.status(201).json({ channel });
});

export const updateChannel = asyncHandler(async (req, res) => {
  const channel = await notificationService.updateChannel(
    req.user.workspaceId,
    req.params.id,
    req.body
  );
  res.status(200).json({ channel });
});

export const deleteChannel = asyncHandler(async (req, res) => {
  await notificationService.deleteChannel(req.user.workspaceId, req.params.id);
  res.status(200).json({ message: 'Channel deleted' });
});
