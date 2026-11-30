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

// Returns the id, or answers 400 and returns null
function checkId(req, res) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    bad(res, `"${id}" is not a valid id`);
    return null;
  }
  return id;
}

//A book's author must be the id of an existing author. Return's with message or Null.
async function authorProblem(value) {
  if (value === undefined) return null;
  if (typeof value !=='string'|| !mongoose.isObjectIdOrHexString(value)) {
    'author must be the id of an existing author';
  }
  if (!(await Author.exists({ _id: value }))) returns  `author ${value} does not exist`;
  return null;
}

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

// Authors

app.get('/api/authors', route(async (req, res) => {
  const authors = await Author.find().collation(COLLATION).sort({ name: 1 });
  res.json(authors);
}));

app.get('/api/authors/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  const author = await Author.findById(id);
  if (!author) return res.status(404).json({ error: `Author ${id} not found` });
  res.json(author);
}));

app.post('/api/authors', route(async (req, res) => {
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const author = await Author.create(pick(req.body, AUTHOR_FIELDS));
  res.status(201).location(`/api/authors/${author.id}`).json(author);
}));

app.patch('/api/authors/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const author = await Author.findById(id);
  if (!author) return res.status(404).json({ error: `Author ${id} not found` });
  author.set(pick(req.body, AUTHOR_FIELDS));
  await author.save();
  res.json(author);
}));

app.delete('/api/authors/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  const author = await Author.findById(id);
  if (!author) return res.status(404).json({ error: `Author ${id} not found` });
  const bookCount = await Book.countDocuments({ author: id });
  if (bookCount > 0) {
    return res.status(409).json({
      error: `Author "${author.name}" still has ${bookCount} book(s); delete or reassign them first`,
    });
  }
  await author.deleteOne();
  res.status(204).end();
}));

// books

app.get('/api/books', route(async (req, res) => {
  const parsed = parseBookQuery(req.query);
  if (parsed.error) return bad(res, parsed.error);
  const { filter, sortSpec, limit, page } = parsed;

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
  const [totals, genres] = await Promise.all([
    Book.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          read: { $sum: { $cond: ['$read', 1, 0] } },
          averageRating: { $avg: '$rating' }, // $avg ignores null; null if nothing is rated
        },
      },
    ]),
    Book.aggregate([{ $group: { _id: '$genre', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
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

app.get('/api/books/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  const book = await Book.findById(id).populate('author', 'name');
  if (!book) return res.status(404).json({ error: `Book ${id} not found` });
  res.json(book);
}));

app.post('/api/books', route(async (req, res) => {
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const data = pick(req.body, BOOK_FIELDS); // id and unknown fields are dropped
  const problem = await authorProblem(data.author);
  if (problem) return bad(res, problem);
  const book = await Book.create(data); // a duplicate is rejected by the unique index (11000)
  await populateAuthor(book);
  res.status(201).location(`/api/books/${book.id}`).json(book);
}));

// find -> change -> save(): Mongoose validates the whole book.
app.put('/api/books/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const book = await Book.findById(id);
  if (!book) return res.status(404).json({ error: `Book ${id} not found` });

  const data = pick(req.body, BOOK_FIELDS);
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

app.patch('/api/books/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  if (!isObject(req.body)) return bad(res, 'request body must be a JSON object');
  const book = await Book.findById(id);
  if (!book) return res.status(404).json({ error: `Book ${id} not found` });

  const data = pick(req.body, BOOK_FIELDS);
  const problem = await authorProblem(data.author);
  if (problem) return bad(res, problem);

  book.set(data);
  await book.save();
  await populateAuthor(book);
  res.json(book);
}));

app.delete('/api/books/:id', route(async (req, res) => {
  const id = checkId(req, res);
  if (!id) return;
  const deleted = await Book.findByIdAndDelete(id);
  if (!deleted) return res.status(404).json({ error: `Book ${id} not found` });
  res.status(204).end();
}));

// fallback and errors

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

//Four parameters: Express treats this as the error handler
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({error: 'Malformed JSON in request body'});
  }
  console.error(err);
  res.status(500).json({error:'Something went wrong'});
});

//start: connect first, then listen

async function start() {
  const safeUri = MONGODB_URI.replace(/\/\/[^@/]*@/, '//***@'); // never log a password
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    await Promise.all([Author.init(), Book.init()]); // indexes are ready before we accept requests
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
