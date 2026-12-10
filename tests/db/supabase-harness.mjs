// Test harness: runs the project's Supabase migrations inside PGlite
// (Postgres compiled to WebAssembly) so RLS policies and SQL functions can be
// tested with plain `node --test`, without Docker or a Supabase project.
//
// Supabase-only pieces (auth.users, auth.uid(), storage.*, the anon /
// authenticated roles) are replaced by small stand-ins below. They mimic how
// Supabase exposes the signed-in user to SQL: auth.uid() reads the JWT "sub"
// claim from the request.jwt.claims setting.
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);

const SUPABASE_STANDINS = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  instance_id uuid, id uuid primary key, aud text, role text, email text,
  encrypted_password text, email_confirmed_at timestamptz,
  raw_app_meta_data jsonb, raw_user_meta_data jsonb,
  created_at timestamptz, updated_at timestamptz, last_sign_in_at timestamptz,
  confirmation_token text, recovery_token text, email_change text, email_change_token_new text,
  banned_until timestamptz, deleted_at timestamptz, is_sso_user boolean default false
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  identity_data jsonb, provider text, provider_id text,
  last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz, email text
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'anon')
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
grant execute on all functions in schema auth to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, owner uuid, public boolean default false,
  avif_autodetection boolean default false, file_size_limit bigint, allowed_mime_types text[],
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, metadata jsonb, path_tokens text[],
  created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant execute on all functions in schema storage to anon, authenticated, service_role;
`;

export async function migrationFiles() {
  return (await readdir(MIGRATIONS)).filter(name => name.endsWith('.sql')).sort();
}

/**
 * Fresh database with every migration applied in filename order.
 * Returns { db, applied, failed } — failed lists { file, error } so a test can
 * report exactly which migration no longer runs.
 */
export async function createMigratedDatabase({ stopOnError = false } = {}) {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec('create extension if not exists pgcrypto;');
  await db.exec(SUPABASE_STANDINS);
  const applied = [];
  const failed = [];
  for (const file of await migrationFiles()) {
    const sql = await readFile(new URL(file, MIGRATIONS), 'utf8');
    try {
      await db.exec(sql);
      applied.push(file);
    } catch (error) {
      failed.push({ file, error: error.message });
      if (stopOnError) break;
    }
  }
  return { db, applied, failed };
}

/**
 * Run `fn` as a signed-in Supabase user (role authenticated, auth.uid() = userId)
 * inside a transaction that is always rolled back, so tests never leak state.
 * Pass userId = null to act as an anonymous visitor.
 */
// `setup` (optional) runs first as the database owner, inside the same
// rolled-back transaction: use it to seed rows only one test needs.
export async function asUser(db, userId, fn, setup) {
  return db.transaction(async tx => {
    if (setup) await setup(tx);
    const role = userId ? 'authenticated' : 'anon';
    const claims = JSON.stringify(userId ? { sub: userId, role } : { role });
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
    await tx.exec(`set local role ${role};`);
    try {
      return await fn(tx);
    } finally {
      await tx.rollback();
    }
  });
}
