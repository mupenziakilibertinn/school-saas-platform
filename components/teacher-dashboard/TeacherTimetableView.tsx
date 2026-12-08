"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  LevelKey,
  LEVEL_LABELS,
  TeacherSession,
  norm,
  splitList,
  usePortalLanguage,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherTimetableViewProps {
  session: TeacherSession;
}

interface PeriodSlot {
  id: string;
  slotNumber?: number;
  name: string;
  type: "assembly" | "lesson" | "break" | "lunch" | string;
  startTime: string;
  durationMinutes: number;
  endTime: string;
}

interface ScheduledCell {
  subjectName?: string;
  shortSubject?: string;
  teacherId?: string;
  teacherName?: string;
  teacherColor?: string;
  classStream?: string;
  level?: string;
}

interface LevelTimetableBundle {
  level: LevelKey;
  workingDays: string[];
  periods: PeriodSlot[];
  specialEvents: any[];
  blockedSlots: any[];
  teacherColors: Record<string, string>;
  matrix: Record<string, Record<string, Record<string, ScheduledCell | null>>>;
  isLocked: boolean;
  optionNumber: number;
}

type TeacherPersonalSlotState =
  | {
      kind: "lesson";
      className: string;
      shortClass: string;
      subjectName: string;
      shortSubject: string;
      teacherName: string;
      color: string;
    }
  | {
      kind: "event";
      label: string;
    }
  | {
      kind: "blocked";
    }
  | {
      kind: "free";
    };

interface PersonalLevelSheet {
  level: LevelKey;
  bundle: LevelTimetableBundle;
  grid: Record<string, Record<string, TeacherPersonalSlotState>>;
  weeklyPeriods: number;
  teacherColor: string;
}

const DEFAULT_WORKING_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
];

const DEFAULT_PERIODS: PeriodSlot[] = [
  { id: "p0", slotNumber: 0, name: "Period 0", type: "assembly", startTime: "07:30", durationMinutes: 30, endTime: "08:00" },
  { id: "p1", slotNumber: 1, name: "Period 1", type: "lesson", startTime: "08:00", durationMinutes: 40, endTime: "08:40" },
  { id: "p2", slotNumber: 2, name: "Period 2", type: "lesson", startTime: "08:40", durationMinutes: 40, endTime: "09:20" },
  { id: "p3", slotNumber: 3, name: "Period 3", type: "lesson", startTime: "09:20", durationMinutes: 40, endTime: "10:00" },
  { id: "b1", slotNumber: 4, name: "Morning Break", type: "break", startTime: "10:00", durationMinutes: 20, endTime: "10:20" },
  { id: "p4", slotNumber: 5, name: "Period 4", type: "lesson", startTime: "10:20", durationMinutes: 40, endTime: "11:00" },
  { id: "p5", slotNumber: 6, name: "Period 5", type: "lesson", startTime: "11:00", durationMinutes: 40, endTime: "11:40" },
  { id: "l1", slotNumber: 7, name: "Lunch Time", type: "lunch", startTime: "11:40", durationMinutes: 60, endTime: "12:40" },
  { id: "p6", slotNumber: 8, name: "Period 6", type: "lesson", startTime: "12:40", durationMinutes: 40, endTime: "13:20" },
];

const STRICT_UNIQUE_COLORS = [
  "#22c55e",
  "#1d4ed8",
  "#f472b6",
  "#c084fc",
  "#fb923c",
  "#38bdf8",
  "#a3e635",
  "#facc15",
  "#f87171",
  "#2dd4bf",
  "#818cf8",
  "#e879f9",
  "#4ade80",
  "#60a5fa",
  "#fbbf24",
];

const TIMETABLE_COPY: Record<
  PortalLanguage,
  {
    headingPrefix: string;
    subtitle: string;
    refreshBtn: string;
    printBtn: string;
    levelLabel: string;
    periodTimesLabel: string;
    weeklyPeriodsLabel: string;
    totalWeeklyPeriods: string;
    myTimetableTitle: string;
    myClassTimetableTitle: string;
    assignedClassLabel: string;
    dayHeader: string;
    breakLabel: string;
    lunchLabel: string;
    assemblyLabel: string;
    specialEventDefault: string;
    emptyMyTimetable: string;
    emptyClassTimetable: string;
    popupBlockedError: string;
    dayNames: Record<string, string>;
  }
> = {
  en: {
    headingPrefix: "2. Timetables",
    subtitle:
      "Auto-syncs dynamically with the school master timetable and staffroom assignments.",
    refreshBtn: "Refresh",
    printBtn: "Print Timetable",
    levelLabel: "Level:",
    periodTimesLabel: "Period Times",
    weeklyPeriodsLabel: "Number of Periods",
    totalWeeklyPeriods: "Total Weekly Periods",
    myTimetableTitle: "My Teaching Timetable",
    myClassTimetableTitle: "My Class' Timetable",
    assignedClassLabel: "Assigned Class:",
    dayHeader: "DAY",
    breakLabel: "BREAK",
    lunchLabel: "LUNCH",
    assemblyLabel: "P0",
    specialEventDefault: "EVENT",
    emptyMyTimetable:
      "No personal teaching periods have been published for your account yet.",
    emptyClassTimetable:
      "No classroom timetable has been published for this class yet.",
    popupBlockedError:
      "Pop-up blocked by browser. Please allow pop-ups for this site and click Print again.",
    dayNames: {
      Monday: "Monday",
      Tuesday: "Tuesday",
      Wednesday: "Wednesday",
      Thursday: "Thursday",
      Friday: "Friday",
      Saturday: "Saturday",
    },
  },
  fr: {
    headingPrefix: "2. Emplois du Temps",
    subtitle:
      "Synchronisation automatique avec l'emploi du temps principal et les affectations.",
    refreshBtn: "Actualiser",
    printBtn: "Imprimer",
    levelLabel: "Niveau :",
    periodTimesLabel: "Horaires",
    weeklyPeriodsLabel: "Nombre de Périodes",
    totalWeeklyPeriods: "Total Périodes / Semaine",
    myTimetableTitle: "Mon Emploi du Temps",
    myClassTimetableTitle: "Emploi du Temps de Ma Classe",
    assignedClassLabel: "Classe Assignée :",
    dayHeader: "JOUR",
    breakLabel: "PAUSE",
    lunchLabel: "DÉJEUNER",
    assemblyLabel: "P0",
    specialEventDefault: "ÉVÉNEMENT",
    emptyMyTimetable:
      "Aucune séance personnelle n'a encore été publiée pour votre compte.",
    emptyClassTimetable:
      "Aucun emploi du temps n'a encore été publié pour cette classe.",
    popupBlockedError:
      "Fenêtre bloquée par le navigateur. Autorisez les pop-ups puis réessayez.",
    dayNames: {
      Monday: "Lundi",
      Tuesday: "Mardi",
      Wednesday: "Mercredi",
      Thursday: "Jeudi",
      Friday: "Vendredi",
      Saturday: "Samedi",
    },
  },
  rw: {
    headingPrefix: "2. Ingengabihe",
    subtitle:
      "Ihinduka mu buryo bwikora igihe cyose ingengabihe nkuru cyangwa inshingano bihinduwe.",
    refreshBtn: "Vugurura",
    printBtn: "Sohora ku Rupapuro",
    levelLabel: "Icyiciro:",
    periodTimesLabel: "Amasaha y'Amasomo",
    weeklyPeriodsLabel: "Umubare w'Amasaha",
    totalWeeklyPeriods: "Amasaha Yose mu Cyumweru",
    myTimetableTitle: "Ingengabihe Yanjye y'Amasomo",
    myClassTimetableTitle: "Ingengabihe y'Ishuri Ryanjye",
    assignedClassLabel: "Ishuri Ryahawe:",
    dayHeader: "UMUNSI",
    breakLabel: "AKARUHUKO",
    lunchLabel: "IFUNGURO",
    assemblyLabel: "P0",
    specialEventDefault: "IGIKORWA",
    emptyMyTimetable:
      "Nta masaha yawe bwite arashyirwa hanze kuri konti yawe.",
    emptyClassTimetable:
      "Nta ngengabihe y'iri shuri irashyirwa hanze.",
    popupBlockedError:
      "Mushakisha yabujije idirishya ryo gusohora. Emera pop-ups maze wongere ugerageze.",
    dayNames: {
      Monday: "Kuwa Mbere",
      Tuesday: "Kuwa Kabiri",
      Wednesday: "Kuwa Gatatu",
      Thursday: "Kuwa Kane",
      Friday: "Kuwa Gatanu",
      Saturday: "Kuwa Gatandatu",
    },
  },
  sw: {
    headingPrefix: "2. Ratiba za Vipindi",
    subtitle:
      "Inajisasisha kiotomatiki ratiba kuu ya shule au mgawo wa walimu ukibadilishwa.",
    refreshBtn: "Onyesha Upya",
    printBtn: "Chapisha Ratiba",
    levelLabel: "Kiwango:",
    periodTimesLabel: "Muda wa Vipindi",
    weeklyPeriodsLabel: "Idadi ya Vipindi",
    totalWeeklyPeriods: "Jumla ya Vipindi kwa Wiki",
    myTimetableTitle: "Ratiba Yangu ya Kufundisha",
    myClassTimetableTitle: "Ratiba ya Darasa Langu",
    assignedClassLabel: "Darasa Ulilopangiwa:",
    dayHeader: "SIKU",
    breakLabel: "MAPUMZIKO",
    lunchLabel: "CHAKULA",
    assemblyLabel: "P0",
    specialEventDefault: "TUKIO",
    emptyMyTimetable:
      "Hakuna vipindi vyako binafsi vilivyochapishwa bado.",
    emptyClassTimetable:
      "Hakuna ratiba ya darasa hili iliyochapishwa bado.",
    popupBlockedError:
      "Dirisha limezuiwa na kivinjari. Ruhusu pop-ups kisha ujaribu tena.",
    dayNames: {
      Monday: "Jumatatu",
      Tuesday: "Jumanne",
      Wednesday: "Jumatano",
      Thursday: "Alhamisi",
      Friday: "Ijumaa",
      Saturday: "Jumamosi",
    },
  },
};

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanClassLabel(raw: string): string {
  return String(raw || "").trim();
}

