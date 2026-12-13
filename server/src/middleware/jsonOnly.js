import { AppError } from '../utils/AppError.js';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function jsonOnly(req, _res, next) {
  if (!BODY_METHODS.has(req.method)) {
    return next();
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  const hasTransferEncoding = Boolean(req.headers['transfer-encoding']);
  const hasBody = contentLength > 0 || hasTransferEncoding;

  if (!hasBody) {
    return next();
  }

  if (!req.is('application/json')) {
    return next(
      new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json')
    );
  }

  return next();
}
