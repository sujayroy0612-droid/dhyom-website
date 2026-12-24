-- Applied in Supabase on 24 Dec 2026. Customers sign in to the shop with the same
-- "authenticated" role as the owner, so "any signed-in user" rules let them manage it.
-- Replace YOUR-ADMIN-EMAIL before running this on a new database.

create or replace function public.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'email') = 'YOUR-ADMIN-EMAIL', false)
$$;

-- Remove every rule that let the public or any signed-in user write or read private rows.
drop policy if exists "allow all" on public.coupons;
drop policy if exists "coupons_public_read" on public.coupons;
drop policy if exists "Allow insert" on public.orders;
drop policy if exists "Allow select by order number" on public.orders;
drop policy if exists "anon can insert orders" on public.orders;
drop policy if exists "authed can manage orders" on public.orders;
drop policy if exists "orders_insert_only" on public.orders;
drop policy if exists "admin image update" on public.products;
drop policy if exists "admin write" on public.site_assets;
drop policy if exists "campaigns_admin_all" on public.campaigns;
drop policy if exists "authed can manage campaigns" on public.campaigns;
drop policy if exists "authed can read funnel events" on public.funnel_events;
drop policy if exists "authed can manage store_settings" on public.store_settings;
drop policy if exists "authed can manage soap_opera_emails" on public.soap_opera_emails;
drop policy if exists "authed can manage newsletter_settings" on public.newsletter_settings;
drop policy if exists "authed can manage category_visibility" on public.category_visibility;
drop policy if exists "authed can manage collection_visibility" on public.collection_visibility;
drop policy if exists "authed can manage contacts" on public.contacts;
drop policy if exists "auth write" on public.hamper_slots;
drop policy if exists "auth write" on public.hamper_product_boxes;
drop policy if exists "auth write" on public.hamper_config;

do $$
declare t text;
begin
  foreach t in array array['coupons','orders','products','site_assets','campaigns','funnel_events',
    'store_settings','soap_opera_emails','newsletter_settings','category_visibility',
    'collection_visibility','contacts','hamper_slots','hamper_product_boxes','hamper_config']
  loop
    execute format('drop policy if exists %I on public.%I', 'admin manages ' || t, t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', 'admin manages ' || t, t);
  end loop;
end $$;

drop policy if exists "users can view own orders" on public.orders;
create policy "users can view own orders" on public.orders for select to authenticated
  using (auth.uid() = customer_id);

alter policy "anon can read category_visibility" on public.category_visibility to anon, authenticated;
alter policy "anon can read collection_visibility" on public.collection_visibility to anon, authenticated;
alter policy "campaigns_anon_read_active" on public.campaigns to anon, authenticated;
