import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

// Add and delete authors. The server's message is shown for any failure (e.g. 409).
export default function AuthorPanel({ authors, onAdd, onDelete }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function run(action) {
    setPending(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const author = born === '' ? { name } : { name, born: Number(born) };
    if (await run(() => onAdd(author))) {
      setName('');
      setBorn('');
    }
  }

  return (
    <section className="card">
      <h3>Authors</h3>
      <form className="row" onSubmit={handleSubmit}>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Born (optional)<input type="number" value={born} onChange={(e) => setBorn(e.target.value)} /></label>
        <button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Add author'}</button>
      </form>
      <ErrorMessage error={error} />
      {authors.length === 0 && <p className="muted">No authors yet. Add one to start adding books.</p>}
      <ul>
        {authors.map((a) => (
          <li key={a.id}>
            {a.name}{a.born ? ` (b. ${a.born})` : ''}{' '}
            <button onClick={() => run(() => onDelete(a))} disabled={pending}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
