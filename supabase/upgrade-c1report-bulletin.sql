-- =========================================================================
-- 싸이버원 공통 안내(정보보호 소식, 보안업데이트)를 모든 고객사에 보내기
-- Supabase → SQL Editor에 이 파일 내용을 붙여넣고 Run. 여러 번 실행해도 괜찮습니다.
-- (upgrade-c1report.sql을 먼저 실행한 프로젝트에서 실행합니다)
-- =========================================================================

-- 발송 기록에 '공통 안내(bulletin)' 종류와 '확인 대기(pending)' 상태를 더합니다.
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
