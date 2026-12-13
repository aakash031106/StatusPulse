import bcrypt from 'bcryptjs';
import {
  canAddMember,
  canChangeMemberRole,
  canRemoveMember,
} from '../domain/roles.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { AppError } from '../utils/AppError.js';

const BCRYPT_COST = 12;

export async function getWorkspace(workspaceId) {
  const workspace = await Workspace.findById(workspaceId).lean();
  if (!workspace) {
    throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
  }
  return {
    id: String(workspace._id),
    name: workspace.name,
    slug: workspace.slug,
    statusPage: workspace.statusPage,
    createdAt: workspace.createdAt,
  };
}

export async function updateWorkspace(workspaceId, updates) {
  const updateFields = {};
  if (updates.name !== undefined) {
    updateFields.name = updates.name.trim();
  }
  if (updates.statusPage !== undefined) {
    if (updates.statusPage.enabled !== undefined) {
      updateFields['statusPage.enabled'] = updates.statusPage.enabled;
    }
    if (updates.statusPage.title !== undefined) {
      updateFields['statusPage.title'] = updates.statusPage.title.trim();
    }
    if (updates.statusPage.description !== undefined) {
      updateFields['statusPage.description'] = updates.statusPage.description.trim();
    }
  }

  const workspace = await Workspace.findByIdAndUpdate(
    workspaceId,
    { $set: updateFields },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!workspace) {
    throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
  }

  return {
    id: String(workspace._id),
    name: workspace.name,
    slug: workspace.slug,
    statusPage: workspace.statusPage,
    createdAt: workspace.createdAt,
  };
}

export async function listMembers(workspaceId) {
  const members = await User.find({ workspaceId })
    .select('_id name email role createdAt')
    .sort({ createdAt: 1 })
    .lean();

  return members.map((m) => ({
    id: String(m._id),
    name: m.name,
    email: m.email,
    role: m.role,
    createdAt: m.createdAt,
  }));
}

export async function addMember({ workspaceId, actorRole, name, email, password, role }) {
  if (!canAddMember(actorRole, role)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      `Your role (${actorRole}) cannot add a user with role "${role}"`
    );
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (existing) {
    throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  try {
    const member = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      workspaceId,
      role,
    });

    return {
      id: String(member._id),
      name: member.name,
      email: member.email,
      role: member.role,
      createdAt: member.createdAt,
    };
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
    }
    throw err;
  }
}

export async function updateMemberRole({
  workspaceId,
  actorId,
  actorRole,
  targetUserId,
  newRole,
}) {
  const target = await User.findOne({ _id: targetUserId, workspaceId });
  if (!target) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Workspace member not found');
  }

  const allowed = canChangeMemberRole({
    actorId,
    actorRole,
    targetId: target._id,
    currentTargetRole: target.role,
    newTargetRole: newRole,
  });

  if (!allowed) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'You are not permitted to change this member role'
    );
  }

  target.role = newRole;
  await target.save();

  return {
    id: String(target._id),
    name: target.name,
    email: target.email,
    role: target.role,
    createdAt: target.createdAt,
  };
}

export async function removeMember({ workspaceId, actorId, actorRole, targetUserId }) {
  const target = await User.findOne({ _id: targetUserId, workspaceId }).lean();
  if (!target) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Workspace member not found');
  }

  const allowed = canRemoveMember({
    actorId,
    actorRole,
    targetId: target._id,
    targetRole: target.role,
  });

  if (!allowed) {
    throw new AppError(403, 'FORBIDDEN', 'You are not permitted to remove this member');
  }

  await User.deleteOne({ _id: target._id, workspaceId });
}
