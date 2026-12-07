import { Navigate, useLocation } from 'react-router';
import { useAuth } from './AuthContext.jsx';

//Visitors without a session go to to the login pag
//In the navigation state, so the login page can send them back there aftewards
export default function ProtectedRoute({ children }) {
    const { user } = useAuth();
    const location = useLocation();
    if (!user) return <Navigate to='/login' replace state= {{ from: location }} />;
    return children;

}