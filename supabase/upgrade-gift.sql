-- =========================================================================
-- 연말 선물 추첨 (/gift/) : 휴대폰 '카드 뒤집기' 서바이벌, 포털 로그인으로 참가
--
-- 참가자는 포털에 로그인한 직원입니다. 이름은 포털 계정 이름을 씁니다.
-- 진행(마감·소개·공개)은 포털 관리자가 하고, 관리자도 같은 화면에서 참가할 수 있습니다.
-- 여는 순서: seq를 정해 둔 선물은 그 라운드에 고정(예: 키보드 = 1라운드), 나머지는 참가 마감 때 서버가 무작위로 섞습니다.
-- 뽑힌 사람은 그 선물을 받고 빠지고, 남은 사람은 다음 선물에 도전합니다. 마지막 선물은 남은 사람이 모두 받습니다.
-- 추첨은 이 DB 안에서 하므로 진행자도 결과를 고를 수 없습니다.
-- 선물이 정해진 사람은 배송지를 넣고, 관리자가 한 번에 내려받습니다.
-- 배송지는 본인과 관리자만 볼 수 있습니다. 배송이 끝나면 '처음부터 다시'로 지웁니다.
--
-- Supabase → SQL Editor에 붙여넣고 Run. 여러 번 실행해도 괜찮습니다(데이터를 지우지 않음).
-- 선물 목록은 이 파일에 넣지 않습니다(공개 저장소). 따로 드린 '선물 목록 입력' SQL로 넣습니다.
-- 가격은 어디에도 저장하지 않습니다.
-- =========================================================================

create table if not exists public.gift_items (
  rank     int primary key check (rank between 1 and 50),   -- 1이 가장 좋은 선물(맨 마지막에 공개)
  name     text not null check (length(name) between 1 and 80),
  detail   text check (detail is null or length(detail) <= 120),
  qty      int not null check (qty between 1 and 200),
  draw_qty int check (draw_qty is null or draw_qty between 0 and 200),  -- 참가 마감 때 정한 실제 추첨 개수
  seq      int check (seq is null or seq between 1 and 50),             -- 고정 순서(1이 첫 라운드). 비우면 무작위
  draw_seq int                                                          -- 참가 마감 때 정한 실제 여는 순서
);
alter table public.gift_items add column if not exists seq int check (seq is null or seq between 1 and 50);
alter table public.gift_items add column if not exists draw_seq int;
-- 선물 사진(작은 JPEG를 글자로 바꿔 넣은 값). 따로 받은 '선물 사진 입력' SQL로 넣습니다.
alter table public.gift_items add column if not exists image text;
alter table public.gift_items drop constraint if exists gift_items_image_check;
alter table public.gift_items add constraint gift_items_image_check check (image is null or (image ~ '^data:image/(jpeg|png|webp);base64,' and length(image) < 400000));

create table if not exists public.gift_players (
  id        uuid primary key default gen_random_uuid(),
  email     text,                 -- 포털 계정. 관리자가 직접 넣은 사람은 비어 있음
  name      text not null,
  joined_at timestamptz not null default now(),
  item_rank int,
  round_no  int,
  won_at    timestamptz
);
-- 앞 버전(로그인 없이 이름으로 참가)에서 올라오는 경우를 정리합니다.
alter table public.gift_players add column if not exists email text;
drop index if exists public.gift_players_name;
drop index if exists public.gift_players_device;
alter table public.gift_players drop column if exists device;
alter table public.gift_players drop constraint if exists gift_players_name_check;
alter table public.gift_players add constraint gift_players_name_check check (length(name) between 1 and 40);
create unique index if not exists gift_players_email on public.gift_players (lower(email)) where email is not null;

