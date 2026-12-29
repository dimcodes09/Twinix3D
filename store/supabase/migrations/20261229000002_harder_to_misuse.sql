-- What an independent review of the shop asked for: limits on holding pieces without paying, on paying very late, and on files that belong to nothing.

-- which network started an unpaid order, as a fingerprint, for one day
create table private.starters (order_id uuid primary key references public.orders on delete cascade, visitor text not null, at timestamptz not null default now());
create index starters_visitor on private.starters (visitor);
create or replace function private.let_go() returns void language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  perform pg_advisory_xact_lock(7002);
  for o in select id from public.orders where status = 'unpaid' and hold_until < now() loop
    perform private.put_back(o.id); update public.orders set status = 'expired' where id = o.id;
  end loop;
  delete from private.starters where at < now() - interval '1 day';
end $$;

-- Orders that were started and never paid hold pieces back from others. 8 a day are enough for one person, 20 for one network: whole neighbourhoods share an address on mobile internet, so that one is loose.
-- The customer's own second try does not count, and cash on delivery stays open
create or replace function public.place_order(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    perform private.put_back(r.id); update public.orders set status = 'expired' where id = r.id; delete from private.starters where order_id = r.id; -- they are still here, only with other details
  end loop;
  if (select count(*) from public.orders x where x.status = case when p ->> 'pay' = 'cod' then 'new' else 'unpaid' end and x.created_at > now() - interval '7 days' and (x.phone = p ->> 'phone' or x.email = p ->> 'email')) >= 4 then raise exception 'too_many'; end if;
  if p ->> 'pay' = 'online' and exists (select 1 from private.starters v join public.orders x on x.id = v.order_id where v.at > now() - interval '1 day' and x.status in ('unpaid', 'expired')
    having count(*) filter (where v.visitor <> '' and v.visitor = p ->> 'visitor') >= 20 or count(*) filter (where x.phone = p ->> 'phone' or x.email = p ->> 'email') >= 8) then raise exception 'never_paid'; end if;
  select * into s from public.shop_settings;
  if jsonb_array_length(p -> 'lines') not between 1 and 30 then raise exception 'bad_line'; end if;

  for l in select x ->> 'slug' slug, x ->> 'colour' colour, (x ->> 'size')::int size, x ->> 'mat' mat, (x ->> 'qty')::int qty from jsonb_array_elements(p -> 'lines') x loop
    select * into pr from public.products where slug = l.slug and live; if not found then raise exception 'gone'; end if;
    if l.size < 0 or l.qty not between 1 and 19 then raise exception 'bad_line'; end if;
    sz := pr.sizes -> l.size; select m into mt from jsonb_array_elements(pr.materials) m where m ->> 'id' = l.mat;
    if sz is null or mt is null then raise exception 'gone'; end if;
    each := pr.price + (sz ->> 'add')::int + (mt ->> 'add')::int; items := items + each * l.qty; n := n + 1;
    making := private.making_cost(pr, l.size, l.mat, l.colour);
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
  if p ->> 'pay' = 'online' then insert into private.starters (order_id, visitor) values (new_id, coalesce(p ->> 'visitor', '')); end if;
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

-- paid more than a day late: the owner decides, the order does not confirm itself
create or replace function public.record_payment(p_rz_order text, p_payment text, p_amount integer, p_method text) returns text language plpgsql security definer set search_path = '' as $$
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
    select no into other from public.orders where asked = o.asked and paid_at is not null and status <> 'cancelled' limit 1;
    ask := other is not null or q.status <> 'open' or (q.ends_at <= now() and o.status <> 'unpaid');
    if ask then insert into public.order_flags (order_id, say) values (o.id, case when other is not null then 'This request was paid twice, also with order ' || other || '. Refund one of them.' else 'Paid after this price had ended. Confirm it only if you still make it for ₹' || o.total || '. If not, refund it.' end); end if;
    update public.quotes set status = 'replaced' where request_id = q.request_id and status = 'open' and id <> q.id; update public.quotes set status = 'accepted' where id = q.id;
    update public.quote_requests set status = 'ordered', turn = nullif(turn, 'customer') where id = q.request_id;
  elsif o.status <> 'unpaid' then -- the time was up, but the money still came
    perform private.take(o.id);
    select coalesce(bool_or(i.held < i.qty and not coalesce(x.to_order, false)), false) into short from public.order_items i left join public.products x on x.id = i.product_id where i.order_id = o.id;
    insert into public.order_flags (order_id, say) values (o.id, case when short then 'Paid after its time was up, and a piece has sold out since. Print another or refund.' when o.created_at < now() - interval '1 day' then 'Paid more than a day late, at the price of back then. Confirm it only if you still sell it for ₹' || o.total || '. If not, refund it.' else 'Paid after its time was up. Check that the customer did not order twice.' end);
    ask := o.created_at < now() - interval '1 day'; -- an old offer or coupon must not come back by paying late
  end if;
  update public.orders set status = case when ask then 'new' else 'confirmed' end, paid_at = now(), hold_until = null where id = o.id returning status into o.status;
  return o.status;
end $$;

create or replace function public.add_file(p_key_hash text, p_name text, p_kind text, p_type text, p_size integer, p_visitor text) returns uuid language plpgsql security definer set search_path = '' as $$
declare f uuid; n int; b bigint;
begin
  perform pg_advisory_xact_lock(7003);
  select count(*), coalesce(sum(size), 0) into n, b from public.quote_files where key_hash = p_key_hash;
  if n >= 12 then raise exception 'too_many_files'; end if; -- the form stops at 5. The rest is for second thoughts
  if b + p_size > 157286400 then raise exception 'too_big'; end if; -- 150 MB together
  if (select coalesce(sum(size), 0) from public.quote_files where visitor = p_visitor and created_at > now() - interval '1 day') + p_size > 629145600 then raise exception 'too_much'; end if; -- 600 MB a day, so one visitor cannot use up what is for everybody
  if (select coalesce(sum(size), 0) from public.quote_files where visitor = p_visitor and request_id is null and return_id is null) + p_size > 314572800 then raise exception 'too_much'; end if; -- 300 MB of it can wait without a request, so nobody can fill up the place where files wait
  if (select coalesce(sum(size), 0) from public.quote_files where request_id is null and return_id is null) + p_size > 1073741824 -- 1 GB that belongs to nothing yet
    or (select coalesce(sum(f.size), 0) from public.quote_files f join public.quote_requests r on r.id = f.request_id where r.status = 'new' and f.gone_at is null) + p_size > 5368709120 then raise exception 'full'; end if; -- 5 GB that nobody has answered
  insert into public.quote_files (key_hash, name, kind, type, size, visitor) values (p_key_hash, p_name, p_kind, p_type, p_size, p_visitor) returning id into f; return f;
end $$;
