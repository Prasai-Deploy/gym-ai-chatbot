import { StaffSignOut } from './StaffSignOut';

export function OwnerAccessDenied() {
  return (
    <main className="min-h-screen grid place-items-center bg-slate-950 p-6 text-slate-100">
      <section className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <h1 className="text-xl font-bold">Staff access required</h1>
        <p className="text-sm text-slate-300">This account has no active staff access. Ask your gym owner for access or sign in with your staff account.</p>
        <StaffSignOut />
      </section>
    </main>
  );
}
