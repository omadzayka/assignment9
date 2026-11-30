# Reading List (Assignment 10): MongoDB + Mongoose

An Express 5 REST API with **Mongoose 9** and **MongoDB** (authors and books), and a React (Vite) client. Books survive a restart, every book references an author, and the client supports authors, tags, search, filters, sorting and paging.

> Database: local MongoDB in Docker (`compose.yaml`). No Atlas.

This continues the Assignment 9 repository. The last Assignment 9 commit is tagged `assignment9-final`.

## 1. Install and run

Requirements: Node.js (current LTS), npm, Docker Desktop.

```bash
# 1. database (repository root)
docker compose up -d

# 2. server (second terminal)
cd server
cp .env.example .env          # PowerShell: copy .env.example .env
npm install
npm run seed                  # 6 authors, 10 books; safe to run repeatedly
npm start                     # or: npm run dev  -> http://localhost:3000

# 3. client (third terminal)
cd client
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

| Variable | Where | Default | Meaning |
| --- | --- | --- | --- |
| `PORT` | `server/.env` | `3000` | API port |
| `CLIENT_ORIGIN` | `server/.env` | `http://localhost:5173` | The single origin `cors` allows |
| `MONGODB_URI` | `server/.env` | `mongodb://127.0.0.1:27017/readinglist` | Connection string |
| `MONGOOSE_DEBUG` | `server/.env` (optional) | off | `true` logs every query Mongoose sends |
| `VITE_API_URL` | `client/.env` | `http://localhost:3000` | API base URL |

Notes:
- The server connects to MongoDB (3 s `serverSelectionTimeoutMS`) and builds the indexes (`Model.init()`) **before** it listens. If the connection fails it prints a clear message and exits with code 1.
- Vite and `node --env-file` read `.env` only at startup: restart after changing it.
- `CLIENT_ORIGIN` must equal the address in the browser's address bar exactly (see Challenges).

## 2. File organization

```
compose.yaml              MongoDB 8, port on 127.0.0.1 only, named volume `mongo-data`
server/
  models/
    Author.js             schema, unique name index (case-insensitive)
    Book.js               schema, rating rule, tags, unique title+author index
    shared.js             the one shared toJSON transform + year validator
  server.js               routes, one database-error helper, 404 fallback, error middleware, startup
  seed.js                 empties both collections and inserts the sample data
  .env.example            documents PORT, CLIENT_ORIGIN, MONGODB_URI
client/src/
  api/                    request.js (shared helper), books.js, authors.js
  components/             Filters, StatsPanel, BookForm, BookItem, AuthorPanel, Pagination, ErrorMessage
  App.jsx, main.jsx
```

`booksStore.js` and `validate.js` from Assignment 9 were removed in a commit of their own: their work now belongs to the models and the routes.

## 3. Design notes

- **Validation lives in the schemas** (types, `required`, `min`/`max`, `minLength`/`maxLength`, `enum`, defaults, custom validators for the rating rule and the number of tags). The routes do not repeat these rules.
- **The `rating` rule** (allowed only when `read` is `true`) is enforced by two validators: one on `rating` and one on `read`, so it also works when a `PATCH` sends only `read` or only `rating`.
- **`PATCH` and `PUT`** use find → change → `save()`, so Mongoose validates the whole book. For `PUT`, omitted optional fields return to their defaults.
- **One helper** (`dbErrorToResponse`, used by a `route()` wrapper) turns `ValidationError` and `CastError` into `400` and duplicate key `11000` into `409`; anything else goes to the error middleware (`500`).
- **Duplicates** come from the database's unique index, not from a search before the insert.
- **Statistics** are computed in MongoDB with the aggregation pipeline on every request.
- **Paging:** `GET /api/books` returns an array; the total number of matching books (same filter, before paging) is in the `X-Total-Count` header. The page and the count run together with `Promise.all`. The header is listed in the CORS `exposedHeaders`, otherwise the browser hides it from the client.

### Sorting by rating: where do unrated books appear?

MongoDB sorts `null` **before** every number. So with `order=asc` the books **without a rating come first**, and with `order=desc` they come **last**. I kept this natural behaviour because the database does the whole sort and no extra code is needed.

## 4. Testing evidence

### `curl --include` requests

Run `./curl-tests.sh` (Git Bash or WSL; in PowerShell run the commands one by one with `curl.exe`) after `npm run seed`, with the server running, and paste the output here.

