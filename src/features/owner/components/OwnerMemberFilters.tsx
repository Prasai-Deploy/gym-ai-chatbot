import React from 'react';
import { Search, X, Filter } from '../../../design-system/icons';

interface OwnerMemberFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: 'all' | 'active' | 'trial' | 'inactive';
  onStatusChange: (status: 'all' | 'active' | 'trial' | 'inactive') => void;
  roleFilter: string;
  onRoleChange: (role: string) => void;
  totalResults: number;
}

export const OwnerMemberFilters: React.FC<OwnerMemberFiltersProps> = ({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  roleFilter,
  onRoleChange,
  totalResults,
}) => {
  const membersOnly = roleFilter === 'Member';
  const countLabel = membersOnly ? (totalResults === 1 ? 'member' : 'members') : (totalResults === 1 ? 'person' : 'people');
  const statusOptions: Array<{ id: 'all' | 'active' | 'trial' | 'inactive'; label: string }> = [
    { id: 'all', label: 'All Status' },
    { id: 'active', label: 'Active' },
    { id: 'inactive', label: 'Inactive' },
  ];

  return (
    <div className="w-full flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search input with accessible label */}
        <div className="relative flex-1 max-w-md">
          <label htmlFor="member-search" className="sr-only">
            Search by name, email or phone
          </label>
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-staff-muted">
            <Search className="w-4 h-4" />
          </div>
          <input
            id="member-search"
            type="text"
            value={searchQuery}
            maxLength={100}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Name, email or phone"
            aria-describedby="member-search-hint"
            className="w-full pl-10 pr-10 min-h-[44px] rounded-xl bg-staff-surface border border-staff-line text-sm text-staff-text placeholder-staff-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text transition-all font-sans"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-staff-muted hover:text-staff-text transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Role Filter & Counter */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-staff-surface border border-staff-line text-xs font-sans">
            <Filter className="w-3.5 h-3.5 text-staff-muted" />
            <select
              value={roleFilter}
              onChange={(e) => onRoleChange(e.target.value)}
              aria-label="Filter by role"
              className="min-h-11 bg-transparent text-staff-muted text-xs sm:text-sm font-semibold cursor-pointer py-2 focus-visible:outline-2 focus-visible:outline-staff-accent-text"
            >
              <option value="all" className="bg-staff-surface text-staff-text">All Roles</option>
              <option value="Member" className="bg-staff-surface text-staff-text">Members Only</option>
              <option value="Trainer" className="bg-staff-surface text-staff-text">Trainers</option>
              <option value="Gym Manager" className="bg-staff-surface text-staff-text">Gym Managers</option>
              <option value="Front Desk" className="bg-staff-surface text-staff-text">Front Desk</option>
            </select>
          </div>

          <span className="text-xs font-semibold text-staff-muted px-3 py-2 min-h-[44px] flex items-center rounded-xl bg-staff-subtle border border-staff-line">
            {totalResults} {countLabel}
          </span>
        </div>
      </div>

      <p id="member-search-hint" className="text-xs text-staff-muted">For phone search, enter local digits or the full international number beginning with +. Leave out spaces and separators.</p>

      {/* Status Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-1">
        {statusOptions.map((opt) => {
          const isSelected = statusFilter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onStatusChange(opt.id)}
              className={`px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-staff-accent-text cursor-pointer ${
                isSelected
                  ? 'bg-staff-accent/35 text-staff-accent-text border border-staff-accent-strong shadow-sm shadow-staff-text/5'
                  : 'bg-staff-surface text-staff-muted border border-staff-line hover:text-staff-text hover:border-staff-line'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
