import pino from 'pino';

export function createLogger(level = process.env.NODE_ENV === 'test' ? 'silent' : 'info') {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.passwordHash',
        '*.token',
        '*.secret',
        '*.headers',
        '*.body',
        'password',
        'passwordHash',
        'secret',
        'jwt',
      ],
      censor: '[REDACTED]',
    },
  });
}

export const logger = createLogger();
