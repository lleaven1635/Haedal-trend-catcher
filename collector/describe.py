"""설명이 비어 있는 승인 항목에 LLM으로 한 줄 설명 초안 생성 → items.description (B 담당).

- 대상: status='approved'이고 description이 비어 있는 항목
- 근거: 항목 이름 + 연결된 영상 제목(조회수 상위 5개)
- 초안은 바로 저장하고, 사람이 관리 화면(또는 Supabase 대시보드)에서 검수·수정
- LLM이 근거가 없다고 빈 문자열을 주면 저장하지 않음 (다음 실행 때 다시 시도)

실행: python3 -m collector.describe [--limit N] [--dry-run]
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path

from collector.extract import select_all
from collector.llm import generate_json

PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "describe.txt"
BATCH = 20               # LLM 한 번에 보내는 항목 수
MAX_PER_RUN = 100        # 하루 최대 처리 항목 수
TITLES_PER_ITEM = 5
MAX_LENGTH = 60          # 이보다 길면 저장하지 않음 (규칙은 40자, 여유 둠)

SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "results": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "item_id": {"type": "INTEGER"},
                    "description": {"type": "STRING"},
                },
                "required": ["item_id", "description"],
            },
        }
    },
    "required": ["results"],
}


def pending_items(db, limit):
    """승인됐는데 설명이 비어 있는 항목"""
    rows = select_all(lambda: db.table("items").select("id,name,category,description")
                      .eq("status", "approved").order("id"))
    return [r for r in rows if not (r["description"] or "").strip()][:limit]


def top_titles(db, item_ids):
    """항목별 조회수 상위 영상 제목"""
    rows = select_all(lambda: db.table("item_videos").select("item_id,videos(title,view_count)")
                      .in_("item_id", item_ids))
    by_item = defaultdict(list)
    for r in rows:
        v = r.get("videos") or {}
        if v.get("title"):
            by_item[r["item_id"]].append((v.get("view_count") or 0, v["title"]))
    return {k: [t for _, t in sorted(vs, reverse=True)[:TITLES_PER_ITEM]] for k, vs in by_item.items()}


def write_descriptions(items, titles):
    """[{id, name, category}] → {item_id: 설명}. 빈 설명·너무 긴 설명은 뺌"""
    template = PROMPT_PATH.read_text(encoding="utf-8")
    payload = [{"item_id": it["id"], "name": it["name"], "category": it["category"],
                "video_titles": titles.get(it["id"], [])} for it in items]
    prompt = template.replace("{items}", json.dumps(payload, ensure_ascii=False))
    wanted = {it["id"] for it in items}
    out = {}
    for r in generate_json(prompt, SCHEMA)["results"]:
        text = r["description"].strip()
        if r["item_id"] in wanted and text and len(text) <= MAX_LENGTH:
            out[r["item_id"]] = text
    return out


def run(db, limit=MAX_PER_RUN, dry_run=False):
    items = pending_items(db, limit)
    print(f"[describe] 대상 {len(items)}개")
    if not items:
        return {"items": 0, "written": 0}

    titles = top_titles(db, [it["id"] for it in items])
    names = {it["id"]: it["name"] for it in items}
    written = 0
    for i in range(0, len(items), BATCH):
        batch = items[i:i + BATCH]
        descriptions = write_descriptions(batch, titles)
        for item_id, text in descriptions.items():
            if dry_run:
                print(f"  {names[item_id]:<24} → {text}")
            else:
                db.table("items").update({"description": text}).eq("id", item_id).execute()
            written += 1
        for it in batch:
            if it["id"] not in descriptions:
                print(f"  {it['name']:<24} → (근거 부족, 건너뜀)")

    stats = {"items": len(items), "written": written}
    print(f"[describe] 완료: {stats}")
    return stats


if __name__ == "__main__":
    from collector.db import get_client

    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=MAX_PER_RUN, help="이번에 처리할 최대 항목 수")
    parser.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 결과만 출력")
    args = parser.parse_args()
    run(get_client(), limit=args.limit, dry_run=args.dry_run)
