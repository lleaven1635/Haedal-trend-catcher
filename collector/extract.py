"""LLM으로 영상 제목·태그에서 음식·노래 이름 추출 → items + aliases + item_videos 저장 (B 담당).

- 처리 대상: extractions에 없는 영상
- 제목에 "광고", "협찬", "유료광고"가 있으면 LLM에 보내지 않고 처리 완료로만 표시
- 기존 items.name, aliases.alias와 띄어쓰기·대소문자 무시하고 대조 → 같으면 기존 항목에 연결
- 새 이름은 status='approved'로 바로 저장 (사람 승인 없이 웹에 보임, 엉뚱한 이름은 관리 화면에서 rejected로 숨김)
  generic(늘 먹는 일반 음식)은 저장 안 함
- 배치마다 extractions에 기록하므로 중간에 멈춰도 다음 실행 때 이어서 처리

실행: python3 -m collector.extract [--limit N] [--dry-run]
"""
import argparse
import json
import re
from pathlib import Path

from collector.llm import generate_json

PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "extract.txt"
AD_WORDS = ("광고", "협찬", "유료광고")
BATCH = 25                # LLM 한 번에 보내는 영상 수
MAX_PER_RUN = 500         # 하루 최대 처리 영상 수 (무료 한도 보호)
PAGE = 1000               # Supabase 한 번에 읽는 최대 행 수

SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "results": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "video_id": {"type": "STRING"},
                    "names": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "name": {"type": "STRING"},
                                "category": {"type": "STRING", "enum": ["food", "music"]},
                                "aliases": {"type": "ARRAY", "items": {"type": "STRING"}},
                                "generic": {"type": "BOOLEAN"},
                            },
                            "required": ["name", "category", "aliases", "generic"],
                        },
                    },
                },
                "required": ["video_id", "names"],
            },
        }
    },
    "required": ["results"],
}


def normalize(text: str) -> str:
    """대조용 키: 띄어쓰기 제거 + 소문자"""
    return re.sub(r"\s+", "", text).lower()


def is_ad(title: str) -> bool:
    return any(word in (title or "") for word in AD_WORDS)


def select_all(make_query):
    """Supabase 1,000행 제한을 넘겨 전부 읽기. make_query()는 매번 새 쿼리를 만들어야 함."""
    rows, start = [], 0
    while True:
        batch = make_query().range(start, start + PAGE - 1).execute().data
        rows += batch
        if len(batch) < PAGE:
            return rows
        start += PAGE


def extract_names(videos, known_music=()):
    """[{video_id, title, tags, channel_title}] → {video_id: [ {name, category, aliases, generic}, ... ]}
    known_music: 이미 있는 노래 이름 (같은 곡을 같은 이름으로 쓰게 프롬프트에 넣음)"""
    template = PROMPT_PATH.read_text(encoding="utf-8")
    template = template.replace("{known_music}", "\n".join(known_music) or "(없음)")
    payload = [{"video_id": v["video_id"], "title": v["title"], "channel": v.get("channel_title") or "",
                "tags": (v.get("tags") or [])[:15]} for v in videos]
    prompt = template.replace("{videos}", json.dumps(payload, ensure_ascii=False))
    results = generate_json(prompt, SCHEMA)["results"]
    wanted = {v["video_id"] for v in videos}
    return {r["video_id"]: r["names"] for r in results if r["video_id"] in wanted}


