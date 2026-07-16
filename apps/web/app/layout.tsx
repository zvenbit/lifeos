import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LifeOS · 你的个人操作系统",
  description: "用一个本地优先的系统管理行动、财富、知识与生活。",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "LifeOS · 你的个人操作系统",
    description: "管理工作、任务、生活、投资、财务、知识与 Skill。",
    images: [{ url: "/og.png", width: 1536, height: 1024, alt: "LifeOS" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
