-- Step 5: what happens after an order is placed. Stages and tracking, invoices, emails and reviews.

-- ---------- business details, printed on invoices and the Contact page ----------
alter table public.shop_settings
  add legal_name text not null default '' check (char_length(legal_name) <= 100),
  add address text not null default '' check (char_length(address) <= 240),
  add state text not null default '' check (char_length(state) <= 60),
  add email text not null default '' check (char_length(email) <= 254),
  add gstin text not null default '' check (gstin = '' or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'), -- empty = not registered: invoices then show no GST at all
  add hsn text not null default '3926' check (hsn ~ '^[0-9]{4}([0-9]{2}){0,2}$'),
  add gst_rate int not null default 18 check (gst_rate between 0 and 40),
  add check (gstin = '' or (legal_name <> '' and address <> '' and state <> ''));
grant update (legal_name, address, state, email, gstin, hsn, gst_rate) on public.shop_settings to authenticated;
-- a toy and a lamp are not taxed alike. Empty = as in Settings
alter table public.product_private add hsn text check (hsn ~ '^[0-9]{4}([0-9]{2}){0,2}$'), add gst_rate int check (gst_rate between 0 and 40);
-- as before, now with the two tax fields
create or replace function public.save_product(p jsonb, private_part jsonb, stock jsonb, seen timestamptz) returns text language plpgsql security invoker set search_path = '' as $$
declare r public.products; base text; try text; n int := 1;
begin
  perform pg_advisory_xact_lock(7002); -- not in the middle of somebody's order
  r := jsonb_populate_record(null::public.products, p);
  if seen is null then
    base := trim(both '-' from left(regexp_replace(lower(r.name || '-' || r.what), '[^a-z0-9]+', '-', 'g'), 32));
    if base = '' then base := 'print'; end if;
    try := base; while exists (select 1 from public.products where slug = try) loop n := n + 1; try := base || '-' || n; end loop;
    insert into public.products (id, slug, live, name, what, about, cat, price, was, tag, hero, place, to_order, days, grams, hours, colour, light, plant, sizes, materials, theme, shot, model, photos)
      values (r.id, try, r.live, r.name, r.what, r.about, r.cat, r.price, r.was, r.tag, r.hero, (select coalesce(max(place), 0) + 1 from public.products), r.to_order, r.days, r.grams, r.hours, r.colour, r.light, r.plant, r.sizes, r.materials, r.theme, r.shot, r.model, r.photos);
  else
    update public.products set live = r.live, name = r.name, what = r.what, about = r.about, cat = r.cat, price = r.price, was = r.was, tag = r.tag, hero = r.hero, to_order = r.to_order, days = r.days, grams = r.grams, hours = r.hours,
      colour = r.colour, light = r.light, plant = r.plant, sizes = r.sizes, materials = r.materials, theme = r.theme, shot = r.shot, model = r.model, form = r.form, photos = r.photos
      where id = r.id and updated_at = seen returning slug into try;
    if try is null then raise exception 'changed_elsewhere'; end if;
  end if;
  insert into public.product_private (product_id, cost, original, original_name, hsn, gst_rate) values (r.id, (private_part ->> 'cost')::int, private_part ->> 'original', private_part ->> 'original_name', private_part ->> 'hsn', (private_part ->> 'gst_rate')::int)
    on conflict (product_id) do update set cost = excluded.cost, original = excluded.original, original_name = excluded.original_name, hsn = excluded.hsn, gst_rate = excluded.gst_rate;
  if stock is not null then
    perform 1 from public.product_stock where product_id = r.id for update;
    if jsonb_typeof(private_part -> 'stock_was') = 'array' and exists (
      (select colour, size, mat, qty from public.product_stock where product_id = r.id except select x.colour, x.size, x.mat, x.qty from jsonb_to_recordset(private_part -> 'stock_was') x(colour text, size int, mat text, qty int))
      union all (select x.colour, x.size, x.mat, x.qty from jsonb_to_recordset(private_part -> 'stock_was') x(colour text, size int, mat text, qty int) except select colour, size, mat, qty from public.product_stock where product_id = r.id)
    ) then raise exception 'stock_moved'; end if;
    delete from public.product_stock where product_id = r.id;
    insert into public.product_stock (product_id, colour, size, mat, qty)
      select r.id, s ->> 'colour', (s ->> 'size')::int, s ->> 'mat', (s ->> 'qty')::int from jsonb_array_elements(stock) s;
  end if;
  return try;
end $$;

-- ---------- stages ----------
alter table public.orders
  add courier text check (char_length(courier) between 2 and 40),
  add tracking text check (tracking ~ '^[A-Za-z0-9-]{4,40}$');
grant select (courier, tracking) on public.orders to authenticated;
create table public.order_steps (id bigint generated always as identity primary key, order_id uuid not null references public.orders on delete cascade, status text not null, at timestamptz not null default now());
create index order_steps_order on public.order_steps (order_id, id);
alter table public.order_steps enable row level security;
grant select on public.order_steps to authenticated, service_role;
create policy "steps of orders you may see" on public.order_steps for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));

