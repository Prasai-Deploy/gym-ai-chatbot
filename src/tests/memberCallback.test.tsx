// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { screen } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemberCallback } from '../pages/MemberCallback';

let container: HTMLElement;
let root: Root;
const token = 'A'.repeat(43);

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  window.history.replaceState(null, '', '/member-callback#' + token);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('public member callback', () => {
  it('waits for the member to act, submits the token only in the body, and removes it on success', async () => {
    const request = vi.fn().mockResolvedValue({ status: 204 });
    vi.stubGlobal('fetch', request);
    await act(async () => root.render(<MemberCallback />));
    expect(request).not.toHaveBeenCalled();
    await act(async () => screen.getByRole('button', { name: 'Request callback' }).click());
    expect(request).toHaveBeenCalledWith('/api/v1/member-callbacks/request', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ token }), credentials: 'omit', referrerPolicy: 'no-referrer',
    }));
    expect(screen.getByRole('status').textContent).toBe('Your gym received your request.');
    expect(window.location.hash).toBe('');
  });

  it('keeps the request available after a network error and shows an unavailable state for an expired link', async () => {
    const request = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ status: 404 });
    vi.stubGlobal('fetch', request);
    await act(async () => root.render(<MemberCallback />));
    await act(async () => screen.getByRole('button', { name: 'Request callback' }).click());
    expect(screen.getByRole('alert').textContent).toContain('Try again');
    await act(async () => screen.getByRole('button', { name: 'Retry request' }).click());
    expect(screen.getByRole('status').textContent).toContain('Ask your gym for a new link');
  });
});
