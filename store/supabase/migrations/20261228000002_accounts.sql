-- Step 8: business accounts and filament.
-- Everything the shop does writes its own line: an invoice, a credit note, a payment, a parcel, a print. Only what happens outside the shop is typed in.
-- Every rupee is counted once. Filament, electricity and boxes are part of what a piece cost to make, so buying them is shown but not taken off a second time.
-- Nothing is ever overwritten. A wrong entry is crossed out and stays visible.

create function private.day(t timestamptz) returns date language sql immutable set search_path = '' as $$ select (t at time zone 'Asia/Kolkata')::date $$;

-- ---------- what things cost us. One row, owner only ----------
create table public.running_costs (
  id boolean primary key default true check (id),
  gram numeric(8, 2) not null default 1.1 check (gram between 0 and 1000),  -- ₹ for a gram of filament, until the first spool with a price is written down
  hour numeric(8, 2) not null default 6 check (hour between 0 and 10000),   -- ₹ for an hour of printing: electricity and wear
  pack numeric(8, 2) not null default 25 check (pack between 0 and 10000),  -- ₹ for the box, tape and filling of one order
  fee numeric(5, 2) not null default 2.36 check (fee between 0 and 20),     -- % Razorpay keeps, GST on it included. Used until Razorpay tells us the real fee
  sure boolean not null default false,                                      -- false: still the starting guesses
  updated_at timestamptz not null default now()
);
insert into public.running_costs default values;
create trigger touch before update on public.running_costs for each row execute function private.touch();
create trigger audit after update on public.running_costs for each row execute function private.audit('running costs');

-- ---------- typed in by hand ----------
create table public.spendings (
  id bigint generated always as identity primary key, key uuid not null unique, -- key: the form it came from, so a double click writes one line
  on_day date not null, grp text not null check (grp in ('filament', 'power', 'boxes', 'courier', 'repair', 'ads', 'software', 'rent', 'other')),
  amount numeric(12, 2) not null check (amount between 0 and 10000000), say text not null default '' check (char_length(say) <= 120),
  mat text check (mat in ('pla', 'petg', 'resin')), colour text check (colour ~ '^[a-z]{2,20}$'), grams int check (grams between 1 and 1000000), -- a filament purchase also fills the shelf
  order_id uuid references public.orders on delete restrict, part text check (part in ('sent', 'back', 'again')), -- what the courier took for one order: there, back, or for a new piece
  by_email text not null default '', at timestamptz not null default now(), void_at timestamptz, void_by text,
  check ((grp = 'filament') = (mat is not null) and (mat is null) = (colour is null) and (mat is null) = (grams is null)), check ((order_id is null) = (part is null) and (order_id is null or grp = 'courier'))
);
create index spendings_day on public.spendings (on_day);
create index spendings_order on public.spendings (order_id) where order_id is not null;
create index spendings_filament on public.spendings (mat, colour, on_day desc) where grp = 'filament' and void_at is null;

create table public.offline_sales (
  id bigint generated always as identity primary key, key uuid not null unique, on_day date not null,
  product_id uuid references public.products on delete set null, slug text not null default '', name text not null check (char_length(name) between 1 and 60), colour text not null default '', size int, size_name text not null default '', mat text not null default '',
  qty int not null check (qty between 1 and 9999), total numeric(12, 2) not null check (total between 0 and 10000000), gst numeric(12, 2) not null default 0, -- GST is inside the total
  cost numeric(12, 2) not null check (cost >= 0), -- making all pieces, as it was that day
  how text not null check (how in ('cash', 'upi', 'bank')), shelf boolean not null, grams int not null default 0, -- grams: filament taken off, when the piece was not on the shelf
  say text not null default '' check (char_length(say) <= 120), by_email text not null default '', at timestamptz not null default now(), void_at timestamptz, void_by text
);
create index offline_sales_day on public.offline_sales (on_day);
create index offline_sales_product on public.offline_sales (product_id);

-- money of an order that has reached the bank. The owner ticks it off. Money given back later is ticked off in a second line, with a minus
create table public.arrivals (
  id bigint generated always as identity primary key, order_id uuid not null references public.orders on delete restrict, on_day date not null, amount numeric(12, 2) not null,
  way text not null check (way in ('online', 'cod')), fee numeric(10, 2) not null default 0, -- fee: what Razorpay had kept of it, as far as we knew that day
  by_email text not null default '', at timestamptz not null default now(), void_at timestamptz, void_by text
);
create index arrivals_order on public.arrivals (order_id);
create index arrivals_day on public.arrivals (on_day);

-- ---------- filament ----------
create table public.filament (
  mat text not null check (mat in ('pla', 'petg', 'resin')), colour text not null check (colour ~ '^[a-z]{2,20}$'), grams int not null default 0, low int not null default 300 check (low between 0 and 100000),
  counted boolean not null default false, -- false: prints have used it, but nobody has said how much there is
  weighed boolean not null default false, -- somebody has weighed it, so we do not only know it from a bill
  updated_at timestamptz not null default now(), primary key (mat, colour)
);
create trigger touch before update on public.filament for each row execute function private.touch();
create table public.filament_moves (
  id bigint generated always as identity primary key, mat text not null, colour text not null, grams int not null check (grams <> 0),
  why text not null check (why in ('bought', 'used', 'failed', 'count', 'start', 'void')), -- count: there was more or less than we thought. start: the first count
  worth numeric(12, 2) not null, -- ₹ it takes from us at that day's price, minus when it comes in. Owner only
  job_id bigint references public.print_jobs on delete set null, spend_id bigint references public.spendings on delete set null, say text not null default '' check (char_length(say) <= 120), by_email text not null default '', at timestamptz not null default now()
);
create index filament_moves_at on public.filament_moves (at);
create index filament_moves_job on public.filament_moves (job_id);
create index filament_moves_spend on public.filament_moves (spend_id) where spend_id is not null;
-- pieces printed for the shelf, without an order. A wrong one is taken back, never changed
create table public.shelf_prints (
  id bigint generated always as identity primary key, key uuid not null unique, product_id uuid references public.products on delete set null, slug text not null, name text not null, colour text not null, size int not null, mat text not null,
  qty int not null check (qty between 1 and 999), grams int not null check (grams between 0 and 1000000), -- grams for all of them
  by_email text not null default '', at timestamptz not null default now(), void_at timestamptz, void_by text
);
create index shelf_prints_product on public.shelf_prints (product_id);

