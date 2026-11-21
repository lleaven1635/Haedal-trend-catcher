"""data/seed.json을 Supabase에 넣기 (시연용, 손으로 실행).

실행: python -m collector.load_seed
여러 번 실행해도 됨: 모든 테이블을 upsert로 넣으므로 같은 데이터는 덮어씀.
"""
import json
from pathlib import Path

from collector.db import get_client

SEED_PATH = Path(__file__).resolve().parent.parent / "data" / "seed.json"
CHUNK = 500


def chunks(rows, size=CHUNK):
    for i in range(0, len(rows), size):
        yield rows[i:i + size]


def main() -> None:
    seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    db = get_client()

    # 1. 영상
    for part in chunks(seed["videos"]):
        db.table("videos").upsert(part, on_conflict="video_id").execute()
    print("videos:", len(seed["videos"]))

    # 2. 항목 (name 기준) → id 받기
    item_rows = [
        {k: item[k] for k in
         ("name", "category", "description", "image_url", "is_evergreen", "is_seasonal", "status")}
        for item in seed["items"]
    ]
    saved = db.table("items").upsert(item_rows, on_conflict="name").execute().data
    ids = {row["name"]: row["id"] for row in saved}
    print("items:", len(ids))

    # 3. 별칭, 영상 연결, 단계
    aliases, links, stages = [], [], []
    for item in seed["items"]:
        item_id = ids[item["name"]]
        aliases += [{"item_id": item_id, "alias": a} for a in item["aliases"]]
        links += [{"item_id": item_id, "video_id": v} for v in item["videos"]]
        if item["stage"]:
            stages.append({"item_id": item_id, **item["stage"]})

    if aliases:
        db.table("aliases").upsert(aliases, on_conflict="alias").execute()
    for part in chunks(links):
        db.table("item_videos").upsert(part, on_conflict="item_id,video_id").execute()
    if stages:
        db.table("stages").upsert(stages, on_conflict="item_id").execute()
    print("aliases:", len(aliases), "/ item_videos:", len(links), "/ stages:", len(stages))


if __name__ == "__main__":
    main()
