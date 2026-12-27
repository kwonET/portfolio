-- 최근 방문 100건, 한국 시간 (Supabase 대시보드 > SQL Editor에서 실행)
select
  to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS') as "한국 시간",
  ip, country, city, timezone, path, referrer, user_agent
from public.visits
order by created_at desc
limit 100;

-- 일시정지에서 복구한 직후 한 번 실행: 30일 지난 기록 삭제
-- delete from public.visits where created_at < now() - interval '30 days';
