"use client";

import { useState } from "react";
import type { VideoItem } from "@/lib/types";

interface VideoCardProps {
  video: VideoItem;
}

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const SEED_VIDEO_ID_PATTERN = /^seed\d+$/i;

function normalizeText(value: string | null): string | null {
  const normalized = value?.trim();
  return normalized || null;
}

export function getYouTubeWatchUrl(videoId: string): string | null {
  if (!YOUTUBE_VIDEO_ID_PATTERN.test(videoId)) {
    return null;
  }

  const url = new URL("https://www.youtube.com/watch");
  url.searchParams.set("v", videoId);
  return url.toString();
}

export function formatViewCount(viewCount: number | null): string {
  if (viewCount === null || !Number.isFinite(viewCount) || viewCount < 0) {
    return "조회수 미수집";
  }

  return `조회수 ${new Intl.NumberFormat("ko-KR").format(viewCount)}회`;
}

export default function VideoCard({ video }: VideoCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const title = normalizeText(video.title) || "제목 정보 없음";
  const thumbnailUrl = normalizeText(video.thumbnail_url);
  const videoId = video.video_id.trim();
  const watchUrl = getYouTubeWatchUrl(videoId);
  const isSeedVideo = SEED_VIDEO_ID_PATTERN.test(videoId);
  const showThumbnail = Boolean(thumbnailUrl) && !imageFailed;
  const cardClassName =
    "group block overflow-hidden rounded-xl border-2 border-[#171512] bg-white shadow-[4px_4px_0_#171512] transition";

  const content = (
    <>
      <div className="relative aspect-video w-full overflow-hidden border-b-2 border-[#171512] bg-[#FAD85D]">
        {showThumbnail ? (
          <img
            src={thumbnailUrl ?? undefined}
            alt={title}
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-3 text-center text-xs font-bold text-[#171512]">
            <span aria-hidden="true" className="text-lg">▶</span>
            <span>{imageFailed ? "썸네일을 불러올 수 없습니다." : "썸네일 없음"}</span>
          </div>
        )}
      </div>
      <div className="p-3">
        <h3 title={title} className="line-clamp-2 text-sm font-black text-[#171512] transition group-hover:text-[#F58D65]">
          {title}
        </h3>
        <p className="mt-2 text-[11px] font-bold text-[#171512]/70">{formatViewCount(video.view_count)}</p>
        {watchUrl && (
          <p className="mt-2 text-[11px] font-black text-[#171512]">YouTube에서 보기 ↗</p>
        )}
        {isSeedVideo && (
          <p className="mt-2 inline-block border border-[#171512] bg-[#B9A9ED] px-1.5 py-0.5 text-[11px] font-black text-[#171512]">테스트용 영상</p>
        )}
        {!isSeedVideo && !watchUrl && (
          <p className="mt-2 text-[11px] font-bold text-[#171512]/70">영상 링크 없음</p>
        )}
      </div>
    </>
  );

  if (!watchUrl) {
    return <article className={cardClassName}>{content}</article>;
  }

  return (
    <a
      href={watchUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${title} YouTube 영상 새 탭에서 열기`}
      className={`${cardClassName} hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171512]`}
    >
      {content}
    </a>
  );
}
