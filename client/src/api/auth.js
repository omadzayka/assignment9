import { request } from './request.js';

// Returns { token, user }.
export const login = async (email, password) =>
  (await request('/api/auth/login', { method: 'POST', body: { email, password } })).data;

// Returns the new user (no token: the client logs in afterwards).
export const register = async (email, password) =>
  (await request('/api/auth/register', { method: 'POST', body: { email, password } })).data;

// The user the current token belongs to.
export const getMe = async (signal) => (await request('/api/me', { signal })).data;
