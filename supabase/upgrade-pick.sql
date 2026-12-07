-- =========================================================================
-- 통합 포털 업그레이드: N2 픽 (직원들이 공유하는 유익한 웹사이트)
-- 이미 쓰고 있는 프로젝트에서 한 번 실행하세요. 여러 번 실행해도 됩니다.
-- (새로 설치할 때는 schema.sql에 이미 들어 있으니 실행하지 않아도 됩니다)
--
-- 권한
--   - 보기: 발급된 직원 모두
--   - 공유: 발급된 직원 누구나 (공유한 사람은 본인 메일로만 기록됨)
--   - 고치기·지우기: 공유한 본인 또는 관리자
--   - 도움 돼요: 직원마다 사이트 하나에 한 번, 본인 것만 누르고 취소
-- =========================================================================

create table if not exists public.links (
  id          uuid primary key default gen_random_uuid(),
  url         text not null,
  title       text not null,
  description text not null default '',
  category    text not null default '',
  icon        text not null default '',
  created_by  text not null default public.current_email(),
  created_at  timestamptz not null default now()
);
alter table public.links drop constraint if exists links_url_check;
alter table public.links add constraint links_url_check check (url ~ '^https?://' and length(url) <= 2000);
alter table public.links drop constraint if exists links_title_check;
alter table public.links add constraint links_title_check check (length(btrim(title)) between 1 and 80);
alter table public.links drop constraint if exists links_text_check;
alter table public.links add constraint links_text_check check (length(description) <= 200 and length(category) <= 20);
alter table public.links drop constraint if exists links_icon_check;
alter table public.links add constraint links_icon_check check (icon = '' or (icon ~ '^https://' and length(icon) <= 500));
-- 같은 사이트를 두 번 공유하지 않도록 (대소문자 무시)
create unique index if not exists links_url_key on public.links (lower(url));

create table if not exists public.link_likes (
  link_id    uuid not null references public.links(id) on delete cascade,
  email      text not null default public.current_email(),
  created_at timestamptz not null default now(),
  primary key (link_id, email)
);

alter table public.links      enable row level security;
alter table public.link_likes enable row level security;

drop policy if exists links_select on public.links;
create policy links_select on public.links for select to authenticated
  using (public.is_member());
drop policy if exists links_insert on public.links;
create policy links_insert on public.links for insert to authenticated
  with check (public.is_member() and created_by = public.current_email());
drop policy if exists links_update on public.links;
create policy links_update on public.links for update to authenticated
  using (public.is_member() and (created_by = public.current_email() or public.is_admin()))
  with check (public.is_member() and (created_by = public.current_email() or public.is_admin()));
drop policy if exists links_delete on public.links;
create policy links_delete on public.links for delete to authenticated
  using (public.is_member() and (created_by = public.current_email() or public.is_admin()));

drop policy if exists link_likes_select on public.link_likes;
create policy link_likes_select on public.link_likes for select to authenticated
  using (public.is_member());
drop policy if exists link_likes_insert on public.link_likes;
create policy link_likes_insert on public.link_likes for insert to authenticated
  with check (public.is_member() and email = public.current_email());
drop policy if exists link_likes_delete on public.link_likes;
create policy link_likes_delete on public.link_likes for delete to authenticated
  using (public.is_member() and email = public.current_email());

-- API가 새 표를 바로 알아보도록 스키마 캐시를 새로 읽게 합니다.
notify pgrst, 'reload schema';
