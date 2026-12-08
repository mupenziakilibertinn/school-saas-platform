"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import ReportCardRulesRoom from "./report-card/ReportCardRulesRoom";
import ReportCardGeneratorRoom from "./report-card/ReportCardGeneratorRoom";

type ReportCardTab = "rules" | "generator";

export default function ReportCardRoom() {
  const params = useParams();
  const rawSchoolId = decodeURIComponent(String(params?.schoolId || "ngs")).trim();
  const schoolId = rawSchoolId.toLowerCase().replace(/\s+/g, "") || "ngs";

  const [activeTab, setActiveTab] = useState<ReportCardTab>("generator");

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;

    const savedTab = localStorage.getItem(`school_report_card_tab_${schoolId}`);
    if (savedTab === "rules" || savedTab === "generator") {
      setActiveTab(savedTab);
    }

    getDoc(doc(db, "schools", schoolId, "settings", "reportCardTab"))
      .then((snap) => {
        if (!snap.exists()) return;
        const remoteTab = snap.data()?.activeTab;
        if (remoteTab === "rules" || remoteTab === "generator") {
          setActiveTab(remoteTab);
          localStorage.setItem(
            `school_report_card_tab_${schoolId}`,
            remoteTab
          );
        }
      })
      .catch(() => {});
  }, [schoolId]);

  const handleTabChange = async (nextTab: ReportCardTab) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_report_card_tab_${schoolId}`, nextTab);
    }
    try {
      await setDoc(
        doc(db, "schools", schoolId, "settings", "reportCardTab"),
        { activeTab: nextTab, updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch {}
  };

  if (activeTab === "rules") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-slate-700 shadow-xs">
          <button
            type="button"
            onClick={() => handleTabChange("generator")}
            className="px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer border bg-blue-900 text-amber-300 border-blue-950 hover:bg-blue-800"
          >
            ← Back to Report Cards
          </button>
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
            set report card rules
          </span>
        </div>

        <ReportCardRulesRoom
          onProceedToGenerator={() => handleTabChange("generator")}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end px-1">
        <div className="flex flex-col items-center shrink-0">
          <span className="text-[9px] font-semibold leading-none mb-1 text-slate-500 dark:text-slate-400">
            set report card rules
          </span>
          <button
            type="button"
            onClick={() => handleTabChange("rules")}
            title="set report card rules"
            aria-label="set report card rules"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-sm transition cursor-pointer bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-900 border border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 shadow-xs"
          >
            ⚙️
          </button>
        </div>
      </div>

      <ReportCardGeneratorRoom />
    </div>
  );
}