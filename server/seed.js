import mongoose from 'mongoose';
import Author from './models/Author.js';
import Book from './models/Book.js';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

const authors = [
  { name: 'Frank Herbert', born: 1920 },
  { name: 'J.R.R. Tolkien', born: 1892 },
  { name: 'Stephen Hawking', born: 1942 },
  { name: 'Carl Sagan', born: 1934 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'Patrick Rothfuss', born: 1973 },
];

// [title, author name, year, genre, read, rating, tags]
const books = [
  ['Dune', 'Frank Herbert', 1965, 'fiction', true, 5, ['classic', 'space']],
  ['Children of Dune', 'Frank Herbert', 1976, 'fiction', false, null, ['space']],
  ['The Hobbit', 'J.R.R. Tolkien', 1937, 'fantasy', true, 4, ['classic', 'adventure']],
  ['The Fellowship of the Ring', 'J.R.R. Tolkien', 1954, 'fantasy', false, null, []],
  ['A Brief History of Time', 'Stephen Hawking', 1988, 'science', true, 4, ['physics']],
  ['Cosmos', 'Carl Sagan', 1980, 'science', false, null, ['space', 'physics']],
  ['Sapiens', 'Yuval Noah Harari', 2011, 'history', false, null, []],
  ['Homo Deus', 'Yuval Noah Harari', 2015, 'non-fiction', true, 3, []],
  ['The Name of the Wind', 'Patrick Rothfuss', 2007, 'fantasy', true, 5, ['adventure']],
  ['Pale Blue Dot', 'Carl Sagan', 1994, 'science', false, null, []],
];

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([Author.init(), Book.init()]); // make sure the unique indexes exist
  await Promise.all([Book.deleteMany({}), Author.deleteMany({})]);

  const savedAuthors = await Author.insertMany(authors);
  const idByName = new Map(savedAuthors.map((a) => [a.name, a.id]));
  await Book.insertMany(
    books.map(([title, name, year, genre, read, rating, tags]) => ({
      title, author: idByName.get(name), year, genre, read, rating, tags,
    }))
  );
  console.log(`Seeded ${authors.length} authors and ${books.length} books.`);
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

