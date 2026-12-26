-- Step 3: products, their private side (cost, original file), ready stock and files.

create function private.product_ok(sizes jsonb, materials jsonb, photos jsonb, theme jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_typeof(sizes) = 'array' and jsonb_array_length(sizes) between 1 and 6
    and not exists (select 1 from jsonb_array_elements(sizes) s where not coalesce(char_length(s ->> 'name') between 1 and 20 and (s ->> 'mm')::int between 5 and 2000 and (s ->> 'add')::int between 0 and 100000, false))
    and jsonb_typeof(materials) = 'array' and jsonb_array_length(materials) between 1 and 3
    and not exists (select 1 from jsonb_array_elements(materials) m where not coalesce(m ->> 'id' in ('pla', 'petg', 'resin') and (m ->> 'add')::int between 0 and 100000, false))
    and (select count(distinct m ->> 'id') = count(*) from jsonb_array_elements(materials) m)
    and jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 8
    and not exists (select 1 from jsonb_array_elements_text(photos) f where f !~ '^/files/p/[0-9a-f-]{36}/[a-z0-9-]{4,40}$')
    and (theme is null or (theme ->> 'bg' ~ '^#[0-9a-f]{6}$' and theme ->> 'ink' ~ '^#[0-9a-f]{6}$' and theme ->> 'word' ~ '^#[0-9a-f]{6}$' and theme ->> 'onInk' ~ '^#[0-9a-f]{6}$'))
  , false)
$$;
grant execute on function private.product_ok to authenticated, service_role;
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 40),
  live boolean not null default false,
  name text not null check (char_length(name) between 1 and 14),
  what text not null check (char_length(what) between 3 and 40),
  about text not null default '' check (char_length(about) <= 600),
  cat text not null check (char_length(cat) between 2 and 20),
  price int not null check (price between 1 and 500000),
  was int check (was > price and was <= 1000000),
  tag text check (tag in ('Best seller', 'New')),
  hero boolean not null default false,                  -- shown big on the home page
  place int not null default 0,                         -- higher comes first
  to_order boolean not null default true,               -- false = only ready pieces are sold
  days int not null default 3 check (days between 1 and 60),
  grams int not null default 0 check (grams between 0 and 20000),
  hours numeric(6,1) not null default 0 check (hours between 0 and 1000),
  colour text not null check (colour ~ '^[a-z]{2,20}$'),
  light boolean not null default false,
  plant boolean not null default false,
  sizes jsonb not null,
  materials jsonb not null default '[{"id":"pla","add":0}]',
  theme jsonb,                                          -- null = worked out by rule
  shot text check (shot ~ '^/(shots/[a-z]+|files/p/[0-9a-f-]{36}/[a-z0-9-]{4,40})$'),
  model text check (model ~ '^/(models/[a-z]+|files/p/[0-9a-f-]{36}/[a-z0-9-]{4,40})$'),
  form text check (form in ('twist', 'pleat', 'wave', 'facet', 'bloom', 'moon')),
  photos jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (private.product_ok(sizes, materials, photos, theme)),
  check (not live or shot is not null or photos <> '[]')  -- nothing is sold without a picture
);
create index products_live on public.products (live, place desc, created_at desc);
create trigger touch before update on public.products for each row execute function private.touch();

-- what customers must never see
create table public.product_private (
  product_id uuid primary key references public.products on delete cascade,
  cost int check (cost between 0 and 500000),           -- null = worked out from grams and hours
  original text check (original ~ '^p/[0-9a-f-]{36}/[a-z0-9-]{4,40}$'),
  original_name text check (char_length(original_name) <= 120),
  notes text not null default '' check (char_length(notes) <= 1000)
);
create table public.product_stock (
  product_id uuid not null references public.products on delete cascade,
  colour text not null check (colour ~ '^[a-z]{2,20}$'),
  size int not null check (size between 0 and 5),
  mat text not null check (mat in ('pla', 'petg', 'resin')),
  qty int not null check (qty between 0 and 100000),
  primary key (product_id, colour, size, mat)
);

