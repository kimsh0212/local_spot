"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { submitOwnerClaim } from "@/app/actions/owner";
import { resizeImage } from "@/lib/image";
import { formatBusinessNumber, isValidBusinessNumber, normalizeBusinessNumber } from "@/lib/owner";
import { createClient } from "@/lib/supabase/client";

const MAX_DOC_BYTES = 10 * 1024 * 1024;
const input = "w-full rounded-lg border border-zinc-300 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-950";

export function ClaimForm({ placeId, placeName }: { placeId: number; placeName: string }) {
  const [businessNumber, setBusinessNumber] = useState("");
  const [businessName, setBusinessName] = useState(placeName);
  const [representative, setRepresentative] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [doc, setDoc] = useState<File | null>(null);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const bnDigits = normalizeBusinessNumber(businessNumber);
  const bnInvalid = bnDigits.length === 10 && !isValidBusinessNumber(bnDigits);

  if (done) {
    return (
      <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950">
        <p className="text-lg font-bold">신청이 접수됐어요</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">사업자 정보를 확인한 뒤 1~2일 안에 결과를 알려 드려요.</p>
        <Link href="/owner" className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white">
          사장님 센터로
        </Link>
      </div>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidBusinessNumber(bnDigits)) return setError("사업자등록번호를 다시 확인해 주세요.");
    if (!businessName.trim() || !representative.trim()) return setError("상호와 대표자 이름을 입력해 주세요.");
    if (!/^[0-9-+ ]{9,20}$/.test(contactPhone.trim())) return setError("연락처를 다시 확인해 주세요.");
    if (!doc) return setError("사업자등록증을 첨부해 주세요.");
    if (!agree) return setError("개인정보 수집·이용에 동의해 주세요.");
    setError(null);

    startTransition(async () => {
      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) return setError("로그인이 만료됐어요. 다시 로그인해 주세요.");

      // 이미지는 줄여서, PDF 는 그대로 비공개 버킷에 올린다
      let body: Blob = doc;
      let ext = "pdf";
      if (doc.type.startsWith("image/")) {
        const resized = await resizeImage(doc).catch(() => null);
        if (!resized) return setError("이미지를 처리하지 못했어요. 다른 파일을 선택해 주세요.");
        body = resized.blob;
        ext = resized.ext;
      } else if (doc.type !== "application/pdf") {
        return setError("이미지 또는 PDF 파일만 올릴 수 있어요.");
      }
      if (body.size > MAX_DOC_BYTES) return setError("파일은 10MB까지 올릴 수 있어요.");

      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("owner-docs")
        .upload(path, body, { contentType: body.type || "application/pdf" });
      if (uploadError) return setError("사업자등록증을 올리지 못했어요.");

      const res = await submitOwnerClaim({
        placeId,
        businessNumber: bnDigits,
        businessName,
        representative,
        contactPhone,
        docPath: path,
      });
      if (res.ok) setDone(true);
      else {
        await supabase.storage.from("owner-docs").remove([path]);
        setError(res.error);
      }
    });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5">
      <label className="block">
        <span className="mb-1 block font-semibold">사업자등록번호</span>
        <input
          value={formatBusinessNumber(businessNumber)}
          onChange={(e) => setBusinessNumber(e.target.value)}
          inputMode="numeric"
          placeholder="000-00-00000"
          className={input}
        />
        {bnInvalid && <span className="mt-1 block text-xs text-red-600">올바른 사업자등록번호가 아니에요.</span>}
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold">상호</span>
        <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} maxLength={60} className={input} />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block font-semibold">대표자 이름</span>
          <input value={representative} onChange={(e) => setRepresentative(e.target.value)} maxLength={30} className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">연락처</span>
          <input
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            maxLength={20}
            inputMode="tel"
            placeholder="010-0000-0000"
            className={input}
          />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block font-semibold">사업자등록증</span>
        <input
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => setDoc(e.target.files?.[0] ?? null)}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 dark:file:bg-zinc-800"
        />
        <span className="mt-1 block text-xs text-zinc-500">사진 또는 PDF. 운영자만 볼 수 있고, 다른 사람에게 공개되지 않아요.</span>
      </label>

      <label className="flex items-start gap-2 rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
        <span>
          [필수] 사장님 인증 심사를 위해 사업자등록번호, 상호, 대표자 이름, 연락처, 사업자등록증을 수집·이용하는 데 동의합니다.
          운영자만 열람하며, 삭제를 원하시면 운영자에게 요청해 주세요.
        </span>
      </label>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-emerald-600 py-3.5 font-semibold text-white disabled:opacity-50"
      >
        {pending ? "신청 중..." : "인증 신청하기"}
      </button>
    </form>
  );
}
