-- Maison De Mari: база админки — свой отдельный проект Supabase.
-- Сотрудницы (public.admins), заказы, ароматы, уведомления, события, чеки, отзывы и фото — всё здесь.
--
-- Как выполнить: Supabase → SQL Editor → New query → вставить весь файл → Run. Повторный запуск безопасен:
-- ничего не удаляет и данные не трогает.
-- Сначала создайте сотрудниц в Authentication → Users (почта + пароль, «Auto Confirm User») —
-- последний блок файла даёт им доступ к админке. Добавили сотрудницу позже — запустите файл ещё раз.

-- ——— сотрудницы и проверка «это админ?» ———
create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  name     text not null check (char_length(name) between 1 and 40)
);
alter table public.admins enable row level security;
-- читать таблицу напрямую нельзя никому: доступ только через функции ниже
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;
create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select name from public.admins where user_id = auth.uid()
$$;
revoke execute on function public.is_admin() from public;
revoke execute on function public.my_name() from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.my_name() to authenticated;

-- ——— пароли ———
-- Свой пароль каждая меняет сама: админка → «Мой аккаунт» (старый пароль + новый).
-- На логины @maisondemari.uz письма не приходят, поэтому «сбросить по почте» нельзя: сотрудница на экране входа
-- жмёт «Забыли пароль?» → просьба видна администратору (is_owner) в «Мой аккаунт» → она ставит новый пароль.
create extension if not exists pgcrypto with schema extensions;
alter table public.admins add column if not exists is_owner boolean not null default false;
create unique index if not exists admins_name on public.admins (name);

create or replace function public.am_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_owner from public.admins where user_id = auth.uid()), false)
$$;
revoke execute on function public.am_owner() from public;
grant execute on function public.am_owner() to authenticated;

create table if not exists public.mdm_password_requests (
  name        text primary key check (char_length(name) between 1 and 40),
  created_at  timestamptz not null default now()
);
alter table public.mdm_password_requests enable row level security;
revoke all on public.mdm_password_requests from anon, authenticated;
drop policy if exists "mdm_password_requests: owner read" on public.mdm_password_requests;
create policy "mdm_password_requests: owner read" on public.mdm_password_requests
  for select to authenticated using (public.am_owner());
grant select on public.mdm_password_requests to authenticated;

-- «Забыли пароль?»: просьба только от имени настоящей сотрудницы, по одной на каждую (повтор обновляет время)
create or replace function public.mdm_forgot_password(p_name text) returns void
language sql security definer set search_path = public as $$
  insert into public.mdm_password_requests (name)
  select name from public.admins where name = p_name
  on conflict (name) do update set created_at = now()
$$;
revoke execute on function public.mdm_forgot_password(text) from public;
grant execute on function public.mdm_forgot_password(text) to anon, authenticated;

-- новый пароль сотруднице ставит только администратор; просьба после этого закрывается
create or replace function public.mdm_set_password(p_name text, p_password text) returns void
language plpgsql security definer set search_path = public as $$
declare
  target uuid;
begin
  if not public.am_owner() then
    raise exception 'only owner' using errcode = '42501';
  end if;
  if char_length(coalesce(p_password, '')) < 8 then
    raise exception 'password too short' using errcode = '22023';
  end if;
  select user_id into target from public.admins where name = p_name;
  if target is null then
    raise exception 'no such staff' using errcode = 'P0002';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = target;
  delete from public.mdm_password_requests where name = p_name;
end $$;
revoke execute on function public.mdm_set_password(text, text) from public;
grant execute on function public.mdm_set_password(text, text) to authenticated;

-- ——— заказы из корзины сайта ———
create table if not exists public.mdm_orders (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  code        text check (char_length(code) <= 40),           -- номер заказа MDM-251211-4821
  name        text not null check (char_length(name) between 1 and 80),
  phone       text not null check (char_length(phone) between 5 and 30),
  address     text check (char_length(address) <= 300),
  comment     text check (char_length(comment) <= 1000),
  items       jsonb not null,                                  -- [{slug, name, label, qty, price}]
  total       bigint not null check (total >= 0),
  status      text not null default 'new'
              check (status in ('new', 'confirmed', 'ready', 'done', 'cancelled')),
  note        text check (char_length(note) <= 1000),          -- заметка менеджера
  updated_by  text,
  updated_at  timestamptz
);
create index if not exists mdm_orders_created on public.mdm_orders (created_at desc);
alter table public.mdm_orders enable row level security;