```text
TODO: 
$ curl --include http://localhost:3000/api/books?genre=fantasy&sort=year&order=desc&limit=2
HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 3
Content-Type: application/json; charset=utf-8
Content-Length: 586

[{"id":"6b0d629192e7342e9cf86035","title":"The Name of the Wind","author":{"id":"6b0d629192e7342e9cf8602c","name":"Patrick Rothfuss"},"year":2007,"genre":"fantasy","read":true,"rating":5,"tags":["adventure"],"__v":0,"createdAt":"2026-11-30T11:48:33.772Z","updatedAt":"2026-11-30T11:48:33.772Z"},{"id":"6b0d629192e7342e9cf86030","title":"The Fellowship of the Ring","author":{"id":"6b0d629192e7342e9cf86028","name":"J.R.R. Tolkien"},"year":1954,"genre":"fantasy","read":false,"rating":null,"tags":[],"__v":0,"createdAt":"2026-11-30T11:48:33.772Z","updatedAt":"2026-11-30T11:48:33.772Z"}]


$ curl --include http://localhost:3000/api/books/6b0d629192e7342e9cf8602d
HTTP/1.1 200 OK
```

The script covers all required cases:

| # | Request | Expected |
| --- | --- | --- |
| 1 | `GET /api/books?genre=fantasy&sort=year&order=desc&limit=2` | `200`, `X-Total-Count` header |
| 2 | `GET /api/books/:id` | `200`, populated author `{ id, name }` |
| 3 | `GET /api/stats` (before) | `200` |
| 4 | `POST /api/books` | `201`, `Location` header |
| 5 | `POST /api/books` with an invalid body | `400` with `details` |
| 6 | `POST /api/books` with `read: false` and `rating: 4` | `400` |
| 7 | `GET /api/books/abc` | `400` (malformed id) |
| 8 | `GET /api/books/000000000000000000000000` | `404` (well-formed, no match) |
| 9 | `POST /api/books` with an author id that does not exist | `400` |
| 10 | `POST /api/books` with the same title in other letter case | `409` |
| 11 | `DELETE /api/authors/:id` of an author with books | `409` |
| 12 | `PATCH /api/books/:id` | `200` |
| 13 | `GET /api/stats` (after) | `200`, numbers changed |
| 14 | `DELETE /api/books/:id` | `204` |
| 15 | the same `DELETE` again | `404` |

### `mongosh`

```bash
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.findOne()"
docker compose exec mongo mongosh readinglist --quiet --eval "db.authors.findOne()"
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.getIndexes()"
```

```text
TODO:
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.findOne()"
{
  _id: ObjectId('6b0d629192e7342e9cf8602d'),
  title: 'Dune',
  author: ObjectId('6b0d629192e7342e9cf86027'),
  year: 1965,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [ 'classic', 'space' ],
  __v: 0,
  createdAt: ISODate('2026-11-30T11:48:33.771Z'),
  updatedAt: ISODate('2026-11-30T11:48:33.771Z')
}

docker compose exec mongo mongosh readinglist --quiet --eval "db.authors.findOne()"
{
  _id: ObjectId('6b0d629192e7342e9cf86027'),
  name: 'Frank Herbert',
  born: 1920,
  __v: 0,
  createdAt: ISODate('2026-11-30T11:48:33.761Z'),
  updatedAt: ISODate('2026-11-30T11:48:33.761Z')
}
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.getIndexes()"
{ v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { author: 1, title: 1 },
    name: 'author_1_title_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
```

What to look for and explain (check it against your own output):

- `db.books.findOne()`: `author` is stored as a plain **ObjectId** (a reference, no name inside), while `tags` is an **embedded array** of strings. `__v`, `createdAt` and `updatedAt` are stored in the document; `toJSON` hides `__v` and renames `_id` to `id` only in the API.
- `db.authors.findOne()`: `name`, optional `born`, and the timestamps.
- `db.books.getIndexes()`: next to the default `_id_` index, the unique index `author_1_title_1` with `collation: { locale: 'en', strength: 2 }`. This is what rejects a duplicate title for the same author, regardless of letter case.

## 5. Reasoning questions

> Questions 1, 2, 3 and 6 are experiments. Run each one and adjust the answer to what you actually observed before submitting.

1. **Persistence.** After restarting the server the data was still there, because it lives in MongoDB and not in the Node process. `docker compose down` followed by `up -d` also kept it, because the data is in the named volume `mongo-data` (the `volumes:` entries in `compose.yaml`), not inside the container. After `docker compose down -v` the volume was deleted, so the database came back empty until I ran `npm run seed` again.

2. **`unique`.** Creating the same book twice gives a `MongoServerError` with code `11000` (`E11000 duplicate key error`), not a Mongoose `ValidationError`. `unique` is a database index, not a validator: Mongoose cannot know about other documents before saving, and only MongoDB can check this atomically. In my code the `route()` wrapper passes every error to `dbErrorToResponse`, which turns code `11000` into a `409`.

3. **Update validators.** `findByIdAndUpdate` with no options saved the year in the future, because update validators are off by default. With `runValidators: true` it rejected it. Even then update validators see only the changed fields and have no document (`this`), so a cross-field rule like "rating only when read" cannot work. That is why `PATCH` and `PUT` use find → change → `save()`, which validates the whole document.

