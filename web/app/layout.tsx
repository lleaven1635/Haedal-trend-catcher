import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "늙크크 방지 시스템",
  description: "최신 유행 진단 및 끝물 경보 서비스",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
