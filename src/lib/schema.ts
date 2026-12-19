/**
 * iMor database schema (PostgreSQL). Applied automatically on first connection
 * (idempotent: every statement is "if not exists").
 * Kept as a TS string so it bundles into the Cloudflare Worker (no file system there).
 */
export const SCHEMA = String.raw`
-- iMor database schema (PostgreSQL). Runs on Supabase (London region) in
-- production and on PGlite (in-process Postgres) for local development.
-- Every row that belongs to a shop carries business_id, and every query in
-- src/lib filters on it, so one shop can never see another shop's customers.


create table if not exists businesses (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,            -- imor.co.uk/<slug>
  name             text not null,
  kind             text not null default 'cafe',    -- cafe | restaurant | barber | nails | beauty | massage | drycleaner | other
  -- Card look
  logo_url         text,
  brand_color      text not null default '#2B1D14', -- card background
  accent_color     text not null default '#E8B04B', -- stamps / buttons
  reward_text      text not null default 'Free coffee',
  -- Rules
  mode             text not null default 'stamps' check (mode in ('stamps','points')),
  stamps_required  int  not null default 10 check (stamps_required between 2 and 50),
  points_per_visit int  not null default 10,
  points_required  int  not null default 100,
  max_stamps_per_day int not null default 1,
  welcome_stamps   int  not null default 0,
  -- Billing / deal state
  status           text not null default 'trial' check (status in ('trial','active','restricted')),
  trial_ends_at    timestamptz not null default now() + interval '30 days',
  free_customer_cap int,                            -- null = no cap
  price_pence      int  not null default 2400,
  stripe_customer_id     text,
  stripe_subscription_id text,
  created_at       timestamptz not null default now()
);

create table if not exists owners (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid references businesses(id) on delete cascade,
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table if not exists staff (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name        text not null,
  pin_hash    text not null,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists cards (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses(id) on delete cascade,
  code          text not null unique,               -- short id printed in the QR
  totp_secret   text not null,                      -- for Google rotating QR
  first_name    text not null,
  email         text,
  email_verified boolean not null default false,
  stamps        int not null default 0,
  points        int not null default 0,
  rewards_available int not null default 0,
  rewards_redeemed  int not null default 0,
  total_visits  int not null default 0,
  last_visit_at timestamptz,
  wallet        text check (wallet in ('google','apple')),
  apple_auth_token text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists cards_business_idx on cards(business_id);
create index if not exists cards_email_idx on cards(business_id, lower(email));

create table if not exists events (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  card_id     uuid not null references cards(id) on delete cascade,
  staff_id    uuid references staff(id) on delete set null,
  kind        text not null check (kind in ('join','stamp','redeem','undo','rule_change','recovered')),
  stamps_delta  int not null default 0,
  points_delta  int not null default 0,
  rewards_delta int not null default 0,
  undone      boolean not null default false,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists events_card_idx on events(card_id, created_at desc);
create index if not exists events_business_idx on events(business_id, created_at desc);

-- What iMor offered each shop (super-admin only).
create table if not exists deals (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  free_days   int,
  free_customer_cap int,
  price_pence int,
  notes       text,
  created_at  timestamptz not null default now()
);

-- One-time codes for "protect your stamps" email and card recovery.
create table if not exists email_codes (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid references cards(id) on delete cascade,
  email      text not null,
  code_hash  text not null,
  attempts   int not null default 0,
  expires_at timestamptz not null,
  used       boolean not null default false
);

-- Apple Wallet pass update registrations (PassKit web service).
create table if not exists apple_registrations (
  device_id  text not null,
  push_token text not null,
  card_id    uuid not null references cards(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (device_id, card_id)
);

-- Shop logos, stored here so the pilot needs no separate file storage service.
create table if not exists business_logos (
  business_id uuid primary key references businesses(id) on delete cascade,
  mime        text not null,
  data_b64    text not null,
  updated_at  timestamptz not null default now()
);

-- Funnel/speed measurements for case studies (no personal data).
create table if not exists metrics (
  id          bigint generated always as identity primary key,
  business_id uuid references businesses(id) on delete cascade,
  card_id     uuid references cards(id) on delete set null,
  kind        text not null,   -- join_page_view, card_view, wallet_google, wallet_apple, scan_failed
  detail      text,            -- e.g. failure reason
  created_at  timestamptz not null default now()
);
create index if not exists metrics_business_idx on metrics(business_id, kind, created_at desc);

-- Keys the app generates for itself (e.g. the login-cookie signing key).
create table if not exists app_secrets (
  name  text primary key,
  value text not null
);
-- A0 Safety (19 Dec 2026): backup and restore-test history, scheduled job claims.
create table if not exists backup_runs (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null,             -- backup | restore_test
  ok         boolean not null,
  file       text,
  detail     jsonb not null default '{}'::jsonb,
  started_by text,                       -- schedule | admin email
  created_at timestamptz not null default now()
);
create index if not exists backup_runs_created_idx on backup_runs(created_at desc);
-- One scheduler job (every 15 min) runs everything; this stops a daily/monthly task running twice.
create table if not exists cron_runs (
  job     text not null,
  period  text not null,               -- 2026-12-19 (daily) or 2026-12 (monthly)
  ran_at  timestamptz not null default now(),
  result  jsonb,
  primary key (job, period)
);
`;
