import { vi } from 'vitest';

vi.mock('../src/config/env', () => ({ env: {} }));
vi.mock('../src/database/supabase', () => ({ supabase: {}, supabaseAdmin: {}, createUserClient: () => ({}) }));
vi.mock('../src/logger/index', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
