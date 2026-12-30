-- Core schema. Plain PostgreSQL 15+, no extensions required.

create table profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  display_name text not null default '' check (char_length(display_name) <= 40),
  timezone text not null default 'UTC',
  preferred_time_format text not null default '24h' check (preferred_time_format in ('12h','24h')),
  role text not null default 'member' check (role in ('member','admin')),
  notify_renewal boolean not null default true,
  notify_product boolean not null default false,
  referral_code text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on profiles (lower(email));

create table login_tokens (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_digest text not null unique,
  code_digest text not null,
  attempts int not null default 0,
  next_path text not null default '/dashboard',
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index login_tokens_email_idx on login_tokens (lower(email), created_at desc);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  token_digest text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);

-- Sparse: a row exists only when an administrator changed something about a second.
create table time_slots (
  second_of_day int primary key check (second_of_day between 0 and 86399),
  pricing_tier text not null check (pricing_tier in ('standard','pattern','repeating','premium','iconic')),
  price_override int check (price_override >= 0),
  administrative_status text not null default 'open' check (administrative_status in ('open','blocked')),
  updated_at timestamptz not null default now()
);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  second_of_day int not null check (second_of_day between 0 and 86399),
  user_id uuid not null references profiles(id),
  state text not null check (state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE','EXPIRED','CANCELLED','REFUNDED')),
  start_at timestamptz,
  end_at timestamptz,
  hold_expires_at timestamptz,
  price_minor int not null check (price_minor >= 0),
  currency text not null,
  visibility text not null default 'public' check (visibility in ('public','unlisted','private')),
  is_gift boolean not null default false,
  is_demo boolean not null default false,
  close_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at is null or end_at > start_at),
  check (state not in ('HELD','PAYMENT_PENDING') or hold_expires_at is not null),
  check (state not in ('PAID_PENDING_REVIEW','ACTIVE') or (start_at is not null and end_at is not null))
);
-- THE critical rule: at most one live claim per second, enforced by the database itself.
create unique index reservations_one_live_per_second on reservations (second_of_day)
  where state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE');
create index reservations_user_idx on reservations (user_id, created_at desc);
create index reservations_hold_idx on reservations (hold_expires_at) where state in ('HELD','PAYMENT_PENDING');
create index reservations_end_idx on reservations (end_at) where state in ('ACTIVE','PAID_PENDING_REVIEW');

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  anon_owner text,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes int not null check (size_bytes > 0),
  width int not null,
  height int not null,
  alt_text text not null default '' check (char_length(alt_text) <= 160),
  processing_status text not null default 'ready' check (processing_status in ('processing','ready','deleted')),
  created_at timestamptz not null default now()
);
create index media_assets_user_idx on media_assets (user_id);

