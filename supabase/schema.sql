-- Supabase + pgvector schema for the food label compliance checker.
-- STATUS: provided for the production path; NOT wired up in the $0 MVP.
-- The app runs with a labeled in-memory store by default (history lost on restart).
-- To adopt: create a Supabase project, run this in the SQL editor, then replace
-- the in-memory history in src/server.js with inserts via SUPABASE_URL +
-- SUPABASE_SERVICE_ROLE_KEY (server-side env only). Verify current free-tier
-- limits before building on them.

create extension if not exists vector;

-- Rule corpus for retrieval (21 CFR Part 101 sections + FDA guidance chunks).
-- Embedding dimension 768 matches common Gemini embedding output; confirm the
-- model you use and adjust before inserting rows.
create table if not exists label_rules (
  id          bigint generated always as identity primary key,
  section     text not null,               -- e.g. '21 CFR 101.3'
  title       text not null,
  url         text not null,               -- eCFR link
  body        text not null,               -- rule/guidance chunk (paraphrase or licensed text)
  embedding   vector(768),
  created_at  timestamptz not null default now()
);
create index if not exists label_rules_embedding_idx
  on label_rules using ivfflat (embedding vector_cosine_ops);

create table if not exists label_checks (
  id                        uuid primary key default gen_random_uuid(),
  created_at                timestamptz not null default now(),
  product_type              text not null,
  small_business_low_volume text not null,
  label_text                text not null,  -- user-corrected text; synthetic in demos
  summary                   jsonb not null,
  warnings                  jsonb not null default '[]'
);

create table if not exists label_findings (
  id          bigint generated always as identity primary key,
  check_id    uuid not null references label_checks(id) on delete cascade,
  element     text not null,
  status      text not null check (status in ('found','missing','unsure')),
  evidence    text,
  explanation text not null,
  action      text not null,
  citation    jsonb not null               -- {section, title, url, also?}
);
create index if not exists label_findings_check_idx on label_findings(check_id);

-- Lock down: enable RLS and add policies only when real users exist.
-- The service-role key (server-side) bypasses RLS; anon key must get nothing.
alter table label_rules    enable row level security;
alter table label_checks   enable row level security;
alter table label_findings enable row level security;
