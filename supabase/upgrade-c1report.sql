-- =========================================================================
-- 싸이버원 관제 리포트 (c1report) DB
-- Supabase 대시보드 > SQL Editor에 이 파일 전체를 붙여 넣고 Run 하세요.
-- 여러 번 실행해도 됩니다. 이미 있는 표와 데이터는 그대로 둡니다.
--
-- 이 표들은 브라우저에서 직접 읽거나 쓸 수 없습니다(RLS를 켜고 정책을 두지 않음).
-- 화면은 서버 함수 c1report만 거치고, 서버 함수가 포털 로그인과 권한을 확인한 뒤 읽고 씁니다.
-- =========================================================================

-- 고객사
create table if not exists public.c1_customers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  ips         text[] not null default '{}',   -- 화면에 보이는 그대로(정규화된 IP, CIDR, 범위)
  hosts       text[] not null default '{}',
  to_addrs    text[] not null default '{}',   -- 이벤트 통보 받는 사람
  cc_addrs    text[] not null default '{}',
  report_to   text[] not null default '{}',   -- 월간 보고서 받는 사람(비면 to_addrs)
  memo        text not null default '' check (char_length(memo) <= 200),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

-- 고객사의 목적지 IP 대역. 한 IP가 두 고객사에 들어가지 못하게 DB가 막습니다.
create table if not exists public.c1_customer_ranges (
  customer_id uuid not null references public.c1_customers(id) on delete cascade,
  rule        text not null,
  ip_range    int8range not null,
  constraint c1_ranges_no_overlap exclude using gist (ip_range with &&)
);
create index if not exists c1_ranges_customer on public.c1_customer_ranges (customer_id);

-- 싸이버원 이벤트탐지 보고서 (메일 1통 = 1건)
create table if not exists public.c1_events (
  id              uuid primary key default gen_random_uuid(),
  ticket          text not null unique,
  occurred_at     timestamp not null,             -- 한국 시간 그대로 (보고서 형식)
  source_subject  text not null default '',
  name            text not null default '',
  category        text not null default '',
  attack_type     text not null default '',
  device          text not null default '',
  action          text not null default '',
  src_ip          text not null default '',
  src_port        int,
  src_country     text not null default '',
  dst_ip          text not null default '',
  dst_port        int,
  dst_country     text not null default '',
  reputation      jsonb,
  description     text not null default '',
  recommendation  text not null default '',
  response        text not null default '',
  signature       text not null default '',
  uri             text not null default '',
  host            text not null default '',
  detail          text not null default '',
  customer_id     uuid,                           -- 매칭된 고객사. 고객사를 지워도 기록은 남깁니다(화면에 '삭제된 고객사').
  source_html     text,                           -- 받은 메일 본문(스크립트 등을 걷어낸 것)
  message_id      text,
  received_at     timestamptz not null default now()
);
create index if not exists c1_events_when on public.c1_events (occurred_at);
create index if not exists c1_events_customer on public.c1_events (customer_id, occurred_at);

-- 고객사로 보낸(또는 보류한) 메일
create table if not exists public.c1_mails (
  id             uuid primary key default gen_random_uuid(),
  type           text not null check (type in ('event', 'monthly')),
  customer_id    uuid,                            -- 고객사를 지워도 지난 발송 기록은 그대로 둡니다.
  customer_name  text,                            -- 보낸 시점의 이름. 고객사가 지워져도 남습니다.
  subject        text not null,
  to_addrs       text[] not null default '{}',
  cc_addrs       text[] not null default '{}',
  created_at     timestamptz not null default now(),
  sent_at        timestamptz,
  status         text not null check (status in ('sent', 'held', 'failed', 'queued')),
  reason         text,
  event_id       uuid references public.c1_events(id) on delete set null,
  ticket         text,
  dst_ip         text,
  host           text,
  month          text check (month is null or month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  html           text,                            -- 고객사가 받은 HTML
  attempts       int not null default 0,
  sent_by        text not null default 'system',
  check (type <> 'monthly' or month is not null)
);
create index if not exists c1_mails_created on public.c1_mails (created_at desc);
create index if not exists c1_mails_customer on public.c1_mails (customer_id, created_at desc);
create index if not exists c1_mails_held on public.c1_mails (dst_ip) where status = 'held';
create unique index if not exists c1_mails_one_notice on public.c1_mails (event_id) where type = 'event';

-- 누가 언제 무엇을 했는지 (고객사 등록·수정·삭제, 발송, 재발송, 보류 해제)
create table if not exists public.c1_audit (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  actor   text not null,
  action  text not null,
  target  text,
  detail  jsonb not null default '{}'
);
create index if not exists c1_audit_at on public.c1_audit (at desc);

-- 메일 수집 상태 (한 줄만 씁니다)
create table if not exists public.c1_ingest_state (
  id           int primary key default 1 check (id = 1),
  uidvalidity  bigint,
  last_uid     bigint not null default 0,
  lease_until  timestamptz,
  last_run_at  timestamptz,
  last_ok_at   timestamptz,
  last_error   text
);
insert into public.c1_ingest_state (id) values (1) on conflict (id) do nothing;

-- 수집하다 건너뛰거나 읽지 못한 메일 기록 (원인 확인용)
create table if not exists public.c1_ingest_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  uid         bigint,
  message_id  text,
  subject     text,
  status      text not null,   -- saved / duplicate / skipped / error
  reason      text
);
create index if not exists c1_ingest_log_at on public.c1_ingest_log (at desc);

