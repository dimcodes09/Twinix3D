-- Step 2: customers, staff, shop rules, change log and attempt limits.
-- Every table is closed by default. Each grant and policy below opens exactly one thing.

create schema if not exists private;                    -- never reachable from the web
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges revoke execute on functions from public;

create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ---------- customers ----------
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  phone text not null default '' check (phone = '' or phone ~ '^[6-9][0-9]{9}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  line text not null check (char_length(line) between 5 and 200),
  city text not null check (char_length(city) between 2 and 60),
  state text not null check (char_length(state) between 2 and 60),
  pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  is_default boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index addresses_user on public.addresses (user_id);
create unique index addresses_one_default on public.addresses (user_id) where is_default;
create trigger touch before update on public.profiles for each row execute function private.touch();
create trigger touch before update on public.addresses for each row execute function private.touch();

alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
create policy "own profile" on public.profiles for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own addresses" on public.addresses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- name, phone and address are saved together or not at all
create function public.save_details(p_name text, p_phone text, p_line text, p_city text, p_state text, p_pin text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.profiles (user_id, name, phone) values (auth.uid(), p_name, p_phone)
    on conflict (user_id) do update set name = excluded.name, phone = excluded.phone;
  if p_line = '' then
    delete from public.addresses where user_id = auth.uid() and is_default;
  else
    insert into public.addresses (user_id, line, city, state, pin) values (auth.uid(), p_line, p_city, p_state, p_pin)
      on conflict (user_id) where is_default do update set line = excluded.line, city = excluded.city, state = excluded.state, pin = excluded.pin;
  end if;
end $$;
grant execute on function public.save_details to authenticated;

-- ---------- staff ----------
create type public.staff_role as enum ('owner', 'maker', 'packer');
create table public.staff (
  user_id uuid primary key references auth.users on delete restrict,
  email text not null unique check (email = lower(email)),
  role public.staff_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.staff for each row execute function private.touch();

-- The one place that decides who is staff: switched on, still signed in, and passed the authenticator step
-- within the last 12 hours with the authenticator they have now. Resetting an authenticator ends old sessions at once.
create function private.staff_role() returns public.staff_role language sql stable security definer set search_path = '' as $$
  select s.role from public.staff s
  where s.user_id = auth.uid() and s.active and auth.jwt() ->> 'aal' = 'aal2'
    and exists (select 1 from auth.sessions e where e.id = (auth.jwt() ->> 'session_id')::uuid and e.user_id = s.user_id)
    and exists (select 1 from jsonb_array_elements(auth.jwt() -> 'amr') m
                join auth.mfa_factors f on f.user_id = s.user_id and f.status = 'verified'
                where m ->> 'method' = 'totp' and to_timestamp((m ->> 'timestamp')::bigint) > now() - interval '12 hours'
                  and to_timestamp((m ->> 'timestamp')::bigint) >= date_trunc('second', f.created_at))
$$;
grant execute on function private.staff_role to authenticated;
create function public.my_role() returns public.staff_role language sql stable security invoker set search_path = '' as $$ select private.staff_role() $$;
grant execute on function public.my_role to authenticated;

alter table public.staff enable row level security;
grant select, insert, update (role, active) on public.staff to authenticated;
grant select, insert, update on public.staff to service_role;
create policy "owner sees staff" on public.staff for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner adds staff" on public.staff for insert to authenticated with check ((select private.staff_role()) = 'owner');
create policy "owner changes staff" on public.staff for update to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');

create function private.keep_an_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7001);                  -- two owners cannot switch each other off at the same moment
  if not exists (select 1 from public.staff where role = 'owner' and active) then
    raise exception 'last_owner' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger keep_an_owner after update or delete on public.staff for each row execute function private.keep_an_owner();

-- ---------- shop rules (one row) ----------
create table public.shop_settings (
  id boolean primary key default true check (id),
  name text not null default 'Twinix 3D' check (char_length(name) between 2 and 40),
  whatsapp text not null default '' check (whatsapp = '' or whatsapp ~ '^[1-9][0-9]{9,14}$'),
  free_shipping_from int not null default 999 check (free_shipping_from between 0 and 100000),
  shipping int not null default 59 check (shipping between 0 and 5000),
  cod_limit int not null default 2000 check (cod_limit between 0 and 50000),
  prepaid_off int not null default 5 check (prepaid_off between 0 and 50),
  updated_at timestamptz not null default now()
);
insert into public.shop_settings default values;
create trigger touch before update on public.shop_settings for each row execute function private.touch();
alter table public.shop_settings enable row level security;
grant select on public.shop_settings to anon, authenticated;
grant update (name, whatsapp, free_shipping_from, shipping, cod_limit, prepaid_off) on public.shop_settings to authenticated;
create policy "everyone reads the shop rules" on public.shop_settings for select to anon, authenticated using (true);
create policy "owner changes the shop rules" on public.shop_settings for update to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');

-- ---------- change log: can be added to and read, never edited ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_email text,
  action text not null,
  target text not null default '',
  detail jsonb not null default '{}'
);
create index audit_log_at on public.audit_log (at desc);
alter table public.audit_log enable row level security;
grant select on public.audit_log to authenticated;
grant insert on public.audit_log to service_role;
create policy "owner reads the log" on public.audit_log for select to authenticated using ((select private.staff_role()) = 'owner');

create function private.log_is_permanent() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'the change log cannot be edited'; end $$;
create trigger permanent before update or delete on public.audit_log for each row execute function private.log_is_permanent();
create trigger permanent_all before truncate on public.audit_log for each statement execute function private.log_is_permanent();

create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end; becomes jsonb := to_jsonb(new); changed jsonb;
begin
  select coalesce(jsonb_object_agg(k, jsonb_build_array(was -> k, becomes -> k)), '{}') into changed
    from jsonb_object_keys(becomes) k where k not in ('id', 'user_id', 'created_at', 'updated_at') and was -> k is distinct from becomes -> k;
  if changed <> '{}' then
    insert into public.audit_log (actor, actor_email, action, target, detail)
      values (auth.uid(), auth.jwt() ->> 'email', tg_argv[0] || case when tg_op = 'INSERT' then ' added' else ' changed' end, coalesce(becomes ->> 'email', ''), changed);
  end if;
  return null;
end $$;
create trigger audit after insert or update on public.staff for each row execute function private.audit('staff');
create trigger audit after update on public.shop_settings for each row execute function private.audit('settings');

-- ---------- attempt limits ----------
create table private.attempts (key text primary key, hits int not null, resets_at timestamptz not null);
create index attempts_resets on private.attempts (resets_at);
-- true while under the limit. Only the shop's server may call it.
create function public.take_attempt(p_key text, p_max int, p_seconds int) returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if random() < 0.02 then delete from private.attempts where resets_at < now(); end if;
  insert into private.attempts as a (key, hits, resets_at) values (p_key, 1, now() + make_interval(secs => p_seconds))
    on conflict (key) do update set hits = case when a.resets_at < now() then 1 else a.hits + 1 end,
                                    resets_at = case when a.resets_at < now() then excluded.resets_at else a.resets_at end
    returning hits into n;
  return n <= p_max;
end $$;
grant execute on function public.take_attempt to service_role;

-- used when the owner gives someone access who already shops here
create function public.user_id_of(p_email text) returns uuid language sql stable security definer set search_path = '' as $$ select id from auth.users where email = lower(p_email) $$;
grant execute on function public.user_id_of to service_role;

-- ---------- no passwords ----------
-- We sign in with emailed codes. This makes a password impossible to set, even by calling the login system directly.
create function private.no_passwords() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.encrypted_password := null; return new; end $$;
create trigger no_passwords before insert or update on auth.users for each row execute function private.no_passwords();
