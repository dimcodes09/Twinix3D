-- Photo to 3D. A customer's photo becomes a 3D model that never leaves us: they only ever get pictures of it.
-- The files live in their own storage, "solids", under m/<id>/. Never in "requests": there, customers may download what belongs to their request.

alter table public.shop_settings add photo3d boolean not null default false, add photo3d_daily int not null default 6 check (photo3d_daily between 0 and 50); -- off: only owners can try it
grant update (photo3d, photo3d_daily) on public.shop_settings to authenticated;

create table public.photo_models (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null, email text not null default '', -- the email is wiped together with the files
  person text not null check (person ~ '^[0-9a-f]{64}$'), -- fingerprint of the email without its dots and +words, so one person counts once
  status text not null default 'new' check (status in ('new', 'waiting', 'making', 'drawing', 'ready', 'failed')), -- new: the photo is still on its way
  name text not null check (char_length(name) between 1 and 120), type text not null check (type in ('image/jpeg', 'image/png', 'image/webp')),
  tries int not null default 0, run uuid, started_at timestamptz, problem text not null default '' check (char_length(problem) <= 200),
  box real[] check (cardinality(box) = 3), vol real, area real,  -- width, height and depth, cm3 and cm2, all for a model whose longest side is 100 mm
  tris int, parts int, holes int,                       -- what the owner has to know before printing
  request_id uuid unique references public.quote_requests on delete set null, tall int check (tall between 20 and 400), -- the longest side in mm, as the customer asked
  going boolean not null default false, gone_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index photo_models_user on public.photo_models (user_id, created_at desc);
create index photo_models_person on public.photo_models (person, created_at desc);
create index photo_models_created on public.photo_models (created_at desc);
create trigger touch before update on public.photo_models for each row execute function private.touch();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('solids', 'solids', false, 41943040, array['model/gltf-binary', 'image/jpeg', 'image/png', 'image/webp']);
create policy "owner reads solids" on storage.objects for select to authenticated using (bucket_id = 'solids' and (select private.staff_role()) = 'owner'); -- nobody else, not even the customer whose photo it was

alter table public.photo_models enable row level security;
grant select (id, user_id, email, status, name, type, tries, problem, box, vol, area, tris, parts, holes, request_id, tall, gone_at, created_at) on public.photo_models to authenticated;
grant select on public.photo_models to service_role;
create policy "own models" on public.photo_models for select to authenticated using (user_id = (select auth.uid()));
create policy "owner sees models" on public.photo_models for select to authenticated using ((select private.staff_role()) = 'owner');

-- ---------- who may start one ----------
-- an owner who shops here with the same email. Opens the trial, nothing else
create function private.owner_shops(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u join public.staff s on s.email = u.email where u.id = p_user and s.role = 'owner' and s.active) $$;
-- '' = yes. shared: the maker is somebody else's, so no customer photo may go there
create function private.photo_no(p_user uuid, p_person text, p_shared boolean) returns text language plpgsql stable security definer set search_path = '' as $$
declare s public.shop_settings; boss boolean := private.owner_shops(p_user);
begin
  select * into s from public.shop_settings;
  if not boss and (not s.photo3d or p_shared) then return 'closed'; end if;
  if p_person is null then return ''; end if; -- not signed in yet
  if exists (select 1 from public.photo_models where person = p_person and (status in ('waiting', 'making', 'drawing') or (status = 'new' and created_at > now() - interval '10 minutes'))) then return 'busy'; end if;
  if not boss then
    if (select count(*) filter (where status = 'ready') >= 1 or count(*) >= 3 from public.photo_models where person = p_person and created_at > now() - interval '1 day') then return 'today'; end if; -- a photo that did not work does not use up the day
    if (select count(*) from public.photo_models where person = p_person and status = 'ready' and request_id is null and created_at > now() - interval '180 days') >= 3 then return 'unsent'; end if; -- three models, and never asked for a price
  end if;
  if (select coalesce(sum(greatest(tries, 1)), 0) from public.photo_models where created_at > now() - interval '1 day' and (tries > 0 or status = 'waiting' or created_at > now() - interval '10 minutes')) >= s.photo3d_daily
    or exists (select 1 from public.photo_models where problem = 'quota' and updated_at > now() - interval '2 hours') then return 'full'; end if;
  return '';
end $$;
-- what the page shows. The files are not mentioned anywhere in it
create function public.photo_state(p_user uuid, p_person text, p_shared boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('no', private.photo_no(p_user, p_person, p_shared), 'models', case when p_user is null then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'status', m.status, 'name', m.name, 'box', m.box, 'vol', m.vol, 'area', m.area,
      'ahead', case when m.status = 'waiting' then (select count(*) from public.photo_models x where x.status in ('waiting', 'making', 'drawing') and x.created_at < m.created_at) end) order by m.created_at desc), '[]')
    from (select * from public.photo_models where user_id = p_user and request_id is null and not going and gone_at is null and status <> 'new' and (status <> 'failed' or updated_at > now() - interval '1 hour') order by created_at desc limit 3) m) end) $$;

