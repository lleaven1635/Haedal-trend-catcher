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
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg bg-slate-50 border border-slate-100 px-4 py-3">
          <dt className="text-xs font-medium text-slate-500">최근 14일 총 언급 영상 수</dt>
          <dd className="mt-1 text-xl font-bold text-slate-900">{totalCount.toLocaleString()}건</dd>
        </div>
        <div className="rounded-lg bg-slate-50 border border-slate-100 px-4 py-3">
          <dt className="text-xs font-medium text-slate-500">일평균 언급 영상 수</dt>
          <dd className="mt-1 text-xl font-bold text-slate-900">{averageCount.toFixed(2)}건</dd>
        </div>
        <div className="rounded-lg bg-slate-50 border border-slate-100 px-4 py-3">
          <dt className="text-xs font-medium text-slate-500">최고 일별 언급 영상 수</dt>
          <dd className="mt-1 text-xl font-bold text-slate-900">{maxCount.toLocaleString()}건</dd>
        </div>
      </dl>

      {hasNoMentions && (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600" role="status">
          최근 14일간 집계된 언급 영상이 없습니다.
        </p>
      )}

      <div
        className="h-72 w-full"
        role="img"
        aria-label={`최근 14일 일별 영상 언급량 그래프. 총 ${totalCount}건, 일평균 ${averageCount.toFixed(2)}건, 최고 ${maxCount}건`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 12, right: 12, left: -16, bottom: 4 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tick={{ fill: "#64748b", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              interval="preserveStartEnd"
            />
            <YAxis
              allowDecimals={false}
              domain={[0, Math.max(maxCount, 1)]}
              tick={{ fill: "#64748b", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Tooltip
              labelFormatter={(_label, payload) => `날짜: ${payload[0]?.payload.day ?? "-"}`}
              formatter={(value) => [`${Number(value).toLocaleString()}건`, "영상 언급 수"]}
              contentStyle={{ borderRadius: "0.5rem", borderColor: "#cbd5e1" }}
            />
            <Line
              type="linear"
              dataKey="videoCount"
              name="영상 언급 수"
              stroke="#2563eb"
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 2, fill: "#ffffff" }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-500">가로축은 날짜, 세로축은 해당 날짜의 영상 언급 건수입니다.</p>
    </div>
  );
}
