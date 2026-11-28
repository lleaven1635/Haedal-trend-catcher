# 웹 (Next.js)

웹 팀이 화면을 만들 때 필요한 데이터 약속입니다. 화면 요구사항 원본은 [README.md](../README.md)의 "주요 기능", DB 정의 원본은 [db/schema.sql](../db/schema.sql)입니다.
프로젝트 구조, 스타일 도구, 컴포넌트 나누기는 웹 팀이 정합니다.

## 연결

웹은 SQL을 직접 보내지 않고, Supabase가 테이블·view·함수마다 자동으로 만드는 **REST API**에 HTTPS로 요청합니다. 별도 백엔드 서버는 없습니다. 요청은 `@supabase/supabase-js`가 만들어 줍니다.

```
[읽기] 홈·목록·상세
브라우저 / Next.js 서버
   └─ supabase-js (anon 키) ──HTTPS──▶ Supabase REST API ──▶ Postgres
                                         (RLS: 승인된 항목만 통과)

[쓰기] 관리 화면
브라우저 ──▶ Next.js API 라우트 (ADMIN_PASSWORD 확인)
                └─ supabase-js (service role 키) ──HTTPS──▶ Supabase REST API ──▶ Postgres
                                                              (RLS 무시)
```

supabase-js 호출은 아래 HTTP 요청으로 바뀌고, 응답은 JSON 배열입니다.

```
supabase.from("item_display").select("*").eq("category", "food")
→ GET  https://<프로젝트>.supabase.co/rest/v1/item_display?select=*&category=eq.food

supabase.rpc("item_counts", { p_from: "2026-11-14", p_to: "2026-11-20" })
→ POST https://<프로젝트>.supabase.co/rest/v1/rpc/item_counts   {"p_from":"2026-11-14","p_to":"2026-11-20"}

헤더: apikey: <anon 키>
```

수집기도 같은 API를 Python `supabase` 라이브러리로 씁니다 (service role 키). 웹·관리 화면·수집기는 같은 API를 쓰고 키만 다릅니다.

| 용도 | 키 | 어디서 |
|---|---|---|
| 홈·목록·상세 (읽기) | anon 키 | 브라우저·서버 어디서나. 승인된 항목만 읽힘 (RLS) |
| 관리 화면 (쓰기) | service role 키 | **서버(API 라우트, 서버 액션)에서만.** 브라우저로 보내면 누구나 DB를 고칠 수 있음 |

환경 변수 (로컬은 `web/.env.example`을 `web/.env.local`로 복사해서 채움, 배포는 Vercel 환경 변수. `.env.local`은 커밋하지 않음):

```
NEXT_PUBLIC_SUPABASE_URL=      # https://xxxx.supabase.co 까지만. 끝에 /rest/v1 붙이지 말 것
NEXT_PUBLIC_SUPABASE_ANON_KEY= # publishable 키 (sb_publishable_...)
SUPABASE_SERVICE_ROLE_KEY=     # secret 키 (sb_secret_...). NEXT_PUBLIC_ 붙이지 말 것
ADMIN_PASSWORD=                # 관리 화면 잠금
```

- URL은 대시보드의 **Project URL**을 씁니다. RESTful endpoint(`.../rest/v1/`)를 넣으면 라이브러리가 `/rest/v1`을 한 번 더 붙여서 `PGRST125 Invalid path` 에러가 납니다.
- 키 이름은 Supabase 예전 이름(anon, service role)을 따랐습니다. 새 대시보드의 publishable 키가 anon, secret 키가 service role입니다.

## 읽을 곳

### `item_display` (view): 화면에 보여줄 유행 목록

승인되고 단계가 `rising`/`hot`/`cooling`인 항목만 들어 있고(`pending`은 빠짐), 화면 단계와 대표 이미지가 이미 계산되어 있습니다. 웹에서 단계·이미지를 따로 계산하지 않습니다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | int | |
| `name` | text | |
| `category` | text | `food` / `music` |
| `description` | text \| null | 한 줄 설명. 비어 있을 수 있음 |
| `image_url` | text \| null | 대표 이미지. 없으면 대표 영상 썸네일, 영상도 없으면 null |
| `stage` | text | `rising` / `hot` / `cooling` (`pending`은 view에서 빠짐) |
| `growth_rate` | real \| null | 지난주 대비 증가율 |
| `is_featured` | boolean | 홈 대표 고정 |
| `is_evergreen`, `is_seasonal` | boolean | 늘 인기 / 계절 반복 표시용 |

