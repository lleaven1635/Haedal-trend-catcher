import Link from "next/link";
import { MOCK_TRENDS } from "@/lib/mockData";
import StageBadge from "@/components/StageBadge";
import TrendImage from "@/components/TrendImage";

interface TrendsPageProps {
  searchParams: Promise<{
    category?: string;
    days?: string;
    sort?: string;
  }>;
}

export default async function TrendsPage({ searchParams }: TrendsPageProps) {
  const params = await searchParams;
  const currentCategory = params.category || "all";
  const currentDays = parseInt(params.days || "7", 10);
  const days: 7 | 14 | 30 = [7, 14, 30].includes(currentDays as 7 | 14 | 30)
    ? (currentDays as 7 | 14 | 30)
    : 7;
  const currentSort = params.sort || "popular"; // "popular" | "name"

  // 1. 카테고리 필터링 (DB 미연결 - 목데이터 기반)
  let filtered = MOCK_TRENDS.filter((item) => {
    if (currentCategory === "food") return item.category === "food";
    if (currentCategory === "music") return item.category === "music";
    return true;
  });

  // 2. 선택된 기간(7, 14, 30일)의 영상 수 매핑 및 정렬
  const trendList = filtered.map((item) => ({
    ...item,
    currentVideoCount: item.counts[days],
  }));

  if (currentSort === "name") {
    trendList.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  } else {
    // 기본값: 영상 많은 순
    trendList.sort((a, b) => b.currentVideoCount - a.currentVideoCount);
  }

  return (
    <main className="min-h-screen bg-[#F8F3E3] px-4 py-6 text-[#171512] sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto w-full max-w-5xl min-w-0">
        {/* 상단 네비게이션 & 헤더 */}
        <header className="mb-6">
          <nav className="mb-4">
            <Link
              href="/"
              className="inline-flex items-center rounded-lg border-2 border-[#171512] bg-white px-3 py-1.5 text-xs font-black shadow-[2px_2px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171512]"
            >
              ← 홈으로
            </Link>
          </nav>
          <div className="rounded-2xl border-2 border-[#171512] bg-white p-5 sm:p-6 shadow-[6px_6px_0_#171512]">
            <span className="inline-block border-2 border-[#171512] bg-[#FAD85D] px-2.5 py-0.5 text-xs font-black shadow-[2px_2px_0_#171512] mb-2">
              카테고리별 유행 탐색
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-[-0.04em] text-[#171512] break-words">
              유행 목록 <span className="text-[#F58D65]">/ 트렌드 랭킹</span>
            </h1>
            <p className="mt-2 text-xs sm:text-sm font-bold text-[#171512]/75">
              YouTube 언급 영상 수와 기간(7·14·30일) 필터를 적용해 식어가는 유행과 뜨는 유행을 한눈에 비교하세요.
            </p>
          </div>
        </header>

        {/* 필터 & 정렬 컨트롤 바 */}
        <section className="mb-6 rounded-2xl border-2 border-[#171512] bg-white p-4 shadow-[6px_6px_0_#171512] flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* 1. 카테고리 탭 (전체 / 음식 / 음악) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-[#171512] shrink-0">분류:</span>
              {[
                { id: "all", label: "전체 유행" },
                { id: "food", label: "음식 🍔" },
                { id: "music", label: "음악 🎵" },
              ].map((cat) => {
                const active = currentCategory === cat.id;
                return (
                  <Link
                    key={cat.id}
                    href={`/trends?category=${cat.id}&days=${days}&sort=${currentSort}`}
                    className={`rounded-lg border-2 border-[#171512] px-3.5 py-1.5 text-xs font-black transition ${
                      active
                        ? "bg-[#FAD85D] shadow-[2px_2px_0_#171512]"
                        : "bg-[#F8F3E3] text-[#171512]/80 hover:bg-[#FAD85D]/40"
                    }`}
                  >
                    {cat.label}
                  </Link>
                );
              })}
            </div>

            {/* 2. 기간 선택 (최근 7일 / 14일 / 30일) */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-[#171512] shrink-0">언급 기간:</span>
              <div className="flex items-center gap-1.5">
                {[7, 14, 30].map((d) => {
                  const active = days === d;
                  return (
                    <Link
                      key={d}
                      href={`/trends?category=${currentCategory}&days=${d}&sort=${currentSort}`}
                      className={`rounded-lg border-2 border-[#171512] px-2.5 py-1 text-xs font-black transition ${
                        active
                          ? "bg-[#171512] text-white shadow-[2px_2px_0_#FAD85D]"
                          : "bg-white text-[#171512] hover:bg-[#F8F3E3]"
                      }`}
                    >
                      최근 {d}일
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. 정렬 옵션 바 (영상 많은 순 / 가나다순) */}
          <div className="border-t-2 border-[#171512]/10 pt-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[#171512]/70">
              총 <strong className="text-[#171512] font-black">{trendList.length}</strong>개의 유행 항목
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-[#171512]/60">정렬:</span>
              <Link
                href={`/trends?category=${currentCategory}&days=${days}&sort=popular`}
                className={`font-black ${
                  currentSort === "popular"
                    ? "text-[#171512] underline underline-offset-4 decoration-2 decoration-[#FAD85D]"
                    : "text-[#171512]/50 hover:text-[#171512]"
                }`}
              >
                영상 많은 순
              </Link>
              <span className="text-slate-300">|</span>
              <Link
                href={`/trends?category=${currentCategory}&days=${days}&sort=name`}
                className={`font-black ${
                  currentSort === "name"
                    ? "text-[#171512] underline underline-offset-4 decoration-2 decoration-[#FAD85D]"
                    : "text-[#171512]/50 hover:text-[#171512]"
                }`}
              >
                이름순
              </Link>
            </div>
          </div>
        </section>

        {/* 유행 카드 그리드 리스트 */}
        {trendList.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {trendList.map((item) => (
              <Link
                key={item.id}
                href={`/trends/${item.id}`}
                className="group rounded-2xl border-2 border-[#171512] bg-white overflow-hidden shadow-[4px_4px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none flex flex-col justify-between focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171512]"
              >
                <div>
                  {/* 카드 썸네일 (TrendImage 안전 폴백 컴포넌트) */}
                  <div className="relative aspect-[4/3] w-full border-b-2 border-[#171512] bg-[#FAD85D] overflow-hidden">
                    <TrendImage
                      src={item.image_url}
                      alt={item.name}
                      aspectRatio="aspect-[4/3]"
                      className="border-none rounded-none"
                    />
                    <div className="absolute top-2.5 left-2.5">
                      <span className="border-2 border-[#171512] bg-[#B9A9ED] px-2 py-0.5 text-[10px] font-black shadow-[1px_1px_0_#171512]">
                        {item.category === "food" ? "음식" : "음악"}
                      </span>
                    </div>
                    <div className="absolute top-2.5 right-2.5">
                      <StageBadge stage={item.stage} />
                    </div>
                  </div>

                  {/* 카드 텍스트 내용 */}
                  <div className="p-4">
                    <h3 className="text-xl font-black tracking-[-0.03em] text-[#171512] group-hover:text-[#F58D65] transition truncate">
                      {item.name}
                    </h3>
                    <p className="mt-1.5 text-xs font-bold text-[#171512]/70 line-clamp-2 leading-relaxed break-words">
                      {item.description || "등록된 한 줄 설명이 없습니다."}
                    </p>
                  </div>
                </div>

                {/* 카드 하단 메트릭 및 링크 */}
                <div className="p-4 pt-0">
                  <div className="border-t-2 border-[#171512]/10 pt-3 flex items-center justify-between">
                    <span className="text-xs font-black text-[#171512]">
                      최근 {days}일 언급:{" "}
                      <strong className="text-sm font-black text-[#171512]">
                        {item.currentVideoCount.toLocaleString()}개
                      </strong>
                    </span>
                    <span className="inline-block rounded-md border-2 border-[#171512] bg-[#F8F3E3] px-2 py-0.5 text-[10px] font-black group-hover:bg-[#FAD85D] transition">
                      상세 보기 →
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-[#171512] bg-white p-12 text-center text-sm font-bold text-[#171512]/70 shadow-[4px_4px_0_#171512]">
            선택한 조건에 해당하는 유행 항목이 없습니다.
          </div>
        )}
      </div>
    </main>
  );
}
