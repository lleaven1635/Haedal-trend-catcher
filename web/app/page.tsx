import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { ItemDisplay } from "@/lib/types";
import StageBadge from "@/components/StageBadge";

export const revalidate = 60; // 1분 캐시 갱신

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
    <main className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <header className="mb-10 text-center sm:text-left border-b pb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              늙크크 방지 시스템
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              &ldquo;끝난 유행 꺼내 민망해지는 실수&rdquo;를 방지하는 최신 유행 판정 서비스
            </p>
          </div>
          <Link
            href="/trends"
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition"
          >
            유행 목록 전체보기 →
          </Link>
        </div>
      </header>

      <section className="space-y-8">
        {/* 이번 주 가장 뜨는 유행 */}
        <div>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-xl font-bold text-slate-900">🔥 이번 주 대표 유행</h2>
            <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              실시간 분석
            </span>
          </div>

          {featuredItem ? (
            <Link
              href={`/trends/${featuredItem.id}`}
              className="group block bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md hover:border-slate-300 transition"
            >
              <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center">
                <div className="relative w-full sm:w-44 h-44 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
                  {featuredItem.image_url ? (
                    <img
                      src={featuredItem.image_url}
                      alt={featuredItem.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                      이미지 준비 중
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {featuredItem.category === "food" ? "음식" : "음악"}
                    </span>
                    <StageBadge stage={featuredItem.stage} />
                    {featuredItem.growth_rate !== null && (
                      <span className="text-xs text-emerald-600 font-medium">
                        증가율 +{Math.round(featuredItem.growth_rate * 100)}%
                      </span>
                    )}
                  </div>
                  <h3 className="text-2xl font-bold text-slate-900 group-hover:text-blue-600 transition">
                    {featuredItem.name}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 line-clamp-2">
                    {featuredItem.description || "상세 정보를 확인해보세요."}
                  </p>
                  <div className="mt-4 text-xs text-blue-600 font-medium">
                    상세 데이터 및 영상 보기 →
                  </div>
                </div>
              </div>
            </Link>
          ) : (
            <div className="p-8 text-center bg-white border rounded-xl text-slate-500">
              현재 대표 유행 데이터를 불러오는 중입니다.
            </div>
          )}
        </div>

        {/* 끝물 경보 섹션 */}
        <div>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-xl font-bold text-slate-900">⚠️ 끝물 경보</h2>
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
              식는 중인 유행
            </span>
          </div>

          {coolingItems.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {coolingItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/trends/${item.id}`}
                  className="group bg-white border border-slate-200 rounded-xl p-4 hover:border-amber-300 hover:shadow-sm transition"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-500">
                      {item.category === "food" ? "음식" : "음악"}
                    </span>
                    <StageBadge stage={item.stage} />
                  </div>
                  <h4 className="font-semibold text-slate-900 group-hover:text-amber-700 transition truncate">
                    {item.name}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                    {item.description || "언급량이 감소하고 있는 유행입니다."}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center bg-white border rounded-xl text-slate-500 text-sm">
              현재 식는 중으로 감지된 유행이 없습니다.
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
