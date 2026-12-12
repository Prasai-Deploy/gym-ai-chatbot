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
  const fixture = randomUUID().slice(0, 8);
  const fixtureEmail = 'member.' + fixture + '@example.test';
  await account(fixtureEmail, 'Portal test member');
  const [ownerToken, trainerToken, memberToken] = await Promise.all([
    login(ownerEmail), login('trainer.dev@example.test'), login(fixtureEmail),
  ]);
  const owner = (path, options) => app(path, ownerToken, gym.id, options);
  const memberApi = (path, options) => app('member/' + path, memberToken, null, options);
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
  await app(workspace, memberToken, gym.id, { expected: 403 });

  const member = await write(members, { name: 'Demo Walkthrough ' + fixture, email: fixtureEmail });
  const memberPath = members + '/' + member.id;
  const edited = await write(memberPath, { name: 'Demo Walkthrough Edited ' + fixture, renewalDate: renewal }, 'PATCH');
  assert.equal(edited.name, 'Demo Walkthrough Edited ' + fixture);
  assert.equal(edited.renewalDate, renewal);
  await owner(memberPath);
  const csv = 'name,email,status\r\nDemo CSV Member ' + fixture + ',csv-' + fixture + '@example.test,active\r\n';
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
  await app(memberPath + '/plans', trainerToken, gym.id, { expected: 403 });
  await app(workspace, trainerToken, gym.id, { expected: 403 });
  await owner(staff + '/invitations', { method: 'POST', body: { email: candidate }, expected: 410 });
  await app('organizations/invitations/accept-trainer', trainerToken, null, { method: 'POST', expected: 410 });

  const trainerPath = 'trainers/' + dev.user_id;
  await app(trainerPath, trainerToken, gym.id, { expected: 403 });
  const assignment = await write('trainers/assignments', { trainerUserId: dev.user_id, memberId: member.id });
  assert.ok((await owner(trainerPath)).data.assignedMembers.some(item => item.memberId === member.id));
  await owner('trainers/assignments/' + assignment.id, { method: 'DELETE' });

  const accessPath = memberPath + '/portal-access';
  const activate = (code, expected = 200, memberId = member.id) =>
    memberApi('activate', { method: 'POST', expected, body: { memberId, code } });
  const firstCode = (await write(accessPath)).code;
  await send('/rest/v1/gym_member_portal_codes?member_id=eq.' + member.id, {
    method: 'PATCH', expected: 204, body: { expires_at: new Date(0).toISOString() },
  });
  await activate(firstCode, 403);
  const replaced = (await write(accessPath)).code;
  const current = (await write(accessPath)).code;
  assert.equal(Object.hasOwn((await owner(accessPath)).data, 'code'), false);
  await activate(replaced, 403);
  await app('member/activate', trainerToken, null, { method: 'POST', expected: 403, body: { memberId: member.id, code: current } });
  assert.equal((await memberApi('gyms')).data.length, 0);
  const simultaneous = await Promise.all([activate(current, [200, 403]), activate(current, [200, 403])]);
  assert.equal(simultaneous.filter(result => result.success).length, 1);
  assert.equal(simultaneous.find(result => result.success).data.gymId, gym.id);
  await activate(current, 403);

  const secondMember = await app(members, ownerToken, control.id, {
    method: 'POST', expected: 201, body: { name: 'Second gym ' + fixture, email: fixtureEmail },
  });
  const secondAccessPath = members + '/' + secondMember.data.id + '/portal-access';
  await memberApi('gyms/' + control.id + '/summary', { expected: 403 });
  const secondCode = await app(secondAccessPath, ownerToken, control.id, { method: 'POST', expected: 201 });
  await activate(secondCode.data.code, 200, secondMember.data.id);
  assert.equal((await memberApi('gyms')).data.length, 2);
  assert.equal((await memberApi('gyms/' + control.id + '/summary')).data.memberId, secondMember.data.id);

  const records = 'gyms/' + gym.id + '/';
  assert.equal((await memberApi(records + 'summary')).data.memberId, member.id);
  assert.equal((await memberApi(records + 'attendance')).data.visits[0].id, visit.id);
  assert.equal((await memberApi(records + 'plans')).data.length, 2);
  const memberLedger = (await memberApi(records + 'fees')).data;
  assert.equal(memberLedger.outstandingMinor, 100000);
  assert.ok(memberLedger.history.every(item => !Object.hasOwn(item, 'actorId') && !Object.hasOwn(item, 'reason')));
  await send('/rest/v1/gym_member_portal_links?select=member_id', { token: memberToken, expected: 403 });
  const trainerRows = await send('/rest/v1/organization_members?select=id&id=eq.' + member.id, { token: trainerToken });
  assert.deepEqual(trainerRows, []);
  await app(memberPath + '/fees', memberToken, gym.id, { expected: 403 });
  await write(memberPath, { status: 'inactive' }, 'PATCH');
  assert.equal((await memberApi(records + 'summary')).data.status, 'inactive');
  await owner(accessPath, { method: 'DELETE' });
  await memberApi(records + 'summary', { expected: 403 });
  assert.deepEqual((await memberApi('gyms')).data.map(item => item.id), [control.id]);
  await app(secondAccessPath, ownerToken, control.id, { method: 'DELETE' });
  await write(memberPath, { status: 'active' }, 'PATCH');
  await activate((await write(accessPath)).code);
  console.log('Owner and member demo passed: owner operations, trainer restrictions, activation expiry and replay, concurrent claims, isolated gym records, fees, attendance, plans, and revocation.');
  console.log('Activated demo member: ' + fixtureEmail);
}

assert.equal(await rpc('striva_owner_demo_guard', {}), 'striva_owner_demo_20261208', 'The isolated demo database marker is missing.');
if (process.argv[2] === '--verify') await verify();
else await seed();