function getCanonicalClassKey(raw: string): string {
  const normalized = cleanClassLabel(raw)
    .toLowerCase()
    .replace(/\btree\b/g, "three")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const codeMatch = normalized.match(/\b([pnst]\d+)\b/);
  if (codeMatch) return codeMatch[1];
  return normalized;
}

function toShortClassForm(rawClass: string): string {
  const cleaned = cleanClassLabel(rawClass);
  if (!cleaned) return "";
  const lower = cleaned
    .toLowerCase()
    .replace(/\btree\b/g, "three")
    .trim();
  const wordNumMap: Record<string, string> = {
    one: "1",
    two: "2",
    three: "3",
    four: "4",
    five: "5",
    six: "6",
    first: "1",
    second: "2",
    third: "3",
    fourth: "4",
    fifth: "5",
    sixth: "6",
  };
  const directCode = lower.match(/\b([pnst])[\s\-_]*([1-6])\b/);
  if (directCode) {
    return `${directCode[1].toUpperCase()}${directCode[2]}`;
  }
  if (lower.includes("primary")) {
    const digitMatch = lower.match(/\b([1-6])\b/);
    if (digitMatch) return `P${digitMatch[1]}`;
    for (const [word, num] of Object.entries(wordNumMap)) {
      if (new RegExp(`\\b${word}\\b`).test(lower)) return `P${num}`;
    }
    return cleaned.replace(/^primary\s*/i, "").trim() || "PRI";
  }
  if (lower.includes("baby") || lower === "n1") return "BABY";
  if (lower.includes("middle") || lower === "n2") return "MID";
  if (lower.includes("top") || lower === "n3") return "TOP";
  if (lower.includes("nursery")) {
    const digitMatch = lower.match(/\b([1-3])\b/);
    if (digitMatch) return `N${digitMatch[1]}`;
    return cleaned.replace(/^nursery\s*/i, "").trim() || "NUR";
  }
  if (lower.includes("senior") || lower.includes("secondary")) {
    const digitMatch = lower.match(/\b([1-6])\b/);
    if (digitMatch) return `S${digitMatch[1]}`;
    for (const [word, num] of Object.entries(wordNumMap)) {
      if (new RegExp(`\\b${word}\\b`).test(lower)) return `S${num}`;
    }
  }
  if (cleaned.length <= 7) return cleaned;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const mapped = wordNumMap[last.toLowerCase()] || last;
    const prefix = parts[0][0].toUpperCase();
    if (/^[1-6]$/.test(mapped)) return `${prefix}${mapped}`;
    return `${prefix}-${mapped.slice(0, 4)}`;
  }
  return cleaned.slice(0, 7);
}

function isStandardLessonSlot(slot: PeriodSlot): boolean {
  const cleanName = (slot?.name || "").trim();
  return slot?.type === "lesson" && /^Period\s+[1-9]\d*$/i.test(cleanName);
}

function getSlotKey(slot: PeriodSlot, idx: number): string {
  return String(slot?.id || slot?.name || `slot_${idx}`);
}

function getShortSlotHeader(slot: PeriodSlot, idx: number): string {
  if (!isStandardLessonSlot(slot)) {
    const lowered = `${slot?.type || ""} ${slot?.name || ""}`.toLowerCase();
    if (lowered.includes("lunch")) return "LCH";
    if (lowered.includes("break") || lowered.includes("recess")) return "BRK";
    if (
      /^Period\s+0$/i.test((slot?.name || "").trim()) ||
      slot?.type === "assembly"
    ) {
      return "0";
    }
    return (slot?.name || String(idx)).slice(0, 3).toUpperCase();
  }
  const match = (slot?.name || "").trim().match(/^Period\s+(\d+)$/i);
  if (match) return match[1];
  return String(idx);
}

