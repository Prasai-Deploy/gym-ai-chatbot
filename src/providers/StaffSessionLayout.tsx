import { Outlet } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';

export function StaffSessionLayout() {
  return (
    <AuthProvider>
      <div className="staff-light">
        <Outlet />
      </div>
    </AuthProvider>
  );
}
