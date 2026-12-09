import React from 'react';
import { ChevronLeft, ChevronRight } from '../../../design-system/icons';

interface OwnerMemberPaginationProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  membersOnly: boolean;
  onPageChange: (newPage: number) => void;
}

export const OwnerMemberPagination: React.FC<OwnerMemberPaginationProps> = ({
  page,
  limit,
  total,
  totalPages,
  membersOnly,
  onPageChange,
}) => {
  if (total === 0) return null;

  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-staff-line w-full text-xs font-sans">
      <div className="text-staff-muted font-medium">
        Showing <span className="text-staff-text font-semibold">{start}</span> to{' '}
        <span className="text-staff-text font-semibold">{end}</span> of{' '}
        <span className="text-staff-text font-semibold">{total}</span> {membersOnly ? (total === 1 ? 'member' : 'members') : (total === 1 ? 'person' : 'people')}
      </div>

      <nav aria-label="Member directory pages" className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="flex min-h-11 items-center gap-1 px-3 py-1.5 rounded-xl bg-staff-surface border border-staff-line text-staff-muted hover:text-staff-text hover:border-staff-line focus-visible:outline-2 focus-visible:outline-staff-accent-text disabled:opacity-40 disabled:cursor-not-allowed transition-all font-semibold"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Previous</span>
        </button>

        <span className="px-2.5 py-1 text-staff-muted font-semibold">
          Page {page} of {totalPages || 1}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
          className="flex min-h-11 items-center gap-1 px-3 py-1.5 rounded-xl bg-staff-surface border border-staff-line text-staff-muted hover:text-staff-text hover:border-staff-line focus-visible:outline-2 focus-visible:outline-staff-accent-text disabled:opacity-40 disabled:cursor-not-allowed transition-all font-semibold"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </nav>
    </div>
  );
};
