import * as publicStatusService from '../services/publicStatus.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getPublicStatus = asyncHandler(async (req, res) => {
  const data = await publicStatusService.getPublicStatusBySlug(req.params.slug);
  res.status(200).json(data);
});
