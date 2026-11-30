-- ════════════════════════════════════════════════════════════════════
-- TenderOS — production schema (Supabase / PostgreSQL 15+)
-- Normalized, multi-tenant, with Row Level Security on every tenant table.
-- Mirrors src/lib/types.ts. Apply with: supabase db push
-- ════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";
create extension if not exists "vector";
create extension if not exists "pg_trgm";

-- ─── Enums ──────────────────────────────────────────────────────────
create type member_role as enum ('owner','admin','procurement_manager','bid_specialist','member','viewer');
create type company_size as enum ('micro','small','medium','large');
create type plan_key as enum ('starter','professional','business','enterprise');
create type review_status as enum ('approved','pending_review','rejected');
create type capability_kind as enum ('certification','project','financial','resource','service','registration');
create type source_key as enum ('ted','diavgeia','khmdhs','esidis','manual','demo_sample');
create type contract_type as enum ('works','supplies','services');
create type tender_status as enum ('open','closed','awarded','cancelled');
create type requirement_category as enum ('eligibility','financial','technical','experience','certification','guarantee','submission','deadline','other');
create type compliance_status as enum ('not_started','available','needs_update','missing','under_review','verified');
create type recommendation as enum ('go','no_go','investigate');
create type bid_status as enum ('draft','in_review','approved','submitted_externally','archived');
create type section_status as enum ('draft','in_review','changes_requested','approved');
create type pipeline_stage as enum ('watching','evaluating','preparing','submitted','dismissed');

-- ─── Identity & tenancy ─────────────────────────────────────────────
-- users: profile row for each auth.users entry (Supabase Auth owns credentials).
create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text not null,
  vat_number text check (vat_number is null or vat_number ~ '^(EL)?[0-9]{9}$'),
  registry_number text,
  legal_form text,
  country char(2) not null default 'GR',
  city text,
  region text,
  sector text not null,
  size company_size not null,
  onboarding_step smallint not null default 1,
  is_demo boolean not null default false,
  data_retention_days int not null default 730 check (data_retention_days between 30 and 3650),
  created_at timestamptz not null default now()
);

create table organisation_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role member_role not null,
  status text not null default 'active' check (status in ('active','invited')),
  invited_by uuid references users(id),
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index on organisation_members (user_id);
create unique index one_owner_per_org on organisation_members (org_id) where role = 'owner';

-- Helper functions used by RLS policies. SECURITY DEFINER avoids recursive RLS on members.
create or replace function is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organisation_members m where m.org_id = p_org and m.user_id = auth.uid() and m.status = 'active');
$$;

create or replace function has_role(p_org uuid, p_roles member_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organisation_members m where m.org_id = p_org and m.user_id = auth.uid() and m.status = 'active' and m.role = any(p_roles));
$$;

-- Role groups (keep in sync with src/lib/auth/permissions.ts)
create or replace function editor_roles() returns member_role[] language sql immutable as $$ select array['owner','admin','procurement_manager','bid_specialist','member']::member_role[] $$;
create or replace function analyst_roles() returns member_role[] language sql immutable as $$ select array['owner','admin','procurement_manager','bid_specialist']::member_role[] $$;
create or replace function approver_roles() returns member_role[] language sql immutable as $$ select array['owner','admin','procurement_manager']::member_role[] $$;
create or replace function admin_roles() returns member_role[] language sql immutable as $$ select array['owner','admin']::member_role[] $$;

-- ─── Company knowledge profile ──────────────────────────────────────
create table company_profiles (
  org_id uuid primary key references organisations(id) on delete cascade,
  description text not null default '',
  services text[] not null default '{}',
  cpv_codes text[] not null default '{}',
  operating_regions text[] not null default '{}',
  employees int,
  annual_turnover numeric(14,2),
  turnover_history jsonb not null default '[]',
  resources text[] not null default '{}',
  preferences jsonb not null default '{"contractTypes":["works","supplies","services"],"excludeKeywords":[],"minDaysToDeadline":10}',
  version int not null default 1,
  updated_at timestamptz not null default now()
);
create index on company_profiles using gin (cpv_codes);

create table company_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  category text not null,
  title text not null,
  filename text not null,
  mime text not null,
  size_bytes bigint not null,
  storage_path text not null,           -- private bucket path: <org_id>/<uuid>.<ext>
  sha256 char(64) not null,
  issued_at date,
  expires_at date,
  extraction_status text not null default 'pending',
  extraction_error text,
  uploaded_by uuid references users(id),
  uploaded_at timestamptz not null default now(),
  check (storage_path like org_id::text || '/%')
);
create index on company_documents (org_id, expires_at);

