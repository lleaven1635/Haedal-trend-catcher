export type Category = "food" | "music";

export type Stage = "rising" | "hot" | "cooling" | "pending";

export interface ItemDisplay {
  id: number;
  name: string;
  category: Category;
  description: string | null;
  image_url: string | null;
  stage: Stage;
  growth_rate: number | null;
  is_featured: boolean;
  is_evergreen: boolean;
  is_seasonal: boolean;
}

export interface ItemCount {
  item_id: number;
  /** Postgres bigint is delivered by the REST API as a JavaScript number. */
  video_count: number;
}

export interface ItemDailyCount {
  day: string;
  video_count: number;
}

export interface VideoItem {
  video_id: string;
  title: string | null;
  thumbnail_url: string | null;
  /** null means the collector has not obtained the view count yet; 0 is a real count. */
  view_count: number | null;
}

export interface ItemWithCount extends ItemDisplay {
  video_count: number;
}

export type SingleQueryResult<T> =
  | { status: "success"; data: T }
  | { status: "empty"; data: null }
  | { status: "error"; data: null; message: string };

export type CollectionQueryResult<T> =
  | { status: "success"; data: T[] }
  | { status: "empty"; data: [] }
  | { status: "error"; data: null; message: string };

export const STAGE_CONFIG: Record<
  Stage,
  { label: string; badgeClass: string; icon: string }
> = {
  rising: {
    label: "뜨는 중",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    icon: "🌱",
  },
  hot: {
    label: "한창",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    icon: "🔥",
  },
  cooling: {
    label: "식는 중",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    icon: "🍂",
  },
  pending: {
    label: "판단 보류",
    badgeClass: "bg-gray-100 text-gray-700 border-gray-200",
    icon: "⏳",
  },
};

