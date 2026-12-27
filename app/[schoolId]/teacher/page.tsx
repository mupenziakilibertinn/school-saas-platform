"use client";

import React, { Suspense, useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  TeacherSession,
  TeacherNavSection,
  norm,
  usePortalLanguage,
} from "@/components/teacher-dashboard/types";
import type { PortalLanguage } from "@/components/teacher-dashboard/types";
import {
  cleanCompact,
  getAllSchoolStorageKeys,
  readMergedSchoolValue,
} from "@/lib/schoolKeys";
import TeacherDashboardMenu from "@/components/teacher-dashboard/TeacherDashboardMenu";
import TeacherWelcomeBoard from "@/components/teacher-dashboard/TeacherWelcomeBoard";
import TeacherRegisteringMarks from "@/components/teacher-dashboard/TeacherRegisteringMarks";
import TeacherDailyMarksSheet from "@/components/teacher-dashboard/TeacherDailyMarksSheet";
import TeacherTimetableView from "@/components/teacher-dashboard/TeacherTimetableView";
import TeacherDocumentsView from "@/components/teacher-dashboard/TeacherDocumentsView";
import TeacherReportCardView from "@/components/teacher-dashboard/TeacherReportCardView";

const PAGE_COPY: Record<
  PortalLanguage,
  {
    loading: string;
    termTab: string;
    dailyTab: string;
  }
> = {
  en: {
    loading: "Opening School Teacher Workspace...",
    termTab: "Term, Midterm & Exam Marks",
    dailyTab: "Daily Marks (Excel Long Sheet)",
  },
  fr: {
    loading: "Ouverture de l'Espace Enseignant...",
    termTab: "Notes de Trimestre, Interro & Examen",
    dailyTab: "Notes Journalières (Feuille Excel)",
  },
  rw: {
    loading: "Gufungura Aho Mwarimu Akorera...",
    termTab: "Amanota y'Igihembwe, Hagati n'Ikizamini",
    dailyTab: "Amanota ya Buri Munsi (Imbonerahamwe)",
  },
  sw: {
    loading: "Inafungua Eneo la Kazi la Mwalimu...",
    termTab: "Alama za Muhula, Katikati na Mtihani",
    dailyTab: "Alama za Kila Siku (Laha ya Excel)",
  },
};

