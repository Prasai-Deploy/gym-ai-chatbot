import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Dumbbell, IndianRupee, Users } from 'lucide-react';
import { Card } from '../../../design-system/components/Card';

const actions = [
  { label: 'Manage members', path: '/owner/members', Icon: Users },
  { label: 'Open attendance', path: '/owner/attendance', Icon: CalendarCheck },
  { label: 'Trainer assignments', path: '/owner/trainers', Icon: Dumbbell },
  { label: 'View fees', path: '/owner/fees', Icon: IndianRupee },
];

export function OwnerQuickActions() {
  return (
    <Card className="owner-quick-actions">
      <section aria-labelledby="owner-quick-actions">
        <h2 id="owner-quick-actions" className="owner-panel-heading">Quick actions</h2>
        <ul className="mt-3 grid gap-2">
          {actions.map(({ label, path, Icon }) => (
            <li key={path}>
              <Link to={path} className="owner-action-link owner-quick-link">
                <Icon size={16} aria-hidden="true" />{label}<ArrowRight size={15} aria-hidden="true" className="ml-auto" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Card>
  );
}