-- посетитель может только отправить новый заказ; читать заказы не может
drop policy if exists "mdm_orders: submit" on public.mdm_orders;
create policy "mdm_orders: submit" on public.mdm_orders
  for insert to anon, authenticated
  with check (status = 'new' and note is null and updated_by is null);
drop policy if exists "mdm_orders: admin read" on public.mdm_orders;
create policy "mdm_orders: admin read" on public.mdm_orders
  for select to authenticated using (public.is_admin());
drop policy if exists "mdm_orders: admin update" on public.mdm_orders;
create policy "mdm_orders: admin update" on public.mdm_orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert on public.mdm_orders to anon, authenticated;
grant select, update on public.mdm_orders to authenticated;

-- ——— ароматы: правки цен и наличия + новые ароматы, которых ещё нет в коде сайта ———
-- extra = false: строка только меняет аромат с сайта (slug тот же): цены распива, «нет в наличии», цена флакона.
-- extra = true: новый аромат целиком (бренд, название, описание, фото, цены).
create table if not exists public.mdm_aromas (
  slug        text primary key check (slug ~ '^[a-z0-9-]{2,80}$'),
  extra       boolean not null default false,
  brand       text check (char_length(brand) <= 80),
  name        text check (char_length(name) <= 120),
  description text check (char_length(description) <= 1000),
  image       text check (char_length(image) <= 500),
  variants    jsonb,                                           -- [{label: "5 ml", price: 225000}, …]
  bottle      text check (char_length(bottle) <= 120),         -- «100 ml — 550 $»
  sold_out    boolean not null default false,
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_by  text,
  updated_at  timestamptz
);
alter table public.mdm_aromas enable row level security;
-- архив (подробнее ниже): удалённый аромат 30 дней лежит в архиве админки, потом удаляется навсегда
alter table public.mdm_aromas add column if not exists deleted_at timestamptz;  -- когда удалили (ставит база)
alter table public.mdm_aromas add column if not exists deleted_by text;         -- кто удалил
alter table public.mdm_aromas add column if not exists gone boolean not null default false; -- аромат из кода удалён навсегда
-- сайт видит все правки ароматов из кода — в том числе «скрыт» и «удалён», чтобы их не показывать;
-- новые ароматы из админки — только опубликованные и не удалённые
drop policy if exists "mdm_aromas: read published" on public.mdm_aromas;
create policy "mdm_aromas: read published" on public.mdm_aromas
  for select to anon, authenticated using (not extra or (published and deleted_at is null and not gone) or public.is_admin());
drop policy if exists "mdm_aromas: admin write" on public.mdm_aromas;
create policy "mdm_aromas: admin write" on public.mdm_aromas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.mdm_aromas to anon, authenticated;
grant insert, update, delete on public.mdm_aromas to authenticated;

-- ——— уведомления и акции (колокольчик в шапке сайта) ———
create table if not exists public.mdm_news (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  tag         text not null default 'Новость' check (char_length(tag) <= 30),
  title       text not null check (char_length(title) between 1 and 120),
  text        text not null default '' check (char_length(text) <= 600),
  img         text check (char_length(img) <= 500),
  href        text check (char_length(href) <= 500),
  published   boolean not null default true,
  updated_by  text,
  updated_at  timestamptz
);
create index if not exists mdm_news_created on public.mdm_news (created_at desc);
alter table public.mdm_news enable row level security;
drop policy if exists "mdm_news: read published" on public.mdm_news;
create policy "mdm_news: read published" on public.mdm_news
  for select to anon, authenticated using (published or public.is_admin());
