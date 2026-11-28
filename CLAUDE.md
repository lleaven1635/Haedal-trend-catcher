# 늙크크 방지 시스템

동아리 해커톤(주제 Ctrl+Z: 되돌리고 싶은 실수를 막는 서비스) 프로젝트.
유행에 뒤처진 사람이 "끝난 유행을 꺼내 민망해지는 실수"를 하지 않도록, **최근 음식·음악 유행**과 그 단계를 보여주는 웹사이트.

- 팀: 4명 / 기간: 약 2주 (수업 병행)
- 핵심: 최근 트렌드 감지 (YouTube). 네이버는 여유 있을 때 붙이는 보강
- 크롤링 없음. 공식 API만 사용 (인스타·X 크롤링 금지: 약관 위반·차단 위험)

## 기술 스택 (팀 합의로 변경 가능)

- 웹: Next.js (화면 + API 라우트), Vercel 배포
- DB: Supabase (Postgres)
- 수집기: Python, GitHub Actions로 하루 1회 실행
- LLM: 이름 추출, 한 줄 설명 초안
- API 키는 코드에 넣지 않음. 로컬은 `.env`, 배포는 GitHub Secrets / Vercel 환경 변수

## 폴더 구조

```
Haedal/
├─ CLAUDE.md                  # 프로젝트 전체 기준 (이 파일)
├─ db/schema.sql              # DB 정의 원본 (테이블·인덱스·view·함수·RLS)
├─ collector/                 # 하루 1회 배치 (Python)
│  ├─ main.py                 # 진입점: youtube → extract → judge → describe
│  ├─ db.py                   # Supabase 클라이언트 (service role 키)
│  ├─ youtube.py              # 영상 검색·상세 조회·저장
│  ├─ extract.py              # LLM으로 음식·노래 이름 추출 + 동의어 대조
│  ├─ judge.py                # 단계 판정
│  ├─ describe.py             # 한 줄 설명 LLM 초안
│  ├─ merge.py                # 비슷한 이름 항목 합치기 (LLM 판정, 손으로 실행)
│  └─ requirements.txt
├─ web/                       # Next.js (웹 팀이 구성)
│  └─ README.md               # 웹이 읽을 곳, 화면별 쿼리, 키 사용 규칙
├─ .github/workflows/collect.yml
└─ .env.example               # 수집기용 환경 변수 목록
```

문서는 세 군데만 둔다: 전체 기준은 이 파일, DB 정의는 `db/schema.sql`, 웹 데이터 약속은 `web/README.md`. 같은 내용을 두 군데 쓰지 않는다.

## 화면

각 항목을 DB 어디서 가져오는지는 `web/README.md`.

### 홈
- 이번 주 가장 뜨는 유행 1개: 이름, 카테고리, 단계, 한 줄 설명, 대표 이미지
  - `stages.is_featured = true`인 항목 우선, 없으면 `rising` 중 `growth_rate` 최대
- 끝물 경보: 식는 중인 유행 3~5개 (이름, 단계)
  - 표시 단계가 `cooling`인 항목

### 음식·음악 유행 목록
- 이름, 카테고리, 단계, 대표 이미지, 최근 언급 영상 수
- 카테고리 필터 (food / music)
- 기간 선택 기능: 선택 기간 안에 게시된 언급 영상 수로 집계·정렬

### 유행 상세
- 이름, 카테고리, 단계, 한 줄 설명, 대표 이미지
- 날짜별 언급 영상 수 그래프 (영상 게시일 기준)
- 관련 영상 3개: 제목, 썸네일, 링크 (조회수순)

### 관리 화면 (팀 내부용)
- 단계 수동 덮어쓰기 (뜨는 중 / 한창 / 식는 중) + 이유
- 엉뚱한 항목 숨기기 (`rejected`)
- 홈 대표 고정 (`is_featured`)
- 한 줄 설명·대표 이미지 수정
- `needs_review = true` 항목 목록

## DB 구조

정의 원본은 `db/schema.sql` (Supabase SQL Editor에 붙여 넣어 적용). 컬럼은 그 파일을 본다.

```
aliases ──┐
          ▼
        items ◀── item_videos ──▶ videos
          ▲
stages ───┘
```

