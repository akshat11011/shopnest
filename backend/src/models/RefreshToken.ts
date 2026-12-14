import { Schema, model, Types } from 'mongoose';

/**
 * One row per refresh token issued. Tokens are rotated on every use: the old row is marked
 * `usedAt` and a new one is issued in the same `family`. If a token that was already used
 * shows up again, it was stolen (or replayed), so the whole family is revoked.
 * We store a SHA-256 hash, never the token itself.
 */
const refreshTokenSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    usedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// MongoDB deletes expired rows by itself (TTL index).
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model('RefreshToken', refreshTokenSchema);
