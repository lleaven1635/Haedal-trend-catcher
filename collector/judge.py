"""주별 언급 채널 수로 단계 판정 → stages 저장

- 주 = 한국 시간(KST) 어제까지 7일 단위. c0 = 최근 7일, c1 = 그 전 7일, … 최대 8주
- 영상 수가 아니라 채널 수로 셈 (한 채널이 여러 개 올린 걸 유행으로 착각하지 않게)
- growth_rate = (c0 − c1) / max(c1, 1)
- 판정 순서 (앞에서 걸리면 끝, 기준 숫자는 아래 상수)
  1. pending: 8주 채널 합 < MIN_TOTAL_CHANNELS 또는 어느 주도 MIN_CHANNELS 미만 (잡음)
  2. rising:  c0 ≥ MIN_CHANNELS, c0 > c1, c0 ≥ 최근 4주(c1~c3) 최고값 (새 최고점)
  3. cooling: 최근 5주(c1~c5) 최고값 ≥ COOLING_PEAK_CHANNELS 이고 c0 ≤ 최고값의 절반
              또는 2주 연속 감소 (c2 > c1 > c0)
  4. hot:     c0 + c1 ≥ HOT_TWO_WEEK_CHANNELS (2주 합으로 높은 수준 유지)
  5. 그 외:   pending
- is_evergreen 항목은 평소의 EVERGREEN_SURGE_RATIO배 이상 급증해야 rising
- 이슈성 급락·갑작스러운 폭증·계절 항목 변동은 needs_review = true
- 사람이 정한 override_stage, override_reason, is_featured는 그대로 둠

실행: python3 -m collector.judge
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from collector.db import get_client

KST = timezone(timedelta(hours=9))

# 판정 기준 숫자 (바꾸면 CLAUDE.md "단계 판정 규칙"도 같이)
MIN_CHANNELS = 2
MIN_TOTAL_CHANNELS = 3
HOT_TWO_WEEK_CHANNELS = 4
COOLING_PEAK_CHANNELS = 3
EVERGREEN_SURGE_RATIO = 1.5
DROP_REVIEW_RATIO = -0.5  # 직전 주 대비 50% 이상 급락하면 needs_review


def _fetch_all(db: Any, table: str, columns: str) -> List[Dict[str, Any]]:
    """Supabase 기본 1,000행 제한을 넘겨 전체 행을 읽음"""
    rows: List[Dict[str, Any]] = []
    page_size = 1000
    offset = 0
    while True:
        resp = (
            db.table(table)
            .select(columns)
            .range(offset, offset + page_size - 1)
            .execute()
        )
        batch = resp.data or []
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def _parse_kst_date(published_at: Optional[str]) -> Optional[datetime.date]:
    if not published_at:
        return None
    normalized = published_at.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(KST).date()


def _week_bucket(pub_date: datetime.date, today_kst: datetime.date) -> Optional[int]:
    """몇 번째 7일 구간인지 (0 = 어제까지 최근 7일, 최대 7). 범위 밖이면 None"""
    days_ago = (today_kst - pub_date).days
    if days_ago < 1:
        # 오늘은 아직 진행 중이라 영상이 덜 모였으므로 제외
        return None
    bucket = (days_ago - 1) // 7
    if bucket > 7:
        return None
    return bucket


def _classify_item(
    item: Dict[str, Any],
    weekly_channels: Dict[int, Set[str]],
) -> Tuple[str, float, bool]:
    """항목 하나의 (auto_stage, growth_rate, needs_review) 계산"""
    counts = [len(weekly_channels[w]) for w in range(8)]
    c0, c1, c2 = counts[0], counts[1], counts[2]

    growth_rate = round((c0 - c1) / max(c1, 1), 4)
    is_evergreen = bool(item.get("is_evergreen"))
    is_seasonal = bool(item.get("is_seasonal"))
    two_week = c0 + c1

    is_spike_then_drop = (
        c1 >= MIN_CHANNELS
        and c1 > c2
        and growth_rate <= DROP_REVIEW_RATIO
    )
    is_sudden_new_surge = sum(counts[1:]) == 0 and c0 >= HOT_TWO_WEEK_CHANNELS

    if sum(counts) < MIN_TOTAL_CHANNELS or max(counts) < MIN_CHANNELS:
        return "pending", growth_rate, False

    if is_evergreen:
        past_counts = [c for c in counts[1:] if c > 0]
        baseline = (sum(past_counts) / len(past_counts)) if past_counts else float(max(c1, 1))
        if c0 >= MIN_CHANNELS and c0 > c1 and c0 >= baseline * EVERGREEN_SURGE_RATIO:
            return "rising", growth_rate, False
        if two_week >= HOT_TWO_WEEK_CHANNELS:
            return "hot", growth_rate, False
        return "pending", growth_rate, False

    needs_review = is_spike_then_drop or is_sudden_new_surge
    if is_seasonal and c0 != c1 and max(c0, c1) >= MIN_CHANNELS:
        needs_review = True

    recent_peak = max(counts[1:6])
    if c0 >= MIN_CHANNELS and c0 > c1 and c0 >= max(counts[1:4]):
        stage = "rising"
    elif (recent_peak >= COOLING_PEAK_CHANNELS and c0 <= recent_peak / 2) or c2 > c1 > c0:
        stage = "cooling"
    elif two_week >= HOT_TWO_WEEK_CHANNELS:
        stage = "hot"
    else:
        stage = "pending"

    return stage, growth_rate, needs_review


def run(db: Any) -> int:
    """후보·승인 항목 전체의 단계를 판정해 stages에 upsert하고 판정 건수를 돌려줌"""
    today_kst = datetime.now(KST).date()
    print(f"[judge] 단계 판정 시작 (기준일 KST: {today_kst}, 최근 7일: {today_kst - timedelta(days=7)} ~ {today_kst - timedelta(days=1)})")

    items = _fetch_all(db, "items", "id, name, status, is_evergreen, is_seasonal")
    target_items = [it for it in items if it.get("status") in ("approved", "candidate")]
    if not target_items:
        print("[judge] 판정할 항목이 없습니다.")
        return 0

    videos = _fetch_all(db, "videos", "video_id, channel_id, channel_title, published_at")
    video_info_by_id: Dict[str, Tuple[str, datetime.date]] = {}
    for v in videos:
        vid = v.get("video_id")
        pub_date = _parse_kst_date(v.get("published_at"))
        if not vid or not pub_date:
            continue
        channel_key = v.get("channel_id") or v.get("channel_title") or f"video:{vid}"
        video_info_by_id[vid] = (channel_key, pub_date)

    links = _fetch_all(db, "item_videos", "item_id, video_id")
    item_weekly_channels: Dict[int, Dict[int, Set[str]]] = defaultdict(lambda: defaultdict(set))
    for link in links:
        item_id = link.get("item_id")
        vid = link.get("video_id")
        info = video_info_by_id.get(vid) if vid else None
        if item_id is None or not info:
            continue
        channel_key, pub_date = info
        bucket = _week_bucket(pub_date, today_kst)
        if bucket is not None:
            item_weekly_channels[item_id][bucket].add(channel_key)

    # 사람이 정한 값은 덮어쓰지 않도록 기존 값을 읽어 그대로 다시 씀
    existing_stages_rows = _fetch_all(
        db,
        "stages",
        "item_id, override_stage, override_reason, is_featured",
    )
    existing_by_id = {row["item_id"]: row for row in existing_stages_rows}

    now_iso = datetime.now(timezone.utc).isoformat()
    upsert_rows: List[Dict[str, Any]] = []
    stage_summary: Dict[str, int] = defaultdict(int)

    for item in target_items:
        item_id = item["id"]
        weekly_channels = item_weekly_channels[item_id]
        auto_stage, growth_rate, needs_review = _classify_item(item, weekly_channels)
        stage_summary[auto_stage] += 1

        prev = existing_by_id.get(item_id, {})
        upsert_rows.append(
            {
                "item_id": item_id,
                "auto_stage": auto_stage,
                "override_stage": prev.get("override_stage"),
                "override_reason": prev.get("override_reason"),
                "growth_rate": growth_rate,
                "is_featured": bool(prev.get("is_featured", False)),
                "needs_review": needs_review,
                "updated_at": now_iso,
            }
        )

    for i in range(0, len(upsert_rows), 200):
        batch = upsert_rows[i : i + 200]
        db.table("stages").upsert(batch, on_conflict="item_id").execute()

    print(
        f"[judge] 완료: 총 {len(upsert_rows)}개 판정 "
        f"(rising={stage_summary['rising']}, hot={stage_summary['hot']}, "
        f"cooling={stage_summary['cooling']}, pending={stage_summary['pending']})"
    )
    return len(upsert_rows)


def main() -> None:
    db = get_client()
    run(db)


if __name__ == "__main__":
    main()