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

  