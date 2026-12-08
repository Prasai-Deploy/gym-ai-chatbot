import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, ArrowRight, Info } from 'lucide-react';
import { Card } from '../../../design-system/components/Card';
import type { OwnerAttentionItem } from '../hooks/useOwnerOverview';

interface OwnerAttentionSectionProps {
  items?: OwnerAttentionItem[];
  isLoading?: boolean;
}

const destinations = new Set(['/owner/dashboard', '/owner/members', '/owner/attendance', '/owner/trainers', '/owner/analytics']);
const priority = { critical: 1, warning: 2, info: 3 };

export function OwnerAttentionSection({ items = [], isLoading }: OwnerAttentionSectionProps) {
  const sortedItems = [...items].sort((a, b) => priority[a.level] - priority[b.level]);
  return (
    <Card>
      <section aria-labelledby="attention-heading">
        <h2 id="attention-heading" className="owner-panel-heading">Operational attention</h2>
        {isLoading ? <p role="status">Loading operational alerts…</p>
          : sortedItems.length ? <ul className="mt-3 grid gap-2">
            {sortedItems.map(item => {
              const Icon = item.level === 'critical' ? AlertCircle : item.level === 'warning' ? AlertTriangle : Info;
              return <li key={item.id} className="owner-notification">
                <div className="flex items-start gap-2">
                  <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 break-words">
                    <h3 className="text-sm font-semibold">{item.title}</h3>
                    <p className="owner-muted mt-1 text-sm">{item.description}</p>
                  </div>
                </div>
                {item.actionPath && item.actionLabel && destinations.has(item.actionPath) && (
                  <Link className="owner-action-link justify-self-start" to={item.actionPath}>
                    {item.actionLabel}<ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </li>;
            })}
          </ul> : <p className="owner-muted text-sm">No operational alerts.</p>}
      </section>
    </Card>
  );
}