4. **Not found vs invalid.** A malformed id (not 24 hex characters) cannot be cast to an ObjectId, so Mongoose would throw a `CastError`; my code checks `mongoose.isObjectIdOrHexString` first and answers `400`. A well-formed id that matches nothing is a valid query with no result: `findById` returns `null` and the API answers `404`.

5. **Embedding vs referencing.** Tags are small, belong to one book and are always read with it, so embedding them needs no extra query. An author is shared by many books and has its own resource, so it is referenced and a name change happens in one place. If tags needed their own data or pages (for example a tag list with counts), I would make them a collection; if authors were just a name string used by one book, I would embed them.

6. **Integrity and `populate`.** After deleting an author who has books (check removed), requesting one of their books shows `"author": null`, because `populate` finds no matching author. For a list of ten books `populate` sends **two** queries: one for the books, and one for all the distinct authors with `_id: { $in: [...] }` (visible with `MONGOOSE_DEBUG=true`).

7. **Secrets and configuration.** The connection string is in `server/.env` (the real value, **not** committed, listed in `.gitignore`), in `server/.env.example` (committed, placeholder only) and as a local default in `server.js` (committed, no password). A classmate or a hosted database only copies `.env.example` to `.env` and changes `MONGODB_URI`; no code changes.

## 6. Self-study notes

- **Case-insensitive unique title.** A unique compound index `{ author, title }` with `collation: { locale: 'en', strength: 2 }` (strength 2 ignores letter case) in the book schema. MongoDB itself rejects `NEUROMANCER` after `Neuromancer` with `11000`. I test it with request 10 of `curl-tests.sh`.
- **Statistics with the aggregation pipeline.** I used `$group` (`$sum`, `$cond`, `$avg`) so the database counts and only a few numbers travel to Node, instead of loading every book into JavaScript. `$avg` ignores `null`, so `averageRating` is `null` when nothing is rated.
- **`isValidObjectId` vs `isObjectIdOrHexString`.** `isValidObjectId` also accepts values Mongoose can cast (for example any 12-character string or a number), so `"abcdefghijkl"` would pass. `isObjectIdOrHexString` accepts only a real ObjectId or a 24-character hex string, which is what an id in a URL should be, so I use it.
- **Query logging.** `mongoose.set('debug', true)` (I enable it with `MONGOOSE_DEBUG=true`) prints each query. It shows that `populate` sends a second `find` on `authors` with `_id: { $in: [...] }`, so a list of ten books costs two queries, not eleven.
- **`lean()`.** It returns plain objects instead of Mongoose documents, so the schema's `toJSON` transform does not run and `_id` and `__v` would leak into the response. I do not use `lean()` for responses.
- **MongoDB logs.** `docker compose logs mongo` (add `-f` to follow).

## 7. Challenges

- **Files in the wrong place.** I first ran `npm init` in the project root, which created an empty `package-lock.json` and a CommonJS `package.json`. Everything had to move into `server/`, with `"type": "module"` and the `start`, `dev` and `seed` scripts.
- **A misnamed file.** The server crashed with `ERR_MODULE_NOT_FOUND` because the file was `BookStore.js` and not `booksStore.js`. Node imports need the exact name.
- **Files copied incomplete or empty.** An empty `compose.yaml` gave "empty compose file"; an incomplete `models/shared.js` gave "does not provide an export named toJSONTransform"; typos and missing lines caused `useState is not defined`, `listAuthors is not defined` and an import path written as `/request.js` instead of `./request.js`. The terminal or the browser console named the file and line each time, so the fix was always a few lines.
- **Empty `server/.env`.** The server still ran, because every variable has a default, but the file had to be filled in so the configuration is visible and changeable.
- **CORS and ports.** "Failed to fetch" was `blocked by CORS policy` because Vite moved to port 5174 when old Vite terminals still held 5173, while the server only allowed 5173. After changing `CLIENT_ORIGIN` to 5174 and back, the opposite mismatch appeared. The fix was to close the old terminals so Vite uses 5173 and keep `CLIENT_ORIGIN` equal to the address bar. The browser's error names both values.
- **Connection refused.** After restarting terminals, `ERR_CONNECTION_REFUSED` meant the server was no longer running (CORS was not the problem anymore). Docker, the server and the client are three separate processes that must all be running.
- **The shared request helper changed.** `request()` now returns `{ data, headers }` so the client can read `X-Total-Count`. An old `getStats` still returned that object directly, so `StatsPanel` received no `averageRating` and crashed with `Cannot read properties of undefined (reading 'toFixed')`. Every API function now ends with `.data`, and the panel checks `== null`.
- **The `rating` rule on `PATCH`.** Sending only `{ "rating": 4 }` for an unread book, or only `{ "read": false }` for a rated book, had to fail. A validator on `rating` alone cannot catch the second case, so `read` has its own validator (`isModified('rating')` avoids reporting the same problem twice).
- **`X-Total-Count` invisible to the browser.** CORS hides custom response headers from JavaScript unless they are listed in `exposedHeaders`.