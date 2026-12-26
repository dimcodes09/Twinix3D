-- Step 6: custom and bulk requests, their private files, quotes, and paying from a quote.
-- A quote never changes after it was sent. A new price is a new quote, so what a customer saw is what they pay.

-- ---------- requests ----------
create sequence public.request_no start 1001;
create table public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  no text not null unique default 'RQ' || nextval('public.request_no'),
  user_id uuid references auth.users on delete set null, -- empty for guests
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'), -- fingerprint of the secret in the customer's link
  request text not null,                                 -- fingerprint of what was asked, so a double click cannot ask twice
  kind text not null check (kind in ('custom', 'bulk')),
  status text not null default 'new' check (status in ('new', 'quoted', 'ordered', 'declined', 'withdrawn')), -- declined by us, withdrawn by the customer
  turn text default 'shop' check (turn in ('shop', 'customer')), -- who has to answer. Empty = nobody
  email text not null check (char_length(email) <= 254), phone text not null check (phone ~ '^[6-9][0-9]{9}$'), name text not null check (char_length(name) between 2 and 80),
  company text not null default '' check (char_length(company) <= 100), gstin text not null default '' check (gstin = '' or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'), pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  product_id uuid references public.products on delete set null, slug text not null default '', -- a shop product in bulk. Otherwise it is made from the files
  title text not null check (char_length(title) between 1 and 40),
  colour text not null check (char_length(colour) <= 20), exact text not null default '' check (char_length(exact) <= 80), mat text not null check (mat in ('pla', 'petg', 'resin', 'help')),
  size int not null default 0 check (size between 0 and 5), size_name text not null default '' check (char_length(size_name) <= 60),
  scale int not null default 100 check (scale between 10 and 1000), grams int check (grams between 0 and 100000), -- both and size_name as the customer's browser measured them: a hint, not a fact
  qty int not null check (qty between 1 and 99999), needed_by date, notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index quote_requests_user on public.quote_requests (user_id, created_at desc);
create index quote_requests_status on public.quote_requests (status, created_at desc);
create index quote_requests_turn on public.quote_requests (created_at desc) where turn = 'shop';
create index quote_requests_product on public.quote_requests (product_id);
create trigger touch before update on public.quote_requests for each row execute function private.touch();

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.quote_requests on delete cascade, n int not null,
  status text not null default 'open' check (status in ('open', 'replaced', 'withdrawn', 'accepted')),
  title text not null check (char_length(title) between 2 and 40), colour text not null check (char_length(colour) <= 20), mat text not null check (mat in ('pla', 'petg', 'resin')), size_name text not null check (char_length(size_name) between 1 and 60),
  qty int not null check (qty between 1 and 99999), each int not null check (each between 1 and 1000000), shipping int not null check (shipping between 0 and 100000),
  total int not null generated always as (qty * each + shipping) stored check (total between 1 and 1000000),
  days int not null check (days between 1 and 120),      -- until it leaves us
  ends_at timestamptz not null, created_at timestamptz not null default now(),
  unique (request_id, n)
);
create unique index quotes_one_open on public.quotes (request_id) where status = 'open';
create table public.quote_costs (quote_id uuid primary key references public.quotes on delete cascade, cost int not null check (cost between 0 and 1000000)); -- our making cost per piece, owner only

-- what both sides wrote. A quote is also a line here, with the note that came with it
create table public.quote_messages (
  id bigint generated always as identity primary key, request_id uuid not null references public.quote_requests on delete cascade,
  by text not null check (by in ('customer', 'shop')), say text not null default '' check (char_length(say) <= 1000), quote_id uuid references public.quotes on delete cascade, created_at timestamptz not null default now()
);
create index quote_messages_request on public.quote_messages (request_id, id);
create index quote_messages_quote on public.quote_messages (quote_id);

