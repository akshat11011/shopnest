import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../config/env';

export interface StoredImage {
  url: string;
  publicId: string;
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const ALLOWED_IMAGE_TYPES = Object.keys(EXT);

/** Product images go to Cloudinary (a CDN) when CLOUDINARY_URL is set, otherwise to local disk (dev). */
export async function saveImage(buffer: Buffer, mimetype: string): Promise<StoredImage> {
  if (env.cloudinaryUrl) {
    cloudinary.config({ secure: true }); // reads CLOUDINARY_URL from the environment
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: 'shopnest', resource_type: 'image' }, (error, res) => (error || !res ? reject(error) : resolve(res)))
        .end(buffer);
    });
    return { url: result.secure_url, publicId: result.public_id };
  }
  const name = `${randomUUID()}.${EXT[mimetype] ?? 'jpg'}`; // never trust the uploaded file name
  await fs.mkdir(env.uploadDir, { recursive: true });
  await fs.writeFile(path.join(env.uploadDir, name), buffer);
  return { url: `/api/uploads/${name}`, publicId: `local:${name}` };
}

export async function deleteImage(publicId: string | null | undefined) {
  if (!publicId) return;
  try {
    if (publicId.startsWith('local:')) await fs.unlink(path.join(env.uploadDir, publicId.slice(6)));
    else if (env.cloudinaryUrl) await cloudinary.uploader.destroy(publicId);
  } catch {
    // already gone: nothing to do
  }
}