alter table public.products enable row level security;
alter table public.product_private enable row level security;
alter table public.product_stock enable row level security;
grant select on public.products, public.product_stock to anon, authenticated;
grant insert, update, delete on public.products, public.product_stock to authenticated;
grant select, insert, update, delete on public.product_private to authenticated;
create policy "everyone sees what is on sale" on public.products for select to anon, authenticated using (live);
create policy "staff see all products" on public.products for select to authenticated using ((select private.staff_role()) is not null);
create policy "owner adds products" on public.products for insert to authenticated with check ((select private.staff_role()) = 'owner');
create policy "owner changes products" on public.products for update to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');
create policy "owner deletes products" on public.products for delete to authenticated using ((select private.staff_role()) = 'owner');
create policy "owner only" on public.product_private for all to authenticated using ((select private.staff_role()) = 'owner') with check ((select private.staff_role()) = 'owner');
create policy "stock of what is on sale" on public.product_stock for select to anon, authenticated using (exists (select 1 from public.products p where p.id = product_id and p.live));
create policy "staff see all stock" on public.product_stock for select to authenticated using ((select private.staff_role()) is not null);
create policy "owner and maker add stock" on public.product_stock for insert to authenticated with check ((select private.staff_role()) in ('owner', 'maker'));
create policy "owner and maker change stock" on public.product_stock for update to authenticated using ((select private.staff_role()) in ('owner', 'maker')) with check ((select private.staff_role()) in ('owner', 'maker'));
create policy "owner removes stock rows" on public.product_stock for delete to authenticated using ((select private.staff_role()) = 'owner');

-- The product, its private side and its stock are saved together or not at all. The rules above still apply inside.
-- seen = when the editor was opened, so two windows cannot overwrite each other. stock = null leaves the counts alone.
create function public.save_product(p jsonb, private_part jsonb, stock jsonb, seen timestamptz) returns text language plpgsql security invoker set search_path = '' as $$
declare r public.products; base text; try text; n int := 1;
begin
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
    delete from public.product_stock where product_id = r.id;
    insert into public.product_stock (product_id, colour, size, mat, qty)
      select r.id, s ->> 'colour', (s ->> 'size')::int, s ->> 'mat', (s ->> 'qty')::int from jsonb_array_elements(stock) s;
  end if;
  return try;
end $$;
grant execute on function public.save_product to authenticated;

-- adds or removes ready pieces without two people overwriting each other. Returns the new count.
create function public.add_stock(p_id uuid, p_colour text, p_size int, p_mat text, p_by int) returns int language sql security invoker set search_path = '' as $$
  update public.product_stock set qty = greatest(0, qty + p_by) where product_id = p_id and colour = p_colour and size = p_size and mat = p_mat returning qty
$$;
grant execute on function public.add_stock to authenticated;

-- the change log now also names products, and leaves out long texts
create or replace function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare was jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end; becomes jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end; changed jsonb; one jsonb;
begin
  one := case when tg_op = 'DELETE' then was else becomes end;
  if tg_table_name = 'products' and tg_op <> 'UPDATE' then changed := '{}';
  else
    select coalesce(jsonb_object_agg(k, jsonb_build_array(was -> k, becomes -> k)), '{}') into changed
      from jsonb_object_keys(one) k where k not in ('id', 'user_id', 'product_id', 'created_at', 'updated_at', 'about', 'theme', 'photos', 'shot', 'model', 'sizes', 'materials', 'place', 'form') and was -> k is distinct from becomes -> k;
    if changed = '{}' and (tg_table_name <> 'products' or was - 'updated_at' = becomes - 'updated_at') then return null; end if;
  end if;
  insert into public.audit_log (actor, actor_email, action, target, detail)
    values (auth.uid(), auth.jwt() ->> 'email', tg_argv[0] || case tg_op when 'INSERT' then ' added' when 'DELETE' then ' deleted' else ' changed' end,
      coalesce(one ->> 'email', case when tg_table_name = 'products' then one ->> 'name' end, ''), changed);
  return null;
end $$;
create trigger audit after insert or update or delete on public.products for each row execute function private.audit('product');

-- ---------- files ----------
-- shop: pictures and light 3D files anyone may load. originals: your own model files, for the owner only.
insert into storage.buckets (id, name, public, file_size_limit) values ('shop', 'shop', true, 8388608), ('originals', 'originals', false, 52428800);
create policy "owner reads files" on storage.objects for select to authenticated using (bucket_id in ('shop', 'originals') and (select private.staff_role()) = 'owner');
create policy "owner adds files" on storage.objects for insert to authenticated with check (bucket_id in ('shop', 'originals') and (select private.staff_role()) = 'owner' and name ~ '^p/[0-9a-f-]{36}/[a-z0-9-]{4,40}(\.(webp|bin))?$');
create policy "owner deletes files" on storage.objects for delete to authenticated using (bucket_id in ('shop', 'originals') and (select private.staff_role()) = 'owner');

