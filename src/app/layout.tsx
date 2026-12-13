import type { Metadata } from "next";
import { SiteHeader } from "@/components/page-shell";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "의정부 스팟 - 의정부 사람이 추천하는 의정부",
    template: "%s | 의정부 스팟",
  },
  description: "의정부 맛집, 분위기 좋은 카페, 산책하기 좋은 곳까지. 동네 주민이 직접 등록하고 추천하는 의정부 장소 모음.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
