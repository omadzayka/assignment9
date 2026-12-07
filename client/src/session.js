// The session in localStorage: ONLY { token, user }. Never the password.
const KEY = 'readingList.session';

export function loadSession() {
  try {
    const session = JSON.parse(localStorage.getItem(KEY));
    // Accept only the expected shape; anything else (old format, edited by hand) is ignored.
    if (typeof session?.token === 'string' && typeof session?.user?.email === 'string') {
      return { token: session.token, user: session.user };
    }
  } catch {
    // no storage, or not JSON: no session
  }
  return null;
}

export function saveSession(session) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify({ token: session.token, user: session.user }));
    else localStorage.removeItem(KEY);
  } catch {
    // storage full or blocked: the session still lives in memory until the page is closed
  }
}
