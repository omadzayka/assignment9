import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { login as apiLogin, register as apiRegister, getMe } from './api/auth.js';
import { setAuthToken, setUnauthorizedHandler } from './api/request.js';
import { saveSession } from './session.js';

const AuthContext = createContext(null);

// Holds the session { token, user } (or null) and keeps three places in step:
// React state (for rendering), the request helper (for the header) and localStorage (for reloads).
export function AuthProvider({ initialSession, children }) {
  const [session, setSession] = useState(initialSession);
  const [notice, setNotice] = useState(null); // e.g. "Your session has expired"
  const tokenRef = useRef(initialSession?.token ?? null); // the current token, readable from callbacks

  const applySession = useCallback((next) => {
    tokenRef.current = next?.token ?? null;
    setAuthToken(next?.token);
    saveSession(next);
    setSession(next);
  }, []);

  // The screen changes only after the server has answered with a token.
  const login = useCallback(
    async (email, password) => {
      const { token, user } = await apiLogin(email, password);
      setNotice(null);
      applySession({ token, user });
      return user;
    },
    [applySession]
  );

  // Register, then log in with the same credentials (the password is not kept anywhere).
  const register = useCallback(
    async (email, password) => {
      await apiRegister(email, password);
      return login(email, password);
    },
    [login]
  );

  const logout = useCallback(() => {
    setNotice(null);
    applySession(null);
  }, [applySession]);

  // The API answered 401 to a request that carried a token: the session is over.
  // ProtectedRoute then redirects to the login page, which shows the notice.
  useEffect(() => {
    setUnauthorizedHandler((rejectedToken) => {
      // A late answer to a request made with an older token (before a new login): ignore it.
      if (rejectedToken !== tokenRef.current) return;
      applySession(null);
      setNotice('Your session has expired. Please log in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [applySession]);

  // After a page reload: ask the server who the token belongs to. This refreshes the stored
  // user (a role may have changed) and finds an expired token at once (-> 401 -> handler above).
  useEffect(() => {
    if (!initialSession) return;
    const controller = new AbortController();
    getMe(controller.signal)
      .then((user) => {
        if (tokenRef.current === initialSession.token) applySession({ token: initialSession.token, user });
      })
      .catch(() => {}); // 401 is handled by the unauthorized handler; other errors change nothing
    return () => controller.abort();
  }, [initialSession, applySession]);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      login,
      register,
      logout,
      notice,
    }),
    [session, login, register, logout, notice]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
