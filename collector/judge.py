"""단계 판정 → stages 저장.

- 기준: 한국 시간(KST) 어제까지 최근 7일 vs 그 전 7일 언급 채널 수
- growth_rate = (이번 7일 채널 수 − 직전 7일 채널 수) / max(직전 7일 채널 수, 1)
- rising / hot / cooling / pending 판정, 이슈성이면 needs_review = true
  (c0 = 최근 7일 채널 수, c1 = 그 전 7일, … 최대 8주)
  1. pending: 8주 채널 합 < MIN_TOTAL_CHANNELS 또는 어느 주도 MIN_CHANNELS 미만 (잡음)
  2. rising:  c0 ≥ MIN_CHANNELS, c0 > c1, c0 ≥ 최근 4주(c1~c3) 최고값 (새 최고점)
  3. cooling: 최근 5주(c1~c5) 최고값 ≥ COOLING_PEAK_CHANNELS 이고 c0 ≤ 최고값의 절반
              또는 2주 연속 감소 (c2 > c1 > c0)
  4. hot:     c0 + c1 ≥ HOT_TWO_WEEK_CHANNELS (2주 합으로 높은 수준 유지)
  5. 그 외:   pending
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from collector.db import get_client

KST = timezone(timedelta(hours=9))

# ───────────── 판정 임계값 (8단계에서 실제 데이터 보며 조정) ─────────────
MIN_CHANNELS = 2          # 한 주 최소 언급 채널 수 (rising 최소값, 8주 중 한 번은 넘어야 판정)
MIN_TOTAL_CHANNELS = 3    # 8주 채널 수 합 최소값 (미달이면 잡음으로 보고 pending)
HOT_TWO_WEEK_CHANNELS = 4  # 최근 2주 채널 수 합이 이 이상이면 hot (높은 수준 유지)
COOLING_PEAK_CHANNELS = 3  # 최근 5주 최고값이 이 이상이고 이번 주가 그 절반 이하면 cooling
EVERGREEN_SURGE_RATIO = 1.5  # 상시 인기(is_evergreen) 항목의 평소 대비 급증 배수
DROP_REVIEW_RATIO = -0.5     # 직전 주 대비 50% 이상 급락 시 검토 필요 표시


def _fetch_all(db: Any, table: str, columns: str) -> List[Dict[str, Any]]:
    """Supabase 기본 1,000행 제한을 넘겨 전체 행을 조회한다."""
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
    """어제(today_kst - 1일)를 기준으로 몇 번째 7일 구간인지 반환한다.

    - 0: 최근 7일 (어제까지, [today-7, today-1])
    - 1: 그 전 7일 ([today-14, today-8])
    - 2: 2주 전 7일 ([today-21, today-15])
    - 3~7: 과거 평소 수준 계산용 (최대 8주)
    """
    days_ago = (today_kst - pub_date).days
    if days_ago < 1:
        # 오늘(아직 진행 중인 날) 올라온 영상은 집계 편향 방지를 위해 제외
        return None
    bucket = (days_ago - 1) // 7
    if bucket > 7:
        return None
    return bucket


def _classify_item(
    item: Dict[str, Any],
    weekly_channels: Dict[int, Set[str]],
) -> Tuple[str, float, bool]:
    """단일 항목의 (auto_stage, growth_rate, needs_review)를 계산한다."""
    counts = [len(weekly_channels[w]) for w in range(8)]  # counts[0] = 최근 7일 (어제까지)
    c0, c1, c2 = counts[0], counts[1], counts[2]

    growth_rate = round((c0 - c1) / max(c1, 1), 4)
    is_evergreen = bool(item.get("is_evergreen"))
    is_seasonal = bool(item.get("is_seasonal"))
    two_week = c0 + c1

    # 이슈성 급등 후 급락 의심 (직전 주에 튀었다가 이번 주 50% 이상 급락)
    is_spike_then_drop = (
        c1 >= MIN_CHANNELS
        and c1 > c2
        and growth_rate <= DROP_REVIEW_RATIO
    )
    # 과거 기록 없이 이번 7일 만에 2주 hot 수준으로 폭증
    is_sudden_new_surge = sum(counts[1:]) == 0 and c0 >= HOT_TWO_WEEK_CHANNELS

    # 1. 잡음 (8주 합 미달, 또는 어느 주도 최소 채널 수 미달) → pending
    if sum(counts) < MIN_TOTAL_CHANNELS or max(counts) < MIN_CHANNELS:
        return "pending", growth_rate, False

    # 2. 상시 인기(is_evergreen) 예외: 평소(과거 1~7주 평균) 대비 급증할 때만 rising
    if is_evergreen:
        past_counts = [c for c in counts[1:] if c > 0]
        baseline = (sum(past_counts) / len(past_counts)) if past_counts else float(max(c1, 1))
        if c0 >= MIN_CHANNELS and c0 > c1 and c0 >= baseline * EVERGREEN_SURGE_RATIO:
            return "rising", growth_rate, False
        if two_week >= HOT_TWO_WEEK_CHANNELS:
            return "hot", growth_rate, False
        return "pending", growth_rate, False

    # 3. 기본 단계 판정
    needs_review = is_spike_then_drop or is_sudden_new_surge
    if is_seasonal and c0 != c1 and max(c0, c1) >= MIN_CHANNELS:
        needs_review = True

    recent_peak = max(counts[1:6])  # 지난 5주 최고값 (이번 주 제외)
    if c0 >= MIN_CHANNELS and c0 > c1 and c0 >= max(counts[1:4]):
        stage = "rising"  # 최근 4주 중 새 최고점
    elif (recent_peak >= COOLING_PEAK_CHANNELS and c0 <= recent_peak / 2) or c2 > c1 > c0:
        stage = "cooling"  # 최근 정점의 절반 이하로 떨어짐, 또는 2주 연속 감소
    elif two_week >= HOT_TWO_WEEK_CHANNELS:
        stage = "hot"  # 최근 2주 합이 높은 수준 유지
    else:
        stage = "pending"

    return stage, growth_rate, needs_review


def run(db: Any) -> int:
    """모든 후보/승인 항목의 단계를 판정해 stages 테이블에 upsert한다."""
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

    # 기존 stages 조회 (사람이 수동 설정한 override_stage, override_reason, is_featured 보존)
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