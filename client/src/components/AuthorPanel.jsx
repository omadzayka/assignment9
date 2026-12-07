import { useState } from 'react';
import ErrorMessage from './ErrorMessage.jsx';

// Every user may add authors. Only an admin sees Edit and Delete: this only mirrors the
// server's rule. If a request is refused anyway (403, or 409 for an author with books),
// the server's message is shown.
export default function AuthorPanel({ authors, isAdmin, onAdd, onUpdate, onDelete }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState('');
  const [editing, setEditing] = useState(null); // { id, name, born } while editing one author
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

  const toAuthor = (n, b) => (b === '' ? { name: n } : { name: n, born: Number(b) });

  async function handleSubmit(e) {
    e.preventDefault();
    if (await run(() => onAdd(toAuthor(name, born)))) {
      setName('');
      setBorn('');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    const changes = editing.born === '' ? { name: editing.name, born: null } : toAuthor(editing.name, editing.born);
    if (await run(() => onUpdate(editing.id, changes))) setEditing(null);
  }

  const startEdit = (a) => {
    setError(null);
    setEditing({ id: a.id, name: a.name, born: a.born == null ? '' : String(a.born) });
  };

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
        {authors.map((a) =>
          editing?.id === a.id ? (
            <li key={a.id}>
              <form className="row" onSubmit={handleSave} style={{ margin: 0 }}>
                <input aria-label="Name" value={editing.name}
                  onChange={(e) => setEditing((ed) => ({ ...ed, name: e.target.value }))} />
                <input aria-label="Born" type="number" value={editing.born}
                  onChange={(e) => setEditing((ed) => ({ ...ed, born: e.target.value }))} />
                <button type="submit" disabled={pending}>Save</button>
                <button type="button" onClick={() => setEditing(null)} disabled={pending}>Cancel</button>
              </form>
            </li>
          ) : (
            <li key={a.id}>
              {a.name}{a.born ? ` (b. ${a.born})` : ''}{' '}
              {isAdmin && (
                <>
                  <button onClick={() => startEdit(a)} disabled={pending}>Edit</button>{' '}
                  <button onClick={() => run(() => onDelete(a))} disabled={pending}>Delete</button>
                </>
              )}
            </li>
          )
        )}
      </ul>
    </section>
  );
}

