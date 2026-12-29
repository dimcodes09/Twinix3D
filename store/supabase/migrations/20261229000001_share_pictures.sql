-- The picture a chat or Google shows with a link to a product. Two JPEGs, made by the editor when a product is saved: <share>.jpg wide with its name, <share>-sq.jpg square without words.
alter table public.products add column share text check (share ~ '^/(shots/[a-z]+|files/p/[0-9a-f-]{36}/[a-z0-9-]{4,40})$');
update public.products set share = shot where shot like '/shots/%'; -- the samples
drop policy "owner adds files" on storage.objects;
create policy "owner adds files" on storage.objects for insert to authenticated with check (bucket_id in ('shop', 'originals') and (select private.staff_role()) = 'owner' and name ~ '^p/[0-9a-f-]{36}/[a-z0-9-]{4,44}(\.(webp|bin|jpg))?$');

-- the same as before, now with the share picture
create or replace function public.save_product(p jsonb, private_part jsonb, stock jsonb, seen timestamptz) returns text language plpgsql security invoker set search_path = '' as $$
declare r public.products; base text; try text; n int := 1;
begin
  perform pg_advisory_xact_lock(7002); -- not in the middle of somebody's order
  r := jsonb_populate_record(null::public.products, p);
  if seen is null then
    base := trim(both '-' from left(regexp_replace(lower(r.name || '-' || r.what), '[^a-z0-9]+', '-', 'g'), 32));
    if base = '' then base := 'print'; end if;
    try := base; while exists (select 1 from public.products where slug = try) loop n := n + 1; try := base || '-' || n; end loop;
    insert into public.products (id, slug, live, name, what, about, cat, price, was, tag, hero, place, to_order, days, grams, hours, colour, light, plant, sizes, materials, theme, shot, model, photos, share)
      values (r.id, try, r.live, r.name, r.what, r.about, r.cat, r.price, r.was, r.tag, r.hero, (select coalesce(max(place), 0) + 1 from public.products), r.to_order, r.days, r.grams, r.hours, r.colour, r.light, r.plant, r.sizes, r.materials, r.theme, r.shot, r.model, r.photos, r.share);
  else
    update public.products set live = r.live, name = r.name, what = r.what, about = r.about, cat = r.cat, price = r.price, was = r.was, tag = r.tag, hero = r.hero, to_order = r.to_order, days = r.days, grams = r.grams, hours = r.hours,
      colour = r.colour, light = r.light, plant = r.plant, sizes = r.sizes, materials = r.materials, theme = r.theme, shot = r.shot, model = r.model, form = r.form, photos = r.photos, share = r.share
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

-- the change log leaves it out, like the other pictures
create or replace function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end; becomes jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end; changed jsonb; one jsonb;
begin
  one := case when tg_op = 'DELETE' then was else becomes end;
  if tg_table_name = 'products' and tg_op <> 'UPDATE' then changed := '{}';
  else
    select coalesce(jsonb_object_agg(k, jsonb_build_array(was -> k, becomes -> k)), '{}') into changed
      from jsonb_object_keys(one) k where k not in ('id', 'user_id', 'product_id', 'created_at', 'updated_at', 'about', 'theme', 'photos', 'shot', 'model', 'sizes', 'materials', 'place', 'form', 'share', 'code') and was -> k is distinct from becomes -> k;
    if changed = '{}' and (tg_table_name <> 'products' or was - 'updated_at' = becomes - 'updated_at') then return null; end if;
  end if;
  insert into public.audit_log (actor, actor_email, action, target, detail)
    values (auth.uid(), auth.jwt() ->> 'email', tg_argv[0] || case tg_op when 'INSERT' then ' added' when 'DELETE' then ' deleted' else ' changed' end,
      coalesce(one ->> 'email', one ->> 'code', case when tg_table_name = 'products' then one ->> 'name' end, ''), changed);
  return null;
end $$;
