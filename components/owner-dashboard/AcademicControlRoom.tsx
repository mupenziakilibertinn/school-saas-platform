"use client";

import React, { useState } from "react";
import { useSchool } from "@/context/SchoolContext";

interface HistoricalRecord {
  id: string;
  studentName: string;
  regNumber: string;
  academicYear: string;
  term: string;
  classStream: string;
  averageMarks: number;
  conduct: string;
  status: "Promoted" | "Repeated" | "Graduated";
}

export default function AcademicControlRoom() {
  const { academicYear, currentTerm } = useSchool();

  // 1. Active Academic Year & Term Switcher State
  const [selectedYear, setSelectedYear] = useState(academicYear);
  const [selectedTerm, setSelectedTerm] = useState(currentTerm);

  // 2. Class Teacher Report Card Permission State
  const [teacherPermissions, setTeacherPermissions] = useState<
    { classStream: string; canViewReports: boolean }[]
  >([
    { classStream: "Baby Class", canViewReports: true },
    { classStream: "P1 A", canViewReports: true },
    { classStream: "P2 A", canViewReports: false },
    { classStream: "P6 A", canViewReports: true },
  ]);

  // 3. Historical Academic Archive State (Longitudinal Student Records)
  const [searchQuery, setSearchQuery] = useState("");
  const [filterYear, setFilterYear] = useState("All");

  const [historicalRecords, setHistoricalRecords] = useState<HistoricalRecord[]>([
    { id: "1", studentName: "MUGISHA Keza Brine", regNumber: "NGS-2025-001", academicYear: "2024 - 2025", term: "Term Three", classStream: "P1 A", averageMarks: 84.5, conduct: "Excellent", status: "Promoted" },
    { id: "2", studentName: "MUGISHA Keza Brine", regNumber: "NGS-2025-001", academicYear: "2025 - 2026", term: "Term Two", classStream: "P2 A", averageMarks: 88.2, conduct: "Very Good", status: "Promoted" },
    { id: "3", studentName: "KWIZERA Patrick", regNumber: "NGS-2025-002", academicYear: "2024 - 2025", term: "Term Three", classStream: "P1 A", averageMarks: 72.0, conduct: "Good", status: "Promoted" },
    { id: "4", studentName: "KWIZERA Patrick", regNumber: "NGS-2025-002", academicYear: "2025 - 2026", term: "Term Two", classStream: "P2 A", averageMarks: 69.5, conduct: "Satisfactory", status: "Promoted" },
  ]);

  const [successMessage, setSuccessMessage] = useState("");

  const handleSaveActiveSession = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(`Active academic session successfully switched to ${selectedYear} (${selectedTerm})! All portal modules updated.`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleTogglePermission = (index: number) => {
    const updated = [...teacherPermissions];
    updated[index].canViewReports = !updated[index].canViewReports;
    setTeacherPermissions(updated);
    setSuccessMessage(`Updated report card visibility for ${updated[index].classStream}!`);
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const filteredHistory = historicalRecords.filter(rec => {
    const matchesSearch = rec.studentName.toLowerCase().includes(searchQuery.toLowerCase()) || rec.regNumber.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesYear = filterYear === "All" || rec.academicYear === filterYear;
    return matchesSearch && matchesYear;
  });

  const handleReprintHistoricalReport = (rec: HistoricalRecord) => {
    window.print();
  };

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      
      {/* Header Banner */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-indigo-600 font-extrabold text-[10px] uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-md border border-indigo-200">
            📅 Academic Governance & Historical Archive
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">Active Year Switcher & Longitudinal Records</h2>
          <p className="text-xs text-slate-600 mt-1">Switch active school terms, configure teacher report card access, and review past multi-year student report cards.</p>
        </div>
        {successMessage && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">
            {successMessage}
          </div>
        )}
      </div>

      {/* 1. ACTIVE ACADEMIC YEAR & TERM SWITCHER */}
      <form onSubmit={handleSaveActiveSession} className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
          <span>🔄</span>
          <span>Switch Active Academic Year & Term (School-Wide)</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Active Academic Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full px-4 py-3.5 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="2024 - 2025">2024 - 2025</option>
              <option value="2025 - 2026">2025 - 2026</option>
              <option value="2026 - 2027">2026 - 2027</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Active Term</label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="w-full px-4 py-3.5 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="Term One">Term One</option>
              <option value="Term Two">Term Two</option>
              <option value="Term Three">Term Three</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-8 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider"
          >
            Apply Active Academic Session
          </button>
        </div>
      </form>

      {/* 2. CLASS TEACHER REPORT CARD VIEW PERMISSIONS */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <div>
          <h3 className="text-base font-black text-slate-900">Class Teacher Report Card Visibility Control</h3>
          <p className="text-xs text-slate-600">Grant or restrict class teachers from viewing and printing terminal report cards for their assigned homeroom classes.</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner">
          <table className="w-full text-left text-sm text-slate-800">
            <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-black border-b border-slate-200">
              <tr>
                <th className="px-6 py-3">Class Stream</th>
                <th className="px-6 py-3">Report Card Access Status</th>
                <th className="px-6 py-3 text-right">Action Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {teacherPermissions.map((tp, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition">
                  <td className="px-6 py-4 font-black text-slate-900">{tp.classStream}</td>
                  <td className="px-6 py-4 font-semibold">
                    {tp.canViewReports ? (
                      <span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full font-bold">Allowed to View</span>
                    ) : (
                      <span className="bg-red-100 text-red-800 px-3 py-1 rounded-full font-bold">Restricted / Hidden</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleTogglePermission(idx)}
                      className={`px-4 py-2 rounded-xl font-bold text-xs transition shadow-sm ${
                        tp.canViewReports ? "bg-red-600 hover:bg-red-700 text-white" : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {tp.canViewReports ? "Revoke Access" : "Grant Access"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. HISTORICAL STUDENT ARCHIVE & PROGRESS TRACKING (P1 TO P6) */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h3 className="text-base font-black text-slate-900">Historical Student Report Card & Performance Archive</h3>
            <p className="text-xs text-slate-600">Review past academic years (P1 to P6) for longitudinal improvement tracking and instant reprinting.</p>
          </div>

          <div className="flex items-center space-x-3">
            <input
              type="text"
              placeholder="Search student name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            />
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="All">All Years</option>
              <option value="2024 - 2025">2024 - 2025</option>
              <option value="2025 - 2026">2025 - 2026</option>
            </select>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner">
          <table className="w-full text-left text-sm text-slate-800">
            <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-black border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Student Full Name</th>
                <th className="px-5 py-3">Reg ID</th>
                <th className="px-5 py-3">Academic Year</th>
                <th className="px-5 py-3">Term</th>
                <th className="px-5 py-3">Class</th>
                <th className="px-5 py-3">Average %</th>
                <th className="px-5 py-3">Conduct</th>
                <th className="px-5 py-3 text-right">Reprint Archive Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-slate-400 font-medium">
                    No historical records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 transition">
                    <td className="px-5 py-3.5 font-black text-slate-900">{rec.studentName}</td>
                    <td className="px-5 py-3.5 font-mono text-indigo-600">{rec.regNumber}</td>
                    <td className="px-5 py-3.5 font-semibold">{rec.academicYear}</td>
                    <td className="px-5 py-3.5 font-semibold">{rec.term}</td>
                    <td className="px-5 py-3.5 font-semibold">{rec.classStream}</td>
                    <td className="px-5 py-3.5 font-black text-emerald-700">{rec.averageMarks}%</td>
                    <td className="px-5 py-3.5 font-medium">{rec.conduct}</td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleReprintHistoricalReport(rec)}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition shadow-sm"
                      >
                        🖨️ Reprint Past Report
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}