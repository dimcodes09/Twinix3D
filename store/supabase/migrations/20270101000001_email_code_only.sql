-- The admin opens with the emailed code alone, without an authenticator app.
-- So a session only counts as staff when it was opened through our own admin page. The same person's customer session does not,
-- and neither does a code guessed straight at the login service, past the limits of our page.
create table private.staff_sessions (session_id uuid primary key, opened_at timestamptz not null default now());

-- Called by our server right after a right code. Only for a brand-new session, so an old one can never be made longer.
create function public.open_admin(p_session uuid) returns public.staff_role language plpgsql security definer set search_path = '' as $$
declare r public.staff_role;
begin
  select s.role into r from auth.sessions e join public.staff s on s.user_id = e.user_id where e.id = p_session and s.active and e.created_at > now() - interval '5 minutes';
  if r is null then return null; end if;
  delete from private.staff_sessions where opened_at < now() - interval '12 hours';
  insert into private.staff_sessions (session_id) values (p_session) on conflict do nothing;
  return r;
end $$;
grant execute on function public.open_admin to service_role;

-- Still the one place that decides who is staff: switched on, still signed in, and let in by the admin page within the last 12 hours.
create or replace function private.staff_role() returns public.staff_role language sql stable security definer set search_path = '' as $$
  select s.role from public.staff s
  where s.user_id = auth.uid() and s.active
    and exists (select 1 from auth.sessions e join private.staff_sessions o on o.session_id = e.id
                where e.id = (auth.jwt() ->> 'session_id')::uuid and e.user_id = s.user_id and o.opened_at > now() - interval '12 hours')
$$;

-- Switching a person off ends their sign-ins for good. Switched on again, they need a new code.
create function private.shut_out() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from private.staff_sessions o using auth.sessions e where e.id = o.session_id and e.user_id = new.user_id; return null; end $$;
create trigger shut_out after update on public.staff for each row when (old.active and not new.active) execute function private.shut_out();
