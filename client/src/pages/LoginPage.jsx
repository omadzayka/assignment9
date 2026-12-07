import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

// One form, two modes. Errors are the server's messages (400, 401, 409).
export default function LoginPage() {
  const { user, login, register, notice } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  // Where to go after logging in: the page that sent the visitor here, else the books.
  const from = location.state?.from;
  const destination = from && from.pathname !== '/login' ? `${from.pathname}${from.search}${from.hash}` : '/books';

  // Logged in (also right after a successful submit): leave the login page.
  if (user) return <Navigate to={destination} replace />;

  const isLogin = mode === 'login';

  async function handleSubmit(e) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (isLogin) await login(email, password);
      else await register(email, password);
      // Success: the context now has a user, and the next render redirects.
    } catch (err) {
      setError(err);
      setPending(false);
    }
  }

  function switchMode() {
    setMode(isLogin ? 'register' : 'login');
    setError(null);
  }

  return (
    <main style={{ maxWidth: 420 }}>
      <h1>Reading List</h1>
      {notice && <p className="notice" role="status">{notice}</p>}
      <form className="card" onSubmit={handleSubmit}>
        <h3>{isLogin ? 'Log in' : 'Create an account'}</h3>
        <label>Email
          <input type="email" value={email} autoComplete="email" required
            onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Password{!isLogin && ' (at least 8 characters)'}
          <input type="password" value={password} required
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            onChange={(e) => setPassword(e.target.value)} />
        </label>
        <ErrorMessage error={error} />
        <div className="row" style={{ marginTop: '.75rem' }}>
          <button type="submit" disabled={pending}>
            {pending ? 'Please wait…' : isLogin ? 'Log in' : 'Register'}
          </button>
          <button type="button" className="link" onClick={switchMode} disabled={pending}>
            {isLogin ? 'No account yet? Register' : 'Already registered? Log in'}
          </button>
        </div>
      </form>
    </main>
  );
}
