import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activateDrawerFocus } from '../design-system/components/Drawer';

class FocusTarget {
  children: FocusTarget[] = [];
  inert = false;
  tabIndex = 0;
  isConnected = true;
  disabled = false;

  constructor(private readonly document: FocusDocument) {}

  contains(target: FocusTarget) { return target === this || this.children.includes(target); }
  querySelectorAll() { return this.children; }
  closest() { return null; }
  matches() { return this.disabled; }
  getClientRects() { return [{}]; }
  focus() { this.document.activeElement = this; }
  asElement() { return this as unknown as HTMLElement; }
}

class FocusDocument extends EventTarget {
  body = { style: { overflow: 'auto' } };
  activeElement: FocusTarget | null = null;
}

let documentFixture: FocusDocument;
let cleanups: Array<() => void>;

beforeEach(() => {
  documentFixture = new FocusDocument();
  cleanups = [];
  vi.stubGlobal('document', documentFixture);
  vi.stubGlobal('Node', FocusTarget);
  vi.stubGlobal('getComputedStyle', () => ({ visibility: 'visible' }));
});

afterEach(() => {
  for (const close of cleanups.reverse()) close();
  vi.unstubAllGlobals();
});

function keydown(key: string, shiftKey = false) {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key, shiftKey });
  documentFixture.dispatchEvent(event);
  return event;
}

function openDrawer(trigger: FocusTarget, onClose = vi.fn()) {
  const drawer = new FocusTarget(documentFixture);
  const initial = new FocusTarget(documentFixture);
  const last = new FocusTarget(documentFixture);
  const disabled = new FocusTarget(documentFixture);
  disabled.disabled = true;
  drawer.children = [initial, last, disabled];
  const cleanup = activateDrawerFocus(drawer.asElement(), initial.asElement(), trigger.asElement(), onClose);
  cleanups.push(cleanup);
  return { drawer, initial, last };
}

describe('drawer keyboard focus', () => {
  it('moves focus inside, wraps Tab in both directions and skips disabled controls', () => {
    const { initial, last } = openDrawer(new FocusTarget(documentFixture));
    expect(documentFixture.activeElement).toBe(initial);
    expect(keydown('Tab', true).defaultPrevented).toBe(true);
    expect(documentFixture.activeElement).toBe(last);
    expect(keydown('Tab').defaultPrevented).toBe(true);
    expect(documentFixture.activeElement).toBe(initial);
    expect(keydown('Tab').defaultPrevented).toBe(false);
  });

  it('redirects outside focus and restores the opener and scroll behavior after Escape', () => {
    const trigger = new FocusTarget(documentFixture);
    const outside = new FocusTarget(documentFixture);
    const close = vi.fn(() => cleanups.pop()?.());
    const { drawer, initial } = openDrawer(trigger, close);
    outside.focus();
    const focusin = new Event('focusin');
    Object.defineProperty(focusin, 'target', { value: outside });
    documentFixture.dispatchEvent(focusin);
    expect(documentFixture.activeElement).toBe(initial);
    expect(documentFixture.body.style.overflow).toBe('hidden');
    keydown('Escape');
    expect(close).toHaveBeenCalledOnce();
    expect(drawer.inert).toBe(true);
    expect(documentFixture.activeElement).toBe(trigger);
    expect(documentFixture.body.style.overflow).toBe('auto');
  });

  it('keeps the underlying drawer open and restores its trigger when the top drawer closes', () => {
    const lowerClose = vi.fn();
    const lower = openDrawer(new FocusTarget(documentFixture), lowerClose);
    const upperClose = vi.fn(() => cleanups.pop()?.());
    openDrawer(lower.last, upperClose);
    keydown('Escape');
    expect(upperClose).toHaveBeenCalledOnce();
    expect(lowerClose).not.toHaveBeenCalled();
    expect(documentFixture.activeElement).toBe(lower.last);
    expect(documentFixture.body.style.overflow).toBe('hidden');
  });
});
