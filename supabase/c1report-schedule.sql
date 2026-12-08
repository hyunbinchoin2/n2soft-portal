-- =========================================================================
-- 싸이버원 보고서 메일 수집 예약 (5분마다 서버 함수 c1report의 /ingest 호출)
--
-- 실행 전에 아래 두 곳을 바꾼 뒤 Supabase SQL Editor에서 실행하세요. 이 파일은 바꾼 채로 저장소에 올리지 마세요.
--   <프로젝트-ID>  : Supabase 프로젝트 주소의 앞부분 (https://<프로젝트-ID>.supabase.co)
--   <예약-키>      : Edge Functions > Secrets에 넣은 C1_CRON_SECRET과 같은 값 (32자 이상)
-- 값은 Supabase Vault(암호화 저장소)에 들어가고, 예약 작업은 Vault에서 꺼내 씁니다.
-- 여러 번 실행해도 됩니다. 값을 바꾸려면 다시 실행하세요.
--
-- 멈추기:  select cron.unschedule('c1report-ingest');
-- 기록 보기: select status, return_message, start_time from cron.job_run_details order by start_time desc limit 20;
--           select status_code, content, created from net._http_response order by created desc limit 20;
-- =========================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  v_url    text := 'https://<프로젝트-ID>.supabase.co';
  v_secret text := '<예약-키>';
  v_id     uuid;
begin
  if v_url like '%<%' or v_secret like '%<%' or length(v_secret) < 32 then
    raise exception '파일 위쪽의 <프로젝트-ID>와 <예약-키>(32자 이상)를 실제 값으로 바꾼 뒤 실행하세요.';
  end if;
  select id into v_id from vault.secrets where name = 'c1_project_url';
  if v_id is null then perform vault.create_secret(v_url, 'c1_project_url'); else perform vault.update_secret(v_id, v_url); end if;
  select id into v_id from vault.secrets where name = 'c1_cron_secret';
  if v_id is null then perform vault.create_secret(v_secret, 'c1_cron_secret'); else perform vault.update_secret(v_id, v_secret); end if;
end $$;

select cron.unschedule('c1report-ingest') where exists (select 1 from cron.job where jobname = 'c1report-ingest');

-- x-region: 서울 리전에서 실행해, 비즈메카 '접속 허용 국가'를 대한민국으로 둬도 IMAP 접속이 되게 합니다.
select cron.schedule('c1report-ingest', '*/5 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'c1_project_url') || '/functions/v1/c1report/ingest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-region', 'ap-northeast-2',
      'x-c1-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'c1_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 140000
  );
$job$);