-- A deleted product takes its GST rate and HSN code with it, and packing still needs them
create function private.product_wanted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_level = 'STATEMENT' then perform pg_advisory_xact_lock(7002); return null; end if; -- not in the middle of somebody's order
  if exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id where i.product_id = old.id and o.status in ('unpaid', 'new', 'confirmed', 'printing')) then raise exception 'in_an_order'; end if;
  return old;
end $$;
create trigger wanted_lock before delete on public.products for each statement execute function private.product_wanted();
create trigger wanted before delete on public.products for each row execute function private.product_wanted();

-- ---------- invoices: made once, when the order is packed, and never changed ----------
create table private.invoice_numbers (year text primary key, last int not null);
create table public.invoices (
  no text primary key check (char_length(no) <= 16),     -- the law allows 16 characters
  order_id uuid not null unique references public.orders on delete restrict,
  issued_at timestamptz not null default now(),
  seller jsonb not null, buyer jsonb not null, lines jsonb not null, -- as they were that day
  interstate boolean not null,                           -- an empty seller GSTIN = not registered: no tax anywhere
  taxable numeric(12, 2) not null, cgst numeric(12, 2) not null, sgst numeric(12, 2) not null, igst numeric(12, 2) not null, total int not null,
  check (taxable + cgst + sgst + igst = total), check (cgst = sgst)
);
alter table public.invoices enable row level security;
grant select on public.invoices to authenticated, service_role;
create policy "invoices of orders you may see" on public.invoices for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create function private.invoice_is_final() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'an invoice cannot be changed or deleted'; end $$;
create trigger permanent before update or delete on public.invoices for each row execute function private.invoice_is_final();
create trigger permanent_all before truncate on public.invoices for each statement execute function private.invoice_is_final();

-- India's tax year starts on 1 April: 26-27 runs from April 2026 to March 2027
create function private.tax_year(d date) returns text language sql immutable set search_path = '' as $$
  select to_char(d - interval '3 months', 'YY') || '-' || to_char(d + interval '9 months', 'YY') $$;
-- Prices include GST, so the tax is taken out of them. Discounts are shared over the pieces by price. Delivery is taxed like the goods it goes with, at the highest rate among them.
create function private.make_invoice(o public.orders) returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.shop_settings; l record; yr text := private.tax_year((now() at time zone 'Asia/Kolkata')::date); n int; away boolean; reg boolean; top int := 0; top_hsn text;
  off int := o.coupon_off + o.prepaid_off; run int := 0; cut numeric; net numeric; half numeric; igst numeric; out jsonb := '[]'; t_half numeric := 0; t_igst numeric := 0;
