import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ItemDisplay } from "@/lib/types";
import StageBadge from "@/components/StageBadge";

export const revalidate = 60;

export default async function HomePage() {
  // 1. 이번 주 가장 뜨는 유행 1개 조회
  // 우선순위: is_featured = true -> 없으면 stage = 'rising' 중 growth_rate 최대 1개
  let featuredItem: ItemDisplay | null = null;

  try {
    const { data: featuredData } = await supabase
      .from("item_display")
      .select("*")
      .eq("is_featured", true)
      .limit(1);

    if (featuredData && featuredData.length > 0) {
      featuredItem = featuredData[0] as ItemDisplay;
    } else {
      const { data: risingData } = await supabase
        .from("item_display")
        .select("*")
        .eq("stage", "rising")
        .order("growth_rate", { ascending: false, nullsFirst: false })
        .limit(1);

      if (risingData && risingData.length > 0) {
        featuredItem = risingData[0] as ItemDisplay;
      }
    }
  } catch (err) {
    console.error("대표 유행 조회 실패:", err);
  }

  // 2. 끝물 경보 목록 조회 (stage = 'cooling' 최대 5개)
  let coolingItems: ItemDisplay[] = [];
  try {
    const { data: coolingData } = await supabase
      .from("item_display")
      .select("*")
      .eq("stage", "cooling")
      .limit(5);

    if (coolingData) {
      coolingItems = coolingData as ItemDisplay[];
    }
  } catch (err) {
    console.error("끝물 경보 조회 실패:", err);
  }

  return (
    <main className="min-h-screen bg-[#F8F3E3] px-4 py-8 text-[#171512] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        {/* 헤더 */}
        <header className="mb-8 rounded-2xl border-2 border-[#171512] bg-white p-6 shadow-[6px_6px_0_#171512]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <span className="inline-block border-2 border-[#171512] bg-[#FAD85D] px-2.5 py-1 text-xs font-black shadow-[2px_2px_0_#171512] mb-2">
                Ctrl+Z 트렌드 세이프가드
              </span>
              <h1 className="text-3xl sm:text-4xl font-black tracking-[-0.04em] text-[#171512]">
                늙크크 방지 시스템
              </h1>
              <p className="mt-2 text-sm sm:text-base font-bold text-[#171512]/70">
                &ldquo;끝난 유행 꺼내 민망해지는 실수&rdquo;를 방지하는 최신 유행 판정 서비스
              </p>
            </div>
            <Link
              href="/trends"
              className="inline-flex items-center justify-center rounded-xl border-2 border-[#171512] bg-[#171512] px-5 py-3 text-sm font-black text-white shadow-[3px_3px_0_#FAD85D] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171512]"
            >
              유행 목록 전체보기 →
            </Link>
          </div>
        </header>

        {/* 이번 주 가장 뜨는 유행 (V2 하이라이트 카드) */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-2xl font-black tracking-[-0.03em] flex items-center gap-2">
              <span>🔥 이번 주 대표 유행</span>
            </h2>
            <span className="border-2 border-[#171512] bg-[#C9EA70] px-2.5 py-0.5 text-xs font-black shadow-[2px_2px_0_#171512]">
              실시간 분석
            </span>
          </div>

          {featuredItem ? (
            <Link
              href={`/trends/${featuredItem.id}`}
              className="group block rounded-2xl border-2 border-[#171512] bg-white p-5 sm:p-6 shadow-[6px_6px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[2px_2px_0_#171512]"
            >
              <div className="flex flex-col md:flex-row gap-6 items-start">
                {/* 썸네일 */}
                <div className="relative aspect-[4/3] w-full md:w-64 rounded-xl border-2 border-[#171512] bg-[#FAD85D] overflow-hidden shrink-0">
                  {featuredItem.image_url ? (
                    <img
                      src={featuredItem.image_url}
                      alt={featuredItem.name}
                      className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#171512]">
                      <span className="text-3xl">✦</span>
                      <span className="text-xs font-black">대표 이미지 준비 중</span>
                    </div>
                  )}
                </div>

                {/* 정보 */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="border-2 border-[#171512] bg-[#B9A9ED] px-2.5 py-0.5 text-xs font-black">
                      {featuredItem.category === "food" ? "음식" : "음악"}
                    </span>
                    <StageBadge stage={featuredItem.stage} />
                    {featuredItem.is_featured && (
                      <span className="border-2 border-[#171512] bg-[#FAD85D] px-2.5 py-0.5 text-xs font-black">
                        대표 선정
                      </span>
                    )}
                  </div>

                  <h3 className="text-3xl sm:text-4xl font-black tracking-[-0.04em] text-[#171512] group-hover:text-[#F58D65] transition">
                    {featuredItem.name}
                  </h3>
                  <p className="mt-3 text-sm sm:text-base font-bold text-[#171512]/80 leading-relaxed line-clamp-3">
                    {featuredItem.description || "상세 정보와 언급 추이 그래프를 확인해보세요."}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t-2 border-[#171512]/10">
                    {featuredItem.growth_rate !== null ? (
                      <span className="text-xs font-black text-[#171512]">
                        지난주 대비 언급 증가율:{" "}
                        <strong className="text-base text-[#171512]">
                          +{Math.round(featuredItem.growth_rate * 100)}%
                        </strong>
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-[#171512]/60">
                        데이터 수집 진행 중
                      </span>
                    )}
                    <span className="inline-flex items-center rounded-lg border-2 border-[#171512] bg-[#FAD85D] px-3 py-1.5 text-xs font-black shadow-[2px_2px_0_#171512]">
                      상세 데이터 보기 →
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-[#171512] bg-white p-8 text-center text-sm font-bold text-[#171512]/70">
              현재 대표 유행 데이터를 불러오는 중입니다.
            </div>
          )}
        </section>

        {/* 끝물 경보 (식는 중인 유행) */}
        <section>
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-2xl font-black tracking-[-0.03em] flex items-center gap-2">
              <span>⚠️ 끝물 경보</span>
              <span className="text-base font-bold text-[#F58D65]">/ 식는 중인 유행</span>
            </h2>
            <span className="border-2 border-[#171512] bg-[#F58D65] px-2.5 py-0.5 text-xs font-black text-[#171512] shadow-[2px_2px_0_#171512]">
              민망함 주의
            </span>
          </div>

          {coolingItems.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {coolingItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/trends/${item.id}`}
                  className="group rounded-2xl border-2 border-[#171512] bg-white p-4 shadow-[4px_4px_0_#171512] transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="border-2 border-[#171512] bg-[#B9A9ED] px-2 py-0.5 text-[11px] font-black">
                        {item.category === "food" ? "음식" : "음악"}
                      </span>
                      <StageBadge stage={item.stage} />
                    </div>
                    <h4 className="text-xl font-black tracking-[-0.03em] text-[#171512] group-hover:text-[#F58D65] transition truncate">
                      {item.name}
                    </h4>
                    <p className="mt-2 text-xs font-bold text-[#171512]/70 line-clamp-2 leading-relaxed">
                      {item.description || "언급량이 급격히 줄어들고 있는 유행입니다."}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t-2 border-[#171512]/10 flex items-center justify-between text-[11px] font-black text-[#171512]">
                    <span>추이 확인</span>
                    <span className="group-hover:translate-x-1 transition">→</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-[#171512] bg-white p-8 text-center text-sm font-bold text-[#171512]/70">
              현재 식는 중으로 감지된 유행이 없습니다.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
