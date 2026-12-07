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

// The signed-in user's books (the server only ever returns the caller's own).
export default function BooksPage() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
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

  const handleAddAuthor = async (data) => {
    await createAuthor(data);
    setAuthorsKey((k) => k + 1);
  };
  const handleUpdateAuthor = async (id, changes) => {
    await updateAuthor(id, changes); // a 403 throws here and AuthorPanel shows the server's message
    setAuthorsKey((k) => k + 1);
    setReloadKey((k) => k + 1); // book rows show the author's name
  };
  const handleDeleteAuthor = async (author) => {
    await deleteAuthor(author.id); // a 409 throws here and AuthorPanel shows the server's message
    setAuthorsKey((k) => k + 1);
    setFilters((f) => (f.author === author.id ? { ...f, author: '', page: 1 } : f));
  };

  // Any filter change goes back to page 1.
  const handleFilterChange = (next) => setFilters({ ...next, page: 1 });
  const handlePageChange = (page) => setFilters((f) => ({ ...f, page }));

  return (
    <main>
      <Header />
      <StatsPanel stats={stats} error={statsError?.message} />
      <ErrorMessage error={authorsError} prefix="Could not load authors: " />

      <AuthorPanel authors={authors} isAdmin={isAdmin} onAdd={handleAddAuthor}
        onUpdate={handleUpdateAuthor} onDelete={handleDeleteAuthor} />

      {editing ? (
        <BookForm key={editing.id} initial={editing} authors={authors} onSubmit={handleEdit} onCancel={() => setEditing(null)} />
      ) : (
        <BookForm authors={authors} onSubmit={handleAdd} />
      )}

      <Filters filters={filters} authors={authors} onChange={handleFilterChange} />
      <ErrorMessage error={actionError} />

      {loading && <p>Loading books…</p>}
      <ErrorMessage error={error} prefix="Could not load books: " />
      {!loading && !error && books.length === 0 && <p className="muted">No books match these filters.</p>}
      {!error && books.length > 0 && (
        <ul style={{ padding: 0 }}>
          {books.map((b) => (
            <BookItem key={b.id} book={b} busy={busy} onToggleRead={handleToggleRead}
              onRate={handleRate} onEdit={setEditing} onDelete={handleDelete} />
          ))}
        </ul>
      )}
      {!error && (
        <Pagination page={filters.page} total={total} pageSize={PAGE_SIZE} disabled={loading} onPageChange={handlePageChange} />
      )}
    </main>
  );
}

