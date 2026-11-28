"""비슷한 이름으로 겹친 항목을 LLM으로 찾아 하나로 합치기 → items, aliases, item_videos, stages 수정 (손으로 실행)

- 1단계 (DB 쓰기 없음): 승인 항목 이름을 카테고리별로 LLM에 보내 "같은 것 다른 이름" 묶음을 받음
  · 결과를 collector/merge_plan.json에 저장하고 출력 → 사람이 확인, 잘못 묶인 묶음은 파일에서 지움
- 2단계 (--apply): merge_plan.json대로 합침. 묶음마다 대표 항목(canonical) 하나만 남김
  · 나머지 항목의 영상 연결(item_videos)·별칭(aliases)을 대표 항목으로 옮김
  · 나머지 항목의 이름은 대표 항목의 별칭이 됨 → 다음 추출부터 자동으로 대표 항목에 연결
  · 대표 항목에 설명·이미지·사람이 정한 단계가 없으면 나머지 항목 것을 가져옴
  · 나머지 항목은 삭제 (되돌릴 수 없음)
  · 합친 뒤 judge.run으로 단계 다시 판정 (채널 수가 합쳐지므로)

실행: python3 -m collector.merge          # 1단계
      python3 -m collector.merge --apply  # 2단계
"""
import argparse
import json
import re
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

from collector.extract import select_all
from collector.llm import generate_json

HERE = Path(__file__).resolve().parent
PROMPT_PATH = HERE / "prompts" / "merge.txt"
PLAN_PATH = HERE / "merge_plan.json"

PAIR_BATCH = 80          # LLM 한 번에 보내는 쌍 수
SIMILARITY = 0.7         # 이름 유사도가 이 이상이거나 한쪽이 다른 쪽을 포함하면 후보 쌍

SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "results": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {"pair_id": {"type": "INTEGER"}, "same": {"type": "BOOLEAN"}},
                "required": ["pair_id", "same"],
            },
        }
    },
    "required": ["results"],
}


def video_counts(db):
    return Counter(r["item_id"] for r in select_all(lambda: db.table("item_videos").select("item_id")))


def squash(name):
    return re.sub(r"[\s\W_]+", "", name.lower())


def candidate_pairs(items):
    """같은 카테고리에서 이름이 비슷한 쌍만 고름 (LLM 호출을 줄이고 엉뚱한 묶음을 막음)"""
    pairs = []
    for i, a in enumerate(items):
        sa = squash(a["name"])
        for b in items[i + 1:]:
            if a["category"] != b["category"]:
                continue
            sb = squash(b["name"])
            if not sa or not sb:
                continue
            short, long_ = sorted((sa, sb), key=len)
            if (len(short) >= 2 and short in long_) or SequenceMatcher(None, sa, sb).ratio() >= SIMILARITY:
                pairs.append((a, b))
    return pairs


def judge_pairs(pairs):
    """LLM이 같다고 한 쌍만 돌려줌"""
    template = PROMPT_PATH.read_text(encoding="utf-8")
    same = []
    for start in range(0, len(pairs), PAIR_BATCH):
        batch = pairs[start:start + PAIR_BATCH]
        payload = [{"pair_id": n, "a": a["name"], "b": b["name"]} for n, (a, b) in enumerate(batch)]
        prompt = template.replace("{pairs}", json.dumps(payload, ensure_ascii=False))
        for r in generate_json(prompt, SCHEMA)["results"]:
            if r["same"] and 0 <= r["pair_id"] < len(batch):
                same.append(batch[r["pair_id"]])
    return same


