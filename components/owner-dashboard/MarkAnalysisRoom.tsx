"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";

function formatSlugTitle(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function MarkAnalysisRoom() {
  const params = useParams();
  const rawSchoolId = decodeURIComponent(String(params?.schoolId || "ngs")).trim();
  const schoolId = rawSchoolId.toLowerCase().replace(/\s+/g, "") || "ngs";

  const [schoolName, setSchoolName] = useState<string>("New Generation School");
  const [overallAverage, setOverallAverage] = useState<string>("76.4%");
  const [bestClass, setBestClass] = useState<string>("Primary 5 A");
  const [divisionRate, setDivisionRate] = useState<string>("92.0%");

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;

    const savedName = localStorage.getItem(`school_name_${schoolId}`);
    if (savedName) {
      setSchoolName(savedName);
    } else if (schoolId !== "ngs") {
      setSchoolName(formatSlugTitle(schoolId));
    }

    const savedAnalysis = localStorage.getItem(`school_marks_analysis_${schoolId}`);
    if (savedAnalysis) {
      try {
        const data = JSON.parse(savedAnalysis);
        if (data.overallAverage) setOverallAverage(String(data.overallAverage));
        if (data.bestClass) setBestClass(String(data.bestClass));
        if (data.divisionRate) setDivisionRate(String(data.divisionRate));
      } catch {}
    }

    // Load school name from Firestore if available
    getDoc(doc(db, "schools", schoolId))
      .then((snap) => {
        if (snap.exists() && snap.data()?.schoolName) {
          const remoteName = String(snap.data()?.schoolName);
          setSchoolName(remoteName);
          localStorage.setItem(`school_name_${schoolId}`, remoteName);
        }
      })
      .catch(() => {});

    // Subscribe to live marks analysis metrics from Firestore
    const analysisRef = doc(db, "schools", schoolId, "analytics", "marksSummary");
    const unsubscribe = onSnapshot(
      analysisRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.overallAverage) setOverallAverage(String(data.overallAverage));
        if (data.bestClass) setBestClass(String(data.bestClass));
        if (data.divisionRate) setDivisionRate(String(data.divisionRate));
        localStorage.setItem(
          `school_marks_analysis_${schoolId}`,
          JSON.stringify({
            overallAverage: data.overallAverage ?? overallAverage,
            bestClass: data.bestClass ?? bestClass,
            divisionRate: data.divisionRate ?? divisionRate,
          })
        );
      },
      () => {}
    );

    return () => unsubscribe();
  }, [schoolId]);

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      {/* Header Banner */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-emerald-700 font-extrabold text-[10px] uppercase tracking-widest bg-emerald-50 px-3 py-1 rounded-md border border-emerald-200">
            📊 Mark Analysis &amp; Class Performance Room ({schoolId.toUpperCase()})
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">
            {schoolName} — Performance Analytics
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Review class score averages, subject performance, and primary
            candidate pass rates.
          </p>
        </div>
      </div>

      {/* Analytics Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Overall Average */}
        <div className="bg-[#F8FAFC] p-6 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-2">
          <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
            Overall School Average
          </p>
          <p className="text-4xl font-black text-emerald-700">
            {overallAverage}
          </p>
          <p className="text-[11px] text-slate-500 font-medium pt-1">
            Aggregated across all active streams
          </p>
        </div>

        {/* Card 2: Best Performing Class */}
        <div className="bg-[#F8FAFC] p-6 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-2">
          <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
            Best Performing Class
          </p>
          <p className="text-4xl font-black text-blue-700">{bestClass}</p>
          <p className="text-[11px] text-slate-500 font-medium pt-1">
            Highest terminal grade average
          </p>
        </div>

        {/* Card 3: Division 1 Rate */}
        <div className="bg-[#F8FAFC] p-6 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-2">
          <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
            Candidates Division 1 Rate
          </p>
          <p className="text-4xl font-black text-amber-700">{divisionRate}</p>
          <p className="text-[11px] text-slate-500 font-medium pt-1">
            Primary Leaving Examination benchmark
          </p>
        </div>
      </div>
    </div>
  );
}