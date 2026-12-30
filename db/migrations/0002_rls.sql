-- Row level security. The web server connects as the table owner for trusted system work (webhooks, jobs)
-- and drops to app_user / app_anon with SET LOCAL ROLE for every request made on behalf of a person.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_anon') then create role app_anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user nologin; end if;
  execute format('grant app_anon, app_user to %I', current_user);
end $$;

create schema seconds_private;
create function seconds_private.uid() returns uuid language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid $$;
grant usage on schema public, seconds_private to app_anon, app_user;
grant execute on function seconds_private.uid() to app_anon, app_user;

do $$ declare t text; begin
  foreach t in array array['profiles','login_tokens','sessions','time_slots','reservations','media_assets','moment_versions','orders',
    'payment_events','gifts','reports','analytics_events','admin_audit_logs','notification_jobs','dev_mailbox','video_exports',
    'rate_limits','availability_state'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public', t);
  end loop;
end $$;
-- Hosted Postgres platforms expose the public schema over an HTTP API. Make sure functions are not callable from it.
revoke execute on function acquire_hold(int,uuid,int,text,int,int,boolean) from public;

-- Everyone: approved public stories only, through the view.
grant select on public_moments to app_anon, app_user;

-- Signed-in people: their own rows only.
grant select on profiles, reservations, moment_versions, media_assets, orders, gifts, video_exports to app_user;
grant update (display_name, timezone, preferred_time_format, notify_renewal, notify_product) on profiles to app_user;
grant insert (reservation_id, display_name, headline, message, category, image_asset_id, external_url, location, dedication, moderation_status) on moment_versions to app_user;
grant update (visibility) on reservations to app_user;

create policy profiles_self on profiles for select to app_user using (id = seconds_private.uid());
create policy profiles_self_update on profiles for update to app_user using (id = seconds_private.uid()) with check (id = seconds_private.uid());
create policy reservations_own on reservations for select to app_user using (user_id = seconds_private.uid());
create policy reservations_own_visibility on reservations for update to app_user
  using (user_id = seconds_private.uid() and state in ('PAID_PENDING_REVIEW','ACTIVE')) with check (user_id = seconds_private.uid());
create policy versions_own on moment_versions for select to app_user
  using (exists (select 1 from reservations r where r.id = reservation_id and r.user_id = seconds_private.uid()));
create policy versions_own_insert on moment_versions for insert to app_user
  with check (moderation_status in ('draft','pending')
    and exists (select 1 from reservations r where r.id = reservation_id and r.user_id = seconds_private.uid() and r.state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE')));
create policy media_own on media_assets for select to app_user using (user_id = seconds_private.uid());
create policy orders_own on orders for select to app_user using (user_id = seconds_private.uid());
create policy gifts_sender on gifts for select to app_user using (sender_id = seconds_private.uid() or redeemed_by = seconds_private.uid());
create policy videos_own on video_exports for select to app_user
  using (exists (select 1 from moment_versions v join reservations r on r.id = v.reservation_id where v.id = version_id and r.user_id = seconds_private.uid()));
-- No policies exist for the remaining tables, so app_user and app_anon can never see them.
