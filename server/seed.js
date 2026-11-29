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

