import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import Author from './models/Author.js';
import Book, { GENRES } from './models/Book.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'https://localhost:5173';
const MONGODB_URL = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

if (process.env.MONGOOSE_DEBUG === 'true') mongoose.set('debug', true);

const app = express();
// Single origin; expose the headers the client needs to read.
app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count', 'Location'] }));
app.use(express.json());