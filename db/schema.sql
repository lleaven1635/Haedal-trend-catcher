-- 늙크크 방지 시스템 DB 스키마 (Supabase / Postgres)
-- Supabase 대시보드 → SQL Editor에 전체를 붙여 넣고 Run
-- 설계 원칙은 README.md "데이터베이스", 웹 사용법은 web/README.md
-- 바꾸려면 팀에 먼저 알리고 README.md "데이터베이스"와 이 파일을 같이 고칠 것


-- ───────────── 테이블 ─────────────

create table items (                             -- 유행 하나 (음식 또는 노래)
  id            serial primary key,
  name          text not null unique,
  category      text not null check (category in ('food', 'music')),
  description   text,                            -- 한 줄 설명
  image_url     text,                            -- 비우면 대표 영상 썸네일 사용
  is_evergreen  boolean not null default false,  -- 치킨·라면처럼 늘 인기
  is_seasonal   boolean not null default false,  -- 붕어빵·빙수처럼 계절 반복
  status        text not null default 'candidate'
                check (status in ('candidate', 'approved', 'rejected')),
  created_at    timestamptz not null default now()
);

create table aliases (                           -- 같은 것 다른 이름 (두쫀쿠 / 두바이 쫀득쿠키)
  item_id int  not null references items(id) on delete cascade,
  alias   text primary key
);

create table videos (                            -- YouTube 영상 하나
  video_id      text primary key,                -- 링크 = https://www.youtube.com/watch?v={video_id}
  title         text,
  thumbnail_url text,
  channel_id    text,
  channel_title text,
  published_at  timestamptz,
  view_count    bigint,
  tags          text[],                          -- snippet.tags (이름 추출용, 음악 가수 정보가 여기 있음)
  fetched_at    timestamptz not null default now()
);

create table extractions (                       -- 이름 추출을 끝낸 영상. 여기 없는 영상만 LLM에 보냄
  video_id     text primary key references videos(video_id) on delete cascade,
  extracted_at timestamptz not null default now()
);

create table item_videos (                       -- 어떤 영상이 어떤 유행을 언급했나
  item_id  int  references items(id) on delete cascade,
  video_id text references videos(video_id) on delete cascade,
  primary key (item_id, video_id)
);

-- 유행 하나의 현재 단계. 화면 단계 = coalesce(override_stage, auto_stage, 'pending')
create table stages (
  item_id         int primary key references items(id) on delete cascade,
  auto_stage      text check (auto_stage     in ('rising', 'hot', 'cooling', 'pending')),  -- judge.py가 매일 판정
  override_stage  text check (override_stage in ('rising', 'hot', 'cooling', 'pending')),  -- 사람이 덮어쓴 단계
  override_reason text,
  growth_rate     real,
  is_featured     boolean not null default false,  -- 홈 대표로 고정
  needs_review    boolean not null default false,  -- 사람 확인 필요 (이슈성 급락 등)
  updated_at      timestamptz not null default now()
);

create table naver_trends (                      -- (미사용) 네이버 하루치 검색량. 연동을 빼서 비어 있음
  item_id int  references items(id) on delete cascade,
  date    date not null,
  ratio   real,                                  -- 기간 내 최고점 100 기준 상대값
  primary key (item_id, date)
);


-- ───────────── 인덱스 ─────────────

create index on videos (published_at);           -- 기간별·날짜별 집계
create index on item_videos (video_id);          -- 영상 → 유행 조회
create index on aliases (item_id);
create index on items (status);


-- ───────────── 웹이 쓰는 view / 함수 ─────────────

-- 승인된 항목 + 화면 단계 + 대표 이미지. 단계가 pending인 항목은 빼고 rising/hot/cooling만 (pending은 검토 화면에서만 봄)
create view item_display with (security_invoker = true) as
select
  i.id,
  i.name,
  i.category,
  i.description,
  coalesce(
    i.image_url,
    (select v.thumbnail_url
       from item_videos iv join videos v on v.video_id = iv.video_id
      where iv.item_id = i.id
      order by v.view_count desc nulls last
      limit 1)
  ) as image_url,
  coalesce(s.override_stage, s.auto_stage, 'pending') as stage,
  s.growth_rate,
  coalesce(s.is_featured, false) as is_featured,
  i.is_evergreen,
  i.is_seasonal
from items i
left join stages s on s.item_id = i.id
where i.status = 'approved'
  and coalesce(s.override_stage, s.auto_stage, 'pending') <> 'pending';

-- 기간 안 언급 영상 수 (목록 화면). 웹: supabase.rpc('item_counts', { p_from, p_to })
create function item_counts(p_from date, p_to date)
returns table (item_id int, video_count bigint)
language sql stable security invoker as $$
  select d.id, count(v.video_id)
  from item_display d
  left join item_videos iv on iv.item_id = d.id
  left join videos v
         on v.video_id = iv.video_id
        and v.published_at >= p_from::timestamp at time zone 'Asia/Seoul'
        and v.published_at <  (p_to + 1)::timestamp at time zone 'Asia/Seoul'
  group by d.id
  order by 2 desc;
$$;

-- 날짜별 언급 영상 수 (상세 그래프). 영상 없는 날은 0
create function item_daily_counts(p_item_id int, p_from date, p_to date)
returns table (day date, video_count bigint)
language sql stable security invoker as $$
  with counts as (
    select (v.published_at at time zone 'Asia/Seoul')::date as day, count(*) as c
    from item_videos iv
    join videos v on v.video_id = iv.video_id
    where iv.item_id = p_item_id
      and v.published_at >= p_from::timestamp at time zone 'Asia/Seoul'
      and v.published_at <  (p_to + 1)::timestamp at time zone 'Asia/Seoul'
    group by 1
  )
  select g::date, coalesce(c.c, 0)
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  left join counts c on c.day = g::date
  order by 1;
$$;


-- ───────────── 권한 (RLS) ─────────────
-- 정책 없는 테이블(aliases, extractions)은 anon이 못 읽음. service role 키는 RLS 무시

alter table items        enable row level security;
alter table aliases      enable row level security;
alter table videos       enable row level security;
alter table item_videos  enable row level security;
alter table stages       enable row level security;
alter table naver_trends enable row level security;
alter table extractions  enable row level security;

create policy "read approved items" on items
  for select to anon, authenticated using (status = 'approved');

create policy "read videos" on videos
  for select to anon, authenticated using (true);

create policy "read links of approved items" on item_videos
  for select to anon, authenticated
  using (exists (select 1 from items i where i.id = item_id and i.status = 'approved'));

create policy "read stages of approved items" on stages
  for select to anon, authenticated
  using (exists (select 1 from items i where i.id = item_id and i.status = 'approved'));

create policy "read naver of approved items" on naver_trends
  for select to anon, authenticated
  using (exists (select 1 from items i where i.id = item_id and i.status = 'approved'));


-- ───────────── API 권한 (GRANT) ─────────────
-- 새 Supabase 프로젝트는 SQL로 만든 테이블에 API 권한을 자동으로 안 줄 수 있음
-- 행 단위 제한은 위 RLS가 하고, 여기서는 테이블 단위 권한만 줌

grant usage on schema public to anon, authenticated, service_role;

-- 웹 (읽기만). aliases는 웹이 안 쓰므로 안 줌
grant select on items, videos, item_videos, stages, naver_trends, item_display
  to anon, authenticated;
grant execute on function item_counts(date, date), item_daily_counts(int, date, date)
  to anon, authenticated;

-- 수집기·관리 화면 (service role)
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
