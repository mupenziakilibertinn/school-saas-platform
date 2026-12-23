"use client";
import React, { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { AccountingRulesConfig } from "@/components/owner-dashboard/accountant/AccountantSettingsRoom";

export type AccountantLang = "en" | "fr" | "rw";

interface AccountantAccountsRoomProps {
  tenantKey: string;
  rules?: AccountingRulesConfig;
  lang?: AccountantLang;
  onNotify: (msg: string, isError?: boolean) => void;
}

export default function AccountantAccountsRoom({
  tenantKey,
  rules,
  lang = "en",
}: AccountantAccountsRoomProps) {
  const isFr = lang === "fr";
  const currencyLabel = rules?.currencyLabel || "RWF";
  const accounts = useMemo(() => rules?.accounts || [], [rules?.accounts]);

  const [netByAccount, setNetByAccount] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!tenantKey) return;
    return onSnapshot(
      collection(db, "schools", tenantKey, "financialTransactions"),
      (snap) => {
        const deltas: Record<string, number> = {};
        snap.docs.forEach((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const status = String(raw.status || "approved").toLowerCase();
          if (status === "rejected") return;
          const accKey = String(raw.accountName || raw.paymentMethod || "cash box")
            .trim()
            .toLowerCase();
          const amt = Number(raw.amount ?? 0) || 0;
          const kind = String(raw.kind || raw.type || "").toLowerCase();
          const signed =
            kind.includes("expense") || kind.includes("salary") || kind.includes("reversal")
              ? -Math.abs(amt)
              : Math.abs(amt);
          deltas[accKey] = (deltas[accKey] || 0) + signed;
        });
        setNetByAccount(deltas);
      },
      () => {}
    );
  }, [tenantKey]);

  const totalBalance = useMemo(
    () =>
      accounts.reduce((sum, a) => {
        const delta = netByAccount[a.name.trim().toLowerCase()] || 0;
        return sum + (Number(a.openingBalance) || 0) + delta;
      }, 0),
    [accounts, netByAccount]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-violet-900 to-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-black uppercase text-amber-300">
            {isFr ? "Trésorerie & Banques" : "Cash & Bank Accounts"}
          </div>
          <h3 className="text-base font-black">
            {isFr ? "Soldes des Comptes" : "Account Balances"}
          </h3>
        </div>
        <div className="text-sm font-mono font-black text-emerald-300">
          {totalBalance.toLocaleString()} {currencyLabel}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {accounts.map((acc) => {
          const delta = netByAccount[acc.name.trim().toLowerCase()] || 0;
          const current = (Number(acc.openingBalance) || 0) + delta;
          return (
            <div
              key={acc.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-black text-sm text-slate-900">{acc.name}</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
                  {acc.accountType.replace("_", " ")}
                </span>
              </div>
              <div className="text-xl font-black font-mono text-emerald-800 tabular-nums">
                {current.toLocaleString()} {currencyLabel}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {isFr ? "Ouverture" : "Opening"}: {(acc.openingBalance || 0).toLocaleString()} ·{" "}
                {delta >= 0 ? "+" : ""}
                {delta.toLocaleString()}
              </div>
            </div>
          );
        })}
        {accounts.length === 0 && (
          <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            {isFr ? "Aucun compte configuré." : "No accounts configured in Settings."}
          </div>
        )}
      </div>
    </div>
  );
}
