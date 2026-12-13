"use client";

import { useState, useTransition } from "react";
import {
  cancelPremiumRequest,
  deleteReply,
  requestPremium,
  saveReply,
  updateOwnerPlace,
  type OwnerPlaceInput,
} from "@/app/actions/owner";
import { formatWon, type PremiumPlan } from "@/lib/owner";
import { ConfirmButton } from "../../owner-client";

const input = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950";
const label = "mb-1 flex justify-between text-sm font-semibold";

export function OwnerPlaceForm({ placeId, initial }: { placeId: number; initial: OwnerPlaceInput }) {
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (key: keyof OwnerPlaceInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const res = await updateOwnerPlace(placeId, values);
          setMessage(res.ok ? { ok: true, text: "저장했어요. 가게 화면에 바로 반영돼요." } : { ok: false, text: res.error });
        });
      }}
      className="space-y-4"
    >
      <label className="block">
        <span className={label}>
          사장님 공지 <span className="font-normal text-zinc-500">{values.ownerNotice.length}/300</span>
        </span>
        <textarea
          value={values.ownerNotice}
          onChange={set("ownerNotice")}
          maxLength={300}
          rows={2}
          placeholder="예) 10월 31일은 임시 휴무입니다. / 이번 달 신메뉴 출시!"
          className={input}
        />
      </label>
      <label className="block">
        <span className={label}>
          한 줄 소개 <span className="font-normal text-zinc-500">{values.summary.length}/80</span>
        </span>
        <input value={values.summary} onChange={set("summary")} maxLength={80} className={input} />
      </label>
      <label className="block">
        <span className={label}>
          자세한 설명 <span className="font-normal text-zinc-500">{values.description.length}/2000</span>
        </span>
        <textarea value={values.description} onChange={set("description")} maxLength={2000} rows={5} className={input} />
      </label>
      <label className="block">
        <span className={label}>전화번호</span>
        <input value={values.phone} onChange={set("phone")} maxLength={20} inputMode="tel" className={input} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "저장 중..." : "저장"}
        </button>
        {message && <span className={`text-sm ${message.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}`}>{message.text}</span>}
      </div>
    </form>
  );
}

export function ReplyEditor({ reviewId, initial }: { reviewId: number; initial: string | null }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!editing) {
    return initial ? (
      <div className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm dark:bg-emerald-950">
        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">사장님 답글</p>
        <p className="mt-1">{initial}</p>
        <div className="mt-2 flex gap-3">
          <button type="button" onClick={() => setEditing(true)} className="text-xs text-zinc-600 underline dark:text-zinc-400">
            수정
          </button>
          <ConfirmButton label="삭제" confirmLabel="정말 삭제" action={() => deleteReply(reviewId)} />
        </div>
      </div>
    ) : (
      <button type="button" onClick={() => setEditing(true)} className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
        💬 답글 달기
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await saveReply(reviewId, text);
          if (res.ok) setEditing(false);
          else setError(res.error);
        });
      }}
      className="mt-2"
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={500}
        rows={2}
        autoFocus
        placeholder="방문해 주셔서 감사합니다!"
        className={input}
      />
      <div className="mt-1 flex items-center gap-2">
        <button type="submit" disabled={pending || !text.trim()} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
          {pending ? "저장 중..." : "답글 등록"}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-sm text-zinc-500">
          취소
        </button>
        <span className="ml-auto text-xs text-zinc-500">{text.length}/500</span>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </form>
  );
}

export function PremiumRequestForm({
  placeId,
  plans,
  extending,
}: {
  placeId: number;
  plans: PremiumPlan[];
  extending: boolean;
}) {
  const [plan, setPlan] = useState(plans[0]?.code ?? "");
  const [depositor, setDepositor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await requestPremium(placeId, plan, depositor);
          if (!res.ok) setError(res.error);
        });
      }}
      className="mt-4 space-y-3"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {plans.map((p) => (
          <label
            key={p.code}
            className={`cursor-pointer rounded-xl border p-4 ${
              plan === p.code ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950" : "border-zinc-300 dark:border-zinc-700"
            }`}
          >
            <input type="radio" name="plan" value={p.code} checked={plan === p.code} onChange={() => setPlan(p.code)} className="sr-only" />
            <span className="block font-semibold">{p.name}</span>
            <span className="mt-1 block text-lg font-bold">{formatWon(p.price)}</span>
            <span className="block text-xs text-zinc-500">하루 약 {formatWon(Math.round(p.price / p.days))}</span>
          </label>
        ))}
      </div>
      <label className="block">
        <span className={label}>입금자명</span>
        <input value={depositor} onChange={(e) => setDepositor(e.target.value)} maxLength={20} placeholder="통장에 찍힐 이름" className={input} />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={pending || !plan} className="w-full rounded-lg bg-amber-500 py-3 font-semibold text-white disabled:opacity-50">
        {pending ? "신청 중..." : extending ? "기간 연장 신청" : "프리미엄 신청"}
      </button>
      <p className="text-xs text-zinc-500">신청 후 안내되는 계좌로 입금하면, 운영자가 확인한 뒤 노출이 시작돼요.</p>
    </form>
  );
}

export function CancelPremiumButton({ orderId }: { orderId: number }) {
  return <ConfirmButton label="신청 취소" confirmLabel="정말 취소" action={() => cancelPremiumRequest(orderId)} />;
}
