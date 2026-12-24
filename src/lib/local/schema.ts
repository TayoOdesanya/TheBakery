export const localBootstrap = `
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists local_dev;
create table if not exists auth.users(id uuid primary key default gen_random_uuid(),email text not null unique);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create table if not exists storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to bakery_local_anon,bakery_local_authenticated,bakery_local_service;
grant execute on all functions in schema auth to bakery_local_anon,bakery_local_authenticated,bakery_local_service;
grant all on storage.objects to bakery_local_authenticated,bakery_local_service;
create table if not exists local_dev.migrations(name text primary key,applied_at timestamptz not null default now());
create table if not exists local_dev.sessions(token_hash text primary key,user_id uuid not null references auth.users(id) on delete cascade,aal text not null default 'aal1',expires_at timestamptz not null);
create table if not exists local_dev.codes(email text not null,kind text not null,code_hash text not null,attempts integer not null default 0,expires_at timestamptz not null,primary key(email,kind));
create table if not exists local_dev.inbox(id uuid primary key default gen_random_uuid(),recipient text not null,subject text not null,body text not null,created_at timestamptz not null default now());
revoke all on schema local_dev from public;
`;
export function adaptRoles(sql: string) {
  return sql
    .replace(/\bservice_role\b/g, 'bakery_local_service')
    .replace(/\bauthenticated\b/g, 'bakery_local_authenticated')
    .replace(/\banon\b/g, 'bakery_local_anon');
}
