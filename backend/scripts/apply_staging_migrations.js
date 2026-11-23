import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

/**
 * Validates that DATABASE_URL strictly points to the authorized STRIVA V2 staging database.
 * Fails closed before any database connection or pool creation is attempted.
 * Never logs or returns raw credentials or connection strings.
 *
 * @param {string | undefined} dbUrl - The database connection URL to validate.
 * @param {string | undefined} stagingRef - Approved non-secret target project reference.
 * @returns {{ host: string, projectRef: string, port: string }} Validated metadata.
 * @throws {Error} Redacted error if URL is missing, malformed, or points to an unauthorized host.
 */
export function validateStagingDatabaseUrl(dbUrl, stagingRef = process.env.STRIVA_STAGING_PROJECT_REF) {
  if (typeof stagingRef !== 'string' || !/^[a-z0-9]{20}$/.test(stagingRef)) {
    throw new Error('FAIL-CLOSED TARGET GUARD: STRIVA_STAGING_PROJECT_REF is missing or invalid.');
  }
  const stagingHost = `db.${stagingRef}.supabase.co`;
  if (!dbUrl || typeof dbUrl !== 'string' || dbUrl.trim() === '') {
    throw new Error('FAIL-CLOSED TARGET GUARD: DATABASE_URL is missing or empty. Staging runner aborted before connecting.');
  }

  let parsed;
  try {
    parsed = new URL(dbUrl);
  } catch {
    throw new Error('FAIL-CLOSED TARGET GUARD: DATABASE_URL is malformed or invalid. Staging runner aborted before connecting.');
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error(
      `FAIL-CLOSED TARGET GUARD: Unauthorized protocol "${parsed.protocol}". Expected "postgresql:" or "postgres:". Staging runner aborted before connecting.`
    );
  }

  if (parsed.search || parsed.hash) {
    throw new Error('FAIL-CLOSED TARGET GUARD: DATABASE_URL query parameters and fragments are forbidden.');
  }

  const hostname = parsed.hostname;

  // Strict exact hostname equality assertion (prevents subdomains, domain suffix attacks, lookalikes)
  if (hostname !== stagingHost) {
    throw new Error(
      `FAIL-CLOSED TARGET GUARD: Unauthorized database host "${hostname}". Expected strictly "${stagingHost}". Staging runner aborted before connecting.`
    );
  }

  // Exact project reference structural assertion: db.<project-ref>.supabase.co
  const parts = hostname.split('.');
  if (
    parts.length !== 4 ||
    parts[0] !== 'db' ||
    parts[1] !== stagingRef ||
    parts[2] !== 'supabase' ||
    parts[3] !== 'co'
  ) {
    throw new Error(
      `FAIL-CLOSED TARGET GUARD: Hostname structure invalid. Project reference must equal "${stagingRef}". Staging runner aborted before connecting.`
    );
  }

  return {
    host: hostname,
    projectRef: stagingRef,
    port: parsed.port || '5432'
  };
}

export const migrations = [
  '008_multi_tenant_saas_foundation.sql',
  'phase_8b_organization_staff_foundation.sql',
  'phase_8d_member_management.sql',
  'phase_8f_trainer_assignments.sql',
  'phase_8h_organization_billing.sql',
  'phase_8i_organization_notifications.sql',
  'phase_8i_1_recipient_read_state.sql',
  'phase_8j_b2b_trinetra.sql',
  '009_ai_memory_and_usage.sql',
  '010_analytics_and_attendance.sql',
  'phase_7b_trial_foundation.sql',
  'phase_9a_rls_recursion_fix.sql',
  'phase_9b_legacy_identity_bridge.sql',
  'phase_10a_nutrition_core_schema.sql',
  'phase_10b_workout_core_schema.sql',
  'phase_11_prelaunch_hardening.sql',
  'phase_12_legacy_routine_hardening.sql',
  'phase_12b_consumer_analytics_persistence.sql',
  'phase_13b_foreign_key_indexes.sql'
];

