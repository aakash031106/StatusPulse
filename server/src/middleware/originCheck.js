import { getEnv } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function toOrigin(rawUrl) {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

export function originCheck(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const originHeader = req.get('origin');
  if (!originHeader) {
    return next();
  }

  const env = getEnv();
  const allowedOrigins = new Set();
  const publicOrigin = toOrigin(env.PUBLIC_BASE_URL);
  if (publicOrigin) allowedOrigins.add(publicOrigin);

  if (!env.IS_PROD) {
    const clientOrigin = toOrigin(env.CLIENT_ORIGIN);
    if (clientOrigin) allowedOrigins.add(clientOrigin);
  }

  if (!allowedOrigins.has(originHeader)) {
    return next(new AppError(403, 'ORIGIN_NOT_ALLOWED', 'Request origin is not permitted'));
  }

  return next();
}
