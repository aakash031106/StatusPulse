import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const AUTH_COOKIE_NAME = 'sp_token';

export function getAuthCookieOptions(env = getEnv()) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.IS_PROD,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

export function getClearCookieOptions(env = getEnv()) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.IS_PROD,
    path: '/',
  };
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, getEnv().JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication session');
  }

  if (!payload || typeof payload.sub !== 'string') {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
  }

  const user = await User.findById(payload.sub)
    .select('_id email name workspaceId role createdAt')
    .lean();

  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication session is no longer valid');
  }

  req.user = {
    id: String(user._id),
    _id: user._id,
    email: user.email,
    name: user.name,
    workspaceId: String(user.workspaceId),
    workspaceObjectId: user.workspaceId,
    role: user.role,
    createdAt: user.createdAt,
  };

  next();
});
