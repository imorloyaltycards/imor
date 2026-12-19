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
  kind             text not null default 'cafe',    -- cafe | restaurant | barber | nails | beauty | massage | drycleaner | carwash | other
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

-- Added 18 Dec 2026: how often a customer can earn a stamp.
-- max_stamps_per_day 0 = no daily limit; stamp_gap_minutes = wait between scans (0 = none).
alter table businesses add column if not exists stamp_gap_minutes int not null default 0;
alter table businesses add column if not exists welcome_points int not null default 0; -- points cards: free points for joining
alter table businesses add column if not exists stamps_per_visit int not null default 1;

-- Added 18 Dec 2026: "We miss you" messages and win-back offers.
alter table cards add column if not exists message text;                       -- latest note from the shop (shown on the pass)
alter table cards add column if not exists messages_opt_out boolean not null default false;
alter table cards add column if not exists marketing_ok boolean not null default false; -- ticked "happy to get offers by email"
alter table cards add column if not exists offer_text text;                    -- e.g. "+1 bonus stamp" or "Free cake"
alter table cards add column if not exists offer_bonus int not null default 0; -- bonus stamps added automatically on the next visit
alter table cards add column if not exists offer_expires_at timestamptz;
alter table cards add column if not exists offer_campaign_id uuid;

