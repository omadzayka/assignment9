import { useEffect, useState } from 'react';
import { getMe } from '../api/auth.js';
import Header from '../components/Header.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

export default function AccountPage () {
    const [me, setMe ] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
    const controller = new AbortController();
    getMe(controller.signal)
      .then(setMe)
      .catch((err) => { if (err.name !== 'AbortError') setError(err); });
    return () => controller.abort();
  }, []);

  return (
    <main>
      <Header />
      <section className="card">
        <h3>Your account</h3>
        <ErrorMessage error={error} />
        {!me && !error && <p>Loading…</p>}
        {me && (
          <dl>
            <dt>Email</dt><dd>{me.email}</dd>
            <dt>Role</dt><dd>{me.role}</dd>
            <dt>Account id</dt><dd><code>{me.id}</code></dd>
            <dt>Registered</dt><dd>{new Date(me.createdAt).toLocaleString()}</dd>
          </dl>
        )}
      </section>
    </main>
  );
}