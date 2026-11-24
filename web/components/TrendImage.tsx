"use client";

import { useState } from "react";

interface TrendImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  aspectRatio?: string;
}

export default function TrendImage({
  src,
  alt,
  className = "",
  aspectRatio = "aspect-[4/3]",
}: TrendImageProps) {
  const [hasError, setHasError] = useState(false);
  const validUrl = src?.trim();

  return (
    <div
      className={`relative ${aspectRatio} w-full rounded-xl border-2 border-[#171512] bg-[#FAD85D] overflow-hidden shrink-0 ${className}`}
    >
      {validUrl && !hasError ? (
        <img
          src={validUrl}
          alt={alt}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center text-[#171512]">
          <span className="text-3xl" aria-hidden="true">✦</span>
          <span className="text-xs font-black">
            {hasError ? "이미지 불러오기 실패" : "대표 이미지 준비 중"}
          </span>
        </div>
      )}
    </div>
  );
}

