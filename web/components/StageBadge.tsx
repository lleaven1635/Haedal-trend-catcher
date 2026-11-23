import React from "react";
import { Stage, STAGE_CONFIG } from "@/lib/types";

interface StageBadgeProps {
  stage: Stage | string;
  className?: string;
}

export default function StageBadge({ stage, className = "" }: StageBadgeProps) {
  const config = STAGE_CONFIG[stage as Stage] || {
    label: stage,
    badgeClass: "bg-gray-100 text-gray-700 border-gray-200",
    icon: "",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${config.badgeClass} ${className}`}
    >
      <span>{config.icon}</span>
      <span>{config.label}</span>
    </span>
  );
}

