import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useOwnerAccess } from '../hooks/useOwnerAccess';
import { OwnerAccessDenied } from '../components/OwnerAccessDenied';
import { StaffSignOut } from '../components/StaffSignOut';
import { GymSwitcher } from '../../../design-system/owner/GymSwitcher';
import { openDefaultGym, requestedGym, switchGym } from '../../../lib/gymWorkspace';

export function OwnerLayout() {
  const { user, loading } = useAuth();
  const { data: workspace, isLoading, error, refetch } = useOwnerAccess();
  const { pathname } = useLocation();
  const path = pathname.replace(/\/$/, '').toLowerCase();

  if (loading || isLoading) return <p role="status" className="p-6 text-slate-400">Checking staff access…</p>;
  if ((error as { status?: number } | null)?.status === 403) {
    if (user && requestedGym(user.id)) {
      return (
        <main className="space-y-4 p-6 text-slate-100">
          <h1 className="text-xl font-bold">Gym workspace unavailable</h1>
          <p className="text-slate-300">Your account could not open this gym.</p>
          <button type="button" className="min-h-11 underline" onClick={() => openDefaultGym(user.id)}>Open default gym</button>
          <StaffSignOut />
        </main>
      );
    }
    return <OwnerAccessDenied />;
  }
  if (error) {
    return (
      <main className="p-6 text-slate-100">
        <p role="alert">Unable to verify workspace access.</p>
        <button type="button" className="min-h-11 underline" onClick={() => void refetch()}>Retry</button>
        <StaffSignOut />
      </main>
    );
  }
  if (!workspace || workspace.userId !== user?.id) return <OwnerAccessDenied />;
  if (!workspace.organizationId) return workspace.role === 'Platform Super Admin' ? <Navigate to="/platform" replace /> : <OwnerAccessDenied />;

  if (workspace.role === 'Trainer' && path !== '/owner/assigned') {
    return <Navigate to="/owner/assigned" replace />;
  }
  if (workspace.role !== 'Trainer' && path === '/owner/assigned') {
    return <Navigate to="/owner/trainers" replace />;
  }
  return (
    <>
      {workspace.role === 'Platform Super Admin' && (
        <div className="border-b border-slate-800 bg-slate-950 px-4 sm:px-6">
          <Link to="/platform" className="inline-flex min-h-11 items-center text-sm text-orange-300 underline">Platform administration</Link>
        </div>
      )}
      <GymSwitcher key={workspace.organizationId} gyms={workspace.gyms ?? []}
        currentGym={workspace.organizationId} onSwitch={switchGym} />
      <Outlet context={workspace} />
    </>
  );
}
