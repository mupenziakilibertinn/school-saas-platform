"use client";

import React from "react";

export default function MarkAnalysisRoom() {
  return (
    <div className="space-y-6">
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800">
        <h2 className="text-lg font-extrabold text-slate-100">📊 Mark Analysis & Class Performance Room</h2>
        <p className="text-xs text-slate-400 mt-1">Review class score averages, subject performance, and pass rates.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2">
          <p className="text-xs font-bold text-slate-400 uppercase">Overall School Average</p>
          <p className="text-3xl font-black text-emerald-400">76.4%</p>
        </div>
        <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2">
          <p className="text-xs font-bold text-slate-400 uppercase">Best Performing Class</p>
          <p className="text-3xl font-black text-teal-400">Primary 5 A</p>
        </div>
        <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2">
          <p className="text-xs font-bold text-slate-400 uppercase">Candidates Division 1 Rate</p>
          <p className="text-3xl font-black text-amber-400">92.0%</p>
        </div>
      </div>
    </div>
  );
}