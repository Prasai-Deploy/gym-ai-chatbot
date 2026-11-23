import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {
  databaseTransport,
  initializeDatabase,
  pool,
  users,
  exerciseId,
  fixtureAnon,
  fixtureService,
  token,
  fault,
} from '../support/phase16bDatabase';
import { calendarDayWindow } from '../../src/shared/time/calendarDay';
import { calculateWorkoutProgress } from '../../src/modules/progress/services/ProgressAnalyticsService';
const providerContext = vi.hoisted(() => ({ systems: [] as string[] }));

vi.hoisted(() => {
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('STRIVA_PRODUCT_MODE', 'mvp_free');
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:5198');
  vi.stubEnv('SUPABASE_ANON_KEY', 'phase16b-local-anon');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'phase16b-local-service');
  const original = globalThis.fetch;
  vi.stubGlobal('fetch', (input: any, init: any) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.hostname !== '127.0.0.1')
      throw new Error('External network is forbidden in Phase 16B integration tests');
    return original(input, init);
  });
});

vi.mock('../../src/modules/ai/providers/GroqProvider', () => ({
  GroqProvider: class {
    async generateCompletion(messages: any[]) {
      providerContext.systems.push(String(messages.find(message => message.role === 'system')?.content || ''));
      if (!messages.some((message) => message.role === 'tool'))
        return {
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [
              {
                id: 'call_database_profile',
                type: 'function',
                function: { name: 'get_profile', arguments: '{}' },
              },
            ],
          },
          model: 'fixture-provider',
          provider: 'local-fixture',
          finish_reason: 'tool_calls',
          usage: { prompt_tokens: 11, completion_tokens: 3, total_tokens: 14 },
        };
      return {
        message: {
          role: 'assistant',
          content: 'Database coaching response: your saved profile was retrieved.',
        },
        model: 'fixture-provider',
        provider: 'local-fixture',
        finish_reason: 'stop',
        usage: { prompt_tokens: 17, completion_tokens: 5, total_tokens: 22 },
      };
    }
  },
}));

