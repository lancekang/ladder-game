import type { Metadata } from "next";
import { DesignGuide } from "@/components/design-guide";

export const metadata: Metadata = {
  title: "디자인 시스템",
  description: "DFLUID ARCADE 색상 토큰, 아케이드 무대 규칙, 타이포그래피, 컴포넌트, 접근성 컨벤션 가이드",
};

export default function DesignSystemPage() {
  return <DesignGuide />;
}
