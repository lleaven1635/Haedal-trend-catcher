"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ItemDailyCount } from "@/lib/types";

interface TrendMentionChartProps {
  data: ItemDailyCount[];
}

function formatDate(day: string): string {
  return day.slice(5).replace("-", "/");
}

export default function TrendMentionChart({ data }: TrendMentionChartProps) {
  if (data.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        일별 집계 데이터가 없습니다.
      </div>
    );
  }

  const totalCount = data.reduce((sum, item) => sum + item.video_count, 0);
  const maxCount = Math.max(...data.map((item) => item.video_count), 0);
  const averageCount = totalCount / data.length;
  const chartData = data.map((item) => ({
    day: item.day,
    label: formatDate(item.day),
    videoCount: item.video_count,
  }));
  const hasNoMentions = totalCount === 0;

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border-2 border-[#171512] bg-[#FAD85D] px-4 py-3 shadow-[3px_3px_0_#171512]">
          <dt className="text-xs font-black text-[#171512]/70">최근 14일 총 언급 영상 수</dt>
          <dd className="mt-1 text-2xl font-black text-[#171512]">{totalCount.toLocaleString()}건</dd>
        </div>
        <div className="rounded-xl border-2 border-[#171512] bg-[#B9A9ED] px-4 py-3 shadow-[3px_3px_0_#171512]">
          <dt className="text-xs font-black text-[#171512]/70">일평균 언급 영상 수</dt>
          <dd className="mt-1 text-2xl font-black text-[#171512]">{averageCount.toFixed(2)}건</dd>
        </div>
        <div className="rounded-xl border-2 border-[#171512] bg-[#C9EA70] px-4 py-3 shadow-[3px_3px_0_#171512]">
          <dt className="text-xs font-black text-[#171512]/70">최고 일별 언급 영상 수</dt>
          <dd className="mt-1 text-2xl font-black text-[#171512]">{maxCount.toLocaleString()}건</dd>
        </div>
      </dl>

      {hasNoMentions && (
        <p className="rounded-xl border-2 border-[#171512] bg-[#F8F3E3] px-4 py-3 text-sm font-bold text-[#171512]" role="status">
          최근 14일간 집계된 언급 영상이 없습니다.
        </p>
      )}

      <div
        className="h-64 w-full min-w-0 rounded-xl border-2 border-[#171512] bg-[#F8F3E3] p-2 sm:h-80 sm:p-3"
        style={{ width: "100%", minWidth: 0 }}
        role="img"
        aria-label={`최근 14일 일별 영상 언급량 그래프. 총 ${totalCount}건, 일평균 ${averageCount.toFixed(2)}건, 최고 ${maxCount}건`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid stroke="#d6cfbd" strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tick={{ fill: "#171512", fontSize: 11, fontWeight: 700 }}
              tickLine={false}
              axisLine={{ stroke: "#171512", strokeWidth: 2 }}
              interval="preserveStartEnd"
            />
            <YAxis
              allowDecimals={false}
              domain={[0, Math.max(maxCount, 1)]}
              tick={{ fill: "#171512", fontSize: 11, fontWeight: 700 }}
              tickLine={false}
              axisLine={{ stroke: "#171512", strokeWidth: 2 }}
              width={36}
            />
            <Tooltip
              labelFormatter={(_label, payload) => `날짜: ${payload[0]?.payload.day ?? "-"}`}
              formatter={(value) => [`${Number(value).toLocaleString()}건`, "영상 언급 수"]}
              contentStyle={{ border: "2px solid #171512", borderRadius: 12, backgroundColor: "#F8F3E3", color: "#171512", fontWeight: 700 }}
            />
            <Line
              type="linear"
              dataKey="videoCount"
              name="영상 언급 수"
              stroke="#171512"
              strokeWidth={3}
              dot={{ r: 4, stroke: "#171512", strokeWidth: 2, fill: "#F58D65" }}
              activeDot={{ r: 6, stroke: "#171512", strokeWidth: 2, fill: "#FAD85D" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs font-medium text-[#171512]/70">가로축은 날짜, 세로축은 해당 날짜의 영상 언급 건수입니다.</p>
    </div>
  );
}
