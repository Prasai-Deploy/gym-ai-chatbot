import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { memberPortalApi, type MemberActivationCode } from '../../api/memberPortalApi';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';

export function MemberPortalAccess({ memberId, gymId, email }: { memberId: string; gymId: string; email?: string | null }) {
  const queryClient = useQueryClient();
  const key = ['owner', gymId, 'member-portal', memberId] as const;
  const status = useQuery({ queryKey: key, queryFn: async ({ signal }) => (await memberPortalApi.status(memberId, signal)).data, retry: false });
  const [issued, setIssued] = useState<MemberActivationCode | null>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function change(action: 'issue' | 'revoke') {
    setPending(true);
    setError('');
    setNotice('');
    try {
      await queryClient.cancelQueries({ queryKey: key });
      if (action === 'issue') {
        const { data } = await memberPortalApi.issue(memberId);
        setIssued(data);
        queryClient.setQueryData(key, { status: data.status, expiresAt: data.expiresAt });
      } else {
        const { data } = await memberPortalApi.revoke(memberId);
        setIssued(null);
        setConfirm(false);
        queryClient.setQueryData(key, data);
        setNotice('Member portal access revoked.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update member access.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label="Member access" className="space-y-3 rounded-2xl border border-staff-line bg-staff-subtle p-4">
      <h3 className="font-semibold">Member access</h3>
      {status.isPending && <p role="status">Checking portal access…</p>}
      {status.isError && <div className="space-y-2">
        <p role="alert" className="text-sm text-staff-danger">Unable to load member access.</p>
        <Button type="button" variant="outline" onClick={() => void status.refetch()}>Retry</Button>
      </div>}
      {!status.isError && status.data && (
        <>
          <p className="text-sm text-staff-muted">
            {status.data.status === 'active' ? 'Portal access is active.' : status.data.status === 'pending'
              ? 'Waiting for the member to activate.' : 'Portal access is inactive.'}
          </p>
          {!email && status.data.status !== 'active' && <p className="text-sm">Save the member’s email before generating a code.</p>}
          <div className="flex flex-wrap gap-2">
            {status.data.status !== 'active' && (
              <Button type="button" disabled={!email} isLoading={pending && !confirm} onClick={() => void change('issue')}>
                {status.data.status === 'pending' ? 'Replace activation code' : 'Generate activation code'}
              </Button>
            )}
            {status.data.status !== 'inactive' && <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirm(true)}>Revoke portal access</Button>}
          </div>
        </>
      )}
      {issued && status.data?.status === 'pending' && status.data.expiresAt === issued.expiresAt && (
        <div className="grid gap-2">
          <Input label="Activation code" value={issued.code} readOnly onFocus={event => event.target.select()} />
          <p className="text-sm">Give the member this ID and code. The code expires {new Date(issued.expiresAt).toLocaleDateString()}.</p>
          <Button type="button" variant="outline" onClick={async () => {
            try {
              await navigator.clipboard.writeText('Member ID: ' + issued.memberId + '\nActivation code: ' + issued.code);
              setNotice('Member ID and activation code copied.');
            } catch {
              setNotice('Select and copy the ID and code from the fields.');
            }
          }}>Copy ID and code</Button>
        </div>
      )}
      {notice && <p role="status" className="text-sm text-staff-positive">{notice}</p>}
      {error && !confirm && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
      <Modal isOpen={confirm} title="Revoke member portal access" onClose={() => { if (!pending) setConfirm(false); }}
        footer={<>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirm(false)}>Cancel</Button>
          <Button type="button" variant="danger" isLoading={pending} onClick={() => void change('revoke')}>Revoke access</Button>
        </>}>
        <p>The member will lose access to their online gym records. Issue a new activation code to restore access.</p>
        {error && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
      </Modal>
    </section>
  );
}
