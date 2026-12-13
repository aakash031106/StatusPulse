import * as overviewService from '../services/overview.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOverview = asyncHandler(async (req, res) => {
  const overview = await overviewService.getWorkspaceOverview(req.user.workspaceId);
  res.status(200).json(overview);
});

export const getOverviewStats = asyncHandler(async (req, res) => {
  const stats = await overviewService.getWorkspaceOverviewStats(
    req.user.workspaceId,
    req.validatedQuery
  );
  res.status(200).json(stats);
});
