import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, CalendarCheck, Dumbbell, BarChart3, IndianRupee } from 'lucide-react';
import { StaffSignOut } from './StaffSignOut';

const links = [
  { label: 'Overview', to: '/owner/dashboard', Icon: LayoutDashboard },
  { label: 'Members', to: '/owner/members', Icon: Users },
  { label: 'Fees', to: '/owner/fees', Icon: IndianRupee },
  { label: 'Attendance', to: '/owner/attendance', Icon: CalendarCheck },
  { label: 'Trainers', to: '/owner/trainers', Icon: Dumbbell },
  { label: 'Analytics', to: '/owner/analytics', Icon: BarChart3 },
];

export function OwnerNav() {
  return (
    <nav aria-label="Gym workspace" className="flex items-center gap-2 overflow-x-auto border-b border-slate-800 bg-slate-950 px-4 py-2">
      {links.map(({ label, to, Icon }) => (
        <NavLink key={to} to={to} className={({ isActive }) =>
          'inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm ' +
          (isActive ? 'bg-orange-500/15 text-orange-300' : 'text-slate-300 hover:bg-slate-800')
        }>
          <Icon className="h-4 w-4" aria-hidden="true" />{label}
        </NavLink>
      ))}
      <div className="ml-auto"><StaffSignOut /></div>
    </nav>
  );
}
