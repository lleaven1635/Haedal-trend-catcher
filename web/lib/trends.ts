import { getSupabaseClient } from "@/lib/supabase";
import {
  CollectionQueryResult,
  ItemDailyCount,
  ItemDisplay,
  SingleQueryResult,
  VideoItem,
} from "@/lib/types";

const queryFailureMessage = "데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";

export async function getTrendById(
  itemId: number,
): Promise<SingleQueryResult<ItemDisplay>> {
  try {
    const { data, error } = await getSupabaseClient()
      .from("item_display")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();

    if (error) {
      return { status: "error", data: null, message: queryFailureMessage };
    }

    if (!data) {
      return { status: "empty", data: null };
    }

    return { status: "success", data: data as ItemDisplay };
  } catch {
    return { status: "error", data: null, message: queryFailureMessage };
  }
}

export async function getDailyMentionCounts(
  itemId: number,
  p_from: string,
  p_to: string,
): Promise<CollectionQueryResult<ItemDailyCount>> {
  try {
    const { data, error } = await getSupabaseClient().rpc("item_daily_counts", {
      p_item_id: itemId,
      p_from,
      p_to,
    });

    if (error) {
      return { status: "error", data: null, message: queryFailureMessage };
    }

    const counts = (data as ItemDailyCount[] | null) ?? [];
    return counts.length > 0
      ? { status: "success", data: counts }
      : { status: "empty", data: [] };
  } catch {
    return { status: "error", data: null, message: queryFailureMessage };
  }
}

export async function getTopVideosByTrend(
  itemId: number,
): Promise<CollectionQueryResult<VideoItem>> {
  try {
    const { data, error } = await getSupabaseClient()
      .from("videos")
      .select("video_id, title, thumbnail_url, view_count, item_videos!inner(item_id)")
      .eq("item_videos.item_id", itemId)
      .order("view_count", { ascending: false, nullsFirst: false })
      .limit(3);

    if (error) {
      return { status: "error", data: null, message: queryFailureMessage };
    }

    const videos = (data as unknown as VideoItem[] | null) ?? [];
    return videos.length > 0
      ? { status: "success", data: videos }
      : { status: "empty", data: [] };
  } catch {
    return { status: "error", data: null, message: queryFailureMessage };
  }
}