begin
  if exists (select 1 from public.invoices where order_id = o.id) then return; end if;
  select * into s from public.shop_settings;
  if s.legal_name = '' or s.address = '' or s.state = '' then raise exception 'no_business'; end if;
  reg := s.gstin <> ''; if not reg and s.state <> o.state then raise exception 'other_state'; end if; -- the law: no GSTIN, no goods to another state
  away := s.state <> o.state; top_hsn := s.hsn;
  for l in select i.name, i.what, i.colour, i.size_name, i.mat, i.price, i.qty, case when reg then coalesce(t.gst_rate, s.gst_rate) else 0 end rate, case when reg then coalesce(t.hsn, s.hsn) else '' end hsn
    from public.order_items i left join public.product_private t on t.product_id = i.product_id where i.order_id = o.id order by i.n loop
    cut := round(off::numeric * (run + l.price * l.qty) / o.items, 2) - round(off::numeric * run / o.items, 2); run := run + l.price * l.qty; net := l.price * l.qty - cut;
    half := case when away then 0 else round(net * l.rate / (100 + l.rate) / 2, 2) end; igst := case when away then round(net * l.rate / (100 + l.rate), 2) else 0 end;
    out := out || jsonb_build_object('name', l.name, 'what', l.what, 'colour', l.colour, 'size', l.size_name, 'mat', l.mat, 'hsn', l.hsn, 'rate', l.rate, 'qty', l.qty, 'price', l.price, 'off', cut, 'taxable', net - 2 * half - igst, 'tax', 2 * half + igst, 'net', net);
    t_half := t_half + half; t_igst := t_igst + igst; if l.rate > top then top := l.rate; top_hsn := l.hsn; end if;
  end loop;
  if o.shipping > 0 then
    net := o.shipping; half := case when away then 0 else round(net * top / (100 + top) / 2, 2) end; igst := case when away then round(net * top / (100 + top), 2) else 0 end;
    out := out || jsonb_build_object('name', 'Delivery', 'hsn', case when reg then top_hsn else '' end, 'rate', top, 'qty', 1, 'price', o.shipping, 'off', 0, 'taxable', net - 2 * half - igst, 'tax', 2 * half + igst, 'net', net);
    t_half := t_half + half; t_igst := t_igst + igst;
  end if;
  -- numbers run without gaps and start again every 1 April. The counter is part of this same change, so a failed save uses no number.
  insert into private.invoice_numbers as c (year, last) values (yr, 1) on conflict (year) do update set last = c.last + 1 returning last into n;
  insert into public.invoices (no, order_id, seller, buyer, lines, interstate, taxable, cgst, sgst, igst, total) values ('TX/' || yr || '/' || lpad(n::text, greatest(5, length(n::text)), '0'), o.id,
    jsonb_build_object('name', s.legal_name, 'brand', s.name, 'address', s.address, 'state', s.state, 'gstin', s.gstin, 'email', s.email),
    jsonb_build_object('name', o.name, 'line', o.line, 'city', o.city, 'state', o.state, 'pin', o.pin, 'phone', o.phone, 'gstin', o.gstin),
    out, away, o.total - 2 * t_half - t_igst, t_half, t_half, t_igst, o.total);
end $$;

-- ---------- emails wait here until they are sent. They are written in the same moment as the change they tell about, so none is lost and none is sent twice ----------
create table public.emails (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  kind text not null check (kind in ('received', 'confirmed', 'shipped', 'tracking', 'delivered', 'cancelled', 'alert', 'look')), -- the last two go to the owner
  to_email text not null check (char_length(to_email) <= 254),
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'failed')),
  tries int not null default 0, again int not null default 0, next_at timestamptz not null default now(), first_at timestamptz, sent_at timestamptz, problem text not null default '',
  created_at timestamptz not null default now(),
  unique (order_id, kind, to_email)
);
create index emails_due on public.emails (next_at) where status = 'waiting';
alter table public.emails enable row level security;
grant select on public.emails to authenticated;
create policy "owner sees all, packer sees the customer's" on public.emails for select to authenticated using ((select private.staff_role()) = 'owner' or ((select private.staff_role()) = 'packer' and kind not in ('alert', 'look')));

