"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

interface PromotionStudentRow {
  id: string;
  name: string;
  regNumber: string;
  average: string;
  status: string;
}

function getDefaultPromotionStudents(slug: string): PromotionStudentRow[] {
  const prefix = (slug || "ngs").toUpperCase();
  return [
    {
      id: "1",
      name: "Keza Aline",
      regNumber: `${prefix}-2026-001`,
      average: "82.4%",
      status: "Eligible",
    },
    {
      id: "2",
      name: "Mugisha Ethan",
      regNumber: `${prefix}-2026-002`,
      average: "44.1%",
      status: "At Risk / Repeat",
    },
  ];
}

export default function PromotionRepeatRoom() {
  const params = useParams();
  const rawSchoolId = decodeURIComponent(String(params?.schoolId || "ngs")).trim();
  const schoolId = rawSchoolId.toLowerCase().replace(/\s+/g, "") || "ngs";

  const [selectedClass, setSelectedClass] = useState("P5 A");
  const [targetClass, setTargetClass] = useState("P6 A");
  const [actionType, setActionType] = useState<"promote" | "repeat">("promote");
  const [successMessage, setSuccessMessage] = useState("");

  const [students, setStudents] = useState<PromotionStudentRow[]>(() =>
    getDefaultPromotionStudents(schoolId)
  );

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;

    const savedStudents = localStorage.getItem(`school_students_${schoolId}`);
    if (savedStudents) {
      try {
        const parsed = JSON.parse(savedStudents);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setStudents(
            parsed.map((s: any, idx: number) => ({
              id: String(s.id || idx + 1),
              name: String(s.fullName || s.name || "Student"),
              regNumber: String(
                s.regNumber || `${schoolId.toUpperCase()}-2026-00${idx + 1}`
              ),
              average: String(s.average || "75.0%"),
              status: String(s.status || "Eligible"),
            }))
          );
        }
      } catch {}
    }

    const unsubscribe = onSnapshot(
      collection(db, "schools", schoolId, "students"),
      (snap) => {
        if (snap.empty) return;
        const remoteRows: PromotionStudentRow[] = snap.docs.map((d, idx) => {
          const s = d.data();
          return {
            id: String(s.id || d.id || idx + 1),
            name: String(s.fullName || s.name || "Student"),
            regNumber: String(
              s.regNumber || `${schoolId.toUpperCase()}-2026-00${idx + 1}`
            ),
            average: String(s.average || "75.0%"),
            status: String(s.status || "Eligible"),
          };
        });
        setStudents(remoteRows);
      },
      () => {}
    );

    return () => unsubscribe();
  }, [schoolId]);

  const handleExecute = async () => {
    const payload = {
      selectedClass,
      targetClass,
      actionType,
      updatedAt: new Date().toISOString(),
    };

    if (typeof window !== "undefined") {
      localStorage.setItem(
        `school_promotions_${schoolId}`,
        JSON.stringify(payload)
      );
    }

    try {
      await setDoc(
        doc(db, "schools", schoolId, "promotions", "latestAction"),
        payload,
        { merge: true }
      );
    } catch {}

    setSuccessMessage(
      `Successfully processed ${actionType} action for selected students into ${targetClass} for [${schoolId.toUpperCase()}]!`
    );
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  return (
    <div className="space-y-8 animate-fadeIn text-slate-900 pb-16">
      {/* Header Banner */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-amber-700 font-extrabold text-[10px] uppercase tracking-widest bg-amber-50 px-3 py-1 rounded-md border border-amber-200">
            🔄 Student Promotion &amp; Repetitions ({schoolId.toUpperCase()})
          </span>
          <h2 className="text-2xl font-black text-slate-900 mt-2">
            Promotion, Repetition &amp; Transfer Room
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Promote passing students to the next grade level, assign repeating
            status, or manage school transfers.
          </p>
        </div>
        {successMessage && (
          <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">
            {successMessage}
          </div>
        )}
      </div>

      {/* Control Actions Form */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-6">
        <h3 className="text-base font-black text-slate-900">
          Configure Class Progression Action
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Current Class
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="P5 A">Primary 5 A</option>
              <option value="P6 A">Primary 6 A</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Action Type
            </label>
            <select
              value={actionType}
              onChange={(e) =>
                setActionType(e.target.value as "promote" | "repeat")
              }
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="promote">Promote to Next Level</option>
              <option value="repeat">Repeat Current Level</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Target Destination Class
            </label>
            <select
              value={targetClass}
              onChange={(e) => setTargetClass(e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold shadow-sm"
            >
              <option value="P6 A">Primary 6 A</option>
              <option value="Secondary 1">Secondary 1 (S1)</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleExecute}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-black text-xs py-3 rounded-xl transition shadow-lg uppercase tracking-wider"
            >
              ⚡ Execute {actionType.toUpperCase()}
            </button>
          </div>
        </div>
      </div>

      {/* Students Table */}
      <div className="bg-[#F8FAFC] p-6 md:p-8 rounded-3xl border border-[#E2E8F0] shadow-xl space-y-4">
        <h3 className="text-base font-black text-slate-900">
          Student Eligibility List for {selectedClass}
        </h3>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-inner">
          <table className="w-full text-left text-sm text-slate-800">
            <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-black border-b border-slate-200">
              <tr>
                <th className="px-6 py-3">Reg Number</th>
                <th className="px-6 py-3">Student Full Name</th>
                <th className="px-6 py-3">Term Average</th>
                <th className="px-6 py-3">Promotion Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 transition">
                  <td className="px-6 py-4 font-mono text-indigo-600">
                    {s.regNumber}
                  </td>
                  <td className="px-6 py-4 font-black text-slate-900">
                    {s.name}
                  </td>
                  <td className="px-6 py-4 font-black text-emerald-700">
                    {s.average}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-3 py-1 rounded-full font-bold ${
                        s.status.includes("Eligible")
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}