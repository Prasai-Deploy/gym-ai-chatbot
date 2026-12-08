import { useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useOwnerAccess, type StaffWorkspace } from '../hooks/useOwnerAccess';
import { OwnerAccessDenied } from '../components/OwnerAccessDenied';
import { StaffSignOut } from '../components/StaffSignOut';
import { GymSwitcher } from '../../../design-system/owner/GymSwitcher';
import { Drawer } from '../../../design-system/components/Drawer';
import { ToastProvider } from '../../../design-system/components/Toast';
import { openDefaultGym, requestedGym, switchGym } from '../../../lib/gymWorkspace';
import { useOwnerOverview } from '../hooks/useOwnerOverview';
import { OwnerHeader } from '../components/OwnerHeader';
import { OwnerNav } from '../components/OwnerNav';

function OwnerShell({ workspace }: { workspace: StaffWorkspace }) {
  const { data: overview } = useOwnerOverview();
  const { pathname } = useLocation();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const menuOpen = menuPath === pathname;
  const menuId = useId();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const restoreDesktopFocus = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const previousPath = useRef(pathname);
  const location = overview?.locations.find(item => item.is_primary) ?? overview?.locations[0];
  const organization = overview?.organization.name ?? workspace.gyms?.find(gym => gym.id === workspace.organizationId)?.name ?? 'Gym workspace';

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeMenuOnDesktop = () => {
      if (!desktop.matches || !menuOpen) return;
      restoreDesktopFocus.current = true;
      setMenuPath(null);
    };
    desktop.addEventListener('change', closeMenuOnDesktop);
    return () => desktop.removeEventListener('change', closeMenuOnDesktop);
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen || !restoreDesktopFocus.current) return;
    restoreDesktopFocus.current = false;
    sidebar.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
  }, [menuOpen]);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    const frame = window.requestAnimationFrame(() => {
      previousPath.current = pathname;
      setMenuPath(null);
      const heading = content.current?.querySelector<HTMLElement>('main h1');
      const target = heading ?? content.current;
      target?.setAttribute('tabindex', '-1');
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  const gymSwitcher = workspace.organizationId && <GymSwitcher key={workspace.organizationId} gyms={workspace.gyms ?? []}
    currentGym={workspace.organizationId} onSwitch={switchGym} compact />;
  const platformLink = workspace.role === 'Platform Super Admin'
    ? <Link className="owner-navigation-link" to="/platform">Platform administration</Link>
    : null;

  return (
    <div className="owner-workspace">
      <ToastProvider>
        <a className="owner-skip-link" href="#owner-content" onClick={() => content.current?.focus()}>Skip to content</a>
        <aside ref={sidebar} className="owner-sidebar" aria-label="Owner workspace">
          <div className="owner-brand"><span aria-hidden="true">S</span> STRIVA</div>
          <div className="owner-gym-context">
            {gymSwitcher}
            {(workspace.gyms?.length ?? 0) < 2 && <p className="font-semibold break-words">{organization}</p>}
            {location && <p className="owner-muted text-xs break-words">{location.name}</p>}
          </div>
          <p className="owner-muted px-2 text-xs font-medium">Workspace</p>
          <OwnerNav showStaff={workspace.role === 'Organization Owner'} />
          {platformLink}
        </aside>
        <div className="min-w-0">
          <OwnerHeader organizationName={organization} primaryLocationName={location?.name}
            menuId={menuId} menuOpen={menuOpen} menuTrigger={menuTrigger} onOpenMenu={() => setMenuPath(pathname)} />
          <div id="owner-content" ref={content} tabIndex={-1}>
            <Outlet context={workspace} />
          </div>
        </div>
        <Drawer id={menuId} isOpen={menuOpen} onClose={() => setMenuPath(null)} title="Workspace"
          closeLabel="Close workspace menu" side="left" className="owner-workspace-menu" returnFocusRef={menuTrigger}>
          <div className="grid gap-4">
            <p className="font-semibold break-words">{organization}</p>
            {gymSwitcher}
            <OwnerNav showStaff={workspace.role === 'Organization Owner'} onNavigate={() => setMenuPath(null)} />
            {platformLink}
            <StaffSignOut />
          </div>
        </Drawer>
      </ToastProvider>
    </div>
  );
}

export function OwnerLayout() {
  const { user, loading } = useAuth();
  const { data: workspace, isLoading, error, refetch } = useOwnerAccess();
  const { pathname } = useLocation();
  const path = pathname.replace(/\/$/, '').toLowerCase();

  if (loading || isLoading) return <p role="status" className="p-6 text-staff-muted">Checking staff access…</p>;
  if ((error as { status?: number } | null)?.status === 403) {
    if (user && requestedGym(user.id)) {
      return (
        <main className="space-y-4 p-6 text-staff-text">
          <h1 className="text-xl font-bold">Gym workspace unavailable</h1>
          <p className="text-staff-muted">Your account could not open this gym.</p>
          <button type="button" className="min-h-11 underline" onClick={() => openDefaultGym(user.id)}>Open default gym</button>
          <StaffSignOut />
        </main>
      );
    }
    return <OwnerAccessDenied />;
  }
  if (error) {
    return (
      <main className="p-6 text-staff-text">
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
  if (path === '/owner/staff' && workspace.role !== 'Organization Owner') return <Navigate to="/owner/dashboard" replace />;
  if (workspace.role !== 'Trainer') return <OwnerShell workspace={workspace} />;
  return (
    <>
      <GymSwitcher key={workspace.organizationId} gyms={workspace.gyms ?? []}
        currentGym={workspace.organizationId} onSwitch={switchGym} />
      <Outlet context={workspace} />
    </>
  );
}
