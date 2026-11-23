"""(개발용) samples.json으로 추출 프롬프트 시험 → 결과 출력 + extract_results.json 저장

실행: python3 -m collector.prompts.try_extract
"""
import json
from pathlib import Path

from collector.llm import generate_json

HERE = Path(__file__).resolve().parent
BATCH = 25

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


def main() -> None:
    samples = json.loads((HERE / "samples.json").read_text(encoding="utf-8"))
    template = (HERE / "extract.txt").read_text(encoding="utf-8")
    by_id = {s["video_id"]: s for s in samples}

    results = []
    for i in range(0, len(samples), BATCH):
        batch = [{"video_id": s["video_id"], "title": s["title"], "tags": s["tags"]} for s in samples[i:i + BATCH]]
        prompt = template.replace("{videos}", json.dumps(batch, ensure_ascii=False))
        results += generate_json(prompt, SCHEMA)["results"]

    (HERE / "extract_results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    for r in results:
        title = by_id.get(r["video_id"], {}).get("title", "?")[:50]
        names = ", ".join(
            n["name"] + (" (generic)" if n["generic"] else "") + (f" [{'/'.join(n['aliases'])}]" if n["aliases"] else "")
            for n in r["names"]
        ) or "-"
        print(f"{title:<52} → {names}")
    print(f"\n영상 {len(samples)}개 중 결과 {len(results)}개")


if __name__ == "__main__":
    main()
