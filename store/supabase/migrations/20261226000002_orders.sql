-- Step 4: coupons, orders, held stock, payments, saved wishlists.
-- Prices, discounts and stock are decided here, in one go. Nothing a browser sends is trusted.

-- ---------- coupons: the codes are not readable by customers ----------
create table public.coupons (
  code text primary key check (code ~ '^[A-Z0-9]{3,16}$'),
  off int not null check (off between 1 and 90),        -- percent
  min_order int not null default 0 check (min_order between 0 and 500000),
  ends_on date,                                         -- last day it works, Indian time
  max_uses int check (max_uses between 1 and 100000),
  once_each boolean not null default false,             -- once per email and phone
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.coupons for each row execute function private.touch();
insert into public.coupons (code, off, once_each) values ('FIRST10', 10, true);

-- ---------- orders ----------
create sequence public.order_no start 2001;
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  no text not null unique default 'TX' || nextval('public.order_no'),
  user_id uuid references auth.users on delete set null, -- empty for guests
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'), -- fingerprint of the secret in the customer's order link
  request text not null,                                 -- fingerprint of what was asked, so a double click cannot order twice
  status text not null check (status in ('unpaid', 'expired', 'new', 'confirmed', 'printing', 'packed', 'shipped', 'delivered', 'returned', 'cancelled')), -- new = cash order we have not confirmed yet
  pay text not null check (pay in ('online', 'cod')),
  email text not null check (char_length(email) <= 254), phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  name text not null check (char_length(name) between 2 and 80), line text not null check (char_length(line) between 5 and 200), city text not null check (char_length(city) between 2 and 60), state text not null check (char_length(state) between 2 and 60), pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  gstin text not null default '' check (gstin = '' or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  items int not null check (items > 0), coupon text references public.coupons, coupon_off int not null default 0 check (coupon_off >= 0), prepaid_off int not null default 0 check (prepaid_off >= 0), shipping int not null check (shipping >= 0), total int not null check (total >= 1),
  days int not null default 1,                           -- until it leaves us
  rz_order text unique, checked_at timestamptz, hold_until timestamptz, paid_at timestamptz, -- checked_at: when we last asked Razorpay about it
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (total = items - coupon_off - prepaid_off + shipping),
  check (status <> 'unpaid' or (pay = 'online' and hold_until is not null))
);
create index orders_user on public.orders (user_id, created_at desc);
create index orders_status on public.orders (status, created_at desc);
create index orders_coupon on public.orders (coupon) where coupon is not null;
create trigger touch before update on public.orders for each row execute function private.touch();

-- what was bought, as it was that day. Changing a product later changes nothing here.
create table public.order_items (
  order_id uuid not null references public.orders on delete cascade, n int not null,
  product_id uuid references public.products on delete set null, slug text not null, name text not null, what text not null,
  colour text not null, size int not null, size_name text not null, mm int not null, mat text not null,
  price int not null check (price > 0), qty int not null check (qty between 1 and 19),
  held int not null default 0 check (held between 0 and qty), -- pieces taken from the shelf. The rest is printed
  primary key (order_id, n), unique (order_id, slug, colour, size, mat)
);
create index order_items_product on public.order_items (product_id);
create table public.order_costs (order_id uuid not null, n int not null, cost int not null, primary key (order_id, n), foreign key (order_id, n) references public.order_items on delete cascade); -- making cost per piece that day, owner only
create table public.payments (
  id text primary key check (id ~ '^pay_[A-Za-z0-9]{6,40}$'), order_id uuid not null references public.orders on delete restrict,
  amount int not null check (amount > 0),                -- paise
  method text not null default '', created_at timestamptz not null default now()
);
create index payments_order on public.payments (order_id);
create table public.order_flags (id bigint generated always as identity primary key, order_id uuid not null references public.orders on delete cascade, say text not null, created_at timestamptz not null default now()); -- things a person must look at
create index order_flags_order on public.order_flags (order_id);
create table public.wishlist_items (user_id uuid not null default auth.uid() references auth.users on delete cascade, product_id uuid not null references public.products on delete cascade, created_at timestamptz not null default now(), primary key (user_id, product_id));
create index wishlist_product on public.wishlist_items (product_id);

alter table public.coupons enable row level security; alter table public.orders enable row level security; alter table public.order_items enable row level security; alter table public.order_costs enable row level security;
alter table public.payments enable row level security; alter table public.order_flags enable row level security; alter table public.wishlist_items enable row level security;
-- nobody but the functions below can write an order or a payment, not even the owner
grant select (id, no, user_id, status, pay, email, phone, name, line, city, state, pin, gstin, items, coupon, coupon_off, prepaid_off, shipping, total, days, hold_until, paid_at, created_at, updated_at) on public.orders to authenticated;
grant select on public.order_items, public.order_costs, public.payments, public.order_flags to authenticated;
grant select, insert, update, delete on public.coupons to authenticated;
grant select, insert, delete on public.wishlist_items to authenticated;
grant select on public.orders, public.order_items, public.coupons to service_role;
grant update (rz_order, checked_at) on public.orders to service_role;
create policy "own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()));
create policy "owner and packer see orders" on public.orders for select to authenticated using ((select private.staff_role()) in ('owner', 'packer'));
create policy "items of orders you may see" on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create policy "owner only" on public.order_costs for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.payments for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner and packer see flags" on public.order_flags for select to authenticated using ((select private.staff_role()) in ('owner', 'packer'));
create policy "owner only" on public.coupons for all to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');
create policy "own wishlist" on public.wishlist_items for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- stock held for orders ----------
-- Every function that moves stock for an order takes lock 7002 first, so orders are handled one at a time and the last piece is sold once.
create function private.take(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare i record; have int;
begin
  for i in select * from public.order_items where order_id = p_order and held < qty order by n loop
    select qty into have from public.product_stock where product_id = i.product_id and colour = i.colour and size = i.size and mat = i.mat for update;
    have := least(coalesce(have, 0), i.qty - i.held);
    if have > 0 then
      update public.product_stock set qty = qty - have where product_id = i.product_id and colour = i.colour and size = i.size and mat = i.mat;
      update public.order_items set held = held + have where order_id = p_order and n = i.n;
    end if;
  end loop;
end $$;
create function private.put_back(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.product_stock as s (product_id, colour, size, mat, qty)
    select product_id, colour, size, mat, held from public.order_items where order_id = p_order and held > 0 and product_id is not null
    on conflict (product_id, colour, size, mat) do update set qty = s.qty + excluded.qty;
  update public.order_items set held = 0 where order_id = p_order;
end $$;
-- unpaid orders let go of their pieces when their time is up
create function private.let_go() returns void language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  perform pg_advisory_xact_lock(7002);
  for o in select id from public.orders where status = 'unpaid' and hold_until < now() loop
    perform private.put_back(o.id); update public.orders set status = 'expired' where id = o.id;
  end loop;
end $$;
create extension if not exists pg_cron;
select cron.schedule('let go of unpaid orders', '* * * * *', 'select private.let_go()');

create function private.coupon_ok(c public.coupons, p_items int, p_email text, p_phone text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(c.active and p_items >= c.min_order and (c.ends_on is null or c.ends_on >= (now() at time zone 'Asia/Kolkata')::date)
    and (c.max_uses is null or c.max_uses > (select count(*) from public.orders o where o.coupon = c.code and o.status not in ('expired', 'cancelled')))
    and not (c.once_each and exists (select 1 from public.orders o where o.coupon = c.code and o.status not in ('expired', 'cancelled') and (o.email = p_email or o.phone = p_phone))), false)
$$;

-- ---------- placing an order. Only the shop's server may call it ----------
-- p: key_hash, prev (fingerprint of this customer's earlier unpaid try), request, user_id, pay, coupon, total (what the customer saw), lines, and the address
create function public.place_order(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.shop_settings; o public.orders; c public.coupons; pr public.products; l record; sz jsonb; mt jsonb; r record;
  new_id uuid := gen_random_uuid(); n int := 0; lines jsonb := '[]'; items int := 0; off int := 0; pre int := 0; ship int; tot int; each int; making int; wait int := 1;
begin
  perform pg_advisory_xact_lock(7002);
  perform private.let_go();
  select * into o from public.orders where key_hash = p ->> 'key_hash';
  if not found then select * into o from public.orders where key_hash = p ->> 'prev' and status not in ('unpaid', 'expired', 'cancelled', 'returned'); end if;
  if o.id is not null then -- a double click, or paying again after closing the payment window
    -- it went through and the customer never saw that: tell them, do not make a second order
    if o.status not in ('unpaid', 'expired', 'cancelled', 'returned') and (o.request <> p ->> 'request' or o.key_hash <> p ->> 'key_hash') then return jsonb_build_object('no', o.no, 'already', true); end if;
    if o.request <> p ->> 'request' or o.status in ('expired', 'cancelled', 'returned') then raise exception 'start_over'; end if;
    return jsonb_build_object('id', o.id, 'no', o.no, 'status', o.status, 'total', o.total, 'rz_order', o.rz_order, 'seconds', floor(extract(epoch from o.hold_until - now())));
  end if;
  for r in select id from public.orders where key_hash = p ->> 'prev' and status = 'unpaid' loop
    perform private.put_back(r.id); update public.orders set status = 'expired' where id = r.id;
  end loop;
  if (select count(*) from public.orders x where x.status = case when p ->> 'pay' = 'cod' then 'new' else 'unpaid' end and x.created_at > now() - interval '7 days' and (x.phone = p ->> 'phone' or x.email = p ->> 'email')) >= 4 then raise exception 'too_many'; end if;
  select * into s from public.shop_settings;
  if jsonb_array_length(p -> 'lines') not between 1 and 30 then raise exception 'bad_line'; end if;

  for l in select x ->> 'slug' slug, x ->> 'colour' colour, (x ->> 'size')::int size, x ->> 'mat' mat, (x ->> 'qty')::int qty from jsonb_array_elements(p -> 'lines') x loop
    select * into pr from public.products where slug = l.slug and live; if not found then raise exception 'gone'; end if;
    if l.size < 0 or l.qty not between 1 and 19 then raise exception 'bad_line'; end if;
    sz := pr.sizes -> l.size; select m into mt from jsonb_array_elements(pr.materials) m where m ->> 'id' = l.mat;
    if sz is null or mt is null then raise exception 'gone'; end if;
    each := pr.price + (sz ->> 'add')::int + (mt ->> 'add')::int; items := items + each * l.qty; n := n + 1;
    making := round(coalesce((select x.cost from public.product_private x where x.product_id = pr.id), pr.grams * 1.1 + pr.hours * 6) * power((sz ->> 'mm')::numeric / (pr.sizes -> 0 ->> 'mm')::numeric, 2)); -- same sample rates as lib/draft.ts
    lines := lines || jsonb_build_object('n', n, 'product_id', pr.id, 'slug', pr.slug, 'name', pr.name, 'what', pr.what, 'colour', l.colour, 'size', l.size, 'size_name', sz ->> 'name', 'mm', (sz ->> 'mm')::int, 'mat', l.mat, 'price', each, 'qty', l.qty, 'cost', making);
  end loop;

  if p ->> 'coupon' <> '' then
    select * into c from public.coupons where code = p ->> 'coupon';
    if not found or not private.coupon_ok(c, items, p ->> 'email', p ->> 'phone') then raise exception 'coupon'; end if;
    off := round(items * c.off / 100.0);
  end if;
  if p ->> 'pay' = 'online' then pre := round((items - off) * s.prepaid_off / 100.0); end if;
  ship := case when items - off >= s.free_shipping_from then 0 else s.shipping end;
  tot := items - off - pre + ship;
  if tot <> (p ->> 'total')::int then raise exception 'price_changed'; end if;
  if p ->> 'pay' = 'cod' and tot > s.cod_limit then raise exception 'cod_limit'; end if;

  insert into public.orders (id, user_id, key_hash, request, status, pay, email, phone, name, line, city, state, pin, gstin, items, coupon, coupon_off, prepaid_off, shipping, total, hold_until)
    values (new_id, (p ->> 'user_id')::uuid, p ->> 'key_hash', p ->> 'request', case when p ->> 'pay' = 'online' then 'unpaid' else 'new' end, p ->> 'pay', p ->> 'email', p ->> 'phone', p ->> 'name', p ->> 'line', p ->> 'city', p ->> 'state', p ->> 'pin', p ->> 'gstin',
      items, c.code, off, pre, ship, tot, case when p ->> 'pay' = 'online' then now() + interval '20 minutes' end) returning * into o;
  insert into public.order_items (order_id, n, product_id, slug, name, what, colour, size, size_name, mm, mat, price, qty)
    select new_id, x.n, x.product_id, x.slug, x.name, x.what, x.colour, x.size, x.size_name, x.mm, x.mat, x.price, x.qty from jsonb_to_recordset(lines) x(n int, product_id uuid, slug text, name text, what text, colour text, size int, size_name text, mm int, mat text, price int, qty int);
  insert into public.order_costs select new_id, x.n, x.cost from jsonb_to_recordset(lines) x(n int, cost int);
  perform private.take(new_id);
  for r in select i.*, q.to_order, q.days from public.order_items i join public.products q on q.id = i.product_id where i.order_id = new_id loop
    if r.held < r.qty then
      if not r.to_order then raise exception 'sold_out'; end if;
      wait := greatest(wait, r.days, 3);
    end if;
  end loop;
  update public.orders set days = wait where id = new_id;
  return jsonb_build_object('id', o.id, 'no', o.no, 'status', o.status, 'total', o.total, 'rz_order', null, 'seconds', floor(extract(epoch from o.hold_until - now())));
end $$;

-- Razorpay did not answer, so nobody can pay this one
create function public.drop_order(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7002);
  if exists (select 1 from public.orders where id = p_id and status = 'unpaid' and rz_order is null) then perform private.put_back(p_id); update public.orders set status = 'expired' where id = p_id; end if;
end $$;

-- ---------- money came in. Called after Razorpay's signature was checked; safe to call twice ----------
create function public.record_payment(p_rz_order text, p_payment text, p_amount int, p_method text) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; short boolean;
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
  if o.status <> 'unpaid' then -- the time was up, but the money still came
    perform private.take(o.id);
    select coalesce(bool_or(i.held < i.qty and not coalesce(q.to_order, false)), false) into short from public.order_items i left join public.products q on q.id = i.product_id where i.order_id = o.id;
    insert into public.order_flags (order_id, say) values (o.id, case when short then 'Paid after its time was up, and a piece has sold out since. Print another or refund.' else 'Paid after its time was up. Check that the customer did not order twice.' end);
  end if;
  update public.orders set status = 'confirmed', paid_at = now(), hold_until = null where id = o.id;
  return 'confirmed';
end $$;
grant execute on function public.place_order, public.drop_order, public.record_payment to service_role;

-- ---------- staff: confirm or cancel a cash order. Paid orders need a refund to cancel, which comes in step 7 ----------
create function public.move_order(p_no text, p_to text) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if coalesce(private.staff_role() not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where no = p_no; if not found then raise exception 'not_found'; end if;
  if p_to = 'confirmed' and o.status = 'new' then null;
  elsif p_to = 'cancelled' and o.pay = 'cod' and o.status in ('new', 'confirmed') then perform private.put_back(o.id);
  else raise exception 'not_possible'; end if;
  update public.orders set status = p_to where id = o.id;
  insert into public.audit_log (actor, actor_email, action, target, detail) values (auth.uid(), auth.jwt() ->> 'email', 'order changed', o.no, jsonb_build_object('status', jsonb_build_array(o.status, p_to)));
  return p_to;
end $$;
grant execute on function public.move_order to authenticated;

-- ---------- the editor cannot undo a sale: if pieces sold while it was open, saving new counts is refused ----------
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
  insert into public.product_private (product_id, cost, original, original_name) values (r.id, (private_part ->> 'cost')::int, private_part ->> 'original', private_part ->> 'original_name')
    on conflict (product_id) do update set cost = excluded.cost, original = excluded.original, original_name = excluded.original_name;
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

-- the change log also names coupons
create or replace function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end; becomes jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end; changed jsonb; one jsonb;
begin
  one := case when tg_op = 'DELETE' then was else becomes end;
  if tg_table_name = 'products' and tg_op <> 'UPDATE' then changed := '{}';
  else
    select coalesce(jsonb_object_agg(k, jsonb_build_array(was -> k, becomes -> k)), '{}') into changed
      from jsonb_object_keys(one) k where k not in ('id', 'user_id', 'product_id', 'created_at', 'updated_at', 'about', 'theme', 'photos', 'shot', 'model', 'sizes', 'materials', 'place', 'form', 'code') and was -> k is distinct from becomes -> k;
    if changed = '{}' and (tg_table_name <> 'products' or was - 'updated_at' = becomes - 'updated_at') then return null; end if;
  end if;
  insert into public.audit_log (actor, actor_email, action, target, detail)
    values (auth.uid(), auth.jwt() ->> 'email', tg_argv[0] || case tg_op when 'INSERT' then ' added' when 'DELETE' then ' deleted' else ' changed' end,
      coalesce(one ->> 'email', one ->> 'code', case when tg_table_name = 'products' then one ->> 'name' end, ''), changed);
  return null;
end $$;
create trigger audit after insert or update or delete on public.coupons for each row execute function private.audit('coupon');