// Stable 64-bit advisory lock key for STRIVA V2 migration runner (PostgreSQL bigint)
// Acquired inside transaction before reading or mutating migration state.
// Automatically released by PostgreSQL when transaction ends (COMMIT or ROLLBACK).
export const MIGRATION_ADVISORY_LOCK_KEY = '746291048201582';

export async function run() {
  dotenv.config({ path: 'backend/.env' });
  console.log('=== STRIVA V2 STAGING MIGRATION RUNNER ===');

  // Guard 1: Validate target database identity before pool creation or network activity
  console.log('[GUARD] Verifying target database host and project identity...');
  let targetInfo;
  try {
    targetInfo = validateStagingDatabaseUrl(process.env.DATABASE_URL);
    const productionRef = process.env.STRIVA_PRODUCTION_PROJECT_REF;
    if (!productionRef || !/^[a-z0-9]{20}$/.test(productionRef) || productionRef === targetInfo.projectRef) {
      throw new Error('Staging and production project references must be configured and distinct.');
    }
  } catch (guardErr) {
    console.error('FATAL TARGET GUARD ERROR:', guardErr.message);
    process.exit(1);
  }
  console.log(`[GUARD] Target verified: Project "${targetInfo.projectRef}" on host "${targetInfo.host}".`);

  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true }
  });

  let client;
  let hasError = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');

    // Concurrency safeguard: acquire transaction-level advisory lock
    console.log('[LOCK] Acquiring transaction-level migration advisory lock...');
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_ADVISORY_LOCK_KEY]);
    console.log('[LOCK] Migration advisory lock acquired successfully.');

    const existingMigRes = await client.query('SELECT name FROM _migrations');
    const executedMigs = new Set(existingMigRes.rows.map(r => r.name));
    let appliedCount = 0;

    const targetFile = process.argv[2];
    const migrationsToProcess = targetFile
      ? migrations.filter(m => m === targetFile)
      : migrations;

    if (targetFile && migrationsToProcess.length === 0) {
      throw new Error(`Target migration "${targetFile}" is not registered in runner migration list.`);
    }

    if (targetFile) {
      console.log(`[TARGET MODE] Applying strictly specified migration: ${targetFile}`);
    }

    for (const f of migrationsToProcess) {
      if (executedMigs.has(f)) {
        console.log(`[SKIP] Already executed: ${f}`);
        continue;
      }

      console.log(`[APPLYING] ${f}...`);
      const p = path.join('backend/supabase/migrations', f);
      const sql = fs.readFileSync(p, 'utf-8');
      await client.query(sql);

      await client.query('INSERT INTO _migrations (name, run_at) VALUES ($1, NOW())', [f]);
      appliedCount++;
      console.log(`[SUCCESS] ${f}`);
    }

    await client.query('COMMIT');
    console.log(`\n✓ Successfully committed ${appliedCount} migrations to staging database.`);

    // Introspect tables
    const tableRes = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
    console.log(`Total public tables now: ${tableRes.rows.length}`);
    const orgTables = tableRes.rows.map(r => r.table_name).filter(t => t.includes('org') || t.includes('attendance') || t.includes('trainer') || t.includes('subscription'));
    console.log('Verified core tables:', orgTables);

  } catch (err) {
    hasError = true;
    const code = typeof err?.code === 'string' && /^[A-Z0-9]{5}$/.test(err.code) ? err.code : 'UNKNOWN';
    console.error(`FATAL: Migration execution failed (${code}). Check the target and migration history.`);
    try {
      if (client) await client.query('ROLLBACK');
      console.error('Transaction rolled back safely.');
    } catch (rollbackErr) {
      console.error('WARNING: ROLLBACK failed (connection may already be closed):', rollbackErr);
    }
  } finally {
    try {
      client?.release();
      await pool.end();
    } catch (cleanupErr) {
      console.error('Error during database connection cleanup');
    }
    if (hasError) {
      process.exit(1);
    }
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  run();
}
