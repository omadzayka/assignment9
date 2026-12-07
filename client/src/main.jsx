import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import { AuthProvider } from './AuthContext.jsx';
import { loadSession } from './session.js';
import { setAuthToken } from './api/request.js';
import './index.css';

// Read the saved session BEFORE the first render: the very first request of a reloaded
// page (made by an effect during that render) already carries the token.
const initialSession = loadSession();
setAuthToken(initialSession?.token);

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider initialSession={initialSession}>
      <App />
    </AuthProvider>
  </BrowserRouter>
);
