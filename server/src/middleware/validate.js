import { AppError } from '../utils/AppError.js';

export function hasUnsafeMongoKeys(value, depth = 0) {
  if (depth > 20 || value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeMongoKeys(item, depth + 1));
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (hasUnsafeMongoKeys(value[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

export function validate({ body, query, params } = {}) {
  return function validationMiddleware(req, _res, next) {
    if (hasUnsafeMongoKeys(req.body) || hasUnsafeMongoKeys(req.query)) {
      return next(
        new AppError(400, 'VALIDATION_ERROR', 'Input contains forbidden key characters')
      );
    }

    const errors = [];

    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) {
        errors.push(...result.error.issues);
      } else {
        req.params = result.data;
      }
    }

    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) {
        errors.push(...result.error.issues);
      } else {
        req.validatedQuery = result.data;
      }
    }

    if (body) {
      const result = body.safeParse(req.body);
      if (!result.success) {
        errors.push(...result.error.issues);
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      const details = {};
      for (const issue of errors) {
        const key = issue.path.join('.') || 'root';
        details[key] = issue.message;
      }
      return next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details));
    }

    return next();
  };
}