create table if not exists public.gift_state (
  id          int primary key default 1 check (id = 1),
  phase       text not null default 'join' check (phase in ('join', 'ready', 'intro', 'revealed', 'done')),
  round_no    int not null default 0,
  players     int not null default 0,
  revealed_at timestamptz,
  updated_at  timestamptz not null default now()
);
insert into public.gift_state (id) values (1) on conflict (id) do nothing;

-- 배송지: 선물이 정해진 사람만, 본인 또는 관리자가 넣습니다.
create table if not exists public.gift_shipping (
  player_id  uuid primary key references public.gift_players(id) on delete cascade,
  mode       text not null check (mode in ('ship', 'office')),   -- ship: 택배, office: 회사에서 받기
  recipient  text check (recipient is null or length(recipient) between 1 and 30),
  phone      text check (phone is null or phone ~ '^0[0-9]{1,2}-[0-9]{3,4}-[0-9]{4}$'),
  zipcode    text check (zipcode is null or zipcode ~ '^[0-9]{5}$'),
  address1   text check (address1 is null or length(address1) between 1 and 200),
  address2   text check (address2 is null or length(address2) <= 100),
  memo       text check (memo is null or length(memo) <= 100),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 읽기: 포털 회원(로그인한 사용 중 계정)만. 배송지는 본인 것과 관리자만.
-- 쓰기: 아래 함수로만.
alter table public.gift_items    enable row level security;
alter table public.gift_players  enable row level security;
alter table public.gift_state    enable row level security;
alter table public.gift_shipping enable row level security;
revoke all on public.gift_items, public.gift_players, public.gift_state, public.gift_shipping from anon, authenticated;
grant select on public.gift_items, public.gift_state, public.gift_shipping to authenticated;
grant select (id, name, joined_at, item_rank, round_no, won_at) on public.gift_players to authenticated;   -- 포털 계정(email)은 관리자 목록에서만

-- 이 참가자가 나인지(배송지 읽기 권한에 씀)
create or replace function public.gift_is_mine(p_player uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gift_players where id = p_player and email is not null and lower(email) = public.current_email());
$$;
drop policy if exists gift_items_read on public.gift_items;
create policy gift_items_read on public.gift_items for select to authenticated using (public.is_member());
drop policy if exists gift_players_read on public.gift_players;
create policy gift_players_read on public.gift_players for select to authenticated using (public.is_member());
drop policy if exists gift_state_read on public.gift_state;
create policy gift_state_read on public.gift_state for select to authenticated using (public.is_member());
drop policy if exists gift_shipping_read on public.gift_shipping;
create policy gift_shipping_read on public.gift_shipping for select to authenticated using (
  public.is_member() and (public.is_admin() or public.gift_is_mine(player_id))
);

-- 실시간: 진행 상태가 바뀌면 모든 휴대폰에 바로 알립니다(Supabase Realtime).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gift_state') then
    execute 'alter publication supabase_realtime add table public.gift_state';
  end if;
end $$;

-- 앞 버전의 함수 정리
drop function if exists public.gift_join(text, text);
drop function if exists public.gift_find(text);
drop function if exists public.gift_am_host();
drop function if exists public.gift_clean_name(text);
drop function if exists public.gift_admin_shipping();   -- 돌려주는 칸이 바뀌어서 다시 만듦

-- ───── 내부 도우미 ─────
create or replace function public.gift_touch() returns void
language sql security definer set search_path = public as $$
  update public.gift_state set players = (select count(*) from public.gift_players), updated_at = now() where id = 1;
$$;

-- r번째 라운드의 선물 (추첨 개수가 0인 선물은 건너뜀, 마감 때 정한 순서대로)
create or replace function public.gift_round_rank(p_round int) returns int
language sql stable security definer set search_path = public as $$
  select rank from public.gift_items where coalesce(draw_qty, 0) > 0 order by coalesce(draw_seq, seq, 1000), rank desc offset greatest(p_round - 1, 0) limit 1;
$$;

create or replace function public.gift_need_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception using errcode = 'P0001', message = '진행은 포털 관리자만 할 수 있어요.'; end if;
end $$;

create or replace function public.gift_need_member() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception using errcode = 'P0001', message = '포털 회원으로 등록된 계정만 참가할 수 있어요. 포털 관리자에게 문의하세요.'; end if;
end $$;

-- ───── 참가자 ─────
-- 내 정보: 포털 이름, 관리자인지, 참가했는지
create or replace function public.gift_me() returns json
language plpgsql stable security definer set search_path = public as $$
declare m public.members; pid uuid;
begin
  perform public.gift_need_member();
  select * into m from public.members where email = public.current_email();
  select id into pid from public.gift_players where email is not null and lower(email) = m.email;
  return json_build_object('email', m.email, 'name', m.name, 'is_admin', m.role = 'admin', 'player_id', pid);
end $$;

-- 참가하기: 포털 이름으로. 이미 참가했으면 그대로 돌려줍니다.
-- 같은 이름이 이미 있으면 뒤에 부서를 붙여 구분합니다.
create or replace function public.gift_join() returns uuid
language plpgsql security definer set search_path = public as $$
declare st public.gift_state; m public.members; pid uuid; nm text;
begin
  perform public.gift_need_member();
  select * into m from public.members where email = public.current_email();
  select * into st from public.gift_state where id = 1 for update;   -- 동시에 눌러도 한 번만
  select id into pid from public.gift_players where email is not null and lower(email) = m.email;
  if pid is not null then return pid; end if;
  if st.phase <> 'join' then raise exception using errcode = 'P0001', message = '참가 신청이 마감됐어요. 진행자에게 말씀해 주세요.'; end if;
  if (select count(*) from public.gift_players) >= 300 then raise exception using errcode = 'P0001', message = '참가 인원이 너무 많아요.'; end if;
  nm := m.name;
  if exists (select 1 from public.gift_players where name = nm) then nm := left(m.name || ' (' || coalesce(nullif(btrim(m.dept), ''), split_part(m.email, '@', 1)) || ')', 40); end if;
  if exists (select 1 from public.gift_players where name = nm) then nm := left(m.name || ' (' || split_part(m.email, '@', 1) || ')', 40); end if;
  insert into public.gift_players (email, name) values (m.email, nm) returning id into pid;
  perform public.gift_touch();
  return pid;
end $$;

-- 배송지 저장: 본인(선물이 정해진 뒤) 또는 관리자
create or replace function public.gift_save_shipping(p_player uuid, p_mode text, p_recipient text, p_phone text,
  p_zipcode text, p_address1 text, p_address2 text, p_memo text) returns void
language plpgsql security definer set search_path = public as $$
declare p public.gift_players; admin boolean := public.is_admin(); d text; ph text; t text;
begin
  perform public.gift_need_member();
  select * into p from public.gift_players where id = p_player;
  if p.id is null then raise exception using errcode = 'P0001', message = '참가자를 찾지 못했어요.'; end if;
  if not admin and (p.email is null or lower(p.email) <> public.current_email()) then raise exception using errcode = 'P0001', message = '내 배송지만 넣을 수 있어요.'; end if;
  if not admin and p.item_rank is null then raise exception using errcode = 'P0001', message = '선물이 정해진 뒤에 넣을 수 있어요.'; end if;
  if p_mode not in ('ship', 'office') then raise exception using errcode = 'P0001', message = '받는 방법을 골라 주세요.'; end if;
  -- 휴대폰 번호: 숫자만 남겨 010-1234-5678 꼴로
  d := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if d = '' then ph := null;
  elsif d ~ '^02[0-9]{7,8}$' then ph := '02-' || substr(d, 3, length(d) - 6) || '-' || right(d, 4);
  elsif d ~ '^0[0-9]{2}[0-9]{7,8}$' then ph := substr(d, 1, 3) || '-' || substr(d, 4, length(d) - 7) || '-' || right(d, 4);
  else raise exception using errcode = 'P0001', message = '휴대폰 번호를 확인해 주세요. 예: 010-1234-5678';
  end if;
  t := nullif(regexp_replace(coalesce(p_zipcode, ''), '[^0-9]', '', 'g'), '');
  if t is not null and t !~ '^[0-9]{5}$' then raise exception using errcode = 'P0001', message = '우편번호는 숫자 5자리예요.'; end if;
  if p_mode = 'ship' then
    if nullif(btrim(coalesce(p_recipient, '')), '') is null then raise exception using errcode = 'P0001', message = '받는 분 이름을 넣어 주세요.'; end if;
    if ph is null then raise exception using errcode = 'P0001', message = '받는 분 휴대폰 번호를 넣어 주세요.'; end if;
    if nullif(btrim(coalesce(p_address1, '')), '') is null then raise exception using errcode = 'P0001', message = '주소를 넣어 주세요.'; end if;
  end if;
  if length(btrim(coalesce(p_recipient, ''))) > 30 or length(btrim(coalesce(p_address1, ''))) > 200 or length(btrim(coalesce(p_address2, ''))) > 100 or length(btrim(coalesce(p_memo, ''))) > 100 then
    raise exception using errcode = 'P0001', message = '입력한 글자가 너무 길어요.';
  end if;
  insert into public.gift_shipping (player_id, mode, recipient, phone, zipcode, address1, address2, memo, updated_at, updated_by)
  values (p.id, p_mode, nullif(btrim(coalesce(p_recipient, '')), ''), ph, t,
          case when p_mode = 'ship' then nullif(btrim(coalesce(p_address1, '')), '') end,
          case when p_mode = 'ship' then nullif(btrim(coalesce(p_address2, '')), '') end,
          nullif(btrim(coalesce(p_memo, '')), ''), now(), public.current_email())
  on conflict (player_id) do update set mode = excluded.mode, recipient = excluded.recipient, phone = excluded.phone, zipcode = excluded.zipcode,
    address1 = excluded.address1, address2 = excluded.address2, memo = excluded.memo, updated_at = now(), updated_by = excluded.updated_by;
end $$;

-- ───── 진행(관리자) ─────
create or replace function public.gift_admin_add(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare st public.gift_state; n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); r uuid;
begin
  perform public.gift_need_admin();
  select * into st from public.gift_state where id = 1 for update;
  if st.phase <> 'join' then raise exception using errcode = 'P0001', message = '참가를 마감한 뒤에는 추가할 수 없어요. 먼저 참가를 다시 여세요.'; end if;
  if n = '' or length(n) > 40 or n ~ '[[:cntrl:]<>]' then raise exception using errcode = 'P0001', message = '이름을 확인해 주세요.'; end if;
  if exists (select 1 from public.gift_players where name = n) then raise exception using errcode = 'P0001', message = '같은 이름이 이미 있어요.'; end if;
  insert into public.gift_players (name) values (n) returning id into r;
  perform public.gift_touch();
  return r;
end $$;

create or replace function public.gift_admin_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare st public.gift_state;
begin
  perform public.gift_need_admin();
  select * into st from public.gift_state where id = 1 for update;
  if st.phase <> 'join' then raise exception using errcode = 'P0001', message = '참가를 마감한 뒤에는 뺄 수 없어요. 먼저 참가를 다시 여세요.'; end if;
  delete from public.gift_players where id = p_id;
  perform public.gift_touch();
end $$;

-- 참가 마감: 인원에 맞춰 실제 추첨 개수를 정합니다.
-- 참가자가 선물보다 적으면 가장 낮은 순위 선물(키보드)부터 빠진 사람 수만큼 개수를 줄입니다(좋은 선물은 그대로).
create or replace function public.gift_admin_close() returns void
language plpgsql security definer set search_path = public as $$
declare st public.gift_state; p int; g int; extra int; it record; cut int;
begin
  perform public.gift_need_admin();
  select * into st from public.gift_state where id = 1 for update;
  if st.phase <> 'join' then raise exception using errcode = 'P0001', message = '이미 마감했어요.'; end if;
  select count(*) into p from public.gift_players;
  select coalesce(sum(qty), 0) into g from public.gift_items;
  if g = 0 then raise exception using errcode = 'P0001', message = '선물 목록이 비어 있어요. 선물 목록 입력 SQL을 먼저 실행하세요.'; end if;
  if p = 0 then raise exception using errcode = 'P0001', message = '참가자가 없어요.'; end if;
  if p > g then raise exception using errcode = 'P0001', message = format('참가자 %s명이 선물 %s개보다 많아요. 명단을 정리하거나 선물을 늘리세요.', p, g); end if;
  update public.gift_items set draw_qty = qty where rank > 0;   -- Supabase는 where 없는 update/delete를 막음
  extra := g - p;
  for it in select rank, qty from public.gift_items order by rank desc loop
    exit when extra <= 0;
    cut := least(extra, it.qty);
    update public.gift_items set draw_qty = qty - cut where rank = it.rank;
    extra := extra - cut;
  end loop;
  -- 여는 순서: seq를 정해 둔 선물은 그 자리, 나머지는 남은 자리에 무작위로(진행자도 미리 알 수 없음)
  with slots as (
    select gs.pos, row_number() over (order by gs.pos) as k
      from generate_series(1, (select count(*) from public.gift_items)::int) as gs(pos)
     where gs.pos not in (select x.seq from public.gift_items x where x.seq is not null)
  ), shuffled as (
    select x.rank, row_number() over (order by random()) as k from public.gift_items x where x.seq is null
  )
  update public.gift_items i
     set draw_seq = coalesce(i.seq, (select s.pos from shuffled f join slots s on s.k = f.k where f.rank = i.rank))
   where i.rank > 0;
  update public.gift_state set phase = 'ready', round_no = 0, revealed_at = null, updated_at = now() where id = 1;
end $$;

create or replace function public.gift_admin_reopen() returns void
language plpgsql security definer set search_path = public as $$
declare st public.gift_state;
begin
  perform public.gift_need_admin();
  select * into st from public.gift_state where id = 1 for update;
  if st.phase <> 'ready' then raise exception using errcode = 'P0001', message = '추첨을 시작한 뒤에는 참가를 다시 열 수 없어요.'; end if;
  update public.gift_items set draw_qty = null, draw_seq = null where rank > 0;   -- 다시 마감하면 순서도 새로 섞음
  update public.gift_state set phase = 'join', updated_at = now() where id = 1;
end $$;

-- 다음 선물 소개. p_from은 화면이 보고 있던 라운드(두 번 눌러도 한 번만 넘어가게).
create or replace function public.gift_admin_next(p_from int) returns int
language plpgsql security definer set search_path = public as $$
declare st public.gift_state; nxt int;
begin
  perform public.gift_need_admin();
  select * into st from public.gift_state where id = 1 for update;
  if st.round_no <> p_from then return st.round_no; end if;  -- 이미 넘어감
  if st.phase not in ('ready', 'revealed') then raise exception using errcode = 'P0001', message = '지금은 다음 선물로 넘어갈 수 없어요.'; end if;
  if public.gift_round_rank(st.round_no + 1) is null then raise exception using errcode = 'P0001', message = '더 남은 선물이 없어요.'; end if;
  nxt := st.round_no + 1;
  update public.gift_state set phase = 'intro', round_no = nxt, revealed_at = null, updated_at = now() where id = 1;
  return nxt;
end $$;

-- 카드 공개: 이 라운드 선물 개수만큼 남은 사람 중에서 무작위로 뽑습니다.
-- 마지막 라운드면 남은 사람 모두가 받습니다. 같은 라운드를 두 번 공개해도 다시 뽑지 않습니다.
create or replace function public.gift_admin_reveal(p_round int) returns int
language plpgsql security definer set search_path = public as $$
declare st public.gift_state; rk int; n int; left_n int; is_last boolean; picked int;
begin
  perform public.gift_need_admin();
  select * into st from public.gift_state where id = 1 for update;
  if st.round_no <> p_round or st.phase in ('revealed', 'done') then return 0; end if;  -- 이미 공개함
  if st.phase <> 'intro' then raise exception using errcode = 'P0001', message = '먼저 선물을 소개하세요.'; end if;
  rk := public.gift_round_rank(p_round);
  select draw_qty into n from public.gift_items where rank = rk;
  select count(*) into left_n from public.gift_players where item_rank is null;
  is_last := public.gift_round_rank(p_round + 1) is null;
  update public.gift_players set item_rank = rk, round_no = p_round, won_at = now()
   where id in (select id from public.gift_players where item_rank is null order by random() limit case when is_last then left_n else n end);
  get diagnostics picked = row_count;
  update public.gift_state set phase = case when is_last or picked >= left_n then 'done' else 'revealed' end,
         revealed_at = now(), updated_at = now() where id = 1;
  return picked;
end $$;

-- 배송지 목록(관리자): 배송지를 안 넣은 사람도 함께 보여 줍니다.
create or replace function public.gift_admin_shipping()
returns table (player_id uuid, item_rank int, gift text, name text, email text, round_no int, mode text, recipient text, phone text,
               zipcode text, address1 text, address2 text, memo text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.gift_need_admin();
  return query
    select p.id, p.item_rank, i.name, p.name, p.email, p.round_no, s.mode, s.recipient, s.phone, s.zipcode, s.address1, s.address2, s.memo, s.updated_at
      from public.gift_players p
      left join public.gift_items i on i.rank = p.item_rank
      left join public.gift_shipping s on s.player_id = p.id
     order by p.item_rank nulls last, p.name;
end $$;

-- 처음부터 다시(참가자, 결과, 배송지를 모두 지움). 선물 목록은 남깁니다.
create or replace function public.gift_admin_reset(p_confirm text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.gift_need_admin();
  if p_confirm is distinct from '초기화' then raise exception using errcode = 'P0001', message = '확인 글자가 맞지 않아요.'; end if;
  delete from public.gift_players where id is not null;   -- 배송지도 함께 지워짐
  update public.gift_items set draw_qty = null, draw_seq = null where rank > 0;
  update public.gift_state set phase = 'join', round_no = 0, players = 0, revealed_at = null, updated_at = now() where id = 1;
end $$;

-- 함수 실행 권한: 로그인한 사람만 부를 수 있고, 안에서 회원·관리자인지 다시 확인합니다.
revoke all on function public.gift_touch(), public.gift_round_rank(int), public.gift_need_admin(), public.gift_need_member() from public, anon, authenticated;
revoke all on function public.gift_is_mine(uuid) from public, anon;
grant execute on function public.gift_is_mine(uuid) to authenticated;
revoke all on function public.gift_me(), public.gift_join(), public.gift_save_shipping(uuid, text, text, text, text, text, text, text),
  public.gift_admin_add(text), public.gift_admin_remove(uuid), public.gift_admin_close(), public.gift_admin_reopen(),
  public.gift_admin_next(int), public.gift_admin_reveal(int), public.gift_admin_shipping(), public.gift_admin_reset(text) from public, anon;
grant execute on function public.gift_me(), public.gift_join(), public.gift_save_shipping(uuid, text, text, text, text, text, text, text),
  public.gift_admin_add(text), public.gift_admin_remove(uuid), public.gift_admin_close(), public.gift_admin_reopen(),
  public.gift_admin_next(int), public.gift_admin_reveal(int), public.gift_admin_shipping(), public.gift_admin_reset(text) to authenticated;
