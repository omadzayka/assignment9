import mongoose from 'mongoose';
import { toJSONTransform } from './shared.js';

export const ROLES = ['user', 'admin'];

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'email is required'],
      trim: true,
      lowercase: true, // "Alice@Example.com " is stored as "alice@example.com"
      maxLength: [254, 'email must have at most 254 characters'],
      match: [EMAIL_FORMAT, 'email must be a valid email address'],
    },
    // Only the bcrypt hash is stored; there is no password field anywhere.
    // select: false -> left out of every query unless asked for with select('+passwordHash').
    passwordHash: {
      type: String,
      required: [true, 'passwordHash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: { values: ROLES, message: `role must be one of: ${ROLES.join(', ')}` },
      default: 'user',
    },
  },
  { timestamps: true, strict: true, toJSON: { transform: toJSONTransform } }
);

/// Duplicates are rejected by the database (error 11000), not by a search before the insert.
// The email is already lower case, so a plain unique index is enough.

userSchema.index({ email: 1 }, { unique: true });

export default mongoose.model('User', userSchema);