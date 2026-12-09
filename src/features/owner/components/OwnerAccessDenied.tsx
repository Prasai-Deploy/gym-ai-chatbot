import { Link } from 'react-router-dom';
import { StaffSignOut } from './StaffSignOut';

export function OwnerAccessDenied() {
  return (
    <main className="min-h-screen grid place-items-center bg-staff-surface p-6 text-staff-text">
      <section className="w-full max-w-md space-y-4 rounded-2xl border border-staff-line bg-staff-surface p-6">
        <h1 className="text-xl font-bold">Staff access required</h1>
        <p className="text-sm text-staff-muted">This account has no active staff access. Ask your gym owner for access or sign in with your staff account.</p>
        <Link to="/gym-setup" className="flex min-h-11 items-center text-sm text-staff-accent-text underline">Set up a new gym</Link>
        <StaffSignOut />
      </section>
    </main>
  );
}
