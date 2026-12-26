-- Step 7: the print queue, money back, credit notes, returns, and parcels booked with Shiprocket.
-- As before, every function that changes an order, its stock or its money takes lock 7002 first.

-- ---------- when the cash for a cash order reached us ----------
alter table public.orders add cash_at timestamptz;
grant select (cash_at) on public.orders to authenticated;
create function private.cash_in() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'delivered' and new.pay = 'cod' and new.paid_at is null then new.cash_at := coalesce(old.cash_at, now()); elsif new.status = 'shipped' then new.cash_at := null; end if;
  return new;
end $$;
create trigger cash_in before update of status on public.orders for each row execute function private.cash_in();
update public.orders o set cash_at = coalesce((select max(s.at) from public.order_steps s where s.order_id = o.id and s.status = 'delivered'), o.updated_at) where status = 'delivered' and pay = 'cod' and paid_at is null;

-- ---------- returns. A customer asks, the owner says yes or no ----------
create table public.returns (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders on delete cascade,
  kind text not null check (kind in ('broken', 'wrong', 'mind')), -- mind = changed their mind
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30), -- [{n, qty}]: lines of the order
  say text not null default '' check (char_length(say) <= 1000),
  status text not null default 'asked' check (status in ('asked', 'yes', 'here', 'done', 'no', 'withdrawn')), -- yes = we wait for the parcel, here = it is back or need not come back
  how text check (how in ('refund', 'new')), back boolean, -- what the owner decided: money or a new piece, and whether the old one has to come back
  reply text not null default '' check (char_length(reply) <= 600),
  courier text check (char_length(courier) between 2 and 60), tracking text check (tracking ~ '^[A-Za-z0-9-]{4,40}$'), -- how the new piece travels
  came_at timestamptz, closed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (status in ('asked', 'no', 'withdrawn') or (how is not null and back is not null))
);
create unique index returns_one_open on public.returns (order_id) where status in ('asked', 'yes', 'here');
create index returns_order on public.returns (order_id, created_at);
create trigger touch before update on public.returns for each row execute function private.touch();
create table public.return_upi (return_id uuid primary key references public.returns on delete cascade, upi text not null check (upi ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}$')); -- where a cash customer wants the money. Owner only, and wiped once it is paid

-- ---------- money back. In paise, like payments ----------
create table public.refunds (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders on delete restrict,
  payment_id text references public.payments on delete restrict, -- empty = paid back by hand, outside Razorpay
  return_id uuid references public.returns on delete set null,
  amount int not null check (amount > 0),
  status text not null default 'asked' check (status in ('asked', 'pending', 'done', 'failed')), -- asked = written down here, Razorpay has not answered yet
  rz_refund text unique check (rz_refund ~ '^rfnd_[A-Za-z0-9]{6,40}$'), proof text not null default '' check (char_length(proof) <= 60), -- proof: the UPI or bank reference of a refund by hand
  problem text not null default '', by_email text not null default '', checked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), done_at timestamptz,
  check (payment_id is not null or (rz_refund is null and status = 'done'))
);
create index refunds_order on public.refunds (order_id);
create index refunds_payment on public.refunds (payment_id);
create index refunds_open on public.refunds (checked_at) where status in ('asked', 'pending');
create trigger touch before update on public.refunds for each row execute function private.touch();

-- ---------- credit notes: an invoice is never changed, so money back after one needs its own paper ----------
create table public.credit_notes (
  no text primary key check (char_length(no) <= 16), order_id uuid not null references public.orders on delete restrict, invoice_no text not null references public.invoices on delete restrict,
  issued_at timestamptz not null default now(), lines jsonb not null, -- one line for each GST rate
  taxable numeric(12, 2) not null, cgst numeric(12, 2) not null, sgst numeric(12, 2) not null, igst numeric(12, 2) not null, total numeric(12, 2) not null check (total > 0),
  check (taxable + cgst + sgst + igst = total), check (cgst = sgst)
);
create index credit_notes_order on public.credit_notes (order_id);
create trigger permanent before update or delete on public.credit_notes for each row execute function private.invoice_is_final();
create trigger permanent_all before truncate on public.credit_notes for each statement execute function private.invoice_is_final();

