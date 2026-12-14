import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false }, // never returned unless asked for
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    /** The public demo admin can look at everything but change nothing. */
    readOnly: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model('User', userSchema);

export const toPublicUser = (u: { _id: unknown; name: string; email: string; role: string; readOnly?: boolean | null }) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role as 'customer' | 'admin',
  readOnly: Boolean(u.readOnly),
});
