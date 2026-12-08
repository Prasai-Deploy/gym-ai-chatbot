import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { organizationStaffApi, type GymStaffMember } from '../../../api/organizationStaffApi';
import { Button } from '../../../design-system/components/Button';
import { Card } from '../../../design-system/components/Card';
import { Input } from '../../../design-system/components/Input';
import { Modal } from '../../../design-system/components/Modal';
import { Badge } from '../../../design-system/components/Badge';

const directoryKey = ['owner', 'staff', 'access'] as const;

export function OwnerStaffPage() {
  const client = useQueryClient();
  const directory = useQuery({ queryKey: directoryKey, queryFn: async () => (await organizationStaffApi.directory()).data });
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<GymStaffMember | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const invite = useMutation({ mutationFn: organizationStaffApi.invite, onSuccess: ({ data }) => {
    setLink(new URL('/staff/invite#' + data.token, window.location.origin).href);
    setNotice('Invitation created. Share the link privately with the trainer.');
    setEmail('');
    void client.invalidateQueries({ queryKey: directoryKey });
  } });
  const revoke = useMutation({ mutationFn: organizationStaffApi.revoke, onSuccess: async ({ data }) => {
    await client.invalidateQueries({ queryKey: ['owner'] });
    setSelected(null);
    setNotice(data.endedAssignments === 1 ? 'Access revoked and 1 assignment ended.' : `Access revoked and ${data.endedAssignments} assignments ended.`);
  } });

  useLayoutEffect(() => {
    if (!selected && revoke.isSuccess) heading.current?.focus({ preventScroll: true });
  }, [selected, revoke.isSuccess]);

  function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLink('');
    setNotice('');
    invite.mutate(email.trim());
  }

  return (
    <main className="staff-page space-y-6">
      <header>
        <h1 className="staff-page-heading" ref={heading} tabIndex={-1}>Staff access</h1>
        <p className="mt-2 text-sm text-staff-muted">Invite trainers and manage who can work in this gym.</p>
      </header>
      {notice && <p role="status" className="text-sm text-staff-positive">{notice}</p>}
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <section aria-labelledby="staff-directory-heading" className="space-y-3">
            <h2 id="staff-directory-heading" className="owner-panel-heading">Staff directory</h2>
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
                      <Button type="button" variant="outline" onClick={() => { revoke.reset(); setSelected(member); }}>Revoke access</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>}
          </section>
        </Card>
        <Card>
          <section aria-labelledby="invite-trainer-heading" className="space-y-3">
            <h2 id="invite-trainer-heading" className="owner-panel-heading">Invite trainer</h2>
            <form onSubmit={createInvite} className="grid gap-3">
              <Input label="Trainer email" type="email" required value={email} onChange={event => setEmail(event.target.value)} maxLength={254} />
              <Button type="submit" isLoading={invite.isPending}>Create invitation</Button>
            </form>
            {invite.isError && <p role="alert" className="text-sm text-staff-danger">{invite.error.message}</p>}
            {link && <div className="grid gap-2">
              <Input label="Invitation link" value={link} readOnly onFocus={event => event.target.select()} />
              <Button type="button" variant="outline" onClick={async () => {
                try { await navigator.clipboard.writeText(link); setNotice('Invitation link copied.'); }
                catch { setNotice('Select and copy the invitation link from the field.'); }
              }}>Copy invitation link</Button>
            </div>}
            <h3 className="pt-2 text-sm font-semibold">Pending invitations</h3>
            {directory.data?.invitations.length ? <ul className="divide-y divide-staff-line">
              {directory.data.invitations.map(item => <li key={item.id} className="break-words py-2 text-sm">
                <p>{item.email}</p><p className="text-staff-muted">Expires {new Date(item.expires_at).toLocaleDateString()}</p>
              </li>)}
            </ul> : directory.isSuccess && <p className="text-sm text-staff-muted">No pending invitations.</p>}
          </section>
        </Card>
      </div>
      <Modal isOpen={Boolean(selected)} title="Revoke trainer access" onClose={() => { if (!revoke.isPending) setSelected(null); }}
        footer={<>
          <Button type="button" variant="outline" disabled={revoke.isPending} onClick={() => setSelected(null)}>Cancel</Button>
          <Button type="button" variant="danger" isLoading={revoke.isPending} onClick={() => { if (selected) revoke.mutate(selected.user_id); }}>Revoke access</Button>
        </>}>
        <p className="text-sm">{selected?.profiles?.full_name || selected?.profiles?.email || 'This trainer'} will lose access to this gym. Their active member assignments at this gym will end and remain in the history.</p>
        {revoke.isError && <p role="alert" className="mt-2 text-sm text-staff-danger">{revoke.error.message}</p>}
      </Modal>
    </main>
  );
}