-- ---------- the print queue ----------
create table public.printers (id uuid primary key default gen_random_uuid(), name text not null unique check (char_length(name) between 1 and 30), active boolean not null default true, created_at timestamptz not null default now());
create table public.print_jobs (
  id bigint generated always as identity primary key,
  order_id uuid not null, n int not null, foreign key (order_id, n) references public.order_items on delete cascade, order_no text not null, -- no name, phone or address: the person at the printer does not need them
  return_id uuid references public.returns on delete cascade,  -- a new piece for one that was broken or wrong
  product_id uuid references public.products on delete set null, slug text not null, name text not null, what text not null, colour text not null, size_name text not null, mm int not null, mat text not null, asked text, -- asked: the request with the files
  qty int not null check (qty > 0), made int not null default 0 check (made between 0 and qty), last int not null default 0, last_used int not null default 0, -- last: how many came out at the last press, so a wrong press can be taken back
  status text not null default 'waiting' check (status in ('waiting', 'printing', 'done', 'gone')), void boolean not null default false, -- void: the order was cancelled while this was printing
  printer_id uuid references public.printers on delete set null, grams int, hours numeric(8, 1), -- for one piece, as far as we know
  used int not null default 0 check (used >= 0), fails int not null default 0, -- used: filament in grams, failed tries included
  due date not null, started_at timestamptz, done_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index print_jobs_open on public.print_jobs (due) where status in ('waiting', 'printing');
create index print_jobs_order on public.print_jobs (order_id, n);
create index print_jobs_return on public.print_jobs (return_id); create index print_jobs_product on public.print_jobs (product_id); create index print_jobs_printer on public.print_jobs (printer_id);
create trigger touch before update on public.print_jobs for each row execute function private.touch();
create table public.print_fails (id bigint generated always as identity primary key, job_id bigint not null references public.print_jobs on delete cascade, qty int not null check (qty > 0), grams int not null check (grams between 0 and 1000000), why text not null default '' check (char_length(why) <= 200), by_email text not null default '', at timestamptz not null default now()); -- wasted filament, for the accounts
create index print_fails_job on public.print_fails (job_id);

-- ---------- parcels booked with Shiprocket ----------
create table public.parcels (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders on delete cascade, return_id uuid references public.returns on delete cascade,
  ref text not null unique,                             -- our number at Shiprocket, like TX2001-1. The same number twice gives the same parcel there
  grams int not null check (grams between 1 and 50000), long int not null check (long between 1 and 200), wide int not null check (wide between 1 and 200), high int not null check (high between 1 and 200), -- the packed box, in cm
  courier_id int not null, courier text not null check (char_length(courier) between 2 and 60), rate numeric(10, 2) not null check (rate >= 0), -- the price we were told when booking
  sr_order bigint, sr_shipment bigint, awb text unique check (awb ~ '^[A-Za-z0-9-]{4,40}$'), label text check (label ~ '^https?://'), pickup text not null default '' check (char_length(pickup) <= 80),
  status text not null default 'open' check (status in ('open', 'booked', 'moving', 'done', 'back', 'lost', 'off')), -- open = not booked yet, back = returned to us, off = cancelled
  code int, say text not null default '', place text not null default '', at timestamptz, -- the newest scan
  problem text not null default '', checked_at timestamptz, by_email text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index parcels_one_live on public.parcels (order_id, coalesce(return_id, '00000000-0000-0000-0000-000000000000')) where status in ('open', 'booked', 'moving');
create index parcels_order on public.parcels (order_id); create index parcels_return on public.parcels (return_id);
create index parcels_live on public.parcels (checked_at) where status in ('booked', 'moving');
create trigger touch before update on public.parcels for each row execute function private.touch();

-- ---------- who may read what. Nobody writes these tables but the functions below. Only printers are the owner's to edit ----------
alter table public.returns enable row level security; alter table public.return_upi enable row level security; alter table public.refunds enable row level security; alter table public.credit_notes enable row level security;
alter table public.printers enable row level security; alter table public.print_jobs enable row level security; alter table public.print_fails enable row level security; alter table public.parcels enable row level security;
grant select on public.returns, public.return_upi, public.credit_notes, public.printers, public.print_jobs, public.print_fails, public.parcels to authenticated;
grant select (id, order_id, payment_id, return_id, amount, status, rz_refund, proof, created_at, done_at) on public.refunds to authenticated; -- a problem is told to the owner as "look at this"
grant insert (name), update (name, active) on public.printers to authenticated;
grant select on public.returns, public.refunds, public.credit_notes, public.parcels, public.payments, public.print_jobs to service_role;
create policy "returns of orders you may see" on public.returns for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create policy "refunds of orders you may see" on public.refunds for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create policy "credit notes of orders you may see" on public.credit_notes for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create policy "owner only" on public.return_upi for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner and maker see printers" on public.printers for select to authenticated using ((select private.staff_role()) in ('owner', 'maker'));
create policy "owner adds printers" on public.printers for insert to authenticated with check ((select private.staff_role()) = 'owner');
create policy "owner changes printers" on public.printers for update to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');
create policy "staff see the queue" on public.print_jobs for select to authenticated using ((select private.staff_role()) is not null);
create policy "owner and maker see failed prints" on public.print_fails for select to authenticated using ((select private.staff_role()) in ('owner', 'maker'));
create policy "owner and packer see parcels" on public.parcels for select to authenticated using ((select private.staff_role()) in ('owner', 'packer'));

-- ---------- small helpers ----------
create function private.note(p_target text, p_detail jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_email, action, target, detail) values (auth.uid(), auth.jwt() ->> 'email', 'order changed', p_target, p_detail) $$;
create function private.flag(p_order uuid, p_say text) returns void language sql security definer set search_path = '' as $$ insert into public.order_flags (order_id, say) values (p_order, p_say) $$;
-- what reached us for an order, and what we gave back or are giving back. Paise
create function private.got(o public.orders) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(p.amount) from public.payments p where p.order_id = o.id), 0) + case when o.cash_at is not null then o.total * 100::bigint else 0 end $$;
create function private.given(p_order uuid) returns bigint language sql stable security definer set search_path = '' as $$ select coalesce(sum(amount), 0) from public.refunds where order_id = p_order and status <> 'failed' $$;
create function private.delivered_at(p_order uuid) returns timestamptz language sql stable security definer set search_path = '' as $$ select max(at) from public.order_steps where order_id = p_order and status = 'delivered' $$;
-- pieces that exist go on the shelf, if the shop still sells that colour, size and material. Pieces made for a request never do
create function private.shelve(p_order uuid, p_n int, p_qty int) returns void language sql security definer set search_path = '' as $$
  insert into public.product_stock as s (product_id, colour, size, mat, qty)
    select i.product_id, i.colour, i.size, i.mat, p_qty from public.order_items i join public.orders o on o.id = i.order_id join public.products p on p.id = i.product_id
      where i.order_id = p_order and i.n = p_n and p_qty > 0 and o.quote_id is null and p.sizes -> i.size is not null and exists (select 1 from jsonb_array_elements(p.materials) m where m ->> 'id' = i.mat)
    on conflict (product_id, colour, size, mat) do update set qty = s.qty + excluded.qty $$;