create function public.add_photo(p_user uuid, p_person text, p_shared boolean, p_name text, p_type text) returns uuid language plpgsql security definer set search_path = '' as $$
declare no text; f uuid;
begin
  perform pg_advisory_xact_lock(7003);
  no := private.photo_no(p_user, p_person, p_shared); if no <> '' then raise exception '%', no; end if;
  insert into public.photo_models (user_id, email, person, name, type) select u.id, u.email, p_person, p_name, p_type from auth.users u where u.id = p_user returning id into f;
  if f is null then raise exception 'closed'; end if; return f;
end $$;
create function public.photo_here(p_id uuid) returns void language sql security definer set search_path = '' as $$ update public.photo_models set status = 'waiting' where id = p_id and status = 'new' $$;
create function public.drop_photo(p_id uuid) returns void language sql security definer set search_path = '' as $$ delete from public.photo_models where id = p_id and status = 'new' $$;

-- ---------- the queue. One at a time for the whole shop. run: only whoever holds it can hand in the result, so a slow old try cannot overwrite a new one ----------
create function public.claim_photo() returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.photo_models;
begin
  perform pg_advisory_xact_lock(7003);
  update public.photo_models set status = case when tries >= 2 then 'failed' else 'waiting' end, problem = 'no answer', run = null where status in ('making', 'drawing') and started_at < now() - interval '7 minutes'; -- the server stopped in the middle of it
  if exists (select 1 from public.photo_models where status in ('making', 'drawing')) then return null; end if;
  update public.photo_models set status = 'making', run = gen_random_uuid(), tries = tries + 1, started_at = now(), problem = '' where id = (select x.id from public.photo_models x where x.status = 'waiting' and not x.going order by x.created_at limit 1) returning * into m;
  return case when m.id is not null then jsonb_build_object('id', m.id, 'run', m.run, 'type', m.type) end;
