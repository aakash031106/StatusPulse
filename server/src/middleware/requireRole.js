import { canPerform } from '../domain/roles.js';
import { AppError } from '../utils/AppError.js';

export function requirePermission(permission) {
  return function permissionMiddleware(req, _res, next) {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }
    if (!canPerform(req.user.role, permission)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action')
      );
    }
    return next();
  };
}

export function requireRoles(...allowedRoles) {
  const set = new Set(allowedRoles);
  return function roleMiddleware(req, _res, next) {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }
    if (!set.has(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action')
      );
    }
    return next();
  };
}
