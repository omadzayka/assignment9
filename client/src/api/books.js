import { request } from './request.js';

// Returns { books, total }; total comes from the X-Total-Count header.
export async function listBooks(filters, signal) {
  const params = new URLSearchParams(); // handles encoding safely
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value != null) params.set(key, value);
  }
  const { data, headers } = await request(`/api/books?${params}`, { signal });
  return { books: data, total: Number(headers.get('X-Total-Count')) || 0 };
}

export const getStats = (signal) => request('/api/stats', { signal });
export const createBook = (book) => request('/api/books', { method: 'POST', body: book });
export const replaceBook = (id, book) => request(`/api/books/${id}`, { method: 'PUT', body: book });
export const patchBook = (id, changes) => request(`/api/books/${id}`, { method: 'PATCH', body: changes });
export const deleteBook = (id) => request(`/api/books/${id}`, { method: 'DELETE' });