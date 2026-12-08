import React from 'react';

export const PageLoader: React.FC = () => {
  return (
    <div className="staff-light fixed inset-0 z-50 flex flex-col items-center justify-center gap-3" role="status">
      <div className="owner-brand"><span aria-hidden="true">S</span>STRIVA</div>
      <div className="h-7 w-7 rounded-full border-2 border-staff-line border-t-staff-accent-strong motion-safe:animate-spin" aria-hidden="true" />
      <p className="text-sm text-staff-muted">Loading workspace…</p>
    </div>
  );
};
