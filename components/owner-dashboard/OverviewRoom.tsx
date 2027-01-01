"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";

interface MarkEditRequest {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  term: string;
  academicYear: string;
  classStream?: string;
  subjectId?: string;
  subjectName?: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export default function OverviewRoom() {
  const params = useParams();
  const rawSchoolId = ((params?.schoolId as string) || "ngs").trim();
  const schoolId = rawSchoolId.toLowerCase().replace(/\s+/g, "");
  const [schoolName, setSchoolName] = useState("New Generation School");
  const [schoolLogo, setSchoolLogo] = useState("");
  const [schoolMotto, setSchoolMotto] = useState(
    "Excellence and Integrity in Education"
  );
  const [loc1, setLoc1] = useState("Kigali");
  const [loc2, setLoc2] = useState("");
  const [classesList, setClassesList] = useState<any[]>([]);
  const [teachersList, setTeachersList] = useState<any[]>([]);
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [levelsConfig, setLevelsConfig] = useState<any>({
    nursery: { enabled: true },
    primary: { enabled: true },
    oLevel: { enabled: false },
    aLevel: { enabled: false },
  });

  // Pending mark edit requests state & review modal
  const [editRequests, setEditRequests] = useState<MarkEditRequest[]>([]);
  const [showRequestsModal, setShowRequestsModal] = useState(false);

  const loadEditRequests = useCallback(() => {
    if (typeof window === "undefined" || !schoolId) return;
    const keys = Array.from(
      new Set(
        [schoolId, rawSchoolId]
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
      )
    );
    for (const k of keys) {
      const raw = localStorage.getItem(`school_mark_edit_requests_${k}`);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setEditRequests(parsed);
            return;
          }
        } catch {}
      }
    }
    setEditRequests([]);
  }, [schoolId, rawSchoolId]);

  const handleReviewRequest = useCallback(
    (requestId: string, decision: "approved" | "rejected") => {
      if (typeof window === "undefined" || !schoolId) return;
      const nowIso = new Date().toISOString();
      const updated = editRequests.map((req) =>
        req.id === requestId
          ? {
              ...req,
              status: decision,
              reviewedAt: nowIso,
              reviewedBy: "Administrator",
            }
          : req
      );
      setEditRequests(updated);
      const keys = Array.from(
        new Set(
          [schoolId, rawSchoolId]
            .map((k) => k.trim().toLowerCase())
            .filter(Boolean)
        )
      );
      for (const k of keys) {
        try {
          localStorage.setItem(
            `school_mark_edit_requests_${k}`,
            JSON.stringify(updated)
          );
        } catch {}
      }
      window.dispatchEvent(new Event("markEditRequestsUpdated"));
    },
    [editRequests, schoolId, rawSchoolId]
  );

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;
    const keys = Array.from(
      new Set([schoolId, rawSchoolId].map((k) => k.trim()).filter(Boolean))
    );
    const readKey = (prefix: string): string => {
      for (const k of keys) {
        const val = localStorage.getItem(`${prefix}_${k}`);
        if (val !== null && val !== "") return val;
      }
      return "";
    };
    const sn = readKey("school_name");
    const sm = readKey("school_motto");
    const s1 = readKey("school_loc1");
    const s2 = readKey("school_loc2");
    const logo =
      readKey("school_logo_base64") ||
      readKey("school_logo") ||
      readKey("school_badge") ||
      "";
    if (sn) setSchoolName(sn);
    if (sm) setSchoolMotto(sm);
    if (s1) setLoc1(s1);
    if (s2) setLoc2(s2);
    if (logo) setSchoolLogo(logo);

    const savedClasses = readKey("school_classes");
    if (savedClasses) {
      try {
        setClassesList(JSON.parse(savedClasses));
      } catch {}
    }
    const savedTeachers = readKey("school_staff");
    if (savedTeachers) {
      try {
        setTeachersList(JSON.parse(savedTeachers));
      } catch {}
    }
    const savedStudents = readKey("school_students");
    if (savedStudents) {
      try {
        setStudentsList(JSON.parse(savedStudents));
      } catch {}
    }
    const savedLevels = readKey("school_levels_v2");
    if (savedLevels) {
      try {
        setLevelsConfig(JSON.parse(savedLevels));
      } catch {}
    }

    loadEditRequests();
    const syncRequests = () => loadEditRequests();
    window.addEventListener("markEditRequestsUpdated", syncRequests);
    window.addEventListener("storage", syncRequests);

    // Load school profile & levels from Firestore
    getDoc(doc(db, "schools", schoolId))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data?.schoolName) {
          setSchoolName(String(data.schoolName));
          localStorage.setItem(
            `school_name_${schoolId}`,
            String(data.schoolName)
          );
        }
        if (data?.schoolMotto) {
          setSchoolMotto(String(data.schoolMotto));
          localStorage.setItem(
            `school_motto_${schoolId}`,
            String(data.schoolMotto)
          );
        }
        if (data?.loc1) {
          setLoc1(String(data.loc1));
          localStorage.setItem(`school_loc1_${schoolId}`, String(data.loc1));
        }
        if (data?.loc2) {
          setLoc2(String(data.loc2));
          localStorage.setItem(`school_loc2_${schoolId}`, String(data.loc2));
        }
        const remoteLogo =
          data?.logoUrl || data?.schoolLogo || data?.schoolLogoBase64 || "";
        if (remoteLogo) {
          setSchoolLogo(String(remoteLogo));
          localStorage.setItem(
            `school_logo_base64_${schoolId}`,
            String(remoteLogo)
          );
        }
        if (data?.levelsConfig && typeof data.levelsConfig === "object") {
          setLevelsConfig(data.levelsConfig);
          localStorage.setItem(
            `school_levels_v2_${schoolId}`,
            JSON.stringify(data.levelsConfig)
          );
        }
      })
      .catch(() => {});

    const unsubStudents = onSnapshot(
      collection(db, "schools", schoolId, "students"),
      (snap) => {
        if (snap.empty) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setStudentsList(list);
        localStorage.setItem(`school_students_${schoolId}`, JSON.stringify(list));
      },
      () => {}
    );
    const unsubStaff = onSnapshot(
      collection(db, "schools", schoolId, "staff"),
      (snap) => {
        if (snap.empty) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setTeachersList(list);
        localStorage.setItem(`school_staff_${schoolId}`, JSON.stringify(list));
      },
      () => {}
    );
    const unsubClasses = onSnapshot(
      collection(db, "schools", schoolId, "classes"),
      (snap) => {
        if (snap.empty) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setClassesList(list);
        localStorage.setItem(`school_classes_${schoolId}`, JSON.stringify(list));
      },
      () => {}
    );

    return () => {
      window.removeEventListener("markEditRequestsUpdated", syncRequests);
      window.removeEventListener("storage", syncRequests);
      unsubStudents();
      unsubStaff();
      unsubClasses();
    };
  }, [schoolId, rawSchoolId, loadEditRequests]);

  const pendingRequests = editRequests.filter((r) => r.status === "pending");
  const pendingTeacherNames = Array.from(
    new Set(
      pendingRequests
        .map((r) => (r.teacherName || r.teacherId || "Teacher").trim())
        .filter(Boolean)
    )
  );
  const locationString = [loc1, loc2].filter(Boolean).join(", ") || "Rwanda";
  const levelLabels: Record<string, string> = {
    nursery: "Nursery Level",
    primary: "Primary Level",
    oLevel: "Secondary (O-Level)",
    aLevel: "Secondary (A-Level)",
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 animate-fadeIn text-slate-900 pb-8 px-2">
      <style jsx>{`
        @keyframes borderRotate {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes bgShift {
          0% { background-position: 0% 50%; }
          20% { background-position: 35% 15%; }
          40% { background-position: 80% 45%; }
          60% { background-position: 100% 85%; }
          80% { background-position: 45% 95%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes orbitPath1 {
          0% { transform: translate(0px, 0px) rotate(0deg) scale(1); }
          33% { transform: translate(120px, -25px) rotate(120deg) scale(1.2); }
          66% { transform: translate(60px, 35px) rotate(240deg) scale(0.9); }
          100% { transform: translate(0px, 0px) rotate(360deg) scale(1); }
        }
        @keyframes orbitPath2 {
          0% { transform: translate(0px, 0px) rotate(0deg) scale(1); }
          33% { transform: translate(-100px, 30px) rotate(-120deg) scale(1.1); }
          66% { transform: translate(-50px, -30px) rotate(-240deg) scale(1.3); }
          100% { transform: translate(0px, 0px) rotate(-360deg) scale(1); }
        }
        @keyframes orbitPath3 {
          0% { transform: translate(0px, 0px) rotate(0deg) scale(0.9); }
          50% { transform: translate(80px, 40px) rotate(180deg) scale(1.2); }
          100% { transform: translate(0px, 0px) rotate(360deg) scale(0.9); }
        }
        @keyframes danceSlow1 {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes danceSlow2 {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        @keyframes danceSlow3 {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-9px); }
        }
        @keyframes requestPump {
          0%, 100% {
            transform: scale(1);
            box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.7);
          }
          50% {
            transform: scale(1.012);
            box-shadow: 0 0 0 10px rgba(245, 158, 11, 0);
          }
        }
        .golden-border-container {
          position: relative;
          border-radius: 1.5rem;
          padding: 2px;
          background: linear-gradient(60deg, #d97706, #fbbf24, #f59e0b, #fffbeb, #d97706);
          background-size: 300% 300%;
          animation: borderRotate 6s ease infinite;
        }
        .animated-bg-box {
          background: linear-gradient(
            125deg,
            #0c2d48,
            #1d4ed8,
            #7e22ce,
            #be185d,
            #047857,
            #0f766e,
            #b45309,
            #0c2d48
          );
          background-size: 700% 700%;
          animation: bgShift 20s ease-in-out infinite;
        }
        .animate-orbit-1 { animation: orbitPath1 10s ease-in-out infinite; }
        .animate-orbit-2 { animation: orbitPath2 12s ease-in-out infinite; }
        .animate-orbit-3 { animation: orbitPath3 8s ease-in-out infinite; }
        .animate-dance-1 { animation: danceSlow1 4s ease-in-out infinite; }
        .animate-dance-2 { animation: danceSlow2 5s ease-in-out infinite 0.5s; }
        .animate-dance-3 { animation: danceSlow3 4.5s ease-in-out infinite 1s; }
        .request-pump-banner {
          animation: requestPump 1.6s ease-in-out infinite;
        }
      `}</style>

      {/* PULSING TOP BANNER FOR PENDING MARKS EDIT REQUESTS */}
      {pendingRequests.length > 0 && (
        <button
          type="button"
          onClick={() => setShowRequestsModal(true)}
          className="request-pump-banner w-full text-left rounded-2xl border-2 border-slate-950 bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-3 shadow-xl transition cursor-pointer flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-3 w-3 rounded-full bg-rose-600 animate-ping shrink-0" />
            <span className="text-xs sm:text-sm font-black">
              There {pendingRequests.length === 1 ? "is" : "are"}{" "}
              {pendingRequests.length} subject marks edit{" "}
              {pendingRequests.length === 1 ? "request" : "requests"} from{" "}
              <span className="underline decoration-2">
                {pendingTeacherNames.join(", ")}
              </span>
              .
            </span>
          </div>
          <span className="px-3 py-1 rounded-xl bg-slate-950 text-amber-300 text-[11px] font-black uppercase shrink-0">
            Review Requests
          </span>
        </button>
      )}

      <div className="golden-border-container shadow-2xl">
        <div className="animated-bg-box text-white rounded-[calc(1.5rem-2px)] p-6 md:p-8 space-y-5 relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
            <div className="absolute top-1/4 left-1/4 text-3xl opacity-70 animate-orbit-1">
              🌸
            </div>
            <div className="absolute top-1/3 right-1/4 text-3xl opacity-70 animate-orbit-2">
              🌷
            </div>
            <div className="absolute bottom-1/4 left-1/3 text-3xl opacity-70 animate-orbit-3">
              🌺
            </div>
            <div className="absolute top-1/2 right-1/3 text-2xl opacity-60 animate-orbit-1">
              🌻
            </div>
            <div className="absolute top-10 right-10 text-2xl opacity-60 animate-orbit-2">
              🌼
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap justify-between items-center gap-4">
            <div className="space-y-1">
              <span className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider">
                ✨ Executive Dashboard Gateway
              </span>
              <div className="flex items-center gap-3.5 pt-1">
                {schoolLogo && (
                  <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-white border border-slate-200 shadow-md flex items-center justify-center p-1.5 shrink-0">
                    <img
                      src={schoolLogo}
                      alt={`${schoolName} logo`}
                      className="w-full h-full object-contain bg-white"
                    />
                  </div>
                )}
                <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white drop-shadow-md">
                  {schoolName}
                </h1>
              </div>
              <p className="text-xs text-slate-100 max-w-2xl">
                Welcome back, Institutional Administrator. Managing academic
                suites, student registries, and staff assignments efficiently.
              </p>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-4 pt-3 border-t border-white/20 text-xs font-bold">
            <div className="flex items-center space-x-2 bg-slate-950/55 px-3 py-1.5 rounded-lg border border-white/15 backdrop-blur-sm">
              <span className="text-amber-400">📍 Location:</span>
              <span className="text-white font-mono uppercase">
                {locationString}
              </span>
            </div>
            <div className="flex items-center space-x-2 bg-slate-950/55 px-3 py-1.5 rounded-lg border border-white/15 backdrop-blur-sm">
              <span className="text-pink-400">🌹 Motto:</span>
              <span className="text-amber-200 italic">
                &ldquo;{schoolMotto}&rdquo;
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-end pt-2">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center space-x-2">
            <span>📊</span>
            <span>Live Institutional Metrics &amp; Statistics</span>
          </h2>
          <p className="text-[11px] text-slate-600">
            Real-time breakdown of registered classes, staff allocations, and
            student enrollments.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <div className="bg-gradient-to-br from-pink-500 via-rose-500 to-pink-600 text-white p-5 rounded-2xl shadow-xl border-2 border-pink-300 space-y-3 animate-dance-1">
          <div className="flex justify-between items-center">
            <span className="text-[11px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-md">
              🏫 Classes Registered
            </span>
            <span className="text-xl">🏫</span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl font-black font-mono">
              {classesList.length} Total
            </p>
            <div className="space-y-1 text-[11px] font-medium border-t border-white/20 pt-1.5">
              {Object.keys(levelLabels).map((lvlKey) => {
                if (!levelsConfig[lvlKey]?.enabled) return null;
                const count = classesList.filter(
                  (c) => c.level === lvlKey
                ).length;
                return (
                  <div key={lvlKey} className="flex justify-between">
                    <span>{levelLabels[lvlKey]}:</span>
                    <strong className="font-mono">{count}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-indigo-600 via-blue-600 to-indigo-700 text-white p-5 rounded-2xl shadow-xl border-2 border-indigo-300 space-y-3 animate-dance-2">
          <div className="flex justify-between items-center">
            <span className="text-[11px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-md">
              👨‍🏫 Teachers Allocated
            </span>
            <span className="text-xl">👨‍🏫</span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl font-black font-mono">
              {teachersList.length} Total
            </p>
            <div className="space-y-1 text-[11px] font-medium border-t border-white/20 pt-1.5">
              {Object.keys(levelLabels).map((lvlKey) => {
                if (!levelsConfig[lvlKey]?.enabled) return null;
                const count = teachersList.filter(
                  (t) => t.level === lvlKey || t.assignedLevel === lvlKey
                ).length;
                return (
                  <div key={lvlKey} className="flex justify-between">
                    <span>{levelLabels[lvlKey]}:</span>
                    <strong className="font-mono">{count}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 text-white p-5 rounded-2xl shadow-xl border-2 border-amber-300 space-y-3 animate-dance-3">
          <div className="flex justify-between items-center">
            <span className="text-[11px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-md">
              👨‍🎓 Student Enrollment
            </span>
            <span className="text-xl">👨‍🎓</span>
          </div>
          <div className="space-y-1.5">
            <p className="text-2xl font-black font-mono">
              {studentsList.length} Total
            </p>
            <div className="space-y-1 text-[11px] font-medium border-t border-white/20 pt-1.5">
              {Object.keys(levelLabels).map((lvlKey) => {
                if (!levelsConfig[lvlKey]?.enabled) return null;
                const lvlStudents = studentsList.filter(
                  (s) => s.level === lvlKey
                );
                const boys = lvlStudents.filter(
                  (s) =>
                    s.gender?.toLowerCase() === "male" ||
                    s.gender?.toLowerCase() === "boy"
                ).length;
                const girls = lvlStudents.filter(
                  (s) =>
                    s.gender?.toLowerCase() === "female" ||
                    s.gender?.toLowerCase() === "girl"
                ).length;
                return (
                  <div key={lvlKey} className="flex justify-between gap-2">
                    <span>{levelLabels[lvlKey]}:</span>
                    <strong className="font-mono">
                      {lvlStudents.length} ({boys} boys | {girls} girls)
                    </strong>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* MARKS EDIT REQUESTS REVIEW MODAL */}
      {showRequestsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-slate-950 rounded-3xl max-w-xl w-full p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-black uppercase text-slate-950">
                  Subject Marks Edit Requests ({pendingRequests.length} Pending)
                </h3>
                <p className="text-xs text-slate-600">
                  Approving unlocks ONLY the requested class, subject, and term.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestsModal(false)}
                className="px-3 py-1 rounded-xl bg-slate-900 text-white text-xs font-black cursor-pointer"
              >
                Close
              </button>
            </div>
            {pendingRequests.length === 0 ? (
              <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 rounded-2xl p-4 text-center">
                All pending marks edit requests have been reviewed.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl border-2 border-slate-900 bg-amber-50/70 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-black text-slate-950">
                          {req.teacherName || req.teacherId}
                        </div>
                        <div className="text-[11px] font-bold text-slate-700">
                          {req.classStream ? `(${req.classStream}) ` : ""}
                          {req.subjectName ? `${req.subjectName} • ` : ""}
                          {req.term} • {req.academicYear}
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-300 border border-amber-700 text-amber-950 text-[10px] font-black uppercase">
                        Pending
                      </span>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-300 p-3 text-xs font-medium text-slate-800">
                      <span className="font-black text-slate-950">Reason: </span>
                      {req.reason}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleReviewRequest(req.id, "approved")}
                        className="px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                      >
                        Confirm (Approve Subject Only)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewRequest(req.id, "rejected")}
                        className="px-4 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