-- Is the letter still true? Without this, a customer whose email was late hears "it is ours to make now" about a cancelled order
create function private.fits(p_kind text, p_status text) returns boolean language sql immutable set search_path = '' as $$
  select case p_kind when 'received' then p_status = 'new' when 'confirmed' then p_status in ('confirmed', 'printing', 'packed') when 'tracking' then p_status = 'shipped' when 'alert' then true when 'look' then true else p_status = p_kind end $$;
create function private.tell(p_order uuid, p_kind text, p_to text) returns void language sql security definer set search_path = '' as $$
  insert into public.emails (order_id, kind, to_email) values (p_order, p_kind, p_to) on conflict do nothing $$;
create function private.tell_owners(p_order uuid, p_kind text) returns void language sql security definer set search_path = '' as $$
  insert into public.emails (order_id, kind, to_email) select p_order, p_kind, s.email from public.staff s where s.role = 'owner' and s.active on conflict do nothing $$;
-- the same letter once more, with what is true now
create function private.tell_anew(p_order uuid, p_kind text, p_to text) returns void language sql security definer set search_path = '' as $$
  insert into public.emails as e (order_id, kind, to_email) values (p_order, p_kind, p_to) on conflict (order_id, kind, to_email) do update set status = 'waiting', tries = 0, first_at = null, again = e.again + 1, next_at = now(), problem = '' $$;
create function private.order_moved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = new.status then return null; end if;
  if new.status in ('unpaid', 'expired') then return null; end if;
  insert into public.order_steps (order_id, status) values (new.id, new.status);
  -- what has not gone out yet and is no longer true stays here
  delete from public.emails e where e.order_id = new.id and e.status = 'waiting' and e.tries = 0 and not private.fits(e.kind, new.status);
  if new.status = 'new' then perform private.tell(new.id, 'received', new.email); perform private.tell_owners(new.id, 'alert');
  elsif new.status in ('confirmed', 'shipped', 'delivered', 'cancelled') then perform private.tell(new.id, new.status, new.email); if new.status = 'confirmed' and new.pay = 'online' then perform private.tell_owners(new.id, 'alert'); end if; end if;
  return null;
end $$;
create trigger moved after insert or update of status on public.orders for each row execute function private.order_moved();
create function private.order_flagged() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform private.tell_anew(new.order_id, 'look', s.email) from public.staff s where s.role = 'owner' and s.active; return null; end $$;
create trigger flagged after insert on public.order_flags for each row execute function private.order_flagged();

-- The shop's server takes a few at a time. Two servers never take the same one, and one that crashed half way is tried again later.
-- Seven tries within 23 hours of the first one, because the email service forgets after 24 hours that it has already sent something
create function public.claim_emails(p_max int) returns table (id bigint, order_id uuid, kind text, to_email text, tries int, again int) language plpgsql security definer set search_path = '' as $$
begin
  delete from public.emails e using public.orders o where o.id = e.order_id and e.status = 'waiting' and e.next_at <= now() and not private.fits(e.kind, o.status);
  update public.emails e set status = 'failed', problem = case when e.problem = '' then 'No answer from the email service.' else e.problem end where e.status = 'waiting' and e.next_at <= now() and (e.tries >= 7 or e.first_at < now() - interval '23 hours');
  return query update public.emails e set tries = e.tries + 1, first_at = coalesce(e.first_at, now()), next_at = now() + (array['2 minutes', '10 minutes', '1 hour', '3 hours', '6 hours', '12 hours', '10 minutes'])[e.tries + 1]::interval
    where e.id in (select x.id from public.emails x where x.status = 'waiting' and x.next_at <= now() order by x.id limit p_max for update skip locked) returning e.id, e.order_id, e.kind, e.to_email, e.tries, e.again;
end $$;
create function public.email_done(p_id bigint, p_again int, p_problem text, p_final boolean) returns void language sql security definer set search_path = '' as $$
  update public.emails set status = case when p_problem = '' then 'sent' when p_final or tries >= 7 then 'failed' else 'waiting' end, sent_at = case when p_problem = '' then now() end, problem = left(p_problem, 300) where id = p_id and again = p_again and status = 'waiting' $$; -- another "again" means it was changed meanwhile and has to go out anew
