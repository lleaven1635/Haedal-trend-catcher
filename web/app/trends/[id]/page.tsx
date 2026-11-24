import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getDailyMentionCounts,
  getTopVideosByTrend,
  getTrendById,
} from "@/lib/trends";
import { getDateRange } from "@/lib/date";
import StageBadge from "@/components/StageBadge";
import TrendMentionChart from "@/components/TrendMentionChart";
import VideoCard from "@/components/VideoCard";

interface TrendDetailPageProps {
  params: Promise<{ id: string }>;
}

export const revalidate = 60;

export default async function TrendDetailPage({ params }: TrendDetailPageProps) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id)) {
    notFound();
  }

  const itemId = Number(id);
  if (!Number.isSafeInteger(itemId)) {
    notFound();
  }

  const trendResult = await getTrendById(itemId);

  if (trendResult.status === "empty") {
    notFound();
  }

  if (trendResult.status === "error") {
    return (
      <main className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">트렌드 정보를 불러오지 못했습니다.</h1>
          <p className="mt-2 text-sm text-slate-500">{trendResult.message}</p>
          <Link href="/trends" className="inline-block mt-5 text-sm font-medium text-blue-600 hover:text-blue-700">
            목록으로 돌아가기
          </Link>
        </section>
      </main>
    );
  }

  const item = trendResult.data;

  // 2. 최근 14일 집계와 관련 영상은 독립적이므로 병렬 조회합니다.
  const { from: p_from, to: p_to } = getDateRange(14);
  const [dailyResult, videosResult] = await Promise.all([
    getDailyMentionCounts(itemId, p_from, p_to),
    getTopVideosByTrend(itemId),
  ]);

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

        {dailyResult.status === "success" ? (
          <TrendMentionChart data={dailyResult.data} />
        ) : dailyResult.status === "empty" ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            일별 집계 데이터가 없습니다.
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-sm">
            {dailyResult.message}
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

        {videosResult.status === "success" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videosResult.data.map((vid) => (
              <VideoCard key={vid.video_id} video={vid} />
            ))}
          </div>
        ) : videosResult.status === "empty" ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            등록된 관련 영상이 없습니다.
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-sm">
            {videosResult.message}
          </div>
        )}
      </section>
    </main>
  );
}