| 이름 | 종류 | 한 줄 = / 하는 일 |
|---|---|---|
| `items` | 테이블 | 유행 하나. 이름, 카테고리(food/music), 설명, 대표 이미지, 상태(candidate/approved/rejected) |
| `aliases` | 테이블 | 같은 유행의 다른 이름 하나 (두쫀쿠 / 두바이 쫀득쿠키) |
| `videos` | 테이블 | YouTube 영상 하나. 채널, 게시일, 조회수, 태그 |
| `extractions` | 테이블 | 이름 추출을 끝낸 영상. 여기 없는 영상만 LLM에 보냄 |
| `item_videos` | 테이블 | "이 영상이 이 유행을 언급함" |
| `stages` | 테이블 | 유행 하나의 현재 단계. 자동값, 덮어쓴 값+이유, growth_rate, 대표 고정, 검토 필요 |
| `naver_trends` | 테이블 | (선택) 유행 하나의 하루치 네이버 검색량 |
| `item_display` | view | 승인되고 단계가 정해진(pending 아님) 항목 + 화면 단계 + 대표 이미지 (웹이 읽는 곳) |
| `item_counts` | 함수 | 기간 안 언급 영상 수 (목록) |
| `item_daily_counts` | 함수 | 날짜별 언급 영상 수 (상세 그래프) |

원칙:
- **언급 영상 수는 저장하지 않고 센다.** 매일 최근 1~2주를 검색하므로 같은 영상이 반복 수집됨. `item_videos` + `videos.published_at`으로 날짜별·기간별 집계 → 중복 없음
- 화면에 보이는 단계 = `coalesce(override_stage, auto_stage, 'pending')`. `stages` 행이 없어도 pending
- 대표 이미지 = `items.image_url`, 없으면 조회수가 가장 높은 연결 영상 썸네일
- 웹에는 `status = 'approved'`이고 단계가 `pending`이 아닌 항목만 보임 (view + RLS). pending은 검토 화면에서만 보고 단계를 정함
- 영상 정보는 upsert (같은 video_id면 `view_count`, `fetched_at`만 갱신)
- 음악 항목 이름은 `곡 이름 - 가수` (예: `Inside Out - RESCENE`). 한글 표기는 별칭으로
- 날짜는 한국 시간(`Asia/Seoul`) 기준으로 묶음. 주는 한국 시간 어제 기준 최근 7일 단위(최근 7일 vs 그 전 7일)
- 기간 선택은 최근 7일(기본) / 14일 / 30일. 최근 8주는 처음에 한 번 `publishedBefore` 기간 검색으로 채워 둠 (완료, 이후는 매일 수집으로 쌓임)
- 권한: anon 키는 읽기만 (RLS). 수집기·관리 화면은 service role 키, 서버에서만 사용

## 수집 파이프라인 (하루 1회)

1. **검색** `search.list`
   - 검색어 10~15개: "먹방", "디저트 신상", "편의점 신상", "요즘 유행 음식" 등
   - `type=video`, `regionCode=KR`, `relevanceLanguage=ko`, `publishedAfter=최근 14일`, `order=viewCount`, `maxResults=50`
   - Shorts 필터는 없음 → `videoDuration=short`(4분 미만)로 근사
   - 음악: `videos.list` + `chart=mostPopular`, `regionCode=KR`, `videoCategoryId=10`
2. **상세 조회** `videos.list` (`part=snippet,statistics`, ID 50개씩)
   - 태그·조회수는 검색 결과에 없어서 필요
3. **이름 추출** LLM에 제목·태그 전달 → 음식·노래 이름 추출
   - 기존 `items.name`, `aliases.alias`와 대조해서 같은 것이면 기존 항목에 연결
   - 새 이름은 `status='approved'`로 바로 저장 (사람 승인 없음). 엉뚱한 이름은 관리 화면에서 `rejected`로 숨김
   - 제목에 "광고", "협찬", "유료광고" 포함 시 제외
4. **단계 판정** (`judge.py`)
5. **설명 초안** 설명이 비어 있는 승인 항목에 LLM으로 한 줄 설명 생성 → 사람 검수

### YouTube API 한도

- `search.list`: 하루 약 100회 (별도 한도). 결과 페이지 넘길 때마다 1회씩 차감
- 나머지 호출 합계 하루 10,000단위. `videos.list`는 1단위
- 과거 시점의 조회수·검색량 추이는 제공 안 됨 (현재 누적값만). 그래서 추이는 게시일 기준 영상 수로 계산

## 단계 판정 규칙

판정 기준은 **언급 채널 수** (영상 수가 아님: 한 유튜버가 여러 개 올린 걸 유행으로 착각하지 않기 위해).

| 단계 | 의미 | 기준 (주별 언급 채널 수, 수치는 `judge.py` 상단 상수) |
|---|---|---|
| rising 🌱 | 뜨는 중 | 이번 주 2채널 이상, 지난주보다 많고 최근 4주 중 최고 |
| hot 🔥 | 한창 | 최근 2주 합 4채널 이상 |
| cooling 🍂 | 식는 중 (끝물 경보) | 최근 5주 최고값이 3채널 이상인데 이번 주가 그 절반 이하, 또는 2주 연속 감소 |
| pending | 판단 보류 | 8주 합 3채널 미만, 어느 주도 2채널 미만, 또는 위 어디에도 안 맞음 |

