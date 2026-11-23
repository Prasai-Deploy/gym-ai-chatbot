import { Pool, types } from 'pg';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { randomUUID } from 'node:crypto';

types.setTypeParser(1700, Number);
const target = process.env.PHASE16B_DATABASE_URL;
if (target) {
  const url = new URL(target);
  if (url.hostname !== '127.0.0.1' || url.port !== '55416' || url.pathname !== '/postgres' || url.search) {
    throw new Error(
      'Phase 16B tests require the isolated workspace PostgreSQL cluster on 127.0.0.1:55416/postgres',
    );
  }
}
export const pool = new Pool({ connectionString: target, max: 16 });
export const users = { alice: randomUUID(), bob: randomUUID() };
export const exerciseId = 'b7a5e940-5582-47b3-b87b-1ad4b07c6a21';
export const fixtureAnon = 'phase16b-local-anon';
export const fixtureService = 'phase16b-local-service';
export const fault = { table: '', method: '', assistantOnly: false };
export const token = (id = users.alice) => {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode({ sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.local-fixture`;
};

export async function initializeDatabase() {
  const present = await pool.query(
    "SELECT to_regclass('public.phase16b_test_marker') AS marker, to_regclass('public.profiles') AS profiles",
  );
  if (present.rows[0].marker) {
    await pool.query(
      await readFile(path.resolve(__dirname, '../../supabase/migrations/phase_16b_core_mvp.sql'), 'utf8'),
    );
    await seedUsers();
    return;
  }
  if (present.rows[0].profiles) throw new Error('Refusing to initialize an existing application database');
  await pool.query(`
    CREATE TABLE public.phase16b_test_marker (id boolean PRIMARY KEY DEFAULT true);
    INSERT INTO public.phase16b_test_marker VALUES (true);
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}', raw_app_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE TABLE public.organizations(id uuid PRIMARY KEY, owner_id uuid);
    CREATE TABLE public.organization_members(organization_id uuid, user_id uuid, status text DEFAULT 'active');
    CREATE FUNCTION public.is_org_member(org uuid) RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id = org AND user_id = auth.uid() AND status = 'active') $$;
    CREATE TABLE public.exercises(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
  `);
  const migrations = path.resolve(__dirname, '../../supabase/migrations');
  for (const name of [
    'phase_4a_identity_bridge.sql',
    'phase_4f_ai_runtime.sql',
    'phase_10a_nutrition_core_schema.sql',
    'phase_10b_workout_core_schema.sql',
  ]) {
    await pool.query(await readFile(path.join(migrations, name), 'utf8'));
  }
  await pool.query(`
    ALTER TABLE public.ai_conversations ADD COLUMN organization_id uuid, ADD COLUMN scope text DEFAULT 'consumer';
    CREATE TABLE public.water_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), profile_id uuid REFERENCES public.profiles(id), amount_ml integer CHECK(amount_ml > 0), created_at timestamptz DEFAULT now());
    ALTER TABLE public.water_logs ENABLE ROW LEVEL SECURITY;
    CREATE POLICY water_owner ON public.water_logs TO authenticated USING(profile_id = auth.uid()) WITH CHECK(profile_id = auth.uid());
    ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
    CREATE POLICY exercise_catalog ON public.exercises FOR SELECT TO authenticated USING(true);
    CREATE TABLE public.ai_usage_analytics(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, organization_id uuid, agent_id text, session_id text, provider text, model text,
      request_timestamp timestamptz, duration_ms integer, prompt_tokens integer, completion_tokens integer, total_tokens integer,
      tool_calls_count integer, tools_called jsonb, success boolean, error_category text, created_at timestamptz DEFAULT now());
    ALTER TABLE public.ai_usage_analytics ENABLE ROW LEVEL SECURITY;
    CREATE POLICY usage_owner ON public.ai_usage_analytics FOR SELECT TO authenticated USING(user_id = auth.uid() AND organization_id IS NULL);
    CREATE TABLE public.ai_agent_memories(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, organization_id uuid, agent_id text, memory_key text, memory_value text,
      expires_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE(user_id, organization_id, agent_id, memory_key));
    CREATE TABLE public.user_goals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, status text, goal_type text, target_value numeric);
    CREATE TABLE public.recovery_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, date date, created_at timestamptz DEFAULT now());
    CREATE TABLE public.progress_statistics(user_id uuid PRIMARY KEY, workout_count integer, lifetime_volume_kg numeric, total_training_time_seconds integer,
      current_streak integer, longest_streak integer, last_workout_date timestamptz);
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role, authenticated, anon;
  `);
  await pool.query(await readFile(path.join(migrations, 'phase_16b_core_mvp.sql'), 'utf8'));
  await seedUsers();
  await pool.query('INSERT INTO public.exercises(id,name) VALUES($1,$2)', [
    exerciseId,
    'Database Bench Press',
  ]);
}

async function seedUsers() {
  for (const [name, id] of Object.entries(users)) {
    await pool.query(
      'INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING',
      [id, `${id}@phase16b.example.test`, { full_name: `Phase 16B ${name}` }],
    );
  }
}

const identifier = (value: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('Unsupported test SQL identifier');
  return '"' + value + '"';
};

/** Local test transport only: genuine SQL data behind the production Supabase HTTP client.
 * This is a limited PostgREST compatibility adapter, not a replacement for deployed PostgREST validation.
 */
export function databaseTransport() {
  const router = express.Router();
  router.use(express.json());
  const readIdentity = (authorization?: string) => {
    const bearer = authorization?.replace(/^Bearer /i, '');
    const id = Object.values(users).find(
      (value) => token(value) === bearer || bearer?.split('.')[1] === token(value).split('.')[1],
    );
    // Accept only these fixture subjects, with the explicit fixture signature.
    if (!bearer?.endsWith('.local-fixture')) return undefined;
    try {
      const sub = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()).sub;
      return Object.values(users).includes(sub) ? sub : undefined;
    } catch {
      return undefined;
    }
  };
  const authUser = (id: string) => ({
    id,
    email: id === users.bob ? 'bob@phase16b.example.test' : 'alice@phase16b.example.test',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: { full_name: 'Phase 16B Athlete' },
  });
  router.get('/auth/v1/user', (req, res) => {
    const id = readIdentity(req.headers.authorization);
    return id ? res.json(authUser(id)) : res.status(401).json({ message: 'Invalid fixture identity' });
  });
  router.post('/auth/v1/token', (req, res) => {
    const id = req.body.email?.startsWith('bob') ? users.bob : users.alice;
    res.json({
      access_token: token(id),
      refresh_token: 'local-refresh',
      expires_in: 3600,
      token_type: 'bearer',
      user: authUser(id),
    });
  });
  router.post('/auth/v1/logout', (_req, res) => {
    res.status(204).end();
  });
  router.all('/rest/v1/:table', async (req, res) => {
    const table = req.params.table;
    if (
      fault.table === table &&
      (!fault.method || fault.method === req.method) &&
      (!fault.assistantOnly || req.body.role === 'assistant')
    ) {
      return res.status(400).json({ code: 'XX000', message: 'Injected database persistence failure' });
    }
    const connection = await pool.connect();
    try {
      await connection.query('BEGIN');
      const service = req.headers.authorization === 'Bearer ' + fixtureService;
      const id = readIdentity(req.headers.authorization);
      await connection.query('SET LOCAL ROLE ' + (service ? 'service_role' : id ? 'authenticated' : 'anon'));
      await connection.query("SELECT set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: id }),
      ]);
      const values: unknown[] = [];
      const parameter = (value: unknown) => {
        values.push(value);
        return '$' + values.length;
      };
      const clauses: string[] = [];
      for (const [key, value] of new URL(req.originalUrl, 'http://127.0.0.1').searchParams) {
        if (['select', 'order', 'limit', 'offset', 'on_conflict', 'or'].includes(key)) continue;
        const [operator, ...rest] = String(value).split('.');
        const operand = rest.join('.');
        const column = identifier(key);
        if (operator === 'is' && operand === 'null') clauses.push(column + ' IS NULL');
        else if (operator === 'in')
          clauses.push(column + ' = ANY(' + parameter(operand.slice(1, -1).split(',')) + ')');
        else if (['eq', 'gte', 'lt', 'lte', 'gt', 'ilike'].includes(operator))
          clauses.push(
            column +
              ' ' +
              { eq: '=', gte: '>=', lt: '<', lte: '<=', gt: '>', ilike: 'ILIKE' }[operator] +
              ' ' +
              parameter(operand),
          );
        else throw new Error('Unsupported test filter');
      }
      if (req.query.or) {
        const branches = String(req.query.or)
          .replace(/^\(|\)$/g, '')
          .split(',')
          .map((filter) => {
            const [key, operator, value] = filter.split('.');
            return operator === 'is' && value === 'null'
              ? identifier(key) + ' IS NULL'
              : identifier(key) + ' = ' + parameter(value);
          });
        clauses.push('(' + branches.join(' OR ') + ')');
      }
      const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
      let sql: string;
      if (req.method === 'GET' || req.method === 'HEAD') {
        const selected = String(req.query.select || '*');
        const columns =
          selected === '*' || selected.includes('(') ? 't.*' : selected.split(',').map(identifier).join(',');
        sql =
          'SELECT ' +
          columns +
          (selected.includes('exercise_sets(')
            ? ", (SELECT coalesce(jsonb_agg(to_jsonb(s)), '[]') FROM public.exercise_sets s WHERE s.session_id=t.id) AS exercise_sets"
            : '') +
          ' FROM public.' +
          identifier(table) +
          ' t' +
          where;
        if (req.query.order)
          sql +=
            ' ORDER BY ' +
            String(req.query.order)
              .split(',')
              .map((order) => {
                const [column, direction] = order.split('.');
                return identifier(column) + (direction === 'desc' ? ' DESC' : ' ASC');
              })
              .join(',');
        const range = req.headers.range?.split('-').map(Number);
        const offset = Number(req.query.offset ?? range?.[0] ?? 0),
          limit = Number(req.query.limit ?? (range ? range[1] - range[0] + 1 : 1000));
        sql += ' LIMIT ' + parameter(limit) + ' OFFSET ' + parameter(offset);
      } else if (req.method === 'POST') {
        const body = req.body;
        const keys = Object.keys(body);
        sql =
          'INSERT INTO public.' +
          identifier(table) +
          ' (' +
          keys.map(identifier).join(',') +
          ') VALUES (' +
          keys
            .map((key) =>
              parameter(
                typeof body[key] === 'object' && body[key] !== null ? JSON.stringify(body[key]) : body[key],
              ),
            )
            .join(',') +
          ')';
        if (String(req.headers.prefer).includes('resolution=merge-duplicates')) {
          const conflict = String(req.query.on_conflict || 'id').split(',');
          sql +=
            ' ON CONFLICT (' +
            conflict.map(identifier).join(',') +
            ') DO UPDATE SET ' +
            keys
              .filter((key) => !conflict.includes(key))
              .map((key) => identifier(key) + '=EXCLUDED.' + identifier(key))
              .join(',');
        }
        sql += ' RETURNING *';
      } else if (req.method === 'PATCH') {
        sql =
          'UPDATE public.' +
          identifier(table) +
          ' SET ' +
          Object.keys(req.body)
            .map(
              (key) =>
                identifier(key) +
                '=' +
                parameter(
                  typeof req.body[key] === 'object' && req.body[key] !== null
                    ? JSON.stringify(req.body[key])
                    : req.body[key],
                ),
            )
            .join(',') +
          where +
          ' RETURNING *';
      } else throw new Error('Unsupported test method');
      const result = await connection.query(sql, values);
      await connection.query('COMMIT');
      if (req.headers.accept?.includes('vnd.pgrst.object+json')) {
        if (result.rows.length !== 1)
          return res.status(406).json({
            code: 'PGRST116',
            details: 'The result contains ' + result.rows.length + ' rows',
            message: 'No single row',
          });
        return res.json(result.rows[0]);
      }
      return res.json(result.rows);
    } catch (error: any) {
      await connection.query('ROLLBACK');
      return res
        .status(error.code === '42501' ? 403 : 400)
        .json({ code: error.code || 'XX000', message: error.message });
    } finally {
      connection.release();
    }
  });
  router.post('/rest/v1/rpc/:name', async (req, res) => {
    if (fault.table === 'rpc:' + req.params.name)
      return res.status(400).json({ code: 'XX000', message: 'Injected RPC failure' });
    const connection = await pool.connect();
    try {
      await connection.query('BEGIN');
      await connection.query(
        'SET LOCAL ROLE ' +
          (req.headers.authorization === 'Bearer ' + fixtureService ? 'service_role' : 'authenticated'),
      );
      const entries = Object.entries(req.body);
      const result = await connection.query(
        'SELECT * FROM public.' +
          identifier(req.params.name) +
          '(' +
          entries.map(([key], index) => identifier(key) + ' => $' + (index + 1)).join(',') +
          ')',
        entries.map(([, value]) => value),
      );
      await connection.query('COMMIT');
      return res.json(result.rows);
    } catch (error: any) {
      await connection.query('ROLLBACK');
      return res
        .status(error.code === '42501' ? 403 : 400)
        .json({ code: error.code || 'XX000', message: error.message });
    } finally {
      connection.release();
    }
  });
  return router;
}
