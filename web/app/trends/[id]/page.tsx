import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getDailyMentionCounts,
  getTopVideosByTrend,
  getTrendById,
} from "@/lib/trends";
import type { Stage } from "@/lib/types";
import { getDateRange } from "@/lib/date";
import TrendMentionChart from "@/components/TrendMentionChart";
import VideoCard from "@/components/VideoCard";
import TrendHeroImage from "@/components/TrendHeroImage";

interface TrendDetailPageProps {
  params: Promise<{ id: string }>;
}

export const revalidate = 60;

const STAGE_DETAIL_CONFIG: Record<
  Stage,
  { label: string; description: string; textClass: string }
> = {
  rising: {
    label: "뜨는 중",
    description: "언급량이 늘어나며 주목받고 있는 유행입니다.",
    textClass: "text-[#C9EA70]",
  },
  hot: {
    label: "한창",
    description: "지금 가장 활발하게 언급되고 있는 유행입니다.",
    textClass: "text-[#FAD85D]",
  },
  cooling: {
    label: "식는 중",
    description: "언급량이 줄어들고 있어 확인이 필요한 유행입니다.",
    textClass: "text-[#F58D65]",
  },
  pending: {
    label: "판단 보류",
    description: "현재 수집된 데이터만으로는 단계를 판단하기 어렵습니다.",
    textClass: "text-[#B9A9ED]",
  },
};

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
      <main className="min-h-screen bg-[#F8F3E3] px-4 py-8 text-[#171512] sm:px-6 lg:px-8">
        <section className="mx-auto max-w-5xl rounded-2xl border-2 border-[#171512] bg-white p-6 text-center shadow-[6px_6px_0_#171512]">
          <h1 className="text-xl font-black">트렌드 정보를 불러오지 못했습니다.</h1>
          <p className="mt-2 text-sm text-[#171512]/70">{trendResult.message}</p>
          <Link href="/trends" className="mt-5 inline-block rounded-lg border-2 border-[#171512] bg-[#FAD85D] px-4 py-2 text-sm font-black shadow-[3px_3px_0_#171512] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171512]">
            목록으로 돌아가기
          </Link>
        </section>
      </main>
    );
  }

  const item = trendResult.data;
  const stageConfig = STAGE_DETAIL_CONFIG[item.stage];

  // 2. 최근 14일 집계와 관련 영상은 독립적이므로 병렬 조회합니다.
  const { from: p_from, to: p_to } = getDateRange(14);
  const [dailyResult, videosResult] = await Promise.all([
    getDailyMentionCounts(itemId, p_from, p_to),
    getTopVideosByTrend(itemId),
  ]);

  return (
    <main className="min-h-screen bg-[#F8F3E3] px-4 py-5 text-[#171512] sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto w-full max-w-5xl min-w-0">
      {/* 상단 네비게이션 */}
      <nav className="mb-5">
        <Link
          href="/trends"
          className="inline-flex items-center rounded-lg border-2 border-[#171512] bg-white px-3 py-2 text-sm font-black shadow-[3px_3px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171512]"
        >
          ← 목록으로 돌아가기
        </Link>
      </nav>

      {/* 기본 정보 카드 */}
      <section className="mb-6 rounded-2xl border-2 border-[#171512] bg-white p-4 shadow-[6px_6px_0_#171512] sm:p-6">
        <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start">
          <div className="w-full shrink-0 md:w-56">
            <TrendHeroImage src={item.image_url} alt={item.name} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="border-2 border-[#171512] bg-[#B9A9ED] px-2.5 py-1 text-xs font-black">
                {item.category === "food" ? "음식" : "음악"}
              </span>
              {item.is_featured && (
                <span className="border-2 border-[#171512] bg-[#FAD85D] px-2.5 py-1 text-xs font-black">
                  대표 유행
                </span>
              )}
            </div>

            <h1 className="mt-1 break-words text-4xl font-black leading-[0.95] tracking-[-0.04em] sm:text-5xl">
              {item.name}
            </h1>
            <p className="mt-4 break-words text-sm leading-relaxed text-[#171512]/80 sm:text-base">
              {item.description || "등록된 설명이 없습니다."}
            </p>
          </div>
        </div>
      </section>

      {/* 현재 유행 단계 */}
      <section className="mb-6 rounded-2xl border-2 border-[#171512] bg-[#171512] p-4 text-white shadow-[6px_6px_0_#171512] sm:p-6">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-black tracking-[0.12em] text-white/70">현재 유행 단계</p>
            <h2 className={`mt-2 text-4xl font-black tracking-[-0.04em] sm:text-5xl ${stageConfig.textClass}`}>
              {stageConfig.label}
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-white/80">{stageConfig.description}</p>
          </div>
          {item.growth_rate !== null && (
            <div className="rounded-xl border-2 border-white bg-white px-4 py-3 text-[#171512] sm:min-w-48">
              <p className="text-[11px] font-black tracking-wide">지난주 대비 언급 채널 증가율</p>
              <p className="mt-1 text-3xl font-black">
                {item.growth_rate > 0 ? "+" : ""}
                {Math.round(item.growth_rate * 100)}%
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 날짜별 언급 영상 수 추이 (그래프) - B 담당 영역 */}
      <section className="mb-6 min-w-0 rounded-2xl border-2 border-[#171512] bg-white p-4 shadow-[6px_6px_0_#171512] sm:p-6">
        <h2 className="text-2xl font-black tracking-[-0.03em]">
          일별 영상 언급 추이 <span className="text-[#F58D65]">/ 최근 14일</span>
        </h2>
        <p className="mb-5 mt-2 text-xs font-medium text-[#171512]/70">
          한국 시간(Asia/Seoul) 기준 영상 게시일별 언급 수
        </p>

        {dailyResult.status === "success" ? (
          <TrendMentionChart data={dailyResult.data} />
        ) : dailyResult.status === "empty" ? (
          <div className="rounded-xl border-2 border-dashed border-[#171512] bg-[#F8F3E3] p-6 text-center text-sm font-bold text-[#171512]/70">
            일별 집계 데이터가 없습니다.
          </div>
        ) : (
          <div className="rounded-xl border-2 border-[#171512] bg-[#F58D65] p-6 text-center text-sm font-bold text-[#171512]">
            {dailyResult.message}
          </div>
        )}
      </section>

      {/* 관련 영상 3개 - B 담당 영역 */}
      <section className="min-w-0 rounded-2xl border-2 border-[#171512] bg-white p-4 shadow-[6px_6px_0_#171512] sm:p-6">
        <h2 className="text-2xl font-black tracking-[-0.03em]">
          관련 YouTube 영상 <span className="text-[#B9A9ED]">/ TOP 3</span>
        </h2>
        <p className="mb-5 mt-2 text-xs font-medium text-[#171512]/70">
          유튜브 조회수가 높은 순서로 정렬된 관련 영상입니다.
        </p>

        {videosResult.status === "success" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videosResult.data.map((vid) => (
              <VideoCard key={vid.video_id} video={vid} />
            ))}
          </div>
        ) : videosResult.status === "empty" ? (
          <div className="rounded-xl border-2 border-dashed border-[#171512] bg-[#F8F3E3] p-6 text-center text-sm font-bold text-[#171512]/70">
            등록된 관련 영상이 없습니다.
          </div>
        ) : (
          <div className="rounded-xl border-2 border-[#171512] bg-[#F58D65] p-6 text-center text-sm font-bold text-[#171512]">
            {videosResult.message}
          </div>
        )}
      </section>
      </div>
    </main>
  );
}
