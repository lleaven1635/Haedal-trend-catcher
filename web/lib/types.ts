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

/**
 * V2 Neo-brutalism 디자인 토큰 기반 단계 설정
 */
export const STAGE_CONFIG: Record<
  Stage,
  { label: string; badgeClass: string; textClass: string; icon: string; description: string }
> = {
  rising: {
    label: "뜨는 중",
    badgeClass: "bg-[#C9EA70] text-[#171512] border-2 border-[#171512]",
    textClass: "text-[#C9EA70]",
    icon: "🌱",
    description: "언급량이 늘어나며 주목받고 있는 유행입니다.",
  },
  hot: {
    label: "한창",
    badgeClass: "bg-[#FAD85D] text-[#171512] border-2 border-[#171512]",
    textClass: "text-[#FAD85D]",
    icon: "🔥",
    description: "지금 가장 활발하게 언급되고 있는 유행입니다.",
  },
  cooling: {
    label: "식는 중",
    badgeClass: "bg-[#F58D65] text-[#171512] border-2 border-[#171512]",
    textClass: "text-[#F58D65]",
    icon: "🍂",
    description: "언급량이 줄어들고 있어 확인이 필요한 유행입니다.",
  },
  pending: {
    label: "판단 보류",
    badgeClass: "bg-[#B9A9ED] text-[#171512] border-2 border-[#171512]",
    textClass: "text-[#B9A9ED]",
    icon: "⏳",
    description: "현재 수집된 데이터만으로는 단계를 판단하기 어렵습니다.",
  },
};