create table company_document_pages (
  document_id uuid not null references company_documents(id) on delete cascade,
  org_id uuid not null references organisations(id) on delete cascade,
  page int not null,
  text text not null,
  primary key (document_id, page)
);

create table company_capabilities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  kind capability_kind not null,
  label text not null,
  description text,
  issuer text,
  client text,
  value numeric(14,2),
  year int,
  valid_until date,
  cpv_codes text[] not null default '{}',
  status review_status not null default 'pending_review',
  source text not null check (source in ('manual','extracted')),
  evidence jsonb,                        -- {documentId, filename, page, excerpt}
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on company_capabilities (org_id, status, kind);

-- ─── Tenders ────────────────────────────────────────────────────────
create table tender_sources (
  key source_key primary key,
  name text not null,
  official_url text,
  integration text not null,
  status text not null,
  access_notes text not null,
  data_use text,
  update_frequency text
);

create table source_sync_runs (
  id uuid primary key default gen_random_uuid(),
  source source_key not null references tender_sources(key),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  fetched int not null default 0,
  upserted int not null default 0,
  message text
);

create table tenders (
  id uuid primary key default gen_random_uuid(),
  source source_key not null references tender_sources(key),
  external_id text not null,
  source_url text,
  is_sample boolean not null default false,
  owner_org_id uuid references organisations(id) on delete cascade,  -- null = public notice
  title text not null,
  description text not null default '',
  authority text not null,
  country char(2) not null,
  region text,
  city text,
  cpv_codes text[] not null default '{}',
  estimated_value numeric(16,2),
  currency char(3) not null default 'EUR',
  procedure_type text,
  contract_type contract_type not null,
  duration_months int,
  published_at timestamptz not null,
  deadline_at timestamptz,
  status tender_status not null default 'open',
  language text not null default 'el',
  search tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(description,'') || ' ' || coalesce(authority,''))) stored,
  ingested_at timestamptz not null default now()
);
create unique index tenders_public_uniq on tenders (source, external_id) where owner_org_id is null;
create unique index tenders_private_uniq on tenders (owner_org_id, source, external_id) where owner_org_id is not null;
create index on tenders using gin (cpv_codes);
create index on tenders using gin (search);
create index on tenders (deadline_at) where status = 'open';
create index on tenders (region, contract_type);

create table tender_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  filename text not null,
  mime text not null,
  size_bytes bigint not null,
  storage_path text not null check (storage_path like org_id::text || '/%'),
  sha256 char(64) not null,
  sections jsonb not null default '[]',
  status text not null default 'processing',
  error text,
  analysis_engine text,
  analysed_at timestamptz,
  uploaded_by uuid references users(id),
  uploaded_at timestamptz not null default now()
);
create index on tender_documents (org_id, tender_id);

-- Page-preserving chunks for RAG. Always filtered by org_id AND tender_id.
create table document_chunks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  document_id uuid not null references tender_documents(id) on delete cascade,
  page int not null,
  section text,
  text text not null,
  tsv tsvector generated always as (to_tsvector('simple', text)) stored,
  embedding vector(1536)
);
create index on document_chunks (org_id, tender_id);
create index on document_chunks using gin (tsv);
create index on document_chunks using hnsw (embedding vector_cosine_ops);

create table tender_requirements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  document_id uuid references tender_documents(id) on delete set null,
  category requirement_category not null,
  text text not null,
  mandatory boolean not null,
  threshold_kind text,
  threshold_value numeric(16,2),
  due_at timestamptz,
  evidence jsonb not null,               -- {documentId, filename, page, section, excerpt}
  confidence real not null check (confidence between 0 and 1),
  verification text not null default 'unverified' check (verification in ('unverified','confirmed','rejected')),
  extracted_by text not null check (extracted_by in ('heuristic','llm','manual')),
  ai_run_id uuid,
  created_at timestamptz not null default now()
);
create index on tender_requirements (org_id, tender_id, category);

create table tender_issues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  kind text not null,
  description text not null,
  evidence jsonb not null,
  created_at timestamptz not null default now()
);

