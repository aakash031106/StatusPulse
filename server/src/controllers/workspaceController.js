import * as workspaceService from '../services/workspace.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.getWorkspace(req.user.workspaceId);
  res.status(200).json({ workspace });
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.updateWorkspace(req.user.workspaceId, req.body);
  res.status(200).json({ workspace });
});

export const listMembers = asyncHandler(async (req, res) => {
  const members = await workspaceService.listMembers(req.user.workspaceId);
  res.status(200).json({ members });
});

export const addMember = asyncHandler(async (req, res) => {
  const member = await workspaceService.addMember({
    workspaceId: req.user.workspaceId,
    actorRole: req.user.role,
    ...req.body,
  });
  res.status(201).json({ member });
});

export const updateMemberRole = asyncHandler(async (req, res) => {
  const member = await workspaceService.updateMemberRole({
    workspaceId: req.user.workspaceId,
    actorId: req.user.id,
    actorRole: req.user.role,
    targetUserId: req.params.userId,
    newRole: req.body.role,
  });
  res.status(200).json({ member });
});

export const removeMember = asyncHandler(async (req, res) => {
  await workspaceService.removeMember({
    workspaceId: req.user.workspaceId,
    actorId: req.user.id,
    actorRole: req.user.role,
    targetUserId: req.params.userId,
  });
  res.status(200).json({ message: 'Member removed' });
});