drop policy if exists "mdm_news: admin write" on public.mdm_news;
create policy "mdm_news: admin write" on public.mdm_news
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.mdm_news to anon, authenticated;
grant insert, update, delete on public.mdm_news to authenticated;

-- ——— события для аналитики: открыли аромат, положили в корзину, в избранное, поиск ———
-- без имён и телефонов: только что и когда
create table if not exists public.mdm_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('view', 'cart', 'fav', 'search')),
  slug        text check (char_length(slug) <= 120)
);
create index if not exists mdm_events_created on public.mdm_events (created_at desc);
alter table public.mdm_events enable row level security;
drop policy if exists "mdm_events: insert" on public.mdm_events;
create policy "mdm_events: insert" on public.mdm_events
  for insert to anon, authenticated with check (true);
drop policy if exists "mdm_events: admin read" on public.mdm_events;
create policy "mdm_events: admin read" on public.mdm_events
  for select to authenticated using (public.is_admin());
grant insert on public.mdm_events to anon, authenticated;
grant select on public.mdm_events to authenticated;

-- ——— кто из сотрудниц менял: имя ставится само ———
create or replace function public.mdm_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := public.my_name();
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.mdm_stamp() from public, anon, authenticated;

-- ——— чеки: обмен и возврат по номеру заказа (раздел «Чеки» в админке) ———
alter table public.mdm_orders add column if not exists after_sale text check (after_sale in ('exchange', 'refund'));
alter table public.mdm_orders add column if not exists after_sale_note text check (char_length(after_sale_note) <= 1000);
alter table public.mdm_orders add column if not exists after_sale_at timestamptz;
alter table public.mdm_orders add column if not exists after_sale_by text;
create index if not exists mdm_orders_code on public.mdm_orders (code);
-- посетитель не может прислать заказ с готовой отметкой обмена
drop policy if exists "mdm_orders: submit" on public.mdm_orders;
create policy "mdm_orders: submit" on public.mdm_orders
  for insert to anon, authenticated
  with check (status = 'new' and note is null and updated_by is null and after_sale is null and after_sale_by is null);

-- когда и кто сохранила заметку менеджера (ставит триггер ниже; посетитель их прислать не может)
alter table public.mdm_orders add column if not exists note_at timestamptz;
alter table public.mdm_orders add column if not exists note_by text;
drop policy if exists "mdm_orders: submit" on public.mdm_orders;
create policy "mdm_orders: submit" on public.mdm_orders
  for insert to anon, authenticated
  with check (status = 'new' and note is null and note_at is null and note_by is null and updated_by is null and after_sale is null and after_sale_by is null);

-- кто менял заказ и кто оформил обмен или возврат
create or replace function public.mdm_orders_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := public.my_name();
  new.updated_at := now();
  if new.after_sale is distinct from old.after_sale then
    new.after_sale_by := case when new.after_sale is null then null else public.my_name() end;
  end if;
  -- заметка менеджера: когда и кто сохранила (показывается в заказе под чеком)
  if new.note is distinct from old.note then
    new.note_at := case when new.note is null then null else now() end;
    new.note_by := case when new.note is null then null else public.my_name() end;
  end if;
  return new;
end $$;
revoke execute on function public.mdm_orders_stamp() from public, anon, authenticated;
drop trigger if exists mdm_orders_stamp on public.mdm_orders;
create trigger mdm_orders_stamp before update on public.mdm_orders for each row execute function public.mdm_orders_stamp();