create table moment_versions (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references reservations(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  headline text not null check (char_length(headline) between 1 and 80),
  message text not null default '' check (char_length(message) <= 280),
  category text not null check (category in ('love','family','memory','birthday','achievement','creator','business','other')),
  image_asset_id uuid references media_assets(id) on delete set null,
  external_url text check (external_url ~* '^https?://'),
  location text check (char_length(location) <= 80),
  dedication text check (char_length(dedication) <= 80),
  moderation_status text not null default 'draft'
    check (moderation_status in ('draft','pending','approved','rejected','changes_requested','superseded','removed')),
  moderation_reason text,
  moderation_category text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index moment_versions_res_idx on moment_versions (reservation_id, created_at desc);
create unique index moment_versions_one_approved on moment_versions (reservation_id) where moderation_status = 'approved';
create index moment_versions_queue_idx on moment_versions (created_at) where moderation_status = 'pending';

create table orders (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references reservations(id),
  user_id uuid not null references profiles(id),
  kind text not null default 'purchase' check (kind in ('purchase','renewal')),
  amount_minor int not null check (amount_minor >= 0),
  tax_minor int not null default 0,
  refunded_minor int not null default 0 check (refunded_minor >= 0),
  currency text not null,
  provider text not null,
  provider_checkout_id text unique,
  provider_payment_id text unique,
  checkout_url text,
  payment_status text not null default 'created'
    check (payment_status in ('created','pending','paid','failed','cancelled','expired','refund_pending','partially_refunded','refunded')),
  refund_reason text,
  terms_version text not null,
  referral_code text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index orders_user_idx on orders (user_id, created_at desc);
create index orders_res_idx on orders (reservation_id);

create table payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  order_id uuid references orders(id),
  processing_status text not null default 'received' check (processing_status in ('received','processed','ignored','failed')),
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);

create table gifts (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique references reservations(id) on delete cascade,
  sender_id uuid references profiles(id) on delete set null,
  sender_name text not null check (char_length(sender_name) <= 40),
  recipient_name text not null default '' check (char_length(recipient_name) <= 40),
  private_message text not null default '' check (char_length(private_message) <= 600),
  redemption_token_digest text unique,
  redemption_status text not null default 'unsent' check (redemption_status in ('unsent','sent','redeemed')),
  expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references moment_versions(id) on delete cascade,
  reason text not null check (reason in ('illegal','harassment','impersonation','sexual','personal_info','fraud','dangerous_link','copyright','spam')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','upheld','dismissed')),
  resolution text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index reports_open_idx on reports (created_at) where status = 'open';

create table analytics_events (
  id bigint generated always as identity primary key,
  reservation_id uuid references reservations(id) on delete cascade,
  event_type text not null,
  anonymous_session_reference text not null,
  source text,
  occurred_at timestamptz not null default now()
);
create index analytics_res_idx on analytics_events (reservation_id, event_type);
create index analytics_type_idx on analytics_events (event_type, occurred_at);

create table admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index audit_created_idx on admin_audit_logs (created_at desc);

create table notification_jobs (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid references reservations(id) on delete cascade,
  recipient text not null,
  notification_type text not null,
  payload jsonb not null default '{}',
  dedupe_key text not null unique,
  scheduled_at timestamptz not null default now(),
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','cancelled')),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz
);
create index notification_due_idx on notification_jobs (scheduled_at) where status = 'queued';

-- Development mail transport only. Nothing writes here in production.
create table dev_mailbox (
  id uuid primary key default gen_random_uuid(),
  recipient text not null, subject text not null, html text not null, body_text text not null,
  created_at timestamptz not null default now()
);

create table video_exports (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null unique references moment_versions(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','rendering','ready','failed')),
  storage_path text, progress int not null default 0, attempts int not null default 0, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table rate_limits (
  bucket text primary key, hits int not null, resets_at timestamptz not null
);

create table availability_state (id int primary key default 1 check (id = 1), version bigint not null default 1);
insert into availability_state default values;

-- ---------------------------------------------------------------- triggers

create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on profiles for each row execute function touch_updated_at();
create trigger reservations_touch before update on reservations for each row execute function touch_updated_at();

-- Mirrors lib/reservation-state.ts.
create function reservations_guard() returns trigger language plpgsql as $$
begin
  if new.second_of_day <> old.second_of_day then raise exception 'A reservation can never move to another second'; end if;
  if new.state <> old.state and not (case old.state
    when 'HELD' then new.state in ('PAYMENT_PENDING','CANCELLED')
    when 'PAYMENT_PENDING' then new.state in ('PAID_PENDING_REVIEW','HELD','CANCELLED')
    when 'PAID_PENDING_REVIEW' then new.state in ('ACTIVE','CANCELLED','REFUNDED','EXPIRED')
    when 'ACTIVE' then new.state in ('EXPIRED','CANCELLED','REFUNDED','PAID_PENDING_REVIEW')
    when 'EXPIRED' then new.state in ('ACTIVE','REFUNDED')
    when 'CANCELLED' then new.state in ('PAID_PENDING_REVIEW','REFUNDED')
    else false end)
  then raise exception 'Illegal reservation transition % -> %', old.state, new.state; end if;
  return new;
end $$;
create trigger reservations_guard before update on reservations for each row execute function reservations_guard();

-- Any change that visitors could notice bumps one counter. Realtime fan-out watches only that counter.
-- Security definer: owners change visibility under row level security, where this table is out of reach.
create function bump_availability() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update availability_state set version = version + 1 where id = 1;
  return null;
end $$;
create trigger reservations_bump after insert or update of state, visibility, end_at or delete on reservations
  for each statement execute function bump_availability();
create trigger versions_bump after update of moderation_status on moment_versions
  for each statement execute function bump_availability();
create trigger slots_bump after insert or update or delete on time_slots
  for each statement execute function bump_availability();

-- ---------------------------------------------------------------- the only public window onto stories

create view public_moments as
  select r.id as reservation_id, v.id as version_id, r.second_of_day, r.start_at, r.end_at, r.visibility, r.is_demo,
         v.display_name, v.headline, v.message, v.category, v.image_asset_id, m.alt_text, m.width as image_width, m.height as image_height,
         v.external_url, v.location, v.dedication, coalesce(v.reviewed_at, v.created_at) as published_at
  from reservations r
  join moment_versions v on v.reservation_id = r.id and v.moderation_status = 'approved'
  left join media_assets m on m.id = v.image_asset_id and m.processing_status = 'ready'
  where r.state = 'ACTIVE' and r.end_at > now() and r.visibility in ('public','unlisted');

-- ---------------------------------------------------------------- atomic hold

create function acquire_hold(p_second int, p_user uuid, p_price int, p_currency text, p_minutes int, p_max int, p_demo boolean)
returns table (reservation_id uuid, expires_at timestamptz, outcome text) language plpgsql as $$
declare v reservations; v_count int;
begin
  -- Serialise per user (limit) and per second (allocation).
  perform pg_advisory_xact_lock(1, hashtext(p_user::text));
  perform pg_advisory_xact_lock(2, p_second);

  if exists (select 1 from time_slots t where t.second_of_day = p_second and t.administrative_status = 'blocked') then
    return query select null::uuid, null::timestamptz, 'blocked'; return;
  end if;

  -- Release a stale HELD row. PAYMENT_PENDING is never released here: it may still settle (see reconcile job).
  update reservations r set state = 'CANCELLED', close_reason = 'hold_expired'
   where r.second_of_day = p_second and r.state = 'HELD' and r.hold_expires_at <= now();
  update reservations r set state = 'EXPIRED', close_reason = 'term_ended'
   where r.second_of_day = p_second and r.state = 'ACTIVE' and r.end_at <= now()
     and not exists (select 1 from orders o where o.reservation_id = r.id and o.kind = 'renewal' and o.payment_status = 'pending' and o.created_at > now() - interval '1 hour');

  select * into v from reservations r where r.second_of_day = p_second
     and r.state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE');
  if found then
    if v.user_id = p_user and v.state in ('HELD','PAYMENT_PENDING') then
      return query select v.id, v.hold_expires_at, 'existing'; return;
    end if;
    return query select null::uuid, null::timestamptz, case when v.state in ('HELD','PAYMENT_PENDING') then 'held' else 'reserved' end; return;
  end if;

  select count(*) into v_count from reservations r
   where r.user_id = p_user and (r.state = 'PAYMENT_PENDING' or (r.state = 'HELD' and r.hold_expires_at > now()));
  if v_count >= p_max then return query select null::uuid, null::timestamptz, 'too_many'; return; end if;

  begin
    insert into reservations (second_of_day, user_id, state, hold_expires_at, price_minor, currency, is_demo)
    values (p_second, p_user, 'HELD', now() + make_interval(mins => p_minutes), p_price, p_currency, p_demo) returning * into v;
  exception when unique_violation then
    return query select null::uuid, null::timestamptz, 'held'; return;
  end;
  return query select v.id, v.hold_expires_at, 'created';
end $$;