create table if not exists campaigns (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references businesses(id) on delete cascade,
  message          text not null,
  offer_text       text,
  offer_bonus      int  not null default 0,
  offer_expires_at timestamptz,
  sent             int  not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists campaigns_business_idx on campaigns(business_id, created_at desc);

create table if not exists campaign_recipients (
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  card_id       uuid not null references cards(id) on delete cascade,
  sent_at       timestamptz not null default now(),
  came_back_at  timestamptz,
  offer_used_at timestamptz,
  primary key (campaign_id, card_id)
);
create index if not exists campaign_recipients_card_idx on campaign_recipients(card_id, sent_at desc);

-- Added 18 Dec 2026: one shared record for every treat a customer is given
-- (personal treat from the owner/staff, We miss you offer, later surprise/birthday).
-- Separate from stamps: issuing or using a treat never changes the stamp card.
alter table businesses add column if not exists rewards_settings jsonb not null default '{}'::jsonb;
-- Card designer: name font/size/colour/spacing, and the stamp picture (null = default for the shop type).
alter table businesses add column if not exists name_style jsonb not null default '{}'::jsonb;
alter table businesses add column if not exists stamp_icon text;
alter table businesses add column if not exists design_version int not null default 0; -- bumps image URLs so Google refetches
create table if not exists rewards (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses(id) on delete cascade,
  card_id        uuid not null references cards(id) on delete cascade,
  source         text not null check (source in ('personal','welcome_back','surprise','birthday')),
  title          text not null,                 -- "Free cookie"
  message        text,                          -- "Thanks for being a regular!"
  terms          text,
  bonus_stamps   int  not null default 0,       -- >0: added automatically at the next scan instead of handed over
  campaign_id    uuid references campaigns(id) on delete set null,
  idem_key       text unique,                   -- stops a double tap issuing twice
  issued_at      timestamptz not null default now(),
  issued_by_staff uuid references staff(id) on delete set null,
  issued_by_owner boolean not null default false,
  expires_at     timestamptz,                   -- null = no expiry
  state          text not null default 'available' check (state in ('available','redeemed','cancelled')),
  redeemed_at    timestamptz,
  redeemed_by_staff uuid references staff(id) on delete set null,
  redeemed_by_owner boolean not null default false,
  cancelled_at   timestamptz,
  cancel_note    text
);
create index if not exists rewards_card_idx on rewards(card_id, state);
create index if not exists rewards_business_idx on rewards(business_id, issued_at desc);

-- Move any We miss you offers stored on the card (first version) into rewards.
insert into rewards (business_id, card_id, source, title, bonus_stamps, campaign_id, expires_at, issued_by_owner)
  select business_id, id, 'welcome_back', offer_text, offer_bonus, offer_campaign_id, offer_expires_at, true
    from cards where offer_text is not null;
update cards set offer_text = null, offer_bonus = 0, offer_expires_at = null, offer_campaign_id = null where offer_text is not null;

-- Added 18 Dec 2026: Business dashboard. Monthly performance email (owners can switch it off; one per month).
alter table owners add column if not exists report_email boolean not null default true;
alter table businesses add column if not exists report_sent_month text;
-- Plans: standard | premium (see src/lib/plan.ts). Trial shops get premium features until trial_ends_at.
alter table businesses add column if not exists plan text not null default 'standard';
-- Super-admin deal overrides: Premium free until a date (on any plan/price); price locked = founding price, never raised.
alter table businesses add column if not exists premium_until timestamptz;
alter table businesses add column if not exists price_locked boolean not null default false;
alter table deals add column if not exists plan text;
alter table deals add column if not exists status text;
alter table deals add column if not exists premium_until timestamptz;
alter table deals add column if not exists price_locked boolean;
alter table deals add column if not exists set_by text;

-- Added 18 Dec 2026: staff activity + fraud checks, owner reversals, refer a friend.
alter table metrics add column if not exists staff_id uuid;
alter table events add column if not exists by_owner boolean not null default false; -- undo/reversal done by the owner
alter table events add column if not exists reason text;                             -- why the owner reversed it
create table if not exists alerts (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  kind        text not null,       -- card_burst, blocked_repeat, staff_rapid, undo_many, extras_high, referral_many
  key         text not null,       -- one alert per thing per day
  staff_id    uuid references staff(id) on delete set null,
  card_id     uuid references cards(id) on delete set null,
  detail      text not null,
  created_at  timestamptz not null default now(),
  dismissed_at timestamptz,
  unique (business_id, key)
);
create index if not exists alerts_business_idx on alerts(business_id, created_at desc);
alter table owners add column if not exists alerts_emailed_at timestamptz;
alter table cards add column if not exists ref_code text unique;          -- personal invite link code (not the scan code)
alter table cards add column if not exists referred_by uuid references cards(id) on delete set null;
alter table cards add column if not exists referral_state text;           -- pending | rewarded | refused:<why>
alter table cards add column if not exists device_id text;                -- random id of the phone that joined
alter table rewards drop constraint if exists rewards_source_check;
alter table rewards add constraint rewards_source_check check (source in ('personal','welcome_back','surprise','birthday','referral','second_visit'));
alter table rewards add column if not exists usable_from timestamptz; -- e.g. second-visit treat: from the next day

-- Added 18 Dec 2026: customer mobile number (Asif). Join = first name + mobile. Stored UNVERIFIED for the pilot;
-- verification (SMS/WhatsApp one-time code) is built but switched off at platform level.
-- cards.id stays the permanent customer ID for this shop, never tied to the number.
-- Never merge cards or move rewards because two cards share an unverified number.
alter table cards add column if not exists phone text;                 -- E.164, e.g. +447700900123
alter table cards add column if not exists phone_verified boolean not null default false;
alter table cards add column if not exists phone_verified_at timestamptz;
alter table cards add column if not exists phone_verify_method text check (phone_verify_method in ('sms','whatsapp'));
alter table cards add column if not exists verify_snoozed_until timestamptz; -- "Remind me later"
alter table cards add column if not exists birthday_day int check (birthday_day between 1 and 31);
alter table cards add column if not exists birthday_month int check (birthday_month between 1 and 12);
alter table cards add column if not exists birthday_set_at timestamptz;          -- locked once set; owner can correct
alter table cards add column if not exists birthday_prompt_done boolean not null default false; -- answered or "Maybe later"
-- Owner corrections to customer details (e.g. birthday), kept for the record.
create table if not exists card_changes (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid not null references cards(id) on delete cascade,
  field      text not null,
  old_value  text,
  new_value  text,
  reason     text,
  by_owner   boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists cards_phone_idx on cards(business_id, phone);
-- Prepared, NOT used yet: one iMor identity across shops, linked only after the number is verified.
-- Each shop's card (stamps, visits, consent) stays separate; the shop only ever sees its own card.
create table if not exists customers (
  id                uuid primary key default gen_random_uuid(),
  phone             text not null unique,           -- verified E.164 only
  phone_verified_at timestamptz not null,
  created_at        timestamptz not null default now()
);
alter table cards add column if not exists customer_id uuid references customers(id) on delete set null;
create table if not exists phone_codes (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid not null references cards(id) on delete cascade,
  phone      text not null,
  channel    text not null check (channel in ('sms','whatsapp')),
  code_hash  text not null,
  attempts   int not null default 0,
  expires_at timestamptz not null,
  used       boolean not null default false
);
-- Owner "Forgot password?": one-time reset links (only a hash is stored).
create table if not exists password_resets (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references owners(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
-- Platform-wide switches (super-admin only), e.g. phone_verification.
create table if not exists platform_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
); -- '2026-11' = November report sent
create index if not exists events_business_kind_idx on events(business_id, kind, created_at);
-- Shared counter devices (a phone or tablet the whole team uses). Authorised by a single-use, expiring setup link.
create table if not exists devices (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references businesses(id) on delete cascade,
  name          text not null,
  active        boolean not null default true,
  locked        boolean not null default false,
  version       int not null default 0,          -- bumped on re-setup or revoke: older device cookies stop working
  setup_hash    text unique,                     -- sha256 of the one-time setup token (null once used)
  setup_expires timestamptz,
  set_up_at     timestamptz,
  last_seen_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists devices_business_idx on devices(business_id);
alter table events add column if not exists device_id uuid references devices(id) on delete set null;
alter table metrics add column if not exists device_id uuid;
alter table rewards add column if not exists issued_by_device uuid references devices(id) on delete set null;
alter table rewards add column if not exists redeemed_by_device uuid references devices(id) on delete set null;
alter table businesses add column if not exists switch_staff boolean not null default true;
-- Original award per event ("stamps"/"points" and how many), kept even if the business later switches card type.
alter table events add column if not exists unit text;
alter table events add column if not exists units int;
create index if not exists events_staff_idx on events(business_id, staff_id, created_at);
create index if not exists events_device_idx on events(business_id, device_id, created_at);
create index if not exists alerts_business_created_idx on alerts(business_id, created_at desc);
create index if not exists cards_business_created_idx on cards(business_id, created_at);
create index if not exists rewards_business_issued_idx on rewards(business_id, issued_at);
create index if not exists rewards_business_redeemed_idx on rewards(business_id, redeemed_at);

-- Messaging (18 Dec 2026): pick recipients, general "Send a message", delivery outcomes, scheduling.
alter table campaigns add column if not exists kind text not null default 'winback';   -- winback | message
alter table campaigns add column if not exists audience text;                           -- one | picked | everyone | regulars | new | nearly | absence
alter table campaigns add column if not exists status text not null default 'sent';     -- scheduled | sent | cancelled
alter table campaigns add column if not exists scheduled_for timestamptz;
alter table campaigns add column if not exists card_ids uuid[];                         -- who was ticked (for scheduled sends)
alter table campaigns add column if not exists alert boolean not null default true;     -- iPhone lock-screen alert allowed
alter table campaigns add column if not exists skipped int not null default 0;
create index if not exists campaigns_due_idx on campaigns(scheduled_for) where status = 'scheduled';
alter table campaign_recipients add column if not exists via_wallet text;               -- apple | google
alter table campaign_recipients add column if not exists wallet_ok boolean;             -- Apple/Google accepted the update
alter table campaign_recipients add column if not exists emailed boolean not null default false;
alter table campaign_recipients add column if not exists email_note text;               -- why no email: daily_limit | failed
alter table cards add column if not exists message_quiet boolean not null default false; -- latest note updates the pass without a lock-screen alert
create table if not exists email_quota (day date primary key, n int not null default 0);  -- marketing emails per UTC day (Resend free plan)

-- A0 Safety (19 Dec 2026): every backup and restore test, for the admin page.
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
-- A1 (19 Dec 2026): loyalty rules and Business settings. Add-only: existing businesses keep working as before
-- (approval 'auto', open every day, Europe/London, We miss you cooldown 14 days).
alter table businesses add column if not exists approval_mode text not null default 'auto';   -- auto | staff
alter table businesses add column if not exists qualify_kind text not null default 'any';      -- any | item | min_spend
alter table businesses add column if not exists qualify_item text;                             -- e.g. "Hot drinks", "Premium car wash"
alter table businesses add column if not exists qualify_min_pence int;                         -- e.g. 500 = spend £5 or more
alter table businesses add column if not exists programme_terms text;                          -- extra terms shown to customers and staff
alter table businesses add column if not exists open_days int not null default 127;            -- bits Mon=1 .. Sun=64
alter table businesses add column if not exists timezone text not null default 'Europe/London'; -- hidden; admins can correct
alter table businesses add column if not exists winback_cooldown_days int not null default 14; -- 14 | 21 | 30
create table if not exists closures (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  start_date  date not null,
  end_date    date not null,
  note        text,
  created_at  timestamptz not null default now(),
  removed_at  timestamptz,               -- kept for history and past reports
  check (end_date >= start_date)
);
create index if not exists closures_business_idx on closures(business_id, start_date);
`;
