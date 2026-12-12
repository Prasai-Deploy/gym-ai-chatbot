import { useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { organizationStaffApi, type GymStaffMember } from '../../../api/organizationStaffApi';
import { Button } from '../../../design-system/components/Button';
import { Card } from '../../../design-system/components/Card';
import { Modal } from '../../../design-system/components/Modal';
import { Badge } from '../../../design-system/components/Badge';

const directoryKey = ['owner', 'staff', 'access'] as const;

export function OwnerStaffPage() {
  const client = useQueryClient();
  const directory = useQuery({ queryKey: directoryKey, queryFn: async () => (await organizationStaffApi.directory()).data });
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<GymStaffMember | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const revoke = useMutation({ mutationFn: organizationStaffApi.revoke, onSuccess: async ({ data }) => {
    await client.invalidateQueries({ queryKey: ['owner'] });
    setSelected(null);
    setNotice(data.endedAssignments === 1 ? 'Trainer deactivated and 1 assignment ended.' : `Trainer deactivated and ${data.endedAssignments} assignments ended.`);
  } });

  useLayoutEffect(() => {
    if (!selected && revoke.isSuccess) heading.current?.focus({ preventScroll: true });
  }, [selected, revoke.isSuccess]);

  return (
    <main className="staff-page space-y-6">
      <header>
        <h1 className="staff-page-heading" ref={heading} tabIndex={-1}>Staff directory</h1>
      </header>
      {notice && <p role="status" className="text-sm text-staff-positive">{notice}</p>}
      <div className="min-w-0">
        <Card>
          <section aria-labelledby="staff-directory-heading" className="space-y-3">
            <h2 id="staff-directory-heading" className="owner-panel-heading">Gym staff</h2>
            {directory.isPending && <p role="status">Loading staff…</p>}
            {directory.isError && <div className="space-y-2">
              <p role="alert" className="text-staff-danger">Unable to load staff access.</p>
              <Button type="button" variant="outline" onClick={() => void directory.refetch()}>Retry</Button>
            </div>}
            {directory.data && <ul className="divide-y divide-staff-line">
              {directory.data.staff.map(member => (
                <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 break-words">
                    <p className="font-semibold">{member.profiles?.full_name || member.profiles?.email || member.role}</p>
                    <p className="text-sm text-staff-muted">{member.role}{member.profiles?.full_name && member.profiles.email ? ' · ' + member.profiles.email : ''}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={member.status === 'active' ? 'success' : 'neutral'}>{member.status === 'active' ? 'Active' : 'Inactive'}</Badge>
                    {member.role === 'Trainer' && member.status === 'active' && (
                      <Button type="button" variant="outline" onClick={() => { revoke.reset(); setSelected(member); }}>Deactivate trainer</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>}
          </section>
        </Card>
      </div>
      <Modal isOpen={Boolean(selected)} title="Deactivate trainer" onClose={() => { if (!revoke.isPending) setSelected(null); }}
        footer={<>
          <Button type="button" variant="outline" disabled={revoke.isPending} onClick={() => setSelected(null)}>Cancel</Button>
          <Button type="button" variant="danger" isLoading={revoke.isPending} onClick={() => { if (selected) revoke.mutate(selected.user_id); }}>Deactivate trainer</Button>
        </>}>
        <p className="text-sm">Active member assignments for {selected?.profiles?.full_name || selected?.profiles?.email || 'this trainer'} will end and remain in the history.</p>
        {revoke.isError && <p role="alert" className="mt-2 text-sm text-staff-danger">{revoke.error.message}</p>}
      </Modal>
    </main>
  );
}