판정 순서는 rising → cooling → hot (앞에서 걸리면 끝).

- `growth_rate` = (이번 주 채널 수 − 지난주 채널 수) / max(지난주, 1)
- 최소 언급 채널 수 기준 미달이면 후보에서 제외 또는 pending

### 예외 처리

| 유형 | 처리 |
|---|---|
| 같은 것 다른 이름 | `aliases`로 묶기 |
| 다른 것 같은 이름 | 카테고리 확인, 검색어에 수식어 붙이기, 관리 화면에서 확인 |
| 늘 인기 (치킨·라면) | `is_evergreen` → 자기 평소 수준 대비 급증일 때만 rising |
| 계절 반복 | `is_seasonal` 표시, 필요 시 수동 덮어쓰기 |
| 한 채널·광고발 | 최소 채널 수 기준, 광고 키워드 제외 |
| 1~2주 급등 후 급락 (이슈성) | `needs_review = true` |
| 데이터 부족 | `pending` |

자동으로 다 처리하려 하지 말 것. 애매하면 `needs_review = true`로 올리고 사람이 덮어쓴다.

## (선택) 네이버 검색어 트렌드

용도: "이미 대중화됐는가" 판단 보강, 상세 그래프에 선 하나 추가.

- 2026-07-31부터 개발자센터 신규 발급 종료 → **네이버 클라우드 플랫폼 NAVER API HUB**에서 발급
  - 가입 시 결제 카드 등록이 필요하다는 후기 있음. 현재 한시적 무료
  - 콘솔 → Application Services → NAVER API HUB → 이용 신청 → Application 등록 (Data Lab 검색어 트렌드) → 인증 정보에서 Client ID/Secret
  - 콘솔의 한도 및 알림에서 상한 설정
- `POST https://naverapihub.apigw.ntruss.com/search-trend/v1/search`
- 헤더: `X-NCP-APIGW-API-KEY-ID`, `X-NCP-APIGW-API-KEY`, `Content-Type: application/json`
  - 예전 예제 코드의 `openapi.naver.com/v1/datalab/search`, `X-Naver-Client-Id/Secret`은 신규 키로 안 됨
- 본문: `startDate`, `endDate` (yyyy-mm-dd, 2016-01-01 이후), `timeUnit` (date/week/month), `keywordGroups` (최대 5개, 그룹당 키워드 최대 20개)
- 응답: `results[].data[].period`, `results[].data[].ratio`
- 한도: 월 50,000건, 키당 50 RPS. 초과 시 과금이 아니라 차단
- 팀원 중 7월 30일 이전 개발자센터 데이터랩 키가 있으면 2027-06-30까지 예전 방식으로 사용 가능

## 개발 순서

### 전체 흐름

| 단계 | 할 일 | 체크포인트 |
|---|---|---|
| 1. 준비 | 스키마 합의, 저장소·키 준비, 시드 데이터 | 시드 데이터가 DB에 들어감 |
| 2. 병렬 개발 | 웹과 데이터 따로 진행 | 수집기가 실제 데이터를 넣고, 웹 3개 화면이 시드 데이터로 동작 |
| 3. 연결·보강 | 실제 데이터 연결, 판정 기준 조정, 추가 기능 | 배포된 사이트에서 실제 데이터로 전 화면 동작 |
| 4. 마무리 | 새 기능 금지, 시연 데이터 고정(`override_stage`, `is_featured`), 발표 준비 | 시연 리허설 |

### DB·데이터 쪽 (2명)

1. **스키마 적용**: `db/schema.sql`을 Supabase에 적용, `seed.json` 10~20개 입력 (영상도 몇 개씩 연결). 웹이 바로 쓸 수 있게 가장 먼저 (완료. 실제 데이터가 쌓여 시드 파일·데이터는 삭제함)
2. **LLM 이름 추출 품질 확인**: 수집기보다 먼저, 영상 제목 몇십 개를 손으로 모아 추출이 잘 되는지 확인
3. **YouTube 수집기**: 검색 → 상세 조회 → `videos` 저장. 손으로 한 번 실행해서 확인
4. **추출 연결**: 수집한 영상에서 이름 추출 → `items` + `item_videos` 저장, 동의어 대조
5. **단계 판정**: 채널 수 집계, `growth_rate`, `pending` 처리 → `stages` 저장
6. **자동 실행**: GitHub Actions로 하루 1회, 키는 Secrets에
7. **한 줄 설명 초안**
8. **판정 기준 조정**: 실제 데이터 보면서 기준 수치 조정, 예외 처리
9. **(여유 있으면) 네이버**

#### 데이터 쪽 분업

숫자 쪽(A)과 LLM 쪽(B)으로 나눈다. 둘 다 시드 데이터(영상·연결)로 바로 시작할 수 있어 서로 기다리지 않는다.