function normalizeSubjectKey(subjectName: string): string {
  return (subjectName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function toShortSubjectForm(subjectName: string): string {
  const clean = (subjectName || "").trim();
  if (!clean) return "SUB";
  const normKey = normalizeSubjectKey(clean);
  const knownMap: Record<string, string> = {
    mathematics: "MAT",
    maths: "MAT",
    math: "MAT",
    english: "ENG",
    "english language": "ENG",
    "english literature": "LIT",
    literature: "LIT",
    "science and elementary technology": "SET",
    science: "SET",
    "elementary science": "SET",
    "social studies": "SS",
    "social and religious studies": "SS",
    kinyarwanda: "KINY",
    kiny: "KINY",
    french: "FR",
    fre: "FR",
    kiswahili: "SWA",
    swahili: "SWA",
    ict: "ICT",
    computing: "ICT",
    reading: "SP-READ",
    "english reading": "SP-READ",
    "special reading": "SP-READ",
    "general studies": "GUS0",
    numeracy: "NUM",
    literacy: "LIT",
    "creative arts": "CA",
    "fine art": "FA",
    "fine arts": "FA",
    "physical education": "PE",
    sports: "PE",
    sport: "PE",
  };
  if (knownMap[normKey]) return knownMap[normKey];
  const words = normKey.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  const initials = words
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  if (initials.length >= 2 && initials.length <= 4) return initials;
  return words[0].slice(0, 3).toUpperCase();
}

function getReadableTextColor(hexColor?: string): string {
  const clean = (hexColor || "#22c55e").replace("#", "");
  if (clean.length !== 6) return "#0f172a";
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return "#0f172a";
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.52 ? "#0f172a" : "#ffffff";
}

function normalizePersonName(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/\b(tr|teacher|mr|mrs|ms|miss|dr|prof)\.?\s*/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function inferLevelFromClassName(className: string): LevelKey {
  const cName = String(className || "").toLowerCase();
  if (
    cName.includes("nursery") ||
    cName.includes("top") ||
    cName.includes("middle") ||
    cName.includes("baby") ||
    /\bn[1-3]\b/.test(cName)
  ) {
    return "nursery";
  }
  if (/\bs[1-3]\b/.test(cName)) return "oLevel";
  if (/\bs[4-6]\b/.test(cName)) return "aLevel";
  return "primary";
}

export default function TeacherTimetableView({
  session,
}: TeacherTimetableViewProps) {
  const {
    schoolId,
    schoolName,
    teacherId,
    teacherName,
    role,
    assignedClasses,
  } = session;
  const lang = usePortalLanguage(schoolId);
  const t = TIMETABLE_COPY[lang];

  const [selectedClassTimetable, setSelectedClassTimetable] =
    useState<string>("");
  const [selectedPersonalLevel, setSelectedPersonalLevel] = useState<
    LevelKey | "ALL"
  >("ALL");
  const [levelBundles, setLevelBundles] = useState<
    Partial<Record<LevelKey, LevelTimetableBundle>>
  >({});
  const [staffDirectoryRecord, setStaffDirectoryRecord] = useState<any>(null);
  const [allocationsList, setAllocationsList] = useState<any[]>([]);
  const [showPeriodTimes, setShowPeriodTimes] = useState<boolean>(true);
  const [showWeeklyPeriods, setShowWeeklyPeriods] = useState<boolean>(true);
  const [printError, setPrintError] = useState<string | null>(null);

  const getScopeVariants = useCallback(() => {
    const raw = String(schoolId || "").trim().toLowerCase();
    const compact = raw.replace(/-/g, "");
    const fromName = String(schoolName || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const fromNameCompact = fromName.replace(/-/g, "");
    return Array.from(
      new Set(
        [raw, compact, fromName, fromNameCompact, "ngs", "default"].filter(
          Boolean
        )
      )
    );
  }, [schoolId, schoolName]);

  const loadAllTimetableAndStaffData = useCallback(() => {
    if (typeof window === "undefined") return;
    const variants = getScopeVariants();

    const staffKeys = [
      ...variants.map((v) => `school_staff_directory_${v}`),
      "school_staff_directory",
    ];
    let matchedStaff: any = null;
    for (const sk of staffKeys) {
      const rawStaff = localStorage.getItem(sk);
      if (!rawStaff) continue;
      try {
        const list = JSON.parse(rawStaff);
        if (!Array.isArray(list)) continue;
        matchedStaff =
          list.find((m: any) => {
            if (!m) return false;
            if (
              teacherId &&
              String(m.id || "").trim().toLowerCase() ===
                String(teacherId).trim().toLowerCase()
            ) {
              return true;
            }
            const sEmail = String((session as any)?.email || "")
              .trim()
              .toLowerCase();
            if (
              sEmail &&
              String(m.email || "").trim().toLowerCase() === sEmail
            ) {
              return true;
            }
            const sPhone = String((session as any)?.phone || "").replace(
              /\D+/g,
              ""
            );
            const mPhone = String(m.phone || "").replace(/\D+/g, "");
            if (sPhone && mPhone && sPhone === mPhone) {
              return true;
            }
            const a = normalizePersonName(m.name || "");
            const b = normalizePersonName(teacherName || "");
            return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
          }) || null;
        if (matchedStaff) break;
      } catch {}
    }
    setStaffDirectoryRecord(matchedStaff);

    const allocKeys = [
      ...variants.flatMap((v) => [
        `school_teacher_allocations_${v}`,
        `school_staff_allocations_${v}`,
        `teacher_allocations_${v}`,
      ]),
      "school_teacher_allocations",
    ];
    for (const ak of allocKeys) {
      const rawAlloc = localStorage.getItem(ak);
      if (!rawAlloc) continue;
      try {
        const parsed = JSON.parse(rawAlloc);
        if (Array.isArray(parsed)) {
          setAllocationsList(parsed);
          break;
        }
      } catch {}
    }

    const bundles: Partial<Record<LevelKey, LevelTimetableBundle>> = {};
    (Object.keys(LEVEL_LABELS) as LevelKey[]).forEach((lvl) => {
      let foundLock: any = null;
      for (const v of variants) {
        const raw = localStorage.getItem(`timetable_lock_state_${v}_${lvl}`);
        if (raw) {
          try {
            foundLock = JSON.parse(raw);
            break;
          } catch {}
        }
      }

      let foundRules: any = null;
      for (const v of variants) {
        const raw =
          localStorage.getItem(`timetable_rules_saved_${v}_${lvl}`) ||
          localStorage.getItem(`timetable_rules_${lvl}`);
        if (raw) {
          try {
            foundRules = JSON.parse(raw);
            break;
          } catch {}
        }
      }

      if (!foundLock && !foundRules) return;

      const snap = foundRules || {};
      const lockRec = foundLock || {};
      const workingDays: string[] =
        Array.isArray(snap.workingDays) && snap.workingDays.length > 0
          ? snap.workingDays
          : Array.isArray(lockRec.workingDays) && lockRec.workingDays.length > 0
          ? lockRec.workingDays
          : DEFAULT_WORKING_DAYS;

      const periods: PeriodSlot[] =
        Array.isArray(snap.periods) && snap.periods.length > 0
          ? snap.periods
          : Array.isArray(lockRec.periods) && lockRec.periods.length > 0
          ? lockRec.periods
          : DEFAULT_PERIODS;

      const matrix: Record<
        string,
        Record<string, Record<string, ScheduledCell | null>>
      > =
        (lockRec.lockedTimetable && lockRec.lockedMatrix) ||
        lockRec.lockedMatrix ||
        snap.lockedMatrix ||
        snap.generatedTimetable ||
        {};

      bundles[lvl] = {
        level: lvl,
        workingDays,
        periods,
        specialEvents: snap.specialEvents ?? lockRec.specialEvents ?? [],
        blockedSlots: snap.blockedSlots ?? lockRec.blockedSlots ?? [],
        teacherColors: {
          ...(snap.teacherColors || {}),
          ...(lockRec.teacherColors || {}),
        },
        matrix,
        isLocked: Boolean(lockRec.lockedTimetable ?? snap.lockedTimetable),
        optionNumber: Number(
          lockRec.lockedOptionNumber ?? snap.lockedOptionNumber ?? 1
        ),
      };
    });

    setLevelBundles(bundles);
  }, [getScopeVariants, session, teacherId, teacherName]);

  // Dynamic automatic refresh as soon as timetables or staff allocations change in owner/admin
  useEffect(() => {
    loadAllTimetableAndStaffData();
    const sync = () => loadAllTimetableAndStaffData();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        loadAllTimetableAndStaffData();
      }
    };

    window.addEventListener("storage", sync);
    window.addEventListener("timetableUpdated", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", onVisibility);

    const pollTimer = window.setInterval(sync, 2000);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("timetableUpdated", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(pollTimer);
    };
  }, [loadAllTimetableAndStaffData]);

  const isCurrentTeacherCell = useCallback(
    (cell?: ScheduledCell | null): boolean => {
      if (!cell) return false;
      const candidateIds = [teacherId, staffDirectoryRecord?.id]
        .map((v) => String(v || "").trim().toLowerCase())
        .filter(Boolean);

      const cellId = String(cell.teacherId || "").trim().toLowerCase();
      if (cellId && candidateIds.includes(cellId)) return true;

      const candidateNames = [teacherName, staffDirectoryRecord?.name]
        .map((v) => normalizePersonName(v || ""))
        .filter(Boolean);

      const cellName = normalizePersonName(cell.teacherName || "");
      if (!cellName) return false;
      return candidateNames.some(
        (n) => n === cellName || n.includes(cellName) || cellName.includes(n)
      );
    },
    [teacherId, teacherName, staffDirectoryRecord]
  );

  // Resolve assigned classes for Class Teachers
  const classTeacherClasses = useMemo(() => {
    const fromSession = [
      ...(Array.isArray(assignedClasses) ? assignedClasses : []),
      ...splitList(assignedClasses),
    ];
    const fromStaffDir = staffDirectoryRecord?.assignedClassStream
      ? splitList(staffDirectoryRecord.assignedClassStream)
      : [];
    const fromAllocations = allocationsList
      .filter(
        (a: any) =>
          Boolean(a?.isClassTeacher) &&
          isCurrentTeacherCell({
            teacherId: a?.teacherId,
            teacherName: a?.teacherName,
          })
      )
      .map((a: any) => a?.classStream || a?.class || a?.className || "");

    const combined = [...fromStaffDir, ...fromSession, ...fromAllocations]
      .map((c) => cleanClassLabel(String(c || "")))
      .filter(Boolean);

    const dedupedByCanon = new Map<string, string>();
    combined.forEach((cls) => {
      const canon = getCanonicalClassKey(cls);
      if (canon && !dedupedByCanon.has(canon)) {
        dedupedByCanon.set(canon, cls);
      }
    });

    return Array.from(dedupedByCanon.values());
  }, [staffDirectoryRecord, assignedClasses, allocationsList, isCurrentTeacherCell]);

  const hasAssignedClass = classTeacherClasses.length > 0;

  useEffect(() => {
    if (classTeacherClasses.length === 0) {
      setSelectedClassTimetable("");
      return;
    }
    if (
      !selectedClassTimetable ||
      !classTeacherClasses.some(
        (c) =>
          getCanonicalClassKey(c) ===
          getCanonicalClassKey(selectedClassTimetable)
      )
    ) {
      setSelectedClassTimetable(classTeacherClasses[0]);
    }
  }, [classTeacherClasses, selectedClassTimetable]);

  const getSpecialEventForSlot = useCallback(
    (
      bundle: LevelTimetableBundle,
      className: string,
      day: string,
      slot: PeriodSlot,
      slotKey: string
    ) => {
      const targetCanon = getCanonicalClassKey(className);
      for (const ev of bundle.specialEvents || []) {
        const evDays =
          ev.dayMode === "all"
            ? bundle.workingDays
            : Array.isArray(ev.days) && ev.days.length > 0
            ? ev.days
            : ev.day
            ? [ev.day]
            : [];
        if (!evDays.includes(day)) continue;
        const applies =
          (ev.affectedClasses || "all") === "all" ||
          (Array.isArray(ev.selectedClasses) &&
            ev.selectedClasses
              .map((c: string) => getCanonicalClassKey(c))
              .includes(targetCanon));
        if (!applies) continue;
        const covered: string[] = Array.isArray(ev.coveredPeriods)
          ? ev.coveredPeriods
          : [];
        if (
          covered.includes(slot.name) ||
          covered.includes(slotKey) ||
          covered.includes(slot.id)
        ) {
          return ev;
        }
      }
      return null;
    },
    []
  );

  const isSlotBlocked = useCallback(
    (
      bundle: LevelTimetableBundle,
      className: string,
      day: string,
      slot: PeriodSlot,
      slotKey: string
    ) => {
      const targetCanon = getCanonicalClassKey(className);
      for (const b of bundle.blockedSlots || []) {
        const bDays =
          b.dayMode === "all"
            ? bundle.workingDays
            : Array.isArray(b.days) && b.days.length > 0
            ? b.days
            : b.day
            ? [b.day]
            : [];
        if (!bDays.includes(day)) continue;
        if (b.scope === "specific" && Array.isArray(b.selectedClasses)) {
          const matchesClass = b.selectedClasses
            .map((c: string) => getCanonicalClassKey(c))
            .includes(targetCanon);
          if (!matchesClass) continue;
        }
        const blockedLabels: string[] = Array.isArray(b.periodNames)
          ? b.periodNames
          : [];
        if (
          blockedLabels.includes(slot.name) ||
          blockedLabels.includes(slotKey) ||
          blockedLabels.includes(slot.id)
        ) {
          return b;
        }
      }
      return null;
    },
    []
  );

  // Build personal timetable sheets per level where this teacher has lessons or allocations
  const personalSheetsData = useMemo(() => {
    const orderedLevels = Object.keys(LEVEL_LABELS) as LevelKey[];
    const activeLevelsSet = new Set<LevelKey>();

    orderedLevels.forEach((lvl) => {
      const b = levelBundles[lvl];
      if (!b) return;
      Object.values(b.matrix || {}).forEach((dayMap) => {
        Object.values(dayMap || {}).forEach((slotMap) => {
          Object.values(slotMap || {}).forEach((cell) => {
            if (isCurrentTeacherCell(cell)) {
              activeLevelsSet.add(lvl);
            }
          });
        });
      });
    });

    allocationsList.forEach((a: any) => {
      if (
        isCurrentTeacherCell({
          teacherId: a?.teacherId,
          teacherName: a?.teacherName,
        })
      ) {
        const rawLvl = String(a?.level || a?.levelKey || "").trim();
        if (rawLvl && rawLvl in LEVEL_LABELS) {
          activeLevelsSet.add(rawLvl as LevelKey);
        } else {
          const c = String(
            a?.classStream || a?.class || a?.className || ""
          ).trim();
          if (c) activeLevelsSet.add(inferLevelFromClassName(c));
        }
      }
    });

    const recordLevels = Array.isArray((session as any)?.levels)
      ? (session as any).levels
      : Array.isArray(staffDirectoryRecord?.levels)
      ? staffDirectoryRecord.levels
      : [];
    recordLevels.forEach((lvl: string) => {
      if (lvl in LEVEL_LABELS) activeLevelsSet.add(lvl as LevelKey);
    });

    let activeLevels = orderedLevels.filter((lvl) => activeLevelsSet.has(lvl));

    if (activeLevels.length === 0) {
      const fallbackLvl =
        (recordLevels.find((lvl: string) => lvl in LEVEL_LABELS) as LevelKey) ||
        (levelBundles.primary
          ? "primary"
          : (orderedLevels.find((lvl) => Boolean(levelBundles[lvl])) as
              | LevelKey
              | undefined));
      if (fallbackLvl && levelBundles[fallbackLvl]) {
        activeLevels = [fallbackLvl];
      }
    }

    const sheets: PersonalLevelSheet[] = [];

    activeLevels.forEach((lvl) => {
      const bundle = levelBundles[lvl];
      if (!bundle) return;

      const taughtClasses = new Set<string>();
      const lessonLookup = new Map<
        string,
        {
          className: string;
          shortClass: string;
          subjectName: string;
          shortSubject: string;
          teacherName: string;
          color: string;
        }
      >();

      let detectedColor =
        bundle.teacherColors?.[teacherId] ||
        bundle.teacherColors?.[teacherName] ||
        "#22c55e";

      Object.entries(bundle.matrix || {}).forEach(([clsKey, dayMap]) => {
        bundle.workingDays.forEach((day) => {
          bundle.periods.forEach((slot, sIdx) => {
            if (!isStandardLessonSlot(slot)) return;
            const slotKey = getSlotKey(slot, sIdx);
            const cell = dayMap?.[day]?.[slotKey];
            if (!isCurrentTeacherCell(cell) || !cell) return;

            const cleanCls = cleanClassLabel(cell.classStream || clsKey);
            taughtClasses.add(cleanCls);
            if (cell.teacherColor) detectedColor = cell.teacherColor;

            lessonLookup.set(`${day}__${slotKey}`, {
              className: cleanCls,
              shortClass: toShortClassForm(cleanCls),
              subjectName: cell.subjectName || cell.shortSubject || "Subject",
              shortSubject: toShortSubjectForm(
                cell.subjectName || cell.shortSubject || ""
              ),
              teacherName: String(cell.teacherName || teacherName).trim(),
              color: cell.teacherColor || detectedColor,
            });
          });
        });
      });

      allocationsList.forEach((a: any) => {
        if (
          isCurrentTeacherCell({
            teacherId: a?.teacherId,
            teacherName: a?.teacherName,
          })
        ) {
          const cls = cleanClassLabel(
            a?.classStream || a?.class || a?.className || ""
          );
          if (cls) taughtClasses.add(cls);
        }
      });

      const relevantClasses =
        taughtClasses.size > 0
          ? Array.from(taughtClasses)
          : Object.keys(bundle.matrix || {});

      const grid: Record<string, Record<string, TeacherPersonalSlotState>> = {};
      let weeklyPeriods = 0;

      bundle.workingDays.forEach((day) => {
        grid[day] = {};
        bundle.periods.forEach((slot, sIdx) => {
          const slotKey = getSlotKey(slot, sIdx);
          if (!isStandardLessonSlot(slot)) {
            grid[day][slotKey] = { kind: "free" };
            return;
          }

          const assigned = lessonLookup.get(`${day}__${slotKey}`);
          if (assigned) {
            grid[day][slotKey] = { kind: "lesson", ...assigned };
            weeklyPeriods += 1;
            return;
          }

          let matchedEventLabel = "";
          for (const cls of relevantClasses) {
            const ev = getSpecialEventForSlot(bundle, cls, day, slot, slotKey);
            if (ev) {
              matchedEventLabel = String(
                ev.name ||
                  ev.title ||
                  ev.eventName ||
                  ev.activityName ||
                  ev.type ||
                  t.specialEventDefault
              ).trim();
              break;
            }
          }
          if (matchedEventLabel) {
            grid[day][slotKey] = { kind: "event", label: matchedEventLabel };
            return;
          }

          let anyBlocked = false;
          for (const cls of relevantClasses) {
            if (isSlotBlocked(bundle, cls, day, slot, slotKey)) {
              anyBlocked = true;
              break;
            }
          }
          if (anyBlocked) {
            grid[day][slotKey] = { kind: "blocked" };
            return;
          }

          grid[day][slotKey] = { kind: "free" };
        });
      });

      sheets.push({
        level: lvl,
        bundle,
        grid,
        weeklyPeriods,
        teacherColor: detectedColor,
      });
    });

    return {
      sheets,
    };
  }, [
    levelBundles,
    allocationsList,
    session,
    staffDirectoryRecord,
    isCurrentTeacherCell,
    teacherId,
    teacherName,
    getSpecialEventForSlot,
    isSlotBlocked,
    t.specialEventDefault,
  ]);

  const activeLevelsList = useMemo(
    () => personalSheetsData.sheets.map((s) => s.level),
    [personalSheetsData.sheets]
  );

  // When teacher belongs to more than 2 levels, allow choosing which level timetable to view
  const hasMoreThanTwoLevels = activeLevelsList.length > 2;

  useEffect(() => {
    if (!hasMoreThanTwoLevels) {
      setSelectedPersonalLevel("ALL");
    } else if (
      selectedPersonalLevel === "ALL" ||
      !activeLevelsList.includes(selectedPersonalLevel)
    ) {
      setSelectedPersonalLevel(activeLevelsList[0]);
    }
  }, [hasMoreThanTwoLevels, activeLevelsList, selectedPersonalLevel]);

  const visiblePersonalSheets = useMemo(() => {
    if (!hasMoreThanTwoLevels || selectedPersonalLevel === "ALL") {
      return personalSheetsData.sheets;
    }
    return personalSheetsData.sheets.filter(
      (s) => s.level === selectedPersonalLevel
    );
  }, [hasMoreThanTwoLevels, selectedPersonalLevel, personalSheetsData.sheets]);

  // Build "My Class' Timetable" for the selected assigned class stream
  const classTimetableData = useMemo(() => {
    if (!selectedClassTimetable) {
      return {
        bundle: null as LevelTimetableBundle | null,
        classRow: {} as Record<string, Record<string, ScheduledCell | null>>,
        hasAnyEntries: false,
        uniqueTeacherColorMap: {} as Record<string, string>,
      };
    }

    const targetCanon = getCanonicalClassKey(selectedClassTimetable);
    const allBundles = Object.values(levelBundles).filter(
      Boolean
    ) as LevelTimetableBundle[];

    let matchedBundle: LevelTimetableBundle | null = null;
    let matchedMatrixKey = "";

    for (const b of allBundles) {
      const foundKey = Object.keys(b.matrix || {}).find(
        (k) => getCanonicalClassKey(k) === targetCanon
      );
      if (foundKey) {
        matchedBundle = b;
        matchedMatrixKey = foundKey;
        break;
      }
    }

    if (!matchedBundle) {
      const inferredLvl = inferLevelFromClassName(selectedClassTimetable);
      matchedBundle =
        levelBundles[inferredLvl] || levelBundles.primary || allBundles[0] || null;
    }

    if (!matchedBundle) {
      return {
        bundle: null,
        classRow: {},
        hasAnyEntries: false,
        uniqueTeacherColorMap: {},
      };
    }

    const classRow = matchedMatrixKey
      ? matchedBundle.matrix?.[matchedMatrixKey] || {}
      : {};

    let hasAnyEntries = false;
    const colorMap: Record<string, string> = {};
    const usedColors = new Set<string>();
    let colorIdx = 0;

    matchedBundle.workingDays.forEach((day) => {
      matchedBundle!.periods.forEach((slot, sIdx) => {
        const cell = classRow?.[day]?.[getSlotKey(slot, sIdx)];
        if (!cell) return;
        hasAnyEntries = true;
        const tKey = String(cell.teacherId || cell.teacherName || "").trim();
        if (!tKey || colorMap[tKey]) return;

        const pref = (
          cell.teacherColor ||
          matchedBundle!.teacherColors?.[tKey] ||
          matchedBundle!.teacherColors?.[String(cell.teacherName || "").trim()] ||
          ""
        ).trim();

        if (pref && !usedColors.has(pref.toLowerCase())) {
          usedColors.add(pref.toLowerCase());
          colorMap[tKey] = pref;
        } else {
          let assigned = "";
          for (let i = 0; i < STRICT_UNIQUE_COLORS.length; i++) {
            const cand =
              STRICT_UNIQUE_COLORS[(colorIdx + i) % STRICT_UNIQUE_COLORS.length];
            if (!usedColors.has(cand.toLowerCase())) {
              usedColors.add(cand.toLowerCase());
              assigned = cand;
              break;
            }
          }
          colorMap[tKey] = assigned || `hsl(${(colorIdx * 59) % 360}, 78%, 55%)`;
          colorIdx += 1;
        }
      });
    });

    return {
      bundle: matchedBundle,
      classRow,
      hasAnyEntries,
      uniqueTeacherColorMap: colorMap,
    };
  }, [selectedClassTimetable, levelBundles]);

  const handlePrintCurrentView = () => {
    setPrintError(null);
    if (typeof window === "undefined") return;

    const primaryPersonalSheet =
      visiblePersonalSheets[0] || personalSheetsData.sheets[0] || null;
    const bundle = primaryPersonalSheet?.bundle || classTimetableData.bundle;
    const isPersonal = Boolean(primaryPersonalSheet);

    if (!bundle) {
      setPrintError(t.emptyMyTimetable);
      return;
    }

    try {
      const printWin = window.open("", "_blank", "width=1440,height=960");
      if (!printWin) {
        setPrintError(t.popupBlockedError);
        return;
      }

      const schoolLabel = schoolName || "School";
      const levelTitle = LEVEL_LABELS[bundle.level] || bundle.level;
      const headerCells = bundle.periods
        .map((slot, sIdx) => {
          const code = escapeHtml(getShortSlotHeader(slot, sIdx));
          const timeRange =
            showPeriodTimes && slot.startTime && slot.endTime
              ? `<div class="slot-time">${escapeHtml(
                  slot.startTime
                )}–${escapeHtml(slot.endTime)}</div>`
              : "";
          return `<th class="slot-th ${
            isStandardLessonSlot(slot) ? "lesson-th" : "nonlesson-th"
          }"><div class="slot-code">${code}</div>${timeRange}</th>`;
        })
        .join("");

      const dayRowsHtml = bundle.workingDays
        .map((day) => {
          const dayLabel = escapeHtml(t.dayNames[day] || day);
          const dayCells = bundle.periods
            .map((slot, sIdx) => {
              const slotKey = getSlotKey(slot, sIdx);
              const isLesson = isStandardLessonSlot(slot);

              if (isPersonal && primaryPersonalSheet) {
                if (!isLesson) {
                  const lowered = `${slot.type || ""} ${
                    slot.name || ""
                  }`.toLowerCase();
                  const tag = lowered.includes("lunch")
                    ? t.lunchLabel
                    : lowered.includes("break")
                    ? t.breakLabel
                    : t.assemblyLabel;
                  return `<td class="cell-td nonlesson-td">${escapeHtml(
                    tag
                  )}</td>`;
                }
                const state: TeacherPersonalSlotState = primaryPersonalSheet
                  .grid?.[day]?.[slotKey] || { kind: "free" };
                if (state.kind === "blocked") {
                  return `<td class="cell-td blocked-td">&nbsp;</td>`;
                }
                if (state.kind === "event") {
                  return `<td class="cell-td event-td"><div class="event-label">${escapeHtml(
                    state.label
                  )}</div></td>`;
                }
                if (state.kind === "free") {
                  return `<td class="cell-td free-td">-</td>`;
                }
                const bg =
                  state.color || primaryPersonalSheet.teacherColor || "#22c55e";
                const fg = getReadableTextColor(bg);
                return `<td class="cell-td lesson-td" style="background:${escapeHtml(
                  bg
                )};color:${escapeHtml(fg)};">
                  <div class="sub-code">${escapeHtml(state.shortSubject)}</div>
                  <div class="cls-pill">${escapeHtml(
                    state.shortClass || state.className
                  )}</div>
                </td>`;
              } else {
                const ev = getSpecialEventForSlot(
                  bundle,
                  selectedClassTimetable,
                  day,
                  slot,
                  slotKey
                );
                const blk = isSlotBlocked(
                  bundle,
                  selectedClassTimetable,
                  day,
                  slot,
                  slotKey
                );
                const cell = classTimetableData.classRow?.[day]?.[slotKey] || null;

                if (ev) {
                  const evLabel = escapeHtml(
                    String(ev.name || ev.type || t.specialEventDefault).trim()
                  );
                  return `<td class="cell-td event-td"><div class="event-label">${evLabel}</div></td>`;
                }
                if (blk) {
                  return `<td class="cell-td blocked-td">&nbsp;</td>`;
                }
                if (!isLesson) {
                  const lowered = `${slot.type || ""} ${
                    slot.name || ""
                  }`.toLowerCase();
                  const tag = lowered.includes("lunch")
                    ? t.lunchLabel
                    : lowered.includes("break")
                    ? t.breakLabel
                    : t.assemblyLabel;
                  return `<td class="cell-td nonlesson-td">${escapeHtml(
                    tag
                  )}</td>`;
                }
                if (!cell) {
                  return `<td class="cell-td free-td">—</td>`;
                }
                const shortSub = escapeHtml(
                  toShortSubjectForm(cell.subjectName || cell.shortSubject || "")
                );
                const tKey = String(
                  cell.teacherId || cell.teacherName || ""
                ).trim();
                const bg =
                  cell.teacherColor ||
                  classTimetableData.uniqueTeacherColorMap[tKey] ||
                  "#22c55e";
                const fg = getReadableTextColor(bg);
                return `<td class="cell-td lesson-td" style="background:${escapeHtml(
                  bg
                )};color:${escapeHtml(fg)};">
                  <div class="sub-code">${shortSub}</div>
                  <div class="t-name">${escapeHtml(cell.teacherName || "")}</div>
                </td>`;
              }
            })
            .join("");

          return `<tr><td class="day-td">${dayLabel}</td>${dayCells}</tr>`;
        })
        .join("");

      const bannerTitleHtml = isPersonal
        ? `Teacher: <span>${escapeHtml(teacherName)}</span>`
        : `${escapeHtml(selectedClassTimetable)} — CLASSROOM TIMETABLE`;

      const badgeHtml =
        isPersonal && showWeeklyPeriods && primaryPersonalSheet
          ? `<div class="meta-badge">${escapeHtml(
              t.totalWeeklyPeriods
            )}: <strong>${escapeHtml(
              String(primaryPersonalSheet.weeklyPeriods)
            )}</strong></div>`
          : "";

      const docHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(schoolLabel)} — ${
        isPersonal ? escapeHtml(teacherName) : escapeHtml(selectedClassTimetable)
      }</title>
    <style>
      @page { size: A4 landscape; margin: 8mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
      .class-page { width: 100%; height: 194mm; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 5mm; background: #fff; }
      .sheet-frame { width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: space-between; padding: 6mm 8mm 5mm 8mm; border: 7px solid #1e1b4b; outline: 2.5px solid #b45309; outline-offset: -10px; border-radius: 6px; background: #fff; }
      .banner { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 4px solid #1e1b4b; padding-bottom: 5px; margin-bottom: 5px; flex-shrink: 0; }
      .school-line { font-size: 12.5px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; color: #1e1b4b; }
      .room-title { font-size: 21px; font-weight: 900; letter-spacing: 0.3px; color: #0f172a; margin-top: 2px; }
      .meta-badge { font-size: 13.5px; font-weight: 800; color: #0f172a; background: #fef3c7; border: 2px solid #1e1b4b; padding: 4px 10px; border-radius: 4px; }
      .table-wrap { width: 100%; flex: 1 1 auto; display: flex; align-items: stretch; }
      table.room-table { width: 100%; height: 142mm; border-collapse: collapse; table-layout: fixed; border: 4px solid #1e1b4b; text-align: center; }
      th.day-th { width: 12%; border: 2.5px solid #1e293b; border-right: 4px solid #1e1b4b; background: #94a3b8; color: #0f172a; font-size: 14px; font-weight: 900; padding: 6px 5px; }
      th.slot-th { border: 2.5px solid #1e293b; padding: 5px 2px; font-weight: 900; }
      th.lesson-th { background: #93c5fd; color: #0f172a; }
      th.nonlesson-th { background: #fcd34d; color: #0f172a; }
      .slot-code { font-size: 14px; font-weight: 900; line-height: 1.1; }
      .slot-time { font-size: 9px; font-weight: 800; margin-top: 2px; line-height: 1.1; }
      td.day-td { width: 12%; border: 2.5px solid #1e293b; border-right: 4px solid #1e1b4b; background: #cbd5e1; color: #0f172a; font-weight: 900; font-size: 13.5px; padding: 6px 7px; text-align: left; text-transform: uppercase; }
      td.cell-td { border: 2.5px solid #1e293b; padding: 5px 2px; vertical-align: middle; }
      .sub-code { font-size: 17px; font-weight: 900; line-height: 1.15; letter-spacing: 0.3px; }
      .cls-pill { display: inline-block; font-size: 13.5px; font-weight: 900; line-height: 1.15; margin-top: 4px; padding: 2px 7px; border-radius: 3px; background: rgba(255,255,255,0.92); color: #0f172a; border: 1.2px solid rgba(15,23,42,0.4); }
      .t-name { font-size: 9.5px; font-weight: 800; line-height: 1.15; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      td.event-td { background: #fde68a; color: #0f172a; padding: 4px 3px; }
      .event-label { font-size: 11px; font-weight: 900; line-height: 1.2; word-break: break-word; }
      td.nonlesson-td { background: #cbd5e1; color: #0f172a; font-size: 11px; font-weight: 900; letter-spacing: 0.4px; }
      td.blocked-td { background: #fff; color: transparent; }
      td.free-td { background: #fff; color: #0f172a; font-size: 16px; font-weight: 900; }
      .bottom-space { margin-top: 6px; padding-top: 2px; display: flex; justify-content: flex-end; align-items: center; flex-shrink: 0; }
      .mab-footer { font-size: 14.5px; font-weight: 900; letter-spacing: 0.6px; color: #1e1b4b; white-space: nowrap; }
    </style>
  </head>
  <body>
    <section class="class-page">
      <div class="sheet-frame">
        <div class="banner">
          <div>
            <div class="school-line">${escapeHtml(schoolLabel)} &bull; ${escapeHtml(
        levelTitle
      )}</div>
            <div class="room-title">${bannerTitleHtml}</div>
          </div>
          ${badgeHtml}
        </div>
        <div class="table-wrap">
          <table class="room-table">
            <thead>
              <tr>
                <th class="day-th">${escapeHtml(t.dayHeader)}</th>
                ${headerCells}
              </tr>
            </thead>
            <tbody>
              ${dayRowsHtml}
            </tbody>
          </table>
        </div>
        <div class="bottom-space">
          <div class="mab-footer">MABtimetables</div>
        </div>
      </div>
    </section>
    <script>
      (function () {
        var printed = false;
        var closed = false;
        function returnToSystem() {
          if (closed) return;
          closed = true;
          try { if (window.opener && !window.opener.closed) window.opener.focus(); } catch (err) {}
          try { window.close(); } catch (err) {}
        }
        function triggerPrint() {
          if (printed) return;
          printed = true;
          try { window.focus(); window.print(); } catch (err) { returnToSystem(); }
        }
        window.addEventListener("afterprint", function () { setTimeout(returnToSystem, 80); });
        window.addEventListener("load", function () { setTimeout(triggerPrint, 250); });
        setTimeout(triggerPrint, 600);
      })();
    </script>
  </body>
</html>`;

      printWin.document.open();
      printWin.document.write(docHtml);
      printWin.document.close();
      setTimeout(() => {
        try {
          printWin.focus();
        } catch {}
      }, 150);
    } catch {
      setPrintError(t.popupBlockedError);
    }
  };

  const renderSinglePersonalSheet = (sheet: PersonalLevelSheet) => {
    const compact = hasAssignedClass || visiblePersonalSheets.length > 1;
    return (
      <div
        key={`personal_sheet_${sheet.level}`}
        className="bg-white text-black p-4 md:p-5 border-[5px] border-indigo-950 ring-2 ring-inset ring-amber-700 shadow-xl rounded-md flex flex-col justify-between h-full"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-indigo-950 pb-2 mb-3">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wide text-indigo-950">
                {schoolName ? `${schoolName} • ` : ""}
                {LEVEL_LABELS[sheet.level]}
              </div>
              <h3 className="text-base md:text-xl font-black tracking-wide text-slate-900">
                {t.myTimetableTitle}: <span>{teacherName}</span>
              </h3>
            </div>
            {showWeeklyPeriods && (
              <span className="text-xs font-extrabold bg-amber-200 text-slate-950 px-2.5 py-1 border-2 border-indigo-950 rounded">
                {t.weeklyPeriodsLabel}:{" "}
                <strong className="font-black">{sheet.weeklyPeriods}</strong>
              </span>
            )}
          </div>

          <div className="overflow-x-auto border-[3px] border-indigo-950 rounded-none">
            <table className="w-full border-collapse table-fixed text-center rounded-none">
              <thead>
                <tr className="text-black text-[11px] font-black">
                  <th
                    className={`p-2 border-2 border-r-[3px] border-indigo-950 bg-slate-400 text-slate-950 text-left rounded-none ${
                      compact ? "w-[13%]" : "w-[12%]"
                    }`}
                  >
                    {t.dayHeader}
                  </th>
                  {sheet.bundle.periods.map((slot, sIdx) => {
                    const isLesson = isStandardLessonSlot(slot);
                    return (
                      <th
                        key={getSlotKey(slot, sIdx)}
                        className={`p-1.5 border-2 border-slate-800 text-slate-950 rounded-none ${
                          compact ? "min-w-[66px]" : "min-w-[82px]"
                        } ${isLesson ? "bg-blue-300" : "bg-amber-300"}`}
                      >
                        <div className="font-black text-xs leading-tight">
                          {getShortSlotHeader(slot, sIdx)}
                        </div>
                        {showPeriodTimes && slot.startTime && slot.endTime && (
                          <div className="text-[9px] font-extrabold mt-0.5 leading-tight">
                            {slot.startTime}–{slot.endTime}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sheet.bundle.workingDays.map((day) => (
                  <tr
                    key={`my_${sheet.level}_${day}`}
                    className={compact ? "h-20" : "h-24"}
                  >
                    <td
                      className={`p-2 border-2 border-r-[3px] border-indigo-950 bg-slate-300 font-black text-xs text-slate-950 text-left uppercase whitespace-nowrap rounded-none ${
                        compact ? "w-[13%]" : "w-[12%]"
                      }`}
                    >
                      {t.dayNames[day] || day}
                    </td>
                    {sheet.bundle.periods.map((slot, sIdx) => {
                      const slotKey = getSlotKey(slot, sIdx);
                      const isLesson = isStandardLessonSlot(slot);

                      if (!isLesson) {
                        const lowered = `${slot.type || ""} ${
                          slot.name || ""
                        }`.toLowerCase();
                        const tag = lowered.includes("lunch")
                          ? t.lunchLabel
                          : lowered.includes("break")
                          ? t.breakLabel
                          : t.assemblyLabel;
                        return (
                          <td
                            key={`my_${sheet.level}_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-slate-300 text-slate-950 font-black text-[10px] rounded-none"
                          >
                            {tag}
                          </td>
                        );
                      }

                      const state: TeacherPersonalSlotState =
                        sheet.grid?.[day]?.[slotKey] || { kind: "free" };

                      if (state.kind === "blocked") {
                        return (
                          <td
                            key={`my_${sheet.level}_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-white text-transparent select-none rounded-none"
                          >
                            &nbsp;
                          </td>
                        );
                      }

                      if (state.kind === "event") {
                        return (
                          <td
                            key={`my_${sheet.level}_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-amber-200 text-slate-950 font-black text-[10px] leading-tight rounded-none"
                          >
                            {state.label}
                          </td>
                        );
                      }

                      if (state.kind === "free") {
                        return (
                          <td
                            key={`my_${sheet.level}_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-white text-slate-900 text-sm font-black rounded-none"
                          >
                            -
                          </td>
                        );
                      }

                      const bgColor =
                        state.color || sheet.teacherColor || "#22c55e";
                      const textColor = getReadableTextColor(bgColor);

                      return (
                        <td
                          key={`my_${sheet.level}_${day}_${slotKey}`}
                          style={{
                            backgroundColor: bgColor,
                            color: textColor,
                          }}
                          title={`${state.subjectName} (${state.shortSubject}) — ${state.className}`}
                          className="p-1.5 border-2 border-slate-800 font-black leading-tight rounded-none"
                        >
                          <div
                            className={`${
                              compact ? "text-sm" : "text-[16px]"
                            } font-black tracking-wide`}
                          >
                            {state.shortSubject}
                          </div>
                          <span className="inline-block text-[11px] font-black mt-0.5 px-2 py-0.5 rounded bg-white/95 text-slate-950 border border-slate-900/40">
                            {state.shortClass || state.className}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="pt-2 pb-0 flex items-center justify-end">
          <span className="text-xs font-black tracking-wide text-indigo-950">
            MABtimetables
          </span>
        </div>
      </div>
    );
  };

  const renderPersonalTimetablePart = () => {
    if (visiblePersonalSheets.length === 0) {
      return (
        <div className="bg-white p-8 rounded-2xl border-2 border-slate-900 text-center text-xs font-bold text-slate-700 h-full flex items-center justify-center">
          {t.emptyMyTimetable}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {hasMoreThanTwoLevels && (
          <div className="bg-white p-3.5 rounded-2xl border-2 border-slate-200 shadow-sm flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase text-slate-700 mr-1">
              {t.levelLabel}
            </span>
            {activeLevelsList.map((lvl) => {
              const isSelected = selectedPersonalLevel === lvl;
              return (
                <button
                  key={`lvl_pick_${lvl}`}
                  type="button"
                  onClick={() => setSelectedPersonalLevel(lvl)}
                  className={`px-3.5 py-1.5 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 ${
                    isSelected
                      ? "bg-blue-900 text-amber-300 border-amber-400"
                      : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
                  }`}
                >
                  {LEVEL_LABELS[lvl] || lvl}
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-5">
          {visiblePersonalSheets.map((sheet) => renderSinglePersonalSheet(sheet))}
        </div>
      </div>
    );
  };

  const renderClassTimetablePart = () => {
    if (!hasAssignedClass) return null;

    if (!classTimetableData.bundle || !classTimetableData.hasAnyEntries) {
      return (
        <div className="bg-white p-8 rounded-2xl border-2 border-slate-900 text-center text-xs font-bold text-slate-700 h-full flex items-center justify-center">
          {t.emptyClassTimetable} ({selectedClassTimetable})
        </div>
      );
    }

    return (
      <div className="bg-white text-black p-4 md:p-5 border-[5px] border-indigo-950 ring-2 ring-inset ring-amber-700 shadow-xl rounded-md flex flex-col justify-between h-full">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-indigo-950 pb-2 mb-3">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wide text-indigo-950">
                {schoolName ? `${schoolName} • ` : ""}
                {LEVEL_LABELS[classTimetableData.bundle.level]}
              </div>
              <h3 className="text-base md:text-xl font-black uppercase tracking-wide text-slate-900">
                {selectedClassTimetable} — {t.myClassTimetableTitle}
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto border-[3px] border-indigo-950 rounded-none">
            <table className="w-full border-collapse table-fixed text-center rounded-none">
              <thead>
                <tr className="text-black text-[11px] font-black">
                  <th className="w-[13%] p-2 border-2 border-r-[3px] border-indigo-950 bg-slate-400 text-slate-950 text-left rounded-none">
                    {t.dayHeader}
                  </th>
                  {classTimetableData.bundle.periods.map((slot, sIdx) => {
                    const isLesson = isStandardLessonSlot(slot);
                    return (
                      <th
                        key={getSlotKey(slot, sIdx)}
                        className={`p-1.5 border-2 border-slate-800 min-w-[66px] text-slate-950 rounded-none ${
                          isLesson ? "bg-blue-300" : "bg-amber-300"
                        }`}
                      >
                        <div className="font-black text-xs leading-tight">
                          {getShortSlotHeader(slot, sIdx)}
                        </div>
                        {showPeriodTimes && slot.startTime && slot.endTime && (
                          <div className="text-[9px] font-extrabold mt-0.5 leading-tight">
                            {slot.startTime}–{slot.endTime}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {classTimetableData.bundle.workingDays.map((day) => (
                  <tr key={`cls_${day}`} className="h-20">
                    <td className="w-[13%] p-2 border-2 border-r-[3px] border-indigo-950 bg-slate-300 font-black text-xs text-slate-950 text-left uppercase whitespace-nowrap rounded-none">
                      {t.dayNames[day] || day}
                    </td>
                    {classTimetableData.bundle!.periods.map((slot, sIdx) => {
                      const slotKey = getSlotKey(slot, sIdx);
                      const isLesson = isStandardLessonSlot(slot);
                      const ev = getSpecialEventForSlot(
                        classTimetableData.bundle!,
                        selectedClassTimetable,
                        day,
                        slot,
                        slotKey
                      );
                      const blk = isSlotBlocked(
                        classTimetableData.bundle!,
                        selectedClassTimetable,
                        day,
                        slot,
                        slotKey
                      );
                      const cell =
                        classTimetableData.classRow?.[day]?.[slotKey] || null;

                      if (ev) {
                        const evLabel = String(
                          ev.name || ev.type || t.specialEventDefault
                        ).trim();
                        return (
                          <td
                            key={`cls_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-amber-300 text-slate-950 font-black text-[10px] rounded-none"
                          >
                            {evLabel}
                          </td>
                        );
                      }

                      if (blk) {
                        return (
                          <td
                            key={`cls_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-slate-100 text-transparent text-xs select-none rounded-none"
                          >
                            &nbsp;
                          </td>
                        );
                      }

                      if (!isLesson) {
                        const lowered = `${slot.type || ""} ${
                          slot.name || ""
                        }`.toLowerCase();
                        const tag = lowered.includes("lunch")
                          ? t.lunchLabel
                          : lowered.includes("break")
                          ? t.breakLabel
                          : t.assemblyLabel;
                        return (
                          <td
                            key={`cls_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-slate-300 text-slate-950 font-black text-[10px] rounded-none"
                          >
                            {tag}
                          </td>
                        );
                      }

                      if (!cell) {
                        return (
                          <td
                            key={`cls_${day}_${slotKey}`}
                            className="p-1.5 border-2 border-slate-800 bg-slate-50 text-slate-500 text-xs font-bold rounded-none"
                          >
                            —
                          </td>
                        );
                      }

                      const shortSub = toShortSubjectForm(
                        cell.subjectName || cell.shortSubject || ""
                      );
                      const tKey = String(
                        cell.teacherId || cell.teacherName || ""
                      ).trim();
                      const bgColor =
                        cell.teacherColor ||
                        classTimetableData.uniqueTeacherColorMap[tKey] ||
                        "#22c55e";
                      const textColor = getReadableTextColor(bgColor);

                      return (
                        <td
                          key={`cls_${day}_${slotKey}`}
                          style={{
                            backgroundColor: bgColor,
                            color: textColor,
                          }}
                          title={`${cell.subjectName || shortSub} (${shortSub}) — ${
                            cell.teacherName || ""
                          }`}
                          className="p-1.5 border-2 border-slate-800 font-black leading-tight rounded-none"
                        >
                          <div className="text-sm font-black tracking-wide">
                            {shortSub}
                          </div>
                          <div className="text-[9.5px] font-extrabold truncate max-w-[92px] mx-auto mt-0.5">
                            {cell.teacherName}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="pt-2 pb-0 flex items-center justify-end">
          <span className="text-xs font-black tracking-wide text-indigo-950">
            MABtimetables
          </span>
        </div>
      </div>
    );
  };

  const canPrint = Boolean(
    visiblePersonalSheets[0]?.bundle ||
      personalSheetsData.sheets[0]?.bundle ||
      classTimetableData.bundle
  );

  return (
    <div className="space-y-5 pb-10">
      {/* TOP BANNER */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-5 md:p-6 rounded-3xl border-2 border-indigo-500/40 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-md border border-amber-500/40">
              {schoolName || "School"} • {teacherName}
            </span>
            <h2 className="text-xl md:text-2xl font-black text-white mt-2">
              {t.headingPrefix}
            </h2>
            <p className="text-xs text-slate-300 mt-1">{t.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPrintError(null);
                loadAllTimetableAndStaffData();
              }}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-amber-200 font-black text-xs rounded-xl transition uppercase tracking-wider cursor-pointer border border-emerald-400/50"
            >
              🔃 {t.refreshBtn}
            </button>
            <button
              type="button"
              onClick={handlePrintCurrentView}
              disabled={!canPrint}
              className={`px-4 py-2 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider border ${
                !canPrint
                  ? "bg-slate-700 text-slate-400 border-slate-600 cursor-not-allowed"
                  : "bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-200 cursor-pointer"
              }`}
            >
              🖨 {t.printBtn}
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-indigo-900 flex flex-wrap items-center justify-end gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-200 bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-indigo-700/60">
              <input
                type="checkbox"
                checked={showPeriodTimes}
                onChange={(e) => setShowPeriodTimes(e.target.checked)}
                className="rounded accent-amber-400"
              />
              <span>{t.periodTimesLabel}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-200 bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-indigo-700/60">
              <input
                type="checkbox"
                checked={showWeeklyPeriods}
                onChange={(e) => setShowWeeklyPeriods(e.target.checked)}
                className="rounded accent-amber-400"
              />
              <span>{t.weeklyPeriodsLabel}</span>
            </label>
          </div>
        </div>
      </div>

      {/* PRINT NOTICE */}
      {printError && (
        <div className="bg-rose-50 border-2 border-rose-400 text-rose-900 p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
          <span>⚠️ {printError}</span>
          <button
            type="button"
            onClick={() => setPrintError(null)}
            className="text-xs font-black underline cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ASSIGNED CLASS SWITCHER IF CLASS TEACHER HAS MULTIPLE STREAMS */}
      {hasAssignedClass && classTeacherClasses.length > 1 && (
        <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 shadow-sm flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase text-slate-700 mr-1">
            {t.assignedClassLabel}
          </span>
          {classTeacherClasses.map((cls) => {
            const selected =
              getCanonicalClassKey(selectedClassTimetable) ===
              getCanonicalClassKey(cls);
            return (
              <button
                key={cls}
                type="button"
                onClick={() => setSelectedClassTimetable(cls)}
                className={`px-3.5 py-1.5 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 ${
                  selected
                    ? "bg-blue-900 text-amber-300 border-amber-400"
                    : "bg-slate-100 text-slate-700 border-slate-300"
                }`}
              >
                {cls}
              </button>
            );
          })}
        </div>
      )}

      {/* MAIN VIEW: ONLY PERSONAL TIMETABLE IF NO CLASS ASSIGNED; SIDE-BY-SIDE WITH CLASS TIMETABLE IF CLASS TEACHER */}
      {hasAssignedClass ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <div className="min-w-0">{renderPersonalTimetablePart()}</div>
          <div className="min-w-0">{renderClassTimetablePart()}</div>
        </div>
      ) : (
        <div>{renderPersonalTimetablePart()}</div>
      )}
    </div>
  );
}