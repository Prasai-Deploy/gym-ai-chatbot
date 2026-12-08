import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const origin = 'http://127.0.0.1:5290';
const serviceKey = process.env.DEMO_SERVICE_ROLE_KEY;
const publicKey = process.env.DEMO_ANON_KEY;
const password = process.env.DEMO_PASSWORD || 'local-test-password';
const ownerEmail = 'staff@example.test';
const candidate = 'trainer.invite@example.test';
const ownerSlug = 'forge-floor-demo';
const controlSlug = 'forge-boundary-demo';
const day = new Date().toISOString().slice(0, 10);
const renewal = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

if (!serviceKey || !publicKey) throw new Error('Set the local demo API keys before running this script.');

async function send(path, { method = 'GET', body, token = serviceKey, gym, expected = 200, csv = false } = {}) {
  const response = await fetch(origin + path, {
    method,
    headers: {
      apikey: token === serviceKey ? serviceKey : publicKey,
      authorization: 'Bearer ' + token,
      ...(gym && { 'x-organization-id': gym }),
      ...(body !== undefined && { 'content-type': csv ? 'text/csv' : 'application/json' }),
    },
    body: body === undefined ? undefined : csv ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  if (!(Array.isArray(expected) ? expected : [expected]).includes(response.status)) {
    const error = response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : {};
    throw new Error(`${method} ${path.split('?')[0]} returned ${response.status}: ${error.error?.message ?? error.message ?? error.msg ?? 'Unexpected response'}`);
  }
  if (response.headers.get('content-type')?.includes('json')) return JSON.parse(text);
  return text;
}

const rpc = (name, body) => send('/rest/v1/rpc/' + name, { method: 'POST', body });
const account = async (email, name) => send('/auth/v1/admin/users', {
  method: 'POST', expected: [200, 201], body: { email, password, email_confirm: true, user_metadata: { full_name: name } },
});
const login = async email => (await send('/auth/v1/token?grant_type=password', {
  method: 'POST', token: publicKey, body: { email, password },
})).access_token;
const app = async (path, token, gym, options = {}) => send('/api/v1/' + path, { ...options, token, gym });
const members = 'organizations/current/members';
const staff = 'organizations/current/staff';
const workspace = 'identity/workspace';

async function seed() {
  const gyms = await send('/rest/v1/organizations?select=id&limit=1');
  assert.equal(gyms.length, 0, 'Seed only an empty demo database.');
  const owner = await account(ownerEmail, 'Asha Rao');
  const coachOne = await account('trainer.asha@example.test', 'Kiran Shah');
  const coachTwo = await account('trainer.dev@example.test', 'Dev Mehta');
  await account(candidate, 'Riya Bose');

  const gym = await rpc('create_platform_gym', { p_name: 'Forge Floor Gym', p_slug: ownerSlug, p_location: 'Main floor', p_owner: owner.id, p_actor: owner.id });
  const control = await rpc('create_platform_gym', { p_name: 'Tempo Club', p_slug: controlSlug, p_location: 'Training floor', p_owner: owner.id, p_actor: owner.id });
  await send('/rest/v1/organization_members', { method: 'POST', expected: 201, body: [
    { organization_id: gym.id, user_id: coachOne.id, role: 'Trainer', status: 'active' },
    { organization_id: gym.id, user_id: coachTwo.id, role: 'Trainer', status: 'active' },
    { organization_id: control.id, user_id: coachTwo.id, role: 'Trainer', status: 'active' },
  ] });

  const ownerToken = await login(ownerEmail);
  const add = async (name, email, status = 'active') => (await app(members, ownerToken, gym.id, {
    method: 'POST', expected: [200, 201], body: { name, email, status, renewalDate: renewal },
  })).data;
  const ankita = await add('Ankita Sen', 'ankita@example.test');
  const karan = await add('Karan Patel', 'karan@example.test');
  await add('Neha Joshi', 'neha@example.test');
  await add('Milan Roy', 'milan@example.test', 'inactive');
  await app(members, ownerToken, control.id, { method: 'POST', expected: [200, 201], body: { name: 'Tempo Member' } });
  await app('trainers/assignments', ownerToken, gym.id, { method: 'POST', expected: [200, 201], body: { trainerUserId: coachOne.id, memberId: ankita.id } });
  await app('trainers/assignments', ownerToken, gym.id, { method: 'POST', expected: [200, 201], body: { trainerUserId: coachTwo.id, memberId: karan.id } });
  await app(members + '/' + ankita.id + '/plans/workout', ownerToken, gym.id, {
    method: 'PUT', expected: [200, 201], body: { title: 'Strength foundations', instructions: 'Two full-body sessions each week.', expectedRevision: 0 },
  });
  await app(members + '/' + karan.id + '/fees', ownerToken, gym.id, { method: 'POST', expected: [200, 201], body: {
    kind: 'due', requestKey: randomUUID(), label: 'Monthly membership', amountMinor: 180000, dueOn: renewal,
  } });
  await app('attendance/checkin', ownerToken, gym.id, { method: 'POST', expected: [200, 201], body: { memberId: ankita.id } });
  console.log('Seeded Forge Floor Gym with staff, member records, an assignment roster, a visit, a plan, and a fee due.');
}

async function verify() {
  const [gym] = await send('/rest/v1/organizations?select=id&slug=eq.' + ownerSlug);
  const [control] = await send('/rest/v1/organizations?select=id&slug=eq.' + controlSlug);
  assert.ok(gym?.id && control?.id, 'Both seeded gyms must exist.');
  const [ownerToken, trainerToken, candidateToken] = await Promise.all([
    login(ownerEmail), login('trainer.dev@example.test'), login(candidate),
  ]);
  const owner = (path, options) => app(path, ownerToken, gym.id, options);
  const candidateAtGym = (path, options) => app(path, candidateToken, gym.id, options);
  async function write(path, body, method = 'POST') {
    return (await owner(path, { method, expected: method === 'POST' ? 201 : 200, body })).data;
  }

  const baseline = (await owner(staff + '/access')).data;
  const dev = baseline.staff.find(person => person.profiles.email === 'trainer.dev@example.test');
  const ownerId = baseline.staff.find(person => person.role === 'Organization Owner').user_id;
  assert.equal(baseline.staff.length, 3);
  assert.equal(baseline.invitations.length, 0);
  assert.equal((await owner(workspace)).data.gyms.length, 2);
  await owner(staff + '/' + ownerId + '/revoke-access', { method: 'POST', expected: 403 });
  await candidateAtGym(workspace, { expected: 403 });

  const member = await write(members, { name: 'Demo Walkthrough', email: 'walkthrough@example.test' });
  const memberPath = members + '/' + member.id;
  const edited = await write(memberPath, { name: 'Demo Walkthrough Edited', renewalDate: renewal }, 'PATCH');
  assert.equal(edited.name, 'Demo Walkthrough Edited');
  assert.equal(edited.renewalDate, renewal);
  await owner(memberPath);
  const csv = 'name,email,status\r\nDemo CSV Member,csv-member@example.test,active\r\n';
  const csvResult = path => owner(members + '/import/' + path, { method: 'POST', csv: true, body: csv });
  assert.equal((await csvResult('preview')).data.rows[0].status, 'ready');
  assert.equal((await csvResult('confirm')).data.rows[0].status, 'created');
  const exported = await owner('organizations/current/exports/members');
  assert.match(exported, /Demo Walkthrough Edited/);
  assert.match(exported, /Demo CSV Member/);
  assert.doesNotMatch(exported, /Tempo Member/);
  assert.match(await app('organizations/current/exports/members', ownerToken, control.id), /Tempo Member/);

  const visit = await write('attendance/checkin', { memberId: member.id });
  const checkout = (await owner('attendance/checkout', { method: 'POST', body: { attendanceId: visit.id } })).data;
  assert.ok(checkout.check_out_time);
  const feePath = memberPath + '/fees';
  await write(feePath, { kind: 'due', requestKey: randomUUID(), label: 'Demo membership', amountMinor: 150000, dueOn: renewal });
  const due = (await owner(feePath)).data.dues[0];
  await write(feePath, { kind: 'payment', requestKey: randomUUID(), dueId: due.id, amountMinor: 60000, receivedOn: day, method: 'cash' });
  const payment = (await owner(feePath)).data.history.find(entry => entry.kind === 'payment');
  await write(feePath, {
    kind: 'correction', requestKey: randomUUID(), targetId: payment.id, reason: 'Corrected the cash amount',
    amountMinor: 50000, receivedOn: day, method: 'cash',
  });
  const ledger = (await owner(feePath)).data;
  assert.equal(ledger.paidMinor, 50000);
  assert.equal(ledger.outstandingMinor, 100000);
  await owner('organizations/current/overview');

  for (const kind of ['workout', 'diet']) {
    const saved = await write(memberPath + '/plans/' + kind, { title: 'Demo ' + kind, instructions: 'Staff instructions', expectedRevision: 0 }, 'PUT');
    assert.equal(saved.revision, 1);
  }
  await app(memberPath + '/plans', trainerToken, gym.id, { expected: 404 });

  const invitePath = staff + '/invitations';
  const acceptPath = 'organizations/invitations/accept-trainer';
  const invite = await write(invitePath, { email: candidate });
  const pending = (await owner(staff + '/access')).data.invitations;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].email, candidate);
  assert.equal(Object.hasOwn(pending[0], 'token'), false);
  await owner(invitePath, { method: 'POST', expected: 409, body: { email: candidate } });
  await app(acceptPath, trainerToken, null, { method: 'POST', expected: 403, body: { token: invite.token } });
  const accepted = (await candidateAtGym(acceptPath, { method: 'POST', body: { token: invite.token } })).data;
  assert.equal(accepted.organizationId, gym.id);
  await candidateAtGym(acceptPath, { method: 'POST', expected: 400, body: { token: invite.token } });
  const trainer = (await candidateAtGym(workspace)).data;
  assert.equal(trainer.role, 'Trainer');
  await candidateAtGym(staff + '/access', { expected: 403 });
  await app(workspace, candidateToken, control.id, { expected: 403 });
  const trainerPath = 'trainers/' + trainer.userId;
  assert.equal((await candidateAtGym(trainerPath)).data.assignedMembers.length, 0);
  const assign = () => write('trainers/assignments', { trainerUserId: trainer.userId, memberId: member.id });
  const assignment = await assign();
  assert.equal((await candidateAtGym(trainerPath)).data.assignedMembers[0].memberId, member.id);
  assert.equal((await candidateAtGym(memberPath + '/plans')).data.length, 2);
  await owner('trainers/assignments/' + assignment.id, { method: 'DELETE' });
  assert.equal((await candidateAtGym(trainerPath)).data.assignedMembers.length, 0);
  await candidateAtGym(memberPath + '/plans', { expected: 404 });
  await assign();

  const revoked = (await owner(staff + '/' + trainer.userId + '/revoke-access', { method: 'POST' })).data;
  assert.equal(revoked.endedAssignments, 1);
  await candidateAtGym(workspace, { expected: 403 });
  await candidateAtGym(memberPath + '/plans', { expected: 403 });
  assert.equal((await owner(trainerPath)).data.assignedMembers.length, 0);
  const devRevoked = (await owner(staff + '/' + dev.user_id + '/revoke-access', { method: 'POST' })).data;
  assert.equal(devRevoked.endedAssignments, 1);
  await app(workspace, trainerToken, gym.id, { expected: 403 });
  assert.equal((await app(workspace, trainerToken, control.id)).data.role, 'Trainer');
  console.log('Owner demo passed: member edit, CSV import/export, check-in/out, fee correction, plans, invite acceptance, assignment, revocation, and gym boundaries.');
}

assert.equal(await rpc('striva_owner_demo_guard', {}), 'striva_owner_demo_20261208', 'The isolated demo database marker is missing.');
if (process.argv[2] === '--verify') await verify();
else await seed();
