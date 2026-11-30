const BASE_URL = import.meta.env.VITE_API_URL;

// an error that also carries the HTTP status and the 'details' of 400 validation response
export class ApiError extends Error {
    constructor(message, status, details = [] ) {
        super(message);
        this.name ='ApiError';
        this.status = status;
        this.details = details;
    }
}

//Shared helper for all API modules: sets Content-Type only with a body,
//turns {error, details} into an ApiError, handles 204. Returns with data
export async function request(path, { method = 'GET', body, signal } = {}) {
  const options = { method, signal };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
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
    throw new ApiError(message, response.status, details);
  }
  const data = response.status === 204 ? null : await response.json();
  return { data, headers: response.headers };
}
