import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { DevLoginForm } from "./dev-login-form";
import { KakaoLoginButton } from "./kakao-login-button";

export const metadata = { title: "로그인" };

export default function LoginPage() {
  return (
    <PageShell title="로그인">
      <p className="mt-2 text-zinc-600">장소 등록, 후기, 저장은 로그인 후 이용할 수 있어요.</p>
      <Suspense fallback={null}>
        <KakaoLoginButton />
        {process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === "true" && <DevLoginForm />}
      </Suspense>
    </PageShell>
  );
}