-- ---------- pieces that left us for good, or came back to the shelf. Their price is in order_costs, as it was on the day of the order ----------
create table public.piece_moves (
  id bigint generated always as identity primary key, order_id uuid not null, n int not null, foreign key (order_id, n) references public.order_items on delete cascade,
  qty int not null check (qty <> 0), why text not null check (why in ('sold', 'shelf', 'again', 'lost')), at timestamptz not null default now()
);
create index piece_moves_at on public.piece_moves (at);
create index piece_moves_order on public.piece_moves (order_id, n);
-- one line for every box: an order whose parcel was lost needs a second one
create table public.packing_costs (id bigint generated always as identity primary key, order_id uuid not null references public.orders on delete cascade, cost numeric(8, 2) not null, at timestamptz not null default now());
create index packing_costs_at on public.packing_costs (at);
create index packing_costs_order on public.packing_costs (order_id);
-- every time an order was handed to a courier we did not book here. Only the owner knows what that cost
create table public.hand_sends (id bigint generated always as identity primary key, order_id uuid not null references public.orders on delete cascade, courier text not null, at timestamptz not null default now());
create index hand_sends_order on public.hand_sends (order_id, id);
alter table public.parcels add replaced boolean not null default false;  -- a lost one whose pieces were made again
alter table public.print_jobs add lost boolean not null default false;   -- what it made went away with a lost parcel
alter table public.payments add fee numeric(10, 2) not null default 0 check (fee >= 0), add fee_sure boolean not null default false; -- in ₹. sure: Razorpay told us
create index payments_at on public.payments (created_at);
create index invoices_at on public.invoices (issued_at);
create index credit_notes_at on public.credit_notes (issued_at);
create index parcels_at on public.parcels (created_at);

alter table public.running_costs enable row level security; alter table public.spendings enable row level security; alter table public.offline_sales enable row level security; alter table public.arrivals enable row level security;
alter table public.filament enable row level security; alter table public.filament_moves enable row level security; alter table public.piece_moves enable row level security; alter table public.packing_costs enable row level security;
alter table public.shelf_prints enable row level security; alter table public.hand_sends enable row level security;
grant select on public.running_costs, public.spendings, public.offline_sales, public.arrivals, public.piece_moves, public.packing_costs, public.filament, public.shelf_prints, public.hand_sends to authenticated;
grant select (id, mat, colour, grams, why, job_id, say, by_email, at) on public.filament_moves to authenticated; -- without worth: whoever prints does not see prices
grant update (gram, hour, pack, fee, sure) on public.running_costs to authenticated;
create policy "owner only" on public.running_costs for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner changes" on public.running_costs for update to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');
create policy "owner only" on public.spendings for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.offline_sales for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.arrivals for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.piece_moves for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.packing_costs for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.hand_sends for select to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner and maker" on public.shelf_prints for select to authenticated using ((select private.staff_role()) in ('owner', 'maker'));
create policy "owner and maker" on public.filament for select to authenticated using ((select private.staff_role()) in ('owner', 'maker'));
create policy "owner and maker" on public.filament_moves for select to authenticated using ((select private.staff_role()) in ('owner', 'maker'));

-- ---------- prices ----------
-- ₹ for a gram: what the last spool of this colour cost, or else the last of this material, or else the starting guess
create function private.gram_price(p_mat text, p_colour text) returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select s.amount / s.grams from public.spendings s where s.grp = 'filament' and s.void_at is null and s.mat = p_mat and s.colour = p_colour order by s.on_day desc, s.id desc limit 1),
    (select s.amount / s.grams from public.spendings s where s.grp = 'filament' and s.void_at is null and s.mat = p_mat order by s.on_day desc, s.id desc limit 1),
    (select r.gram from public.running_costs r)) $$;
-- how much more plastic a bigger size takes. The same rule as in the print queue
create function private.grows(p public.products, p_size int) returns numeric language sql immutable set search_path = '' as $$ select power((p.sizes -> p_size ->> 'mm')::numeric / nullif((p.sizes -> 0 ->> 'mm')::numeric, 0), 2) $$;
create function private.making_cost(p public.products, p_size int, p_mat text, p_colour text) returns int language sql stable security definer set search_path = '' as $$
  select round(coalesce((select x.cost from public.product_private x where x.product_id = p.id), p.grams * private.gram_price(p_mat, p_colour) + p.hours * (select r.hour from public.running_costs r)) * private.grows(p, p_size))::int $$;

-- ---------- filament goes down by itself ----------
create function private.move_filament(p_mat text, p_colour text, p_grams int, p_why text, p_job bigint default null, p_say text default '', p_spend bigint default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_grams, 0) = 0 then return; end if;
  insert into public.filament as f (mat, colour, grams) values (p_mat, p_colour, p_grams) on conflict (mat, colour) do update set grams = f.grams + excluded.grams;
  insert into public.filament_moves (mat, colour, grams, why, worth, job_id, spend_id, say, by_email) values (p_mat, p_colour, p_grams, p_why, round(-p_grams * private.gram_price(p_mat, p_colour), 2), p_job, p_spend, left(p_say, 120), coalesce(auth.jwt() ->> 'email', ''));
end $$;
create function private.job_used() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.move_filament(new.mat, new.colour, old.used - new.used, case when new.fails > old.fails then 'failed' else 'used' end, new.id, new.order_no || ', ' || new.name); return null;
end $$;
create trigger job_used after update of used on public.print_jobs for each row when (old.used is distinct from new.used) execute function private.job_used();

-- ---------- orders write their own costs ----------
create function private.billed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.piece_moves (order_id, n, qty, why, at) select i.order_id, i.n, i.qty, 'sold', new.issued_at from public.order_items i where i.order_id = new.order_id;
  insert into public.packing_costs (order_id, cost, at) select new.order_id, r.pack, new.issued_at from public.running_costs r; return null;
end $$;
create trigger billed after insert on public.invoices for each row execute function private.billed();
create function private.fee_guess() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.fee := round(new.amount / 100.0 * (select r.fee from public.running_costs r) / 100, 2); return new; end $$;
create trigger fee_guess before insert on public.payments for each row execute function private.fee_guess();
-- the real fee, in paise, GST included. Razorpay's own page does not name the unit, so a fee that cannot be right is left alone
create function public.payment_fee(p_payment text, p_fee int) returns void language sql security definer set search_path = '' as $$
  update public.payments set fee = p_fee / 100.0, fee_sure = true where id = p_payment and not fee_sure and p_fee between 0 and amount / 10 $$;
