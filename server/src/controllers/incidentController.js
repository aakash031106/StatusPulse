import * as incidentService from '../services/incident.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listIncidents = asyncHandler(async (req, res) => {
  const data = await incidentService.listIncidents(req.user.workspaceId, req.validatedQuery);
  res.status(200).json(data);
});

export const getIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.getIncidentById(req.user.workspaceId, req.params.id);
  res.status(200).json({ incident });
});

export const acknowledgeIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.acknowledgeIncident(
    req.user.workspaceId,
    req.params.id,
    req.user.id,
    req.body?.message
  );
  res.status(200).json({ incident });
});

export const addIncidentNote = asyncHandler(async (req, res) => {
  const incident = await incidentService.addIncidentNote(
    req.user.workspaceId,
    req.params.id,
    req.user.id,
    req.body.message
  );
  res.status(200).json({ incident });
});

export const resolveIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.resolveIncident(
    req.user.workspaceId,
    req.params.id,
    req.user.id,
    req.body?.message
  );
  res.status(200).json({ incident });
});