def propose(db):
    """[{category, keep: {id, name, videos}, merge: [{id, name, videos}]}]. 대표 = 연결 영상이 가장 많은 항목"""
    items = select_all(lambda: db.table("items").select("id,name,category").eq("status", "approved").order("id"))
    counts = video_counts(db)
    pairs = candidate_pairs(items)
    print(f"[merge] 이름이 비슷한 후보 쌍 {len(pairs)}개 → LLM 판정")
    parent = {}

    def root(x):
        while parent.get(x, x) != x:
            x = parent[x]
        return x

    involved = set()
    for a, b in judge_pairs(pairs):
        parent[root(a["id"])] = root(b["id"])
        involved.update((a["id"], b["id"]))
    by_id = {it["id"]: it for it in items}
    groups = defaultdict(list)
    for iid in involved:
        groups[root(iid)].append(by_id[iid])

    plan = []
    for members in groups.values():
        members.sort(key=lambda m: (-counts[m["id"]], m["id"]))
        keep, rest = members[0], members[1:]
        plan.append({
            "category": keep["category"],
            "keep": {"id": keep["id"], "name": keep["name"], "videos": counts[keep["id"]]},
            "merge": [{"id": m["id"], "name": m["name"], "videos": counts[m["id"]]} for m in rest],
        })
    plan.sort(key=lambda g: -g["keep"]["videos"])
    return plan


def merge_into(db, keep_id, other_ids):
    keep = db.table("items").select("description,image_url").eq("id", keep_id).execute().data[0]
    keep_stage = db.table("stages").select("override_stage").eq("item_id", keep_id).execute().data
    has_override = bool(keep_stage and keep_stage[0]["override_stage"])
    for oid in other_ids:
        rows = db.table("items").select("name,description,image_url").eq("id", oid).execute().data
        if not rows:
            continue   # 이미 지워짐
        other = rows[0]
        vids = [r["video_id"] for r in select_all(lambda: db.table("item_videos").select("video_id").eq("item_id", oid))]
        if vids:
            db.table("item_videos").upsert([{"item_id": keep_id, "video_id": v} for v in vids],
                                           on_conflict="item_id,video_id", ignore_duplicates=True).execute()
        db.table("aliases").update({"item_id": keep_id}).eq("item_id", oid).execute()
        fill = {k: other[k] for k in ("description", "image_url") if not (keep[k] or "").strip() and (other[k] or "").strip()}
        if fill:
            db.table("items").update(fill).eq("id", keep_id).execute()
            keep.update(fill)
        if not has_override:
            st = db.table("stages").select("override_stage,override_reason").eq("item_id", oid).execute().data
            if st and st[0]["override_stage"]:
                db.table("stages").upsert({"item_id": keep_id, **st[0]}, on_conflict="item_id").execute()
                has_override = True
        db.table("items").delete().eq("id", oid).execute()
        db.table("aliases").upsert({"item_id": keep_id, "alias": other["name"]},
                                   on_conflict="alias", ignore_duplicates=True).execute()


def print_plan(plan):
    for g in plan:
        others = ", ".join(f'{m["name"]}({m["videos"]})' for m in g["merge"])
        print(f'  [{g["category"]}] {g["keep"]["name"]}({g["keep"]["videos"]}) ← {others}')
    print(f"묶음 {len(plan)}개, 합쳐서 없어지는 항목 {sum(len(g['merge']) for g in plan)}개  (괄호 = 연결 영상 수)")


def run(db, apply=False):
    if not apply:
        plan = propose(db)
        PLAN_PATH.write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
        print_plan(plan)
        print(f"[merge] 계획 저장: {PLAN_PATH}  (확인 후 python3 -m collector.merge --apply)")
        return {"groups": len(plan)}

    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    for g in plan:
        merge_into(db, g["keep"]["id"], [m["id"] for m in g["merge"]])
    removed = sum(len(g["merge"]) for g in plan)
    print(f"[merge] 완료: 묶음 {len(plan)}개, 항목 {removed}개를 합침")
    from collector import judge
    judge.run(db)
    return {"groups": len(plan), "removed": removed}


if __name__ == "__main__":
    from collector.db import get_client

    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="merge_plan.json대로 실제로 합침")
    args = parser.parse_args()
    run(get_client(), apply=args.apply)
