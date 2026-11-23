// Phase 16A browser regression. Build with loopback fixture Auth configuration only. No remote network allowed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [chrome, buildDirectory, profile, evidenceDirectory] = process.argv.slice(2);
assert(chrome && buildDirectory && profile, 'Supply the Chromium binary, fixture build directory and fresh browser profile directory');
const origin = 'http://127.0.0.1:5197';
const build = resolve(buildDirectory);
const now = Math.floor(Date.now() / 1000);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const user = { id: '56da53b0-899b-4f73-8501-44c20068c5d1', email: 'consumer@example.test', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const token = `${encode({ alg: 'HS256' })}.${encode({ sub: user.id, exp: now + 3600 })}.fixture`;
const oauthCallbacks = [];
const calls = [];
let checkoutRequests = 0;
let failStatus = false;
let meals = [];
let waterMl = 0;
let fitness = { primary_goal: 'Build strength', level: 'beginner', height_cm: 175, target_weight_kg: 75 };
const session = () => ({ access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, user });
const status = { productMode: 'mvp_free', consumerBillingEnabled: false, state: 'MVP_FREE', hasAccess: true,
  hasVerifiedPaidAccess: false, daysRemaining: 0, trialEndsAt: null, currentPeriodEnd: null, tier: 'free', status: 'mvp_free' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  calls.push({ method: req.method, path: url.pathname });
  const json = (code, data) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  if (url.pathname === '/auth/v1/authorize') {
    const callback = url.searchParams.get('redirect_to');
    oauthCallbacks.push(callback);
    const params = new URLSearchParams({ access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: '3600' });
    return res.writeHead(302, { Location: `${callback}#${params}` }).end();
  }
  if (url.pathname === '/auth/v1/signup' || url.pathname === '/auth/v1/token') return json(200, session());
  if (url.pathname === '/auth/v1/recover') return json(200, {});
  if (url.pathname === '/auth/v1/logout') return res.writeHead(204).end();
  if (url.pathname === '/auth/v1/user') return json(200, user);
  if (url.pathname === '/api/v1/billing/status') return failStatus
    ? json(503, { success: false, error: { message: 'Fixture status unavailable' } })
    : json(200, { success: true, data: status });
  if (url.pathname.includes('/billing/razorpay/')) { checkoutRequests++; return json(410, { success: false }); }
  if (url.pathname.startsWith('/rest/v1/')) return json(404, { message: 'No matching fixture row' });
  if (url.pathname.startsWith('/api/')) {
    const path = url.pathname.replace('/api/v1', '');
    let data = {};
    if (path === '/identity/me') data = { profile: { id: user.id, full_name: 'Fixture Athlete', email: user.email }, fitness, preferences: { unit_system: 'metric' } };
    if (path === '/identity/profile/fitness' && req.method === 'PATCH') data = fitness = { ...fitness, ...body };
    if (path === '/workouts/today') data = { activeSession: null, latestPlan: null };
    if (path === '/workouts/plans' || path === '/workouts/history' || path === '/ai/conversations' || path === '/exercises') data = [];
    if (path === '/nutrition/meals' && req.method === 'POST') { data = { id: `meal-${meals.length}`, ...body }; meals.push(data); }
    if (path === '/nutrition/water' && req.method === 'POST') { waterMl += body.amount_ml; data = { amount_ml: body.amount_ml }; }
    if (path === '/nutrition/daily') data = { meals, totalCalories: meals.reduce((sum, meal) => sum + meal.calories, 0), totalProtein: 0, totalCarbs: 0, totalFats: 0, totalWaterMl: waterMl };
    if (path === '/ai/chat') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      return res.end('event: done\ndata: ' + JSON.stringify({ message: 'Fixture coaching response: start with a gentle warm-up.', conversationId: 'fixture-conversation' }) + '\n\n');
    }
    return json(200, { success: true, data });
  }
  const file = extname(url.pathname) ? resolve(build, `.${url.pathname}`) : join(build, 'index.html');
  if (!file.startsWith(`${build}${sep}`)) return res.writeHead(404).end();
  try {
    const contents = await readFile(file);
    res.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[extname(file)] ?? 'application/octet-stream' }).end(contents);
  } catch { res.writeHead(404).end(); }
});

