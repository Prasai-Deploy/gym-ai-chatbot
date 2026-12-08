import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, CalendarCheck, Dumbbell, BarChart3, IndianRupee, ShieldCheck } from 'lucide-react';

const links = [
  { label: 'Overview', to: '/owner/dashboard', Icon: LayoutDashboard },
  { label: 'Members', to: '/owner/members', Icon: Users },
  { label: 'Fees', to: '/owner/fees', Icon: IndianRupee },
  { label: 'Attendance', to: '/owner/attendance', Icon: CalendarCheck },
  { label: 'Trainers', to: '/owner/trainers', Icon: Dumbbell },
  { label: 'Analytics', to: '/owner/analytics', Icon: BarChart3 },
];

export function OwnerNav({ onNavigate, showStaff = false }: { onNavigate?: () => void; showStaff?: boolean }) {
  return (
    <nav aria-label="Gym workspace" className="grid gap-1">
      {links.map(({ label, to, Icon }) => (
        <NavLink key={to} to={to} onClick={onNavigate} className="owner-navigation-link" end>
          <Icon className="h-4 w-4" aria-hidden="true" />{label}
        </NavLink>
      ))}
      {showStaff && <NavLink to="/owner/staff" onClick={onNavigate} className="owner-navigation-link" end>
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />Staff
      </NavLink>}
    </nav>
  );
}