grant execute on function public.claim_emails, public.email_done to service_role;
create function public.send_again(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if coalesce(r not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  update public.emails e set status = 'waiting', tries = 0, first_at = null, again = e.again + 1, next_at = now(), problem = '' from public.orders o where e.id = p_id and o.id = e.order_id and e.status <> 'waiting' and private.fits(e.kind, o.status) and (r = 'owner' or e.kind not in ('alert', 'look')); if not found then raise exception 'not_possible'; end if;
end $$;
grant execute on function public.send_again to authenticated;
-- "Look at this" goes away when an owner says it is taken care of. It stays in the change log
alter table public.order_flags add done_at timestamptz;
create function public.close_flag(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare f public.order_flags;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  update public.order_flags set done_at = now() where id = p_id and done_at is null returning * into f; if not found then raise exception 'not_possible'; end if;
  if not exists (select 1 from public.order_flags where order_id = f.order_id and done_at is null) then delete from public.emails where order_id = f.order_id and kind = 'look' and status = 'waiting' and tries = 0; end if;
  insert into public.audit_log (actor, actor_email, action, target, detail) select auth.uid(), auth.jwt() ->> 'email', 'order changed', o.no, jsonb_build_object('look at this', jsonb_build_array(f.say, 'taken care of')) from public.orders o where o.id = f.order_id;
end $$;
grant execute on function public.close_flag to authenticated;

-- ---------- staff move an order along. p_from is what their screen showed, so an old page cannot undo somebody else's work ----------
drop function public.move_order(text, text);
create function public.move_order(p_no text, p_from text, p_to text, p_courier text default null, p_tracking text default null) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if coalesce(private.staff_role() not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where no = p_no for update; if not found then raise exception 'not_found'; end if;
  if o.status is distinct from p_from or not coalesce(case p_to
    when 'confirmed' then o.status in ('new', 'printing')             -- the second one takes back a mistake, and so do the others marked *
    when 'printing' then o.status = 'confirmed'
    when 'packed' then o.status in ('confirmed', 'printing', 'shipped')  -- *
    when 'shipped' then o.status in ('packed', 'shipped', 'delivered')   -- * shipped again = a corrected tracking number
    when 'delivered' then o.status = 'shipped'
    when 'cancelled' then o.pay = 'cod' and o.status in ('new', 'confirmed', 'printing') and not exists (select 1 from public.invoices i where i.order_id = o.id) end, false) then raise exception 'not_possible'; end if;
  if p_to = 'cancelled' then perform private.put_back(o.id); end if;
  if p_to = 'packed' and o.status <> 'shipped' then perform private.make_invoice(o); end if;
  if p_to = 'shipped' and o.status <> 'delivered' then
    if p_courier is null then raise exception 'no_courier'; end if;
    -- the customer already has another number: send the new one
    if (o.courier, o.tracking) is distinct from (p_courier, p_tracking) and exists (select 1 from public.emails e where e.order_id = o.id and e.kind = 'shipped' and (e.status <> 'waiting' or e.tries > 0)) then
      perform private.tell_anew(o.id, 'tracking', o.email);
    end if;
    update public.orders set courier = p_courier, tracking = p_tracking where id = o.id;
  end if;
  update public.orders set status = p_to where id = o.id;
  insert into public.audit_log (actor, actor_email, action, target, detail) values (auth.uid(), auth.jwt() ->> 'email', 'order changed', o.no,
    case when p_to = o.status then jsonb_build_object('tracking', jsonb_build_array(o.tracking, p_tracking)) else jsonb_build_object('status', jsonb_build_array(o.status, p_to)) end);
  return p_to;
end $$;
grant execute on function public.move_order to authenticated;

-- ---------- reviews: only for something that was bought here and delivered ----------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade, order_id uuid not null references public.orders on delete cascade,
  name text not null check (char_length(name) between 1 and 40), stars int not null check (stars between 1 and 5), say text not null default '' check (char_length(say) <= 1000), colour text not null,
  status text not null default 'waiting' check (status in ('waiting', 'shown', 'hidden')), why text not null default '' check (why in ('', 'abuse', 'private', 'other', 'fake')), reply text not null default '' check (char_length(reply) <= 600),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (order_id, product_id), check ((status = 'hidden') = (why <> ''))
);
create index reviews_product on public.reviews (product_id, created_at desc) where status = 'shown';
create index reviews_status on public.reviews (status, created_at desc);
create trigger touch before update on public.reviews for each row execute function private.touch();
alter table public.reviews enable row level security;
grant select (id, product_id, name, stars, say, colour, reply, created_at, status) on public.reviews to anon, authenticated; -- not which order it came from
grant select (why, updated_at) on public.reviews to authenticated;
grant select on public.reviews to service_role; grant select (id, slug) on public.products to service_role; -- a review is shown on the order page under the name of its piece
create policy "everyone reads what is shown" on public.reviews for select to anon, authenticated using (status = 'shown');
create policy "owner reads all" on public.reviews for select to authenticated using ((select private.staff_role()) = 'owner');
create view public.ratings with (security_invoker = true) as select product_id, count(*)::int as many, round(avg(stars), 1)::float as average from public.reviews where status = 'shown' group by product_id;
grant select on public.ratings to anon, authenticated;

-- the shop's server checks who is asking; this checks that they bought it and have it. Changing a review sends it back to be checked
create function public.save_review(p_order uuid, p_slug text, p_stars int, p_say text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; i public.order_items; w text[];
begin
  select * into o from public.orders where id = p_order and status = 'delivered'; if not found then raise exception 'not_delivered'; end if;
  select * into i from public.order_items where order_id = o.id and slug = p_slug and product_id is not null order by n limit 1; if not found then raise exception 'not_bought'; end if;
  w := regexp_split_to_array(trim(o.name), '\s+'); -- Asha Kumar becomes Asha K.
  insert into public.reviews as r (product_id, order_id, name, stars, say, colour) values (i.product_id, o.id, left(w[1], 30) || case when cardinality(w) > 1 then ' ' || upper(left(w[cardinality(w)], 1)) || '.' else '' end, p_stars, p_say, i.colour)
    on conflict (order_id, product_id) do update set stars = excluded.stars, say = excluded.say, status = 'waiting', why = '', reply = '' where (r.stars, r.say) is distinct from (excluded.stars, excluded.say);
end $$;
grant execute on function public.save_review to service_role;
create function public.judge_review(p_id uuid, p_seen timestamptz, p_status text, p_why text, p_reply text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reviews;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  select * into r from public.reviews where id = p_id and updated_at = p_seen for update; if not found then raise exception 'changed_elsewhere'; end if; -- the customer changed it while the owner was reading
  update public.reviews set status = p_status, why = p_why, reply = p_reply where id = p_id;
  insert into public.audit_log (actor, actor_email, action, target, detail) select auth.uid(), auth.jwt() ->> 'email', 'review changed', p.name || ' by ' || r.name, jsonb_strip_nulls(jsonb_build_object('review', case when r.status <> p_status then jsonb_build_array(r.status, p_status) end, 'reason', case when r.why <> p_why then jsonb_build_array(r.why, p_why) end, 'reply', case when r.reply <> p_reply then jsonb_build_array(r.reply, p_reply) end)) from public.products p where p.id = r.product_id;
end $$;
grant execute on function public.judge_review to authenticated;

-- the numbers beside the admin menu
create function public.admin_todo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if r is null then return null; end if;
  return jsonb_build_object('confirm', case when r <> 'maker' then (select count(*) from public.orders where status = 'new') end, 'make', case when r <> 'maker' then (select count(*) from public.orders where status in ('confirmed', 'printing')) end,
    'send', case when r <> 'maker' then (select count(*) from public.orders where status = 'packed') end, 'reviews', case when r = 'owner' then (select count(*) from public.reviews where status = 'waiting') end);
end $$;
grant execute on function public.admin_todo to authenticated;