const waitFor = async (get, description) => {
  for (let attempt = 0; attempt < 150; attempt++) {
    const result = await get();
    if (result) return result;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${description}`);
};

await new Promise((ready, reject) => {
  server.once('error', reject);
  server.listen(5197, '127.0.0.1', ready);
});
const browser = spawn(chrome, [
  '--headless=new', '--no-first-run', '--disable-background-networking', '--disable-component-update',
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', '--remote-debugging-port=0',
  `--user-data-dir=${resolve(profile)}`, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
let socket;
try {
  const port = await waitFor(async () => {
    if (browser.exitCode !== null) throw new Error('Chromium exited before opening DevTools');
    return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split(/\r?\n/)[0];
  }, 'Chromium DevTools');
  const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((res) => res.json());
  socket = new WebSocket(targets.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  await new Promise((ready, reject) => {
    socket.addEventListener('open', ready, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  let sequence = 0;
  const pending = new Map();
  const command = (method, params = {}) => new Promise((resolveCommand, reject) => {
    const id = ++sequence;
    pending.set(id, { resolveCommand, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      if (request.url.startsWith(`${origin}/`)) void command('Fetch.continueRequest', { requestId });
      else void command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    }
    const callback = pending.get(message.id);
    if (callback) {
      pending.delete(message.id);
      if (message.error) callback.reject(new Error(message.error.message));
      else callback.resolveCommand(message.result);
    }
  });
  await command('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  await command('Page.enable');
  const evaluate = async (expression) => (await command('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const click = (label) => waitFor(() => evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((button) => button.textContent.includes(${JSON.stringify(label)}) && !button.disabled);
    if (button) { button.click(); return true; }
  })()`), label);
  const at = (path) => waitFor(() => evaluate(`location.pathname + location.search === ${JSON.stringify(path)} && !location.hash`), path);
  const open = async (path) => {
    const { errorText } = await command('Page.navigate', { url: `${origin}${path}` });
    assert(!errorText, `Local browser navigation failed: ${errorText}`);
    await at(path);
  };
  const clear = () => evaluate('localStorage.clear(); sessionStorage.clear(); true');

  const fill = async (selector, value) => {
    await waitFor(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), selector);
    await evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)});
      const proto = node.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(node, ${JSON.stringify(value)});
      node.dispatchEvent(new Event('input', { bubbles: true })); return true;
    })()`);
  };
  const text = (value) => waitFor(() => evaluate(`document.body.innerText.includes(${JSON.stringify(value)})`), value);
  const noPaywall = async () => {
    await waitFor(() => evaluate(`!document.body.innerText.includes('Loading account access') && !document.querySelector('[aria-label="Trial countdown"]')`), 'resolved access');
    assert.equal(await evaluate(`/14.day free trial|trial has ended|View plans|Membership & Billing|Subscription & Plan/i.test(document.body.innerText)`), false);
  };
  const screenshot = async (name) => {
    if (!evidenceDirectory) return;
    await sleep(500); // Allow route entrance animations to settle before visual QA.
    await mkdir(evidenceDirectory, { recursive: true });
    const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(join(evidenceDirectory, name + '.png'), Buffer.from(data, 'base64'));
  };
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await open('/'); await text('Your fitness. Free to pursue.'); await noPaywall();
  console.log('PASS public free MVP landing page');
  await open('/login');
  await click('Create a free account');
  await fill('input[type="email"]', 'consumer@example.test');
  await fill('input[type="password"]', 'FixturePassword-16A');
  await click('Register for free'); await at('/v3/dashboard');
  await text('Home'); await noPaywall();
  console.log('PASS email signup enters usable free dashboard (fixture Auth)');
  await screenshot('dashboard-desktop');
  await command('Page.reload'); await text('Home'); await noPaywall();
  console.log('PASS authenticated session survives refresh');
  for (const path of ['/pricing', '/membership-required', '/checkout/success?razorpay_payment_id=old', '/checkout/cancel', '/v3/billing']) {
    await command('Page.navigate', { url: `${origin}${path}` }); await at('/v3/dashboard'); await noPaywall();
  }
  assert.equal(checkoutRequests, 0);
  console.log('PASS retired billing routes return to dashboard without checkout or verify');
  failStatus = true;
  await open('/pricing'); await text('Unable to load account access');
  assert.equal(checkoutRequests, 0);
  failStatus = false;
  await click('Retry'); await at('/v3/dashboard');
  status.productMode = undefined;
  await open('/pricing'); await text('Unable to load account access');
  assert.equal(checkoutRequests, 0);
  status.productMode = 'mvp_free';
  await click('Retry'); await at('/v3/dashboard');
  console.log('PASS entitlement outage or missing mode shows a retryable error and never mounts checkout');
  await open('/v3/profile'); await text('Profile & Settings'); await noPaywall();
  await open('/v3/workout'); await text('Workout'); await noPaywall();
  await open('/v3/progress'); await text('Progress'); await noPaywall();
  await open('/v3/coach'); await fill('textarea', 'Help me warm up');
  await evaluate("document.querySelector('textarea').closest('form').requestSubmit(); true");
  await text('Fixture coaching response'); await noPaywall();
  console.log('PASS profile, workout, progress and TRINETRA routes render without payment gates; fixture coaching stream renders');
  await open('/v3/nutrition'); await text('Nutrition & Fuel');
  await click('+ Log Meal');
  await fill('input[type="text"]', 'Phase 16A oats');
  await fill('input[type="number"]', '200'); await click('Save Meal');
  await text('Phase 16A oats');
  await click('250');
  await waitFor(() => Promise.resolve(waterMl > 0), 'saved water');
  await command('Page.reload'); await text('Phase 16A oats'); await noPaywall();
  console.log('PASS nutrition and hydration UI write to fixture API and reload persisted fixture meal');
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await screenshot('nutrition-mobile');
  assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Mobile page overflows horizontally');
  console.log('PASS 390px mobile nutrition layout has no horizontal overflow');
  await clear(); await open('/login'); await text('Sign in with email');
  await screenshot('login-mobile');
  await fill('input[type="email"]', 'consumer@example.test'); await fill('input[type="password"]', 'FixturePassword-16A');
  await click('Sign in'); await at('/v3/dashboard');
  console.log('PASS existing email login (fixture Auth)');
  await open('/v3/profile'); await click('Sign Out of STRIVA'); await at('/login'); await text('Sign in with email');
  assert.equal(await evaluate("Object.keys(localStorage).some(key => key.endsWith('-auth-token'))"), false);
  console.log('PASS explicit logout clears the session');
  await click('Forgot password?'); await fill('input[type="email"]', 'consumer@example.test'); await click('Send reset link');
  await text('check your email');
  await open('/login'); await click('Continue with Google'); await at('/v3/dashboard');
  console.log('PASS Google OAuth callback restores fixture session');
  await open('/auth/callback?flow=recovery'); await at('/login?recovery=1');
  await fill('input[type="password"]', 'FixtureUpdatedPassword-16A'); await click('Save password'); await at('/v3/profile');
  console.log('PASS password recovery request and password update UI (fixture Auth)');
  assert.equal(checkoutRequests, 0);
  assert(oauthCallbacks.every(callback => callback === `${origin}/auth/callback`));
  assert(calls.every(call => !call.path.includes('/demo/reset')));
  assert(calls.some(call => call.path === '/auth/v1/signup'));
  assert(calls.some(call => call.path === '/auth/v1/logout'));
  console.log('PASS no checkout, payment verification or automatic data reset requests');
} finally {
  socket?.close();
  browser.kill();
  server.closeAllConnections();
  server.close();
}