describe.skipIf(!process.env.PHASE16B_DATABASE_URL)(
  'Phase 16B real PostgreSQL → actual Express API → browser',
  () => {
    let app: any, server: any, planId: string, sessionId: string, mealId: string;
    const auth = (req: any, id = users.alice) => req.set('Authorization', 'Bearer ' + token(id));
    beforeAll(async () => {
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('STRIVA_PRODUCT_MODE', 'mvp_free');
      vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:5198');
      vi.stubEnv('SUPABASE_ANON_KEY', fixtureAnon);
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', fixtureService);
      await initializeDatabase();
      const outer = express();
      outer.use(databaseTransport());
      const build = path.resolve(__dirname, '../../../.tmp/phase16b/browser-dist');
      outer.use(express.static(build));
      outer.get('*', (req, res, next) =>
        req.path.startsWith('/api/') ? next() : res.sendFile(path.join(build, 'index.html')),
      );
      // Start the local transport before the production Supabase clients make requests.
      server = outer.listen(5198, '127.0.0.1');
      app = (await import('../../src/app/app')).app;
      outer.use(app);
    }, 30_000);
    afterAll(async () => {
      fault.table = '';
      fault.method = '';
      fault.assistantOnly = false;
      server?.closeAllConnections();
      if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
      await pool.end();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it('provisions fresh profiles without changing UUIDs or overwriting saved data', async () => {
      const first = await auth(request(app).get('/api/v1/identity/me'));
      expect(first.status, JSON.stringify(first.body)).toBe(200);
      expect(first.body.data.profile.id).toBe(users.alice);
      const saved = await auth(request(app).patch('/api/v1/identity/profile/fitness')).send({
        primary_goal: 'Database strength goal',
        calorie_target_kcal: 2000,
        protein_target_g: 100,
        water_target_ml: 2000,
      });
      expect(saved.status).toBe(200);
      const again = await auth(request(app).get('/api/v1/identity/me'));
      expect(again.body.data.fitness.primary_goal).toBe('Database strength goal');
      expect(again.body.data.profile.id).toBe(users.alice);
      const late = randomUUID();
      // Auth trigger provisioning is exercised on both ordinary fixtures above. The repair RPC is idempotent.
      await pool.query('SELECT public.ensure_consumer_profile($1)', [users.alice]);
      expect(
        (await pool.query('SELECT primary_goal FROM public.v2_fitness_profiles WHERE id=$1', [users.alice]))
          .rows[0].primary_goal,
      ).toBe('Database strength goal');
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        // Simulate an Auth user whose historical provisioning trigger never ran; no record is removed.
        await connection.query("SET LOCAL session_replication_role = 'replica'");
        await connection.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [
          late,
          late + '@example.test',
        ]);
        await connection.query('COMMIT');
      } finally {
        connection.release();
      }
      const original = users.alice;
      try {
        users.alice = late;
        const repaired = await auth(request(app).get('/api/v1/identity/me'), late);
        expect(repaired.status, JSON.stringify(repaired.body)).toBe(200);
        expect(repaired.body.data.profile.id).toBe(late);
        expect(repaired.body.data.fitness.id).toBe(late);
      } finally {
        users.alice = original;
      }
    });

    it('creates a genuine library plan, starts a snapshotted session and restores saved sets', async () => {
      const plan = await auth(request(app).post('/api/v1/workouts/plans')).send({
        title: 'Database lifecycle plan',
        schedule: { exercises: [{ exercise_id: exerciseId, target_sets: 2, target_reps: 8 }] },
      });
      expect(plan.status, JSON.stringify(plan.body)).toBe(201);
      planId = plan.body.data.id;
      const start = await auth(request(app).post('/api/v1/workouts/sessions/start')).send({ planId });
      expect(start.status, JSON.stringify(start.body)).toBe(201);
      sessionId = start.body.data.id;
      expect(start.body.data.exercise_snapshot[0].name).toBe('Database Bench Press');
      expect(
        (
          await auth(request(app).post('/api/v1/workouts/sets')).send({
            sessionId,
            exercise_id: randomUUID(),
            set_number: 1,
            reps: 8,
            weight_kg: 40,
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await auth(request(app).post('/api/v1/workouts/sets')).send({
            sessionId,
            exercise_id: exerciseId,
            set_number: 3,
            reps: 8,
            weight_kg: 40,
          })
        ).status,
      ).toBe(409);
      const premature = await auth(request(app).post(`/api/v1/workouts/sessions/${sessionId}/complete`)).send(
        {},
      );
      expect(premature.status).toBe(409);
      for (const number of [1, 2]) {
        const set = await auth(request(app).post('/api/v1/workouts/sets')).send({
          sessionId,
          exercise_id: exerciseId,
          set_number: number,
          reps: 8,
          weight_kg: 40,
        });
        expect(set.status, JSON.stringify(set.body)).toBe(201);
      }
      const detail = await auth(request(app).get('/api/v1/workouts/sessions/' + sessionId));
      expect(detail.body.data.sets).toHaveLength(2);
      expect(detail.body.data.sets[0].exercise_id).toBe(exerciseId);
      expect(
        (await auth(request(app).post(`/api/v1/workouts/sessions/${sessionId}/complete`)).send({})).status,
      ).toBe(200);
      const history = await auth(request(app).get('/api/v1/workouts/history'));
      expect(history.body.data.find((row: any) => row.id === sessionId).state).toBe('completed');
      expect(
        (await auth(request(app).post(`/api/v1/workouts/sessions/${sessionId}/complete`)).send({})).status,
      ).toBe(200);
    });

    it('keeps historical exercises immutable and denies cross-user reads and writes', async () => {
      await auth(request(app).patch('/api/v1/workouts/plans/' + planId)).send({ title: 'Renamed plan' });
      const detail = await auth(request(app).get('/api/v1/workouts/sessions/' + sessionId));
      expect(detail.body.data.title).toBe('Database lifecycle plan');
      expect((await auth(request(app).get('/api/v1/workouts/sessions/' + sessionId), users.bob)).status).toBe(
        403,
      );
      expect(
        (
          await auth(request(app).post('/api/v1/workouts/sets'), users.bob).send({
            sessionId,
            exercise_id: exerciseId,
            reps: 3,
            weight_kg: 10,
          })
        ).status,
      ).toBe(403);
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        await connection.query('SET LOCAL ROLE authenticated');
        await connection.query("SELECT set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: users.bob }),
        ]);
        expect(
          (await connection.query('SELECT * FROM public.v2_workout_sessions WHERE id=$1', [sessionId])).rows,
        ).toHaveLength(0);
        expect(
          (await connection.query('SELECT * FROM public.exercise_sets WHERE session_id=$1', [sessionId]))
            .rows,
        ).toHaveLength(0);
      } finally {
        await connection.query('ROLLBACK');
        connection.release();
      }
    });

    it('serializes concurrent set retries without duplicates or lost values', async () => {
      const owner = randomUUID();
      await pool.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [owner, owner + '@example.test']);
      const session = (
        await pool.query(
          'INSERT INTO public.v2_workout_sessions(user_id,exercise_snapshot) VALUES($1,$2) RETURNING id',
          [
            owner,
            JSON.stringify([
              { exercise_id: exerciseId, name: 'Database Bench Press', target_sets: 1, target_reps: 5 },
            ]),
          ],
        )
      ).rows[0].id;
      await Promise.all(
        Array.from({ length: 20 }, () =>
          pool.query('SELECT * FROM public.log_consumer_workout_set($1,$2,$3,1,5,20,NULL)', [
            owner,
            session,
            exerciseId,
          ]),
        ),
      );
      expect(
        Number(
          (await pool.query('SELECT count(*) FROM public.exercise_sets WHERE session_id=$1', [session]))
            .rows[0].count,
        ),
      ).toBe(1);
      await expect(
        pool.query('SELECT * FROM public.log_consumer_workout_set($1,$2,$3,1,6,20,NULL)', [
          owner,
          session,
          exerciseId,
        ]),
      ).rejects.toThrow('different values');
      await pool.query('SELECT * FROM public.complete_consumer_workout($1,$2)', [owner, session]);
      await expect(
        pool.query('SELECT * FROM public.log_consumer_workout_set($1,$2,$3,1,5,20,NULL)', [
          owner,
          session,
          exerciseId,
        ]),
      ).rejects.toThrow('closed');
    });

    it('paginates older persisted history without leaking another consumer or accepting invalid offsets', async () => {
      await pool.query(
        "INSERT INTO public.v2_workout_sessions(user_id,title,state,completed_at) SELECT $1, 'Older workout ' || n, 'completed', now() FROM generate_series(1,22) n",
        [users.bob],
      );
      const first = await auth(
        request(app).get('/api/v1/workouts/history').query({ limit: 20, offset: 0 }),
        users.bob,
      );
      const second = await auth(
        request(app).get('/api/v1/workouts/history').query({ limit: 20, offset: 20 }),
        users.bob,
      );
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(first.body.data).toHaveLength(20);
      expect(second.body.data).toHaveLength(2);
      expect(new Set([...first.body.data, ...second.body.data].map((row: any) => row.id)).size).toBe(22);
      expect([...first.body.data, ...second.body.data].every((row: any) => row.user_id === users.bob)).toBe(
        true,
      );
      expect((await auth(request(app).get('/api/v1/workouts/history').query({ offset: -1 }))).status).toBe(
        400,
      );
    });

    it('consumes an atomic shared quota under concurrency, isolates users and rejects browser invocation', async () => {
      const owner = randomUUID();
      await pool.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [owner, owner + '@example.test']);
      const results = await Promise.all(
        Array.from({ length: 125 }, () =>
          pool.query('SELECT * FROM public.consume_consumer_ai_quota($1)', [owner]),
        ),
      );
      expect(results.filter((result) => result.rows[0].allowed)).toHaveLength(100);
      expect(
        (await pool.query('SELECT consumed FROM public.ai_consumer_quotas WHERE user_id=$1', [owner])).rows[0]
          .consumed,
      ).toBe(100);
      expect(
        (await pool.query('SELECT * FROM public.consume_consumer_ai_quota($1)', [users.bob])).rows[0].allowed,
      ).toBe(true);
      const caller = await pool.connect();
      try {
        await caller.query('BEGIN');
        await caller.query('SET LOCAL ROLE authenticated');
        await expect(
          caller.query('SELECT * FROM public.consume_consumer_ai_quota($1)', [owner]),
        ).rejects.toThrow('permission denied');
      } finally {
        await caller.query('ROLLBACK');
        caller.release();
      }
      await pool.query(
        "UPDATE public.ai_consumer_quotas SET resets_at=now()-interval '1 second' WHERE user_id=$1",
        [owner],
      );
      expect(
        (await pool.query('SELECT * FROM public.consume_consumer_ai_quota($1)', [owner])).rows[0].remaining,
      ).toBe(99);
    });

    it('persists conversation messages, context tools and provider-reported usage before stream completion', async () => {
      const chat = await auth(request(app).post('/api/v1/ai/chat')).send({
        message: 'Review my training profile',
      });
      expect(chat.status, JSON.stringify(chat.body)).toBe(200);
      const id = chat.body.data.conversationId;
      expect(chat.body.data.totalTokens).toBe(36);
      const history = await auth(request(app).get(`/api/v1/ai/conversations/${id}/messages`));
      expect(history.body.data.map((message: any) => message.role)).toEqual(['user', 'assistant']);
      expect(history.body.data[1].content).toContain('Database coaching response');
      expect(history.body.data[1].created_at).toBeTruthy();
      expect(
        (await auth(request(app).get(`/api/v1/ai/conversations/${id}/messages`), users.bob)).status,
      ).toBe(404);
      const usage = (await pool.query('SELECT * FROM public.ai_usage_analytics WHERE session_id=$1', [id]))
        .rows[0];
      expect([usage.prompt_tokens, usage.completion_tokens, usage.total_tokens]).toEqual([28, 8, 36]);
      expect(usage.tools_called).toContain('get_profile');
      expect(providerContext.systems.at(-1)).toContain('Database strength goal');
      expect(providerContext.systems.at(-1)).toContain('Unit preference: metric');
      const audit = (
        await pool.query('SELECT status FROM public.ai_tool_executions WHERE conversation_id=$1', [id])
      ).rows;
      expect(audit).toContainEqual({ status: 'SUCCESS' });
      const toolData = (await pool.query('SELECT output_payload FROM public.ai_tool_executions WHERE conversation_id=$1', [id])).rows[0].output_payload;
      expect(toolData.data.preferences.unit_system).toBe('metric');
      fault.table = 'ai_messages';
      fault.method = 'POST';
      fault.assistantOnly = true;
      const failed = await auth(request(app).post('/api/v1/ai/chat')).send({
        message: 'Review my training profile',
        stream: true,
      });
      fault.table = '';
      fault.assistantOnly = false;
      expect(failed.text).toContain('event: error');
      expect(failed.text).not.toContain('event: done');
    });

    it('returns explicit errors for conversation creation, history and user-message writes', async () => {
      for (const table of ['ai_conversations', 'ai_messages']) {
        fault.table = table;
        fault.method = 'POST';
        const result = await auth(request(app).post('/api/v1/ai/chat')).send({
          message: 'Review my training profile',
        });
        expect(result.status).toBe(500);
      }
      fault.table = 'ai_messages';
      fault.method = 'GET';
      const existing = (
        await pool.query('SELECT id FROM public.ai_conversations WHERE user_id=$1 LIMIT 1', [users.alice])
      ).rows[0].id;
      expect(
        (
          await auth(request(app).post('/api/v1/ai/chat')).send({
            message: 'Continue',
            conversationId: existing,
          })
        ).status,
      ).toBe(500);
      fault.table = '';
      fault.method = '';
      fault.table = 'ai_usage_analytics';
      fault.method = 'POST';
      const accounting = await auth(request(app).post('/api/v1/ai/chat')).send({
        message: 'Review my training profile',
      });
      expect(accounting.status).toBe(503);
      expect(accounting.body.error.message).toContain('usage accounting');
      fault.table = 'ai_tool_executions';
      const auditFailure = await auth(request(app).post('/api/v1/ai/chat')).send({
        message: 'Review my training profile',
      });
      expect(auditFailure.status).toBe(503);
      expect(auditFailure.body.error.message).toContain('execution record could not be saved');
      fault.table = '';
      fault.method = '';
    });

    it('returns a clear API quota error without a provider call after the durable allowance is exhausted', async () => {
      await pool.query('UPDATE public.ai_consumer_quotas SET consumed=100 WHERE user_id=$1', [users.bob]);
      const before = Number(
        (await pool.query('SELECT count(*) FROM public.ai_usage_analytics WHERE user_id=$1', [users.bob]))
          .rows[0].count,
      );
      fault.table = 'rpc:consume_consumer_ai_quota';
      const unavailable = await auth(request(app).post('/api/v1/ai/chat'), users.bob).send({
        message: 'Review my training profile',
      });
      expect(unavailable.status).toBe(500);
      expect(unavailable.body.error.message).toContain('Unable to check AI allowance');
      fault.table = '';
      const result = await auth(request(app).post('/api/v1/ai/chat'), users.bob).send({
        message: 'Review my training profile',
      });
      expect(result.status).toBe(429);
      expect(result.body.error.message).toContain('Daily AI limit reached');
      expect(
        Number(
          (await pool.query('SELECT count(*) FROM public.ai_usage_analytics WHERE user_id=$1', [users.bob]))
            .rows[0].count,
        ),
      ).toBe(before);
    });

    it('filters water by local calendar boundaries, distinguishes missing telemetry, and persists meal edits', async () => {
      const date = '2026-11-10';
      const window = calendarDayWindow(date, 'Asia/Kolkata');
      for (const [time, amount] of [
        [new Date(Date.parse(window.start) - 1).toISOString(), 1000],
        [window.start, 250],
        [new Date(Date.parse(window.end) - 1).toISOString(), 500],
        [window.end, 2000],
      ]) {
        await pool.query('INSERT INTO public.water_logs(profile_id,amount_ml,created_at) VALUES($1,$2,$3)', [
          users.alice,
          amount,
          time,
        ]);
      }
      const meal = await auth(request(app).post('/api/v1/nutrition/meals')).send({
        date,
        food_name: 'Persisted oats',
        calories: 200,
        protein_g: 10,
      });
      expect(meal.status).toBe(201);
      mealId = meal.body.data.id;
      expect(
        (await auth(request(app).patch('/api/v1/nutrition/meals/' + mealId)).send({ calories: 300 })).status,
      ).toBe(200);
      const summary = await auth(
        request(app).get('/api/v1/nutrition/daily').query({ date, timezone: 'Asia/Kolkata' }),
      );
      expect(summary.body.data.totalWaterMl).toBe(750);
      expect(summary.body.data.totalCalories).toBe(300);
      expect(summary.body.data.targetProgress).toBe(13);
      fault.table = 'water_logs';
      fault.method = 'GET';
      const unavailable = await auth(request(app).get('/api/v1/nutrition/daily').query({ date }));
      expect(unavailable.body.data.totalWaterMl).toBeNull();
      expect(unavailable.body.data.hydrationAvailable).toBe(false);
      fault.table = '';
      fault.method = '';
      expect(
        (
          await auth(request(app).patch('/api/v1/nutrition/meals/' + mealId), users.bob).send({
            calories: 999,
          })
        ).status,
      ).toBe(404);
      const spring = calendarDayWindow('2026-03-08', 'America/New_York'),
        fall = calendarDayWindow('2026-11-01', 'America/New_York');
      expect(Date.parse(spring.end) - Date.parse(spring.start)).toBe(23 * 3_600_000);
      expect(Date.parse(fall.end) - Date.parse(fall.start)).toBe(25 * 3_600_000);
    });

    it('calculates weekly frequency, volume and streaks from real completed records', async () => {
      const response = await auth(request(app).get('/api/v1/progress/statistics'));
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(response.body.data.lifetime_volume_kg).toBe(640);
      expect(response.body.data.workout_count).toBe(1);
      expect(response.body.data.weekly_series).toHaveLength(7);
      expect(response.body.data.weekly_series.reduce((sum: number, day: any) => sum + day.volume_kg, 0)).toBe(
        640,
      );
      const computed = calculateWorkoutProgress(
        [
          {
            state: 'completed',
            started_at: '2026-11-09T10:00Z',
            completed_at: '2026-11-09T10:30Z',
            exercise_sets: [{ status: 'completed', weight_kg: 20, reps: 5 }],
          },
          {
            state: 'completed',
            started_at: '2026-11-09T11:00Z',
            completed_at: '2026-11-09T11:30Z',
            exercise_sets: [],
          },
          {
            state: 'completed',
            started_at: '2026-11-10T10:00Z',
            completed_at: '2026-11-10T10:30Z',
            exercise_sets: [{ status: 'skipped', weight_kg: 999, reps: 10 }],
          },
        ],
        'UTC',
        new Date('2026-11-10T23:00Z'),
      );
      expect(computed.current_streak).toBe(2);
      expect(computed.lifetime_volume_kg).toBe(100);
      expect(computed.weekly_workout_count).toBe(3);
    });

    it.skipIf(process.env.PHASE16B_BROWSER !== '1')(
      'runs a real browser lifecycle against this PostgreSQL-backed API',
      async () => {
        const root = path.resolve(__dirname, '../../..');
        // Existing consumers can have pre-snapshot open sessions. Preserve them while allowing the new workflow.
        const old = (
          await pool.query(
            "INSERT INTO public.v2_workout_sessions(user_id,title,state) VALUES($1,'Imported historical open session','started') RETURNING id",
            [users.alice],
          )
        ).rows[0].id;
        await pool.query(
          "INSERT INTO public.exercise_sets(session_id,exercise_id,reps,weight_kg,status) VALUES($1,$2,5,10,'completed')",
          [old, exerciseId],
        );
        const output = path.join(root, 'docs/reports/phase16b-evidence/browser-tests.txt');
        const logs: string[] = [];
        const child = spawn(
          process.execPath,
          [
            path.join(__dirname, 'phase16b_core.browser.mjs'),
            'C:/Program Files/Google/Chrome/Application/chrome.exe',
            path.join(root, '.tmp/phase16b/chrome-' + randomUUID()),
            path.dirname(output),
          ],
          { windowsHide: true },
        );
        child.stdout.on('data', (chunk) => logs.push(String(chunk)));
        child.stderr.on('data', (chunk) => logs.push(String(chunk)));
        const code = await new Promise((resolve) => child.once('exit', resolve));
        await mkdir(path.dirname(output), { recursive: true });
        await writeFile(output, logs.join(''));
        expect(code, logs.join('')).toBe(0);
        expect(
          (await pool.query('SELECT state FROM public.v2_workout_sessions WHERE id=$1', [old])).rows[0].state,
        ).toBe('abandoned');
        expect(
          Number(
            (await pool.query('SELECT count(*) FROM public.exercise_sets WHERE session_id=$1', [old])).rows[0]
              .count,
          ),
        ).toBe(1);
      },
      180_000,
    );
  },
);