-- ---------- files. The file itself is in the private storage "requests", under r/<id> ----------
create table public.quote_files (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'), -- fingerprint of the secret it was uploaded with. Only the same secret can attach it
  request_id uuid references public.quote_requests on delete cascade, message_id bigint references public.quote_messages on delete cascade, -- no request yet = still on its way, or forgotten
  name text not null check (char_length(name) between 1 and 120), kind text not null check (kind in ('model', 'photo', 'look')), -- look: the picture of the 3D file as the customer saw it
  type text not null check (type in ('application/octet-stream', 'image/jpeg', 'image/png', 'image/webp')), size int not null check (size between 1 and 52428800),
  ready boolean not null default false, gone_at timestamptz, -- gone: deleted after its time, only the name is left
  visitor text not null default '', -- fingerprint of who sent it, for the daily limit. Wiped after a day
  created_at timestamptz not null default now(), check ((kind = 'model') = (type = 'application/octet-stream'))
);
create index quote_files_request on public.quote_files (request_id);
create index quote_files_message on public.quote_files (message_id);
create index quote_files_key on public.quote_files (key_hash);
create index quote_files_visitor on public.quote_files (visitor) where visitor <> '';
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('requests', 'requests', false, 52428800, array['application/octet-stream', 'image/jpeg', 'image/png', 'image/webp']);
create policy "owner reads request files" on storage.objects for select to authenticated using (bucket_id = 'requests' and (select private.staff_role()) = 'owner');

-- ---------- who may read what. Nobody writes these tables but the functions below, not even the owner ----------
alter table public.quote_requests enable row level security; alter table public.quotes enable row level security; alter table public.quote_costs enable row level security; alter table public.quote_messages enable row level security; alter table public.quote_files enable row level security;
grant select (id, no, user_id, kind, status, turn, email, phone, name, company, gstin, pin, product_id, slug, title, colour, exact, mat, size, size_name, scale, grams, qty, needed_by, notes, created_at, updated_at) on public.quote_requests to authenticated;
grant select on public.quotes, public.quote_costs, public.quote_messages to authenticated;
grant select (id, request_id, message_id, name, kind, type, size, gone_at, created_at) on public.quote_files to authenticated;
grant select on public.quote_requests, public.quotes, public.quote_messages, public.quote_files to service_role; -- guests have no session of their own
grant select on public.order_flags to service_role; -- the email "please look at order TX..." quotes them. This was missing, so that email never went out
create policy "own requests" on public.quote_requests for select to authenticated using (user_id = (select auth.uid()));
create policy "owner sees requests" on public.quote_requests for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "quotes of requests you may see" on public.quotes for select to authenticated using (exists (select 1 from public.quote_requests r where r.id = request_id));
create policy "messages of requests you may see" on public.quote_messages for select to authenticated using (exists (select 1 from public.quote_requests r where r.id = request_id));
create policy "files of requests you may see" on public.quote_files for select to authenticated using (exists (select 1 from public.quote_requests r where r.id = request_id));
create policy "owner only" on public.quote_costs for select to authenticated using ((select private.staff_role()) = 'owner');

-- ---------- an order can come from a quote ----------
alter table public.orders add quote_id uuid unique references public.quotes on delete restrict, add asked text references public.quote_requests (no) on delete restrict, add check ((quote_id is null) = (asked is null)), add check (quote_id is null or (pay = 'online' and coupon is null and coupon_off = 0 and prepaid_off = 0));
grant select (quote_id, asked) on public.orders to authenticated;
alter table public.order_items drop constraint order_items_qty_check, add constraint order_items_qty_check check (qty between 1 and 99999); -- the bag still stops at 19: see place_order

-- ---------- emails about requests wait in the same line as those about orders ----------
alter table public.emails alter order_id drop not null, add request_id uuid references public.quote_requests on delete cascade, add constraint emails_about check (num_nonnulls(order_id, request_id) = 1),
  drop constraint emails_kind_check, add constraint emails_kind_check check (case when request_id is null then kind in ('received', 'confirmed', 'shipped', 'tracking', 'delivered', 'cancelled', 'alert', 'look') else kind in ('asked', 'quote', 'answer', 'sorry', 'link', 'ask', 'question') end); -- the last two of each go to the owner
create unique index emails_request on public.emails (request_id, kind, to_email);
drop policy "owner sees all, packer sees the customer's" on public.emails;
create policy "owner sees all, packer sees the customer's" on public.emails for select to authenticated using ((select private.staff_role()) = 'owner' or ((select private.staff_role()) = 'packer' and order_id is not null and kind not in ('alert', 'look')));

