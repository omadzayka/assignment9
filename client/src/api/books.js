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

export const getStats = async (signal) => (await request('/api/stats', { signal })).data;
export const createBook = async (book) => (await request('/api/books', { method: 'POST', body: book })).data;
export const replaceBook = async (id, book) => (await request(`/api/books/${id}`, { method: 'PUT', body: book })).data;
export const patchBook = async (id, changes) => (await request(`/api/books/${id}`, { method: 'PATCH', body: changes })).data;
export const deleteBook = async (id) => (await request(`/api/books/${id}`, { method: 'DELETE' })).data;