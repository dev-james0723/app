#!/usr/bin/env node

/**
 * Static release-candidate schema audit.
 *
 * This deliberately compares the candidate migration chain with the checked-in
 * bootstrap snapshot. It does not connect to Supabase and must never be read as
 * production metadata or a migration authorization.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(new URL('../..', import.meta.url).pathname);
const migrationsDir = path.join(root, 'app/supabase/migrations');
const schemaPath = path.join(root, 'app/supabase/schema.sql');
const artifactPath = path.join(root, 'artifacts/garden-v3/schema-compatibility-review.json');

const migrationOrder = [
  '20260908061801_garden_adventure_world.sql',
  '20260908162400_habit_timer_completion.sql',
  '20260908162500_task_lineage.sql',
  '20260908162634_garden_living_pond.sql',
  '20260908172055_garden_pond_buddy.sql',
];

const prerequisiteOrder = [
  '20260418_habits_rebuild.sql',
  '20260527090000_habits_secretary_system.sql',
];

const snapshotChecks = [
  {
    object: 'public.profiles',
    requiredColumns: ['id', 'timezone'],
    expectedSource: 'app/supabase/schema.sql',
    note: 'Base account profile. The adventure migration adds its own Buddy identity columns.',
  },
  {
    object: 'public.tasks',
    requiredColumns: ['id', 'user_id', 'title', 'status', 'project_id', 'completed_at'],
    expectedSource: 'app/supabase/schema.sql',
    note: 'Task lineage trigger and pond receipts use this existing source table.',
  },
  {
    object: 'public.grateful_things',
    requiredColumns: ['id', 'user_id', 'content', 'entry_date', 'photo_url', 'thumbnail_url'],
    expectedSource: 'app/supabase/schema.sql',
    note: 'Gratitude receipt trigger and claim path require these source columns.',
  },
  {
    object: 'public.notification_preferences',
    requiredColumns: ['user_id', 'daily_summary'],
    expectedSource: 'app/supabase/schema.sql',
    note: 'Adventure and Buddy invitation defaults read daily_summary.',
  },
  {
    object: 'public.habits',
    requiredColumns: ['id', 'user_id', 'type', 'target_value', 'frequency', 'is_active', 'archived_at'],
    expectedSource: 'app/supabase/migrations/20260418_habits_rebuild.sql',
    note: 'Canonical Habits rebuild is required; schema.sql still has the legacy table shape.',
  },
  {
    object: 'public.habit_completions',
    requiredColumns: ['id', 'user_id', 'habit_id', 'completion_date', 'status', 'value', 'completed_at'],
    expectedSource: 'app/supabase/migrations/20260418_habits_rebuild.sql',
    note: 'The snapshot has a similarly named table but omits the canonical habit FK.',
  },
  {
    object: 'public.routines',
    requiredColumns: ['id', 'user_id', 'time_of_day', 'is_active', 'archived_at'],
    expectedSource: 'app/supabase/migrations/20260418_habits_rebuild.sql',
    note: 'Canonical routine shape is created by the rebuild; schema.sql exposes the legacy shape.',
  },
  {
    object: 'public.routine_steps',
    requiredColumns: ['id', 'user_id', 'routine_id', 'position', 'title'],
    expectedSource: 'app/supabase/migrations/20260418_habits_rebuild.sql',
    note: 'Timer completion checks ownership and ordered positions.',
  },
  {
    object: 'public.routine_completions',
    requiredColumns: ['id', 'user_id', 'routine_id', 'completion_date', 'completed_step_ids'],
    expectedSource: 'app/supabase/migrations/20260418_habits_rebuild.sql',
    note: 'Timer completion writes an idempotent routine completion row.',
  },
  {
    object: 'public.timer_sessions',
    requiredColumns: ['id', 'user_id', 'habit_id', 'routine_id', 'routine_step_id', 'status', 'started_at'],
    expectedSource: 'app/supabase/migrations/20260527090000_habits_secretary_system.sql',
    note: 'Timer RPC locks this session and marks it complete atomically.',
  },
];

const candidateRequirements = [
  { object: 'auth.users', source: 'Supabase Auth', kind: 'external', note: 'All account foreign keys depend on the managed Auth schema.' },
  { object: 'storage.objects', source: 'Supabase Storage', kind: 'external', note: 'Not used by the five-migration release order; verify separately for pet/photo work.' },
];

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function tableBlock(sql, table) {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = sql.match(new RegExp(`CREATE\\s+TABLE(?:\\s+IF\\s+NOT\\s+EXISTS)?\\s+(?:public\\.)?${escaped}\\s*\\(([\\s\\S]*?)\\n\\);`, 'i'));
  return match?.[1] ?? null;
}

function columnNames(block) {
  if (!block) return [];
  return [...block.matchAll(/^\s*([a-z_][a-z0-9_]*)\s+/gim)].map((match) => match[1]);
}

function tableName(object) {
  return object.includes('.') ? object.split('.').at(-1) : object;
}

const [schemaSql, ...loadedSql] = await Promise.all([
  fs.readFile(schemaPath, 'utf8'),
  ...migrationOrder.map((name) => fs.readFile(path.join(migrationsDir, name), 'utf8')),
  ...prerequisiteOrder.map((name) => fs.readFile(path.join(migrationsDir, name), 'utf8')),
]);
const migrationSqls = loadedSql.slice(0, migrationOrder.length);
const prerequisiteSqls = loadedSql.slice(migrationOrder.length);

const migrations = migrationOrder.map((name, index) => ({
  position: index + 1,
  file: `app/supabase/migrations/${name}`,
  sha256: sha256(migrationSqls[index]),
  hasBegin: /^\s*begin\s*;/im.test(migrationSqls[index]),
  creates: [...migrationSqls[index].matchAll(/CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:public\.)?([a-z_][a-z0-9_]*)/gi)].map((match) => match[1]),
}));

const snapshotResults = snapshotChecks.map((check) => {
  const table = tableName(check.object);
  const block = tableBlock(schemaSql, table);
  const presentColumns = columnNames(block);
  const missingColumns = check.requiredColumns.filter((column) => !presentColumns.includes(column));
  const snapshotNameMismatch = table === 'habits' && schemaSql.includes('CREATE TABLE IF NOT EXISTS public.habits_new')
    ? 'canonical table is represented as public.habits_new in schema.sql; public.habits is the legacy shape'
    : table === 'routines' && schemaSql.includes('CREATE TABLE IF NOT EXISTS public.routines_new')
      ? 'canonical table is represented as public.routines_new in schema.sql; public.routines is the legacy shape'
      : null;
  const status = !block ? 'missing' : missingColumns.length || snapshotNameMismatch ? 'mismatch' : 'present';
  return {
    ...check,
    status,
    snapshotTablePresent: Boolean(block),
    presentColumns,
    missingColumns,
    snapshotNameMismatch,
  };
});

const candidateCreated = [...new Set(migrations.flatMap((migration) => migration.creates))].sort();
const candidateObjectChecks = [
  'garden_adventure_events',
  'garden_adventure_settings',
  'task_lineage',
  'garden_worlds',
  'garden_life_intentions',
  'garden_evidence_links',
  'garden_source_receipts',
  'garden_grants',
  'garden_pond_commands',
  'garden_world_events',
  'garden_invitation_deliveries',
].map((table) => ({
  object: `public.${table}`,
  createdByCandidate: candidateCreated.includes(table),
  firstPosition: migrations.find((migration) => migration.creates.includes(table))?.position ?? null,
}));

const prerequisiteDefinitions = [
  { object: 'public.habits', source: prerequisiteOrder[0], requiredColumns: ['type', 'target_value', 'frequency', 'is_active', 'archived_at'] },
  { object: 'public.habit_completions', source: prerequisiteOrder[0], requiredColumns: ['habit_id', 'completion_date', 'status', 'value', 'completed_at'] },
  { object: 'public.routines', source: prerequisiteOrder[0], requiredColumns: ['time_of_day', 'is_active', 'archived_at'] },
  { object: 'public.routine_steps', source: prerequisiteOrder[0], requiredColumns: ['routine_id', 'position', 'title'] },
  { object: 'public.routine_completions', source: prerequisiteOrder[0], requiredColumns: ['routine_id', 'completion_date', 'completed_step_ids'] },
  { object: 'public.timer_sessions', source: prerequisiteOrder[1], requiredColumns: ['habit_id', 'routine_id', 'routine_step_id', 'status', 'started_at'] },
].map((definition) => {
  const index = prerequisiteOrder.indexOf(definition.source);
  const block = tableBlock(prerequisiteSqls[index], tableName(definition.object));
  const presentColumns = columnNames(block);
  const missingColumns = definition.requiredColumns.filter((column) => !presentColumns.includes(column));
  return {
    ...definition,
    status: block && missingColumns.length === 0 ? 'present' : 'missing_or_incompatible',
    migrationTablePresent: Boolean(block),
    presentColumns,
    missingColumns,
  };
});

const snapshotBlockers = snapshotResults.filter((result) => result.status !== 'present');
const candidateBlockers = candidateObjectChecks.filter((result) => !result.createdByCandidate);
const report = {
  state: 'static candidate review; no production metadata connection or migration execution',
  generatedAt: new Date().toISOString(),
  inputs: {
    schemaSnapshot: 'app/supabase/schema.sql',
    schemaSnapshotSha256: sha256(schemaSql),
    migrationOrder: migrations,
    prerequisiteMigrations: prerequisiteOrder.map((name, index) => ({
      file: `app/supabase/migrations/${name}`,
      sha256: sha256(prerequisiteSqls[index]),
    })),
  },
  staticSchemaResults: snapshotResults,
  prerequisiteCoverage: prerequisiteDefinitions,
  candidateObjectResults: candidateObjectChecks,
  externalRequirements: candidateRequirements,
  conclusions: {
    candidateOrderIsSelfContainedForNewTables: candidateBlockers.length === 0,
    bootstrapSnapshotIsSufficient: snapshotBlockers.length === 0,
    canonicalHabitAndTimerPrerequisitesAreCoveredByNamedMigrations: prerequisiteDefinitions.every((result) => result.status === 'present'),
    productionCompatible: false,
  },
  blockers: [
    'Refresh formal production schema metadata in a clean, authorized read-only check; this static snapshot is not production readback.',
    ...snapshotBlockers.map((result) => `${result.object}: ${result.snapshotNameMismatch ?? `missing or incompatible columns: ${result.missingColumns.join(', ')}`}`),
    ...prerequisiteDefinitions.filter((result) => result.status !== 'present').map((result) => `${result.object}: prerequisite migration does not provide ${result.missingColumns.join(', ')}`),
    'Apply prerequisite migrations 20260418_habits_rebuild.sql and 20260527090000_habits_secretary_system.sql (or prove equivalent production history) before the timer and pond candidates.',
    'Verify Supabase Auth ownership, RLS/policy state, function privileges, extensions, and PostgREST generated schema after the dependency audit.',
  ],
  limitations: [
    'Regex parsing is a static review aid, not a PostgreSQL parser.',
    'The checked-in schema.sql is a bootstrap snapshot and is not evidence of the live Supabase schema.',
    'Isolated PostgreSQL/PGlite apply receipts prove candidate SQL behavior only; they do not prove production compatibility.',
  ],
};

await fs.writeFile(artifactPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
  artifact: path.relative(root, artifactPath),
  snapshotBlockers: snapshotBlockers.length,
  candidateBlockers: candidateBlockers.length,
  migrationCount: migrations.length,
  status: report.conclusions.productionCompatible ? 'PASS' : 'BLOCKED_PENDING_FORMAL_READBACK',
}, null, 2));