| | A: 수집·판정 | B: 추출·설명 |
|---|---|---|
| 맡는 파일 (혼자만 수정) | `youtube.py`, `judge.py`, `main.py`, `.github/workflows/collect.yml` | `extract.py`, `describe.py`, `merge.py`, `llm.py`, `collector/prompts/` |
| 쓰는 테이블 | `videos`(태그 포함), `stages` | `items`, `aliases`, `item_videos`, `extractions`, `items.description` |
| 키 | YouTube API 키 | LLM API 키 |
| 순서 | ① `youtube.py` 검색·상세 조회·upsert, 손으로 실행 ② 최근 8주 채우기 (완료) ③ `judge.py` (시드로 개발) ④ `main.py` + Actions 자동 실행 ⑤ (선택) 네이버 | ① LLM 정하기 + 실제 영상 제목 30~50개로 추출 품질 확인 ② `extract.py` 이름 추출·별칭 대조·광고 제외 ③ `describe.py` |
| 브랜치 (모듈마다 하나) | `feat/collector-youtube`, `feat/collector-judge`, `feat/collector-main` | `feat/collector-extract`, `feat/collector-describe` |

약속:
- 모든 모듈은 `run(db)` 함수 하나를 공개한다 (`db` = `collector/db.py`의 `get_client()`). `main.py`(A)는 `youtube.run → extract.run → judge.run → describe.run` 순서로 부르기만 한다
- 공용 파일(`db.py`, `requirements.txt`, `.env.example`)은 한 줄 추가 정도만, 고치면 상대에게 알린다
- 함께 할 일: 판정 기준 조정(8단계)
- 테이블 단위로 나뉜다: A는 `videos`·`stages`만, B는 위 B 테이블만 쓴다 (서로 읽기는 OK)
- A는 상세 조회 때 `snippet.tags`를 `videos.tags`에 저장한다 (음악 가수 정보가 태그에만 있음)

### 웹 쪽 (2명)

1. **프로젝트 세팅**: Next.js 생성, Supabase 연결, Vercel 배포까지 (빈 페이지라도 먼저 배포)
2. **공통 컴포넌트**: 레이아웃, 단계 배지, 유행 카드
3. **화면 3개를 나눠서**
   - C: 홈 → 목록 (카테고리 필터 → 기간 선택)
   - D: 상세 (기본 정보 → 관련 영상 → 날짜별 그래프)
4. **집계 연결**: 기간별·날짜별 영상 수는 DB 함수(`item_counts`, `item_daily_counts`) 호출
5. **관리 화면**: 단계 덮어쓰기, 항목 숨기기, 대표 고정, 설명·이미지 수정
6. **실제 데이터 연결**: 시드 대신 수집 데이터로 확인, 빈 값·이상한 값 처리
7. **추가 기능 하나**: 대화 치트시트 또는 진단 퀴즈
8. **디자인 다듬기**

### 서로 기다리는 지점

- 웹은 준비 단계의 시드 데이터만 있으면 병렬 개발 내내 데이터 쪽을 기다리지 않음
- 새 항목은 자동으로 웹에 보이므로 관리 화면이 없어도 데이터는 흐름. 단계 덮어쓰기·숨기기는 그동안 Supabase 대시보드에서 직접 수정
- 병렬 개발 체크포인트가 밀리면 추가 기능을 빼고, 그래도 밀리면 네이버를 뺌

### 작업 규칙

- Claude Code에는 한 번에 다 시키지 말고 단계별로. 큰 작업은 계획부터 확인
- 각자 맡은 파트만, 브랜치에서 작업 후 PR로 합치기
- 스키마를 바꿔야 하면 혼자 고치지 말고 팀에 먼저 알리고, `db/schema.sql`과 이 파일의 "DB 구조"를 같이 수정 (웹이 쓰는 view·함수가 바뀌면 `web/README.md`도)
- `.env`는 `.gitignore`에 포함

## 작업량 추정

| 구분 | 인시 | 줄 수 |
|---|---|---|
| 데이터 (DB, 수집, 추출, 판정, 설명, 관리 화면) | 18~28 | 810~1,290 |
| 웹 (공통, 홈, 목록, 상세, 집계 쿼리) | 12~20 | 750~1,230 |
| 연결·테스트·배포 | 3~5 | - |
| (선택) 네이버 | 3~4 | 100~150 |
| **합계 (네이버 제외)** | **33~53** | **1,500~2,500** |

2주 4인 가용 시간 약 60~85인시 → 15~30인시 여유.

## 후순위 (기획서 원안, 이번 범위 밖)

대화 치트시트, 늙크크 진단 퀴즈, 짤 해석기, 주간 리포트, 북마크, YouTube 재생목록 연동(OAuth), 게시판, 추억 단계·과거 유행 판정.
