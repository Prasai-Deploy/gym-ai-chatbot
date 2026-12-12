import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { PageLoader } from '../components/PageLoader';
import { LandingPage } from '../pages/LandingPage';

const StaffSessionLayout = lazy(() => import('../providers/StaffSessionLayout').then(module => ({ default: module.StaffSessionLayout })));
const ProtectedRoute = lazy(() => import('../components/ProtectedRoute').then(module => ({ default: module.ProtectedRoute })));
const Login = lazy(() => import('../components/Login').then(module => ({ default: module.Login })));
const GymSetup = lazy(() => import('../pages/GymSetup').then(module => ({ default: module.GymSetup })));
const MemberCallback = lazy(() => import('../pages/MemberCallback').then(module => ({ default: module.MemberCallback })));
const AuthCallback = lazy(() => import('../pages/AuthCallback').then(module => ({ default: module.AuthCallback })));
const MemberActivation = lazy(() => import('../features/member/MemberActivation').then(module => ({ default: module.MemberActivation })));
const MemberWorkspace = lazy(() => import('../features/member/MemberWorkspace').then(module => ({ default: module.MemberWorkspace })));
const OwnerLayout = lazy(() => import('../features/owner/layout/OwnerLayout').then(module => ({ default: module.OwnerLayout })));
const PlatformAdminPage = lazy(() => import('../features/platform/PlatformAdminPage').then(module => ({ default: module.PlatformAdminPage })));
const OwnerDashboardPage = lazy(() => import('../features/owner/pages/OwnerDashboardPage').then(module => ({ default: module.OwnerDashboardPage })));
const OwnerMembersPage = lazy(() => import('../features/owner/pages/OwnerMembersPage').then(module => ({ default: module.OwnerMembersPage })));
const OwnerFeesPage = lazy(() => import('../features/owner/pages/OwnerFeesPage').then(module => ({ default: module.OwnerFeesPage })));
const OwnerAttendancePage = lazy(() => import('../features/owner/pages/OwnerAttendancePage').then(module => ({ default: module.OwnerAttendancePage })));
const OwnerTrainersPage = lazy(() => import('../features/owner/pages/OwnerTrainersPage').then(module => ({ default: module.OwnerTrainersPage })));
const OwnerStaffPage = lazy(() => import('../features/owner/pages/OwnerStaffPage').then(module => ({ default: module.OwnerStaffPage })));
const OwnerAnalyticsPage = lazy(() => import('../features/owner/pages/OwnerAnalyticsPage').then(module => ({ default: module.OwnerAnalyticsPage })));

const previousWorkspacePaths = [
  ['/admin/members', '/owner/members'],
  ['/admin/attendance', '/owner/attendance'],
  ['/admin/trainers', '/owner/trainers'],
  ['/admin/analytics', '/owner/analytics'],
] as const;

export function AppRouter() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/member-callback" element={<MemberCallback />} />
        <Route element={<StaffSessionLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/gym-setup" element={<GymSetup />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/member/login" element={<Login portal="member" />} />
          <Route path="/member/activate" element={<MemberActivation />} />
          <Route path="/member" element={<MemberWorkspace />} />
          <Route path="/staff/invite" element={<Navigate to="/login" replace />} />
          <Route path="/platform" element={<ProtectedRoute><PlatformAdminPage /></ProtectedRoute>} />
          <Route path="/owner" element={<ProtectedRoute><OwnerLayout /></ProtectedRoute>}>
            <Route index element={<Navigate to="/owner/dashboard" replace />} />
            <Route path="dashboard" element={<OwnerDashboardPage />} />
            <Route path="members" element={<OwnerMembersPage />} />
            <Route path="fees" element={<OwnerFeesPage />} />
            <Route path="attendance" element={<OwnerAttendancePage />} />
            <Route path="trainers" element={<OwnerTrainersPage />} />
            <Route path="staff" element={<OwnerStaffPage />} />
            <Route path="analytics" element={<OwnerAnalyticsPage />} />
            <Route path="assigned" element={<Navigate to="/owner/trainers" replace />} />
            <Route path="*" element={<Navigate to="/owner" replace />} />
          </Route>
        </Route>
        {previousWorkspacePaths.map(([path, destination]) => (
          <Route key={path} path={path} element={<Navigate to={destination} replace />} />
        ))}
        <Route path="/admin/*" element={<Navigate to="/owner" replace />} />
        <Route path="*" element={<Navigate to="/owner" replace />} />
      </Routes>
    </Suspense>
  );
}
