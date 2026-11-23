// Run with a frontend build configured for http://127.0.0.1:5196 and fixture Auth keys.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [chrome, buildDirectory, profile] = process.argv.slice(2);
assert(chrome && buildDirectory && profile, 'Supply the Chromium binary, fixture build directory and fresh browser profile directory');
const origin = 'http://127.0.0.1:5196';
const build = resolve(buildDirectory);
const now = Math.floor(Date.now() / 1000);
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const user = { id: '56da53b0-899b-4f73-8501-44c20068c5d1', email: 'consumer@example.test', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const token = `${encode({ alg: 'HS256' })}.${encode({ sub: user.id, exp: now + 3600 })}.fixture`;
const oauthCallbacks = [];
let checkoutRequests = 0;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  const json = (status, data) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  if (url.pathname === '/auth/v1/authorize') {
    const callback = url.searchParams.get('redirect_to');
    oauthCallbacks.push(callback);
    if (callback !== `${origin}/auth/callback`) return json(400, { error: 'Unexpected OAuth redirect' });
    const session = new URLSearchParams({ access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: '3600' });
    return res.writeHead(302, { Location: `${callback}#${session}` }).end();
  }
  if (url.pathname === '/auth/v1/user') return json(200, user);
  if (url.pathname.startsWith('/rest/v1/')) return json(404, { message: 'No matching fixture row' });
  if (url.pathname === '/api/v1/billing/razorpay/checkout') checkoutRequests++;
  if (url.pathname.startsWith('/api/')) return json(200, { success: true, data: { state: 'TRIAL', hasAccess: true, daysRemaining: 14 } });
  const file = extname(url.pathname) ? resolve(build, `.${url.pathname}`) : join(build, 'index.html');
  if (!file.startsWith(`${build}${sep}`)) return res.writeHead(404).end();
  try {
    const contents = await readFile(file);
    const contentType = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[extname(file)] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType }).end(contents);
  } catch {
    res.writeHead(404).end();
  }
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
  server.listen(5196, '127.0.0.1', ready);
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

  await open('/pricing');
  await click('Monthly ·');
  await click('Start with 14 Days Free');
  await at('/login');
  await click('Continue with Google');
  await at('/pricing?interval=monthly');
  assert.equal(await evaluate("sessionStorage.getItem('striva.oauth.return')"), null);
  console.log('PASS pricing to Google callback to the selected monthly plan');

  await clear();
  await open('/login');
  await click('Continue with Google');
  await at('/v3/dashboard');
  console.log('PASS ordinary login returns to dashboard');

  await clear();
  await command('Page.navigate', { url: `${origin}/checkout/success?interval=yearly` });
  await at('/login');
  await click('Continue with Google');
  await at('/checkout/success?interval=yearly');
  console.log('PASS checkout continuation returns through its protected route');

  for (const destination of ['https://outside.invalid/', '//outside.invalid/', '/\\outside.invalid/', '/%2e%2e/pricing', '/pricing?interval=monthly&next=//outside.invalid']) {
    await clear();
    const { identifier } = await command('Page.addScriptToEvaluateOnNewDocument', { source: `
      if (location.pathname === '/auth/callback') {
        sessionStorage.setItem('striva.oauth.return', JSON.stringify({ path: ${JSON.stringify(destination)}, expiresAt: Date.now() + 60000 }));
      }
    ` });
    await open('/login');
    await click('Continue with Google');
    await at('/v3/dashboard');
    await command('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  assert.equal(oauthCallbacks.length, 8);
  assert(oauthCallbacks.every((callback) => callback === `${origin}/auth/callback`));
  assert.equal(checkoutRequests, 0);
  console.log('PASS five unsafe callback destinations rejected and no checkout initiated');
} finally {
  socket?.close();
  browser.kill();
  server.closeAllConnections();
  server.close();
}
