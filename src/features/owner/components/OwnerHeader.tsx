import { useState } from 'react';
import { Building2, MapPin, Bell } from 'lucide-react';
import { useOwnerNotificationCount } from '../hooks/useOwnerNotifications';
import { NotificationDrawer } from './notifications/NotificationDrawer';

interface OwnerHeaderProps {
  organizationName: string;
  primaryLocationName?: string;
  totalLocations?: number;
}

export function OwnerHeader({ organizationName, primaryLocationName, totalLocations }: OwnerHeaderProps) {
  const { data: unreadCount = 0 } = useOwnerNotificationCount();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const location = primaryLocationName ?? (totalLocations ? `${totalLocations} location${totalLocations === 1 ? '' : 's'}` : '');

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-950 px-4 py-4 sm:px-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-orange-500/10 p-3 text-orange-400"><Building2 className="h-5 w-5" aria-hidden="true" /></div>
        <div>
          <p className="font-bold text-slate-100">{organizationName || 'Gym workspace'}</p>
          {location && <p className="mt-1 flex gap-1 text-xs text-slate-400"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{location}</p>}
        </div>
      </div>
      <button type="button" onClick={() => setNotificationsOpen(true)} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-700 px-3 text-sm text-slate-200" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
        <Bell className="h-4 w-4" aria-hidden="true" />Notifications
        {unreadCount > 0 && <span className="rounded bg-orange-500 px-1.5 font-bold text-slate-950">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      <NotificationDrawer isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </header>
  );
}
