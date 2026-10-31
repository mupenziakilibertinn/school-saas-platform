"use client";

import React, { useState } from "react";

export default function ReportCardRoom() {
  const [selectedClass, setSelectedClass] = useState("P1 A");

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-100">📑 Official Student Report Cards Room</h2>
          <p className="text-xs text-slate-400 mt-1">Generate, batch download, and print Rwandan term report cards.</p>
        </div>
        <div className="flex space-x-3">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-4 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-slate-200"
          >
            <option value="P1 A">Primary 1 A</option>
            <option value="P6 B">Primary 6 B</option>
          </select>
          <button className="bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs px-5 py-2 rounded-xl transition">
            🖨️ Batch Print ({selectedClass})
          </button>
        </div>
      </div>
    </div>
  );
}