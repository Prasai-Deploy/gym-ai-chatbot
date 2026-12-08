import React, { useRef, useState } from 'react';
import { OwnerMemberFilters } from '../components/OwnerMemberFilters';
import { OwnerMemberTable } from '../components/OwnerMemberTable';
import { OwnerMemberPagination } from '../components/OwnerMemberPagination';
import { OwnerMemberDetailDrawer } from '../components/OwnerMemberDetailDrawer';
import { useOwnerMembers } from '../hooks/useOwnerMembers';
import { EmptyState } from '../../../design-system/components/EmptyState';
import { Users, AlertCircle, RefreshCw } from '../../../design-system/icons';
import { Drawer } from '../../../design-system/components/Drawer';
import { Button } from '../../../design-system/components/Button';
import { MemberCsvImport, MemberOnboardingForm } from '../../../design-system/owner/MemberOnboarding';

const defaultRole = 'Member';

export const OwnerMembersPage: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'trial' | 'inactive'>('all');
  const [roleFilter, setRoleFilter] = useState(defaultRole);
  const [page, setPage] = useState(1);
  const limit = 10;

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const memberDrawerTrigger = useRef<HTMLElement | null>(null);
  const [onboarding, setOnboarding] = useState<'add' | 'import' | null>(null);

  const { data, isLoading, isError, error, refetch } = useOwnerMembers({
    page,
    limit,
    search: searchQuery,
    status: statusFilter,
    role: roleFilter,
  });

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    setPage(1); // reset to page 1 on new search
  };

  const handleStatusChange = (status: 'all' | 'active' | 'trial' | 'inactive') => {
    setStatusFilter(status);
    setPage(1);
  };

  const handleRoleChange = (role: string) => {
    setRoleFilter(role);
    setPage(1);
  };

  const handleSelectMember = (memberId: string, trigger: HTMLElement) => {
    memberDrawerTrigger.current = trigger;
    setSelectedMemberId(memberId);
    setIsDrawerOpen(true);
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setSelectedMemberId(null);
  };

  const members = data?.members || [];
  const pagination = data?.pagination || { total: 0, page: 1, limit, totalPages: 0 };
  const membersOnly = roleFilter === defaultRole;

  return (
    <div className="min-w-0">

      {/* Main Content Workspace */}
      <main className="staff-page flex flex-col gap-6">
        {/* Page Title & Subtitle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="staff-page-heading">
              Member Directory
            </h1>
            <p className="mt-2 text-sm text-staff-muted">
              Organization member roster and facility attendance logs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setOnboarding('add')}>Add member</Button>
            <Button type="button" variant="outline" onClick={() => setOnboarding('import')}>Import CSV</Button>
          </div>
        </div>

        {/* Search & Filters */}
        <OwnerMemberFilters
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          statusFilter={statusFilter}
          onStatusChange={handleStatusChange}
          roleFilter={roleFilter}
          onRoleChange={handleRoleChange}
          totalResults={pagination.total}
        />

        {/* Content State: Error / Empty / Table */}
        {isError ? (
          <div className="p-6 rounded-2xl bg-staff-danger/10 border border-staff-danger/25 flex flex-col items-center justify-center text-center gap-3 my-4">
            <div className="p-3 rounded-xl bg-staff-danger/10 text-staff-danger">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-bold text-staff-text">Unable to Load Member Directory</h2>
              <p className="text-xs text-staff-muted max-w-sm">
                {(error as any)?.message || 'A network or authorization error occurred while retrieving members.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-staff-subtle hover:bg-staff-subtle text-staff-text text-xs font-bold border border-staff-line transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Request</span>
            </button>
          </div>
        ) : !isLoading && members.length === 0 ? (
          searchQuery.trim() || statusFilter !== 'all' || !membersOnly ? (
            <EmptyState
              title={membersOnly ? 'No matching members' : 'No matching people'}
              description={searchQuery.trim()
                ? 'Try changing your search or clearing the filters.'
                : 'Try selecting another role or clearing the filters.'}
              icon={<Users className="w-8 h-8 text-staff-muted" />}
              actionLabel="Clear Filters"
              onAction={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setRoleFilter(defaultRole);
                setPage(1);
              }}
            />
          ) : (
            <EmptyState
              title="No Members Yet"
              description="Add a member or import your gym roster."
              icon={<Users className="w-8 h-8 text-staff-muted" />}
            />
          )
        ) : (
          <div className="flex flex-col gap-4">
            <OwnerMemberTable
              members={members}
              onSelectMember={handleSelectMember}
              isLoading={isLoading}
            />

            {!isLoading && (
              <OwnerMemberPagination
                page={page}
                limit={limit}
                total={pagination.total}
                totalPages={pagination.totalPages}
                membersOnly={membersOnly}
                onPageChange={setPage}
              />
            )}
          </div>
        )}
      </main>

      {/* Member Details Drawer */}
      <OwnerMemberDetailDrawer
        memberId={selectedMemberId}
        isOpen={isDrawerOpen}
        returnFocusRef={memberDrawerTrigger}
        onClose={handleCloseDrawer}
      />
      <Drawer isOpen={onboarding !== null} onClose={() => setOnboarding(null)}
        title={onboarding === 'import' ? 'Import members' : 'Add member'}>
        {onboarding === 'add' && <MemberOnboardingForm onSaved={() => { setPage(1); setOnboarding(null); }} />}
        {onboarding === 'import' && <MemberCsvImport />}
      </Drawer>
    </div>
  );
};
