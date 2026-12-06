// config.js is imported first: it exits with a clear message if JWT_SECRET is missing or weak.
import { PORT, CLIENT_ORIGIN, MONGODB_URI, BCRYPT_COST } from './config.js';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import Author from './models/Author.js';
import Book, { GENRES } from './models/Book.js';
import User from './models/User.js';
import { requestLogger } from './middleware/requestLogger.js';
import { validateId } from './middleware/validateId.js';
import { requireAuth, requireRole, signToken, sendUnauthorized } from './middleware/auth.js';

if (process.env.MONGOOSE_DEBUG === 'true') mongoose.set('debug', true);

const app = express();

// ---------- middleware, in this order (see README, "Middleware order") ----------

// 1. Logger first, so every request is logged, including the ones that end in 401 or 400.
app.use(requestLogger);
// 2. CORS before requireAuth: the browser's preflight (OPTIONS) never carries a token
//    and must still get its Access-Control-Allow-* answer.
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['X-Total-Count', 'Location'],
  })
);
// 3. JSON bodies, needed by the public auth routes below.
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
    let what = 'An author with this name already exists';
    if (err.keyPattern?.email) what = 'An account with this email already exists';
    else if (err.keyPattern?.title) what = 'You already have a book with this title and author';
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

// A book's author must be the id of an existing author. Returns a message, or null.
// (Authors are shared, so any user may use any author.)
async function authorProblem(value) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) {
    return 'author must be the id of an existing author';
  }
  if (!(await Author.exists({ _id: value }))) return `author ${value} does not exist`;
  return null;
}

// The same 404 for "does not exist" and "belongs to someone else": the client cannot
// tell the two apart, so it cannot find out which ids other users have.
const bookNotFound = (res, id) => res.status(404).json({ error: `Book ${id} not found` });

