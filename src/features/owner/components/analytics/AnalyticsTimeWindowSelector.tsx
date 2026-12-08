import React from 'react';
import { Calendar } from 'lucide-react';
import { TimeWindow } from '../../../../api/analyticsApi';

interface Props {
  selectedWindow: TimeWindow;
  onChange: (window: TimeWindow) => void;
  periodText?: string;
  disabled?: boolean;
}

const WINDOW_OPTIONS: { id: TimeWindow; label: string; description: string }[] = [
  { id: '7d', label: '7 Days', description: 'Last 7 days vs previous 7 days' },
  { id: '30d', label: '30 Days', description: 'Last 30 days vs previous 30 days' },
  { id: '90d', label: '90 Days', description: 'Last 90 days vs previous 90 days' },
];

export const AnalyticsTimeWindowSelector: React.FC<Props> = ({
  selectedWindow,
  onChange,
  periodText,
  disabled = false,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-staff-surface p-3 rounded-2xl border border-staff-line">
      <div className="flex items-center gap-2 text-xs text-staff-muted">
        <Calendar className="w-4 h-4 text-staff-accent-text shrink-0" />
        <span className="font-semibold text-staff-muted">Analytical Window:</span>
        {periodText && (
          <span className="text-[11px] font-mono text-staff-muted bg-staff-subtle px-2 py-0.5 rounded-lg border border-staff-line">
            {periodText}
          </span>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Select Analytics Time Window"
        className="flex items-center gap-1.5 bg-staff-surface p-1 rounded-xl border border-staff-line"
      >
        {WINDOW_OPTIONS.map((opt) => {
          const isSelected = selectedWindow === opt.id;
          return (
            <button
              key={opt.id}
              role="tab"
              aria-selected={isSelected}
              disabled={disabled}
              onClick={() => onChange(opt.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-staff-accent-text ${
                isSelected
                  ? 'bg-staff-accent text-staff-text shadow-md shadow-staff-text/5'
                  : 'text-staff-muted hover:text-staff-text hover:bg-staff-subtle'
              } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              title={opt.description}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
