"""(개발용) 이름 추출 품질 확인용 실제 영상 제목·태그 샘플 받기 → collector/prompts/samples.json

실행: python3 -m collector.prompts.fetch_samples
YouTube API 할당량: 검색 1회 100단위 × 검색어 수 + 상세 조회 몇 단위 (하루 10,000단위 중)
"""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv()
API = "https://www.googleapis.com/youtube/v3"
KEY = os.environ.get("YOUTUBE_API_KEY")
OUT = Path(__file__).resolve().parent / "samples.json"

FOOD_QUERIES = ["먹방", "디저트 신상", "편의점 신상", "요즘 유행 음식", "카페 신메뉴"]
PER_QUERY = 8
MUSIC_COUNT = 15


def get(path, **params):
    res = requests.get(f"{API}/{path}", params={**params, "key": KEY}, timeout=20)
    res.raise_for_status()
    return res.json()


def main() -> None:
    if not KEY:
        raise RuntimeError(".env에 YOUTUBE_API_KEY를 채워 주세요")
    after = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%dT%H:%M:%SZ")

    ids = []  # (video_id, category)
    for q in FOOD_QUERIES:
        data = get("search", part="id", q=q, type="video", regionCode="KR", relevanceLanguage="ko",
                   publishedAfter=after, order="viewCount", maxResults=PER_QUERY)
        ids += [(it["id"]["videoId"], "food") for it in data["items"]]

    music = get("videos", part="id", chart="mostPopular", regionCode="KR",
                videoCategoryId="10", maxResults=MUSIC_COUNT)
    ids += [(it["id"], "music") for it in music["items"]]

    category = dict(ids)  # 중복 제거
    samples = []
    vid_list = list(category)
    for i in range(0, len(vid_list), 50):
        data = get("videos", part="snippet", id=",".join(vid_list[i:i + 50]))
        for it in data["items"]:
            sn = it["snippet"]
            samples.append({
                "video_id": it["id"],
                "category_hint": category[it["id"]],
                "title": sn["title"],
                "tags": sn.get("tags", [])[:15],
            })

    OUT.write_text(json.dumps(samples, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(samples)}개 저장 → {OUT}")


if __name__ == "__main__":
    main()
