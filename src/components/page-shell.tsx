import Link from "next/link";
import type { ReactNode } from "react";
import { HeaderAccount } from "./header-account";

/** 화면을 실제로 구현하기 전까지 쓰는 공통 틀 */
export function PageShell({
  title,
  todo,
  children,
}: {
  title: string;
  todo?: string[];
  children?: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
      {todo && (
        <ul className="mt-6 list-disc space-y-1 pl-5 text-sm text-zinc-500">
          {todo.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </main>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-3 text-sm">
        <Link href="/" className="font-bold">
          의정부 스팟
        </Link>
        <Link href="/search">검색</Link>
        <Link href="/submit" className="ml-auto">
          장소 등록
        </Link>
        <HeaderAccount />
      </nav>
    </header>
  );
}