end $$;
-- p: status drawing, or ready with box, vol, area, tris, parts and holes, or failed with problem and again. false: it is not this one's turn any more
create function public.photo_step(p_id uuid, p_run uuid, p jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.photo_models set status = case when p ->> 'status' = 'failed' and (p ->> 'again')::boolean and tries < 2 then 'waiting' else p ->> 'status' end, problem = left(coalesce(p ->> 'problem', ''), 200), run = case when p ->> 'status' = 'drawing' then run end,
      box = case when p ? 'box' then array(select jsonb_array_elements_text(p -> 'box')::real) end, vol = (p ->> 'vol')::real, area = (p ->> 'area')::real, tris = (p ->> 'tris')::int, parts = (p ->> 'parts')::int, holes = (p ->> 'holes')::int
    where id = p_id and run = p_run and status in ('making', 'drawing') and p ->> 'status' in ('drawing', 'ready', 'failed');
  return found;
end $$;

-- ---------- deleting. After 7 days if no price was asked, or together with the files of its request ----------
create function public.old_photos(p_max int) returns table (id uuid) language sql security definer set search_path = '' as $$
  update public.photo_models set going = true where id in (
    select m.id from public.photo_models m left join public.quote_requests r on r.id = m.request_id where m.gone_at is null and case when m.going then true
        when m.status = 'new' then m.created_at < now() - interval '1 hour' when r.id is null then m.created_at < now() - interval '7 days' or m.user_id is null
        else r.updated_at < now() - interval '90 days' and not exists (select 1 from public.orders o where o.asked = r.no and o.paid_at is not null and (o.status not in ('delivered', 'returned', 'cancelled') or o.updated_at > now() - interval '90 days'))
          and not exists (select 1 from public.quotes q where q.request_id = r.id and q.status = 'open' and q.ends_at > now() - interval '90 days') end
    order by m.created_at limit p_max for update of m skip locked) returning id $$;
create function public.forget_photos(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$
  update public.photo_models set gone_at = now(), email = '', name = 'deleted', run = null, status = case when status in ('ready', 'failed') then status else 'failed' end where id = any (p_ids) and going $$; -- the line stays, or the limits could be reset by waiting
-- the owner's Delete button. The files go first, see lib/server/photo3d.ts
create function public.remove_photo(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  update public.photo_models set going = true where id = p_id and gone_at is null and request_id is null and status in ('ready', 'failed'); if not found then raise exception 'not_possible'; end if;
end $$;
grant execute on function public.photo_state, public.add_photo, public.photo_here, public.drop_photo, public.claim_photo, public.photo_step, public.old_photos, public.forget_photos to service_role;
grant execute on function public.remove_photo to authenticated;

-- ---------- asking for a price for one. As before, and now with p: solid (id) and tall (mm) ----------
create or replace function public.add_request(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.quote_requests; pr public.products; sz jsonb; f uuid[] := array(select jsonb_array_elements_text(p -> 'files')::uuid);
begin
  perform pg_advisory_xact_lock(7003);
  select * into r from public.quote_requests where key_hash = p ->> 'key_hash';
  if found then return jsonb_build_object('no', r.no, 'changed', r.request <> p ->> 'request'); end if; -- a double click, or the first press did arrive after all
  if (select count(*) from public.quote_requests x where x.status in ('new', 'withdrawn') and x.created_at > now() - interval '7 days' and (x.phone = p ->> 'phone' or x.email = p ->> 'email')) >= 5 then raise exception 'too_many'; end if;
  if p ->> 'slug' <> '' then
    select * into pr from public.products where slug = p ->> 'slug' and live; if not found then raise exception 'gone'; end if;
    sz := pr.sizes -> (p ->> 'size')::int; if sz is null or not exists (select 1 from jsonb_array_elements(pr.materials) m where m ->> 'id' = p ->> 'mat') then raise exception 'gone'; end if;
  end if;
  insert into public.quote_requests (user_id, key_hash, request, kind, email, phone, name, company, gstin, pin, product_id, slug, title, colour, exact, mat, size, size_name, scale, grams, qty, needed_by, notes)
    values ((p ->> 'user_id')::uuid, p ->> 'key_hash', p ->> 'request', case when pr.id is not null or (p ->> 'qty')::int >= 20 then 'bulk' else 'custom' end, p ->> 'email', p ->> 'phone', p ->> 'name', p ->> 'company', p ->> 'gstin', p ->> 'pin',
      pr.id, coalesce(pr.slug, ''), coalesce(pr.name, p ->> 'title'), p ->> 'colour', p ->> 'exact', p ->> 'mat', case when pr.id is null then 0 else (p ->> 'size')::int end, coalesce(sz ->> 'name', p ->> 'size_name'), (p ->> 'scale')::int, (p ->> 'grams')::int, (p ->> 'qty')::int, (p ->> 'needed_by')::date, p ->> 'notes') returning * into r;
  perform private.attach(r.id, null, r.key_hash, f);
  if p ->> 'solid' is not null then
    update public.photo_models set request_id = r.id, tall = (p ->> 'tall')::int where id = (p ->> 'solid')::uuid and user_id = r.user_id and status = 'ready' and request_id is null and not going and gone_at is null;
    if not found then raise exception 'solid'; end if; -- somebody else's, used already, or its time is up
  end if;
  if pr.id is null and not exists (select 1 from public.quote_files where request_id = r.id and kind <> 'look') then raise exception 'files'; end if;
  perform private.write(r.id, 'asked', r.email); perform private.write_owners(r.id, 'ask');
  return jsonb_build_object('no', r.no);
end $$;

-- whoever prints also gets the model made from a photo. The route turns it into an STL in the right size
create or replace function public.print_files(p_job bigint default null) returns table (job_id bigint, bucket text, path text, name text) language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(private.staff_role() not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  return query select j.id, 'originals', x.original, coalesce(x.original_name, 'model.stl') from public.print_jobs j join public.product_private x on x.product_id = j.product_id where j.status in ('waiting', 'printing') and x.original is not null and (p_job is null or j.id = p_job)
    union all select j.id, 'requests', 'r/' || f.id, f.name from public.print_jobs j join public.quote_requests r on r.no = j.asked join public.quote_files f on f.request_id = r.id where j.status in ('waiting', 'printing') and f.kind = 'model' and f.ready and f.gone_at is null and (p_job is null or j.id = p_job)
    union all select j.id, 'solids', 'm/' || m.id || '/model.glb?' || coalesce(m.tall, 100), 'from-photo-' || coalesce(m.tall, 100) || 'mm.stl' from public.print_jobs j join public.quote_requests r on r.no = j.asked join public.photo_models m on m.request_id = r.id where j.status in ('waiting', 'printing') and m.gone_at is null and not m.going and (p_job is null or j.id = p_job);
end $$;
