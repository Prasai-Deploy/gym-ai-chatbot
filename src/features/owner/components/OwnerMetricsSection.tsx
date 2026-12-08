import type { RefObject } from 'react';
import { MapPin } from 'lucide-react';
import { Badge } from '../../../design-system/components/Badge';
import { Card } from '../../../design-system/components/Card';
import type { OwnerOverviewData } from '../hooks/useOwnerOverview';

interface OwnerMetricsSectionProps {
  locations?: OwnerOverviewData['locations'];
  staff?: OwnerOverviewData['staff'];
  isLoading?: boolean;
  locationsRef?: RefObject<HTMLDivElement | null>;
  staffRef?: RefObject<HTMLDivElement | null>;
}

export function OwnerMetricsSection({
  locations = [], staff = [], isLoading, locationsRef, staffRef,
}: OwnerMetricsSectionProps) {
  return (
    <section aria-labelledby="supporting-heading" className="grid gap-3">
      <h2 id="supporting-heading" className="owner-panel-heading">Gym details</h2>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div ref={locationsRef} className="min-w-0">
          <Card className="h-full">
            <h3 className="owner-panel-heading">Facility locations ({locations.length})</h3>
            {isLoading ? <p role="status">Loading locations…</p> : locations.length ? (
              <ul className="owner-activity-list">
                {locations.map(location => (
                  <li key={location.id} className="owner-fee-row">
                    <div className="flex min-w-0 items-start gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 break-words">
                        <p className="font-semibold">{location.name}</p>
                        <p className="owner-muted text-xs">{[location.address, location.city, location.state].filter(Boolean).join(', ') || 'Address not configured'}</p>
                      </div>
                    </div>
                    {location.is_primary && <Badge variant="neutral">Primary</Badge>}
                  </li>
                ))}
              </ul>
            ) : <div className="owner-empty-panel">
              <p className="font-semibold">No physical locations configured</p>
              <p className="mt-1">Attendance uses the gym-wide workspace until a physical location is configured.</p>
            </div>}
          </Card>
        </div>
        <div ref={staffRef} className="min-w-0">
          <Card className="h-full">
            <h3 className="owner-panel-heading">Staff roster ({staff.length})</h3>
            {isLoading ? <p role="status">Loading staff…</p> : staff.length ? (
              <ul className="owner-activity-list">
                {staff.slice(0, 5).map(member => (
                  <li key={member.id} className="owner-fee-row">
                    <div className="min-w-0 break-words">
                      <p className="font-semibold">{member.profiles?.full_name || member.profiles?.email?.split('@')[0] || 'Staff member'}</p>
                      {member.profiles?.email && <p className="owner-muted text-xs">{member.profiles.email}</p>}
                    </div>
                    <Badge variant="neutral">{member.role}</Badge>
                  </li>
                ))}
              </ul>
            ) : <p className="owner-empty-panel">No staff members enrolled yet.</p>}
            {staff.length > 5 && <p className="owner-muted mt-2 text-xs">+{staff.length - 5} more staff members</p>}
          </Card>
        </div>
      </div>
    </section>
  );
}
