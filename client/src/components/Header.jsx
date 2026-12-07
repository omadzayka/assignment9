import { NavLink }from 'react-router';
import   { useAuth } from './AuthContext.jsx';
 
//Who is signed in, navigation and the log-out button. Shown on every protected page.

export default function Header() {
    const { user, logout } = useAuth();
    return(
        <header className="row header">
      <h1 style={{ margin: 0, marginRight: 'auto' }}>Reading List</h1>
      <nav className="row" style={{ margin: 0 }}>
        <NavLink to="/books">Books</NavLink>
        <NavLink to="/account">Account</NavLink>
      </nav>
      <span className="muted">
        Signed in as <strong>{user.email}</strong> ({user.role})
      </span>
      <button onClick={logout}>Log out</button>
    </header>
    );
}
