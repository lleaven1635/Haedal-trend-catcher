"use client";

import { useState } from "react";

interface TrendImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  aspectRatio?: string;
}

/**
 * 외부 플레이스홀더 서비스(placehold.co 등)의 한글/특수문자 폰트 깨짐 문제를 방지하기 위해
 * 브라우저 시스템 폰트를 사용하는 깨끗한 SVG 데이터 URI를 생성합니다.
 */
function getSvgPlaceholder(text: string): string {
  const safeText = text.replace(/[<>&"]/g, "").trim() || "트렌드";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
    <rect width="100%" height="100%" fill="#FAD85D"/>
    <text x="50%" y="42%" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="44" fill="#171512" text-anchor="middle" dominant-baseline="middle">✦</text>
    <text x="50%" y="62%" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="28" fill="#171512" text-anchor="middle" dominant-baseline="middle">${safeText}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default function TrendImage({
  src,
  alt,
  className = "",
  aspectRatio = "aspect-[4/3]",
}: TrendImageProps) {
  const [hasError, setHasError] = useState(false);
  const trimmed = src?.trim();

  // placehold.co 등 외부 플레이스홀더는 한글 폰트 미지원으로 깨지므로 인라인 SVG로 대체
  const isExternalPlaceholder = trimmed ? trimmed.includes("placehold.co") : false;
  const imageSrc =
    !trimmed || hasError || isExternalPlaceholder
      ? getSvgPlaceholder(alt)
      : trimmed;

  return (
    <div
      className={`relative ${aspectRatio} w-full rounded-xl border-2 border-[#171512] bg-[#FAD85D] overflow-hidden shrink-0 ${className}`}
    >
      <img
        src={imageSrc}
        alt={alt}
        onError={() => setHasError(true)}
        className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
      />
    </div>
  );
}