-- 브라우저(anon, authenticated)에서는 아무것도 못 하게 막습니다. 서버 함수만 씁니다.
alter table public.c1_customers       enable row level security;
alter table public.c1_customer_ranges enable row level security;
alter table public.c1_events          enable row level security;
alter table public.c1_mails           enable row level security;
alter table public.c1_audit           enable row level security;
alter table public.c1_ingest_state    enable row level security;
alter table public.c1_ingest_log      enable row level security;
revoke all on public.c1_customers, public.c1_customer_ranges, public.c1_events, public.c1_mails,
  public.c1_audit, public.c1_ingest_state, public.c1_ingest_log from anon, authenticated;

-- ───── 공통 안내 (upgrade-c1report-bulletin.sql과 같은 내용) ─────
alter table public.c1_mails drop constraint if exists c1_mails_type_check;
alter table public.c1_mails add constraint c1_mails_type_check check (type in ('event', 'monthly', 'bulletin'));
alter table public.c1_mails drop constraint if exists c1_mails_status_check;
alter table public.c1_mails add constraint c1_mails_status_check check (status in ('sent', 'held', 'failed', 'queued', 'pending'));

alter table public.c1_mails add column if not exists kind        text;   -- news(정보보호 소식) / update(보안업데이트)
alter table public.c1_mails add column if not exists source_html text;   -- 싸이버원에서 받은 원본(위험한 코드를 지운 것)
alter table public.c1_mails add column if not exists message_id  text;   -- 같은 메일을 두 번 저장하지 않도록
alter table public.c1_mails add column if not exists deliveries  jsonb;  -- 고객사별 발송 결과

create unique index if not exists c1_mails_one_bulletin on public.c1_mails (message_id) where type = 'bulletin';
create index if not exists c1_mails_pending on public.c1_mails (created_at desc) where status = 'pending';

-- 공통 안내에 붙은 그림·첨부 파일
create table if not exists public.c1_mail_files (
  id           uuid primary key default gen_random_uuid(),
  mail_id      uuid not null references public.c1_mails(id) on delete cascade,
  filename     text not null,
  content_type text not null,
  content_id   text,            -- 본문에 들어간 그림(cid:)이면 값이 있습니다
  data         bytea not null
);
create index if not exists c1_mail_files_mail on public.c1_mail_files (mail_id);

-- 브라우저에서는 못 읽게 막습니다. 서버 함수만 씁니다.
alter table public.c1_mail_files enable row level security;
revoke all on public.c1_mail_files from anon, authenticated;

-- 지난 기록 바로잡기: JSON이 글자(문자열)로 저장돼 SQL에서 detail->>'...'가 비어 보이던 것을 고칩니다.
update public.c1_audit  set detail     = (detail #>> '{}')::jsonb     where jsonb_typeof(detail) = 'string';
update public.c1_events set reputation = (reputation #>> '{}')::jsonb where jsonb_typeof(reputation) = 'string';
update public.c1_mails  set deliveries = (deliveries #>> '{}')::jsonb where jsonb_typeof(deliveries) = 'string';
