import * as monitorService from '../services/monitor.js';
import * as statsService from '../services/stats.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.createMonitor(req.user.workspaceId, req.user.id, req.body);
  res.status(201).json({ monitor });
});

export const listMonitors = asyncHandler(async (req, res) => {
  const data = await monitorService.listMonitors(req.user.workspaceId, req.validatedQuery);
  res.status(200).json(data);
});

export const getMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.getMonitorById(req.user.workspaceId, req.params.id);
  res.status(200).json({ monitor });
});

export const updateMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.updateMonitor(
    req.user.workspaceId,
    req.params.id,
    req.body
  );
  res.status(200).json({ monitor });
});

export const deleteMonitor = asyncHandler(async (req, res) => {
  await monitorService.deleteMonitor(req.user.workspaceId, req.params.id);
  res.status(200).json({ message: 'Monitor deleted' });
});

export const pauseMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.pauseMonitor(req.user.workspaceId, req.params.id);
  res.status(200).json({ monitor });
});

export const resumeMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.resumeMonitor(req.user.workspaceId, req.params.id);
  res.status(200).json({ monitor });
});

export const checkMonitorNow = asyncHandler(async (req, res) => {
  const result = await monitorService.checkMonitorNow(req.user.workspaceId, req.params.id);
  res.status(200).json(result);
});

export const getMonitorChecks = asyncHandler(async (req, res) => {
  const data = await statsService.getMonitorChecks(
    req.user.workspaceId,
    req.params.id,
    req.validatedQuery
  );
  res.status(200).json(data);
});

export const getMonitorStats = asyncHandler(async (req, res) => {
  const stats = await statsService.getMonitorStats(
    req.user.workspaceId,
    req.params.id,
    req.validatedQuery
  );
  res.status(200).json(stats);
});
