"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useSchool } from "@/context/SchoolContext";

interface StudentMarkRow {
  studentId: string;
  studentName: string;
  regNumber: string;
  test1: string;
  mid1: string;
  test2: string;
  mid2: string;
  finalExam: string;
  total: number;
}

function TeacherDashboardContent() {
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email");
  const { teachers, students } = useSchool();

  const activeTeacher = teachers.find((t) => t.email === emailParam) || {
    name: "TR. DIDIER",
    email: emailParam || "didier@newgenerationschool.rw",
    classStream: "CLASS STREAM P3 — SRE",
    subject: "Mathematics",
  };

  const [selectedStream, setSelectedStream] = useState("CLASS STREAM P3 — SRE");
  const [selectedTerm, setSelectedTerm] = useState("ACADEMIC TERM 1");

  // Compact Mark Rows State with 2 initial students
  const [markRows, setMarkRows] = useState<StudentMarkRow[]>([
    { studentId: "1", studentName: "AGASARO ISHIMWE BLESSING", regNumber: "NGS-001", test1: "50", mid1: "50", test2: "", mid2: "", finalExam: "", total: 100 },
    { studentId: "2", studentName: "KWIZERA Patrick", regNumber: "NGS-002", test1: "45", mid1: "48", test2: "", mid2: "", finalExam: "", total: 93 },
  ]);

  const [successMessage, setSuccessMessage] = useState("");

  const handleScoreChange = (index: number, field: keyof StudentMarkRow, val: string) => {
    const updated = [...markRows];
    (updated[index] as any)[field] = val;

    const t1 = parseFloat(updated[index].test1) || 0;
    const m1 = parseFloat(updated[index].mid1) || 0;
    const t2 = parseFloat(updated[index].test2) || 0;
    const m2 = parseFloat(updated[index].mid2) || 0;
    const fe = parseFloat(updated[index].finalExam) || 0;
    updated[index].total = t1 + m1 + t2 + m2 + fe;

    setMarkRows(updated);
  };

  const handleClearColumn = (field: keyof StudentMarkRow) => {
    const updated = markRows.map(r => ({ ...r, [field]: "", total: 0 }));
    setMarkRows(updated);
  };

  const handleCommitMarks = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(`Successfully committed and locked term marks for ${selectedStream} (${selectedTerm})!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 font-sans pb-16 selection:bg-amber-500 selection:text-white">
      
      {/* 1. COMPACT MIDNIGHT ROYAL BLUE NAVBAR */}
      <header className="bg-[#0B0F19] text-white px-6 py-3.5 shadow-md border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
              ACTIVE INSTRUCTOR
            </span>
            <h1 className="text-sm font-black tracking-tight text-white uppercase">{activeTeacher.name}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => alert("Opening Class Reports Stream P2...")}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[11px] rounded-lg shadow transition flex items-center space-x-1.5"
            >
              <span>📁</span>
              <span>OBSERVE MY CLASS REPORTS (STREAM P2)</span>
            </button>
            <a
              href="/owner-dashboard"
              className="px-3.5 py-2 bg-red-700 hover:bg-red-800 text-white font-extrabold text-[11px] rounded-lg shadow transition uppercase"
            >
              SIGN OUT
            </a>
          </div>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE CONTAINER */}
      <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-5">
        
        {/* Stream & Term Selection Cards */}
        <div className="bg-white p-4 rounded-2xl border border-slate-300 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">TARGET MATRIX STREAM</label>
            <select
              value={selectedStream}
              onChange={(e) => setSelectedStream(e.target.value)}
              className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-black text-slate-900 shadow-sm focus:ring-1 focus:ring-blue-500 outline-none"
            >
              <option value="CLASS STREAM P3 — SRE">CLASS STREAM P3 — SRE</option>
              <option value="CLASS STREAM P4 — SRE">CLASS STREAM P4 — SRE</option>
              <option value="CLASS STREAM P5 — SRE">CLASS STREAM P5 — SRE</option>
              <option value="CLASS STREAM P6 — SRE">CLASS STREAM P6 — SRE</option>
              <option value="CLASS STREAM P4 — SET">CLASS STREAM P4 — SET</option>
            </select>
          </div>

          <div>
            <label className="block text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">ASSESSMENT TARGET TERM</label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-black text-slate-900 shadow-sm focus:ring-1 focus:ring-blue-500 outline-none"
            >
              <option value="ACADEMIC TERM 1">ACADEMIC TERM 1</option>
              <option value="ACADEMIC TERM 2">ACADEMIC TERM 2</option>
              <option value="ACADEMIC TERM 3">ACADEMIC TERM 3</option>
            </select>
          </div>
        </div>

        {successMessage && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">
            {successMessage}
          </div>
        )}

        {/* 3. SMART, CLEAR MARKS GRADING DASHBOARD TABLE */}
        <form onSubmit={handleCommitMarks} className="bg-white rounded-2xl border border-slate-300 shadow-md overflow-hidden p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-xs font-black text-[#0B0F19] uppercase tracking-wider">MARKS GRADING DASHBOARD</h2>
              <p className="text-[10px] text-slate-500 font-bold mt-0.5">STREAM P3 LEVEL • SRE &nbsp;|&nbsp; 💡 CLICK TOP INPUT, PASTE WHOLE COLUMN FROM EXCEL, USE ENTER KEY TO NAVIGATE!</p>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-extrabold text-xs rounded-xl shadow transition uppercase tracking-wider flex items-center space-x-1.5"
            >
              <span>COMMIT & LOCK TERM MARKS 💾</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-[10px] uppercase text-slate-800 font-black border-b border-slate-300">
                  <th className="p-3 border-r border-slate-300 w-1/3">STUDENT REGISTER ENTRY</th>
                  
                  {/* Test 1 Header */}
                  <th className="p-2 border-r border-slate-300 text-center">
                    <div className="font-extrabold text-slate-900 mb-1">TEST 1 (/50)</div>
                    <div className="flex justify-center space-x-1 text-[9px]">
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-blue-600 font-extrabold cursor-pointer hover:bg-slate-100">COPY</span>
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-amber-600 font-extrabold cursor-pointer hover:bg-slate-100">CUT</span>
                      <span onClick={() => handleClearColumn("test1")} className="px-1.5 py-0.5 bg-white border border-red-200 rounded text-red-600 font-extrabold cursor-pointer hover:bg-red-50">CLEAR</span>
                    </div>
                  </th>

                  {/* Mid 1 Header */}
                  <th className="p-2 border-r border-slate-300 text-center">
                    <div className="font-extrabold text-slate-900 mb-1">MID 1 (/50)</div>
                    <div className="flex justify-center space-x-1 text-[9px]">
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-blue-600 font-extrabold cursor-pointer hover:bg-slate-100">COPY</span>
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-amber-600 font-extrabold cursor-pointer hover:bg-slate-100">CUT</span>
                      <span onClick={() => handleClearColumn("mid1")} className="px-1.5 py-0.5 bg-white border border-red-200 rounded text-red-600 font-extrabold cursor-pointer hover:bg-red-50">CLEAR</span>
                    </div>
                  </th>

                  {/* Test 2 Header */}
                  <th className="p-2 border-r border-slate-300 text-center">
                    <div className="font-extrabold text-slate-900 mb-1">TEST 2 (/50)</div>
                    <div className="flex justify-center space-x-1 text-[9px]">
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-blue-600 font-extrabold cursor-pointer hover:bg-slate-100">COPY</span>
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-amber-600 font-extrabold cursor-pointer hover:bg-slate-100">CUT</span>
                      <span onClick={() => handleClearColumn("test2")} className="px-1.5 py-0.5 bg-white border border-red-200 rounded text-red-600 font-extrabold cursor-pointer hover:bg-red-50">CLEAR</span>
                    </div>
                  </th>

                  {/* Mid 2 Header */}
                  <th className="p-2 border-r border-slate-300 text-center">
                    <div className="font-extrabold text-slate-900 mb-1">MID 2 (/50)</div>
                    <div className="flex justify-center space-x-1 text-[9px]">
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-blue-600 font-extrabold cursor-pointer hover:bg-slate-100">COPY</span>
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-amber-600 font-extrabold cursor-pointer hover:bg-slate-100">CUT</span>
                      <span onClick={() => handleClearColumn("mid2")} className="px-1.5 py-0.5 bg-white border border-red-200 rounded text-red-600 font-extrabold cursor-pointer hover:bg-red-50">CLEAR</span>
                    </div>
                  </th>

                  {/* Final Exam Header */}
                  <th className="p-2 text-center">
                    <div className="font-extrabold text-slate-900 mb-1">FINAL EXAM (/50)</div>
                    <div className="flex justify-center space-x-1 text-[9px]">
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-blue-600 font-extrabold cursor-pointer hover:bg-slate-100">COPY</span>
                      <span className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-amber-600 font-extrabold cursor-pointer hover:bg-slate-100">CUT</span>
                      <span onClick={() => handleClearColumn("finalExam")} className="px-1.5 py-0.5 bg-white border border-red-200 rounded text-red-600 font-extrabold cursor-pointer hover:bg-red-50">CLEAR</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {markRows.map((r, idx) => (
                  <tr key={r.studentId} className="even:bg-slate-50 hover:bg-blue-50/50 transition">
                    <td className="p-3 border-r border-slate-300 font-black text-slate-900 flex items-center space-x-3">
                      {/* Small Student Counting Badge */}
                      <span className="px-2 py-1 bg-slate-200 text-slate-700 rounded-lg text-[10px] font-mono font-black shrink-0">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="text-xs font-black text-slate-900">{r.studentName}</div>
                        <div className="text-[9px] text-slate-500 font-mono font-bold">{r.regNumber}</div>
                      </div>
                    </td>
                    
                    {/* Test 1 Input */}
                    <td className="p-2.5 border-r border-slate-300 text-center">
                      <input
                        type="number"
                        value={r.test1}
                        onChange={(e) => handleScoreChange(idx, "test1", e.target.value)}
                        className="w-16 py-1.5 bg-white border border-slate-400 rounded-lg text-center font-mono font-black text-slate-900 shadow-sm focus:ring-2 focus:ring-blue-600"
                      />
                    </td>

                    {/* Mid 1 Input */}
                    <td className="p-2.5 border-r border-slate-300 text-center">
                      <input
                        type="number"
                        value={r.mid1}
                        onChange={(e) => handleScoreChange(idx, "mid1", e.target.value)}
                        className="w-16 py-1.5 bg-white border border-slate-400 rounded-lg text-center font-mono font-black text-slate-900 shadow-sm focus:ring-2 focus:ring-blue-600"
                      />
                    </td>

                    {/* Test 2 Input */}
                    <td className="p-2.5 border-r border-slate-300 text-center">
                      <input
                        type="number"
                        value={r.test2}
                        placeholder="--"
                        onChange={(e) => handleScoreChange(idx, "test2", e.target.value)}
                        className="w-16 py-1.5 bg-white border border-slate-400 rounded-lg text-center font-mono font-black text-slate-900 shadow-sm focus:ring-2 focus:ring-blue-600"
                      />
                    </td>

                    {/* Mid 2 Input */}
                    <td className="p-2.5 border-r border-slate-300 text-center">
                      <input
                        type="number"
                        value={r.mid2}
                        placeholder="--"
                        onChange={(e) => handleScoreChange(idx, "mid2", e.target.value)}
                        className="w-16 py-1.5 bg-white border border-slate-400 rounded-lg text-center font-mono font-black text-slate-900 shadow-sm focus:ring-2 focus:ring-blue-600"
                      />
                    </td>

                    {/* Final Exam Input */}
                    <td className="p-2.5 text-center">
                      <input
                        type="number"
                        value={r.finalExam}
                        placeholder="--"
                        onChange={(e) => handleScoreChange(idx, "finalExam", e.target.value)}
                        className="w-16 py-1.5 bg-white border border-slate-400 rounded-lg text-center font-mono font-black text-slate-900 shadow-sm focus:ring-2 focus:ring-blue-600"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow transition"
            >
              Save Draft Scores
            </button>
          </div>
        </form>

      </main>

    </div>
  );
}

export default function TeacherDashboardPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-xs font-bold">Loading Workspace...</div>}>
      <TeacherDashboardContent />
    </Suspense>
  );
}