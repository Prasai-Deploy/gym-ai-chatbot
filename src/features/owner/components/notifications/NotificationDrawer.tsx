import { useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import {
  useOwnerNotifications,
  useMarkNotificationAsRead,
  useMarkAllNotificationsAsRead,
} from '../../hooks/useOwnerNotifications';
import { Drawer } from '../../../../design-system/components/Drawer';
import { Button } from '../../../../design-system/components/Button';
import { useToast } from '../../../../design-system/components/Toast';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}

const VALID_OWNER_DESTINATIONS = new Set([
  '/owner/dashboard',
  '/owner/members',
  '/owner/attendance',
  '/owner/trainers',
  '/owner/analytics',
]);

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function NotificationDrawer({ isOpen, onClose, returnFocusRef }: NotificationDrawerProps) {
  const [filterUnread, setFilterUnread] = useState(false);
  const { data, isLoading, isError, refetch } = useOwnerNotifications({ unread_only: filterUnread, limit: 30 });
  const markOne = useMarkNotificationAsRead();
  const markAll = useMarkAllNotificationsAsRead();
  const { toast } = useToast();

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Notifications"
      closeLabel="Close notification panel" returnFocusRef={returnFocusRef}>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" aria-pressed={!filterUnread} onClick={() => setFilterUnread(false)}>All</Button>
          <Button type="button" variant="secondary" aria-pressed={filterUnread} onClick={() => setFilterUnread(true)}>Unread</Button>
          {Boolean(data?.unreadCount) && <Button type="button" variant="outline" isLoading={markAll.isPending}
            onClick={() => markAll.mutate(undefined, { onSuccess: () => toast({ type: 'success', message: 'Marked all notifications as read.' }) })}>Mark all read</Button>}
        </div>
        {(markOne.isError || markAll.isError) && <p className="owner-error" role="alert">Unable to update notifications. Try again.</p>}
        {isLoading && <p className="owner-muted" role="status">Loading notifications…</p>}
        {isError && <div className="grid justify-items-start gap-2">
          <p className="owner-error" role="alert">Unable to load notifications.</p>
          <Button type="button" variant="outline" onClick={() => void refetch()}>Retry</Button>
        </div>}
        {!isLoading && !isError && !data?.notifications.length && (
          <p className="owner-muted">{filterUnread ? 'No unread notifications.' : 'No notifications yet.'}</p>
        )}
        {!isError && data?.notifications.length ? <ul className="grid gap-2">
          {data.notifications.map(item => {
            const Icon = item.severity === 'critical' ? AlertCircle : item.severity === 'warning' ? AlertTriangle : Info;
            const action = item.action_path && VALID_OWNER_DESTINATIONS.has(item.action_path) ? item.action_path : null;
            const timestamp = new Date(item.created_at);
            return (
              <li key={item.id} className="owner-notification">
                <div className="flex items-start gap-2">
                  <Icon className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
                  <div className="min-w-0 break-words">
                    <h3 className="text-sm font-semibold">{item.title}</h3>
                    <p className="owner-muted mt-1 text-sm">{item.message}</p>
                    {Number.isFinite(timestamp.valueOf()) && <time className="owner-muted mt-1 block text-xs"
                      dateTime={item.created_at}>{dateTime.format(timestamp)}</time>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {action && <Link to={action} className="owner-action-link" onClick={() => {
                    if (!item.is_read) markOne.mutate(item.id);
                    onClose();
                  }}>{item.action_label || 'View details'}</Link>}
                  {!item.is_read && <Button type="button" variant="outline" disabled={markOne.isPending}
                    aria-label={`Mark ${item.title} as read`} onClick={() => markOne.mutate(item.id)}>Mark as read</Button>}
                </div>
              </li>
            );
          })}
        </ul> : null}
      </div>
    </Drawer>
  );
}
