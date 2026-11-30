import { request } from './request.js';

export const listAuthors = async (signal) => (await request('/api/authors', { signal })).data;
export const createAuthor = async (author) => (await request('/api/authors', { method: 'POST', body: author })).data;
export const deleteAuthor = async (id) => (await request(`/api/authors/${id}`, { method: 'DELETE' })).data;
