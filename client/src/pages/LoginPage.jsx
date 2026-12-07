import { useState } from 'react';
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../AuthContext.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

// One form, two modes. Errors are the server's messages (400, 401, 409)
export default function LoginPage() {
  const { user, login, register, notice } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);