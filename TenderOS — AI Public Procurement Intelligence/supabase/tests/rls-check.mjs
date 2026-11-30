// RLS smoke test: applies the migration to an in-memory Postgres (PGlite + pgvector) with
// stubbed Supabase auth/storage schemas and checks tenant isolation.
// Run: npm run test:rls
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { readFileSync } from "node:fs";
const db = new PGlite({ extensions: { vector, pg_trgm } });
// Supabase stubs
await db.exec(`
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
create schema storage; create table storage.buckets(id text primary key, name text, public boolean);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
create role authenticated;`);
const sql = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8").replace(/create extension if not exists "pgcrypto";/, "");
await db.exec(sql);
console.log("migration applied");
// RLS behaviour test
const u1 = "11111111-1111-1111-1111-111111111111", u2 = "22222222-2222-2222-2222-222222222222";
await db.exec(`insert into auth.users values ('${u1}'),('${u2}');
insert into users(id,email,name) values ('${u1}','a@x','A'),('${u2}','b@x','B');
insert into organisations(id,name,legal_name,sector,size) values ('aaaaaaaa-0000-0000-0000-000000000001','OrgA','OrgA SA','IT','small'),('bbbbbbbb-0000-0000-0000-000000000002','OrgB','OrgB SA','IT','small');
insert into organisation_members(org_id,user_id,role) values ('aaaaaaaa-0000-0000-0000-000000000001','${u1}','owner'),('bbbbbbbb-0000-0000-0000-000000000002','${u2}','viewer');
insert into tenders(source,external_id,owner_org_id,title,authority,country,contract_type,published_at) values ('manual','X1','aaaaaaaa-0000-0000-0000-000000000001','Private A','Auth','GR','services',now()),('ted','T1',null,'Public','Auth','GR','services',now());
grant usage on schema public, auth, storage to authenticated; grant all on all tables in schema public to authenticated; grant execute on all functions in schema public, auth to authenticated;`);
const as = async (uid, q) => { await db.exec(`set role authenticated; set app.uid = '${uid}';`); try { return (await db.query(q)).rows; } catch (e) { return "ERR: " + e.message; } finally { await db.exec(`reset role;`); } };
console.log("A sees tenders:", (await as(u1, "select title from tenders order by title")).map((r) => r.title));
console.log("B sees tenders:", (await as(u2, "select title from tenders order by title")).map((r) => r.title));
console.log("B sees orgs:", (await as(u2, "select name from organisations")).map((r) => r.name));
console.log("B (viewer) insert task in own org:", await as(u2, `insert into tasks(org_id,title,created_by) values ('bbbbbbbb-0000-0000-0000-000000000002','t','${u2}') returning id`));
console.log("A insert task in org B:", await as(u1, `insert into tasks(org_id,title,created_by) values ('bbbbbbbb-0000-0000-0000-000000000002','t','${u1}') returning id`));
console.log("A insert task in own org:", (await as(u1, `insert into tasks(org_id,title,created_by) values ('aaaaaaaa-0000-0000-0000-000000000001','t','${u1}') returning id`)).length, "row");
