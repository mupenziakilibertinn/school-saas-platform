"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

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

interface TeacherPermission {
  classStream: string;
  canViewReports: boolean;
}

const DEFAULT_PERMISSIONS: TeacherPermission[] = [
  { classStream: "Baby Class", canViewReports: true },
  { classStream: "P1 A", canViewReports: true },
  { classStream: "P2 A", canViewReports: false },
  { classStream: "P6 A", canViewReports: true },
];

function getDefaultHistoricalRecords(slug: string): HistoricalRecord[] {
  const prefix = (slug || "ngs").toUpperCase();
  return [
    {
      id: "1",
      studentName: "MUGISHA Keza Brine",
      regNumber: `${prefix}-2025-001`,
      academicYear: "2024 - 2025",
      term: "Term Three",
      classStream: "P1 A",
      averageMarks: 84.5,
      conduct: "Excellent",
      status: "Promoted",
    },
    {
      id: "2",
      studentName: "MUGISHA Keza Brine",
      regNumber: `${prefix}-2025-001`,
      academicYear: "2025 - 2026",
      term: "Term Two",
      classStream: "P2 A",
      averageMarks: 88.2,
      conduct: "Very Good",
      status: "Promoted",
    },
    {
      id: "3",
      studentName: "KWIZERA Patrick",
      regNumber: `${prefix}-2025-002`,
      academicYear: "2024 - 2025",
      term: "Term Three",
      classStream: "P1 A",
      averageMarks: 72.0,
      conduct: "Good",
      status: "Promoted",
    },
    {
      id: "4",
      studentName: "KWIZERA Patrick",
      regNumber: `${prefix}-2025-002`,
      academicYear: "2025 - 2026",
      term: "Term Two",
      classStream: "P2 A",
      averageMarks: 69.5,
      conduct: "Satisfactory",
      status: "Promoted",
    },
  ];
}

