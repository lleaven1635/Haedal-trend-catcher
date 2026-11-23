import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ItemDisplay, ItemCount, ItemWithCount } from "@/lib/types";
import { getDateRange } from "@/lib/date";
import StageBadge from "@/components/StageBadge";

interface TrendsPageProps {
  searchParams: Promise<{
    category?: string;
    days?: string;
  }>;
}

export const revalidate = 60;

export default async function TrendsPage({ searchParams }: TrendsPageProps) {
  const params = await searchParams;
  const currentCategory = params.category || "all";
  const currentDays = parseInt(params.days || "7", 10);
  const days = [7, 14, 30].includes(currentDays) ? currentDays : 7;

  // 1. 기간 계산 (한국 시간 기준)
  const { from: p_from, to: p_to } = getDateRange(days);

  // 2. item_display 조회 (카테고리 필터)
  let itemsQuery = supabase.from("item_display").select("*");
  if (currentCategory === "food" || currentCategory === "music") {
    itemsQuery = itemsQuery.eq("category", currentCategory);
  }

  const [itemsRes, countsRes] = await Promise.all([
    itemsQuery,
    supabase.rpc("item_counts", { p_from, p_to }),
  ]);

  const items: ItemDisplay[] = (itemsRes.data as ItemDisplay[]) || [];
  const counts: ItemCount[] = (countsRes.data as ItemCount[]) || [];

  // 3. counts 매핑 (item_id -> video_count)
  const countMap = new Map<number, number>();
  for (const c of counts) {
    countMap.set(c.item_id, c.video_count);
  }

  // 4. item_display + item_counts 결합 및 정렬 (영상 수 내림차순)
  const trendList: ItemWithCount[] = items.map((item) => ({
    ...item,
    video_count: countMap.get(item.id) || 0,
  }));

  trendList.sort((a, b) => b.video_count - a.video_count);

  return (
    <main className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
      {/* 헤더 */}
      <header className="mb-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="text-sm font-medium text-slate-500 hover:text-slate-800 transition"
          >
            ← 홈으로
          </Link>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 mt-2">유행 목록</h1>
        <p className="mt-1 text-sm text-slate-600">
          YouTube 최근 언급 영상 수 기준 유행 트렌드 및 단계별 현황
        </p>
      </header>

      {/* 필터 바 */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* 카테고리 필터 */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <Link
            href={`/trends?category=all&days=${days}`}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
              currentCategory === "all"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            전체
          </Link>
          <Link
            href={`/trends?category=food&days=${days}`}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
              currentCategory === "food"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            음식 🍔
          </Link>
          <Link
            href={`/trends?category=music&days=${days}`}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
              currentCategory === "music"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            음악 🎵
          </Link>
        </div>

        {/* 기간 필터 */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">집계 기간:</span>
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {[7, 14, 30].map((d) => (
              <Link
                key={d}
                href={`/trends?category=${currentCategory}&days=${d}`}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  days === d
                    ? "bg-white text-slate-900 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                최근 {d}일
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* 목록 리스트 */}
      {trendList.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {trendList.map((item) => (
            <Link
              key={item.id}
              href={`/trends/${item.id}`}
              className="group bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-slate-300 hover:shadow-md transition flex flex-col"
            >
              <div className="relative w-full h-44 bg-slate-100 overflow-hidden">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                    이미지 없음
                  </div>
                )}
                <div className="absolute top-3 left-3 flex gap-1">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-sm">
                    {item.category === "food" ? "음식" : "음악"}
                  </span>
                </div>
                <div className="absolute top-3 right-3">
                  <StageBadge stage={item.stage} />
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg group-hover:text-blue-600 transition truncate">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                    {item.description || "설명이 등록되지 않은 유행 항목입니다."}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    언급 영상:{" "}
                    <strong className="text-slate-900 font-bold">
                      {item.video_count.toLocaleString()}건
                    </strong>
                  </span>
                  <span className="text-blue-600 font-medium group-hover:translate-x-0.5 transition">
                    상세보기 →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="p-12 text-center bg-white border rounded-2xl text-slate-500">
          선택한 조건에 해당하는 유행 항목이 없습니다.
        </div>
      )}
    </main>
  );
}