-- the newest news replaces what has not gone out yet
create function private.write(p_request uuid, p_kind text, p_to text) returns void language sql security definer set search_path = '' as $$
  insert into public.emails as e (request_id, kind, to_email) values (p_request, p_kind, p_to) on conflict (request_id, kind, to_email) do update set status = 'waiting', tries = 0, first_at = null, again = e.again + 1, next_at = now(), problem = '' $$;
create function private.write_owners(p_request uuid, p_kind text) returns void language sql security definer set search_path = '' as $$
  select private.write(p_request, p_kind, s.email) from public.staff s where s.role = 'owner' and s.active $$;
-- the same question as private.fits, for a letter about a request
create function private.fits_request(p_kind text, r public.quote_requests) returns boolean language sql stable security definer set search_path = '' as $$
  select case p_kind when 'asked' then r.status = 'new' when 'sorry' then r.status = 'declined' when 'answer' then r.status <> 'withdrawn' when 'ask' then r.status = 'new'
    when 'quote' then r.status = 'quoted' and exists (select 1 from public.quotes q where q.request_id = r.id and q.status = 'open' and q.ends_at > now()) else true end $$;
drop function public.claim_emails(int);
create function public.claim_emails(p_max int) returns table (id bigint, order_id uuid, request_id uuid, kind text, to_email text, tries int, again int) language plpgsql security definer set search_path = '' as $$
begin
  delete from public.emails e using public.orders o where o.id = e.order_id and e.status = 'waiting' and e.next_at <= now() and not private.fits(e.kind, o.status);
  delete from public.emails e using public.quote_requests r where r.id = e.request_id and e.status = 'waiting' and e.next_at <= now() and not private.fits_request(e.kind, r);
  update public.emails e set status = 'failed', problem = case when e.problem = '' then 'No answer from the email service.' else e.problem end where e.status = 'waiting' and e.next_at <= now() and (e.tries >= 7 or e.first_at < now() - interval '23 hours');
  return query update public.emails e set tries = e.tries + 1, first_at = coalesce(e.first_at, now()), next_at = now() + (array['2 minutes', '10 minutes', '1 hour', '3 hours', '6 hours', '12 hours', '10 minutes'])[e.tries + 1]::interval
    where e.id in (select x.id from public.emails x where x.status = 'waiting' and x.next_at <= now() order by x.id limit p_max for update skip locked) returning e.id, e.order_id, e.request_id, e.kind, e.to_email, e.tries, e.again;