-- a new piece for a broken one is a second piece we paid for. If it is lost on the way, piece_again() below writes that down
create function private.new_piece() returns trigger language plpgsql security definer set search_path = '' as $$
declare k int := case when new.status = 'done' and old.status <> 'done' then 1 when old.status = 'done' and new.status = 'here' then -1 else 0 end;
begin
  if new.how = 'new' and k <> 0 then insert into public.piece_moves (order_id, n, qty, why) select new.order_id, (x ->> 'n')::int, k * (x ->> 'qty')::int, 'again' from jsonb_array_elements(new.items) x; end if; return null;
end $$;
create trigger new_piece after update of status on public.returns for each row execute function private.new_piece();

-- a courier we did not book here
create function private.by_hand(p_order uuid, p_tracking text) returns boolean language sql stable security definer set search_path = '' as $$ select not exists (select 1 from public.parcels c where c.order_id = p_order and c.awb = p_tracking) $$;
-- The order's own parcel was lost and it is packed once more: the first pieces and the first box are gone. New pieces come from the shelf, and the rest is printed
create function private.made_again(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare i record; have int; q uuid; ready int := 0; rest int := 0;
begin
  update public.parcels set replaced = true where order_id = p_order and return_id is null and status = 'lost' and not replaced; if not found then return; end if;
  update public.print_jobs set lost = true where order_id = p_order and return_id is null; select quote_id into q from public.orders where id = p_order;
  for i in select * from public.order_items where order_id = p_order order by n loop
    insert into public.piece_moves (order_id, n, qty, why) values (p_order, i.n, i.qty, 'lost'); have := 0;
    if q is null then select least(s.qty, i.qty) into have from public.product_stock s where s.product_id = i.product_id and s.colour = i.colour and s.size = i.size and s.mat = i.mat for update; have := coalesce(have, 0); end if;
    if have > 0 then update public.product_stock set qty = qty - have where product_id = i.product_id and colour = i.colour and size = i.size and mat = i.mat; end if;
    update public.order_items set held = have where order_id = p_order and n = i.n; perform private.add_job(p_order, i.n, i.qty - have, null); ready := ready + have; rest := rest + i.qty - have;
  end loop;
  insert into public.packing_costs (order_id, cost) select p_order, r.pack from public.running_costs r;
  perform private.flag(p_order, 'The first parcel was lost, so this order needs its pieces again. ' || case when rest = 0 then 'All of them are on your shelf: take them from there.' when ready = 0 then 'They are in the print queue.' else ready || ' from your shelf, ' || rest || ' in the print queue.' end);
end $$;
create function private.on_the_road() returns trigger language plpgsql security definer set search_path = '' as $$
declare hand boolean;
begin
  if old.status = 'shipped' and new.status = 'packed' then perform private.made_again(new.id); return null; end if;
  if new.status = 'cancelled' and exists (select 1 from public.parcels c where c.order_id = new.id and c.return_id is null and c.replaced) then -- new pieces that were never printed cost nothing
    insert into public.piece_moves (order_id, n, qty, why) select j.order_id, j.n, -sum(j.qty - j.made)::int, 'lost' from public.print_jobs j where j.order_id = new.id and j.return_id is null and not j.lost and j.made < j.qty group by 1, 2; return null;
  end if;
  if new.status <> 'shipped' or old.status = 'delivered' or (old.status = 'shipped' and old.courier is not distinct from new.courier) then return null; end if;
  hand := new.courier is not null and private.by_hand(new.id, new.tracking);
  if old.status = 'shipped' then delete from public.hand_sends where id = (select max(h.id) from public.hand_sends h where h.order_id = new.id) and private.by_hand(new.id, old.tracking); end if; -- only the courier was corrected
  if hand then insert into public.hand_sends (order_id, courier) values (new.id, new.courier); end if;
  if old.status = 'packed' then update public.print_jobs set used = used + coalesce(grams, 0) * (qty - made), last = 0, last_used = 0, made = qty, status = 'done', done_at = now() where order_id = new.id and return_id is null and status in ('waiting', 'printing'); end if; -- it left, so every piece was there
  return null;
end $$;
create trigger on_the_road after update of status, courier on public.orders for each row execute function private.on_the_road();
create function private.lost_early() returns trigger language plpgsql security definer set search_path = '' as $$
begin if exists (select 1 from public.orders o where o.id = new.order_id and o.status = 'packed') then perform private.made_again(new.order_id); end if; return null; end $$;
create trigger lost_early after update of status on public.parcels for each row when (new.return_id is null and new.status = 'lost' and old.status <> 'lost') execute function private.lost_early();

-- pieces that go back on the shelf. p_sold: they belonged to a customer, so if they were billed, their making cost comes back too. Pieces that can go on no shelf are a loss, unless a customer was billed for them
drop function private.shelve(uuid, int, int);
create function private.shelve(p_order uuid, p_n int, p_qty int, p_sold boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare k int; billed boolean;
begin
  insert into public.product_stock as s (product_id, colour, size, mat, qty)
    select i.product_id, i.colour, i.size, i.mat, p_qty from public.order_items i join public.orders o on o.id = i.order_id join public.products p on p.id = i.product_id
      where i.order_id = p_order and i.n = p_n and p_qty > 0 and o.quote_id is null and p.sizes -> i.size is not null and exists (select 1 from jsonb_array_elements(p.materials) m where m ->> 'id' = i.mat)
    on conflict (product_id, colour, size, mat) do update set qty = s.qty + excluded.qty;
  get diagnostics k = row_count; if coalesce(p_qty, 0) <= 0 then return; end if;
  billed := exists (select 1 from public.invoices v where v.order_id = p_order);
  if k > 0 and billed and p_sold then insert into public.piece_moves (order_id, n, qty, why) values (p_order, p_n, -p_qty, 'shelf'); elsif k = 0 and not (billed and p_sold) then insert into public.piece_moves (order_id, n, qty, why) values (p_order, p_n, p_qty, 'lost'); end if;
end $$;
-- one place changes in each of these. Written as a replacement, so the rest of the function stays exactly as it was; it stops if the place is not there exactly once
do $$
declare x text[]; f text;
begin
  foreach x slice 1 in array array[
    ['private.put_back(uuid)', 'private.shelve(p_order, i.n, i.have)', 'private.shelve(p_order, i.n, i.have, true)'],
    ['private.put_back(uuid)', 'j.n = x.n and j.return_id is null', 'j.n = x.n and j.return_id is null and not j.lost'],
    ['private.piece_again(public.parcels, boolean)', 'if p_lost then ', 'if p_lost then insert into public.piece_moves (order_id, n, qty, why) select t.order_id, (y ->> ''n'')::int, (y ->> ''qty'')::int, ''lost'' from public.returns t, jsonb_array_elements(t.items) y where t.id = c.return_id; '],
    ['public.move_order(text, text, text, text, text, boolean)', 'private.shelve(o.id, i.n, i.qty)', 'private.shelve(o.id, i.n, i.qty, true)'],
    ['public.judge_return(uuid, timestamptz, text, jsonb)', 'private.shelve(o.id, x.n, x.qty)', 'private.shelve(o.id, x.n, x.qty, true)'],
    ['public.place_order(jsonb)', 'round(coalesce((select x.cost from public.product_private x where x.product_id = pr.id), pr.grams * 1.1 + pr.hours * 6) * power((sz ->> ''mm'')::numeric / (pr.sizes -> 0 ->> ''mm'')::numeric, 2)); -- same sample rates as lib/draft.ts', 'private.making_cost(pr, l.size, l.mat, l.colour);']
  ] loop
    f := pg_get_functiondef(x[1]::regprocedure); if (length(f) - length(replace(f, x[2], ''))) / length(x[2]) <> 1 then raise exception 'cannot change %', x[1]; end if;
    execute replace(f, x[2], x[3]);
  end loop;
end $$;

-- what happened before today
insert into public.piece_moves (order_id, n, qty, why, at) select i.order_id, i.n, i.qty, 'sold', v.issued_at from public.invoices v join public.order_items i on i.order_id = v.order_id;
insert into public.packing_costs (order_id, cost, at) select v.order_id, r.pack, v.issued_at from public.invoices v, public.running_costs r;
insert into public.hand_sends (order_id, courier, at) select o.id, o.courier, o.updated_at from public.orders o where o.courier is not null and o.status in ('shipped', 'delivered', 'returned') and private.by_hand(o.id, o.tracking);
update public.payments p set fee = round(p.amount / 100.0 * r.fee / 100, 2) from public.running_costs r;

-- ---------- typing things in ----------
create function private.day_ok(d date) returns void language plpgsql stable set search_path = '' as $$
begin if d is null or d > private.day(now()) or d < private.day(now()) - 800 then raise exception 'bad_day'; end if; end $$;
-- The same key again is a double click. With other numbers it is not: the first answer got lost on its way, and somebody changed the form
-- p: key, day, grp, amount, say. For filament also mat, colour and grams. For the courier of one order: no, part, and n: which question it answers, as gaps() numbers them
create function public.spend(p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare i bigint; o uuid; f public.filament; x public.spendings; g int;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into x from public.spendings s where s.key = (p ->> 'key')::uuid;
  if found then
    if x.void_at is null and (x.on_day, x.grp, x.amount, x.say, x.mat, x.colour, x.grams, x.part) is not distinct from ((p ->> 'day')::date, p ->> 'grp', round((p ->> 'amount')::numeric, 2), coalesce(p ->> 'say', ''), p ->> 'mat', p ->> 'colour', (p ->> 'grams')::int, p ->> 'part') then return x.id; end if;
    raise exception 'other_values';
  end if;
  perform private.day_ok((p ->> 'day')::date);
  if p ->> 'no' is not null then
    select y.id into o from public.orders y where y.no = p ->> 'no'; if not found then raise exception 'not_found'; end if;
    if not exists (select 1 from private.gaps() q where q.no = p ->> 'no' and q.kind = p ->> 'part' and q.n = coalesce((p ->> 'n')::int, q.n)) then raise exception 'changed_elsewhere'; end if; -- nobody asks for it any more
  end if;
  insert into public.spendings (key, on_day, grp, amount, say, mat, colour, grams, order_id, part, by_email)
    values ((p ->> 'key')::uuid, (p ->> 'day')::date, p ->> 'grp', (p ->> 'amount')::numeric, coalesce(p ->> 'say', ''), p ->> 'mat', p ->> 'colour', (p ->> 'grams')::int, o, p ->> 'part', coalesce(auth.jwt() ->> 'email', '')) returning id into i;
  if p ->> 'grp' = 'filament' then
    select * into f from public.filament where mat = p ->> 'mat' and colour = p ->> 'colour';
    if found and not f.counted then -- nobody had counted it: what was used before that day came from an older spool, what was used since then came off this one
      select least(0, coalesce(sum(m.grams), 0)) into g from public.filament_moves m where m.mat = f.mat and m.colour = f.colour and m.why in ('used', 'failed', 'void') and m.spend_id is null and private.day(m.at) >= (p ->> 'day')::date;
      perform private.move_filament(f.mat, f.colour, g - f.grams, 'start');
    end if;
    perform private.move_filament(p ->> 'mat', p ->> 'colour', (p ->> 'grams')::int, 'bought', null, '', i); -- without the note: whoever prints may read this list, and a note can hold a price
    update public.filament set counted = true where mat = p ->> 'mat' and colour = p ->> 'colour';
  end if;
  return i;
end $$;
-- p: key, day, total, qty, how, say, and either slug, colour, size, mat and shelf, or title and cost (making one piece)
create function public.sell_offline(p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare i bigint; pr public.products; sz jsonb; k int := (p ->> 'qty')::int; from_shelf boolean := coalesce((p ->> 'shelf')::boolean, false); each numeric := (p ->> 'cost')::numeric; g int := 0; tot numeric := (p ->> 'total')::numeric; rate numeric; s public.shop_settings; v public.offline_sales;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into v from public.offline_sales x where x.key = (p ->> 'key')::uuid;
  if found then
    if v.void_at is null and (v.on_day, v.qty, v.total, v.how, v.say, v.slug) = ((p ->> 'day')::date, k, round(tot, 2), p ->> 'how', coalesce(p ->> 'say', ''), coalesce(p ->> 'slug', ''))
      and (case when v.slug = '' then (v.name, v.cost) = (p ->> 'title', round(each * k, 2)) else (v.colour, v.size, v.mat, v.shelf) = (p ->> 'colour', (p ->> 'size')::int, p ->> 'mat', from_shelf) end) then return v.id; end if;
    raise exception 'other_values';
  end if;
  perform private.day_ok((p ->> 'day')::date); select * into s from public.shop_settings;
  if p ->> 'slug' is not null then
    select * into pr from public.products where slug = p ->> 'slug'; if not found then raise exception 'gone'; end if;
    sz := pr.sizes -> (p ->> 'size')::int; if sz is null or not exists (select 1 from jsonb_array_elements(pr.materials) m where m ->> 'id' = p ->> 'mat') then raise exception 'gone'; end if;
    each := private.making_cost(pr, (p ->> 'size')::int, p ->> 'mat', p ->> 'colour');
    if from_shelf then
      update public.product_stock set qty = qty - k where product_id = pr.id and colour = p ->> 'colour' and size = (p ->> 'size')::int and mat = p ->> 'mat' and qty >= k; if not found then raise exception 'sold_out'; end if;
    else g := round(pr.grams * private.grows(pr, (p ->> 'size')::int)) * k; perform private.move_filament(p ->> 'mat', p ->> 'colour', -g, 'used', null, pr.name || ', sold offline'); end if;
  else from_shelf := false; end if;
  rate := case when s.gstin = '' then 0 else coalesce((select x.gst_rate from public.product_private x where x.product_id = pr.id), s.gst_rate) end;
  insert into public.offline_sales (key, on_day, product_id, slug, name, colour, size, size_name, mat, qty, total, gst, cost, how, shelf, grams, say, by_email)
    values ((p ->> 'key')::uuid, (p ->> 'day')::date, pr.id, coalesce(pr.slug, ''), coalesce(pr.name, p ->> 'title'), case when pr.id is null then '' else p ->> 'colour' end, case when pr.id is not null then (p ->> 'size')::int end, coalesce(sz ->> 'name', ''), case when pr.id is null then '' else p ->> 'mat' end,
      k, tot, round(tot * rate / (100 + rate), 2), each * k, p ->> 'how', from_shelf, g, coalesce(p ->> 'say', ''), coalesce(auth.jwt() ->> 'email', '')) returning id into i;
  return i;
end $$;
-- crosses a typed entry out, and takes back what it did to the shelf and the filament
create function public.void_entry(p_what text, p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s public.spendings; v public.offline_sales; me text := coalesce(auth.jwt() ->> 'email', '');
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  if p_what = 'spend' then
    update public.spendings set void_at = now(), void_by = me where id = p_id and void_at is null returning * into s; if not found then raise exception 'not_possible'; end if;
    if s.grp = 'filament' then
      perform private.move_filament(s.mat, s.colour, -s.grams, 'void', null, '', s.id);
      update public.filament f set counted = false where f.mat = s.mat and f.colour = s.colour and not f.weighed and not exists (select 1 from public.spendings x where x.grp = 'filament' and x.void_at is null and x.mat = f.mat and x.colour = f.colour); -- we only knew it from this bill
    end if;
  elsif p_what = 'sale' then
    update public.offline_sales set void_at = now(), void_by = me where id = p_id and void_at is null returning * into v; if not found then raise exception 'not_possible'; end if;
    if v.shelf and v.product_id is not null then insert into public.product_stock as t (product_id, colour, size, mat, qty) values (v.product_id, v.colour, v.size, v.mat, v.qty) on conflict (product_id, colour, size, mat) do update set qty = t.qty + excluded.qty; end if;
    if v.grams > 0 then perform private.move_filament(v.mat, v.colour, v.grams, 'void', null, v.name); end if;
  elsif p_what = 'bank' then update public.arrivals set void_at = now(), void_by = me where id = p_id and void_at is null; if not found then raise exception 'not_possible'; end if;
  else raise exception 'not_possible'; end if;
end $$;
-- the making cost of a piece that had none, such as a request that was priced without one. Only an empty one can be filled
create function public.fill_cost(p_no text, p_n int, p_cost int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  if p_cost is null or p_cost not between 0 and 1000000 then raise exception 'not_possible'; end if;
  insert into public.order_costs select i.order_id, i.n, p_cost from public.order_items i join public.orders o on o.id = i.order_id where o.no = p_no and i.n = p_n on conflict do nothing; if not found then raise exception 'changed_elsewhere'; end if;
end $$;

-- ---------- money on its way to the bank ----------
-- Online money less the fee and what Razorpay has sent back, and cash the courier collected, both less what was ticked off before. Cash we took at the door ourselves is already here.
-- Below zero: Razorpay takes it off the next payout, after money went back. It keeps its fee then too
create function private.on_its_way() returns table (order_id uuid, no text, way text, amount numeric, since date, fee numeric) language sql stable security definer set search_path = '' as $$
  with a as (select * from public.arrivals x where x.void_at is null),
    p as (select x.order_id, sum(x.amount) / 100.0 paid, max(x.created_at) at, coalesce(sum(x.fee) filter (where not exists (select 1 from a where a.order_id = x.order_id and a.way = 'online' and a.fee > 0 and a.at >= x.created_at)), 0) fee from public.payments x group by 1), -- a fee that was settled stays settled, also when the real one comes later
    b as (select x.order_id, sum(x.amount) / 100.0 back, max(x.created_at) at from public.refunds x where x.payment_id is not null and x.status <> 'failed' group by 1),
    l as (select o.id, o.no, 'online' way, p.paid - coalesce(b.back, 0) - p.fee - coalesce((select sum(a.amount + a.fee) from a where a.order_id = o.id and a.way = 'online'), 0) amount, private.day(greatest(p.at, b.at)) since, p.fee from p join public.orders o on o.id = p.order_id left join b on b.order_id = o.id
      union all select o.id, o.no, 'cod', o.total - coalesce((select sum(a.amount) from a where a.order_id = o.id and a.way = 'cod'), 0), private.day(o.cash_at), 0 from public.orders o where o.cash_at is not null and o.courier is distinct from 'We bring it ourselves')
  select l.id, l.no, l.way, round(l.amount, 2), l.since, l.fee from l where round(l.amount, 2) <> 0 $$;
create function public.money_arrived(p_nos text[], p_day date) returns int language plpgsql security definer set search_path = '' as $$
declare k int;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002); perform private.day_ok(p_day);
  insert into public.arrivals (order_id, on_day, amount, way, fee, by_email) select w.order_id, p_day, w.amount, w.way, w.fee, coalesce(auth.jwt() ->> 'email', '') from private.on_its_way() w where w.no = any (p_nos); get diagnostics k = row_count; return k;
end $$;

-- ---------- filament on the shelf ----------
-- need: what the open prints will take. short: buy soon
create function public.filament_now() returns table (mat text, colour text, grams int, low int, counted boolean, need int, month int, price numeric, short boolean) language plpgsql stable security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if coalesce(r not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  return query with q as (select j.mat, j.colour, sum(coalesce(j.grams, 0) * (j.qty - j.made))::int need from public.print_jobs j where j.status in ('waiting', 'printing') and not j.void group by 1, 2 having sum(coalesce(j.grams, 0) * (j.qty - j.made)) > 0),
    u as (select m.mat, m.colour, -sum(m.grams)::int used from public.filament_moves m where (m.why in ('used', 'failed') or (m.why = 'void' and m.spend_id is null)) and m.at > now() - interval '30 days' group by 1, 2)
  select coalesce(f.mat, q.mat), coalesce(f.colour, q.colour), coalesce(f.grams, 0), coalesce(f.low, 300), coalesce(f.counted, false), coalesce(q.need, 0), greatest(0, coalesce(u.used, 0)), case when r = 'owner' then round(private.gram_price(coalesce(f.mat, q.mat), coalesce(f.colour, q.colour)), 3) end,
      coalesce(f.counted and (f.grams < f.low or f.grams < q.need), false)
    from public.filament f full join q on q.mat = f.mat and q.colour = f.colour left join u on u.mat = coalesce(f.mat, q.mat) and u.colour = coalesce(f.colour, q.colour) order by 1, 2;
end $$;
-- somebody weighed it. p_seen: the number on their screen. p_low: warn below this
create function public.count_filament(p_mat text, p_colour text, p_grams int, p_seen int, p_low int) returns void language plpgsql security definer set search_path = '' as $$
declare f public.filament;
begin
  if coalesce(private.staff_role() not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  if p_grams is null or p_grams not between 0 and 1000000 then raise exception 'not_possible'; end if;
  insert into public.filament (mat, colour) values (p_mat, p_colour) on conflict do nothing; select * into f from public.filament where mat = p_mat and colour = p_colour for update;
  if f.grams is distinct from p_seen then raise exception 'changed_elsewhere'; end if;
  perform private.move_filament(p_mat, p_colour, p_grams - f.grams, case when f.counted then 'count' else 'start' end);
  update public.filament set counted = true, weighed = true, low = coalesce(p_low, low) where mat = p_mat and colour = p_colour;
end $$;
-- pieces printed for the shelf, without an order: they go on the shelf and their filament comes off. p: key, slug, colour, size, mat, qty, grams (for all of them)
create function public.shelf_print(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare pr public.products; x public.shelf_prints; k int := (p ->> 'qty')::int; g int := (p ->> 'grams')::int; me text := coalesce(auth.jwt() ->> 'email', '');
begin
  if coalesce(private.staff_role() not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  select * into x from public.shelf_prints where key = (p ->> 'key')::uuid;
  if found then if x.void_at is null and (x.slug, x.colour, x.size, x.mat, x.qty, x.grams) = (p ->> 'slug', p ->> 'colour', (p ->> 'size')::int, p ->> 'mat', k, g) then return; end if; raise exception 'other_values'; end if;
  select * into pr from public.products where slug = p ->> 'slug'; if not found or pr.sizes -> (p ->> 'size')::int is null or not exists (select 1 from jsonb_array_elements(pr.materials) m where m ->> 'id' = p ->> 'mat') then raise exception 'gone'; end if;
  if coalesce(k not between 1 and 999 or g not between 0 and 1000000, true) then raise exception 'not_possible'; end if;
  insert into public.shelf_prints (key, product_id, slug, name, colour, size, mat, qty, grams, by_email) values ((p ->> 'key')::uuid, pr.id, pr.slug, pr.name, p ->> 'colour', (p ->> 'size')::int, p ->> 'mat', k, g, me);
  insert into public.product_stock as t (product_id, colour, size, mat, qty) values (pr.id, p ->> 'colour', (p ->> 'size')::int, p ->> 'mat', k) on conflict (product_id, colour, size, mat) do update set qty = t.qty + excluded.qty;
  perform private.move_filament(p ->> 'mat', p ->> 'colour', -g, 'used', null, k || ' × ' || pr.name || ' for the shelf');
end $$;
-- a wrong number was typed: the pieces leave the shelf and the filament comes back. Weighing the spool instead would look like profit
create function public.undo_shelf_print(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare x public.shelf_prints;
begin
  if coalesce(private.staff_role() not in ('owner', 'maker'), true) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  update public.shelf_prints set void_at = now(), void_by = coalesce(auth.jwt() ->> 'email', '') where id = p_id and void_at is null returning * into x; if not found then raise exception 'not_possible'; end if;
  if x.product_id is not null then update public.product_stock set qty = qty - x.qty where product_id = x.product_id and colour = x.colour and size = x.size and mat = x.mat and qty >= x.qty; if not found then raise exception 'sold_out'; end if; end if;
  perform private.move_filament(x.mat, x.colour, x.grams, 'void', null, x.qty || ' × ' || x.name || ' for the shelf');
end $$;
-- what the product editor and quotes need to guess a making cost
create function public.cost_rates() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  return (select jsonb_build_object('hour', r.hour, 'pla', round(private.gram_price('pla', null), 3), 'petg', round(private.gram_price('petg', null), 3), 'resin', round(private.gram_price('resin', null), 3)) from public.running_costs r);
end $$;

-- ---------- the book: every line of the accounts, from a day up to but not including another ----------
-- amount: plus brings profit, minus takes it. counts = false: shown, but already part of what a piece cost
create function private.book(a date, b date) returns table (day date, kind text, way text, amount numeric, counts boolean, ref text, say text, src text, id bigint) language sql stable security definer set search_path = '' as $$
  with t as (select a::timestamp at time zone 'Asia/Kolkata' t0, b::timestamp at time zone 'Asia/Kolkata' t1),
    v as (select private.day(x.issued_at) d, o.pay, o.no, o.items, o.shipping, o.coupon_off + o.prepaid_off off_, x.cgst + x.sgst + x.igst gst from public.invoices x join public.orders o on o.id = x.order_id, t where x.issued_at >= t0 and x.issued_at < t1),
    c as (select private.day(x.issued_at) d, o.pay, o.no, x.no paper, x.total, x.cgst + x.sgst + x.igst gst from public.credit_notes x join public.orders o on o.id = x.order_id, t where x.issued_at >= t0 and x.issued_at < t1),
    s as (select * from public.offline_sales x where x.on_day >= a and x.on_day < b and x.void_at is null)
  select v.d, 'pieces', v.pay, v.items::numeric, true, v.no, '', '', null::bigint from v
  union all select v.d, 'delivery', v.pay, v.shipping, true, v.no, '', '', null from v where v.shipping > 0
  union all select v.d, 'off', v.pay, -v.off_, true, v.no, '', '', null from v where v.off_ > 0
  union all select v.d, 'gst', v.pay, -v.gst, true, v.no, '', '', null from v where v.gst > 0
  union all select c.d, 'back', c.pay, -c.total, true, c.no, c.paper, '', null from c
  union all select c.d, 'gst', c.pay, c.gst, true, c.no, c.paper, '', null from c where c.gst > 0
  union all select s.on_day, 'pieces', 'shop', s.total, true, '', s.qty || ' × ' || s.name || case when s.say = '' then '' else E'\n' || s.say end, 'sale', s.id from s
  union all select s.on_day, 'gst', 'shop', -s.gst, true, '', s.name, '', null from s where s.gst > 0
  union all select s.on_day, 'making', 'shop', -s.cost, true, '', s.name, '', null from s where s.cost > 0
  union all select private.day(m.at), case when m.why in ('sold', 'shelf') then 'making' else 'again' end, o.pay, -m.qty * k.cost::numeric, true, o.no, i.name, '', null
    from public.piece_moves m join public.orders o on o.id = m.order_id join public.order_items i on i.order_id = m.order_id and i.n = m.n join public.order_costs k on k.order_id = m.order_id and k.n = m.n, t where m.at >= t0 and m.at < t1 and k.cost > 0
  union all select private.day(m.at), 'wasted', null, -m.worth, true, '', case when m.why = 'failed' then m.say || ', failed print' else 'Weighed: ' || abs(m.grams) || ' g ' || case when m.grams < 0 then 'less' else 'more' end || ' than expected' end, '', null
    from public.filament_moves m, t where m.at >= t0 and m.at < t1 and m.why in ('failed', 'count') and m.worth <> 0
  union all select private.day(x.at), 'packing', o.pay, -x.cost, true, o.no, '', '', null from public.packing_costs x join public.orders o on o.id = x.order_id, t where x.at >= t0 and x.at < t1 and x.cost > 0
  union all select private.day(x.created_at), 'courier', o.pay, -x.rate, true, o.no, x.courier, '', null from public.parcels x join public.orders o on o.id = x.order_id, t where x.created_at >= t0 and x.created_at < t1 and x.status not in ('open', 'off') and x.rate > 0
  union all select private.day(x.created_at), 'fee', o.pay, -x.fee, true, o.no, case when x.fee_sure then 'Razorpay' else 'Razorpay, about' end, '', null from public.payments x join public.orders o on o.id = x.order_id, t where x.created_at >= t0 and x.created_at < t1 and x.fee > 0
  union all select x.on_day, x.grp, o.pay, -x.amount, x.grp not in ('filament', 'power', 'boxes'), coalesce(o.no, ''), x.say, 'spend', x.id from public.spendings x left join public.orders o on o.id = x.order_id where x.on_day >= a and x.on_day < b and x.void_at is null $$;

-- what only the owner can know: a courier we did not book here, or a piece without a making cost
-- For a courier, n says how many of these are filled in already, so two people who answer the same question write one line
create function private.gaps() returns table (kind text, no text, n int, say text, since date) language sql stable security definer set search_path = '' as $$
  with done as (select s.order_id, s.part, count(*)::int k from public.spendings s where s.order_id is not null and s.void_at is null group by 1, 2),
    asks as (select 'sent' part, h.order_id, h.courier, h.at from public.hand_sends h where h.courier <> 'We bring it ourselves'
      union all select 'back', c.order_id, c.courier, coalesce(c.at, c.updated_at) from public.parcels c where c.status = 'back' -- booked here, and Shiprocket charges the way back too
      union all select 'back', o.id, o.courier, o.updated_at from public.orders o where o.status = 'returned' and o.courier <> 'We bring it ourselves' and private.by_hand(o.id, o.tracking) and private.delivered_at(o.id) is null
      union all select 'again', t.order_id, t.courier, t.closed_at from public.returns t where t.how = 'new' and t.status = 'done' and t.courier <> 'We bring it ourselves' and private.by_hand(t.order_id, t.tracking)),
    turn as (select a.*, row_number() over (partition by a.part, a.order_id order by a.at) i from asks a)
  select t.part, o.no, coalesce(d.k, 0), t.courier, private.day(t.at) from turn t join public.orders o on o.id = t.order_id left join done d on d.order_id = t.order_id and d.part = t.part where t.i = coalesce(d.k, 0) + 1
  union all select 'making', o.no, i.n, m.qty || ' × ' || i.name, m.since from (select x.order_id, x.n, max(x.qty) qty, private.day(min(x.at)) since from public.piece_moves x group by 1, 2) m join public.orders o on o.id = m.order_id join public.order_items i on i.order_id = m.order_id and i.n = m.n
    where not exists (select 1 from public.order_costs k where k.order_id = m.order_id and k.n = m.n) $$;

-- ---------- one month, for the Accounts page, the Today page and the printed report. They all read this, so they can never disagree ----------
create function public.accounts(p_month date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a date := date_trunc('month', p_month)::date; b date := (date_trunc('month', p_month) + interval '1 month')::date; out jsonb; t0 timestamptz; t1 timestamptz;
begin
  if private.staff_role() is distinct from 'owner' then raise exception 'not_allowed'; end if;
  if a is null or a not between '2020-01-01' and '2100-01-01' then raise exception 'bad_day'; end if;
  t0 := a::timestamp at time zone 'Asia/Kolkata'; t1 := b::timestamp at time zone 'Asia/Kolkata';
  with l as materialized (select * from private.book(a, b)), y as materialized (select * from private.book((b - interval '12 months')::date, b)),
    sold as (select i.slug, i.name, i.what, i.colour, i.product_id, i.kept qty, i.price * i.kept * (o.items - o.coupon_off - o.prepaid_off)::numeric / nullif(o.items, 0) * v.taxable / nullif(v.total, 0) net, i.kept * k.cost cost
        from public.invoices v join public.orders o on o.id = v.order_id
          join (select x.*, x.qty - coalesce((select sum((y ->> 'qty')::int) from public.returns r, jsonb_array_elements(r.items) y where r.order_id = x.order_id and r.status = 'done' and r.how = 'refund' and (y ->> 'n')::int = x.n), 0)::int kept from public.order_items x) i on i.order_id = o.id and i.kept > 0 -- without what came back for money
          left join public.order_costs k on k.order_id = i.order_id and k.n = i.n where v.issued_at >= t0 and v.issued_at < t1 and o.status not in ('returned', 'cancelled')
      union all select s.slug, s.name, coalesce(p.what, ''), s.colour, s.product_id, s.qty, s.total - s.gst, s.cost from public.offline_sales s left join public.products p on p.id = s.product_id where s.on_day >= a and s.on_day < b and s.void_at is null)
  select jsonb_build_object('month', a,
    'sums', (select coalesce(jsonb_object_agg(x.kind, x.s), '{}') from (select kind, sum(amount) s from l group by 1) x),
    'sales', (select coalesce(sum(amount), 0) from l where kind in ('pieces', 'delivery', 'off', 'back')), 'profit', (select coalesce(sum(amount), 0) from l where counts),
    'orders', (select count(*) from l where kind = 'pieces'),
    'ways', (select coalesce(jsonb_object_agg(x.way, jsonb_build_object('orders', x.k, 'sales', x.s, 'profit', x.p)), '{}') from (select way, count(*) filter (where kind = 'pieces') k, coalesce(sum(amount) filter (where kind in ('pieces', 'delivery', 'off', 'back')), 0) s, sum(amount) filter (where counts) p from l where way is not null group by 1) x),
    'days', (select coalesce(jsonb_object_agg(x.day, x.s), '{}') from (select day, sum(amount) s from l where kind in ('pieces', 'delivery', 'off', 'back') group by 1) x),
    'best', (select coalesce(jsonb_agg(x order by x.qty desc, x.net desc), '[]') from (select s.slug, s.name, max(s.what) what, (array_agg(s.colour order by s.qty desc))[1] colour, bool_and(s.product_id is not null) here, sum(s.qty) qty, round(sum(s.net), 2) net, round(sum(s.net) - sum(coalesce(s.cost, 0)), 2) "left" from sold s group by 1, 2 order by 6 desc, 7 desc limit 10) x),
    'months', (select coalesce(jsonb_agg(x order by x.m), '[]') from (select to_char(day, 'YYYY-MM') m, coalesce(sum(amount) filter (where kind in ('pieces', 'delivery', 'off', 'back')), 0) sales, coalesce(sum(amount) filter (where counts), 0) profit from y group by 1) x),
    'lines', (select coalesce(jsonb_agg(x order by x.day desc, x.ref = '' desc, x.ref desc, x.o, x.kind, x.id desc), '[]') from (
      select day, case when kind in ('pieces', 'delivery', 'off') then 'sale' else kind end kind, way, sum(amount) amount, bool_and(counts) counts, ref, max(say) say, src, id, false void, min(case kind when 'pieces' then 0 when 'back' then 1 else 2 end) o from l where amount <> 0 or src <> '' group by day, 2, way, ref, src, id, case when ref = '' then say end
      union all select s.on_day, s.grp, null, -s.amount, false, '', s.say, 'spend', s.id, true, 2 from public.spendings s where s.on_day >= a and s.on_day < b and s.void_at is not null
      union all select s.on_day, 'sale', 'shop', s.total, false, '', s.qty || ' × ' || s.name || case when s.say = '' then '' else E'\n' || s.say end, 'sale', s.id, true, 0 from public.offline_sales s where s.on_day >= a and s.on_day < b and s.void_at is not null order by 1 desc, 6 desc, 11, 2, 9 desc limit 1500) x),
    'way', (select coalesce(jsonb_agg(jsonb_build_object('no', w.no, 'way', w.way, 'amount', w.amount, 'since', w.since) order by w.since, w.no), '[]') from private.on_its_way() w),
    'arrived', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'no', o.no, 'way', o.pay, 'amount', r.amount, 'day', r.on_day) order by r.on_day desc, r.id desc), '[]') from public.arrivals r join public.orders o on o.id = r.order_id where r.on_day >= a and r.on_day < b and r.void_at is null),
    'gaps', (select coalesce(jsonb_agg(g order by g.since, g.no), '[]') from (select * from private.gaps() order by since, no limit 60) g),
    'costs', (select to_jsonb(r) - 'id' from public.running_costs r),
    -- what the last 90 days say the rates should be. Only with enough behind it
    'hint', (select jsonb_build_object('hour', case when h.k >= 20 and p.s > 0 then round(p.s / h.k, 1) end, 'pack', case when n.k >= 5 and x.s > 0 then round(x.s / n.k, 1) end, 'gram', round(private.gram_price('pla', null), 2)) from
      (select coalesce(sum(j.hours * j.made), 0) k from public.print_jobs j where j.done_at > now() - interval '90 days') h, (select coalesce(sum(s.amount), 0) s from public.spendings s where s.grp = 'power' and s.void_at is null and s.on_day > private.day(now()) - 90) p,
      (select count(*) k from public.packing_costs c where c.at > now() - interval '90 days') n, (select coalesce(sum(s.amount), 0) s from public.spendings s where s.grp = 'boxes' and s.void_at is null and s.on_day > private.day(now()) - 90) x)
  ) into out; return out;
end $$;

-- the numbers beside the admin menu, now with what runs low
create or replace function public.admin_todo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if r is null then return null; end if;
  return jsonb_build_object('confirm', case when r <> 'maker' then (select count(*) from public.orders where status = 'new') end, 'make', case when r <> 'maker' then (select count(*) from public.orders where status in ('confirmed', 'printing')) end,
    'send', case when r <> 'maker' then (select count(*) from public.orders where status = 'packed') end, 'reviews', case when r = 'owner' then (select count(*) from public.reviews where status = 'waiting') end,
    'requests', case when r = 'owner' then (select count(*) from public.quote_requests where turn = 'shop') end,
    'returns', case r when 'owner' then (select count(*) from public.returns where status in ('asked', 'here')) when 'packer' then (select count(*) from public.returns t where t.status = 'here' and t.how = 'new') end,
    'prints', case when r <> 'packer' then (select count(*) from public.print_jobs where status in ('waiting', 'printing')) end,
    'low', case when r <> 'packer' then (select count(*) from public.filament_now() f where f.short) + (select count(*) from public.products p where p.live and not p.to_order and exists (select 1 from public.product_stock s where s.product_id = p.id and s.qty < 5)) end,
    'gaps', case when r = 'owner' then (select count(*) from private.gaps()) end);
end $$;

grant execute on function public.spend, public.sell_offline, public.void_entry, public.fill_cost, public.money_arrived, public.filament_now, public.count_filament, public.shelf_print, public.undo_shelf_print, public.cost_rates, public.accounts to authenticated;
grant execute on function public.payment_fee to service_role;