create table tender_matches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  score smallint not null check (score between 0 and 100),
  band text not null,
  criteria jsonb not null,
  summary text not null,
  profile_version int not null,
  requirements_considered int not null,
  engine text not null,
  feedback text check (feedback in ('accepted','dismissed')),
  feedback_at timestamptz,
  computed_at timestamptz not null default now(),
  unique (org_id, tender_id)
);
create index on tender_matches (org_id, score desc);

create table eligibility_assessments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  items jsonb not null,
  created_at timestamptz not null default now()
);

create table tender_pipeline (
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  stage pipeline_stage not null,
  updated_at timestamptz not null default now(),
  primary key (org_id, tender_id)
);

-- ─── Compliance & decisions ─────────────────────────────────────────
create table compliance_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  requirement_id uuid references tender_requirements(id) on delete set null,
  title text not null,
  description text not null default '',
  category text not null,
  mandatory boolean not null default true,
  source jsonb,
  company_document_id uuid references company_documents(id) on delete set null,
  status compliance_status not null default 'not_started',
  assignee_id uuid references users(id),
  due_at timestamptz,
  verified_by uuid references users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Verification requires an attached document (except proposals/declarations) and a verifier.
  check (status <> 'verified' or (verified_by is not null and (company_document_id is not null or category in ('proposal','declaration'))))
);
create index on compliance_items (org_id, tender_id);

create table compliance_comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  item_id uuid not null references compliance_items(id) on delete cascade,
  user_id uuid not null references users(id),
  text text not null,
  created_at timestamptz not null default now()
);

create table bid_decisions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  recommendation recommendation not null,
  score smallint not null,
  factors jsonb not null,
  assumptions jsonb not null,
  expected_value numeric(16,2),
  preparation_cost numeric(14,2) not null,
  rationale text not null,
  override_decision recommendation,
  override_reason text,
  override_by uuid references users(id),
  override_at timestamptz,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);
create index on bid_decisions (org_id, tender_id, created_at desc);

-- ─── Bids ───────────────────────────────────────────────────────────
create table bid_projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  name text not null,
  status bid_status not null default 'draft',
  owner_id uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_active_bid_per_tender on bid_projects (org_id, tender_id) where status <> 'archived';

create table bid_documents (           -- proposal sections
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  bid_id uuid not null references bid_projects(id) on delete cascade,
  ord smallint not null,
  title text not null,
  requirement_ids uuid[] not null default '{}',
  content text not null,
  sources jsonb not null default '[]',
  missing_inputs text[] not null default '{}',
  assignee_id uuid references users(id),
  status section_status not null default 'draft',
  updated_at timestamptz not null default now(),
  check (status <> 'approved' or cardinality(missing_inputs) = 0)
);

create table bid_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  bid_id uuid not null references bid_projects(id) on delete cascade,
  section_id uuid not null references bid_documents(id) on delete cascade,
  content text not null,
  note text not null,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);

create table bid_comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  bid_id uuid not null references bid_projects(id) on delete cascade,
  section_id uuid not null references bid_documents(id) on delete cascade,
  user_id uuid not null references users(id),
  text text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table bid_approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  bid_id uuid not null references bid_projects(id) on delete cascade,
  section_id uuid references bid_documents(id) on delete cascade,
  user_id uuid not null references users(id),
  decision text not null check (decision in ('approved','changes_requested')),
  note text,
  created_at timestamptz not null default now()
);

create table time_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  bid_id uuid not null references bid_projects(id) on delete cascade,
  user_id uuid not null references users(id),
  minutes int not null check (minutes > 0),
  entry_date date not null default current_date,
  note text
);

create table tender_outcomes (
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid not null references tenders(id) on delete cascade,
  outcome text not null check (outcome in ('won','lost','withdrawn','pending')),
  awarded_value numeric(16,2),
  recorded_by uuid not null references users(id),
  recorded_at timestamptz not null default now(),
  primary key (org_id, tender_id)
);

-- ─── Workflow ───────────────────────────────────────────────────────
create table tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  tender_id uuid references tenders(id) on delete cascade,
  bid_id uuid references bid_projects(id) on delete cascade,
  title text not null,
  assignee_id uuid references users(id),
  due_at timestamptz,
  status text not null default 'todo' check (status in ('todo','in_progress','done')),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);
create index on tasks (org_id, assignee_id, status);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, user_id, dedupe_key)
);

create table notification_preferences (
  org_id uuid not null references organisations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  email_deadlines boolean not null default true,
  email_assignments boolean not null default true,
  email_document_expiry boolean not null default true,
  deadline_reminder_days int[] not null default '{14,7,3,1}',
  primary key (org_id, user_id)
);

