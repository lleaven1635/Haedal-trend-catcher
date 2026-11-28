# TrendCatcher: 늙크크 방지 시스템 🙅‍♂️

> 유행에 뒤처진 사람을 위해, 최근 음식·음악 유행과 그 진행 단계(뜨는 중 / 한창 / 식는 중)를 보여주는 웹사이트

**사이트: https://haedal-trend-catcher.vercel.app**

매일 YouTube 영상을 모아 유행 이름을 뽑고, **서로 다른 채널이 몇 곳이나 언급했는지**로 유행 단계를 판정합니다. 식어 가는 유행은 "끝물 경보"로 따로 알려 줘서, 이미 끝난 유행을 최신 유행처럼 꺼내는 실수(늙크크 moment)를 막습니다.

2026 하반기 해달 해커톤(주제 **Ctrl+Z**: 되돌리고 싶은 실수를 미리 막는 서비스) 3조 BeYOUNG 프로젝트입니다.

## 목차

- [기획 배경](#기획-배경)
- [주요 기능](#주요-기능)
- [시스템 구조](#시스템-구조)
- [유행 단계 판정](#유행-단계-판정)
- [데이터베이스](#데이터베이스)
- [폴더 구조](#폴더-구조)
- [직접 실행하기](#직접-실행하기)
- [기술 스택](#기술-스택)
- [트러블슈팅](#트러블슈팅)
- [한계와 향후 과제](#한계와-향후-과제)
- [팀](#팀)

## 기획 배경

**문제**
- 숏폼 중심으로 유행이 퍼지면서 몇 주 만에 뜨고 지는 일이 흔해졌습니다.
- 지금 무엇이 유행인지 알려면 여러 영상과 SNS를 직접 찾아봐야 합니다.
- 이름을 들어봤어도 지금 뜨는 중인지, 이미 지나간 유행인지 알기 어렵습니다. "한정선"이라는 말을 들어도 무엇인지 바로 알기 어렵습니다.

**목표**
- 음식·음악 두 분야의 최근 유행을 한곳에서 확인
- 각 유행이 뜨는 중 / 한창 / 식는 중 중 어디에 있는지 데이터로 판정
- 이름만 보고도 무엇인지 알 수 있도록 AI 한 줄 설명 제공

**기존 서비스와 다른 점**

| | 캐릿 | 빅카인즈 | TrendCatcher |
|---|---|---|---|
| 정보를 고르는 방식 | 에디터가 직접 선정 | 사용자가 키워드 검색 | 매일 YouTube 데이터에서 자동 감지 |
| 데이터 출처 | 취재·기사 | 뉴스 기사 | 유행이 가장 빨리 퍼지는 YouTube 숏폼·영상 |
| 유행 시점 판단 | 기사를 읽고 사용자가 판단 | 추이 그래프를 보고 사용자가 해석 | 뜨는 중 / 한창 / 식는 중으로 바로 판정 |
| 끝난 유행 알림 | 없음 | 없음 | 끝물 경보 |
| 이해를 돕는 정보 | 기사 본문 | 기사 원문 | AI 한 줄 설명 + 관련 영상 TOP 3 |

## 주요 기능

### 홈
- **이번 주 대표 유행 1개**: 이름, 카테고리, 단계, 한 줄 설명, 대표 이미지, 지난주 대비 언급 증가율
  - 팀이 대표로 고정한 항목(`is_featured`)이 우선, 없으면 "뜨는 중" 중 증가율이 가장 높은 항목
- **끝물 경보**: "식는 중"인 유행 최대 5개. 지금 꺼내면 늦었을 수 있는 유행을 미리 알려 줌

### 유행 목록
- 카테고리 필터 (전체 / 음식 / 음악)
- 기간 선택 (최근 7일 / 14일 / 30일): 선택한 기간에 올라온 언급 영상 수로 다시 집계
- 정렬 (영상 많은 순 / 이름순)
- 필터 조건을 주소(URL)에 담아 새로고침하거나 링크를 공유해도 같은 화면이 나옴

### 유행 상세
- 이름, 카테고리, 한 줄 설명, 대표 이미지
- 현재 단계와 의미, 지난주 대비 언급 채널 증가율
- 최근 14일 날짜별 언급 영상 수 그래프 (한국 시간 기준)
- 조회수 상위 관련 YouTube 영상 TOP 3 (제목, 썸네일, 링크)

## 시스템 구조

```
[YouTube Data API]
      │  매일 새벽 3시 (GitHub Actions)
      ▼
[Python 수집기]
  ① youtube.py   영상 검색·상세 조회 → 저장
  ② extract.py   Gemini로 유행 이름 추출 + 별칭 대조
  ③ judge.py     채널 수 기반 유행 단계 판정
  ④ describe.py  Gemini로 한 줄 설명 생성
      │
      ▼
[Supabase (PostgreSQL)]
  테이블 · view · 집계 함수 · RLS(읽기 권한 제한)
      │  REST API (읽기 전용 키)
      ▼
[Next.js 웹 (Vercel)]
  홈 · 유행 목록 · 유행 상세
      ▲
[사람의 검수]
  검토 화면(단계 지정 · 숨기기) · merge.py(중복 병합)
```

- **크롤링 없음**: 공식 YouTube Data API만 씁니다.
- **별도 백엔드 서버 없음**: 웹은 Supabase가 자동으로 만드는 REST API를 읽기 전용 키로 부릅니다. 단계와 대표 이미지는 DB view에서, 기간별·날짜별 언급 수는 DB 함수에서 계산합니다.
- **자동 판정 + 사람 검수**: 애매한 항목은 자동으로 다 처리하려 하지 않고 `needs_review`로 올려 사람이 확인합니다.

### 수집 파이프라인 (하루 1회)

1. **검색** (`search.list`): 최근 14일, 한국 지역·한국어, 조회수순, 검색어당 50개
   - 음식 검색어 12개 ("먹방", "디저트 신상", "편의점 신상" 등). Shorts 필터가 없어 `videoDuration=short`(4분 미만)로 근사
   - 음악 검색어 3개 ("노래 커버", "댄스 챌린지", "뮤비 리액션"). 공식 뮤비만으로는 곡마다 채널이 1곳이라 판정이 안 돼서, 다른 채널이 같은 곡을 다룬 영상을 모음
   - 인기 음악 차트 (`chart=mostPopular`, 음악 카테고리) 50개
2. **상세 조회** (`videos.list`): 태그·조회수는 검색 결과에 없어서 50개씩 다시 조회. 같은 영상이면 새 행을 만들지 않고 값만 갱신(upsert)
3. **이름 추출**: 아직 처리하지 않은 영상의 제목·태그를 Gemini에 보내 음식·노래 이름을 뽑음
   - 제목에 "광고", "협찬", "유료광고"가 있으면 제외
   - 기존 이름·별칭과 띄어쓰기·대소문자 무시하고 대조해 같으면 기존 항목에 연결
   - 음악 이름은 `곡 이름 - 가수` 형식 (예: `Inside Out - RESCENE`)
4. **단계 판정**: 아래 [유행 단계 판정](#유행-단계-판정)
5. **설명 초안**: 설명이 빈 항목에 Gemini로 한 줄 설명 생성 → 사람이 검수

YouTube API는 과거 시점의 조회수 추이를 주지 않아서(현재 누적값만), 추이는 **영상 게시일 기준 영상·채널 수**로 계산합니다.

## 유행 단계 판정

판정 기준은 **언급 채널 수**입니다. 한 유튜버가 같은 음식으로 영상을 여러 개 올린 걸 유행으로 착각하지 않기 위해서입니다. 주는 한국 시간 어제까지 7일 단위로 나누고, 최대 8주를 봅니다.

| 단계 | 의미 | 기준 (c0 = 최근 7일 채널 수, c1 = 그 전 7일, …) |
|---|---|---|
| rising 🌱 | 뜨는 중 | c0 ≥ 2, c0 > c1, 최근 4주 중 최고 |
| cooling 🍂 | 식는 중 (끝물 경보) | 최근 5주 최고값이 3 이상인데 c0가 그 절반 이하, 또는 2주 연속 감소 |
| hot 🔥 | 한창 | 최근 2주 합(c0 + c1) ≥ 4 |
| pending | 판단 보류 (웹에 안 보임) | 8주 합 3 미만, 어느 주도 2 미만, 또는 위 어디에도 안 맞음 |

- 판정 순서는 rising → cooling → hot (앞에서 걸리면 끝). 기준 숫자는 [collector/judge.py](collector/judge.py) 맨 위 상수
- 증가율 `growth_rate` = (c0 − c1) / max(c1, 1)
- 화면에 보이는 단계 = 사람이 지정한 단계(`override_stage`) → 없으면 자동 판정(`auto_stage`) → 없으면 pending

| 예외 | 처리 |
|---|---|
| 같은 것 다른 이름 (두쫀쿠 / 두바이 쫀득쿠키) | 별칭(`aliases`)으로 묶기, [merge.py](collector/merge.py)로 합치기 |
| 늘 인기 (치킨·라면) | `is_evergreen`: 자기 평소 수준의 1.5배 이상 급증할 때만 rising |
| 계절 반복 (붕어빵·빙수) | `is_seasonal`: 변동이 있으면 `needs_review` |
| 1~2주 급등 후 급락 (이슈성) | `needs_review` |
| 한 채널·광고발 | 최소 채널 수 기준, 광고 키워드 제외 |

## 데이터베이스

정의 원본은 [db/schema.sql](db/schema.sql)입니다 (테이블·인덱스·view·함수·RLS). 웹이 읽는 컬럼과 쿼리는 [web/README.md](web/README.md)에 있습니다.

```
aliases ──┐
          ▼
        items ◀── item_videos ──▶ videos ◀── extractions
          ▲
stages ───┘
```

| 이름 | 종류 | 역할 |
|---|---|---|
| `items` | 테이블 | 유행 하나. 이름, 카테고리(food/music), 설명, 대표 이미지, 상태(approved/rejected) |
| `aliases` | 테이블 | 같은 유행의 다른 이름 (두쫀쿠 → 두바이 쫀득쿠키) |
| `videos` | 테이블 | YouTube 영상 하나. 채널, 게시일, 조회수, 태그 |
| `item_videos` | 테이블 | "이 영상이 이 유행을 언급함" 연결 |
| `extractions` | 테이블 | 이름 추출을 마친 영상 (같은 영상을 LLM에 두 번 보내지 않음) |
| `stages` | 테이블 | 유행의 현재 단계, 증가율, 수동 지정 단계와 이유, 대표 고정, 검토 필요 |
| `naver_trends` | 테이블 | 네이버 검색량용으로 설계만 함 (사용 안 함) |
| `item_display` | view | 웹이 읽는 곳. 승인되고 단계가 정해진(pending 아님) 항목만 |
| `item_counts` | 함수 | 기간 안 언급 영상 수 (목록) |
| `item_daily_counts` | 함수 | 날짜별 언급 영상 수 (상세 그래프) |

**설계 원칙**
- **언급 영상 수는 저장하지 않고 셉니다.** 매일 최근 2주를 검색해 같은 영상이 반복 수집되므로, `item_videos`와 영상 게시일로 집계해 중복을 막습니다.
- 대표 이미지가 없으면 연결된 영상 중 조회수가 가장 높은 영상의 썸네일을 씁니다.
- 날짜는 모두 한국 시간(`Asia/Seoul`) 기준으로 묶습니다.

**보안**
- 웹은 읽기만 되는 공개 키(publishable / anon), 수집기는 서버에서만 쓰는 쓰기 키(secret / service role)를 씁니다.
- RLS로 웹에서는 승인된 항목과 그에 연결된 데이터만 읽을 수 있습니다.
- API 키는 코드에 넣지 않고 `.env`, `web/.env.local`, GitHub Secrets, Vercel 환경 변수로만 관리합니다. 저장소에는 키 이름만 적은 `.env.example`만 올립니다.

## 폴더 구조

```
├─ README.md
├─ .env.example ················ 수집기용 환경 변수 목록
├─ .github/workflows/collect.yml  매일 03:00 KST 수집 파이프라인 실행
├─ admin/
│  └─ review.py ··············· 검토 화면: 단계 지정·숨기기 (로컬 전용)
├─ db/
│  └─ schema.sql ·············· DB 정의 원본 (Supabase SQL Editor에 붙여 넣어 적용)
├─ collector/ ················· 하루 1회 배치 (Python)
│  ├─ main.py ················· 진입점: youtube → extract → judge → describe 순서로 run(db) 호출
│  ├─ db.py ··················· Supabase 연결 (모든 모듈이 공용)
│  ├─ llm.py ·················· Gemini 호출, JSON 응답, 실패 시 재시도
│  ├─ youtube.py ·············· ① 영상 검색·상세 조회 → videos
│  ├─ extract.py ·············· ② 이름 추출·별칭 대조 → items, aliases, item_videos, extractions
│  ├─ judge.py ················ ③ 주별 언급 채널 수로 단계 판정 → stages
│  ├─ describe.py ············· ④ 한 줄 설명 초안 → items.description
│  ├─ merge.py ················ 비슷한 이름 합치기 (손으로 실행)
│  ├─ prompts/ ················ LLM 지시문 (코드 수정 없이 문구로 결과 조정)
│  └─ requirements.txt
└─ web/ ······················· Next.js
   ├─ README.md ··············· 웹이 읽는 곳, 화면별 쿼리, 키 사용 규칙
   ├─ .env.example ············ 웹용 환경 변수 목록
   ├─ app/ ···················· 홈(page.tsx), 목록(trends/), 상세(trends/[id]/)
   ├─ components/ ············· 단계 배지, 유행 이미지, 영상 카드, 그래프
   └─ lib/ ···················· Supabase 클라이언트, 조회 함수, 한국 시간 날짜 계산
```

## 직접 실행하기

필요한 것: Python 3.9 이상, Node.js 20 이상, 그리고 아래 키

| 키 | 받는 곳 |
|---|---|
| Supabase URL, secret 키, publishable 키 | [Supabase](https://supabase.com) 프로젝트 → Project Settings → API |
| YouTube Data API v3 키 | Google Cloud Console → API 및 서비스 → 사용자 인증 정보 |
| Gemini API 키 | Google AI Studio |

### 1. DB 만들기

Supabase 대시보드 → SQL Editor에 [db/schema.sql](db/schema.sql) 전체를 붙여 넣고 Run

### 2. 수집기 실행

```bash
cp .env.example .env
```

`.env`에 Supabase URL·secret 키, YouTube 키, Gemini 키를 채운 뒤:

```bash
python3 -m pip install -r collector/requirements.txt
```

```bash
python3 -m collector.main
```

모듈 하나만 돌릴 수도 있습니다 (`python3 -m collector.youtube`, `collector.extract`, `collector.judge`, `collector.describe`). `extract`와 `describe`는 `--dry-run`으로 DB에 쓰지 않고 결과만 볼 수 있습니다.

> 처음 며칠은 데이터가 적어 대부분 pending(웹에 안 보임)입니다. 매일 수집이 쌓이면서 단계가 정해집니다.

### 3. 웹 실행

```bash
cd web && cp .env.example .env.local
```

`web/.env.local`에 Supabase URL과 publishable 키를 채운 뒤:

```bash
npm install && npm run dev
```

http://localhost:3000 에서 확인합니다. 빠르게 보려면 `npm run build && npm run start`로 프로덕션 모드로 실행합니다.

### 4. 매일 자동 수집 (GitHub Actions)

저장소 Settings → Secrets and variables → Actions에 아래를 등록하면 매일 03:00(KST)에 [collect.yml](.github/workflows/collect.yml)이 수집기를 실행합니다. Actions 탭에서 "Run workflow"로 바로 돌릴 수도 있습니다.

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY`, `LLM_API_KEY`, `LLM_MODEL`(선택)

### 5. 웹 배포 (Vercel)

1. Vercel에서 이 저장소를 Import
2. **Root Directory**를 `web`으로 지정 (Framework Preset이 Next.js로 바뀜)
3. Environment Variables에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` 두 개만 입력 (`web/.env.local` 내용을 붙여 넣어도 됨). secret 키는 넣지 않음
4. Deploy. 이후 main에 합쳐질 때마다 자동으로 다시 배포됨

매일 수집한 데이터는 다시 배포하지 않아도 최대 1분 안에 반영됩니다. Optional Integrations의 Supabase 연동은 필요 없습니다. 환경 변수를 바꾸면 `NEXT_PUBLIC_` 값은 빌드 때 들어가므로 Redeploy해야 합니다.

### 6. 사람의 검수

단계 지정과 숨기기는 [검토 화면](admin/review.py)에서 합니다. 수집기와 같은 `.env`를 씁니다.

```bash
python3 admin/review.py
```

http://127.0.0.1:8765 에서 항목을 하나씩 보며 키보드로 결정합니다. 검토 필요(`needs_review`) 항목과 단계를 아직 정하지 않은 항목이 먼저 나옵니다.

| 키 | 하는 일 | 바뀌는 곳 |
|---|---|---|
| `A` / `S` / `D` | 뜨는 중 / 한창 / 식는 중으로 지정 | `stages.override_stage` |
| `X` | 엉뚱한 항목 숨기기 (사이트에서 빠짐) | `items.status` → `rejected` |
| `Space` | 건너뛰기 (DB 안 바뀜) | |
| `Z` | 직전 결정 되돌리기 | |

> 쓰기 권한 키(service role)를 쓰므로 내 컴퓨터(127.0.0.1)에서만 열리고, 다른 사이트에서 온 요청은 거절합니다. 서버에 배포하지 마세요.

검토 화면에 없는 작업은 Supabase 대시보드 Table Editor에서 고칩니다.

| 하고 싶은 일 | 고칠 곳 |
|---|---|
| 홈 대표 고정 | `stages.is_featured` → `true` |
| 설명·이미지 수정 | `items.description`, `items.image_url` |

비슷한 이름으로 갈라진 항목은 [merge.py](collector/merge.py)로 합칩니다.

```bash
python3 -m collector.merge
```

`collector/merge_plan.json`에 합칠 묶음이 저장됩니다. 잘못 묶인 묶음을 파일에서 지운 뒤 적용합니다. 합친 항목은 되돌릴 수 없습니다.

```bash
python3 -m collector.merge --apply
```

## 기술 스택

| 구분 | 기술 |
|---|---|
| 프론트엔드 | Next.js 16 (App Router), React 19, TypeScript |
| 스타일 · 그래프 | Tailwind CSS 4 · Recharts |
| 데이터 수집·처리 | Python (requests, supabase-py) |
| 데이터 출처 | YouTube Data API v3 |
| LLM | Google Gemini API (구조화된 JSON 응답) |
| 데이터베이스 | Supabase (PostgreSQL, RLS) |
| 자동화 · 배포 | GitHub Actions (매일 1회) · Vercel |

## 트러블슈팅

| 문제 | 해결 |
|---|---|
| Gemini 모델의 하루 요청 한도(20회)가 매일 필요한 요청(30~35회)보다 적어 수집이 중간에 멈춤 | 하루 한도 500회인 경량 모델(flash-lite)로 변경 |
| YouTube `search.list`는 단위 한도와 별개로 **하루 100회 호출 한도**가 있어, 과거 8주 데이터를 채운 날 다음 자동 수집이 실패함 | 과거 데이터 채우기는 한 번만 하고 코드에서 제거. 매일 검색은 15회로 유지 |
| 단계를 아직 판단할 수 없는 pending 항목이 사용자 화면에 보임 | 웹이 읽는 view에서 승인되고 단계가 정해진 항목만 나오도록 수정 |
| 공식 뮤비만 수집해 곡마다 채널이 1곳이라 음악 단계가 판정되지 않음 | 커버·챌린지·리액션 검색을 추가하고, 추출 규칙에 "원곡 기준으로 이름 짓기"를 넣음 |
| 2주 연속 감소만 "식는 중"으로 봐서 정점의 1/4로 떨어진 곡도 판단 보류가 됨 | "최근 정점의 절반 이하"를 식는 중 기준에 추가 |

## 한계와 향후 과제

- **데이터 축적**: 서비스 초기라 데이터가 적어 일부 항목의 증가율 변동이 극단적입니다. 데이터가 쌓이면 판정 기준 수치를 다시 조정합니다.
- **음악 수집 정확도**: 제목·태그에서 곡 이름과 가수를 함께 찾지 못하면 수집하지 않아 일부 곡이 빠집니다. 영상 설명란 등 가수 정보 출처를 넓힐 수 있습니다.
- **관리 화면**: 지금 검토 화면은 내 컴퓨터에서만 열리고 단계 지정·숨기기만 됩니다. 대표 고정, 설명·이미지 수정까지 한곳에서 하는 로그인 있는 웹 관리 화면이 필요합니다.
- **사용자 피드백**: 잘못된 유행이나 설명을 사용자가 제보하는 기능을 붙여 검수에 반영할 수 있습니다.
- **확장**: 네이버 검색어 트렌드로 "이미 대중화된 유행인지" 판단 보강, 패션·밈 등 카테고리 추가, 늙크크 진단·대화 치트시트 기능

## 팀

3조 **BeYOUNG**

| 팀 | 인원 | 담당 |
|---|---|---|
| DB팀 | 2명 | 데이터 수집, AI 가공, 단계 판정, DB 구축 |
| WEB팀 | 2명 | UI/UX 설계, 화면 구현, DB 연동, 통합 검수 |
