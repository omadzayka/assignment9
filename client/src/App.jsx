import { useEffect, useState } from 'react';
import { listBooks, getStats, createBook, replaceBook, patchBook, deleteBook } from './api/books.js';
import Filters from './components/Filters.jsx';
import StatsPanel from './components/StatsPanel.jsx';
import BookForm from './components/BookForm.jsx';
import BookItem from './components/BookItem.jsx';
import AuthorPanel from './components/Author.jsx';
import Pagination from './components/Pagination.jsx';
import ErrorMessage from './components/ErrorMessage.jsx';

const PAGE_SIZE = 10;
const INITIAL_FILTERS = { q: '', genre: '', read: '', sort: '', order: 'asc' };

export default function App() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState(null);
  const [authors, setAuthors] = useState([]);
  const [authorsError, setAuthorsError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0); // bump after every successful book change
  const [authorsKey, setAuthorsKey] = useState(0); // bump after every successful author change
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  // Books: a new request whenever a filter, the page or reloadKey changes; stale responses are ignored.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const { page, order, ...rest } = filters;
    const params = { ...rest, order: filters.sort ? order : '', page, limit: PAGE_SIZE };
    listBooks(params, controller.signal)
      .then(({ books: list, total: count }) => {
        const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
        if (list.length === 0 && page > lastPage) {
          // Never stay on an empty page: go to the last page that exists.
          setFilters((f) => ({ ...f, page: lastPage }));
          return;
        }
        setBooks(list);
        setTotal(count);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return; // superseded by a newer request
        setError(err);
        setLoading(false);
      });
    return () => controller.abort();
  }, [filters, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    getStats(controller.signal)
      .then((data) => { setStats(data); setStatsError(null); })
      .catch((err) => { if (err.name !== 'AbortError') setStatsError(err); });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    listAuthors(controller.signal)
      .then((data) => { setAuthors(data); setAuthorsError(null); })
      .catch((err) => { if (err.name !== 'AbortError') setAuthorsError(err); });
    return () => controller.abort();
  }, [authorsKey]);

  // Runs a book mutation; the screen only changes after the server confirms (via reload).
  async function mutate(action, onSuccess) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      onSuccess?.(); // runs together with the reload below, so there is a single new request
      setReloadKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  // Row actions have no form, so their errors go to the banner.
  const safe = (fn) => fn().catch((err) => setActionError(err));

  const handleAdd = (data) => mutate(() => createBook(data));
  const handleEdit = (data) => mutate(() => replaceBook(editing.id, data), () => setEditing(null));
  const handleToggleRead = (book) =>
    safe(() => mutate(() => patchBook(book.id, book.read ? { read: false, rating: null } : { read: true })));
  const handleRate = (book, rating) => safe(() => mutate(() => patchBook(book.id, { rating })));
  const handleDelete = (book) => {
    if (!window.confirm(`Delete “${book.title}”?`)) return;
    const wasLastOnPage = books.length === 1 && filters.page > 1;
    safe(() =>
      mutate(
        () => deleteBook(book.id),
        () => { if (wasLastOnPage) setFilters((f) => ({ ...f, page: f.page - 1 })); }
      )
    );
  };
