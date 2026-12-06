import mongoose from 'mongoose';
import { toJSONTransform, yearValidator } from './shared.js';

export const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];

const bookSchema = new mongoose.Schema(
  {
    // Set by the server from the authenticated user, never from the request body.
    // immutable: even if a route forgot to filter it out, Mongoose would refuse to change it.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'owner is required'],
      immutable: true,
    },
    title: {
      type: String,
      required: [true, 'title is required'],
      trim: true,
      minLength: [1, 'title must have 1 to 100 characters'],
      maxLength: [100, 'title must have 1 to 100 characters'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Author',
      required: [true, 'author is required'],
      cast: 'author must be the id of an existing author',
    },
    year: {
      type: Number,
      required: [true, 'year is required'],
      min: [1000, 'year must be a whole number between 1000 and the current year'],
      validate: yearValidator('year'),
      cast: 'year must be a number',
    },
    genre: {
      type: String,
      enum: { values: GENRES, message: `genre must be one of: ${GENRES.join(', ')}` },
      default: 'other',
    },
    read: {
      type: Boolean,
      default: false,
      cast: 'read must be true or false',
      validate: {
        // Runs when only `read` changes (PATCH { read: false } on a rated book).
        // If `rating` changed too, the rating validator reports the problem instead.
        validator: function (v) {
          return v === true || this.rating == null || this.isModified('rating');
        },
        message: 'read cannot be false while the book has a rating (clear the rating too)',
      },
    },
    rating: {
      type: Number,
      default: null,
      min: [1, 'rating must be a whole number from 1 to 5, or null'],
      max: [5, 'rating must be a whole number from 1 to 5, or null'],
      cast: 'rating must be a number or null',
      validate: [
        {
          validator: (v) => v == null || Number.isInteger(v),
          message: 'rating must be a whole number from 1 to 5, or null',
        },
        {
          // Runs when `rating` changes (PATCH { rating: 4 } on an unread book).
          validator: function (v) {
            return v == null || this.read === true;
          },
          message: 'rating is allowed only when read is true',
        },
      ],
    },
    // Embedded: tags belong to one book and are always loaded with it.
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minLength: [1, 'each tag must have 1 to 20 characters'],
          maxLength: [20, 'each tag must have 1 to 20 characters'],
        },
      ],
      default: [],
      validate: {
        validator: (v) => v.length <= 5,
        message: 'a book can have at most 5 tags',
      },
    },
  },
  { timestamps: true, strict: true, toJSON: { transform: toJSONTransform } }
);

// Unique title per author PER OWNER: two users may both have "Dune" by Frank Herbert,
// one user may not have it twice. The title is compared case-insensitively (strength 2).
// owner comes first, so the index also serves every "this user's books" query.
bookSchema.index(
  { owner: 1, author: 1, title: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);

export default mongoose.model('Book', bookSchema);