-- кто добавил аромат (ставится один раз), кто правил последней, когда и кто удалил в архив
alter table public.mdm_aromas add column if not exists created_by text;
create or replace function public.mdm_aromas_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := public.my_name();
    if new.deleted_at is not null then
      new.deleted_at := now();
      new.deleted_by := public.my_name();
    end if;
    new.updated_by := public.my_name();
  else
    new.created_by := old.created_by;
    if new.deleted_at is null then
      new.deleted_by := null;                 -- вернули из архива
    elsif old.deleted_at is null then
      new.deleted_at := now();                -- только что удалили: время — по базе, не по браузеру
      new.deleted_by := public.my_name();
    else
      new.deleted_at := old.deleted_at;       -- уже в архиве: срок 30 дней не сдвигается
      new.deleted_by := old.deleted_by;
    end if;
    -- очистка архива идёт без сотрудницы — тогда автор последней правки остаётся прежним
    new.updated_by := coalesce(public.my_name(), old.updated_by);
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.mdm_aromas_stamp() from public, anon, authenticated;
drop trigger if exists mdm_aromas_stamp on public.mdm_aromas;
create trigger mdm_aromas_stamp before insert or update on public.mdm_aromas for each row execute function public.mdm_aromas_stamp();
drop trigger if exists mdm_news_stamp on public.mdm_news;
create trigger mdm_news_stamp before insert or update on public.mdm_news for each row execute function public.mdm_stamp();

-- ——— архив ароматов: через 30 дней после удаления — навсегда ———
-- добавленный через админку аромат удаляется строкой целиком; аромат из кода сайта получает отметку gone
-- (на сайт он больше не вернётся и в архиве не виден). Очистка — каждую ночь (pg_cron).
create or replace function public.mdm_purge_archive() returns void
language sql security definer set search_path = public as $$
  delete from public.mdm_aromas where extra and deleted_at < now() - interval '30 days';
  update public.mdm_aromas set gone = true where not extra and not gone and deleted_at < now() - interval '30 days';
$$;
revoke execute on function public.mdm_purge_archive() from public, anon, authenticated;
create extension if not exists pg_cron;
select cron.schedule('mdm-purge-archive', '15 20 * * *', 'select public.mdm_purge_archive()'); -- 01:15 по Ташкенту

-- ——— фото новых ароматов и акций: публичная папка, загружают только сотрудницы ———
insert into storage.buckets (id, name, public)
values ('mdm-images', 'mdm-images', true)
on conflict (id) do update set public = true;
drop policy if exists "mdm-images: admin write" on storage.objects;
create policy "mdm-images: admin write" on storage.objects
  for all to authenticated
  using (bucket_id = 'mdm-images' and public.is_admin())
  with check (bucket_id = 'mdm-images' and public.is_admin());

-- ——— отзывы об ароматах (раздел «Отзывы» в админке) ———
-- посетитель может только прислать отзыв «на проверке»; на сайте видны только опубликованные
create table if not exists public.mdm_reviews (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  slug          text not null check (char_length(slug) between 1 and 120),   -- аромат
  name          text not null check (char_length(name) between 1 and 60),
  rating        smallint not null check (rating between 1 and 5),
  text          text not null check (char_length(text) between 3 and 1500),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  moderated_by  text,
  moderated_at  timestamptz
);
create index if not exists mdm_reviews_slug on public.mdm_reviews (slug, created_at desc) where status = 'approved';
alter table public.mdm_reviews enable row level security;
drop policy if exists "mdm_reviews: read" on public.mdm_reviews;
create policy "mdm_reviews: read" on public.mdm_reviews
  for select to anon, authenticated using (status = 'approved' or public.is_admin());
drop policy if exists "mdm_reviews: submit" on public.mdm_reviews;
create policy "mdm_reviews: submit" on public.mdm_reviews
  for insert to anon, authenticated with check (status = 'pending' and moderated_by is null);
drop policy if exists "mdm_reviews: admin moderate" on public.mdm_reviews;
create policy "mdm_reviews: admin moderate" on public.mdm_reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "mdm_reviews: admin delete" on public.mdm_reviews;
create policy "mdm_reviews: admin delete" on public.mdm_reviews
  for delete to authenticated using (public.is_admin());
grant select, insert on public.mdm_reviews to anon, authenticated;
grant update, delete on public.mdm_reviews to authenticated;

-- кто проверил отзыв
create or replace function public.mdm_reviews_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.moderated_by := public.my_name();
    new.moderated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.mdm_reviews_stamp() from public, anon, authenticated;
