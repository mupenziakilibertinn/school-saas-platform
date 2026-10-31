"use client";

import React, { useState } from "react";

export default function PromotionRepeatRoom() {
  const [selectedClass, setSelectedClass] = useState("P5 A");
  const [targetClass, setTargetClass] = useState("P6 A");
  const [actionType, setActionType] = useState<"promote" | "repeat">("promote");

  const [students] = useState([
    { id: "1", name: "Keza Aline", regNumber: "NGS-2026-001", average: "82.4%", status: "Eligible" },
    { id: "2", name: "Mugisha Ethan", regNumber: "NGS-2026-002", average: "44.1%", status: "At Risk / Repeat" },
  ]);

  const handleExecute = () => {
    alert(`Successfully processed ${actionType} action for selected students into ${targetClass}!`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-extrabold text-slate-100">🔄 Student Promotion, Repetition & Transfer Room</h2>
        <p className="text-xs text-slate-400">Promote passing students to the next grade level, assign repeating status, or manage school transfers.</p>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1">Current Class</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100"
            >
              <option value="P5 A">Primary 5 A</option>
              <option value="P6 A">Primary 6 A</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1">Action Type</label>
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value as any)}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100"
            >
              <option value="promote">Promote to Next Level</option>
              <option value="repeat">Repeat Current Level</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1">Target Destination Class</label>
            <select
              value={targetClass}
              onChange={(e) => setTargetClass(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100"
            >
              <option value="P6 A">Primary 6 A</option>
              <option value="Secondary 1">Secondary 1 (S1)</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={handleExecute}
              className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs py-2.5 rounded-xl transition shadow-md"
            >
              ⚡ Execute {actionType.toUpperCase()}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        <table className="w-full text-left text-sm text-slate-300">
          <thead className="bg-slate-950 text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-6 py-4">Reg Number</th>
              <th className="px-6 py-4">Student Name</th>
              <th className="px-6 py-4">Term Average</th>
              <th className="px-6 py-4">Promotion Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {students.map((s) => (
              <tr key={s.id} className="hover:bg-slate-800/50">
                <td className="px-6 py-4 font-mono text-teal-400">{s.regNumber}</td>
                <td className="px-6 py-4 font-bold text-slate-100">{s.name}</td>
                <td className="px-6 py-4 font-bold text-emerald-400">{s.average}</td>
                <td className="px-6 py-4">
                  <span className={`px-2.5 py-1 rounded text-[10px] font-bold ${s.status.includes("Eligible") ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"}`}>
                    {s.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}