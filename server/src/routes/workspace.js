import { Router } from 'express';
import * as workspaceController from '../controllers/workspaceController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  addMemberSchema,
  memberIdParamSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
} from '../validators/workspace.js';

const router = Router();

router.use(requireAuth);

router.get('/', requirePermission('workspace:read'), workspaceController.getWorkspace);
router.patch(
  '/',
  requirePermission('workspace:write'),
  validate({ body: updateWorkspaceSchema }),
  workspaceController.updateWorkspace
);

router.get('/members', requirePermission('member:read'), workspaceController.listMembers);
router.post(
  '/members',
  requirePermission('member:manage'),
  validate({ body: addMemberSchema }),
  workspaceController.addMember
);
router.patch(
  '/members/:userId',
  requirePermission('member:manage'),
  validate({ params: memberIdParamSchema, body: updateMemberRoleSchema }),
  workspaceController.updateMemberRole
);
router.delete(
  '/members/:userId',
  requirePermission('member:manage'),
  validate({ params: memberIdParamSchema }),
  workspaceController.removeMember
);

export default router;
