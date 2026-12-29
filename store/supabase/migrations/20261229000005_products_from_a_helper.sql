-- A product helper ('lister') adds products. They stay hidden until an owner puts them in the shop.
-- Helpers cannot write to the tables. They have two doors, offer_product and drop_offer, and see only their own products.

alter table public.product_private
  add column added_by uuid references auth.users on delete set null, -- the helper who added it. null = an owner did
  add column asks boolean not null default false;                    -- an owner has not looked at it yet
create index product_private_added_by on public.product_private (added_by) where added_by is not null;

create function private.mine(p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.product_private s where s.product_id = p_id and s.added_by = auth.uid())
$$;
grant execute on function private.mine to authenticated;

-- "any member of staff" was fine while everybody printed or packed. A helper sees less.
drop policy "staff see all products" on public.products;
drop policy "staff see all stock" on public.product_stock;
drop policy "staff see the queue" on public.print_jobs;
create policy "the workshop sees all products" on public.products for select to authenticated using ((select private.staff_role()) in ('owner', 'maker', 'packer'));
create policy "the workshop sees all stock" on public.product_stock for select to authenticated using ((select private.staff_role()) in ('owner', 'maker', 'packer'));
create policy "the workshop sees the queue" on public.print_jobs for select to authenticated using ((select private.staff_role()) in ('owner', 'maker', 'packer'));
create policy "helpers see their own products" on public.products for select to authenticated using ((select private.staff_role()) = 'lister' and private.mine(id));
create policy "helpers see their own stock" on public.product_stock for select to authenticated using ((select private.staff_role()) = 'lister' and private.mine(product_id));

-- ---------- the helper's doors ----------
-- Goes through save_product, so every rule about products holds here too. What only an owner decides is kept as it was.
create function public.offer_product(p jsonb, p_original text, p_original_name text, p_stock jsonb, p_stock_was jsonb, p_seen timestamptz) returns text language plpgsql security definer set search_path = '' as $$
declare pid uuid := (p ->> 'id')::uuid; was public.products; own public.product_private; slug text;
begin
  if private.staff_role() is distinct from 'lister' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);                  -- the same lock as save_product: an owner cannot approve it half way
  select * into was from public.products where id = pid;
  select * into own from public.product_private where product_id = pid;
  if was.id is null and p_seen is not null then raise exception 'changed_elsewhere'; end if;
  if was.id is not null and (p_seen is null or own.added_by is distinct from auth.uid()) then raise exception 'not_allowed'; end if;
  if was.live then raise exception 'in_the_shop'; end if;
  if p ->> 'shot' is null and jsonb_array_length(coalesce(p -> 'photos', '[]')) = 0 then raise exception 'no_picture'; end if;
  if exists (select 1 from (select unnest(array[p ->> 'shot', p ->> 'model', p ->> 'share']) f union all select jsonb_array_elements_text(coalesce(p -> 'photos', '[]'))) x where f is not null and f !~ ('^/files/p/' || pid || '/[a-z0-9-]{4,40}$'))
    or p_original !~ ('^p/' || pid || '/[a-z0-9-]{4,40}$') then raise exception 'not_allowed'; end if; -- only this product's own files
  slug := public.save_product(
    p || jsonb_build_object('live', false, 'hero', coalesce(was.hero, false), 'tag', case when was.id is null then 'New' else was.tag end, 'form', null),
    jsonb_build_object('cost', own.cost, 'hsn', own.hsn, 'gst_rate', own.gst_rate, 'original', p_original, 'original_name', p_original_name, 'stock_was', p_stock_was), p_stock, p_seen);
  update public.product_private set added_by = auth.uid(), asks = true where product_id = pid;
  return slug;
end $$;
create function public.drop_offer(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.staff_role() is distinct from 'lister' then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7002);
  if not private.mine(p_id) then raise exception 'not_allowed'; end if;
  if exists (select 1 from public.products where id = p_id and live) then raise exception 'in_the_shop'; end if;
  if exists (select 1 from public.order_items where product_id = p_id) then raise exception 'sold_before'; end if;
  delete from public.products where id = p_id;
end $$;
-- the part of the private side a helper needs: what waits, and the name of the file they sent. Never cost or tax
create function public.my_offers() returns table (product_id uuid, asks boolean, original text, original_name text) language sql stable security definer set search_path = '' as $$
  select s.product_id, s.asks, s.original, s.original_name from public.product_private s where private.staff_role() = 'lister' and s.added_by = auth.uid()
$$;
grant execute on function public.offer_product, public.drop_offer, public.my_offers to authenticated;

-- an owner who saves or shows it has looked at it
create function private.looked_at() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.staff_role() = 'owner' then update public.product_private set asks = false where product_id = new.id and asks; end if;
  return null;
end $$;
create trigger looked_at after update on public.products for each row execute function private.looked_at();

-- ---------- their files: only what they sent themselves, and only while the product is not in the shop ----------
create function private.may_file(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.staff_role() = 'lister', false) and not exists (
    select 1 from public.products p left join public.product_private s on s.product_id = p.id
    where p.id::text = split_part(p_name, '/', 2) and (p.live or s.added_by is distinct from auth.uid()))
$$;
grant execute on function private.may_file to authenticated;
create policy "helpers add files" on storage.objects for insert to authenticated with check (bucket_id in ('shop', 'originals') and name ~ '^p/[0-9a-f-]{36}/[a-z0-9-]{4,44}(\.(webp|bin|jpg))?$' and private.may_file(name));
create policy "helpers see files they sent" on storage.objects for select to authenticated using (bucket_id in ('shop', 'originals') and owner_id = (select auth.uid())::text and private.may_file(name));
create policy "helpers delete files they sent" on storage.objects for delete to authenticated using (bucket_id in ('shop', 'originals') and owner_id = (select auth.uid())::text and private.may_file(name));

-- ---------- the numbers in the menu: each role is named, so a new one starts with nothing ----------
create or replace function public.admin_todo() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.staff_role := private.staff_role();
begin
  if r is null then return null; end if;
  return jsonb_build_object('confirm', case when r in ('owner', 'packer') then (select count(*) from public.orders where status = 'new') end, 'make', case when r in ('owner', 'packer') then (select count(*) from public.orders where status in ('confirmed', 'printing')) end,
    'send', case when r in ('owner', 'packer') then (select count(*) from public.orders where status = 'packed') end, 'reviews', case when r = 'owner' then (select count(*) from public.reviews where status = 'waiting') end,
    'requests', case when r = 'owner' then (select count(*) from public.quote_requests where turn = 'shop') end,
    'returns', case r when 'owner' then (select count(*) from public.returns where status in ('asked', 'here')) when 'packer' then (select count(*) from public.returns t where t.status = 'here' and t.how = 'new') end,
    'prints', case when r in ('owner', 'maker') then (select count(*) from public.print_jobs where status in ('waiting', 'printing')) end,
    'low', case when r in ('owner', 'maker') then (select count(*) from public.filament_now() f where f.short) + (select count(*) from public.products p where p.live and not p.to_order and exists (select 1 from public.product_stock s where s.product_id = p.id and s.qty < 5)) end,
    'gaps', case when r = 'owner' then (select count(*) from private.gaps()) end,
    'products', case when r = 'owner' then (select count(*) from public.product_private where asks) end);
end $$;
