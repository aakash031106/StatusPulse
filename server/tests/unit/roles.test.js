import { describe, expect, it } from 'vitest';
import {
  canAddMember,
  canChangeMemberRole,
  canPerform,
  canRemoveMember,
} from '../../src/domain/roles.js';

describe('RBAC permissions & member management rules', () => {
  it.each([
    ['owner', 'monitor:delete', true],
    ['owner', 'member:manage', true],
    ['admin', 'monitor:delete', true],
    ['admin', 'workspace:write', true],
    ['member', 'monitor:write', true],
    ['member', 'monitor:delete', false],
    ['member', 'member:manage', false],
    ['viewer', 'monitor:read', true],
    ['viewer', 'monitor:write', false],
    ['viewer', 'incident:write', false],
    ['public', 'monitor:read', false],
  ])('canPerform(%s, %s) -> %s', (role, permission, expected) => {
    expect(canPerform(role, permission)).toBe(expected);
  });

  it.each([
    ['owner', 'admin', true],
    ['owner', 'member', true],
    ['owner', 'viewer', true],
    ['owner', 'owner', false],
    ['admin', 'admin', false],
    ['admin', 'member', true],
    ['admin', 'viewer', true],
    ['member', 'viewer', false],
    ['viewer', 'viewer', false],
  ])('canAddMember(%s, %s) -> %s', (actorRole, targetRole, expected) => {
    expect(canAddMember(actorRole, targetRole)).toBe(expected);
  });

  it('enforces all role change & removal safeguards', () => {
    // Owner role can never be changed or removed
    expect(
      canChangeMemberRole({
        actorId: 'u1',
        actorRole: 'owner',
        targetId: 'u2',
        currentTargetRole: 'owner',
        newTargetRole: 'admin',
      })
    ).toBe(false);
    expect(
      canRemoveMember({ actorId: 'u1', actorRole: 'owner', targetId: 'u2', targetRole: 'owner' })
    ).toBe(false);

    // Nobody can change their own role
    expect(
      canChangeMemberRole({
        actorId: 'u1',
        actorRole: 'owner',
        targetId: 'u1',
        currentTargetRole: 'owner',
        newTargetRole: 'admin',
      })
    ).toBe(false);

    // Admin can manage members/viewers only, not admins
    expect(
      canChangeMemberRole({
        actorId: 'a1',
        actorRole: 'admin',
        targetId: 'm1',
        currentTargetRole: 'member',
        newTargetRole: 'viewer',
      })
    ).toBe(true);
    expect(
      canChangeMemberRole({
        actorId: 'a1',
        actorRole: 'admin',
        targetId: 'a2',
        currentTargetRole: 'admin',
        newTargetRole: 'member',
      })
    ).toBe(false);

    // Owner can change admin to member
    expect(
      canChangeMemberRole({
        actorId: 'o1',
        actorRole: 'owner',
        targetId: 'a2',
        currentTargetRole: 'admin',
        newTargetRole: 'member',
      })
    ).toBe(true);
  });
});
