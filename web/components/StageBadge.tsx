import React from "react";
import { Stage, STAGE_CONFIG } from "@/lib/types";

interface StageBadgeProps {
  stage: Stage | string;
  className?: string;
  showIcon?: boolean;
}

export default function StageBadge({
  stage,
  className = "",
  showIcon = true,
}: StageBadgeProps) {
  const config = STAGE_CONFIG[stage as Stage] || {
    label: stage,
    badgeClass: "bg-white text-[#171512] border-2 border-[#171512]",
    textClass: "text-[#171512]",
    icon: "",
    description: "",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-black shadow-[2px_2px_0_#171512] ${config.badgeClass} ${className}`}
    >
      {showIcon && config.icon && <span aria-hidden="true">{config.icon}</span>}
      <span>{config.label}</span>
    </span>
  );
}
