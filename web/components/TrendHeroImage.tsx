"use client";

import { useState } from "react";

interface TrendHeroImageProps {
  src: string | null;
  alt: string;
}

export default function TrendHeroImage({ src, alt }: TrendHeroImageProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = src?.trim();

  return (
    <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border-2 border-[#171512] bg-[#FAD85D]">
      {imageUrl && !imageFailed ? (
        <img
          src={imageUrl}
          alt={alt}
          onError={() => setImageFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-[#171512]">
          <span aria-hidden="true" className="text-4xl">✦</span>
          <span className="text-sm font-black">
            {imageFailed ? "대표 이미지를 불러올 수 없습니다." : "대표 이미지 준비 중"}
          </span>
        </div>
      )}
    </div>
  );
}
