import seedData from "@/data/seed.json";
import { ItemDisplay, Stage, Category } from "./types";

export interface SeedItemWithCount extends ItemDisplay {
  video_count: number;
  counts: {
    7: number;
    14: number;
    30: number;
  };
}

// 1. 영상 ID -> 게시 시각(ms) 매핑 테이블 캐싱
const videoTimeMap = new Map<string, number>(
  seedData.videos.map((v) => [v.video_id, new Date(v.published_at).getTime()])
);

// 시드 데이터 수집 기준 최종일 (2026-11-20 23:59:59 KST)
const REF_TIMESTAMP = new Date("2026-11-20T23:59:59+09:00").getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * git에 커밋된 seed.json 데이터를 웹 규약(ItemDisplay) 형식으로 변환하여 반환
 */
export function getApprovedSeedItems(): SeedItemWithCount[] {
  const approved = seedData.items.filter((it) => it.status === "approved");

  return approved.map((it, idx) => {
    const st = it.stage || {
      auto_stage: "pending",
      override_stage: null,
      growth_rate: null,
      is_featured: false,
    };

    const stage = (st.override_stage || st.auto_stage || "pending") as Stage;
    const vids = it.videos || [];

    const c7 = vids.filter(
      (vid) => (videoTimeMap.get(vid) ?? 0) >= REF_TIMESTAMP - 7 * DAY_MS
    ).length;
    const c14 = vids.filter(
      (vid) => (videoTimeMap.get(vid) ?? 0) >= REF_TIMESTAMP - 14 * DAY_MS
    ).length;
    const c30 = vids.filter(
      (vid) => (videoTimeMap.get(vid) ?? 0) >= REF_TIMESTAMP - 30 * DAY_MS
    ).length;

    return {
      id: idx + 1,
      name: it.name,
      category: it.category as Category,
      description: it.description,
      image_url: it.image_url,
      stage,
      growth_rate: st.growth_rate,
      is_featured: Boolean(st.is_featured),
      is_evergreen: Boolean(it.is_evergreen),
      is_seasonal: Boolean(it.is_seasonal),
      video_count: c7,
      counts: { 7: c7, 14: c14, 30: c30 },
    };
  });
}

/**
 * 홈 대표 유행 1개 조회
 * 우선순위: is_featured = true -> 없으면 stage = 'rising' 중 growth_rate 최대 1개
 */
export function getFeaturedTrendFromSeed(): ItemDisplay | null {
  const items = getApprovedSeedItems();
  const featured = items.find((it) => it.is_featured);
  if (featured) return featured;

  const risings = items
    .filter((it) => it.stage === "rising" && it.growth_rate !== null)
    .sort((a, b) => (b.growth_rate ?? 0) - (a.growth_rate ?? 0));

  return risings[0] || items[0] || null;
}

/**
 * 끝물 경보 목록 조회 (stage = 'cooling' 최대 limit개)
 */
export function getCoolingTrendsFromSeed(limit: number = 5): ItemDisplay[] {
  const items = getApprovedSeedItems();
  return items.filter((it) => it.stage === "cooling").slice(0, limit);
}

/**
 * 유행 목록 필터 및 정렬 조회
 */
export function getTrendsListFromSeed(
  category: string = "all",
  days: 7 | 14 | 30 = 7,
  sort: string = "popular"
): SeedItemWithCount[] {
  const items = getApprovedSeedItems();

  // 1. 카테고리 필터
  let filtered = items.filter((item) => {
    if (category === "food") return item.category === "food";
    if (category === "music") return item.category === "music";
    return true;
  });

  // 2. 선택된 기간(7, 14, 30일)에 맞춰 video_count 매핑
  const result = filtered.map((item) => ({
    ...item,
    video_count: item.counts[days],
  }));

  // 3. 정렬 (영상 많은 순 / 이름순)
  if (sort === "name") {
    result.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  } else {
    result.sort((a, b) => b.video_count - a.video_count);
  }

  return result;
}

/**
 * 증가율 포맷팅 함수 (음수일 경우 +- 대신 'XX% 하락'으로 표시)
 * 예: -0.5 -> "50% 하락", 0.5 -> "50% 증가", 0 -> "0% 변동 없음"
 */
export function formatGrowthRate(rate: number | null): {
  text: string;
  isNegative: boolean;
  rawPercentage: number | null;
} {
  if (rate === null || !Number.isFinite(rate)) {
    return { text: "데이터 분석 중", isNegative: false, rawPercentage: null };
  }

  const percentage = Math.round(rate * 100);

  if (percentage < 0) {
    return {
      text: `${Math.abs(percentage)}% 하락`,
      isNegative: true,
      rawPercentage: percentage,
    };
  }

  if (percentage > 0) {
    return {
      text: `${percentage}% 증가`,
      isNegative: false,
      rawPercentage: percentage,
    };
  }

  return {
    text: "0% 변동 없음",
    isNegative: false,
    rawPercentage: 0,
  };
}
