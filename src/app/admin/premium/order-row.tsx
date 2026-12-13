"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ORDER_PHASE_LABEL, formatWon, orderPhase } from "@/lib/owner";
import type { AdminOrder } from "@/lib/owner-data";
import { placePath } from "@/lib/place-url";
import { cancelPremiumOrder, confirmPremiumOrder, type ActionResult } from "../actions";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function OrderRow({ order }: { order: AdminOrder }) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const badge = ORDER_PHASE_LABEL[orderPhase(order)];

  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) setError(res.error);
    });
  };

  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm ${pending ? "opacity-60" : ""}`}>
      <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${badge.className}`}>
        {badge.label}
      </span>
      {order.place ? (
        <Link href={placePath(order.place)} target="_blank" className="font-semibold hover:underline">
          {order.place.name}
        </Link>
      ) : (
        <span className="text-zinc-500">삭제된 장소</span>
      )}
      <span>
        {order.days}일 · <b>{formatWon(order.amount)}</b>
      </span>
      <span className="text-zinc-500">
        입금자 <b className="text-zinc-800 dark:text-zinc-200">{order.depositor_name}</b> ({order.owner?.nickname ?? "?"})
      </span>
      <span className="w-full text-xs text-zinc-500 sm:ml-auto sm:w-auto">
        {order.starts_at && order.ends_at
          ? `${dateFormat.format(new Date(order.starts_at))} ~ ${dateFormat.format(new Date(order.ends_at))}`
          : `${dateFormat.format(new Date(order.created_at))} 신청`}
      </span>

      {order.status !== "cancelled" && (
        <span className="flex w-full justify-end gap-2">
          {order.status === "requested" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => confirmPremiumOrder(order.id))}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              입금 확인 · 노출 시작
            </button>
          )}
          {confirmingCancel ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => cancelPremiumOrder(order.id))}
                className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700"
              >
                {order.status === "confirmed" ? "환불 후 노출 중단" : "신청 취소"} 확정
              </button>
              <button type="button" onClick={() => setConfirmingCancel(false)} className="text-xs text-zinc-500">
                닫기
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmingCancel(true)} className="text-xs text-zinc-500 underline">
              {order.status === "confirmed" ? "취소·환불" : "신청 취소"}
            </button>
          )}
        </span>
      )}
      {error && <p role="alert" className="w-full text-xs text-red-600">{error}</p>}
    </li>
  );
}
