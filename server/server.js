import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import Author from './models/Author.js';
import Book, { GENRES } from './models/Book.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

if (process.env.MONGOOSE_DEBUG === 'true') mongoose.set('debug', true);

const app = express();
// Single origin; expose the headers the client needs to read.
app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count', 'Location'] }));
app.use(express.json());


// ---------- helpers ----------

const BOOK_FIELDS = ['title', 'author', 'year', 'genre', 'read', 'rating', 'tags'];
const AUTHOR_FIELDS = ['name', 'born'];
const COLLATION = { locale: 'en', strength: 2 }; // case-insensitive sorting
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const pick = (body, fields) =>
  Object.fromEntries(fields.filter((k) => Object.hasOwn(body, k)).map((k) => [k, body[k]]));
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const bad = (res, error, details) =>
  res.status(400).json(details ? { error, details } : { error });

// The ONE place where database errors become HTTP answers.
// Returns { status, body }, or null when the error is a real server error.
function dbErrorToResponse(err) {
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      body: { error: 'Validation failed', details: Object.values(err.errors).map((e) => e.message) },
    };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, body: { error: `Invalid value for "${err.path}"` } };
  }
  if (err?.code === 11000) {
    const what = err.keyPattern?.title
      ? 'A book with this title and author already exists'
      : 'An author with this name already exists';
    return { status: 409, body: { error: what } };
  }
  return null;
}

// Wraps every route: translates database errors, passes everything else on (-> 500).
const route = (handler) => async (req, res, next) => {
  try {
    await handler(req, res);
  } catch (err) {
    const translated = dbErrorToResponse(err);
    if (translated) return res.status(translated.status).json(translated.body);
    next(err);
  }
};