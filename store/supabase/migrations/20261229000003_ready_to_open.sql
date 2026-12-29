-- Online shops in India must name the person who handles complaints (Consumer Protection (E-Commerce) Rules, 2020). Shown on the Help page
alter table public.shop_settings add complaints text not null default '' check (char_length(complaints) <= 100);
grant update (complaints) on public.shop_settings to authenticated;
