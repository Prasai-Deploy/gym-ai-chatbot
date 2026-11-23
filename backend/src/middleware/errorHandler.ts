import { Request, Response, NextFunction } from 'express';
import { logger } from '@logger/index';
import { toPublicError } from '@errors/publicError';

export const errorHandler = (err: unknown, req: Request, res: Response, next: NextFunction) => {
  const { status, ...error } = toPublicError(err);
  if (status >= 500) {
    logger.error({ status, code: error.code, correlationId: res.getHeader('x-correlation-id'), method: req.method }, 'API request failed');
  }
  if (res.headersSent) return next(err);
  return res.status(status).json({ success: false, error });
};