create table audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid references organisations(id) on delete cascade,
  user_id uuid references users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  meta jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index on audit_logs (org_id, created_at desc);

-- ─── Billing & AI observability ─────────────────────────────────────
create table subscriptions (
  org_id uuid primary key references organisations(id) on delete cascade,
  plan plan_key not null default 'starter',
  status text not null check (status in ('trialing','active','past_due','cancelled')),
  period_start timestamptz not null,
  period_end timestamptz not null,
  external_customer_id text
);

create table usage_counters (
  org_id uuid not null references organisations(id) on delete cascade,
  period char(7) not null,               -- YYYY-MM
  metric text not null,
  count int not null default 0,
  primary key (org_id, period, metric)
);

create table ai_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  user_id uuid references users(id),
  service text not null,
  prompt_version text not null,
  provider text not null,
  model text not null,
  input_hash text not null,               -- hash only; inputs are not stored
  output_summary text not null,
  latency_ms int not null,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  cost_usd numeric(10,6) not null default 0,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);
create index on ai_runs (org_id, created_at desc);

create table ai_evaluations (
  id uuid primary key default gen_random_uuid(),
  dataset text not null,
  service text not null,
  engine text not null,
  metrics jsonb not null,
  cases int not null,
  created_at timestamptz not null default now()
);

-- ════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════
alter table users enable row level security;
create policy users_self on users for select using (id = auth.uid() or exists (
  select 1 from organisation_members a join organisation_members b on a.org_id = b.org_id
  where a.user_id = auth.uid() and b.user_id = users.id));
create policy users_update_self on users for update using (id = auth.uid());

alter table organisations enable row level security;
create policy org_read on organisations for select using (is_member(id));
create policy org_update on organisations for update using (has_role(id, admin_roles()));
create policy org_insert on organisations for insert with check (auth.uid() is not null);

alter table organisation_members enable row level security;
create policy members_read on organisation_members for select using (is_member(org_id));
create policy members_write on organisation_members for all using (has_role(org_id, admin_roles())) with check (has_role(org_id, admin_roles()));

