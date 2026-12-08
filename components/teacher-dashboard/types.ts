"use client";

import React from "react";

export type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";

export type TeacherNavSection =
  | "welcome"
  | "marks"
  | "timetable"
  | "documents"
  | "reports";

export type ReportSubTab = "midterm" | "end_of_term" | "end_of_year";

export type PortalLanguage = "en" | "fr" | "rw" | "sw";

export const LEVEL_LABELS: Record<LevelKey, string> = {
  nursery: "Nursery",
  primary: "Primary",
  oLevel: "O-Level",
  aLevel: "A-Level",
};

export interface LevelConfig {
  enabled: boolean;
  language?: string;
  midtermsCount?: number;
}

export interface ClassStream {
  id: string;
  level: LevelKey;
  name: string;
}

export interface SubjectItem {
  id: string;
  level: LevelKey;
  classStream?: string;
  name: string;
  maxMarks?: number;
  testMax?: number;
  midtermMax?: number;
  examMax?: number;
}

export interface StudentItem {
  id: string;
  fullName: string;
  classStream: string;
  level?: LevelKey;
  regNumber?: string;
  gender?: string;
}

export interface CellScore {
  value: number | null;
  absent: boolean;
}

export interface MarkRecord {
  id: string;
  studentId: string;
  subjectId: string;
  subjectName: string;
  classStream: string;
  level: LevelKey;
  term: string;
  academicYear: string;
  slots: Record<string, CellScore>;
  updatedAt: string;
}

export interface DailyAssessmentColumn {
  id: string;
  date: string;
  title: string;
  maxMarks: number;
}

export interface DailyMarksSheetRecord {
  id: string;
  schoolId: string;
  teacherId: string;
  level: LevelKey;
  classStream: string;
  subjectId: string;
  subjectName: string;
  term: string;
  academicYear: string;
  columns: DailyAssessmentColumn[];
  scores: Record<string, Record<string, CellScore>>;
  updatedAt: string;
}

export interface TimetableSlotCell {
  day: string;
  period: string;
  className: string;
  subjectName: string;
  subjectShort?: string;
  teacherName?: string;
  teacherId?: string;
  color?: string;
  isSpecialEvent?: boolean;
  eventLabel?: string;
  isBlocked?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  email?: string;
  phone?: string;
  password?: string;
  photoUrl?: string;
  signatureUrl?: string;
  assignedClassStream?: string;
  assignedClasses?: string[];
  assignedLevels?: string[];
  assignedSubjects?: string[];
  idNumber?: string;
}

export interface TeacherSession {
  schoolId: string;
  schoolName: string;
  teacherId: string;
  teacherName: string;
  role: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  signatureUrl?: string;
  idNumber?: string;
  assignedClasses: string[];
  assignedLevels: LevelKey[];
  assignedSubjects: string[];
  loggedInAt: string;
}

export function norm(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function splitList(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v ?? "").trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    return val
      .split(/[,;|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function parseLevelKey(raw: string): LevelKey | null {
  const s = norm(raw).replace(/[^a-z0-9]/g, "");
  if (!s) return null;

  if (
    s.includes("nursery") ||
    s.includes("preprimary") ||
    s.includes("kindergarten")
  ) {
    return "nursery";
  }
  if (
    s.includes("alevel") ||
    s.includes("uppersecondary") ||
    /^s[456]$/.test(s)
  ) {
    return "aLevel";
  }
  if (
    s.includes("olevel") ||
    s.includes("ordinary") ||
    s.includes("secondary") ||
    /^s[123]$/.test(s)
  ) {
    return "oLevel";
  }
  if (s.includes("primary") || /^p[123456]$/.test(s)) {
    return "primary";
  }
  return null;
}

export function usePortalLanguage(schoolId: string): PortalLanguage {
  const [lang, setLang] = React.useState<PortalLanguage>("en");

  React.useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;
    const cleanId = norm(schoolId).replace(/\s+/g, "");

    const readLang = () => {
      const saved = localStorage.getItem(`portal_lang_${cleanId}`);
      if (
        saved === "en" ||
        saved === "fr" ||
        saved === "rw" ||
        saved === "sw"
      ) {
        setLang(saved);
      }
    };

    readLang();
    const onStorage = () => readLang();
    const onCustom = (e: Event) => {
      const ev = e as CustomEvent<{ schoolId?: string; lang?: PortalLanguage }>;
      if (
        !ev.detail?.schoolId ||
        norm(ev.detail.schoolId).replace(/\s+/g, "") === cleanId
      ) {
        if (ev.detail?.lang) {
          setLang(ev.detail.lang);
        } else {
          readLang();
        }
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("portalLanguageChanged", onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("portalLanguageChanged", onCustom);
    };
  }, [schoolId]);

  return lang;
}

export function formatTermLabel(
  termValue: string,
  lang: PortalLanguage
): string {
  const raw = String(termValue ?? "").trim();
  if (!raw) return raw;

  const match = raw.match(/^term\s*([1-9]\d*)$/i);
  if (!match) return raw;

  const num = match[1];
  const map: Record<PortalLanguage, string> = {
    en: `Term ${num}`,
    fr: `Trimestre ${num}`,
    rw: `Igihembwe cya ${num}`,
    sw: `Muhula wa ${num}`,
  };

  return map[lang] || raw;
}