import { beforeEach, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('External requests are forbidden in frontend tests'); }));
});
