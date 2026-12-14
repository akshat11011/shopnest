import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { MulterError } from 'multer';
import { HttpError } from '../utils/HttpError';

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ message: 'Route not found' });
}

// Express recognises error handlers by their 4 arguments, so `_next` must stay.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  if (err instanceof MulterError) {
    res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 5 MB)' : err.message });
    return;
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(404).json({ message: 'Not found' }); // e.g. a malformed id in the URL
    return;
  }
  if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
    res.status(409).json({ message: 'Already exists' });
    return;
  }
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Invalid JSON' });
    return;
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
}