end $$;
grant execute on function public.claim_emails to service_role;
create or replace function public.send_again(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if coalesce(r not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  update public.emails e set status = 'waiting', tries = 0, first_at = null, again = e.again + 1, next_at = now(), problem = '' where e.id = p_id and e.status <> 'waiting'
    and (exists (select 1 from public.orders o where o.id = e.order_id and private.fits(e.kind, o.status) and (r = 'owner' or e.kind not in ('alert', 'look'))) or (r = 'owner' and exists (select 1 from public.quote_requests q where q.id = e.request_id and private.fits_request(e.kind, q))));
  if not found then raise exception 'not_possible'; end if;
end $$;

-- ---------- uploading. Only the shop's server may call these: it has looked at what is inside the file ----------
create function public.add_file(p_key_hash text, p_name text, p_kind text, p_type text, p_size int, p_visitor text) returns uuid language plpgsql security definer set search_path = '' as $$
declare f uuid; n int; b bigint;
begin
  perform pg_advisory_xact_lock(7003);
  select count(*), coalesce(sum(size), 0) into n, b from public.quote_files where key_hash = p_key_hash;
  if n >= 12 then raise exception 'too_many_files'; end if; -- the form stops at 5. The rest is for second thoughts
  if b + p_size > 157286400 then raise exception 'too_big'; end if; -- 150 MB together
  if (select coalesce(sum(size), 0) from public.quote_files where visitor = p_visitor and created_at > now() - interval '1 day') + p_size > 629145600 then raise exception 'too_much'; end if; -- 600 MB a day, so one visitor cannot use up what is for everybody
  if (select coalesce(sum(size), 0) from public.quote_files where request_id is null) + p_size > 1073741824 -- 1 GB that belongs to nothing yet
    or (select coalesce(sum(f.size), 0) from public.quote_files f join public.quote_requests r on r.id = f.request_id where r.status = 'new' and f.gone_at is null) + p_size > 5368709120 then raise exception 'full'; end if; -- 5 GB that nobody has answered
  insert into public.quote_files (key_hash, name, kind, type, size, visitor) values (p_key_hash, p_name, p_kind, p_type, p_size, p_visitor) returning id into f; return f;
end $$;
create function public.file_ready(p_id uuid) returns void language sql security definer set search_path = '' as $$ update public.quote_files set ready = true where id = p_id $$;
create function public.drop_file(p_id uuid) returns void language sql security definer set search_path = '' as $$ delete from public.quote_files where id = p_id and request_id is null $$;
-- gives uploaded files to a request. All of them, or nothing happens
create function private.attach(p_request uuid, p_message bigint, p_key_hash text, p_files uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if coalesce(cardinality(p_files), 0) = 0 then return; end if;
  update public.quote_files set request_id = p_request, message_id = p_message where id = any (p_files) and key_hash = p_key_hash and ready and request_id is null; get diagnostics n = row_count;
  if n <> cardinality(p_files) then raise exception 'files'; end if;
  if (select count(*) from public.quote_files where request_id = p_request) > 40 then raise exception 'too_many_files'; end if;
end $$;
-- Files nobody needs any more: uploads that were never sent, after 3 hours, and those of requests where nothing happened for 90 days
create function public.old_files(p_max int) returns table (id uuid) language sql security definer set search_path = '' as $$
  update public.quote_files set visitor = '' where visitor <> '' and created_at < now() - interval '1 day';
  update public.quote_files set ready = false where id in ( -- not ready = nobody can send it any more while it is being deleted
    select f.id from public.quote_files f left join public.quote_requests r on r.id = f.request_id where f.gone_at is null and case when r.id is null then f.created_at < now() - interval '3 hours'
      else r.updated_at < now() - interval '90 days' and (r.status in ('new', 'declined', 'withdrawn')
        or (r.status = 'quoted' and not exists (select 1 from public.quotes q where q.request_id = r.id and q.status = 'open' and q.ends_at > now() - interval '90 days'))
        or (r.status = 'ordered' and not exists (select 1 from public.orders o where o.asked = r.no and o.paid_at is not null and (o.status not in ('delivered', 'returned', 'cancelled') or o.updated_at > now() - interval '90 days')))) end
    order by f.created_at limit p_max for update of f skip locked) returning id $$;
create function public.forget_files(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$
  update public.quote_files set gone_at = now() where id = any (p_ids) and request_id is not null;
  delete from public.quote_files where id = any (p_ids) and request_id is null and not ready $$;

-- ---------- a customer asks. p: key_hash, request, user_id, the contact, what it is, files (ids) ----------
create function public.add_request(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  if pr.id is null and not exists (select 1 from public.quote_files where request_id = r.id and kind <> 'look') then raise exception 'files'; end if;
  perform private.write(r.id, 'asked', r.email); perform private.write_owners(r.id, 'ask');
  return jsonb_build_object('no', r.no);
end $$;

-- The customer writes (say), says no, or asks for a price once more (again). The shop's server has checked that it is their request
create function public.customer_request(p_id uuid, p_do text, p_say text, p_key_hash text, p_files uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare r public.quote_requests; m bigint; old boolean;
begin
  perform pg_advisory_xact_lock(7002); -- not while somebody pays or the owner sends a price
  select * into r from public.quote_requests where id = p_id for update; if not found then raise exception 'not_found'; end if;
  old := r.status = 'quoted' and not exists (select 1 from public.quotes q where q.request_id = r.id and q.status = 'open' and q.ends_at > now());
  if not coalesce(case p_do when 'say' then r.status in ('new', 'quoted', 'ordered') when 'no' then r.status in ('new', 'quoted') when 'again' then old or r.status in ('declined', 'withdrawn') end, false) then raise exception 'not_possible'; end if;
  if (select count(*) from public.quote_messages where request_id = r.id and by = 'customer') >= 60 then raise exception 'too_many'; end if;
  if p_do = 'again' and p_say = '' then p_say := 'Please send me a new price.'; end if; -- so both sides can see what was asked
  if p_say <> '' or coalesce(cardinality(p_files), 0) > 0 then insert into public.quote_messages (request_id, by, say) values (r.id, 'customer', p_say) returning id into m; perform private.attach(r.id, m, p_key_hash, p_files); end if;
  if p_do = 'no' then
    update public.quotes set status = 'withdrawn' where request_id = r.id and status = 'open';
    update public.orders set status = 'expired' where asked = r.no and status = 'unpaid';
    update public.quote_requests set status = 'withdrawn', turn = null where id = r.id; return;
  end if;
  if p_do = 'again' then update public.quotes set status = 'replaced' where request_id = r.id and status = 'open'; update public.quote_requests set status = 'new' where id = r.id; end if;
  update public.quote_requests set turn = 'shop' where id = r.id;
  perform private.write_owners(r.id, 'question');
end $$;
-- the link once more, to the address we already have. Says nothing about whether it was right
create function public.send_link(p_no text, p_email text) returns void language sql security definer set search_path = '' as $$ select private.write(r.id, 'link', r.email) from public.quote_requests r where r.no = p_no and r.email = p_email $$;

-- ---------- the owner answers ----------
-- did the customer write after the owner opened the page? Then the answer would miss it, and it would drop off the to-do list
create function private.unread(p_request uuid, p_seen bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quote_messages where request_id = p_request and by = 'customer' and id > coalesce(p_seen, 0)) $$;
-- p: no, from and seen (the status and the last message on the owner's screen), title, colour, mat, size_name, qty, each, shipping, days, hold (days the price holds), say, cost, key_hash and files
create function public.send_quote(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.quote_requests; q public.quotes; m bigint; was int;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into r from public.quote_requests where no = p ->> 'no' for update; if not found then raise exception 'not_found'; end if;
  if r.status in ('ordered', 'withdrawn') or r.status is distinct from p ->> 'from' then raise exception 'not_possible'; end if;
  if private.unread(r.id, (p ->> 'seen')::bigint) then raise exception 'newer'; end if;
  if exists (select 1 from public.orders o where o.asked = r.no and o.status = 'unpaid' and o.hold_until > now()) then raise exception 'paying'; end if; -- the customer is paying the old price at this moment
  if (p ->> 'hold')::int not between 1 and 90 then raise exception 'bad_quote'; end if;
  update public.quotes set status = 'replaced' where request_id = r.id and status = 'open' returning total into was;
  insert into public.quotes (request_id, n, title, colour, mat, size_name, qty, each, shipping, days, ends_at)
    values (r.id, (select coalesce(max(x.n), 0) + 1 from public.quotes x where x.request_id = r.id), p ->> 'title', p ->> 'colour', p ->> 'mat', p ->> 'size_name', (p ->> 'qty')::int, (p ->> 'each')::int, (p ->> 'shipping')::int, (p ->> 'days')::int,
      ((now() at time zone 'Asia/Kolkata')::date + (p ->> 'hold')::int + 1)::timestamp at time zone 'Asia/Kolkata') returning * into q; -- until midnight of that day
  if p ->> 'cost' is not null then insert into public.quote_costs values (q.id, (p ->> 'cost')::int); end if;
  insert into public.quote_messages (request_id, by, say, quote_id) values (r.id, 'shop', p ->> 'say', q.id) returning id into m;
  perform private.attach(r.id, m, p ->> 'key_hash', array(select jsonb_array_elements_text(p -> 'files')::uuid));
  update public.quote_requests set status = 'quoted', turn = 'customer' where id = r.id;
  perform private.write(r.id, 'quote', r.email);
  insert into public.audit_log (actor, actor_email, action, target, detail) values (auth.uid(), auth.jwt() ->> 'email', 'request changed', r.no, jsonb_build_object('price', jsonb_build_array(was, q.total)));
end $$;
-- answer: a message. decline: we cannot make it. done: nothing to answer
create function public.work_request(p_no text, p_from text, p_seen bigint, p_do text, p_say text, p_key_hash text, p_files uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare r public.quote_requests; m bigint;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into r from public.quote_requests where no = p_no for update; if not found then raise exception 'not_found'; end if;
  if r.status is distinct from p_from or not coalesce(case p_do when 'answer' then r.status <> 'withdrawn' when 'decline' then r.status in ('new', 'quoted') when 'done' then r.turn = 'shop' and r.status in ('quoted', 'ordered') end, false) then raise exception 'not_possible'; end if;
  if private.unread(r.id, p_seen) then raise exception 'newer'; end if;
  if p_do = 'done' then update public.quote_requests set turn = case when status = 'quoted' then 'customer' end where id = r.id; return; end if;
  if p_do = 'decline' and exists (select 1 from public.orders o where o.asked = r.no and o.status = 'unpaid' and o.hold_until > now()) then raise exception 'paying'; end if;
  if p_say = '' and coalesce(cardinality(p_files), 0) = 0 then raise exception 'empty'; end if;
  insert into public.quote_messages (request_id, by, say) values (r.id, 'shop', p_say) returning id into m; perform private.attach(r.id, m, p_key_hash, p_files);
  if p_do = 'decline' then
    update public.quotes set status = 'withdrawn' where request_id = r.id and status = 'open';
    update public.quote_requests set status = 'declined', turn = null where id = r.id; perform private.write(r.id, 'sorry', r.email);
    insert into public.audit_log (actor, actor_email, action, target, detail) values (auth.uid(), auth.jwt() ->> 'email', 'request changed', r.no, jsonb_build_object('status', jsonb_build_array(r.status, 'declined')));
  else
    update public.quote_requests set turn = case when r.status in ('new', 'quoted', 'ordered') then 'customer' end where id = r.id; perform private.write(r.id, 'answer', r.email);
  end if;
end $$;
grant execute on function public.send_quote, public.work_request to authenticated;

-- ---------- paying from a quote. One quote is one order, however often the customer tries: the same Razorpay order is used again, so it cannot be paid twice ----------
-- p: request and quote (ids), key_hash, user_id, and the address. Price, pieces, email and phone come from here, not from the browser
create function public.accept_quote(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.quote_requests; q public.quotes; o public.orders; s public.shop_settings; pr public.products;
begin
  perform pg_advisory_xact_lock(7002);
  select * into q from public.quotes where id = (p ->> 'quote')::uuid and request_id = (p ->> 'request')::uuid; if not found then raise exception 'replaced'; end if;
  select * into r from public.quote_requests where id = q.request_id for update;
  select * into o from public.orders where asked = r.no and paid_at is not null order by paid_at limit 1; if found then return jsonb_build_object('no', o.no, 'already', true); end if;
  if q.status <> 'open' or r.status <> 'quoted' then raise exception 'replaced'; end if;
  if q.ends_at <= now() then raise exception 'too_late'; end if;
  select * into s from public.shop_settings; if s.gstin = '' and s.state <> '' and s.state <> p ->> 'state' then raise exception 'other_state'; end if; -- no GSTIN, no goods to another state
  select * into o from public.orders where quote_id = q.id;
  if not found then
    insert into public.orders (user_id, key_hash, request, status, pay, email, phone, name, line, city, state, pin, gstin, items, shipping, total, days, hold_until, quote_id, asked)
      values (coalesce((p ->> 'user_id')::uuid, r.user_id), p ->> 'key_hash', 'quote', 'unpaid', 'online', r.email, r.phone, p ->> 'name', p ->> 'line', p ->> 'city', p ->> 'state', p ->> 'pin', p ->> 'gstin', q.qty * q.each, q.shipping, q.total, q.days, now() + interval '20 minutes', q.id, r.no) returning * into o;
    select * into pr from public.products where id = r.product_id;
    insert into public.order_items (order_id, n, product_id, slug, name, what, colour, size, size_name, mm, mat, price, qty)
      values (o.id, 1, pr.id, case when r.slug = '' then 'custom' else r.slug end, q.title, coalesce(pr.what, 'Made for you'), q.colour, r.size, q.size_name, coalesce((pr.sizes -> r.size ->> 'mm')::int, 0), q.mat, q.each, q.qty);
    insert into public.order_costs select o.id, 1, c.cost from public.quote_costs c where c.quote_id = q.id;
  else -- trying again: the address and the link may be new, the price is not
    update public.orders set status = 'unpaid', user_id = coalesce((p ->> 'user_id')::uuid, o.user_id), key_hash = p ->> 'key_hash', name = p ->> 'name', line = p ->> 'line', city = p ->> 'city', state = p ->> 'state', pin = p ->> 'pin', gstin = p ->> 'gstin', hold_until = now() + interval '20 minutes', created_at = now()
      where id = o.id returning * into o;
  end if;
  return jsonb_build_object('id', o.id, 'no', o.no, 'total', o.total, 'rz_order', o.rz_order, 'seconds', floor(extract(epoch from o.hold_until - now())));
end $$;

-- as before, and now it also closes the request the order came from. Money for a price that is not the current one waits as 'new': the owner says yes or no, not this function
create or replace function public.record_payment(p_rz_order text, p_payment text, p_amount int, p_method text) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; q public.quotes; other text; short boolean; ask boolean := false;
begin
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where rz_order = p_rz_order; if not found then return null; end if;
  insert into public.payments (id, order_id, amount, method) values (p_payment, o.id, p_amount, left(coalesce(p_method, ''), 30)) on conflict (id) do nothing;
  if not found then return o.status; end if;
  if o.paid_at is not null then
    insert into public.order_flags (order_id, say) values (o.id, 'Paid twice. Refund payment ' || p_payment || '.'); return o.status;
  end if;
  if p_amount <> o.total * 100 then
    insert into public.order_flags (order_id, say) values (o.id, 'Paid ₹' || round(p_amount / 100.0, 2) || ' instead of ₹' || o.total || '. Check it in Razorpay.'); return o.status;
  end if;
  if o.quote_id is not null then
    select * into q from public.quotes where id = o.quote_id;
    select no into other from public.orders where asked = o.asked and paid_at is not null limit 1;
    ask := other is not null or q.status <> 'open' or (q.ends_at <= now() and o.status <> 'unpaid');
    if ask then insert into public.order_flags (order_id, say) values (o.id, case when other is not null then 'This request was paid twice, also with order ' || other || '. Refund one of them.' else 'Paid after this price had ended. Confirm it only if you still make it for ₹' || o.total || '. If not, refund it.' end); end if;
    update public.quotes set status = 'replaced' where request_id = q.request_id and status = 'open' and id <> q.id; update public.quotes set status = 'accepted' where id = q.id;
    update public.quote_requests set status = 'ordered', turn = nullif(turn, 'customer') where id = q.request_id;
  elsif o.status <> 'unpaid' then -- the time was up, but the money still came
    perform private.take(o.id);
    select coalesce(bool_or(i.held < i.qty and not coalesce(x.to_order, false)), false) into short from public.order_items i left join public.products x on x.id = i.product_id where i.order_id = o.id;
    insert into public.order_flags (order_id, say) values (o.id, case when short then 'Paid after its time was up, and a piece has sold out since. Print another or refund.' else 'Paid after its time was up. Check that the customer did not order twice.' end);
  end if;
  update public.orders set status = case when ask then 'new' else 'confirmed' end, paid_at = now(), hold_until = null where id = o.id returning status into o.status;
  return o.status;
end $$;
grant execute on function public.add_file, public.file_ready, public.drop_file, public.old_files, public.forget_files, public.add_request, public.customer_request, public.send_link, public.accept_quote to service_role;

-- the numbers beside the admin menu, now with requests that wait for an answer
create or replace function public.admin_todo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if r is null then return null; end if;
  return jsonb_build_object('confirm', case when r <> 'maker' then (select count(*) from public.orders where status = 'new') end, 'make', case when r <> 'maker' then (select count(*) from public.orders where status in ('confirmed', 'printing')) end,
    'send', case when r <> 'maker' then (select count(*) from public.orders where status = 'packed') end, 'reviews', case when r = 'owner' then (select count(*) from public.reviews where status = 'waiting') end,
    'requests', case when r = 'owner' then (select count(*) from public.quote_requests where turn = 'shop') end);
end $$;

-- a product with an open price keeps its GST rate until that price is over, like one in an open order
create or replace function private.product_wanted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_level = 'STATEMENT' then perform pg_advisory_xact_lock(7002); return null; end if; -- not in the middle of somebody's order
  if exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id where i.product_id = old.id and o.status in ('unpaid', 'new', 'confirmed', 'printing')) then raise exception 'in_an_order'; end if;
  if exists (select 1 from public.quote_requests r join public.quotes q on q.request_id = r.id where r.product_id = old.id and q.status = 'open' and q.ends_at > now()) then raise exception 'in_a_quote'; end if;
  return old;
end $$;