-- as before, and now with the pieces that were printed for the order
create or replace function private.put_back(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare i record;
begin
  for i in select x.n, x.held + coalesce((select sum(j.made) from public.print_jobs j where j.order_id = x.order_id and j.n = x.n and j.return_id is null), 0)::int have from public.order_items x where x.order_id = p_order order by x.n loop perform private.shelve(p_order, i.n, i.have); end loop;
  update public.order_items set held = 0 where order_id = p_order;
end $$;

-- ---------- the queue follows the orders ----------
create function private.add_job(p_order uuid, p_n int, p_qty int, p_return uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.print_jobs (order_id, n, return_id, order_no, product_id, slug, name, what, colour, size_name, mm, mat, asked, qty, grams, hours, due)
    select o.id, i.n, p_return, o.no, i.product_id, i.slug, i.name, i.what, i.colour, i.size_name, i.mm, i.mat, o.asked, p_qty,
      case when p.id is not null then nullif(round(p.grams * z.k), 0) else (select r.grams from public.quote_requests r where r.no = o.asked) end, case when p.id is not null then nullif(round(p.hours * z.k, 1), 0) end, -- the bigger piece: same rule as the making cost
      (now() at time zone 'Asia/Kolkata')::date + case when p_return is null then o.days else 3 end
    from public.orders o join public.order_items i on i.order_id = o.id left join public.products p on p.id = i.product_id
      cross join lateral (select power(i.mm::numeric / nullif((p.sizes -> 0 ->> 'mm')::numeric, 0), 2) k) z where o.id = p_order and i.n = p_n and p_qty > 0 $$;
create function private.queue(p_order uuid) returns void language sql security definer set search_path = '' as $$
  select private.add_job(i.order_id, i.n, i.qty - i.held, null) from public.order_items i where i.order_id = p_order and i.held < i.qty and not exists (select 1 from public.print_jobs j where j.order_id = i.order_id and j.n = i.n and j.return_id is null) order by i.n $$;
create function private.queue_follows() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = new.status then return null; end if;
  if new.status = 'confirmed' then
    perform private.queue(new.id); update public.print_jobs set status = 'waiting', started_at = null where order_id = new.id and return_id is null and status = 'printing' and old.status = 'printing';
  elsif new.status = 'cancelled' then
    update public.print_jobs set status = case when status = 'waiting' then 'gone' else status end, void = true where order_id = new.id and return_id is null and status in ('waiting', 'printing');
  elsif new.status = 'packed' and old.status in ('confirmed', 'printing') then -- packed means every piece is there
    update public.print_jobs set used = used + coalesce(grams, 0) * (qty - made), last = 0, last_used = 0, made = qty, status = 'done', done_at = now() where order_id = new.id and return_id is null and status in ('waiting', 'printing');
  end if;
  return null;
end $$;
create trigger queue_follows after update of status on public.orders for each row execute function private.queue_follows();
select private.queue(id) from public.orders where status in ('confirmed', 'printing') order by created_at;
update public.print_jobs j set status = 'printing', started_at = now() from public.orders o where o.id = j.order_id and o.status = 'printing';

-- what the person at the printer does. seen: the job as it was on their screen
create function public.work_job(p_id bigint, p_seen timestamptz, p_do text, p_n int default null, p_grams int default null, p_printer uuid default null, p_why text default '') returns void language plpgsql security definer set search_path = '' as $$
declare j public.print_jobs; o public.orders; k int; g int;
begin
  if coalesce(private.staff_role() not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into j from public.print_jobs where id = p_id for update; if not found then raise exception 'not_found'; end if;
  if j.updated_at is distinct from p_seen then raise exception 'changed_elsewhere'; end if;
  select * into o from public.orders where id = j.order_id; k := coalesce(p_n, j.qty - j.made); g := coalesce(p_grams, j.grams * k, 0);
  if p_do in ('made', 'failed') and (j.status <> 'printing' or k not between 1 and j.qty - j.made or g not between 0 and 1000000) then raise exception 'not_possible'; end if;
  if p_do = 'start' and j.status = 'waiting' and not j.void then
    if p_printer is not null and not exists (select 1 from public.printers where id = p_printer and active) then raise exception 'not_possible'; end if;
    update public.print_jobs set status = 'printing', started_at = now(), printer_id = p_printer where id = j.id;
    if j.return_id is null and o.status = 'confirmed' then update public.orders set status = 'printing' where id = o.id; perform private.note(o.no, jsonb_build_object('status', jsonb_build_array(o.status, 'printing'))); end if;
  elsif p_do = 'made' then
    update public.print_jobs set made = made + k, last = k, last_used = g, used = used + g, status = case when made + k = qty then 'done' else status end, done_at = case when made + k = qty then now() end where id = j.id;
    if j.void then perform private.shelve(j.order_id, j.n, k); end if; -- the order is gone, the piece is good
  elsif p_do = 'failed' then
    insert into public.print_fails (job_id, qty, grams, why, by_email) values (j.id, k, g, coalesce(p_why, ''), coalesce(auth.jwt() ->> 'email', ''));
    update public.print_jobs set fails = fails + 1, used = used + g, last = 0, last_used = 0, status = case when void then 'gone' else 'waiting' end where id = j.id;
  elsif p_do = 'wait' and j.status = 'printing' and not j.void then -- pressed Start by mistake
    update public.print_jobs set status = 'waiting', started_at = null where id = j.id;
    if j.return_id is null and o.status = 'printing' and not exists (select 1 from public.print_jobs x where x.order_id = o.id and x.return_id is null and (x.status in ('printing', 'done') or x.made > 0 or x.fails > 0)) then
      update public.orders set status = 'confirmed' where id = o.id; perform private.note(o.no, jsonb_build_object('status', jsonb_build_array(o.status, 'confirmed'))); end if;
  elsif p_do = 'undo' and j.last > 0 and j.status in ('printing', 'done') and not j.void and (case when j.return_id is null then o.status in ('confirmed', 'printing') else exists (select 1 from public.returns r where r.id = j.return_id and r.how = 'new' and r.status in ('yes', 'here')) end) then
    update public.print_jobs set made = made - last, used = greatest(0, used - last_used), last = 0, last_used = 0, status = 'printing', done_at = null where id = j.id;
  elsif p_do = 'stop' and j.status = 'printing' and j.void then update public.print_jobs set status = 'gone' where id = j.id;
  else raise exception 'not_possible'; end if;
end $$;

-- The 3D files of the jobs that are open, so whoever prints can get them. Nothing else of a request, and no closed job
create function public.print_files(p_job bigint default null) returns table (job_id bigint, bucket text, path text, name text) language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(private.staff_role() not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  return query select j.id, 'originals', x.original, coalesce(x.original_name, 'model.stl') from public.print_jobs j join public.product_private x on x.product_id = j.product_id where j.status in ('waiting', 'printing') and x.original is not null and (p_job is null or j.id = p_job)
    union all select j.id, 'requests', 'r/' || f.id, f.name from public.print_jobs j join public.quote_requests r on r.no = j.asked join public.quote_files f on f.request_id = r.id where j.status in ('waiting', 'printing') and f.kind = 'model' and f.ready and f.gone_at is null and (p_job is null or j.id = p_job);
end $$;

-- ---------- credit notes ----------
-- Writes one for all the money that has gone back and is not on paper yet, so calling it twice does no harm. Money still with the bank waits: it can fail, and a credit note is final. Money that was paid too much was never on the invoice.
-- Shares are worked out from the running total, so several part refunds add up to exactly the invoice.
create function private.credit(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; v public.invoices; g record; was numeric; now_ numeric; k0 numeric; k1 numeric; c0 numeric := 0; c1 numeric := 0; e0 numeric; e1 numeric; net numeric; half numeric; ig numeric; t_half numeric := 0; t_ig numeric := 0; run numeric := 0; out jsonb := '[]'; got bigint; yr text := private.tax_year((now() at time zone 'Asia/Kolkata')::date); n int;
begin
  select * into v from public.invoices where order_id = p_order; if not found then return; end if;
  select * into o from public.orders where id = p_order; got := private.got(o);
  now_ := coalesce((select sum(amount) from public.refunds where order_id = o.id and status = 'done'), 0) / 100.0 - greatest(0, got / 100.0 - o.total);
  if got = 0 and o.status in ('cancelled', 'returned') then now_ := v.total; end if; -- never paid, never kept
  now_ := least(now_, v.total); was := coalesce((select sum(total) from public.credit_notes where order_id = o.id), 0); if now_ <= was then return; end if;
  k0 := was / v.total; k1 := now_ / v.total;
  for g in select (x ->> 'rate')::numeric rate, x ->> 'hsn' hsn, sum((x ->> 'net')::numeric) net, sum((x ->> 'tax')::numeric) tax, string_agg(x ->> 'name', ', ' order by at) names from jsonb_array_elements(v.lines) with ordinality t(x, at) group by 1, 2 order by min(at) loop
    run := run + g.net; e0 := round(run * k0, 2); e1 := round(run * k1, 2); net := (e1 - c1) - (e0 - c0); c0 := e0; c1 := e1;
    half := case when v.interstate then 0 else round(g.tax / 2 * k1, 2) - round(g.tax / 2 * k0, 2) end; ig := case when v.interstate then round(g.tax * k1, 2) - round(g.tax * k0, 2) else 0 end;
    out := out || jsonb_build_object('name', g.names, 'hsn', g.hsn, 'rate', g.rate, 'taxable', net - 2 * half - ig, 'tax', 2 * half + ig, 'net', net); t_half := t_half + half; t_ig := t_ig + ig;
  end loop;
  insert into private.invoice_numbers as c (year, last) values ('CN' || yr, 1) on conflict (year) do update set last = c.last + 1 returning last into n;
  insert into public.credit_notes (no, order_id, invoice_no, lines, taxable, cgst, sgst, igst, total) values ('CN/' || yr || '/' || lpad(n::text, greatest(5, length(n::text)), '0'), o.id, v.no, out, now_ - was - 2 * t_half - t_ig, t_half, t_half, t_ig, now_ - was);
end $$;

-- ---------- refunds ----------
-- everything we still have for an order, payment by payment. What the owner paid back by hand counts too, though it belongs to no payment. Razorpay sends nothing below ₹1
create function private.refund_all(p_order uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.refunds (order_id, payment_id, amount, by_email) select p_order, y.id, least(y.room, y.rest - y.before), coalesce(auth.jwt() ->> 'email', 'customer')
    from (select x.*, coalesce(sum(x.room) over (order by x.created_at, x.id rows between unbounded preceding and 1 preceding), 0) before, (select private.got(o) - private.given(o.id) from public.orders o where o.id = p_order) rest
      from (select p.id, p.created_at, p.amount - coalesce((select sum(r.amount) from public.refunds r where r.payment_id = p.id and r.status <> 'failed'), 0)::int room from public.payments p where p.order_id = p_order) x) y where least(y.room, y.rest - y.before) >= 100 $$;
-- after money went back: the paper, the letter, and the notes that asked for it
create function private.refunded(p_refund uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.refunds; o public.orders;
begin
  select * into r from public.refunds where id = p_refund; select * into o from public.orders where id = r.order_id;
  perform private.credit(o.id); perform private.tell_anew(o.id, 'refund', o.email);
  update public.order_flags f set done_at = now() where f.order_id = o.id and f.done_at is null and r.payment_id is not null and position(r.payment_id in f.say) > 0
    and (select sum(x.amount) from public.refunds x where x.payment_id = r.payment_id and x.status in ('pending', 'done')) >= (select p.amount from public.payments p where p.id = r.payment_id);
end $$;
-- every piece has come back for money: then the order itself is a returned one
create function private.all_back(p_order uuid) returns void language sql security definer set search_path = '' as $$
  update public.orders o set status = 'returned' where o.id = p_order and o.status = 'delivered' and not exists (select 1 from public.order_items i where i.order_id = o.id
    and i.qty > coalesce((select sum((x ->> 'qty')::int) from public.returns r, jsonb_array_elements(r.items) x where r.order_id = o.id and r.status = 'done' and r.how = 'refund' and r.back and (x ->> 'n')::int = i.n), 0)) $$;
-- The owner gives money back. It is written down first and sent to Razorpay after, so a crash in between loses nothing.
-- seen: what had gone back when they opened the page. Without it a double click would pay twice
create function public.start_refund(p_no text, p_payment text, p_amount int, p_seen bigint, p_return uuid default null, p_proof text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.orders; t public.returns; room bigint; f uuid;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where no = p_no for update; if not found then raise exception 'not_found'; end if;
  if private.given(o.id) is distinct from p_seen then raise exception 'changed_elsewhere'; end if;
  room := private.got(o) - private.given(o.id);
  if p_payment is not null then
    select least(room, p.amount - coalesce((select sum(r.amount) from public.refunds r where r.payment_id = p.id and r.status <> 'failed'), 0)) into room from public.payments p where p.id = p_payment and p.order_id = o.id; if not found then raise exception 'not_found'; end if;
  elsif char_length(trim(p_proof)) < 4 then raise exception 'no_proof'; end if;
  if p_amount is null or p_amount < 100 or p_amount > room then raise exception 'too_much'; end if;
  if p_return is not null then
    select * into t from public.returns where id = p_return and order_id = o.id and status = 'here' and how = 'refund' for update; if not found then raise exception 'not_possible'; end if;
  end if;
  insert into public.refunds (order_id, payment_id, return_id, amount, status, proof, by_email, done_at) values (o.id, p_payment, p_return, p_amount, case when p_payment is null then 'done' else 'asked' end, trim(p_proof), auth.jwt() ->> 'email', case when p_payment is null then now() end) returning id into f;
  if p_return is not null then
    update public.returns set status = 'done', closed_at = now() where id = t.id; perform private.all_back(o.id);
  end if;
  if p_payment is null then perform private.refunded(f); end if;
  perform private.note(o.no, jsonb_build_object('money back', jsonb_build_array(null, '₹' || trim_scale(round(p_amount / 100.0, 2))))); return f;
end $$;
-- What Razorpay says about a refund: ours (p_id), or one the owner made on Razorpay's own page. Safe to call as often as you like
create function public.refund_news(p_id uuid, p_rz text, p_payment text, p_amount int, p_status text, p_problem text default '') returns text language plpgsql security definer set search_path = '' as $$
declare r public.refunds; was text := 'asked';
begin
  perform pg_advisory_xact_lock(7002);
  if p_rz is not null then select * into r from public.refunds where rz_refund = p_rz for update; end if;
  if r.id is null and p_id is not null then select * into r from public.refunds where id = p_id and payment_id = p_payment and rz_refund is null for update; end if;
  if r.id is null then
    if p_rz is null or p_status = 'failed' or not exists (select 1 from public.payments where id = p_payment) then return null; end if;
    insert into public.refunds (order_id, payment_id, amount, rz_refund, by_email) select p.order_id, p.id, p_amount, p_rz, 'Razorpay' from public.payments p where p.id = p_payment returning * into r;
  end if;
  was := r.status; if was = 'done' or was = p_status or (was = 'failed' and p_status = 'pending') then if r.rz_refund is null and p_rz is not null then update public.refunds set rz_refund = p_rz where id = r.id; end if; return was; end if;
  update public.refunds set rz_refund = coalesce(rz_refund, p_rz), status = p_status, problem = left(coalesce(p_problem, ''), 300), done_at = case when p_status = 'done' then now() end where id = r.id;
  if p_status = 'failed' then perform private.flag(r.order_id, '₹' || trim_scale(round(r.amount / 100.0, 2)) || ' could not be sent back. ' || case when p_problem = '' then 'Razorpay gave no reason.' else p_problem end || ' Try again, or pay it back by UPI and write that down here.');
  elsif was in ('asked', 'failed') then perform private.refunded(r.id); else perform private.credit(r.order_id); end if; -- it was with the bank: the letter is out, the paper is not
  return p_status;
end $$;
create function public.refund_checked(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$ update public.refunds set checked_at = now() where id = any (p_ids) $$;

-- ---------- stages: now also cancelling a paid order, and a parcel that came back ----------
create function private.cancel(o public.orders) returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.parcels where order_id = o.id and return_id is null and status in ('booked', 'moving')) then raise exception 'parcel_booked'; end if;
  update public.parcels set status = 'off' where order_id = o.id and return_id is null and status = 'open';
  perform private.put_back(o.id); update public.orders set status = 'cancelled' where id = o.id;
  perform private.refund_all(o.id); perform private.credit(o.id); -- the credit note for a paid order comes when the money has gone back
  -- the request it came from is open for a new price again: the customer can ask, and after a no from us we can send one
  if o.quote_id is not null then update public.quote_requests r set status = case when private.staff_role() is null then 'withdrawn' else 'declined' end, turn = null where r.no = o.asked and r.status = 'ordered' and not exists (select 1 from public.orders x where x.asked = r.no and x.paid_at is not null and x.status <> 'cancelled'); end if;
end $$;
-- "Delhivery Surface via Shiprocket". An order keeps 40 letters of it
create function private.via(p_courier text) returns text language sql immutable set search_path = '' as $$ select trim(left(p_courier, 25)) || ' via Shiprocket' $$;
drop function public.move_order(text, text, text, text, text);
create function public.move_order(p_no text, p_from text, p_to text, p_courier text default null, p_tracking text default null, p_shelf boolean default false) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; c public.parcels; i record; r public.staff_role := private.staff_role();
begin
  if coalesce(r not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where no = p_no for update; if not found then raise exception 'not_found'; end if;
  if o.status is distinct from p_from or not coalesce(case p_to
    when 'confirmed' then o.status in ('new', 'printing')             -- the second one takes back a mistake, and so do the others marked *
    when 'printing' then o.status = 'confirmed'
    when 'packed' then o.status in ('confirmed', 'printing', 'shipped')  -- *
    when 'shipped' then o.status in ('packed', 'shipped', 'delivered')   -- * shipped again = a corrected tracking number
    when 'delivered' then o.status = 'shipped'
    when 'returned' then o.status = 'shipped'                            -- refused at the door, or nobody was there
    when 'cancelled' then o.status in ('new', 'confirmed', 'printing', 'packed') end, false) then raise exception 'not_possible'; end if;
  if o.status = 'delivered' and (exists (select 1 from public.returns where order_id = o.id) or exists (select 1 from public.refunds where order_id = o.id and status <> 'failed')) then raise exception 'not_possible'; end if;
  if p_to = 'cancelled' then
    if r <> 'owner' and (private.got(o) > 0 or private.delivered_at(o.id) is not null) then raise exception 'owner_only'; end if; -- it gives money back, or takes cash that was counted out of the books
    perform private.cancel(o); perform private.note(o.no, jsonb_build_object('status', jsonb_build_array(o.status, p_to))); return p_to;
  end if;
  if p_to = 'printing' then update public.print_jobs set status = 'printing', started_at = now() where order_id = o.id and return_id is null and status = 'waiting'; end if;
  if p_to = 'packed' and o.status <> 'shipped' then perform private.make_invoice(o); perform private.credit(o.id); end if; -- money may have gone back before there was an invoice
  if p_to = 'shipped' and o.status <> 'delivered' then
    if p_courier is null then -- booked with Shiprocket: it knows the courier and the number
      select * into c from public.parcels where order_id = o.id and return_id is null and status in ('booked', 'moving'); if not found then raise exception 'no_courier'; end if;
      p_courier := private.via(c.courier); p_tracking := c.awb;
    else
      if exists (select 1 from public.parcels where order_id = o.id and return_id is null and status in ('booked', 'moving')) then raise exception 'parcel_booked'; end if;
      update public.parcels set status = 'off' where order_id = o.id and return_id is null and status = 'open';
    end if;
    -- the customer already has another number: send the new one
    if (o.courier, o.tracking) is distinct from (p_courier, p_tracking) and exists (select 1 from public.emails e where e.order_id = o.id and e.kind = 'shipped' and (e.status <> 'waiting' or e.tries > 0)) then
      perform private.tell_anew(o.id, 'tracking', o.email);
    end if;
    update public.orders set courier = p_courier, tracking = p_tracking where id = o.id;
  end if;
  update public.orders set status = p_to where id = o.id;
  if p_to = 'returned' then
    update public.parcels set status = 'back' where order_id = o.id and return_id is null and status in ('booked', 'moving');
    if p_shelf then for i in select n, qty from public.order_items where order_id = o.id order by n loop perform private.shelve(o.id, i.n, i.qty); end loop; end if;
    perform private.credit(o.id);
    if private.got(o) > private.given(o.id) then perform private.flag(o.id, 'The parcel came back and the customer has paid. Give the money back.'); end if;
  end if;
  perform private.note(o.no, case when p_to = o.status then jsonb_build_object('tracking', jsonb_build_array(o.tracking, p_tracking)) else jsonb_build_object('status', jsonb_build_array(o.status, p_to)) end);
  return p_to;
end $$;

-- as before, but a cancelled order no longer counts as the one that was paid: its request can get a new price
create or replace function public.accept_quote(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.quote_requests; q public.quotes; o public.orders; s public.shop_settings; pr public.products;
begin
  perform pg_advisory_xact_lock(7002);
  select * into q from public.quotes where id = (p ->> 'quote')::uuid and request_id = (p ->> 'request')::uuid; if not found then raise exception 'replaced'; end if;
  select * into r from public.quote_requests where id = q.request_id for update;
  select * into o from public.orders where asked = r.no and paid_at is not null and status <> 'cancelled' order by paid_at limit 1; if found then return jsonb_build_object('no', o.no, 'already', true); end if;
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
    select no into other from public.orders where asked = o.asked and paid_at is not null and status <> 'cancelled' limit 1;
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

-- The customer cancels. The shop's server has checked that it is their order. Possible until we start to print
create function public.customer_cancel(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where id = p_id for update; if not found then raise exception 'not_found'; end if;
  if o.status = 'cancelled' then return; end if;
  if o.status not in ('new', 'confirmed') or exists (select 1 from public.print_jobs j where j.order_id = o.id and (j.status <> 'waiting' or j.fails > 0 or j.made > 0)) then raise exception 'too_late'; end if;
  perform private.cancel(o); perform private.tell_owners(o.id, 'quit');
end $$;

-- ---------- returns ----------
-- a closed return needs no UPI ID any more, however it was closed. And an answer that is not true now does not go out
create function private.return_moves() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('done', 'no', 'withdrawn') then delete from public.return_upi where return_id = new.id; end if;
  if new.status in ('asked', 'withdrawn') then delete from public.emails where order_id = new.order_id and kind = 'back' and status = 'waiting'; end if;
  return null;
end $$;
create trigger return_moves after insert or update of status on public.returns for each row execute function private.return_moves();
-- p: kind, items, say, upi, key_hash and files
create function public.ask_return(p_order uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; t uuid; f uuid[] := array(select jsonb_array_elements_text(p -> 'files')::uuid); k int;
begin
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where id = p_order for update;
  if o.status is distinct from 'delivered' then raise exception 'not_delivered'; end if;
  if private.delivered_at(o.id) < now() - interval '7 days' then raise exception 'too_late'; end if;
  if exists (select 1 from public.returns where order_id = o.id and status in ('asked', 'yes', 'here')) then raise exception 'already'; end if;
  if (select count(*) from public.returns where order_id = o.id) >= 5 then raise exception 'too_many'; end if;
  if o.quote_id is not null and p ->> 'kind' = 'mind' then raise exception 'made_for_you'; end if;
  if p ->> 'kind' <> 'mind' and coalesce(cardinality(f), 0) = 0 then raise exception 'no_photo'; end if;
  if (select count(*) <> count(distinct x ->> 'n') from jsonb_array_elements(p -> 'items') x) or exists (select 1 from jsonb_array_elements(p -> 'items') x left join public.order_items i on i.order_id = o.id and i.n = (x ->> 'n')::int
    where i.n is null or (x ->> 'qty')::int not between 1 and i.qty - coalesce((select sum((y ->> 'qty')::int) from public.returns r, jsonb_array_elements(r.items) y where r.order_id = o.id and r.status = 'done' and r.how = 'refund' and (y ->> 'n')::int = i.n), 0)) then raise exception 'bad_items'; end if;
  insert into public.returns (order_id, kind, items, say) select o.id, p ->> 'kind', jsonb_agg(jsonb_build_object('n', (x ->> 'n')::int, 'qty', (x ->> 'qty')::int) order by (x ->> 'n')::int), p ->> 'say' from jsonb_array_elements(p -> 'items') x returning id into t;
  if p ->> 'upi' <> '' then insert into public.return_upi values (t, p ->> 'upi'); end if;
  if coalesce(cardinality(f), 0) > 0 then
    update public.quote_files set return_id = t where id = any (f) and key_hash = p ->> 'key_hash' and ready and kind = 'photo' and request_id is null and return_id is null; get diagnostics k = row_count; if k <> cardinality(f) then raise exception 'files'; end if;
  end if;
  perform private.tell_anew(o.id, 'wants', s.email) from public.staff s where s.role = 'owner' and s.active;
end $$;
create function public.leave_return(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7002);
  update public.returns set status = 'withdrawn', closed_at = now() where order_id = p_order and (status = 'asked' or (status = 'yes' and how = 'refund')); if not found then raise exception 'not_possible'; end if;
end $$;
-- yes (p: how, back, reply), no (reply), here (shelf: the pieces are good, back on the shelf), sent (courier, tracking), money (a new piece will not work after all), close (they never sent it, or the money went back another way)
-- what was set aside or printed for a return goes on the shelf, and what is not printed yet is not printed
create function private.unmake(t public.returns) returns void language plpgsql security definer set search_path = '' as $$
declare x record;
begin
  for x in select (y ->> 'n')::int n, (y ->> 'qty')::int - coalesce((select sum(j.qty - j.made) from public.print_jobs j where j.return_id = t.id and j.n = (y ->> 'n')::int), 0)::int have from jsonb_array_elements(t.items) y loop perform private.shelve(t.order_id, x.n, x.have); end loop;
  update public.print_jobs set void = true, status = case when status = 'waiting' then 'gone' else status end where return_id = t.id and status in ('waiting', 'printing');
end $$;
create function public.judge_return(p_id uuid, p_seen timestamptz, p_do text, p jsonb default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare t public.returns; o public.orders; r public.staff_role := private.staff_role(); x record; have int; c public.parcels;
begin
  if coalesce(not (r = 'owner' or (r = 'packer' and p_do in ('here', 'sent'))), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into t from public.returns where id = p_id for update; if not found then raise exception 'not_found'; end if;
  if t.updated_at is distinct from p_seen then raise exception 'changed_elsewhere'; end if;
  select * into o from public.orders where id = t.order_id;
  if p_do = 'yes' and t.status = 'asked' then
    update public.returns set how = p ->> 'how', back = (p ->> 'back')::boolean, reply = p ->> 'reply', status = case when (p ->> 'back')::boolean then 'yes' else 'here' end where id = t.id;
    if p ->> 'how' = 'new' then
      for x in select i.*, (y ->> 'qty')::int want from jsonb_array_elements(t.items) y join public.order_items i on i.order_id = o.id and i.n = (y ->> 'n')::int order by i.n loop
        have := 0;
        if o.quote_id is null then select least(s.qty, x.want) into have from public.product_stock s where s.product_id = x.product_id and s.colour = x.colour and s.size = x.size and s.mat = x.mat for update; have := coalesce(have, 0); end if;
        if have > 0 then update public.product_stock set qty = qty - have where product_id = x.product_id and colour = x.colour and size = x.size and mat = x.mat; end if;
        perform private.add_job(o.id, x.n, x.want - have, t.id);
      end loop;
    end if;
    perform private.tell_anew(o.id, 'back', o.email);
  elsif p_do = 'no' and t.status = 'asked' then
    if char_length(trim(p ->> 'reply')) < 5 then raise exception 'no_reason'; end if;
    update public.returns set status = 'no', reply = p ->> 'reply', closed_at = now() where id = t.id; perform private.tell_anew(o.id, 'back', o.email);
  elsif p_do = 'here' and t.status = 'yes' then
    update public.returns set status = 'here', came_at = now() where id = t.id;
    if (p ->> 'shelf')::boolean then for x in select (y ->> 'n')::int n, (y ->> 'qty')::int qty from jsonb_array_elements(t.items) y loop perform private.shelve(o.id, x.n, x.qty); end loop; end if;
  elsif p_do = 'sent' and t.status = 'here' and t.how = 'new' then
    if exists (select 1 from public.print_jobs where return_id = t.id and status in ('waiting', 'printing')) then raise exception 'not_printed'; end if;
    if p ->> 'courier' is null then select * into c from public.parcels where return_id = t.id and status in ('booked', 'moving'); if not found then raise exception 'no_courier'; end if;
    else
      if exists (select 1 from public.parcels where return_id = t.id and status in ('booked', 'moving')) then raise exception 'parcel_booked'; end if; update public.parcels set status = 'off' where return_id = t.id and status = 'open';
    end if;
    update public.returns set status = 'done', closed_at = now(), courier = coalesce(p ->> 'courier', private.via(c.courier)), tracking = coalesce(p ->> 'tracking', c.awb) where id = t.id; perform private.tell_anew(o.id, 'back', o.email);
  elsif p_do = 'money' and t.status in ('yes', 'here') and t.how = 'new' then
    if exists (select 1 from public.parcels where return_id = t.id and status in ('booked', 'moving')) then raise exception 'parcel_booked'; end if; update public.parcels set status = 'off' where return_id = t.id and status = 'open';
    perform private.unmake(t); update public.returns set how = 'refund' where id = t.id; perform private.tell_anew(o.id, 'back', o.email);
  elsif p_do = 'close' and t.status = 'yes' then
    if t.how = 'new' then perform private.unmake(t); end if; update public.returns set status = 'withdrawn', closed_at = now() where id = t.id;
  elsif p_do = 'close' and t.status = 'here' and t.how = 'refund' and private.given(o.id) > 0 then
    update public.returns set status = 'done', closed_at = now() where id = t.id; perform private.all_back(o.id);
  else raise exception 'not_possible'; end if;
  perform private.note(o.no, jsonb_build_object('return', jsonb_build_array(t.status, p_do)));
end $$;

-- photos of a return use the same uploads as requests
alter table public.quote_files add return_id uuid references public.returns on delete cascade, add check (request_id is null or return_id is null);
create index quote_files_return on public.quote_files (return_id);
grant select (return_id) on public.quote_files to authenticated;
drop policy "files of requests you may see" on public.quote_files;
create policy "files of requests and returns you may see" on public.quote_files for select to authenticated using (exists (select 1 from public.quote_requests r where r.id = request_id) or exists (select 1 from public.returns t where t.id = return_id));
create or replace function public.add_file(p_key_hash text, p_name text, p_kind text, p_type text, p_size int, p_visitor text) returns uuid language plpgsql security definer set search_path = '' as $$
declare f uuid; n int; b bigint;
begin
  perform pg_advisory_xact_lock(7003);
  select count(*), coalesce(sum(size), 0) into n, b from public.quote_files where key_hash = p_key_hash;
  if n >= 12 then raise exception 'too_many_files'; end if; -- the form stops at 5. The rest is for second thoughts
  if b + p_size > 157286400 then raise exception 'too_big'; end if; -- 150 MB together
  if (select coalesce(sum(size), 0) from public.quote_files where visitor = p_visitor and created_at > now() - interval '1 day') + p_size > 629145600 then raise exception 'too_much'; end if; -- 600 MB a day, so one visitor cannot use up what is for everybody
  if (select coalesce(sum(size), 0) from public.quote_files where request_id is null and return_id is null) + p_size > 1073741824 -- 1 GB that belongs to nothing yet
    or (select coalesce(sum(f.size), 0) from public.quote_files f join public.quote_requests r on r.id = f.request_id where r.status = 'new' and f.gone_at is null) + p_size > 5368709120 then raise exception 'full'; end if; -- 5 GB that nobody has answered
  insert into public.quote_files (key_hash, name, kind, type, size, visitor) values (p_key_hash, p_name, p_kind, p_type, p_size, p_visitor) returning id into f; return f;
end $$;
create or replace function public.drop_file(p_id uuid) returns void language sql security definer set search_path = '' as $$ delete from public.quote_files where id = p_id and request_id is null and return_id is null $$;
create or replace function private.attach(p_request uuid, p_message bigint, p_key_hash text, p_files uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if coalesce(cardinality(p_files), 0) = 0 then return; end if;
  update public.quote_files set request_id = p_request, message_id = p_message where id = any (p_files) and key_hash = p_key_hash and ready and request_id is null and return_id is null; get diagnostics n = row_count;
  if n <> cardinality(p_files) then raise exception 'files'; end if;
  if (select count(*) from public.quote_files where request_id = p_request) > 40 then raise exception 'too_many_files'; end if;
end $$;
create or replace function public.old_files(p_max int) returns table (id uuid) language sql security definer set search_path = '' as $$
  update public.quote_files set visitor = '' where visitor <> '' and created_at < now() - interval '1 day';
  update public.quote_files set ready = false where id in ( -- not ready = nobody can send it any more while it is being deleted
    select f.id from public.quote_files f left join public.quote_requests r on r.id = f.request_id left join public.returns t on t.id = f.return_id where f.gone_at is null and case when t.id is not null then t.closed_at < now() - interval '90 days' when r.id is null then f.created_at < now() - interval '3 hours'
      else r.updated_at < now() - interval '90 days' and (r.status in ('new', 'declined', 'withdrawn')
        or (r.status = 'quoted' and not exists (select 1 from public.quotes q where q.request_id = r.id and q.status = 'open' and q.ends_at > now() - interval '90 days'))
        or (r.status = 'ordered' and not exists (select 1 from public.orders o where o.asked = r.no and o.paid_at is not null and (o.status not in ('delivered', 'returned', 'cancelled') or o.updated_at > now() - interval '90 days')))) end
    order by f.created_at limit p_max for update of f skip locked) returning id $$;
create or replace function public.forget_files(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$
  update public.quote_files set gone_at = now() where id = any (p_ids) and (request_id is not null or return_id is not null);
  delete from public.quote_files where id = any (p_ids) and request_id is null and return_id is null and not ready $$;

-- ---------- parcels ----------
-- p: grams, long, wide, high, courier_id, courier, rate. Gives back the parcel to book. The same box again is the same parcel, so pressing twice books once
create function public.open_parcel(p_no text, p_return uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.orders; c public.parcels; f uuid;
begin
  if coalesce(private.staff_role() not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into o from public.orders where no = p_no for update; if not found then raise exception 'not_found'; end if;
  if p_return is null then if o.status <> 'packed' then raise exception 'not_possible'; end if;
  elsif not exists (select 1 from public.returns t where t.id = p_return and t.order_id = o.id and t.status = 'here' and t.how = 'new') or exists (select 1 from public.print_jobs where return_id = p_return and status in ('waiting', 'printing')) then raise exception 'not_possible'; end if;
  select * into c from public.parcels where order_id = o.id and return_id is not distinct from p_return and status in ('open', 'booked', 'moving') for update;
  if c.status in ('booked', 'moving') then raise exception 'parcel_booked'; end if;
  if c.id is not null then
    if (c.grams, c.long, c.wide, c.high) = ((p ->> 'grams')::int, (p ->> 'long')::int, (p ->> 'wide')::int, (p ->> 'high')::int) then
      update public.parcels set courier_id = (p ->> 'courier_id')::int, courier = p ->> 'courier', rate = (p ->> 'rate')::numeric, problem = '' where id = c.id; return c.id; end if;
    update public.parcels set status = 'off' where id = c.id;
  end if;
  insert into public.parcels (order_id, return_id, ref, grams, long, wide, high, courier_id, courier, rate, by_email)
    values (o.id, p_return, o.no || '-' || (select count(*) + 1 from public.parcels where order_id = o.id), (p ->> 'grams')::int, (p ->> 'long')::int, (p ->> 'wide')::int, (p ->> 'high')::int, (p ->> 'courier_id')::int, p ->> 'courier', (p ->> 'rate')::numeric, auth.jwt() ->> 'email') returning id into f;
  return f;
end $$;
-- a new piece that did not arrive after all: the return waits for us again. A lost or broken one is printed once more
create function private.piece_again(c public.parcels, p_lost boolean) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.returns t set status = 'here', closed_at = null where t.id = c.return_id and t.how = 'new' and (t.status = 'here' or (t.status = 'done' and not exists (select 1 from public.returns x where x.order_id = t.order_id and x.status in ('asked', 'yes', 'here')))); if not found then return false; end if;
  if p_lost then perform private.add_job(t.order_id, (y ->> 'n')::int, (y ->> 'qty')::int, t.id) from public.returns t, jsonb_array_elements(t.items) y where t.id = c.return_id; end if; return true;
end $$;
-- what Shiprocket answered while booking or cancelling. Only the shop's server calls it
create function public.parcel_set(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c public.parcels; no_ text; off_ boolean := coalesce(p ->> 'off' = 'true', false); two boolean;
begin
  perform pg_advisory_xact_lock(7002); select * into c from public.parcels where id = p_id for update; if not found then raise exception 'not_found'; end if;
  two := exists (select 1 from public.parcels x where x.id <> c.id and x.order_id = c.order_id and x.return_id is not distinct from c.return_id and x.status in ('open', 'booked', 'moving'));
  update public.parcels set sr_order = coalesce((p ->> 'sr_order')::bigint, sr_order), sr_shipment = coalesce((p ->> 'sr_shipment')::bigint, sr_shipment), awb = coalesce(p ->> 'awb', awb), courier = coalesce(p ->> 'courier', courier), label = coalesce(p ->> 'label', label), pickup = coalesce(p ->> 'pickup', pickup), problem = coalesce(left(p ->> 'problem', 300), problem),
    status = case when off_ then 'off' when p ->> 'awb' is not null and c.awb is null and (status = 'open' or (status = 'off' and not two)) then 'booked' else status end where id = c.id;
  if off_ or p ->> 'awb' is not null then select no into no_ from public.orders where id = c.order_id; perform private.note(no_, jsonb_build_object('parcel', jsonb_build_array(c.awb, case when off_ then 'cancelled' else p ->> 'awb' end))); end if;
  -- booked after all, though we had given up on it: it costs money, so it must not be forgotten
  if p ->> 'awb' is not null and c.awb is null and c.status = 'off' then perform private.flag(c.order_id, 'Shiprocket did book parcel ' || (p ->> 'awb') || ' after all. If you do not need it, cancel it ' || case when two then 'on Shiprocket''s page.' else 'here.' end); end if;
  if off_ and c.status = 'booked' and c.return_id is not null then perform private.piece_again(c, false); end if;
end $$;
-- Where a parcel is. The numbers are Shiprocket's shipment states. The order moves along by itself, but never backwards
create function public.parcel_news(p_awb text, p_code int, p_say text, p_place text, p_at timestamptz) returns text language plpgsql security definer set search_path = '' as $$
declare c public.parcels; o public.orders; s text; via text; again boolean := false;
begin
  perform pg_advisory_xact_lock(7002);
  select * into c from public.parcels where awb = p_awb for update; if not found then return null; end if;
  update public.parcels set checked_at = now() where id = c.id;
  if c.status not in ('booked', 'moving') or (c.at is not null and p_at < c.at) or (c.code is not distinct from p_code and c.at is not distinct from p_at) then return c.status; end if;
  s := case when p_code in (7, 23, 26) then 'done' when p_code in (10, 14) then 'back' when p_code in (12, 24, 25, 44) then 'lost' when p_code in (8, 45) then 'off'
    when p_code in (6, 9, 17, 18, 21, 22, 38, 39, 40, 41, 42, 46, 48, 50, 51, 75, 76, 77, 78) then 'moving' else c.status end;
  update public.parcels set code = p_code, say = left(coalesce(p_say, ''), 120), place = left(coalesce(p_place, ''), 80), at = p_at, status = s where id = c.id;
  select * into o from public.orders where id = c.order_id for update; via := private.via(c.courier);
  if c.return_id is not null then -- the new piece for a broken one
    if s in ('moving', 'done') then update public.returns set status = 'done', closed_at = now(), courier = via, tracking = c.awb where id = c.return_id and status = 'here'; if found then perform private.tell_anew(o.id, 'back', o.email); end if;
    elsif s in ('back', 'lost', 'off') then again := private.piece_again(c, s = 'lost'); end if;
  elsif s in ('moving', 'done') and p_code not in (9, 40, 41, 46) then
    if o.status = 'packed' then update public.orders set courier = via, tracking = c.awb, status = 'shipped' where id = o.id; o.status := 'shipped'; perform private.note(o.no, '{"status": ["packed", "shipped"]}'); end if;
    if s = 'done' and o.status = 'shipped' then update public.orders set status = 'delivered' where id = o.id; perform private.note(o.no, '{"status": ["shipped", "delivered"]}'); end if;
  end if;
  if c.code is distinct from p_code then
    if p_code = 21 then perform private.flag(o.id, 'The courier could not deliver ' || c.awb || '. Call the customer, then ask for a new try at Shiprocket.');
    elsif p_code = 9 then perform private.flag(o.id, 'The courier is bringing ' || c.awb || ' back to you. Shiprocket charges the way back too.');
    elsif s = 'back' then perform private.flag(o.id, 'Parcel ' || c.awb || ' is back with you. ' || case when again then 'Talk to the customer, then send the new piece again or give the money back.' when c.return_id is not null then 'It held a new piece. Talk to the customer.' else 'Talk to the customer. To send it again, go back to packed. If not, press "It came back to us".' end);
    elsif s = 'lost' then perform private.flag(o.id, 'The courier says parcel ' || c.awb || ' is ' || case when p_code = 12 then 'lost' else 'damaged' end || '. Claim it at Shiprocket. ' || case when again then 'The piece is in the print queue again.' else 'Then talk to the customer, and give the money back if they want it.' end);
    elsif s = 'off' then perform private.flag(o.id, 'The courier cancelled parcel ' || c.awb || '. Book it again.');
    elsif p_code in (13, 20) then perform private.flag(o.id, 'The courier did not pick up parcel ' || c.awb || '. Ask for a new pickup at Shiprocket.'); end if;
  end if;
  return s;
end $$;
create function public.parcels_checked(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$ update public.parcels set checked_at = now() where id = any (p_ids) $$;

-- ---------- emails ----------
-- refund and back go to the customer. quit (the customer cancelled) and wants (a return) go to the owner
alter table public.emails drop constraint emails_kind_check, add constraint emails_kind_check check (case when request_id is null then kind in ('received', 'confirmed', 'shipped', 'tracking', 'delivered', 'cancelled', 'refund', 'back', 'alert', 'look', 'quit', 'wants') else kind in ('asked', 'quote', 'answer', 'sorry', 'link', 'ask', 'question') end);
create or replace function private.fits(p_kind text, p_status text) returns boolean language sql immutable set search_path = '' as $$
  select case when p_kind in ('alert', 'look', 'quit', 'wants', 'refund', 'back') then true when p_kind = 'received' then p_status = 'new' when p_kind = 'confirmed' then p_status in ('confirmed', 'printing', 'packed') when p_kind = 'tracking' then p_status = 'shipped' else p_status = p_kind end $$;
drop policy "owner sees all, packer sees the customer's" on public.emails;
create policy "owner sees all, packer sees the customer's" on public.emails for select to authenticated using ((select private.staff_role()) = 'owner' or ((select private.staff_role()) = 'packer' and order_id is not null and kind not in ('alert', 'look', 'quit', 'wants')));
create or replace function public.send_again(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if coalesce(r not in ('owner', 'packer'), true) then raise exception 'not_allowed'; end if;
  update public.emails e set status = 'waiting', tries = 0, first_at = null, again = e.again + 1, next_at = now(), problem = '' where e.id = p_id and e.status <> 'waiting'
    and (exists (select 1 from public.orders o where o.id = e.order_id and private.fits(e.kind, o.status) and (r = 'owner' or e.kind not in ('alert', 'look', 'quit', 'wants'))
      and (e.kind <> 'back' or coalesce((select t.status from public.returns t where t.order_id = o.id order by t.created_at desc limit 1), '') not in ('asked', 'withdrawn'))) or (r = 'owner' and exists (select 1 from public.quote_requests q where q.id = e.request_id and private.fits_request(e.kind, q))));
  if not found then raise exception 'not_possible'; end if;
end $$;

-- ---------- a product in an open return is still needed ----------
create or replace function private.product_wanted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_level = 'STATEMENT' then perform pg_advisory_xact_lock(7002); return null; end if; -- not in the middle of somebody's order
  if exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id where i.product_id = old.id and (o.status in ('unpaid', 'new', 'confirmed', 'printing') or exists (select 1 from public.returns t where t.order_id = o.id and t.status in ('asked', 'yes', 'here')))) then raise exception 'in_an_order'; end if;
  if exists (select 1 from public.quote_requests r join public.quotes q on q.request_id = r.id where r.product_id = old.id and q.status = 'open' and q.ends_at > now()) then raise exception 'in_a_quote'; end if;
  return old;
end $$;

-- ---------- customers. The list shows no phone or address. Opening one is written to the log ----------
create function public.customers(p_find text) returns table (email text, name text, city text, orders int, spent bigint, last timestamptz) language plpgsql stable security definer set search_path = '' as $$
declare f text := '%' || regexp_replace(coalesce(p_find, ''), '([%_\\])', '\\\1', 'g') || '%';
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  return query select o.email, (array_agg(o.name order by o.created_at desc))[1], (array_agg(o.city order by o.created_at desc))[1], count(*)::int, sum(private.got(o) - private.given(o.id))::bigint, max(o.created_at) from public.orders o
    where o.status not in ('unpaid', 'expired') group by o.email having bool_or(o.email ilike f or o.name ilike f or o.city ilike f or o.phone like f or o.no ilike f) order by max(o.created_at) desc limit 200;
end $$;
create function public.open_customer(p_email text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  select jsonb_build_object('phones', (select jsonb_agg(distinct o.phone) from public.orders o where o.email = p_email and o.status not in ('unpaid', 'expired')),
    'places', (select jsonb_agg(distinct o.name || E'\n' || o.line || E'\n' || o.city || ', ' || o.state || ' ' || o.pin) from public.orders o where o.email = p_email and o.status not in ('unpaid', 'expired')),
    'orders', (select jsonb_agg(jsonb_build_object('no', o.no, 'at', o.created_at, 'status', o.status, 'total', o.total) order by o.created_at desc) from public.orders o where o.email = p_email and o.status not in ('unpaid', 'expired')),
    'requests', (select jsonb_agg(q.no order by q.created_at desc) from public.quote_requests q where q.email = p_email),
    'account', exists (select 1 from auth.users u where u.email = p_email)) into r;
  if r -> 'orders' = 'null' then raise exception 'not_found'; end if;
  insert into public.audit_log (actor, actor_email, action, target) values (auth.uid(), auth.jwt() ->> 'email', 'customer opened', p_email); return r;
end $$;

-- the numbers beside the admin menu
create or replace function public.admin_todo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if r is null then return null; end if;
  return jsonb_build_object('confirm', case when r <> 'maker' then (select count(*) from public.orders where status = 'new') end, 'make', case when r <> 'maker' then (select count(*) from public.orders where status in ('confirmed', 'printing')) end,
    'send', case when r <> 'maker' then (select count(*) from public.orders where status = 'packed') end, 'reviews', case when r = 'owner' then (select count(*) from public.reviews where status = 'waiting') end,
    'requests', case when r = 'owner' then (select count(*) from public.quote_requests where turn = 'shop') end,
    'returns', case r when 'owner' then (select count(*) from public.returns where status in ('asked', 'here')) when 'packer' then (select count(*) from public.returns t where t.status = 'here' and t.how = 'new') end,
    'prints', case when r <> 'packer' then (select count(*) from public.print_jobs where status in ('waiting', 'printing')) end);
end $$;

grant execute on function public.work_job, public.print_files, public.start_refund, public.move_order, public.judge_return, public.open_parcel, public.customers, public.open_customer to authenticated;
grant execute on function public.refund_news, public.refund_checked, public.customer_cancel, public.ask_return, public.leave_return, public.parcel_set, public.parcel_news, public.parcels_checked to service_role;
