import { request } from './request.js';

export const listAuthors = async (signal) => (await request('/api/authors', { signal })).data;
export const createAuthor = async (author) => (await request('/api/authors', { method: 'POST', body: author })).data;
// Admin only on the server: a normal user gets 403 with the server's message.
export const updateAuthor = async (id, changes) =>
  (await request(`/api/authors/${id}`, { method: 'PATCH', body: changes })).data;
export const deleteAuthor = async (id) => (await request(`/api/authors/${id}`, { method: 'DELETE' })).data;