function resolveTeacherLoginHref(
  canonicalKey?: string,
  fallbackSchoolId?: string,
  fallbackRawSchoolId?: string
): string {
  const slug = (canonicalKey || fallbackSchoolId || fallbackRawSchoolId || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");

  return slug ? `/${slug}/login?role=teacher` : "/login?role=teacher";
}

function readTeacherSessionRaw(
  rawSchoolId: string,
  candidateKeys: string[]
): string {
  const merged = readMergedSchoolValue(rawSchoolId, ["teacher_session"]);
  if (merged) return merged;

  for (const key of candidateKeys) {
    if (!key) continue;
    try {
      const direct = localStorage.getItem(`teacher_session_${key}`);
      if (direct) return direct;
    } catch {
      // Ignore storage read errors on restricted mobile browsers
    }
  }
  return "";
}

function SchoolTeacherDashboardContent() {
  const params = useParams<{ schoolId: string }>();
  const router = useRouter();
  const rawSchoolId = decodeURIComponent(params?.schoolId || "").trim();
  const schoolId = norm(rawSchoolId).replace(/\s+/g, "");
  const lang = usePortalLanguage(schoolId);
  const t = PAGE_COPY[lang];

  const [session, setSession] = useState<TeacherSession | null>(null);
  const [activeSection, setActiveSection] =
    useState<TeacherNavSection>("welcome");
  const [marksSubTab, setMarksSubTab] = useState<"term" | "daily">("term");
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;

    let cancelled = false;
    let retryTimer: number | undefined;
    const { canonicalKey, candidateKeys } = getAllSchoolStorageKeys(rawSchoolId);
    const allowedCompacts = new Set(
      [...candidateKeys, schoolId, rawSchoolId].map((k) => cleanCompact(k))
    );
    const targetHref = resolveTeacherLoginHref(
      canonicalKey,
      schoolId,
      rawSchoolId
    );

    const tryHydrate = (attempt: number) => {
      if (cancelled) return;

      const rawSession = readTeacherSessionRaw(rawSchoolId, candidateKeys);
      if (rawSession) {
        try {
          const parsed: TeacherSession = JSON.parse(rawSession);
          const sessionSchoolCompact = cleanCompact(
            parsed?.schoolId || canonicalKey
          );
          const hasIdentity = Boolean(parsed?.teacherId || parsed?.email);

          if (
            parsed &&
            hasIdentity &&
            (!parsed.schoolId || allowedCompacts.has(sessionSchoolCompact))
          ) {
            const hydratedSession: TeacherSession = {
              ...parsed,
              teacherId:
                parsed.teacherId || `teacher_${norm(parsed.email || "user")}`,
            };
            setSession(hydratedSession);

            const cleanTeacher = norm(
              hydratedSession.teacherId || hydratedSession.teacherName
            );
            const welcomePref = readMergedSchoolValue(rawSchoolId, [
              `teacher_welcome_enabled_${cleanTeacher}`,
            ]);
            setActiveSection(welcomePref === "false" ? "marks" : "welcome");
            setIsChecking(false);
            return;
          }
        } catch {
          // Retry briefly before redirecting
        }
      }

      if (attempt < 3) {
        retryTimer = window.setTimeout(() => tryHydrate(attempt + 1), 180);
        return;
      }

      setIsChecking(false);
      router.replace(targetHref);
    };

    tryHydrate(0);

    return () => {
      cancelled = true;
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [rawSchoolId, schoolId, router]);

  const handleLogout = useCallback(() => {
    if (typeof window !== "undefined") {
      const { candidateKeys } = getAllSchoolStorageKeys(rawSchoolId);
      for (const k of candidateKeys) {
        try {
          localStorage.removeItem(`teacher_session_${k}`);
        } catch {
          // Ignore storage errors on logout
        }
      }
    }
    const { canonicalKey } = getAllSchoolStorageKeys(rawSchoolId);
    router.replace(resolveTeacherLoginHref(canonicalKey, schoolId, rawSchoolId));
  }, [rawSchoolId, schoolId, router]);

  if (isChecking || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-amber-300 text-xs font-black uppercase tracking-widest">
        {t.loading}
      </div>
    );
  }

  return (
    <TeacherDashboardMenu
      session={session}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      onLogout={handleLogout}
    >
      {activeSection === "welcome" && (
        <TeacherWelcomeBoard
          session={session}
          onNavigate={setActiveSection}
        />
      )}

      {activeSection === "marks" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border-2 border-slate-900 p-2 flex flex-wrap gap-2 shadow-sm">
            <button
              type="button"
              onClick={() => setMarksSubTab("term")}
              className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                marksSubTab === "term"
                  ? "bg-slate-950 text-amber-300 shadow"
                  : "bg-slate-100 text-slate-800 hover:bg-slate-200"
              }`}
            >
              {t.termTab}
            </button>
            <button
              type="button"
              onClick={() => setMarksSubTab("daily")}
              className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                marksSubTab === "daily"
                  ? "bg-slate-950 text-amber-300 shadow"
                  : "bg-slate-100 text-slate-800 hover:bg-slate-200"
              }`}
            >
              {t.dailyTab}
            </button>
          </div>

          {marksSubTab === "term" ? (
            <TeacherRegisteringMarks session={session} />
          ) : (
            <TeacherDailyMarksSheet session={session} />
          )}
        </div>
      )}

      {activeSection === "timetable" && (
        <TeacherTimetableView session={session} />
      )}

      {activeSection === "documents" && (
        <TeacherDocumentsView session={session} />
      )}

      {activeSection === "reports" && (
        <TeacherReportCardView session={session} />
      )}
    </TeacherDashboardMenu>
  );
}

export default function SchoolTeacherDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-amber-300 text-xs font-black uppercase tracking-widest">
          Opening School Teacher Workspace...
        </div>
      }
    >
      <SchoolTeacherDashboardContent />
    </Suspense>
  );
}
