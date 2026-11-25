import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ItemDisplay, VideoItem, ItemDailyCount } from "@/lib/types";
import { getDateRange } from "@/lib/date";
import StageBadge from "@/components/StageBadge";

interface TrendDetailPageProps {
  params: Promise<{ id: string }>;
}

export const revalidate = 60;

export default async function TrendDetailPage({ params }: TrendDetailPageProps) {
  const { id } = await params;
  const itemId = parseInt(id, 10);

  if (isNaN(itemId)) {
    notFound();
  }

  // 1. 기본 유행 정보 조회 (item_display)
  const { data: itemData, error: itemError } = await supabase
    .from("item_display")
    .select("*")
    .eq("id", itemId)
    .single();

  if (itemError || !itemData) {
    notFound();
  }

  const item = itemData as ItemDisplay;

  // 2. 최근 14일 일별 영상 언급 추이 데이터 (item_daily_counts)
  const { from: p_from, to: p_to } = getDateRange(14);
  const { data: dailyData } = await supabase.rpc("item_daily_counts", {
    p_item_id: itemId,
    p_from,
    p_to,
  });
  const dailyCounts: ItemDailyCount[] = (dailyData as ItemDailyCount[]) || [];

  // 3. 관련 영상 최대 3개 조회 (조회수 높은 순)
  const { data: videoData } = await supabase
    .from("videos")
    .select("video_id, title, thumbnail_url, view_count, item_videos!inner(item_id)")
    .eq("item_videos.item_id", itemId)
    .order("view_count", { ascending: false })
    .limit(3);

  const videos: VideoItem[] = (videoData as unknown as VideoItem[]) || [];

  return (
    <main className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      {/* 상단 네비게이션 */}
      <nav className="mb-6">
        <Link
          href="/trends"
          className="text-sm font-medium text-slate-500 hover:text-slate-800 transition"
        >
          ← 목록으로 돌아가기
        </Link>
      </nav>

      {/* 기본 정보 카드 */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm mb-8">
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          <div className="w-full sm:w-48 h-48 rounded-xl bg-slate-100 overflow-hidden flex-shrink-0">
            {item.image_url ? (
              <img
                src={item.image_url}
                alt={item.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                이미지 준비 중
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {item.category === "food" ? "음식" : "음악"}
              </span>
              <StageBadge stage={item.stage} />
              {item.is_featured && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                  대표 유행
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold text-slate-900">{item.name}</h1>
            <p className="mt-3 text-slate-600 text-sm sm:text-base leading-relaxed">
              {item.description || "등록된 설명이 없습니다."}
            </p>

            {item.growth_rate !== null && (
              <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
                지난주 대비 언급 채널 증가율:{" "}
                <strong
                  className={
                    item.growth_rate >= 0 ? "text-emerald-600" : "text-amber-600"
                  }
                >
                  {item.growth_rate >= 0 ? "+" : ""}
                  {Math.round(item.growth_rate * 100)}%
                </strong>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 날짜별 언급 영상 수 추이 (그래프) - B 담당 영역 */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm mb-8">
        <h2 className="text-xl font-bold text-slate-900 mb-2">
          📊 일별 영상 언급 추이 (최근 14일)
        </h2>
        <p className="text-xs text-slate-500 mb-6">
          한국 시간(Asia/Seoul) 기준 영상 게시일별 언급 수
        </p>

        {dailyCounts.length > 0 ? (
          <div className="space-y-2">
            <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-6 pb-2 px-2 border-b border-slate-200">
              {dailyCounts.map((d) => {
                const maxCount = Math.max(...dailyCounts.map((x) => x.video_count), 1);
                const heightPercent = Math.round((d.video_count / maxCount) * 100);
                return (
                  <div
                    key={d.day}
                    className="flex-1 flex flex-col items-center gap-1 group relative h-full justify-end"
                  >
                    <div
                      style={{ height: `${Math.max(heightPercent, 4)}%` }}
                      className="w-full bg-blue-500 group-hover:bg-blue-600 rounded-t transition"
                    />
                    <span className="text-[10px] text-slate-400 rotate-45 sm:rotate-0 origin-left mt-1">
                      {d.day.slice(5)}
                    </span>
                    {/* 툴팁 */}
                    <div className="absolute -top-7 hidden group-hover:block bg-slate-900 text-white text-[10px] py-0.5 px-1.5 rounded whitespace-nowrap shadow-sm z-10">
                      {d.day}: {d.video_count}건
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="text-right text-[11px] text-slate-400">
              * 차트 라이브러리(Recharts 등) 연결 가능 (B 담당 상세 개선 항목)
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-sm">
            해당 기간 동안 수집된 언급 영상이 없습니다.
          </div>
        )}
      </section>

      {/* 관련 영상 3개 - B 담당 영역 */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 mb-2">
          🎬 관련 YouTube 영상 (최대 3개)
        </h2>
        <p className="text-xs text-slate-500 mb-6">
          유튜브 조회수가 높은 순서로 정렬된 관련 영상입니다.
        </p>

        {videos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {videos.map((vid) => (
              <a
                key={vid.video_id}
                href={`https://www.youtube.com/watch?v=${vid.video_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group block border border-slate-200 rounded-xl overflow-hidden hover:border-slate-400 transition"
              >
                <div className="relative w-full h-32 bg-slate-100 overflow-hidden">
                  {vid.thumbnail_url ? (
                    <img
                      src={vid.thumbnail_url}
                      alt={vid.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                      썸네일 없음
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <h4 className="text-xs font-semibold text-slate-900 line-clamp-2 group-hover:text-blue-600 transition">
                    {vid.title}
                  </h4>
                  <div className="mt-2 text-[11px] text-slate-500">
                    조회수 {vid.view_count.toLocaleString()}회
                  </div>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-sm">
            등록된 관련 영상이 없습니다.
          </div>
        )}
      </section>
    </main>
  );
}