-- Generic tenant policies: read for members; write per role group.
do $$
declare t text;
begin
  -- readable by all members, writable by editors
  foreach t in array array['compliance_items','compliance_comments','bid_projects','bid_documents','bid_versions','bid_comments','time_entries','tasks','tender_pipeline','company_documents','company_document_pages','tender_documents','document_chunks'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (is_member(org_id))', t || '_read', t);
    execute format('create policy %I on %I for insert with check (has_role(org_id, editor_roles()))', t || '_ins', t);
    execute format('create policy %I on %I for update using (has_role(org_id, editor_roles()))', t || '_upd', t);
    execute format('create policy %I on %I for delete using (has_role(org_id, approver_roles()))', t || '_del', t);
  end loop;
  -- readable by members, writable by analysts
  foreach t in array array['tender_requirements','tender_issues','tender_matches','eligibility_assessments','bid_decisions'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (is_member(org_id))', t || '_read', t);
    execute format('create policy %I on %I for all using (has_role(org_id, analyst_roles())) with check (has_role(org_id, analyst_roles()))', t || '_write', t);
  end loop;
  -- readable by members, writable by approvers
  foreach t in array array['company_capabilities','bid_approvals','tender_outcomes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select using (is_member(org_id))', t || '_read', t);
    execute format('create policy %I on %I for all using (has_role(org_id, approver_roles())) with check (has_role(org_id, approver_roles()))', t || '_write', t);
  end loop;
end $$;

alter table company_profiles enable row level security;
create policy profiles_read on company_profiles for select using (is_member(org_id));
create policy profiles_write on company_profiles for all using (has_role(org_id, approver_roles())) with check (has_role(org_id, approver_roles()));

-- Verification is restricted to approvers even though editors can update items.
create or replace function enforce_compliance_verification() returns trigger language plpgsql as $$
begin
  if new.status = 'verified' and (old.status is distinct from 'verified') and not has_role(new.org_id, approver_roles()) then
    raise exception 'Only owners, administrators and procurement managers can verify compliance items';
  end if;
  return new;
end $$;
create trigger compliance_verify_guard before update on compliance_items for each row execute function enforce_compliance_verification();

alter table tenders enable row level security;
create policy tenders_read on tenders for select using (owner_org_id is null or is_member(owner_org_id));
create policy tenders_private_write on tenders for all using (owner_org_id is not null and has_role(owner_org_id, analyst_roles()))
  with check (owner_org_id is not null and has_role(owner_org_id, analyst_roles()));
-- Public notices are written only by the ingestion worker (service role bypasses RLS).

alter table tender_sources enable row level security;
create policy sources_read on tender_sources for select using (auth.uid() is not null);
alter table source_sync_runs enable row level security;
create policy sync_read on source_sync_runs for select using (auth.uid() is not null);

alter table notifications enable row level security;
create policy notif_own on notifications for select using (user_id = auth.uid() and is_member(org_id));
create policy notif_mark on notifications for update using (user_id = auth.uid());

alter table notification_preferences enable row level security;
create policy prefs_own on notification_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table audit_logs enable row level security;
create policy audit_read on audit_logs for select using (has_role(org_id, admin_roles()));
-- inserts only via service role / security definer functions; no update/delete policies (append-only).

alter table subscriptions enable row level security;
create policy subs_read on subscriptions for select using (is_member(org_id));
alter table usage_counters enable row level security;
create policy usage_read on usage_counters for select using (is_member(org_id));
alter table ai_runs enable row level security;
create policy ai_runs_read on ai_runs for select using (has_role(org_id, admin_roles()));
alter table ai_evaluations enable row level security;
create policy ai_eval_read on ai_evaluations for select using (auth.uid() is not null);

-- ─── Storage: private buckets, org-prefixed paths ───────────────────
insert into storage.buckets (id, name, public) values ('company-documents', 'company-documents', false), ('tender-documents', 'tender-documents', false)
  on conflict (id) do nothing;
create policy storage_read on storage.objects for select
  using (bucket_id in ('company-documents','tender-documents') and is_member(((storage.foldername(name))[1])::uuid));
create policy storage_write on storage.objects for insert
  with check (bucket_id in ('company-documents','tender-documents') and has_role(((storage.foldername(name))[1])::uuid, editor_roles()));
create policy storage_delete on storage.objects for delete
  using (bucket_id in ('company-documents','tender-documents') and has_role(((storage.foldername(name))[1])::uuid, approver_roles()));

-- ─── Retrieval function (always tenant- and tender-scoped) ──────────
create or replace function match_chunks(p_org uuid, p_tender uuid, p_query text, p_embedding vector(1536), p_k int default 6)
returns table (id uuid, document_id uuid, page int, section text, text text, score real)
language sql stable security invoker as $$
  with lex as (
    select c.id, row_number() over (order by ts_rank(c.tsv, plainto_tsquery('simple', p_query)) desc) as r
    from document_chunks c where c.org_id = p_org and c.tender_id = p_tender and c.tsv @@ plainto_tsquery('simple', p_query) limit 20
  ), vec as (
    select c.id, row_number() over (order by c.embedding <=> p_embedding) as r
    from document_chunks c where p_embedding is not null and c.org_id = p_org and c.tender_id = p_tender and c.embedding is not null
    order by c.embedding <=> p_embedding limit 20
  ), fused as (
    select id, sum(1.0 / (60 + r))::real as score from (select * from lex union all select * from vec) u group by id
  )
  select c.id, c.document_id, c.page, c.section, c.text, f.score
  from fused f join document_chunks c on c.id = f.id
  order by f.score desc limit p_k;
$$;

-- Seed source registry
insert into tender_sources (key, name, official_url, integration, status, access_notes) values
  ('ted', 'TED — Tenders Electronic Daily', 'https://ted.europa.eu', 'api', 'documented_unverified', 'Search API v3, anonymous read access'),
  ('diavgeia', 'Διαύγεια', 'https://diavgeia.gov.gr', 'api', 'documented_unverified', 'Public open-data API; verify before enabling'),
  ('khmdhs', 'ΚΗΜΔΗΣ', 'https://www.eprocurement.gov.gr', 'manual', 'manual_only', 'No public API confirmed; manual import by ΑΔΑΜ'),
  ('esidis', 'ΕΣΗΔΗΣ', 'https://portal.eprocurement.gov.gr', 'manual', 'manual_only', 'No public API; manual import; never automate submission'),
  ('manual', 'Manual import', null, 'manual', 'verified', 'Organisation-private'),
  ('demo_sample', 'Sample data', null, 'sample', 'sample', 'Fictional, demo only')
on conflict (key) do nothing;
