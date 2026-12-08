import { Outlet } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';

export function StaffSessionLayout() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}
