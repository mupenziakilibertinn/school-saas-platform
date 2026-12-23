"use client";
import React, { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type {
  AccountingRulesConfig,
  CategoryBudgetItem,
} from "@/components/owner-dashboard/accountant/AccountantSettingsRoom";

export type AccountantLang = "en" | "fr" | "rw";

interface AccountantBudgetRoomProps {
  tenantKey: string;
  rules?: AccountingRulesConfig;
  lang?: AccountantLang;
  onNotify: (msg: string, isError?: boolean) => void;
  academicYear?: string;
  term?: string;
}

export default function AccountantBudgetRoom({
  tenantKey,
  rules,
  lang = "en",
  academicYear = "2026-2027",
  term = "Term 2",
}: AccountantBudgetRoomProps) {
  const isFr = lang === "fr";
  const currencyLabel = rules?.currencyLabel || "RWF";
  const alertThreshold = rules?.budgetRules?.alertThresholdPercent ?? 80;

  const [spentByCategory, setSpentByCategory] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!tenantKey) return;
    return onSnapshot(
      collection(db, "schools", tenantKey, "expenses"),
      (snap) => {
        const totals: Record<string, number> = {};
        snap.docs.forEach((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const status = String(raw.status || "approved").toLowerCase();
          if (status === "rejected") return;
          const cat = String(raw.category || "Other").trim().toLowerCase();
          const amt = Math.max(0, Number(raw.amount ?? 0) || 0);
          totals[cat] = (totals[cat] || 0) + amt;
        });
        setSpentByCategory(totals);
      },
      () => {}
    );
  }, [tenantKey]);

  const rows = useMemo(() => {
    const cats: CategoryBudgetItem[] = (rules?.categories || []).filter(
      (c) => c.type === "expense"
    );
    return cats.map((c) => {
      const limit = Math.max(0, Number(c.budgetLimit) || 0);
      const spent = spentByCategory[c.name.trim().toLowerCase()] || 0;
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      return { id: c.id, name: c.name, limit, spent, pct };
    });
  }, [rules?.categories, spentByCategory]);

  const totals = useMemo(() => {
    const limit = rows.reduce((s, r) => s + r.limit, 0);
    const spent = rows.reduce((s, r) => s + r.spent, 0);
    return { limit, spent, remaining: limit - spent };
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-black uppercase text-amber-300">
            {isFr ? "Suivi Budgétaire" : "Budget Monitoring"}
          </div>
          <h3 className="text-base font-black">
            {academicYear} · {term}
          </h3>
        </div>
        <div className="text-xs font-mono font-bold">
          {isFr ? "Seuil d'alerte" : "Alert"}: {alertThreshold}%
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-bold text-slate-500">
            {isFr ? "Budget Total" : "Total Budget"}
          </div>
          <div className="text-xl font-black tabular-nums mt-1">
            {totals.limit.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <div className="text-[11px] font-bold text-rose-800">
            {isFr ? "Dépensé" : "Spent"}
          </div>
          <div className="text-xl font-black text-rose-950 tabular-nums mt-1">
            {totals.spent.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="text-[11px] font-bold text-emerald-800">
            {isFr ? "Reste" : "Remaining"}
          </div>
          <div className="text-xl font-black text-emerald-950 tabular-nums mt-1">
            {totals.remaining.toLocaleString()} {currencyLabel}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-100 text-[10px] font-black uppercase text-slate-700 border-b">
            <tr>
              <th className="p-3">{isFr ? "Catégorie" : "Category"}</th>
              <th className="p-3 text-right">{isFr ? "Limite" : "Limit"}</th>
              <th className="p-3 text-right">{isFr ? "Dépensé" : "Spent"}</th>
              <th className="p-3 text-right">%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-semibold">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-3 font-black text-slate-900">{r.name}</td>
                <td className="p-3 text-right font-mono tabular-nums">
                  {r.limit.toLocaleString()} {currencyLabel}
                </td>
                <td className="p-3 text-right font-mono tabular-nums text-rose-700">
                  {r.spent.toLocaleString()} {currencyLabel}
                </td>
                <td className="p-3 text-right font-mono font-black">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] ${
                      r.pct >= 100
                        ? "bg-rose-100 text-rose-800"
                        : r.pct >= alertThreshold
                        ? "bg-amber-100 text-amber-900"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {r.pct}%
                  </span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-slate-400">
                  {isFr ? "Aucune catégorie budgétaire." : "No expense budget categories configured."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
