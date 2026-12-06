// npm run seed: empties books, authors and users, then inserts sample data.
// Safe to run again and again; the passwords come from SEED_PASSWORD in .env.
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import Author from './models/Author.js';
import Book from './models/Book.js';
import User from './models/User.js';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
const password = process.env.SEED_PASSWORD;

if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
  console.error('SEED_PASSWORD must be set in server/.env (8 characters to 72 bytes).');
  process.exit(1);
}

// Every seeded account gets SEED_PASSWORD (hashed separately, so each has its own salt).
const users = [
  { email: 'alice@example.com', role: 'user' },
  { email: 'bob@example.com', role: 'user' },
  { email: 'admin@example.com', role: 'admin' },
];

const authors = [
  { name: 'Frank Herbert', born: 1920 },
  { name: 'J.R.R. Tolkien', born: 1892 },
  { name: 'Stephen Hawking', born: 1942 },
  { name: 'Carl Sagan', born: 1934 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'Patrick Rothfuss', born: 1973 },
];

// [owner email, title, author name, year, genre, read, rating, tags]
// "Dune" belongs to both Alice and Bob: allowed, because the unique rule is per owner.
const books = [
  ['alice@example.com', 'Dune', 'Frank Herbert', 1965, 'fiction', true, 5, ['classic', 'space']],
  ['alice@example.com', 'The Hobbit', 'J.R.R. Tolkien', 1937, 'fantasy', true, 4, ['classic', 'adventure']],
  ['alice@example.com', 'A Brief History of Time', 'Stephen Hawking', 1988, 'science', true, 4, ['physics']],
  ['alice@example.com', 'Sapiens', 'Yuval Noah Harari', 2011, 'history', false, null, []],
  ['alice@example.com', 'The Name of the Wind', 'Patrick Rothfuss', 2007, 'fantasy', false, null, ['adventure']],
  ['bob@example.com', 'Dune', 'Frank Herbert', 1965, 'fiction', false, null, ['space']],
  ['bob@example.com', 'Children of Dune', 'Frank Herbert', 1976, 'fiction', true, 3, ['space']],
  ['bob@example.com', 'Cosmos', 'Carl Sagan', 1980, 'science', true, 5, ['space', 'physics']],
  ['bob@example.com', 'Homo Deus', 'Yuval Noah Harari', 2015, 'non-fiction', false, null, []],
  ['bob@example.com', 'Pale Blue Dot', 'Carl Sagan', 1994, 'science', false, null, []],
];

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([Author.init(), User.init(), Book.syncIndexes()]); // drops the old book index
  await Promise.all([Book.deleteMany({}), Author.deleteMany({}), User.deleteMany({})]);

  const hashes = await Promise.all(users.map(() => bcrypt.hash(password, 12)));
  const savedUsers = await User.insertMany(users.map((u, i) => ({ ...u, passwordHash: hashes[i] })));
  const userIdByEmail = new Map(savedUsers.map((u) => [u.email, u._id]));

  const savedAuthors = await Author.insertMany(authors);
  const authorIdByName = new Map(savedAuthors.map((a) => [a.name, a._id]));

  await Book.insertMany(
    books.map(([email, title, name, year, genre, read, rating, tags]) => ({
      owner: userIdByEmail.get(email),
      title,
      author: authorIdByName.get(name),
      year,
      genre,
      read,
      rating,
      tags,
    }))
  );
  console.log(
    `Seeded ${users.length} users (${users.map((u) => `${u.email} [${u.role}]`).join(', ')}), ` +
      `${authors.length} authors and ${books.length} books. Password: the value of SEED_PASSWORD.`
  );
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
