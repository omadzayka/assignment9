import { useEffect, useState } from 'react';
import { listBooks, getStats, createBook, replaceBook, patchBook, deleteBook } from '../api/books.js';
import { listAuthors, createAuthor, updateAuthor, deleteAuthor } from '../api/authors.js';
import { useAuth } from '../AuthContext.jsx';
import Header from '../components/Header.jsx';
import Filters from '../components/Filters.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import BookForm from '../components/BookForm.jsx';
import BookItem from '../components/BookItem.jsx';
import AuthorPanel from '../components/AuthorPanel.jsx';
import Pagination from '../components/Pagination.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

const PAGE_SIZE = 10;
const INITIAL_FILTERS = { q: '', genre: '', author: '', read: '', sort: '', order: 'asc', page: 1 };