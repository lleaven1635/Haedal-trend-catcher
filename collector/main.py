"""하루 1회 수집 파이프라인 진입점 (GitHub Actions가 매일 03:00 KST 실행)

- 순서: youtube(영상 수집) → extract(이름 추출) → judge(단계 판정) → describe(설명 초안)
- 각 모듈의 run(db)를 차례로 부름. 한 단계가 실패해도 다음 단계는 실행하고, 실패가 있으면 종료 코드 1

실행: python3 -m collector.main
"""
import sys
import time
from types import ModuleType
from typing import List, Tuple

from collector import describe, extract, judge, youtube
from collector.db import get_client

PIPELINE: List[Tuple[str, ModuleType]] = [
    ("youtube", youtube),
    ("extract", extract),
    ("judge", judge),
    ("describe", describe),
]


def main() -> None:
    started_at = time.time()
    print("[main] 수집 파이프라인 시작")

    db = get_client()
    failed_steps: List[str] = []

    for name, module in PIPELINE:
        run_fn = getattr(module, "run", None)
        if not callable(run_fn):
            print(f"[main] {name}.run(db)가 아직 구현되지 않아 건너뜁니다.")
            continue

        step_start = time.time()
        print(f"[main] ── {name} 단계 시작 ──")
        try:
            run_fn(db)
            elapsed = time.time() - step_start
            print(f"[main] ── {name} 단계 완료 ({elapsed:.1f}초) ──")
        except Exception as exc:
            elapsed = time.time() - step_start
            print(f"[main] ── {name} 단계 실패 ({elapsed:.1f}초): {exc} ──", file=sys.stderr)
            failed_steps.append(name)

    total_elapsed = time.time() - started_at
    if failed_steps:
        print(f"[main] 파이프라인 종료 (실패 단계: {', '.join(failed_steps)}, 총 {total_elapsed:.1f}초)", file=sys.stderr)
        sys.exit(1)

    print(f"[main] 파이프라인 전체 성공 (총 {total_elapsed:.1f}초)")


if __name__ == "__main__":
    main()