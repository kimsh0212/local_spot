import dynamic from "next/dynamic";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { KakaoLoginButton } from "./kakao-login-button";

export const metadata = { title: "로그인" };

// 개발용 테스트 로그인은 플래그가 켜진 빌드에만 포함한다.
// (정적으로 import 하면 버튼을 숨겨도 테스트 계정 정보가 운영 JS 번들에 남는다)
const DevLoginForm =
  process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === "true"
    ? dynamic(() => import("./dev-login-form").then((m) => m.DevLoginForm))
    : () => null;

export default function LoginPage() {
  return (
    <PageShell title="로그인">
      <p className="mt-2 text-zinc-600">장소 등록, 후기, 저장은 로그인 후 이용할 수 있어요.</p>
      <Suspense fallback={null}>
        <KakaoLoginButton />
        <DevLoginForm />
      </Suspense>
    </PageShell>
  );
}
