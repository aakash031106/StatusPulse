export const ROLES = ['owner', 'admin', 'member', 'viewer'];

const ROLE_PERMISSIONS = {
  owner: new Set([
    'dashboard:read',
    'monitor:read',
    'monitor:write',
    'monitor:control',
    'monitor:delete',
    'incident:read',
    'incident:write',
    'channel:read',
    'channel:write',
    'workspace:read',
    'workspace:write',
    'member:read',
    'member:manage',
  ]),
  admin: new Set([
    'dashboard:read',
    'monitor:read',
    'monitor:write',
    'monitor:control',
    'monitor:delete',
    'incident:read',
    'incident:write',
    'channel:read',
    'channel:write',
    'workspace:read',
    'workspace:write',
    'member:read',
    'member:manage',
  ]),
  member: new Set([
    'dashboard:read',
    'monitor:read',
    'monitor:write',
    'monitor:control',
    'incident:read',
    'incident:write',
    'channel:read',
    'channel:write',
    'workspace:read',
    'member:read',
  ]),
  viewer: new Set([
    'dashboard:read',
    'monitor:read',
    'incident:read',
    'workspace:read',
    'member:read',
  ]),
};

export function canPerform(role, permission) {
  const perms = ROLE_PERMISSIONS[role];
  if (!perms) return false;
  return perms.has(permission);
}

export function canAddMember(actorRole, targetRole) {
  if (!ROLES.includes(targetRole) || targetRole === 'owner') {
    return false;
  }
  if (actorRole === 'owner') {
    return targetRole === 'admin' || targetRole === 'member' || targetRole === 'viewer';
  }
  if (actorRole === 'admin') {
    return targetRole === 'member' || targetRole === 'viewer';
  }
  return false;
}

export function canChangeMemberRole({
  actorId,
  actorRole,
  targetId,
  currentTargetRole,
  newTargetRole,
}) {
  if (!ROLES.includes(newTargetRole) || newTargetRole === 'owner') {
    return false;
  }
  if (String(actorId) === String(targetId)) {
    return false;
  }
  if (currentTargetRole === 'owner') {
    return false;
  }
  if (actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'admin') {
    const manageable = currentTargetRole === 'member' || currentTargetRole === 'viewer';
    const targetAllowed = newTargetRole === 'member' || newTargetRole === 'viewer';
    return manageable && targetAllowed;
  }
  return false;
}

export function canRemoveMember({ actorId, actorRole, targetId, targetRole }) {
  if (targetRole === 'owner') {
    return false;
  }
  if (String(actorId) === String(targetId)) {
    return false;
  }
  if (actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'admin') {
    return targetRole === 'member' || targetRole === 'viewer';
  }
  return false;
}