drop trigger if exists mdm_reviews_stamp on public.mdm_reviews;
create trigger mdm_reviews_stamp before update on public.mdm_reviews for each row execute function public.mdm_reviews_stamp();

-- ——— сотрудницы: почты — как в src/components/admin/staff.tsx ———
-- Аккаунты создаются в Supabase → Authentication → Users (почта + пароль, «Auto Confirm User»).
-- Строка появляется только для уже созданных аккаунтов; повторный запуск ничего не дублирует.
-- is_owner = администратор: видит просьбы «Забыли пароль?» и ставит сотрудницам новые пароли.
insert into public.admins (user_id, name, is_owner)
select u.id, s.name, s.is_owner
from (values
  ('koroleva@maisondemari.uz', 'Королева', true),
  ('mari@maisondemari.uz', 'Мари', false),
  ('arina@maisondemari.uz', 'Арина', false)
) as s (email, name, is_owner)
join auth.users u on lower(u.email) = s.email
on conflict (user_id) do update set name = excluded.name, is_owner = excluded.is_owner;

-- Администратор сама забыла пароль: выполните здесь же, в SQL Editor, одну строку,
-- вписав новый пароль (не короче 8 знаков) вместо НОВЫЙ-ПАРОЛЬ:
--   update auth.users set encrypted_password = extensions.crypt('НОВЫЙ-ПАРОЛЬ', extensions.gen_salt('bf', 10)) where email = 'koroleva@maisondemari.uz';

-- ——— истории на главной (как в Instagram): кружки под кнопками первого экрана ———
-- одна история — кружок с подписью и слайдами (фото, видео или текст), необязательная кнопка-ссылка;
-- показывается 24 или 48 часов (expires_at), потом сайт её не получает, а в админке она лежит со сроком «вышел»
create table if not exists public.mdm_stories (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  title       text not null check (char_length(title) between 1 and 24),
  slides      jsonb not null check (jsonb_typeof(slides) = 'array' and jsonb_array_length(slides) between 1 and 20),
  href        text check (char_length(href) <= 500),
  cta         text check (char_length(cta) <= 30),
  published   boolean not null default true,
  expires_at  timestamptz,
  updated_by  text,
  updated_at  timestamptz
);
create index if not exists mdm_stories_created on public.mdm_stories (created_at desc);
alter table public.mdm_stories enable row level security;
drop policy if exists "mdm_stories: read live" on public.mdm_stories;
create policy "mdm_stories: read live" on public.mdm_stories
  for select to anon, authenticated using ((published and (expires_at is null or expires_at > now())) or public.is_admin());
drop policy if exists "mdm_stories: admin write" on public.mdm_stories;
create policy "mdm_stories: admin write" on public.mdm_stories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.mdm_stories to anon, authenticated;
grant insert, update, delete on public.mdm_stories to authenticated;
drop trigger if exists mdm_stories_stamp on public.mdm_stories;
create trigger mdm_stories_stamp before insert or update on public.mdm_stories for each row execute function public.mdm_stamp();

-- ——— для кого аромат: «Для женщин», «Для мужчин», «Унисекс» (разделы на полках /aromaty) ———
-- у ароматов из кода пусто — берётся из кода сайта; заполнено — правка из админки
alter table public.mdm_aromas add column if not exists gender text check (gender in ('women', 'men', 'unisex'));

-- ——— второе фото аромата: атмосферный снимок, который карточка показывает при наведении мышки ———
alter table public.mdm_aromas add column if not exists mood text check (char_length(mood) <= 500);

-- ——— «Актуальное» (как в Instagram): постоянные подборки историй — не исчезают, своя обложка и порядок ———
-- kind = 'highlight' — актуальное (expires_at пустой: на сайте, пока не уберут); 'story' — обычная история на 24/48 ч
alter table public.mdm_stories add column if not exists kind text not null default 'story' check (kind in ('story', 'highlight'));
alter table public.mdm_stories add column if not exists cover text check (char_length(cover) <= 500);  -- обложка кружка
alter table public.mdm_stories add column if not exists sort integer not null default 0;               -- порядок актуальных
