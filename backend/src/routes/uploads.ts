import { Router } from 'express';
import multer from 'multer';
import { requireAdmin } from '../middleware/auth';
import { ALLOWED_IMAGE_TYPES, saveImage } from '../services/storage';
import { HttpError } from '../utils/HttpError';

export const uploadsRouter = Router();

// Kept in memory (max 5 MB), then streamed to Cloudinary or written to disk.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

/**
 * The browser-supplied content type can be faked, so we also check the file's first bytes
 * ("magic numbers"). SVG is deliberately not allowed: it can contain scripts.
 */
export function sniffImageType(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

uploadsRouter.post('/', requireAdmin, upload.single('image'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose an image to upload (field "image")');
  const type = sniffImageType(req.file.buffer);
  if (!type || !ALLOWED_IMAGE_TYPES.includes(type)) throw new HttpError(400, 'Only JPEG, PNG or WebP images are allowed');
  res.status(201).json(await saveImage(req.file.buffer, type));
});