// bcrypt uses only the first 72 BYTES of a password (see README). A longer password
// would be silently cut, so it is rejected instead. Bytes, not characters: "é" is 2 bytes.
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
function passwordProblem(password) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `password must have at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return `password must be at most ${MAX_PASSWORD_BYTES} bytes long (UTF-8)`;
  }
  return null;
}

// Compared against when the email is unknown, so that "unknown email" costs the same
// bcrypt time as "wrong password" (see README, timing). Computed once at startup.
const DUMMY_HASH = await bcrypt.hash('dummy password, never matches anything', BCRYPT_COST);

const populateAuthor = (book) => book.populate('author', 'name' );

// query options for GET/api/books 

function parseBookQuery(query) {
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) return { error: `query parameter "${key}" must not be repeated` };
  }
  const filter = {};
  const { genre, read, author, tag, q, sort = 'createdAt', order = 'asc', limit = '10', page = '1' } = query;

  if (genre !== undefined) {
    if (!GENRES.includes(genre)) return { error: `genre must be one of: ${GENRES.join(', ')}` };
    filter.genre = genre;
  }
  if (read !== undefined) {
    if (read !== 'true' && read !== 'false') return { error: 'read must be "true" or "false"' };
    filter.read = read === 'true';
  }
  if (author !== undefined) {
    if (!mongoose.isObjectIdOrHexString(author)) return { error: 'author must be an author id' };
    filter.author = author;
  }
  if (tag !== undefined) {
    if (tag.trim() === '') return { error: 'tag must not be empty' };
    filter.tags = tag.trim().toLowerCase();
  }
  if (q !== undefined && q.trim() !== '') {
    filter.title = { $regex: escapeRegex(q.trim()), $options: 'i' };
  }
  if (!['title', 'year', 'rating', 'createdAt'].includes(sort)) {
    return { error: 'sort must be one of: title, year, rating, createdAt' };
  }
  if (!['asc', 'desc'].includes(order)) return { error: 'order must be "asc" or "desc"' };
  if (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 50) {
    return { error: 'limit must be a whole number from 1 to 50' };
  }
  if (!/^\d+$/.test(page) || Number(page) < 1 || !Number.isSafeInteger(Number(page))) {
    return { error: 'page must be a whole number of 1 or more' };
  }
  const dir = order === 'desc' ? -1 : 1;
  return {
    filter,
    sortSpec: { [sort]: dir, _id: dir }, // _id keeps the order stable between pages
    limit: Number(limit),
    page: Number(page),
  };
}

// ---------- 4. public routes (registered BEFORE requireAuth) ----------

app.post('/api/auth/register', route(async (req, res) => {
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const { email, password } = req.body; // "role" and any other field are ignored
  if (typeof email !== 'string' || typeof password !== 'string') {
    return bad(res, 'email and password must be strings');
  }
  const problem = passwordProblem(password);
  if (problem) return bad(res, problem);

  const user = new User({ email }); // role is always the default: 'user'
  await user.validate(['email']); // a bad email is a 400 before ~250 ms are spent hashing
  user.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  await user.save(); // a duplicate email -> unique index -> 11000 -> 409
  res.status(201).location('/api/me').json(user); // toJSON removes passwordHash
}));

app.post('/api/auth/login', route(async (req, res) => {
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') {
    return bad(res, 'email and password must be strings');
  }
  // Emails are stored in lower case, so lower-casing the input compares case-insensitively.
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
  // Always run bcrypt, even for an unknown email, so both failures take the same time.
  const matches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !matches) return sendUnauthorized(res, 'Invalid email or password');

  res.json({ token: signToken(user), user });
}));

// ---------- 5. requireAuth on whole path prefixes ----------
// Everything below these prefixes needs a valid token, including routes added later.
app.use(['/api/me', '/api/books', '/api/stats', '/api/authors'], requireAuth);

app.get('/api/me', (req, res) => res.json(req.user));

// ---------- 6. protected routes: authors (shared by all users) ----------

app.get('/api/authors', route(async (req, res) => {
  const authors = await Author.find().collation(COLLATION).sort({ name: 1 });
  res.json(authors);
}));

app.get('/api/authors/:id', validateId, route(async (req, res) => {
  const { id } = req.params;
  const author = await Author.findById(id);
  if (!author) return res.status(404).json({ error: `Author ${id} not found` });
  res.json(author);
}));

app.post('/api/authors', route(async (req, res) => {
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const author = await Author.create(pick(req.body, AUTHOR_FIELDS));
  res.status(201).location(`/api/authors/${author.id}`).json(author);
}));

// Admin only. The role is checked before the id: a normal user gets 403 whatever the id.
app.patch('/api/authors/:id', requireRole('admin'), validateId, route(async (req, res) => {
  const { id } = req.params;
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const author = await Author.findById(id);
  if (!author) return res.status(404).json({ error: `Author ${id} not found` });
  author.set(pick(req.body, AUTHOR_FIELDS));
  await author.save();
  res.json(author);
}));

app.delete('/api/authors/:id', requireRole('admin'), validateId, route(async (req, res) => {
  const { id } = req.params;
  const author = await Author.findById(id);
  if (!author) return res.status(404).json({ error: `Author ${id} not found` });
  // Books of ANY user count here: an author is shared, so nobody's book may lose its author.
  const bookCount = await Book.countDocuments({ author: id });
  if (bookCount > 0) {
    return res.status(409).json({
      error: `Author "${author.name}" still has ${bookCount} book(s); delete or reassign them first`,
    });
  }
  await author.deleteOne();
  res.status(204).end();
}));

// ---------- books: every query includes owner: req.user._id ----------

app.get('/api/books', route(async (req, res) => {
  const parsed = parseBookQuery(req.query);
  if (parsed.error) return bad(res, parsed.error);
  const { sortSpec, limit, page } = parsed;
  const filter = { ...parsed.filter, owner: req.user._id };

  // The page and the total run at the same time.
  const [books, total] = await Promise.all([
    Book.find(filter)
      .collation(COLLATION)
      .sort(sortSpec)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', 'name'),
    Book.countDocuments(filter),
  ]);
  res.set('X-Total-Count', String(total)).json(books);
}));

app.get('/api/stats', route(async (req, res) => {
  // aggregate() does not cast like find() does: owner must already be an ObjectId (it is).
  const mine = { $match: { owner: req.user._id } };
  const [totals, genres] = await Promise.all([
    Book.aggregate([
      mine,
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          read: { $sum: { $cond: ['$read', 1, 0] } },
          averageRating: { $avg: '$rating' }, // $avg ignores null; null if nothing is rated
        },
      },
    ]),
    Book.aggregate([mine, { $group: { _id: '$genre', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
  ]);
  const t = totals[0] ?? { total: 0, read: 0, averageRating: null };
  res.json({
    total: t.total,
    read: t.read,
    unread: t.total - t.read,
    averageRating: t.averageRating ?? null,
    byGenre: Object.fromEntries(genres.map((g) => [g._id, g.count])),
  });
}));

app.get('/api/books/:id', validateId, route(async (req, res) => {
  const { id } = req.params;
  const book = await Book.findOne({ _id: id, owner: req.user._id }).populate('author', 'name');
  if (!book) return bookNotFound(res, id);
  res.json(book);
}));

app.post('/api/books', route(async (req, res) => {
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const data = pick(req.body, BOOK_FIELDS); // id, owner and unknown fields are dropped
  const problem = await authorProblem(data.author);
  if (problem) return bad(res, problem);
  // The owner always comes from the token's user, never from the body.
  const book = await Book.create({ ...data, owner: req.user._id }); // duplicate -> 11000 -> 409
  await populateAuthor(book);
  res.status(201).location(`/api/books/${book.id}`).json(book);
}));

// find -> change -> save(): Mongoose validates the whole book.
app.put('/api/books/:id', validateId, route(async (req, res) => {
  const { id } = req.params;
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const book = await Book.findOne({ _id: id, owner: req.user._id });
  if (!book) return bookNotFound(res, id);

  const data = pick(req.body, BOOK_FIELDS); // owner is not in BOOK_FIELDS: it cannot change
  const problem = await authorProblem(data.author);
  if (problem) return bad(res, problem);

  // Complete replacement: required fields that are missing become undefined (-> 400),
  // optional fields that are missing go back to their defaults.
  book.set({
    title: data.title,
    author: data.author,
    year: data.year,
    genre: 'other',
    read: false,
    rating: null,
    tags: [],
    ...data,
  });
  await book.save();
  await populateAuthor(book);
  res.json(book);
}));

app.patch('/api/books/:id', validateId, route(async (req, res) => {
  const { id } = req.params;
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const book = await Book.findOne({ _id: id, owner: req.user._id });
  if (!book) return bookNotFound(res, id);

  const data = pick(req.body, BOOK_FIELDS);
  const problem = await authorProblem(data.author);
  if (problem) return bad(res, problem);

  book.set(data);
  await book.save();
  await populateAuthor(book);
  res.json(book);
}));

app.delete('/api/books/:id', validateId, route(async (req, res) => {
  const { id } = req.params;
  const deleted = await Book.findOneAndDelete({ _id: id, owner: req.user._id });
  if (!deleted) return bookNotFound(res, id);
  res.status(204).end();
}));

// ---------- 7./8. 404 fallback and error handler (always last) ----------

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Four parameters: Express treats this as the error handler.
// Malformed JSON (from express.json) is the client's fault -> 400; anything else -> 500.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

//start: connect first, then listen

async function start() {
  const safeUri = MONGODB_URI.replace(/\/\/[^@/]*@/, '//***@'); // never log a password
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    await Promise.all([Author.init(), User.init()]);
    // syncIndexes (not just init): also DROPS indexes that are no longer in the schema,
    // here the old { author, title } unique index from the previous assignment.
    await Book.syncIndexes();
  } catch (err) {
    console.error(`Cannot use MongoDB at ${safeUri}: ${err.message}`);
    console.error('Is the database running? Try: docker compose up -d');
    process.exit(1);
  }
  app.listen(PORT, () =>
    console.log(`Server on http://localhost:${PORT} (CORS origin: ${CLIENT_ORIGIN}, db: ${safeUri})`)
  );
}

start();
