# Reading List (Assignment 11): users, JWT and roles

The Reading List from Assignment 10 is now **multi-user**. People register and log in, the API recognises them by a **JSON Web Token** in the `Authorization: Bearer` header, every user sees and changes **only their own books**, and changing or deleting **authors** is reserved for **administrators**.

- Server: Express 5, Mongoose 9, MongoDB 8 in Docker, `bcrypt` (cost 12), `jsonwebtoken` (HS256), ES modules.
- Client: React (Vite), Context, React Router, Fetch API in `src/api/`.

This continues the Assignment 10 repository. The last Assignment 10 commit is tagged `assignment10-final`; the commits for this assignment are the ones after that tag.

## 1. Install and run

Requirements: Node.js (current LTS), npm, Docker Desktop.

```bash
# 1. database (repository root)
docker compose up -d

# 2. server (second terminal)
cd server
cp .env.example .env          # PowerShell: copy .env.example .env
# put a real secret in .env (JWT_SECRET), generated with:
node -e "console.log(crypto.randomBytes(48).toString('base64url'))"
# and choose SEED_PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD
npm install
npm run seed                  # 3 users, 6 authors, 10 books; safe to run repeatedly
npm run seed-admin            # optional: creates/replaces the admin from ADMIN_EMAIL
npm start                     # or: npm run dev  -> http://localhost:3000

# 3. client (third terminal)
cd client
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

Seeded accounts (all with the password in `SEED_PASSWORD`): `alice@example.com` (user, 5 books), `bob@example.com` (user, 5 books), `admin@example.com` (admin, no books).

| Variable | Where | Default | Meaning |
| --- | --- | --- | --- |
| `PORT` | `server/.env` | `3000` | API port |
| `CLIENT_ORIGIN` | `server/.env` | `http://localhost:5173` | The single origin `cors` allows |
| `MONGODB_URI` | `server/.env` | `mongodb://127.0.0.1:27017/readinglist` | Connection string |
| `JWT_SECRET` | `server/.env` | **none** | Signing secret, at least 32 characters. Missing or shorter: the server prints a message and exits with code 1 before listening |
| `JWT_EXPIRES_IN` | `server/.env` | `1h` | Token lifetime (`60`, `15m`, `1h`, ...) |
| `SEED_PASSWORD` | `server/.env` | none | Password of the seeded accounts (`npm run seed`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | `server/.env` | none | Administrator for `npm run seed-admin` |
| `MONGOOSE_DEBUG` | `server/.env` (optional) | off | `true` logs every query Mongoose sends |
| `VITE_API_URL` | `client/.env` | `http://localhost:3000` | API base URL |

`server/.env` is never committed (`.gitignore`). `server/.env.example` documents every variable with a placeholder; its `JWT_SECRET=change-me` is deliberately too short, so the server refuses to start until a real secret is set.

## 2. File organization

```
compose.yaml                MongoDB 8, port on 127.0.0.1 only, named volume `mongo-data`
server/
  config.js                 reads the environment; exits if JWT_SECRET is missing or < 32 chars
  models/
    User.js                 email (unique, lower case), passwordHash (select: false), role
    Book.js                 + owner (ref User, immutable); unique { owner, author, title }
    Author.js               unchanged
    shared.js               the one toJSON transform: _id -> id, removes __v AND passwordHash
  middleware/
    auth.js                 requireAuth, requireRole(...roles), signToken, sendUnauthorized
    requestLogger.js        method, URL, status, duration when the response finishes
    validateId.js           400 for a malformed :id
  server.js                 middleware order, routes, error helper, 404 fallback, error handler, startup
  seed.js                   empties books, authors, users; inserts sample data
  seed-admin.js             creates or replaces one administrator
  curl-tests.sh             the testing evidence below
  scripts/                  tamper-token.js, make-expired-token.js, hash-timing.js (tests and experiments)
client/src/
  api/                      request.js (token + 401 handler), auth.js, books.js, authors.js
  session.js                load/save { token, user } in localStorage
  AuthContext.jsx           AuthProvider + useAuth: user, token, login, register, logout
  ProtectedRoute.jsx        redirects to /login, remembers the page that was asked for
  pages/                    LoginPage, BooksPage, AccountPage
  components/               Header, AuthorPanel, BookForm, BookItem, Filters, StatsPanel, Pagination, ErrorMessage
  App.jsx, main.jsx         routes; main.jsx loads the session before the first render
```

## 3. Authentication and authorization

### Users

- `email` is trimmed and stored in **lower case** (Mongoose `lowercase`), has a simple format check (`match`), and a **unique index**. A duplicate is detected by MongoDB (error `11000`) and becomes a `409` in the same `dbErrorToResponse` helper as before. There is no search before the insert.
- Only `passwordHash` is stored, never the password. It has `select: false`, so no query returns it unless it asks with `.select('+passwordHash')` (only the login route does). The shared `toJSON` transform also removes it, so even a mistake cannot put it in a response.
- `role` is `user` or `admin`, default `user`. Registration takes only `email` and `password` from the body: `role` and any other field are ignored. Administrators exist only through `npm run seed` / `npm run seed-admin`.

### Registration and login

- `email` and `password` must be strings (`400`). The password must have at least 8 characters and at most **72 bytes** in UTF-8 (`Buffer.byteLength`), see Self-study.
- The email format is validated **before** hashing (`user.validate(['email'])`), so an invalid request does not cost 250 ms of bcrypt.
- The password is hashed with `bcrypt.hash(password, 12)`. It is never logged: the logger prints no bodies.
- Login looks the user up by the lower-cased email, so `Alice@Example.com` works. An **unknown email** and a **wrong password** give exactly the same answer: `401`, `{ "error": "Invalid email or password" }`, `WWW-Authenticate: Bearer realm="reading-list"`. For an unknown email the server still runs `bcrypt.compare` against a dummy hash, so both cases take about the same time.

### Tokens

- `jwt.sign({ role }, JWT_SECRET, { algorithm: 'HS256', subject: userId, expiresIn: JWT_EXPIRES_IN })`. The payload is `sub` (the user id) and `role`, plus the standard time claims `iat` and `exp` that `jsonwebtoken` adds. No email, no hash.
- `jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })`: the algorithm is pinned, so a token with `"alg": "none"` or another algorithm is rejected.
- `requireAuth` loads the user from the database and uses **its** role. The `role` in the token is informative only: a role change takes effect at once, and a token can never claim more than the account has.

### Status codes

| Code | When | Example |
| --- | --- | --- |
| `401` + `WWW-Authenticate: Bearer` | Not authenticated: no token, wrong scheme, malformed, tampered or expired token, or the user no longer exists. One generic message | `GET /api/me` without a header |
| `403` | Authenticated, but the role does not allow it | `alice` (user) sends `DELETE /api/authors/:id` |
| `404` | The book does not exist **or** belongs to another user (same message) | `alice` asks for one of `bob`'s books |
| `500` | The database fails while `requireAuth` loads the user: passed on with `next(err)`, not turned into a `401` | MongoDB stopped |

### Ownership

- Every book query includes `owner: req.user._id`: list and count, one book, `PUT`, `PATCH`, `DELETE` (`findOne` / `findOneAndDelete` with `{ _id, owner }`) and both statistics aggregations (`$match: { owner }`).
- On create the owner is set from `req.user`; an `owner` in the body is dropped by `pick()` (it is not in `BOOK_FIELDS`). `PUT` and `PATCH` cannot change it either, and the schema marks it `immutable` as a second guard.
- The unique index is now `{ owner, author, title }` (case-insensitive title): Alice and Bob can both have *Dune*, Alice cannot have it twice. The old `{ author, title }` index would still block this, so the server and the seed call `Book.syncIndexes()`, which also **drops** indexes that are no longer in the schema.
- Authors stay shared. Deleting an author who still has books of **any** user is a `409`.

## 4. Middleware order

```
1. requestLogger                  every request, also those that end in 400/401
2. cors(...)                      Authorization allowed; X-Total-Count, Location exposed
3. express.json()
4. POST /api/auth/register        public
   POST /api/auth/login           public
5. app.use(['/api/me', '/api/books', '/api/stats', '/api/authors'], requireAuth)
6. protected routes               validateId on every /:id route,
                                  requireRole('admin') on PATCH/DELETE /api/authors/:id
7. 404 fallback for /api
8. error handler (4 parameters)   malformed JSON -> 400, everything else -> 500
```

Why this order:

- **Logger first**, so it sees every request, and it logs in `res.on('finish')`, when the status and duration are known. It never logs bodies or headers, so passwords and tokens never reach the log.
- **`cors` before `requireAuth`.** A request with an `Authorization` header is not "simple", so the browser first sends an `OPTIONS` preflight without the token. If `requireAuth` ran first, the preflight would get a `401` with no CORS headers and the browser would block the real request. `cors` answers the preflight itself (`204`) and the request never reaches `requireAuth`.
- **`express.json()` before the routes** that read `req.body`. It runs before `requireAuth`, so the public routes can use it.
- **Public routes before `requireAuth`**, and `requireAuth` on **path prefixes**: any route added later under `/api/books` or `/api/authors` is protected automatically, without having to remember a middleware argument.
- **`validateId` after `requireAuth`**: a visitor without a token gets `401`, not a hint that the id is malformed. On the admin routes **`requireRole` runs before `validateId`**: a normal user gets `403` whatever the id.
- **404 fallback and error handler last**, as before. Express knows the error handler by its four parameters.

## 5. Client

- **`api/request.js`** keeps the current token in a module variable (`setAuthToken`). Every request adds `Authorization: Bearer <token>` when there is one. On a `401` **for a request that carried a token**, it calls the handler registered with `setUnauthorizedHandler`, passing the token that was rejected. A `401` without a token (wrong password on the login page) is just an error message.
- **`AuthContext.jsx`** keeps `{ token, user }` in state, in the request helper and in `localStorage` (`session.js`; nothing else is stored, never the password). The 401 handler logs out only if the rejected token is still the current one (a late answer for an old token is ignored) and sets the notice "Your session has expired. Please log in again."
- **Reloads**: `main.jsx` reads the session and calls `setAuthToken` **before** `createRoot().render()`, so the first request of the reloaded page already has the header. The provider then calls `GET /api/me` to refresh the stored user and to find an expired token at once.
- **`ProtectedRoute`** sends visitors without a session to `/login` with `state.from` = the page they asked for; after logging in, `LoginPage` sends them back there (default `/books`). The login page has a Log in / Register toggle, shows the server's messages and disables the button while the request runs. After registering, the client logs in with the same credentials.
- **Header** on every protected page: email, role, links to Books and Account, Log out.
- **Authors**: everyone can add one; only an `admin` sees **Edit** and **Delete**. This only mirrors the server: if a request is refused anyway, the server's `403` (or `409`) message is shown in the panel.
- As before: the screen changes only after the server confirms (reload after every change), state updates are immutable, and user text is rendered by React as text, never as HTML.

## 6. Testing evidence

### `curl --include`

`server/curl-tests.sh` runs all requests below (Git Bash or WSL on Windows). Start MongoDB and the server, run `npm run seed`, then from `server/`:

```bash
./curl-tests.sh > curl-output.txt
```

| # | Request | Expected |
| --- | --- | --- |
| 1 | Register `carol-<time>@example.com` | `201`, user without `passwordHash` |
| 2 | Register with `"role": "admin"` | `201`, `"role": "user"` |
| 3 | Register the same email in capitals | `409` |
| 4 | Register `not-an-email` | `400` |
| 5 | Register with `"password": "short"` | `400` |
| 6 | Login `Alice@Example.com` | `200`, `{ token, user }` |
| 7 | Login with a wrong password | `401` |
| 8 | Login with an unknown email | `401`, identical to 7 |
| 9 | `GET /api/me` with a token | `200` |
| 10 | `GET /api/me` without a token | `401` |
| 11 | `GET /api/me` with a tampered token | `401` |
| 12 | `GET /api/me` with an expired token | `401` |
| 13 | Login `bob`, list one of his books | `200`, `200` |
| 14 | Alice: `GET /api/books/<bob's book>`, then a non-existent id | `404`, `404` |
| 15 | Alice: `POST /api/books` with `"owner": "<bob's id>"` | `201`, `owner` = Alice |
| 16 | Alice: `DELETE /api/authors/:id` | `403` |
| 17 | Admin: delete an author with books, create one, delete it | `409`, `201`, `204` |
| 18 | `GET /api/stats` as Alice and as Bob | `200`, different numbers |
| 19 | `OPTIONS /api/books` preflight | `204`, `Access-Control-Allow-Headers` |

**How the special tokens are made**

- *Tampered* (`scripts/tamper-token.js`): split Alice's token at the dots, decode the payload (base64url), set `"role": "admin"`, encode it again and put it back between the **original** header and signature. The signature was computed over the old payload, so `jwt.verify` fails (`invalid signature`) → `401`.
- *Expired* (`scripts/make-expired-token.js`): signs a token for Alice's id with the real secret and `exp` one minute in the past. `jwt.verify` throws `TokenExpiredError` → `401`. (The other way: start the server with `JWT_EXPIRES_IN=10s`, log in, wait 10 seconds.)

```text
TODO: paste curl-output.txt here
```

### `mongosh`

```bash
docker compose exec mongo mongosh readinglist --quiet --eval "db.users.findOne()"
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.findOne()"
```

```text
TODO:
docker compose exec mongo mongosh readinglist --quiet --eval "db.users.findOne()"
 {
  _id: ObjectId('6b16df4362cf1e4f9e68ace7'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$A..o5/X7BubjO1KQ1mX0Weh9kfL/xYZy4wn.W4UF.oY2.ErSvuZNS',
  role: 'user',
  __v: 0,
  createdAt: ISODate('2026-12-07T16:30:59.291Z'),
  updatedAt: ISODate('2026-12-07T16:30:59.291Z')
}
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.findOne()"
{
  _id: ObjectId('6b16df4362cf1e4f9e68acf0'),
  owner: ObjectId('6b16df4362cf1e4f9e68ace7'),
  title: 'Dune',
  author: ObjectId('6b16df4362cf1e4f9e68acea'),
  year: 1965,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [ 'classic', 'space' ],
  __v: 0,
  createdAt: ISODate('2026-12-07T16:30:59.317Z'),
  updatedAt: ISODate('2026-12-07T16:30:59.317Z')
}
```

- `db.users.findOne()`: TODO check against your output: the document has `_id`, `email` (lower case), `passwordHash` (a string starting with `$2b$12$`: algorithm version, cost 12, then 22 characters of salt and 31 of hash), `role`, `createdAt`, `updatedAt`, `__v`. There is **no** `password` field and no plain-text password anywhere.
- `db.books.findOne()`: TODO check against your output: `owner` and `author` are both stored as `ObjectId(...)` references, not as copies of the user or author. `populate` turns `author` into `{ id, name }` in responses; `owner` stays an id.

### Preflight in the browser

TODO: a screenshot, or a description of what you see in DevTools → Network (enable "All", not only Fetch/XHR) when the books page loads: an `OPTIONS /api/books?...` request with status `204`, followed by the `GET`. Request headers of the preflight: `Access-Control-Request-Method: GET`, `Access-Control-Request-Headers: authorization`, `Origin: http://localhost:5173`. Response headers: `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE`, `Access-Control-Allow-Headers: Content-Type,Authorization`.

## 7. Reasoning questions

1. **Order.** TODO
2. **Hashing.** TODO
3. **Tampering.** TODO
4. **Status codes.** TODO
5. **Login messages.** TODO
6. **Logout.** TODO
7. **Token storage.** TODO

## 8. Self-study notes

- **bcrypt and 72 bytes.** bcrypt is built on the Blowfish key schedule, which accepts a key of at most 72 bytes; everything after byte 72 is ignored. So two passwords that share the first 72 bytes would hash the same, and a user who chose a long passphrase would be protected by less of it than they think. The limit is in **bytes**, not characters: `é` is 2 bytes and many emoji are 4 in UTF-8. I check `Buffer.byteLength(password, 'utf8') <= 72` and answer `400` instead of silently cutting the password.
- **Removing the timing difference.** If the login route returned at once for an unknown email but ran bcrypt (about 200 ms at cost 12) for a known one, the response time would tell which emails have accounts. At startup the server hashes a dummy password once (`DUMMY_HASH`); for an unknown email it runs `bcrypt.compare(password, DUMMY_HASH)`, which always fails but takes the same time.
- **Generating a secret.** `crypto.randomBytes(48)` returns 48 bytes from the operating system's secure random generator; `.toString('base64url')` makes them a 64-character string safe for `.env`. 48 random bytes are 384 bits, more than enough for HS256 (256-bit hash). A word or a sentence is not random enough: HS256 tokens can be attacked offline by guessing the secret.
- **`jwt.verify` options and errors.** `algorithms: ['HS256']` lists the only accepted algorithm (protects against `alg: none` and algorithm confusion). `subject` and `expiresIn` in `jwt.sign` produce the `sub` and `exp` claims. `verify` throws `TokenExpiredError` (expired), `NotBeforeError` (`nbf` in the future) and `JsonWebTokenError` (malformed, bad signature, wrong algorithm...). The first two are subclasses of `JsonWebTokenError`, so `requireAuth` checks `err instanceof jwt.JsonWebTokenError` → `401`; any other error goes to `next(err)` → `500`.
- **`WWW-Authenticate`.** HTTP says a `401` response must include a `WWW-Authenticate` header naming the authentication scheme(s) the server accepts, here `Bearer realm="reading-list"` (RFC 9110; RFC 6750 for Bearer tokens). It tells the client *how* to authenticate. A `403` does not need it: the client is already authenticated, and logging in again would not help.
- **Producing an expired token.** Either a very short `expiresIn` (`JWT_EXPIRES_IN=10s`, then wait) or signing a payload whose `exp` is already in the past, which is what `scripts/make-expired-token.js` does. `jsonwebtoken` allows 0 seconds of clock tolerance by default, so the token is rejected at once.
- **Refresh tokens (not implemented).** A short-lived **access token** (minutes) is sent with every request; a long-lived **refresh token** is stored more safely (often an `httpOnly` cookie) and sent only to one endpoint such as `POST /api/auth/refresh`, which issues a new access token. The server keeps refresh tokens in the database, so it can revoke them (real logout, "log out everywhere") and can rotate them on every use to detect theft. A stolen access token is then useful only for a few minutes.

## 9. Changes and fixes from Assignment 10

- `models/shared.js` removed `_v` instead of `__v`, so `__v` appeared in every response. It now removes `__v` and `passwordHash`.
- `authorProblem()` in `server.js` had a missing `return` and a typo (`returns`), so a book with a non-existent author crashed with a `500` instead of a `400`.
- The inline `checkId()` was replaced by the `validateId` middleware.
- The books page's initial filters had no `page` and no `author`, so the pager showed "Page undefined" and the author filter was uncontrolled.
- The old `App.jsx` became `pages/BooksPage.jsx`; `App.jsx` now holds only the routes.

## 10. Design notes carried over from Assignment 10

- **Validation lives in the schemas**; the routes do not repeat these rules. `PATCH` and `PUT` use find → change → `save()`, so Mongoose validates the whole book (the `rating`/`read` rule needs the whole document).
- **One helper** (`dbErrorToResponse`, used by the `route()` wrapper) turns `ValidationError` and `CastError` into `400` and `11000` into `409` (now with three messages: email, book, author).
- **Statistics** use the aggregation pipeline (`$match`, `$group`), now limited to the caller's books.
- **Paging:** `GET /api/books` returns an array; the total is in `X-Total-Count`, listed in CORS `exposedHeaders`.
- **Sorting by rating:** MongoDB sorts `null` before every number, so unrated books come first with `order=asc` and last with `order=desc`.
