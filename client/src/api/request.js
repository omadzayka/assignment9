const BASE_URL = import.meta.env.VITE_API_URL;

// An error that also carries the HTTP status and the 'details' of a 400 validation response.
export class ApiError extends Error {
  constructor(message, status, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

// The current token and what to do when the API rejects it. Set by AuthContext
// (and by main.jsx before the first render, so a reloaded page sends the token at once).
let authToken = null;
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token ?? null;
}

// handler(tokenThatWasRejected) is called when the API answers 401 to a request that
// carried a token: the session has expired or is no longer valid.
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Shared helper for all API modules: adds the Bearer token, sets Content-Type only with
// a body, turns { error, details } into an ApiError, handles 204. Returns { data, headers }.
export async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  const sentToken = authToken; // remember which token THIS request used
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`;

  const options = { method, signal, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`${BASE_URL}${path}`, options);

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    let details = [];
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
      if (Array.isArray(data?.details)) details = data.details;
    } catch {
      // body was not JSON; keep the generic message
    }
    // A 401 WITHOUT a token (a wrong password on the login page) is not an expired session.
    if (response.status === 401 && sentToken) unauthorizedHandler?.(sentToken);
    throw new ApiError(message, response.status, details);
  }
  const data = response.status === 204 ? null : await response.json();
  return { data, headers: response.headers };
}