-- ---------- the ten sample products from step 1 ----------
insert into public.products (slug, live, name, what, about, price, was, cat, shot, model, form, colour, days, sizes, grams, hours, tag, light, plant, hero, place) values
  ('gaja', true, 'Gaja', 'Elephant ring holder', 'Rings slide over the trunk, and small earrings sit in the hollow of the back. Heavy enough to stay put on a dresser.', 899, 1099, 'Desk', '/shots/gaja', '/models/elephant', null, 'mango', 2, '[{"name": "Regular", "mm": 110, "add": 0}, {"name": "Large", "mm": 160, "add": 450}]', 142, 9, 'Best seller', false, false, true, 10),
  ('ashta', true, 'Ashta', 'Octopus desk buddy', 'Eight arms that hold a pen, a cable or your earphones. Sits flat on its own.', 649, null, 'Toys', '/shots/ashta', '/models/octopus', null, 'rani', 2, '[{"name": "Regular", "mm": 70, "add": 0}, {"name": "Large", "mm": 110, "add": 350}]', 78, 5, 'Best seller', false, false, true, 9),
  ('lehar', true, 'Lehar', 'Twisted vase', 'One wall that turns as it climbs. Made for dried flowers. Ask us for a sealed one if you want to fill it with water.', 799, null, 'Plants', '/shots/lehar', null, 'twist', 'neem', 4, '[{"name": "Regular", "mm": 160, "add": 0}, {"name": "Tall", "mm": 220, "add": 400}]', 121, 8, 'Best seller', false, false, true, 8),
  ('billi', true, 'Billi', 'Cat bookend', 'Leans back against your books and pretends not to help. Sold as one piece.', 549, 649, 'Desk', '/shots/billi', '/models/cat', null, 'koyla', 2, '[{"name": "Regular", "mm": 120, "add": 0}]', 96, 6, 'Best seller', false, false, true, 7),
  ('chand', true, 'Chand', 'Moon lamp', 'Craters glow brighter where the wall is thinner. Comes with a warm LED puck and a USB cable.', 1299, null, 'Lamps', '/shots/chand', null, 'moon', 'doodh', 2, '[{"name": "12 cm", "mm": 120, "add": 0}, {"name": "18 cm", "mm": 180, "add": 700}]', 165, 14, 'Best seller', true, false, false, 6),
  ('gamla', true, 'Gamla', 'Ripple planter', 'A soft ripple that hides fingerprints. Has a drain hole and a matching tray. The plant is not included.', 499, null, 'Plants', '/shots/gamla', null, 'wave', 'kesar', 2, '[{"name": "Small", "mm": 90, "add": 0}, {"name": "Medium", "mm": 130, "add": 250}]', 88, 5, 'Best seller', false, true, false, 5),
  ('jaali', true, 'Jaali', 'Lattice tealight orb', 'An open lattice with no straight line in it. Use an LED tealight only: this plastic softens near a real flame.', 1099, null, 'Lamps', '/shots/jaali', '/models/gyroid', null, 'haldi', 5, '[{"name": "Regular", "mm": 110, "add": 0}]', 134, 13, 'New', false, false, true, 4),
  ('diya', true, 'Diya', 'Pleated table lamp', 'Thin pleats, like folded cloth. The light comes out soft and even. Includes a B22 holder and a two-metre cable.', 1499, null, 'Lamps', '/shots/diya', null, 'pleat', 'doodh', 5, '[{"name": "Regular", "mm": 180, "add": 0}, {"name": "Floor", "mm": 300, "add": 1500}]', 230, 18, 'New', true, false, true, 3),
  ('heera', true, 'Heera', 'Faceted pen pot', 'Seven flat faces that catch the light one at a time. Fits about fifteen pens.', 449, null, 'Desk', '/shots/heera', null, 'facet', 'firozi', 2, '[{"name": "Regular", "mm": 100, "add": 0}]', 84, 5, 'New', false, false, false, 2),
  ('phool', true, 'Phool', 'Petal bowl', 'Eight petals for keys, coins and whatever else is in your pockets.', 599, null, 'Desk', '/shots/phool', null, 'bloom', 'lavender', 3, '[{"name": "Regular", "mm": 150, "add": 0}, {"name": "Wide", "mm": 210, "add": 350}]', 92, 6, 'New', false, false, false, 1);
update public.products set materials = '[{"id":"pla","add":0},{"id":"petg","add":80}]' where slug in ('gamla', 'heera');
update public.products set materials = '[{"id":"pla","add":0},{"id":"petg","add":80},{"id":"resin","add":600}]' where slug in ('gaja', 'ashta');
insert into public.product_private (product_id) select id from public.products;
insert into public.product_stock (product_id, colour, size, mat, qty) select p.id, s.colour, 0, 'pla', s.qty from (values ('gaja', 'mango', 6), ('ashta', 'rani', 11), ('billi', 'koyla', 4), ('chand', 'doodh', 3), ('gamla', 'kesar', 9), ('heera', 'firozi', 7)) s(slug, colour, qty) join public.products p using (slug);