class NameIndex:
    """기존 이름·별칭 → item_id. 새 항목을 만들면 바로 반영."""

    def __init__(self, db):
        self.db = db
        self.key_to_id = {}
        for item in select_all(lambda: db.table("items").select("id,name")):
            self.key_to_id[normalize(item["name"])] = item["id"]
        for row in select_all(lambda: db.table("aliases").select("alias,item_id")):
            self.key_to_id.setdefault(normalize(row["alias"]), row["item_id"])
        self.created = 0

    def find(self, name, aliases):
        for text in [name, *aliases]:
            item_id = self.key_to_id.get(normalize(text))
            if item_id:
                return item_id
        return None

    def resolve(self, entry, dry_run=False):
        """이름 하나 → item_id (없으면 새로 만듦). dry_run이면 새 항목은 None"""
        name = entry["name"].strip()
        aliases = [a.strip() for a in entry["aliases"] if a.strip() and normalize(a) != normalize(name)]
        item_id = self.find(name, aliases)
        if item_id is None:
            if dry_run:
                return None
            item_id = self.db.table("items").insert(
                {"name": name, "category": entry["category"], "status": "approved"}
            ).execute().data[0]["id"]
            self.key_to_id[normalize(name)] = item_id
            self.created += 1
        new_aliases = [a for a in aliases if normalize(a) not in self.key_to_id]
        if new_aliases and not dry_run:
            self.db.table("aliases").upsert(
                [{"item_id": item_id, "alias": a} for a in new_aliases],
                on_conflict="alias", ignore_duplicates=True,
            ).execute()
            for a in new_aliases:
                self.key_to_id[normalize(a)] = item_id
        return item_id


def pending_videos(db, limit):
    """extractions에 없는 영상 (최근 게시순)"""
    done = {r["video_id"] for r in select_all(lambda: db.table("extractions").select("video_id"))}
    videos = select_all(
        lambda: db.table("videos").select("video_id,title,channel_title,tags,published_at")
        .order("published_at", desc=True)
    )
    return [v for v in videos if v["video_id"] not in done][:limit]


def run(db, limit=MAX_PER_RUN, dry_run=False):
    videos = pending_videos(db, limit)
    ads = [v for v in videos if is_ad(v["title"])]
    targets = [v for v in videos if not is_ad(v["title"])]
    print(f"[extract] 대상 {len(videos)}개 (광고 제외 {len(ads)}개)")

    index = NameIndex(db)
    known_music = [r["name"] for r in select_all(
        lambda: db.table("items").select("name").eq("category", "music").eq("status", "approved").order("id"))]
    stats = {"videos": 0, "links": 0, "new_items": 0, "skipped_generic": 0}

    if ads and not dry_run:
        db.table("extractions").upsert([{"video_id": v["video_id"]} for v in ads], on_conflict="video_id").execute()

    for i in range(0, len(targets), BATCH):
        batch = targets[i:i + BATCH]
        found = extract_names(batch, known_music)
        links = set()
        for v in batch:
            for entry in found.get(v["video_id"], []):
                if entry["generic"]:
                    stats["skipped_generic"] += 1
                    continue
                item_id = index.resolve(entry, dry_run)
                if entry["category"] == "music" and entry["name"] not in known_music:
                    known_music.append(entry["name"])
                if dry_run:
                    mark = f"기존 #{item_id}" if item_id else "새 후보"
                    print(f"  {v['title'][:40]:<42} → {entry['name']} ({mark})")
                elif item_id:
                    links.add((item_id, v["video_id"]))
        if not dry_run:
            if links:
                db.table("item_videos").upsert(
                    [{"item_id": a, "video_id": b} for a, b in links],
                    on_conflict="item_id,video_id", ignore_duplicates=True,
                ).execute()
            db.table("extractions").upsert([{"video_id": v["video_id"]} for v in batch], on_conflict="video_id").execute()
        stats["videos"] += len(batch)
        stats["links"] += len(links)
        print(f"[extract] {stats['videos']}/{len(targets)} 처리")

    stats["new_items"] = index.created
    print(f"[extract] 완료: {stats}")
    return stats


if __name__ == "__main__":
    from collector.db import get_client

    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=MAX_PER_RUN, help="이번에 처리할 최대 영상 수")
    parser.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 결과만 출력")
    args = parser.parse_args()
    run(get_client(), limit=args.limit, dry_run=args.dry_run)
