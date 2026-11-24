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
    <main className="min-h-screen bg-[#F8F3E3] px-4 py-8 text-[#171512] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        {/* 상단 네비게이션 & 헤더 */}
        <header className="mb-6">
          <nav className="mb-4">
            <Link
              href="/"
              className="inline-flex items-center rounded-lg border-2 border-[#171512] bg-white px-3 py-1.5 text-xs font-black shadow-[2px_2px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none"
            >
              ← 홈으로
            </Link>
          </nav>
          <div className="rounded-2xl border-2 border-[#171512] bg-white p-6 shadow-[6px_6px_0_#171512]">
            <h1 className="text-3xl sm:text-4xl font-black tracking-[-0.04em] text-[#171512]">
              유행 목록 <span className="text-[#F58D65]">/ 트렌드 랭킹</span>
            </h1>
            <p className="mt-2 text-sm font-bold text-[#171512]/70">
              YouTube 최근 언급 영상 수 기준으로 집계된 카테고리별 유행 현황입니다.
            </p>
          </div>
        </header>

        {/* 필터 바 (카테고리 & 기간) */}
        <section className="mb-8 rounded-2xl border-2 border-[#171512] bg-white p-4 shadow-[6px_6px_0_#171512] flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* 카테고리 탭 */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "전체 유행" },
              { id: "food", label: "음식 🍔" },
              { id: "music", label: "음악 🎵" },
            ].map((cat) => {
              const active = currentCategory === cat.id;
              return (
                <Link
                  key={cat.id}
                  href={`/trends?category=${cat.id}&days=${days}`}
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

          {/* 기간 필터 */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#171512]">언급 기간:</span>
            <div className="flex items-center gap-1.5">
              {[7, 14, 30].map((d) => {
                const active = days === d;
                return (
                  <Link
                    key={d}
                    href={`/trends?category=${currentCategory}&days=${d}`}
                    className={`rounded-lg border-2 border-[#171512] px-2.5 py-1 text-xs font-black transition ${
                      active
                        ? "bg-[#171512] text-white shadow-[2px_2px_0_#FAD85D]"
                        : "bg-white text-[#171512] hover:bg-slate-100"
                    }`}
                  >
                    최근 {d}일
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* 목록 리스트 */}
        {trendList.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {trendList.map((item) => (
              <Link
                key={item.id}
                href={`/trends/${item.id}`}
                className="group rounded-2xl border-2 border-[#171512] bg-white overflow-hidden shadow-[4px_4px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none flex flex-col justify-between"
              >
                <div>
                  {/* 카드 썸네일 */}
                  <div className="relative aspect-[4/3] w-full border-b-2 border-[#171512] bg-[#FAD85D] overflow-hidden">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#171512]">
                        <span className="text-2xl">✦</span>
                        <span className="text-xs font-black">이미지 없음</span>
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5">
                      <span className="border-2 border-[#171512] bg-[#B9A9ED] px-2 py-0.5 text-[10px] font-black shadow-[1px_1px_0_#171512]">
                        {item.category === "food" ? "음식" : "음악"}
                      </span>
                    </div>
                    <div className="absolute top-2.5 right-2.5">
                      <StageBadge stage={item.stage} />
                    </div>
                  </div>

                  {/* 카드 내용 */}
                  <div className="p-4">
                    <h3 className="text-xl font-black tracking-[-0.03em] text-[#171512] group-hover:text-[#F58D65] transition truncate">
                      {item.name}
                    </h3>
                    <p className="mt-2 text-xs font-bold text-[#171512]/70 line-clamp-2 leading-relaxed">
                      {item.description || "등록된 한 줄 설명이 없습니다."}
                    </p>
                  </div>
                </div>

                {/* 카드 하단 메트릭 */}
                <div className="p-4 pt-0">
                  <div className="border-t-2 border-[#171512]/10 pt-3 flex items-center justify-between">
                    <span className="text-xs font-black text-[#171512]">
                      언급 영상:{" "}
                      <strong className="text-sm text-[#171512]">
                        {item.video_count.toLocaleString()}개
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
          <div className="rounded-2xl border-2 border-dashed border-[#171512] bg-white p-12 text-center text-sm font-bold text-[#171512]/70">
            선택한 조건에 해당하는 유행 항목이 없습니다.
          </div>
        )}
      </div>
    </main>
  );
}
