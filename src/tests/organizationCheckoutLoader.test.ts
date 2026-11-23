import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class Script extends EventTarget {
  src = '';
  async = false;
  remove() { scripts = scripts.filter((script) => script !== this); }
}
let scripts: Script[];
const Checkout = class { open() {} };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  scripts = [];
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', {
    querySelector: () => scripts[0] ?? null,
    createElement: () => new Script(),
    body: { appendChild: (script: Script) => { scripts.push(script); } },
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('organization-owned on-demand SDK', () => {
  it('does nothing on import and reuses an available constructor', async () => {
    const { loadOrganizationCheckout } = await import('../features/owner/services/razorpayCheckout');
    expect(scripts).toHaveLength(0);
    Object.assign(window, { Razorpay: Checkout });
    expect(await loadOrganizationCheckout()).toBe(Checkout);
    expect(scripts).toHaveLength(0);
  });
  it('shares a single load across concurrent checkout actions', async () => {
    const { loadOrganizationCheckout } = await import('../features/owner/services/razorpayCheckout');
    const first = loadOrganizationCheckout(), second = loadOrganizationCheckout();
    expect(first).toBe(second);
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe('https://checkout.razorpay.com/v1/checkout.js');
    Object.assign(window, { Razorpay: Checkout });
    scripts[0].dispatchEvent(new Event('load'));
    expect(await first).toBe(Checkout);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('reports failure and allows a fresh explicit retry', async () => {
    const { loadOrganizationCheckout } = await import('../features/owner/services/razorpayCheckout');
    const failed = expect(loadOrganizationCheckout()).rejects.toThrow('Unable to load');
    scripts[0].dispatchEvent(new Event('error'));
    await failed;
    expect(scripts).toHaveLength(0);
    const retry = loadOrganizationCheckout();
    Object.assign(window, { Razorpay: Checkout });
    scripts[0].dispatchEvent(new Event('load'));
    expect(await retry).toBe(Checkout);
  });
  it('bounds a stalled download and never claims initialization succeeded', async () => {
    const { loadOrganizationCheckout } = await import('../features/owner/services/razorpayCheckout');
    const failed = expect(loadOrganizationCheckout()).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(15_000);
    await failed;
    expect(scripts).toHaveLength(0);
  });
  it('rejects a loaded script with no SDK constructor', async () => {
    const { loadOrganizationCheckout } = await import('../features/owner/services/razorpayCheckout');
    const failed = expect(loadOrganizationCheckout()).rejects.toThrow('could not be initialized');
    scripts[0].dispatchEvent(new Event('load'));
    await failed;
  });
});
