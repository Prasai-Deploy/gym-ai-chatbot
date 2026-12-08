import { useRef, useState, type RefObject } from 'react';
import { Bell, ChevronDown, Menu } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useOwnerNotificationCount } from '../hooks/useOwnerNotifications';
import { NotificationDrawer } from './notifications/NotificationDrawer';
import { StaffSignOut } from './StaffSignOut';

interface OwnerHeaderProps {
  organizationName: string;
  primaryLocationName?: string;
  menuId: string;
  menuOpen: boolean;
  menuTrigger: RefObject<HTMLButtonElement | null>;
  onOpenMenu: () => void;
}

export function OwnerHeader({ organizationName, primaryLocationName, menuId, menuOpen, menuTrigger, onOpenMenu }: OwnerHeaderProps) {
  const { user } = useAuth();
  const { data: unreadCount = 0 } = useOwnerNotificationCount();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const bell = useRef<HTMLButtonElement>(null);
  const account = useRef<HTMLDetailsElement>(null);
  const accountName = user?.name?.trim() || user?.email || 'Staff account';

  return (
    <header className="owner-header">
      <button className="owner-icon-button owner-menu-trigger" type="button" ref={menuTrigger}
        onClick={onOpenMenu} aria-label="Open workspace menu" aria-haspopup="dialog"
        aria-expanded={menuOpen} aria-controls={menuOpen ? menuId : undefined}>
        <Menu size={18} aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="owner-header-desktop-title text-sm font-semibold">Owner workspace</p>
        <p className="owner-header-desktop-title owner-muted truncate text-xs">{organizationName}{primaryLocationName && ` · ${primaryLocationName}`}</p>
        <p className="owner-header-mobile-title truncate text-sm font-semibold">{organizationName}</p>
        <p className="owner-header-mobile-title owner-muted truncate text-xs">{primaryLocationName ?? 'Owner workspace'}</p>
      </div>
      <button className="owner-icon-button relative" type="button" ref={bell} aria-haspopup="dialog"
        onClick={() => setNotificationsOpen(true)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && <span className="owner-unread" aria-hidden="true">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      <details ref={account} className="owner-account" onKeyDown={event => {
        if (event.key !== 'Escape' || !account.current?.open) return;
        event.stopPropagation();
        account.current.open = false;
        account.current.querySelector('summary')?.focus();
      }}>
        <summary aria-label="Staff account" className="owner-account-trigger">
          <span className="owner-initials" aria-hidden="true">{accountName.slice(0, 2).toUpperCase()}</span>
          <span className="truncate">{accountName}</span>
          <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
        </summary>
        <div className="owner-account-panel"><StaffSignOut /></div>
      </details>
      <NotificationDrawer isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} returnFocusRef={bell} />
    </header>
  );
}
