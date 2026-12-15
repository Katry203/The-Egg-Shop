-- قاعدة بيانات محل البيض: شغّل الملف ده مرة واحدة من Supabase → SQL Editor
-- كل صف ليه صاحب (user_id)، وقاعدة البيانات نفسها بتمنع أي حساب يشوف أو يعدّل صفوف حساب تاني.

create sequence if not exists public.shop_records_rev_seq;

create table if not exists public.shop_records (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection text not null check (char_length(collection) between 1 and 50),
  id         text not null check (char_length(id) between 1 and 100),
  data       jsonb,                       -- null = السجل اتحذف
  rev        bigint not null default 0,   -- رقم آخر تعديل، بيتحدد من السيرفر
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);

create unique index if not exists shop_records_user_rev on public.shop_records (user_id, rev);

-- رقم التعديل بيتحدد هنا. القفل بيخلّي تعديلات نفس الحساب بالدور،
-- عشان جهاز تاني لنفس الحساب مايفوتوش أي تعديل.
create or replace function public.shop_records_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  new.rev := pg_catalog.nextval('public.shop_records_rev_seq');
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.shop_records_stamp() from public, anon, authenticated;

drop trigger if exists shop_records_stamp on public.shop_records;
create trigger shop_records_stamp
  before insert or update on public.shop_records
  for each row execute function public.shop_records_stamp();

-- العزل بين الحسابات
alter table public.shop_records enable row level security;

revoke all on public.shop_records from public, anon, authenticated;
revoke all on sequence public.shop_records_rev_seq from public, anon, authenticated;
grant select, insert, update on public.shop_records to authenticated;

drop policy if exists "owner reads"   on public.shop_records;
drop policy if exists "owner inserts" on public.shop_records;
drop policy if exists "owner updates" on public.shop_records;

create policy "owner reads" on public.shop_records
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner inserts" on public.shop_records
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner updates" on public.shop_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
