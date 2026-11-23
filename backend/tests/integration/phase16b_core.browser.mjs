// Browser regression against the real PostgreSQL-backed Express integration harness.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const [chrome, profile, evidenceDirectory] = process.argv.slice(2);
const origin = 'http://127.0.0.1:5198';
const waitFor = async (get, description) => {
  for (let attempt = 0; attempt < 150; attempt++) {
    const result = await get();
    if (result) return result;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${description}`);
};

const browser = spawn(
  chrome,
  [
    '--headless=new',
    '--no-first-run',
    '--disable-background-networking',
    '--disable-component-update',
    '--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
    '--remote-debugging-port=0',
    `--user-data-dir=${resolve(profile)}`,
    'about:blank',
  ],
  { windowsHide: true, stdio: 'ignore' },
);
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
  const command = (method, params = {}) =>
    new Promise((resolveCommand, reject) => {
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
  const evaluate = async (expression) =>
    (await command('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const click = (label) =>
    waitFor(
      () =>
        evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((button) => button.textContent.includes(${JSON.stringify(label)}) && !button.disabled);
    if (button) { button.click(); return true; }
  })()`),
      label,
    );
  const at = (path) =>
    waitFor(
      () => evaluate(`location.pathname + location.search === ${JSON.stringify(path)} && !location.hash`),
      path,
    );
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
  const text = (value) =>
    waitFor(() => evaluate(`document.body.innerText.includes(${JSON.stringify(value)})`), value);
  const noPaywall = async () => {
    await waitFor(
      () =>
        evaluate(
          `!document.body.innerText.includes('Loading account access') && !document.querySelector('[aria-label="Trial countdown"]')`,
        ),
      'resolved access',
    );
    assert.equal(
      await evaluate(
        `/14.day free trial|trial has ended|View plans|Membership & Billing|Subscription & Plan/i.test(document.body.innerText)`,
      ),
      false,
    );
  };
  const screenshot = async (name) => {
    if (!evidenceDirectory) return;
    await sleep(500); // Allow route entrance animations to settle before visual QA.
    await mkdir(evidenceDirectory, { recursive: true });
    const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(join(evidenceDirectory, name + '.png'), Buffer.from(data, 'base64'));
  };
  await command('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await open('/login');
  await fill('input[type="email"]', 'alice@phase16b.example.test');
  await fill('input[type="password"]', 'LocalFixturePassword16B');
  await click('Sign in');
  await at('/v3/dashboard');
  await text('Home');
  console.log('PASS fixture Auth session enters the actual database-backed app');
  await open('/v3/workout');
  await text('This older session has no saved exercise plan.');
  await click('End unfinished workout');
  await text('Imported historical open session - abandoned');
  await text('Create a workout plan');
  console.log(
    'PASS a historical open session can be closed without deleting its records or inventing exercises',
  );
  const title = 'Browser persisted workout ' + Date.now();
  await fill('[aria-label="Plan title"]', title);
  await waitFor(
    () => evaluate(`document.querySelector('[aria-label="Add exercise"]').options.length > 1`),
    'database exercise catalog',
  );
  await evaluate(
    `(() => { const select = document.querySelector('[aria-label="Add exercise"]'); select.value = 'b7a5e940-5582-47b3-b87b-1ad4b07c6a21'; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`,
  );
  await fill('[aria-label="Target sets"]', '2');
  await fill('[aria-label="Target reps"]', '5');
  await click('Save plan');
  await waitFor(
    () =>
      evaluate(
        `document.querySelector('[aria-label="Select workout plan"]')?.selectedOptions[0]?.textContent === ${JSON.stringify(title)}`,
      ),
    'persisted selected plan',
  );
  await click('Start workout');
  await text('Database Bench Press');
  await fill('[aria-label="Database Bench Press set 1 weight"]', '20');
  await click('Save set 1');
  await text('Saved: 5 reps');
  console.log('PASS browser creates a plan from real catalog rows, starts and saves its first set');
  await command('Page.reload');
  await text('Saved: 5 reps');
  await fill('[aria-label="Database Bench Press set 2 weight"]', '25');
  await fill('[aria-label="Database Bench Press set 2 reps"]', '6');
  await click('Save set 2');
  await text('Saved: 6 reps');
  await click('Complete workout');
  await waitFor(
    () => evaluate(`document.querySelector('[data-testid="workout-state"]')?.textContent === 'completed'`),
    'database completion',
  );
  await screenshot('workout-completed-desktop');
  await command('Page.reload');
  await text('Saved workout');
  await text('250 kg volume');
  console.log('PASS refresh restores actual set records and completed 250kg workout history');
  await click('Back to plans');
  await click(title);
  await text('Saved workout');
  console.log('PASS completed session reopens from persisted workout history');
  await open('/v3/profile');
  await text('Daily nutrition targets');
  await click('Edit Goals');
  await fill('[aria-label="Primary goal"]', 'Browser persisted strength goal');
  await fill('[aria-label="Secondary goal"]', 'Browser consistency goal');
  await click('Save');
  await text('Athlete goals updated successfully.');
  await click('Edit Profile');
  await fill('[aria-label="Height in centimeters"]', '180');
  await fill('[aria-label="Target weight in kilograms"]', '75');
  await fill('[aria-label="Age in years"]', '30');
  await fill('[aria-label="Training frequency"]', '3 sessions per week');
  await click('Save');
  await text('Fitness profile and biometrics saved.');
  await click('Imperial (lbs/in)');
  await text('Preferences updated.');
  await command('Page.reload');
  await text('Browser persisted strength goal');
  await text('180 cm');
  await text('3 sessions per week');
  await waitFor(
    () =>
      evaluate(
        `Array.from(document.querySelectorAll('button')).some(button => button.textContent.includes('Imperial (lbs/in)') && button.className.includes('bg-indigo-600'))`,
      ),
    'stored unit preference',
  );
  console.log('PASS goals, fitness fields and unit preference survive a full reload');
  await fill('[aria-label="Daily calories (kcal)"]', '2000');
  await fill('[aria-label="Protein (g)"]', '100');
  await fill('[aria-label="Water (mL)"]', '2000');
  await click('Save daily targets');
  await text('Daily targets saved.');
  await command('Page.reload');
  await text('Daily nutrition targets');
  await waitFor(
    () => evaluate(`document.querySelector('[aria-label="Daily calories (kcal)"]').value === '2000'`),
    'persisted targets',
  );
  console.log('PASS profile nutrition targets persist across a full browser reload');
  await open('/v3/nutrition');
  await text('Nutrition & Fuel');
  await click('+ Log Meal');
  await fill('input[type="text"]', 'Browser database oats');
  await fill('input[type="number"]', '200');
  await click('Save Meal');
  await text('Browser database oats');
  await evaluate(`document.querySelector('[aria-label="Edit Browser database oats"]').click(); true`);
  await fill('input[type="number"]', '400');
  await click('Save Meal');
  await text('400 kcal');
  await click('250');
  await text('+250ml logged');
  await command('Page.reload');
  await text('400 kcal');
  await text('0.25');
  console.log('PASS meal create/edit/history and water writes survive reload through actual PostgreSQL');
  await open('/v3/coach');
  await fill('textarea', 'Review my training profile');
  await evaluate(`document.querySelector('textarea').closest('form').requestSubmit(); true`);
  await text('Database coaching response');
  await waitFor(
    () => evaluate(`new URLSearchParams(location.search).has('conversation')`),
    'saved conversation continuation',
  );
  await command('Page.reload');
  await text('Database coaching response');
  console.log('PASS real conversation and assistant rows reload after provider fixture tool execution');
  await command('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await open('/v3/progress');
  await text('Weekly workout history');
  await text('890');
  await screenshot('progress-mobile');
  assert(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    'Progress page overflows at 390px',
  );
  console.log('PASS weekly source totals are 890kg and progress chart fits 390px mobile');
  await open('/v3/workout');
  await text('Workout history');
  await screenshot('workout-mobile');
  assert(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    'Workout page overflows at 390px',
  );
  await noPaywall();
  console.log('PASS mobile workout history fits without payment gates');
} finally {
  socket?.close();
  browser.kill();
}