export default function AcademicControlRoom() {
  const params = useParams();
  const rawSchoolId = decodeURIComponent(String(params?.schoolId || "ngs")).trim();
  const schoolId = rawSchoolId.toLowerCase().replace(/\s+/g, "") || "ngs";

  // 1. Active Academic Year & Term Switcher State (Tenant-Isolated)
  const [selectedYear, setSelectedYear] = useState("2025 - 2026");
  const [selectedTerm, setSelectedTerm] = useState("Term Two");

  // 2. Class Teacher Report Card Permission State
  const [teacherPermissions, setTeacherPermissions] =
    useState<TeacherPermission[]>(DEFAULT_PERMISSIONS);

  // 3. Historical Academic Archive State
  const [searchQuery, setSearchQuery] = useState("");
  const [filterYear, setFilterYear] = useState("All");

  const [historicalRecords, setHistoricalRecords] = useState<HistoricalRecord[]>(
    () => getDefaultHistoricalRecords(schoolId)
  );

  const [successMessage, setSuccessMessage] = useState("");

  // Load tenant-specific data from localStorage + Firestore on mount
  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;

    let initialHistory: HistoricalRecord[] = getDefaultHistoricalRecords(schoolId);
    let initialPermissions: TeacherPermission[] = DEFAULT_PERMISSIONS;

    const savedYear = localStorage.getItem(`school_academic_year_${schoolId}`);
    const savedTerm = localStorage.getItem(`school_term_${schoolId}`);
    const savedPermissions = localStorage.getItem(
      `school_permissions_${schoolId}`
    );
    const savedHistory = localStorage.getItem(
      `school_historical_records_${schoolId}`
    );

    if (savedYear) setSelectedYear(savedYear);
    if (savedTerm) setSelectedTerm(savedTerm);
    if (savedPermissions) {
      try {
        const parsedPerms = JSON.parse(savedPermissions);
        if (Array.isArray(parsedPerms)) {
          initialPermissions = parsedPerms;
          setTeacherPermissions(parsedPerms);
        }
      } catch {}
    }
    if (savedHistory) {
      try {
        const parsedHist = JSON.parse(savedHistory);
        if (Array.isArray(parsedHist)) {
          initialHistory = parsedHist;
          setHistoricalRecords(parsedHist);
        }
      } catch {}
    }

    // Load academic session & permissions from Firestore
    getDoc(doc(db, "schools", schoolId, "settings", "academic"))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data?.academicYear) {
          setSelectedYear(String(data.academicYear));
          localStorage.setItem(
            `school_academic_year_${schoolId}`,
            String(data.academicYear)
          );
        }
        if (data?.currentTerm) {
          setSelectedTerm(String(data.currentTerm));
          localStorage.setItem(
            `school_term_${schoolId}`,
            String(data.currentTerm)
          );
        }
        if (Array.isArray(data?.teacherPermissions)) {
          setTeacherPermissions(data.teacherPermissions);
          localStorage.setItem(
            `school_permissions_${schoolId}`,
            JSON.stringify(data.teacherPermissions)
          );
        }
      })
      .catch(() => {});

    // Live sync historical archive records from Firestore
    const historyCol = collection(
      db,
      "schools",
      schoolId,
      "historical_records"
    );
    const unsubHistory = onSnapshot(
      historyCol,
      (snap) => {
        if (snap.empty) {
          if (initialHistory.length > 0) {
            const batch = writeBatch(db);
            for (const item of initialHistory) {
              batch.set(doc(historyCol, item.id), item, { merge: true });
            }
            batch.commit().catch(() => {});
          }
          return;
        }

        const remoteRecords: HistoricalRecord[] = snap.docs.map((d, idx) => {
          const raw = d.data();
          const statusVal =
            raw.status === "Promoted" ||
            raw.status === "Repeated" ||
            raw.status === "Graduated"
              ? raw.status
              : "Promoted";
          return {
            id: String(raw.id || d.id || idx + 1),
            studentName: String(raw.studentName || ""),
            regNumber: String(raw.regNumber || ""),
            academicYear: String(raw.academicYear || ""),
            term: String(raw.term || ""),
            classStream: String(raw.classStream || ""),
            averageMarks: Number(raw.averageMarks ?? 0),
            conduct: String(raw.conduct || ""),
            status: statusVal,
          };
        });

        setHistoricalRecords(remoteRecords);
        localStorage.setItem(
          `school_historical_records_${schoolId}`,
          JSON.stringify(remoteRecords)
        );
      },
      () => {
        if (initialPermissions.length > 0 && !savedPermissions) {
          setTeacherPermissions(initialPermissions);
        }
      }
    );

    return () => unsubHistory();
  }, [schoolId]);

  const handleSaveActiveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_academic_year_${schoolId}`, selectedYear);
      localStorage.setItem(`school_term_${schoolId}`, selectedTerm);
    }
    try {
      await setDoc(
        doc(db, "schools", schoolId, "settings", "academic"),
        {
          academicYear: selectedYear,
          currentTerm: selectedTerm,
          teacherPermissions,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {}
    setSuccessMessage(
      `Active academic session successfully switched to ${selectedYear} (${selectedTerm}) for [${schoolId.toUpperCase()}]!`
    );
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleTogglePermission = async (index: number) => {
    const updated = [...teacherPermissions];
    updated[index] = {
      ...updated[index],
      canViewReports: !updated[index].canViewReports,
    };
    setTeacherPermissions(updated);

    if (typeof window !== "undefined") {
      localStorage.setItem(
        `school_permissions_${schoolId}`,
        JSON.stringify(updated)
      );
    }

    try {
      await setDoc(
        doc(db, "schools", schoolId, "settings", "academic"),
        {
          teacherPermissions: updated,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {}

    setSuccessMessage(
      `Updated report card visibility for ${updated[index].classStream}!`
    );
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const filteredHistory = historicalRecords.filter((rec) => {
    const matchesSearch =
      rec.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      rec.regNumber.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesYear = filterYear === "All" || rec.academicYear === filterYear;
    return matchesSearch && matchesYear;
  });

  const handleReprintHistoricalReport = (_rec: HistoricalRecord) => {
    window.print();
  };

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      {/* Header Banner */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-indigo-600 font-extrabold text-[10px] uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-md border border-indigo-200">
            📅 Academic Governance &amp; Historical Archive ({schoolId.toUpperCase()})
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">
            Active Year Switcher &amp; Longitudinal Records
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Switch active school terms, configure teacher report card access, and
            review past multi-year student report cards.
          </p>
        </div>
        {successMessage && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">
            {successMessage}
          </div>
        )}
      </div>

      {/* 1. ACTIVE ACADEMIC YEAR & TERM SWITCHER */}
      <form
        onSubmit={handleSaveActiveSession}
        className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6"
      >
        <h3 className="text-base font-black text-slate-900 flex items-center space-x-2">
          <span>🔄</span>
          <span>Switch Active Academic Year &amp; Term (School-Wide)</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Active Academic Year
            </label>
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
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Active Term
            </label>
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
          <h3 className="text-base font-black text-slate-900">
            Class Teacher Report Card Visibility Control
          </h3>
          <p className="text-xs text-slate-600">
            Grant or restrict class teachers from viewing and printing terminal
            report cards for their assigned homeroom classes.
          </p>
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
                  <td className="px-6 py-4 font-black text-slate-900">
                    {tp.classStream}
                  </td>
                  <td className="px-6 py-4 font-semibold">
                    {tp.canViewReports ? (
                      <span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full font-bold">
                        Allowed to View
                      </span>
                    ) : (
                      <span className="bg-red-100 text-red-800 px-3 py-1 rounded-full font-bold">
                        Restricted / Hidden
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleTogglePermission(idx)}
                      className={`px-4 py-2 rounded-xl font-bold text-xs transition shadow-sm ${
                        tp.canViewReports
                          ? "bg-red-600 hover:bg-red-700 text-white"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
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

      {/* 3. HISTORICAL STUDENT ARCHIVE & PROGRESS TRACKING */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h3 className="text-base font-black text-slate-900">
              Historical Student Report Card &amp; Performance Archive
            </h3>
            <p className="text-xs text-slate-600">
              Review past academic years for longitudinal improvement tracking and
              instant reprinting.
            </p>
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
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-center text-slate-400 font-medium"
                  >
                    No historical records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 transition">
                    <td className="px-5 py-3.5 font-black text-slate-900">
                      {rec.studentName}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-indigo-600">
                      {rec.regNumber}
                    </td>
                    <td className="px-5 py-3.5 font-semibold">
                      {rec.academicYear}
                    </td>
                    <td className="px-5 py-3.5 font-semibold">{rec.term}</td>
                    <td className="px-5 py-3.5 font-semibold">
                      {rec.classStream}
                    </td>
                    <td className="px-5 py-3.5 font-black text-emerald-700">
                      {rec.averageMarks}%
                    </td>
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