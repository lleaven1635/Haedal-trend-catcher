import { supabase } from "./supabase";
import { getDateRange } from "./date";
import { ItemCount, ItemDisplay, ItemWithCount } from "./types";

/**
 * 홈 대표 유행 1개 조회 (Supabase item_display)
 * 우선순위: is_featured = true -> 없으면 stage = 'rising' 중 growth_rate 최대 1개 -> 없으면 첫 번째 항목
 */
export async function getFeaturedTrend(): Promise<ItemDisplay | null> {
  const { data: featuredData } = await supabase
    .from("item_display")
    .select("*")
    .eq("is_featured", true)
    .limit(1);

  if (featuredData && featuredData.length > 0) {
    return featuredData[0] as ItemDisplay;
  }

  const { data: risingData } = await supabase
    .from("item_display")
    .select("*")
    .eq("stage", "rising")
    .order("growth_rate", { ascending: false, nullsFirst: false })
    .limit(1);

  if (risingData && risingData.length > 0) {
    return risingData[0] as ItemDisplay;
  }

  const { data: fallbackData } = await supabase
    .from("item_display")
    .select("*")
    .limit(1);

  return (fallbackData?.[0] as ItemDisplay) ?? null;
}

/**
 * 끝물 경보 목록 조회 (Supabase item_display, stage = 'cooling' 최대 limit개)
 */
export async function getCoolingTrends(limit: number = 5): Promise<ItemDisplay[]> {
  const { data } = await supabase
    .from("item_display")
    .select("*")
    .eq("stage", "cooling")
    .limit(limit);

  return (data as ItemDisplay[]) ?? [];
}

/**
 * 유행 목록 필터 및 정렬 조회 (Supabase item_display + item_counts RPC)
 * 날짜 계산은 상세 페이지와 동일하게 getDateRange(KST 기준)를 사용합니다.
 */
export async function getTrendsList(
  category: string = "all",
  days: 7 | 14 | 30 = 7,
  sort: string = "popular"
): Promise<ItemWithCount[]> {
  const { from: p_from, to: p_to } = getDateRange(days);

  let itemsQuery = supabase.from("item_display").select("*");
  if (category === "food" || category === "music") {
    itemsQuery = itemsQuery.eq("category", category);
  }

  const [{ data: itemsData }, { data: countsData }] = await Promise.all([
    itemsQuery,
    supabase.rpc("item_counts", { p_from, p_to }),
  ]);

  const countMap = new Map<number, number>(
    ((countsData as ItemCount[]) ?? []).map((c) => [
      c.item_id,
      Number(c.video_count) || 0,
    ])
  );

  const result: ItemWithCount[] = ((itemsData as ItemDisplay[]) ?? []).map((item) => ({
    ...item,
    video_count: countMap.get(item.id) ?? 0,
  }));

  if (sort === "name") {
    result.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  } else {
    result.sort(
      (a, b) => b.video_count - a.video_count || a.name.localeCompare(b.name, "ko")
    );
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

