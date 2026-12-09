-- =========================================================================
-- 큐피드 운영 통계 (/qupid/) DB
-- Supabase 대시보드 > SQL Editor에 이 파일 전체를 붙여 넣고 Run 하세요. 여러 번 실행해도 됩니다.
--
-- 통계 데이터(고객사별 매출·발송량)는 이 표에만 있고, 페이지 파일(qupid/index.html)에는 없습니다.
-- 누가 볼 수 있는지는 포털 관리 콘솔에서 정합니다: 관리자가 등록한 주소가 …/qupid/ 인 서비스의
-- '볼 수 있는 부서'(예: 영업)와 개별 허용 직원, 그리고 관리자만 데이터를 받습니다.
-- =========================================================================

-- 지금 로그인한 직원이 포털 안의 페이지(예: 'qupid' → …/qupid/)를 열 수 있는가
-- 관리자가 등록한 서비스만 인정합니다. 담당자(maker)가 같은 주소로 서비스를 따로 등록해도 권한이 생기지 않습니다.
create or replace function public.can_open_page(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_path ~ '^[a-z0-9-]{1,40}$' and (
    public.is_admin() or exists (
      select 1
      from public.services s
      join public.members o on o.email = s.owner_email and o.role = 'admin' and o.active
      where s.is_public
        and s.url ~* ('^https?://[^/?#]+(/[^?#]*)?/' || p_path || '/?([?#].*)?$')
        and public.can_view(s.groups, s.allowed_emails)
    )
  )
$$;
revoke all on function public.can_open_page(text) from public, anon;
grant execute on function public.can_open_page(text) to authenticated;

-- 매달 올리는 통계 (한 줄 = 한 번 올린 데이터 파일). 가장 최근에 올린 것이 화면에 보입니다.
create table if not exists public.qupid_stats (
  id           bigint generated always as identity primary key,
  data         jsonb not null,
  basis_month  text not null check (basis_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  uploaded_by  text not null default public.current_email(),
  uploaded_at  timestamptz not null default now(),
  constraint qupid_stats_shape check (
    jsonb_typeof(data -> 'months') = 'array' and jsonb_typeof(data -> 'clients') = 'array'
    and jsonb_typeof(data -> 'm') = 'array' and jsonb_typeof(data -> 'cov') = 'object')
);

alter table public.qupid_stats enable row level security;
revoke all on public.qupid_stats from anon;

drop policy if exists qupid_stats_select on public.qupid_stats;
create policy qupid_stats_select on public.qupid_stats for select to authenticated
  using (public.can_open_page('qupid'));
drop policy if exists qupid_stats_insert on public.qupid_stats;
create policy qupid_stats_insert on public.qupid_stats for insert to authenticated
  with check (public.is_admin() and uploaded_by = public.current_email());
drop policy if exists qupid_stats_delete on public.qupid_stats;
create policy qupid_stats_delete on public.qupid_stats for delete to authenticated
  using (public.is_admin());

notify pgrst, 'reload schema';
