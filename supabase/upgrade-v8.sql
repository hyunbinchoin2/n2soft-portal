-- =========================================================================
-- 통합 포털 업그레이드: N2 채널 썸네일 (v8)
-- 이미 쓰고 있는 프로젝트에서 한 번 실행하세요. 여러 번 실행해도 됩니다.
-- (새로 설치할 때는 schema.sql에 이미 들어 있으니 실행하지 않아도 됩니다)
-- =========================================================================

-- thumb: N2 채널(로그인 없이 누구나 보는 사이트)의 썸네일
--   - 사이트의 공유 이미지 주소(https://...) 또는 관리자가 직접 올린 이미지(data:image/jpeg;base64,...)
--   - N2 패스·개별 계정 서비스는 비워 두고, 포털이 그린 고정 표지를 씁니다.
alter table public.services add column if not exists thumb text not null default '';
alter table public.services drop constraint if exists services_thumb_check;
alter table public.services add constraint services_thumb_check
  check (thumb = '' or (length(thumb) < 700000 and (thumb like 'https://%' or thumb like 'data:image/%')));

-- API가 새 열을 바로 알아보도록 스키마 캐시를 새로 읽게 합니다.
notify pgrst, 'reload schema';