### `item_counts(p_from, p_to)` (함수): 기간 안 언급 영상 수

목록 화면용입니다. 날짜는 `YYYY-MM-DD`(한국 시간)이며 양 끝 날짜를 포함합니다. 영상이 0개인 항목도 0으로 나옵니다.
돌려주는 값: `{ item_id, video_count }[]`, 영상 수 많은 순.

### `item_daily_counts(p_item_id, p_from, p_to)` (함수): 날짜별 언급 영상 수

상세 그래프용입니다. 영상이 없는 날도 0으로 채워서 기간의 모든 날짜가 나옵니다.
돌려주는 값: `{ day, video_count }[]`, 날짜순.

### `videos` + `item_videos` (테이블): 관련 영상

링크는 `https://www.youtube.com/watch?v={video_id}`.

## 화면별로 가져오는 방법

| 화면 | 방법 |
|---|---|
| 홈: 이번 주 대표 유행 | `item_display`에서 `is_featured = true` 1개. 없으면 `stage = 'rising'` 중 `growth_rate` 큰 순 1개 |
| 홈: 끝물 경보 | `item_display`에서 `stage = 'cooling'` 최대 5개 |
| 목록 | `item_display` + `item_counts`를 `id = item_id`로 합치기. 카테고리 필터, 기간은 최근 7일(기본) / 14일 / 30일 |
| 상세: 기본 정보 | `item_display`에서 `id`로 1개 |
| 상세: 그래프 | `item_daily_counts` |
| 상세: 관련 영상 3개 | `item_videos`에서 `item_id`로 거르고 `videos`를 붙여 `view_count` 큰 순 3개 |

예시 (`@supabase/supabase-js`):

```ts
// 목록
const { data: items } = await supabase.from("item_display").select("*").eq("category", "food");
const { data: counts } = await supabase.rpc("item_counts", { p_from: "2026-11-14", p_to: "2026-11-20" });

// 상세 그래프
const { data: daily } = await supabase.rpc("item_daily_counts", { p_item_id: 1, p_from: "2026-10-22", p_to: "2026-11-20" });

// 상세 관련 영상
const { data: videos } = await supabase
  .from("videos")
  .select("video_id, title, thumbnail_url, view_count, item_videos!inner(item_id)")
  .eq("item_videos.item_id", 1)
  .order("view_count", { ascending: false })
  .limit(3);
```

## 관리 화면이 쓰는 곳 (service role 키)

| 기능 | 테이블·컬럼 |
|---|---|
| 단계 덮어쓰기 + 이유 | `stages.override_stage` = `rising` / `hot` / `cooling`, `override_reason`. 덮어쓰기 해제는 `override_stage = null` |
| 항목 숨기기 | `items.status = 'rejected'` (다시 보이기는 `approved`). 수집기가 새 항목을 `approved`로 바로 넣으므로 승인 단계는 없음 |
| 홈 대표 고정 | `stages.is_featured` (한 번에 1개만 true로 유지) |
| 설명·대표 이미지 수정 | `items.description`, `items.image_url` |
| 검토 필요 목록 | `stages.needs_review = true` |

`stages` 행이 아직 없는 항목에 덮어쓰기·대표 고정을 하려면 update가 아니라 upsert로 행을 만들어야 합니다.

관리 화면 쓰기 예시 (API 라우트, 서버에서만 실행):

```ts
// app/api/admin/stage/route.ts
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  if (req.headers.get("x-admin-password") !== process.env.ADMIN_PASSWORD) {
    return new Response("unauthorized", { status: 401 });
  }
  const { id, stage } = await req.json(); // stage: rising | hot | cooling | null(해제)
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  await admin.from("stages").upsert({ item_id: id, override_stage: stage }, { onConflict: "item_id" });
  return Response.json({ ok: true });
}
```

## 주의

- 단계 값은 영어로 저장됩니다. 화면 표시 이름(뜨는 중, 한창, 식는 중, 판단 보류)은 웹에서 붙입니다.
- `description`, `image_url`은 null일 수 있으니 빈 값 처리가 필요합니다.
- 기간 계산은 한국 시간 기준 날짜로 넘깁니다. `new Date().toISOString()`은 UTC라 하루 밀릴 수 있습니다.

## 남은 질문

- 기간 선택에 "직접 날짜 고르기"도 넣을지
- 끝물 경보가 0개일 때 홈에 무엇을 보여줄지
