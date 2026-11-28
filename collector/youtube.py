"""YouTube 영상 검색·상세 조회 → videos 저장 (같은 video_id면 최신 값으로 갱신)

- 검색(search.list): 최근 14일, regionCode=KR, relevanceLanguage=ko, order=viewCount, 검색어당 50개
  · 음식 검색어는 videoDuration=short (Shorts 필터가 없어 4분 미만으로 근사)
  · 음악 검색어(커버·챌린지·리액션)는 길이 제한 없음
- 음악 인기 차트(videos.list chart=mostPopular, videoCategoryId=10) 50개
- 상세 조회(videos.list)로 태그·조회수를 채움 (검색 결과에는 없음, 음악 가수 정보는 태그에만 있음)
- 한도: search.list는 하루 100회 별도 한도 + 1회 100단위, 전체 하루 10,000단위

실행: python3 -m collector.youtube
"""
from datetime import datetime, timedelta, timezone
import json
import os
from typing import Any, Dict, List, Optional, Set
import urllib.error
import urllib.parse
import urllib.request

from collector.db import get_client

YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"

SEARCH_QUERIES: List[str] = [
    "먹방",
    "디저트 신상",
    "편의점 신상",
    "요즘 유행 음식",
    "카페 신메뉴",
    "유행 디저트",
    "길거리 음식",
    "베이커리 신상",
    "편의점 디저트",
    "요즘 뜨는 음식",
    "신상 간식",
    "핫플 디저트",
]

# 음악 검색어: 공식 뮤비만으로는 곡마다 채널이 1곳이라 판정이 안 됨 → 다른 채널의 커버·챌린지·리액션 수집
MUSIC_QUERIES: List[str] = [
    "노래 커버",
    "댄스 챌린지",
    "뮤비 리액션",
]


def _get_api_key() -> str:
    api_key = os.environ.get("YOUTUBE_API_KEY")
    if not api_key:
        raise RuntimeError(".env에 YOUTUBE_API_KEY를 채워 주세요 (.env.example 참고)")
    return api_key


def _youtube_get(endpoint: str, params: Dict[str, Any]) -> Dict[str, Any]:
    query_params = {k: v for k, v in params.items() if v is not None}
    query_params["key"] = _get_api_key()
    url = f"{YOUTUBE_API_BASE}/{endpoint}?{urllib.parse.urlencode(query_params)}"

    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"YouTube API 요청 실패 ({endpoint}, HTTP {exc.code}): {body}") from exc


def _to_rfc3339(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _extract_thumbnail(thumbnails: Dict[str, Any]) -> Optional[str]:
    for size in ("high", "medium", "default"):
        info = thumbnails.get(size)
        if isinstance(info, dict) and info.get("url"):
            return info["url"]
    return None


def _parse_video_row(item: Dict[str, Any], fetched_at: str) -> Optional[Dict[str, Any]]:
    video_id = item.get("id")
    if isinstance(video_id, dict):
        video_id = video_id.get("videoId")
    if not video_id:
        return None

    snippet = item.get("snippet") or {}
    statistics = item.get("statistics") or {}
    thumbnails = snippet.get("thumbnails") or {}

    raw_view_count = statistics.get("viewCount")
    view_count = int(raw_view_count) if raw_view_count is not None else None

    return {
        "video_id": video_id,
        "title": snippet.get("title"),
        "tags": snippet.get("tags") or [],
        "thumbnail_url": _extract_thumbnail(thumbnails),
        "channel_id": snippet.get("channelId"),
        "channel_title": snippet.get("channelTitle"),
        "published_at": snippet.get("publishedAt"),
        "view_count": view_count,
        "fetched_at": fetched_at,
    }


def _search_video_ids(
    queries: List[str],
    published_after: str,
    video_duration: str = "short",
) -> Set[str]:
    video_ids: Set[str] = set()
    for query in queries:
        data = _youtube_get(
            "search",
            {
                "part": "snippet",
                "q": query,
                "type": "video",
                "regionCode": "KR",
                "relevanceLanguage": "ko",
                "publishedAfter": published_after,
                "order": "viewCount",
                "videoDuration": video_duration,
                "maxResults": 50,
            },
        )
        for item in data.get("items", []):
            vid = (item.get("id") or {}).get("videoId")
            if vid:
                video_ids.add(vid)
    return video_ids


def _fetch_popular_music_items() -> List[Dict[str, Any]]:
    data = _youtube_get(
        "videos",
        {
            "part": "snippet,statistics",
            "chart": "mostPopular",
            "regionCode": "KR",
            "videoCategoryId": "10",
            "maxResults": 50,
        },
    )
    return data.get("items", [])


def _fetch_video_details(video_ids: List[str]) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    for i in range(0, len(video_ids), 50):
        batch = video_ids[i : i + 50]
        data = _youtube_get(
            "videos",
            {
                "part": "snippet,statistics",
                "id": ",".join(batch),
                "maxResults": 50,
            },
        )
        items.extend(data.get("items", []))
    return items


def _upsert_items(db: Any, raw_items: List[Dict[str, Any]], fetched_at: str) -> int:
    rows: List[Dict[str, Any]] = []
    for item in raw_items:
        row = _parse_video_row(item, fetched_at=fetched_at)
        if row:
            rows.append(row)

    for i in range(0, len(rows), 200):
        batch = rows[i : i + 200]
        db.table("videos").upsert(batch, on_conflict="video_id").execute()

    return len(rows)


def run(db: Any) -> int:
    """YouTube 영상을 수집해 videos에 upsert하고 저장 건수를 돌려줌"""
    now = datetime.now(timezone.utc)
    fetched_at = now.isoformat()

    collected_ids: Set[str] = set()
    raw_items_by_id: Dict[str, Dict[str, Any]] = {}

    published_after = _to_rfc3339(now - timedelta(days=14))
    print("[youtube] 최근 14일 키워드 검색 중...")
    collected_ids.update(_search_video_ids(SEARCH_QUERIES, published_after=published_after))
    print("[youtube] 최근 14일 음악(커버·챌린지·리액션) 검색 중...")
    collected_ids.update(_search_video_ids(MUSIC_QUERIES, published_after=published_after, video_duration="any"))

    print("[youtube] 한국 인기 음악(카테고리 10) 조회 중...")
    for item in _fetch_popular_music_items():
        vid = item.get("id")
        if vid:
            raw_items_by_id[vid] = item

    ids_to_fetch = sorted(collected_ids - set(raw_items_by_id.keys()))
    if ids_to_fetch:
        print(f"[youtube] 영상 {len(ids_to_fetch)}개 상세 정보(조회수·게시일) 조회 중...")
        for item in _fetch_video_details(ids_to_fetch):
            vid = item.get("id")
            if vid:
                raw_items_by_id[vid] = item

    total_saved = _upsert_items(db, list(raw_items_by_id.values()), fetched_at=fetched_at)
    print(f"[youtube] 완료: 총 {total_saved}개 영상 upsert 완료")
    return total_saved


def main() -> None:
    run(get_client())


if __name__ == "__main__":
    main()