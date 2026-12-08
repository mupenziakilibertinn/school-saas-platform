"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase"; // <-- Adjust path to match your Firebase config file

interface TimetableGeneratorRoomProps {
  config: any;
  onChange?: (updated: any) => void;
  selectedLevel?: string;
  onSelectTimetable?: (candidateTimetable: Record<string, any>, levelKey: string) => void;
  onBackToRules?: () => void;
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
  subjectName: string;
  shortSubject: string;
  teacherId: string;
  teacherName: string;
  teacherColor: string;
  classStream: string;
}
interface CandidateTimetable {
  id: string;
  optionNumber: number;
  seed: number;
  score: number;
  unplacedCount: number;
  unplacedDetails: string[];
  matrix: Record<string, Record<string, Record<string, ScheduledCell | null>>>;
}
interface LessonTask {
  ruleKey: string;
  className: string;
  subjectName: string;
  shortSubject: string;
  weeklyPeriods: number;
  isFewPeriods: boolean;
  teacherKey: string;
  teacherName: string;
  teacherColor: string;
  allowedDays: string[];
  allowedPeriodTokens: string[];
  hasExplicitDayRestriction: boolean;
  hasExplicitPeriodRestriction: boolean;
}
interface SubjectRuleMeta {
  ruleKey: string;
  className: string;
  subjectName: string;
  shortSubject: string;
  weeklyPeriods: number;
  isFewPeriods: boolean;
  teacherKey: string;
  teacherName: string;
  teacherColor: string;
  allowedDays: string[];
  allowedPeriodTokens: string[];
  hasExplicitDayRestriction: boolean;
  hasExplicitPeriodRestriction: boolean;
}
interface TeacherAssignmentOption {
  key: string;
  className: string;
  subjectName: string;
  shortSubject: string;
  teacherId: string;
  teacherName: string;
  teacherColor: string;
}
interface TeacherAuditRow {
  teacherKey: string;
  teacherName: string;
  teacherColor: string;
  assignedTotal: number;
  requestedTotal: number;
  availableLessonSlotsWeek: number;
  overflowCount: number;
  dailyBreakdown: {
    day: string;
    count: number;
    availableSlots: number;
    freeSlots: number;
  }[];
}
interface ClassSubjectPeriodItem {
  subjectName: string;
  shortSubject: string;
  teacherName: string;
  assignedPeriods: number;
  scheduledPeriods: number;
}
interface ClassAuditRow {
  className: string;
  assignedPeriodsWeek: number;
  scheduledPeriodsWeek: number;
  availableLessonSlotsWeek: number;
  freeOpenSlotsWeek: number;
  excessPeriods: number;
  unassignedCapacity: number;
  subjectsBreakdown: ClassSubjectPeriodItem[];
  dailyBreakdown: {
    day: string;
    assignedCount: number;
    scheduledCount: number;
    availableSlots: number;
    freeSlots: number;
  }[];
}
interface MovingLessonRef {
  className: string;
  day: string;
  slotKey: string;
  cell: ScheduledCell;
}
interface ManualAddTarget {
  className: string;
  day: string;
  slotKey: string;
  slotName: string;
}
const LEVEL_METADATA: { key: string; title: string }[] = [
  { key: "nursery", title: "Nursery Level" },
  { key: "primary", title: "Primary Level" },
  { key: "oLevel", title: "Secondary (O-Level)" },
  { key: "aLevel", title: "Secondary (A-Level)" },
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
function createSeededRandom(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}
function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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
  const norm = normalizeSubjectKey(clean);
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
  if (knownMap[norm]) return knownMap[norm];
  const words = norm.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  const initials = words.map((w) => w[0]).join("").toUpperCase();
  if (initials.length >= 2 && initials.length <= 4) return initials;
  return words[0].slice(0, 3).toUpperCase();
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
function extractExactPeriods(record: any): number {
  if (!record || typeof record !== "object") return 0;
  const candidateKeys = [
    "weeklyPeriods",
    "periodsPerWeek",
    "periods",
    "targetPeriods",
    "assignedPeriods",
    "hoursPerWeek",
    "lessonsPerWeek",
  ];
  for (const key of candidateKeys) {
    const val = record[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return parsed;
      }
    }
  }
  return 0;
}
function isStandardLessonSlot(slot: PeriodSlot): boolean {
  const cleanName = (slot?.name || "").trim();
  return slot?.type === "lesson" && /^Period\s+[1-9]\d*$/i.test(cleanName);
}
function getSlotKey(slot: PeriodSlot, idx: number): string {
  return String(slot.id || slot.name || `slot_${idx}`);
}
function getShortSlotHeader(slot: PeriodSlot, idx: number): string {
  if (!isStandardLessonSlot(slot)) {
    const lowered = `${slot?.type || ""} ${slot?.name || ""}`.toLowerCase();
    if (lowered.includes("lunch")) return "LCH";
    if (lowered.includes("break") || lowered.includes("recess")) return "BRK";
    if (/^Period\s+0$/i.test((slot?.name || "").trim()) || slot?.type === "assembly") {
      return "0";
    }
    return (slot?.name || String(idx)).slice(0, 3).toUpperCase();
  }
  const match = (slot?.name || "").trim().match(/^Period\s+(\d+)$/i);
  if (match) return match[1];
  return String(idx);
}
function cloneMatrix(
  matrix: Record<string, Record<string, Record<string, ScheduledCell | null>>>
) {
  try {
    return JSON.parse(JSON.stringify(matrix || {}));
  } catch {
    return {};
  }
}

export default function TimetableGeneratorRoom({
  config,
  onChange,
  selectedLevel: propSelectedLevel,
  onSelectTimetable,
  onBackToRules,
}: TimetableGeneratorRoomProps) {
  const params = useParams();
  const schoolId = ((params?.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [activeLevels, setActiveLevels] = useState<{ key: string; title: string }[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>(propSelectedLevel || "primary");
  const selectedLevelRef = useRef(selectedLevel);
  selectedLevelRef.current = selectedLevel;

  const [allocationsList, setAllocationsList] = useState<any[]>([]);
  const [registeredClassesList, setRegisteredClassesList] = useState<any[]>([]);
  const [savedStorageSnapshot, setSavedStorageSnapshot] = useState<any>(null);
  const [schoolNameDisplay, setSchoolNameDisplay] = useState<string>("");
  const [candidates, setCandidates] = useState<CandidateTimetable[]>([]);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number>(0);
  const [generationBatch, setGenerationBatch] = useState<number>(1);
  const [rulesVersionTick, setRulesVersionTick] = useState<number>(0);
  const [isTimetableLocked, setIsTimetableLocked] = useState<boolean>(false);
  const [showDetailsPanel, setShowDetailsPanel] = useState<boolean>(false);
  const [selectedAuditClassFilter, setSelectedAuditClassFilter] = useState<string>("ALL");
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [movingLesson, setMovingLesson] = useState<MovingLessonRef | null>(null);
  const [manualAddTarget, setManualAddTarget] = useState<ManualAddTarget | null>(null);
  const [selectedManualTeacherKey, setSelectedManualTeacherKey] = useState<string>("");
  const [selectedManualChoiceKey, setSelectedManualChoiceKey] = useState<string>("");
  const lockedRef = useRef<boolean>(false);
  lockedRef.current = isTimetableLocked;

  const getLockStorageKey = useCallback((levelKey: string, scope = schoolIdRef.current) => {
    return `timetable_lock_state_${scope}_${levelKey}`;
  }, []);

  const readPersistedLockRecord = useCallback(
    (levelKey: string) => {
      if (typeof window === "undefined") return null;
      const scope = schoolIdRef.current;
      const keys = [
        `timetable_lock_state_${scope}_${levelKey}`,
        `timetable_rules_saved_${scope}_${levelKey}`,
        `timetable_rules_${levelKey}`,
      ];
      for (const k of keys) {
        const raw = localStorage.getItem(k);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
              if (
                typeof parsed.lockedTimetable === "boolean" ||
                parsed.lockedMatrix ||
                typeof parsed.lockedOptionNumber === "number"
              ) {
                return parsed;
              }
            }
          } catch (e) {}
        }
      }
      return null;
    },
    []
  );

  const writePersistedLockRecord = useCallback(
    async (
      levelKey: string,
      payload: {
        lockedTimetable: boolean;
        lockedOptionNumber?: number;
        lockedSeed?: number;
        lockedScore?: number;
        lockedUnplacedCount?: number;
        lockedMatrix?: Record<string, Record<string, Record<string, ScheduledCell | null>>> | null;
      }
    ) => {
      const scope = schoolIdRef.current;
      let existingLock: any = {};
      let existingRules: any = {};

      if (typeof window !== "undefined") {
        const lockKey = getLockStorageKey(levelKey, scope);
        const rulesKey = `timetable_rules_saved_${scope}_${levelKey}`;
        try {
          existingLock = JSON.parse(localStorage.getItem(lockKey) || "{}");
        } catch {}
        try {
          existingRules = JSON.parse(localStorage.getItem(rulesKey) || "{}");
        } catch {}
      }

      const nextLockRecord = {
        ...existingLock,
        ...payload,
        lockedMatrix:
          payload.lockedTimetable === false
            ? null
            : payload.lockedMatrix !== undefined
            ? payload.lockedMatrix
            : existingLock.lockedMatrix || null,
        updatedAt: Date.now(),
      };

      const nextRulesRecord = {
        ...existingRules,
        lockedTimetable: payload.lockedTimetable,
        lockedOptionNumber: nextLockRecord.lockedOptionNumber,
        lockedSeed: nextLockRecord.lockedSeed,
        lockedMatrix: nextLockRecord.lockedMatrix,
      };

      if (typeof window !== "undefined") {
        const lockKey = getLockStorageKey(levelKey, scope);
        const rulesKey = `timetable_rules_saved_${scope}_${levelKey}`;
        try {
          localStorage.setItem(lockKey, JSON.stringify(nextLockRecord));
          localStorage.setItem(rulesKey, JSON.stringify(nextRulesRecord));
        } catch {}
      }
      setSavedStorageSnapshot(nextRulesRecord);

      try {
        await setDoc(
          doc(db, "schools", scope, "settings", `timetable_rules_${levelKey}`),
          {
            schoolId: scope,
            level: levelKey,
            lockedTimetable: nextRulesRecord.lockedTimetable,
            lockedOptionNumber: nextRulesRecord.lockedOptionNumber ?? null,
            lockedSeed: nextRulesRecord.lockedSeed ?? null,
            lockedMatrix: nextRulesRecord.lockedMatrix ?? null,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        console.error("Failed to persist lock/timetable state to Firestore:", err);
      }
    },
    [getLockStorageKey]
  );

  const readSavedLevelSnapshot = useCallback((levelKey: string) => {
    if (typeof window === "undefined") return null;
    const scope = schoolIdRef.current;
    const keys = [`timetable_rules_saved_${scope}_${levelKey}`, `timetable_rules_${levelKey}`];
    for (const k of keys) {
      const raw = localStorage.getItem(k);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            return parsed;
          }
        } catch (e) {}
      }
    }
    return null;
  }, []);

  const applyLevelsMap = useCallback((levelsConfig: Record<string, { enabled?: boolean }>) => {
    const enabledList = LEVEL_METADATA.filter((lvl) => Boolean(levelsConfig?.[lvl.key]?.enabled));
    const finalLevels = enabledList.length > 0 ? enabledList : [LEVEL_METADATA[1]];
    setActiveLevels(finalLevels);
    setSelectedLevel((prev) => (finalLevels.some((l) => l.key === prev) ? prev : finalLevels[0].key));
  }, []);

  // Firestore real-time listeners + localStorage fallback for school metadata, levels, allocations & classes
  useEffect(() => {
    const curId = schoolIdRef.current;

    if (typeof window !== "undefined") {
      const detectedSchoolName =
        config?.schoolName ||
        config?.school?.name ||
        localStorage.getItem(`school_name_${curId}`) ||
        localStorage.getItem("school_name") ||
        "";
      if (detectedSchoolName) {
        setSchoolNameDisplay(String(detectedSchoolName).trim());
      }

      const savedLevels =
        localStorage.getItem(`school_levels_v2_${curId}`) ||
        localStorage.getItem(`school_levels_${curId}`) ||
        localStorage.getItem("school_levels");
      let levelsConfig: Record<string, { enabled?: boolean }> | null = null;
      if (savedLevels) {
        try {
          levelsConfig = JSON.parse(savedLevels);
        } catch (e) {}
      } else if (config?.enabledLevels && typeof config.enabledLevels === "object") {
        levelsConfig = config.enabledLevels;
      }
      if (levelsConfig) {
        applyLevelsMap(levelsConfig);
      } else {
        setActiveLevels(LEVEL_METADATA.slice(0, 2));
      }

      const allocKeys = [
        `school_teacher_allocations_${curId}`,
        `school_staff_allocations_${curId}`,
        `teacher_allocations_${curId}`,
        "school_teacher_allocations",
      ];
      for (const ak of allocKeys) {
        const rawAlloc = localStorage.getItem(ak);
        if (rawAlloc) {
          try {
            const parsed = JSON.parse(rawAlloc);
            if (Array.isArray(parsed)) {
              setAllocationsList(parsed);
              break;
            }
          } catch (e) {}
        }
      }

      const classKeys = [
        `school_classes_${curId}`,
        `classes_${curId}`,
        `school_registered_classes_${curId}`,
        "school_classes",
        "classes",
      ];
      for (const ck of classKeys) {
        const rawCls = localStorage.getItem(ck);
        if (rawCls) {
          try {
            const parsedCls = JSON.parse(rawCls);
            if (Array.isArray(parsedCls)) {
              setRegisteredClassesList(parsedCls);
              break;
            } else if (parsedCls && typeof parsedCls === "object") {
              setRegisteredClassesList(Object.values(parsedCls));
              break;
            }
          } catch (e) {}
        }
      }
    }

    const unsubGeneral = onSnapshot(
      doc(db, "schools", curId, "settings", "general"),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.schoolName === "string" && data.schoolName.trim()) {
          setSchoolNameDisplay(data.schoolName.trim());
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_name_${curId}`, data.schoolName.trim());
          }
        }
        if (data.levels && typeof data.levels === "object") {
          applyLevelsMap(data.levels);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_levels_v2_${curId}`, JSON.stringify(data.levels));
          }
        }
      },
      (err) => console.error("Firestore general listener error in TimetableGeneratorRoom:", err)
    );

    const unsubTimetable = onSnapshot(
      doc(db, "schools", curId, "settings", "timetable"),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.schoolName === "string" && data.schoolName.trim()) {
          setSchoolNameDisplay(data.schoolName.trim());
        }
      },
      (err) => console.error("Firestore timetable settings listener error:", err)
    );

    const unsubAlloc = onSnapshot(
      collection(db, "schools", curId, "allocations"),
      (snap) => {
        if (!snap.empty) {
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setAllocationsList(docs);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_teacher_allocations_${curId}`, JSON.stringify(docs));
          }
        }
      },
      (err) => console.error("Firestore allocations listener error:", err)
    );

    const unsubClasses = onSnapshot(
      collection(db, "schools", curId, "classes"),
      (snap) => {
        if (!snap.empty) {
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setRegisteredClassesList(docs);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_classes_${curId}`, JSON.stringify(docs));
          }
        }
      },
      (err) => console.error("Firestore classes listener error:", err)
    );

    return () => {
      unsubGeneral();
      unsubTimetable();
      unsubAlloc();
      unsubClasses();
    };
  }, [schoolId, config, rulesVersionTick, applyLevelsMap]);

  // Load level rules & lock state from localStorage + Firestore when selectedLevel changes
  useEffect(() => {
    const curId = schoolIdRef.current;
    const snap = readSavedLevelSnapshot(selectedLevel);
    const lockRec = readPersistedLockRecord(selectedLevel);
    const cfgLevel = (config?.levelConfigs || {})[selectedLevel] || {};
    setSavedStorageSnapshot(snap);
    const persistedLocked = Boolean(
      lockRec?.lockedTimetable ?? snap?.lockedTimetable ?? cfgLevel?.lockedTimetable ?? false
    );
    setIsTimetableLocked(persistedLocked);
    lockedRef.current = persistedLocked;

    let cancelled = false;
    const fetchFirestoreLevelRules = async () => {
      try {
        const docSnap = await getDoc(
          doc(db, "schools", curId, "settings", `timetable_rules_${selectedLevel}`)
        );
        if (cancelled || !docSnap.exists()) return;
        const data = docSnap.data();
        const mergedSnap = {
          ...(snap || {}),
          ...(data.currentSnapshot || {}),
          ...(typeof data.lockedTimetable === "boolean"
            ? { lockedTimetable: data.lockedTimetable }
            : {}),
          ...(data.lockedMatrix ? { lockedMatrix: data.lockedMatrix } : {}),
          ...(typeof data.lockedOptionNumber === "number"
            ? { lockedOptionNumber: data.lockedOptionNumber }
            : {}),
          ...(typeof data.lockedSeed === "number" ? { lockedSeed: data.lockedSeed } : {}),
        };
        setSavedStorageSnapshot(mergedSnap);
        if (typeof data.lockedTimetable === "boolean") {
          setIsTimetableLocked(data.lockedTimetable);
          lockedRef.current = data.lockedTimetable;
        }
        if (typeof window !== "undefined") {
          localStorage.setItem(
            `timetable_rules_saved_${curId}_${selectedLevel}`,
            JSON.stringify(mergedSnap)
          );
        }
      } catch (err) {
        console.error("Failed to load timetable rules from Firestore:", err);
      }
    };

    fetchFirestoreLevelRules();
    return () => {
      cancelled = true;
    };
  }, [selectedLevel, schoolId, config, readSavedLevelSnapshot, readPersistedLockRecord]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStorageChange = () => {
      if (!lockedRef.current) {
        setRulesVersionTick((t) => t + 1);
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  useEffect(() => {
    if (propSelectedLevel) {
      setSelectedLevel(propSelectedLevel);
    }
  }, [propSelectedLevel]);

  useEffect(() => {
    setSelectedAuditClassFilter("ALL");
  }, [selectedLevel]);

  const levelRuleData = useMemo(() => {
    const cfgLevel = (config?.levelConfigs || {})[selectedLevel] || {};
    const snap = savedStorageSnapshot || {};
    const workingDays: string[] =
      Array.isArray(cfgLevel.workingDays) && cfgLevel.workingDays.length > 0
        ? cfgLevel.workingDays
        : Array.isArray(config?.workingDays) && config.workingDays.length > 0
        ? config.workingDays
        : Array.isArray(snap.workingDays) && snap.workingDays.length > 0
        ? snap.workingDays
        : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const periods: PeriodSlot[] =
      Array.isArray(cfgLevel.periods) && cfgLevel.periods.length > 0
        ? cfgLevel.periods
        : Array.isArray(config?.periods) && config.periods.length > 0
        ? config.periods
        : Array.isArray(snap.periods) && snap.periods.length > 0
        ? snap.periods
        : DEFAULT_PERIODS;
    const specialEvents: any[] =
      cfgLevel.specialEvents ?? config?.specialEvents ?? snap.specialEvents ?? [];
    const blockedSlots: any[] =
      cfgLevel.blockedSlots ?? config?.blockedSlots ?? snap.blockedSlots ?? [];
    const subjectRules: Record<string, any> = {
      ...(snap.subjectRules || {}),
      ...(config?.subjectRules || {}),
      ...(cfgLevel.subjectRules || {}),
    };
    const teacherColors: Record<string, string> = {
      ...(snap.teacherColors || {}),
      ...(config?.teacherColors || {}),
      ...(cfgLevel.teacherColors || {}),
    };
    const subjectDayPeriodRestrictions: Record<
      string,
      { days?: string[]; periods?: string[]; allowedDays?: string[]; allowedPeriods?: string[] }
    > = {
      ...(snap.subjectDayPeriodRestrictions || {}),
      ...(config?.subjectDayPeriodRestrictions || {}),
      ...(cfgLevel.subjectDayPeriodRestrictions || {}),
    };
    const globalConstraints = {
      maxDailyTeacherLoad: 8,
      maxConsecutivePeriods: 3,
      enforceMorningHeavySubjects: true,
      ...(snap.globalConstraints || {}),
      ...(config?.globalConstraints || {}),
      ...(cfgLevel.globalConstraints || {}),
    };
    const registeredLevelClasses: string[] = Array.isArray(cfgLevel.classes)
      ? cfgLevel.classes.map((c: any) =>
          cleanClassLabel(typeof c === "string" ? c : c?.name || c?.className || "")
        )
      : Array.isArray(config?.classes)
      ? config.classes.map((c: any) =>
          cleanClassLabel(typeof c === "string" ? c : c?.name || c?.className || "")
        )
      : [];
    return {
      workingDays,
      periods,
      specialEvents,
      blockedSlots,
      subjectRules,
      teacherColors,
      subjectDayPeriodRestrictions,
      globalConstraints,
      registeredLevelClasses: registeredLevelClasses.filter(Boolean),
    };
  }, [config, selectedLevel, savedStorageSnapshot]);

  const matchesSelectedLevel = useCallback(
    (itemLevel?: string, itemClass?: string) => {
      const aLevel = (itemLevel || "").toLowerCase();
      const cName = (itemClass || "").toLowerCase();
      if (aLevel) return aLevel === selectedLevel.toLowerCase();
      if (selectedLevel === "nursery") {
        return (
          cName.includes("nursery") ||
          cName.includes("top") ||
          cName.includes("middle") ||
          cName.includes("baby") ||
          cName.includes("n3") ||
          cName.includes("n2") ||
          cName.includes("n1")
        );
      }
      if (selectedLevel === "primary") {
        return (
          cName.includes("primary") ||
          cName.includes("p1") ||
          cName.includes("p2") ||
          cName.includes("p3") ||
          cName.includes("p4") ||
          cName.includes("p5") ||
          cName.includes("p6")
        );
      }
      if (selectedLevel === "oLevel") {
        return cName.includes("s1") || cName.includes("s2") || cName.includes("s3");
      }
      if (selectedLevel === "aLevel") {
        return cName.includes("s4") || cName.includes("s5") || cName.includes("s6");
      }
      return true;
    },
    [selectedLevel]
  );

  const levelClasses = useMemo(() => {
    const byCanonical = new Map<string, string>();
    const pushUnique = (rawName: any) => {
      const cleaned = cleanClassLabel(String(rawName || ""));
      if (!cleaned) return;
      const canon = getCanonicalClassKey(cleaned);
      if (!canon) return;
      const existing = byCanonical.get(canon);
      if (!existing) {
        byCanonical.set(canon, cleaned);
      } else if (existing.toLowerCase().includes("tree") && !cleaned.toLowerCase().includes("tree")) {
        byCanonical.set(canon, cleaned);
      }
    };
    levelRuleData.registeredLevelClasses.forEach((cls) => {
      if (matchesSelectedLevel(selectedLevel, cls)) pushUnique(cls);
    });
    registeredClassesList.forEach((item: any) => {
      const label =
        typeof item === "string" ? item : item?.name || item?.className || item?.class || "";
      const lvl = typeof item === "object" ? item?.level : undefined;
      if (matchesSelectedLevel(lvl, label)) pushUnique(label);
    });
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      pushUnique(r.classStream);
    });
    allocationsList.forEach((a: any) => {
      const label = a?.classStream || a?.class || a?.className || "";
      if (!matchesSelectedLevel(a.level, label)) return;
      pushUnique(label);
    });
    return Array.from(byCanonical.values()).sort((a, b) => {
      const numA = parseInt((a.match(/\d+/) || ["0"])[0]);
      const numB = parseInt((b.match(/\d+/) || ["0"])[0]);
      if (numA && numB && numA !== numB) return numA - numB;
      if (numA && !numB) return -1;
      if (!numA && numB) return 1;
      return a.localeCompare(b);
    });
  }, [
    levelRuleData.registeredLevelClasses,
    levelRuleData.subjectRules,
    registeredClassesList,
    allocationsList,
    matchesSelectedLevel,
    selectedLevel,
  ]);

  const resolveDisplayClass = useCallback(
    (rawClass: string) => {
      const canon = getCanonicalClassKey(rawClass);
      const matched = levelClasses.find((c) => getCanonicalClassKey(c) === canon);
      return matched || cleanClassLabel(rawClass);
    },
    [levelClasses]
  );

  const unifiedSubjectAbbreviationMap = useMemo(() => {
    const abbrByNormSubject: Record<string, string> = {};
    const usedAbbrs = new Set<string>();
    const allSubjectNames: string[] = [];
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any) => {
      if (r?.subjectName) allSubjectNames.push(String(r.subjectName));
    });
    allocationsList.forEach((a: any) => {
      const s = a?.subjectName || a?.subject;
      if (s) allSubjectNames.push(String(s));
    });
    allSubjectNames.forEach((rawName) => {
      const norm = normalizeSubjectKey(rawName);
      if (!norm || abbrByNormSubject[norm]) return;
      let abbr = toShortSubjectForm(rawName);
      if (usedAbbrs.has(abbr)) {
        const base = abbr.slice(0, 3);
        let suffix = 2;
        while (usedAbbrs.has(`${base}${suffix}`)) suffix++;
        abbr = `${base}${suffix}`;
      }
      usedAbbrs.add(abbr);
      abbrByNormSubject[norm] = abbr;
    });
    return abbrByNormSubject;
  }, [levelRuleData.subjectRules, allocationsList]);

  const getUnifiedShortSubject = useCallback(
    (subjectName: string) => {
      const norm = normalizeSubjectKey(subjectName);
      return unifiedSubjectAbbreviationMap[norm] || toShortSubjectForm(subjectName);
    },
    [unifiedSubjectAbbreviationMap]
  );

  const uniqueTeacherColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    const usedColors = new Set<string>();
    const teacherEntries: { key: string; preferredColor?: string }[] = [];
    const seenKeys = new Set<string>();
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      const tKey = String(r.teacherId || r.teacherName || "").trim();
      if (!tKey || seenKeys.has(tKey)) return;
      seenKeys.add(tKey);
      teacherEntries.push({
        key: tKey,
        preferredColor:
          r.teacherColor ||
          levelRuleData.teacherColors?.[tKey] ||
          levelRuleData.teacherColors?.[String(r.teacherName || "").trim()],
      });
    });
    allocationsList.forEach((a: any) => {
      if (!matchesSelectedLevel(a.level, a.classStream || a.class || a.className)) return;
      const tKey = String(a.teacherId || a.teacherName || "").trim();
      if (!tKey || seenKeys.has(tKey)) return;
      seenKeys.add(tKey);
      teacherEntries.push({
        key: tKey,
        preferredColor:
          a.teacherColor ||
          levelRuleData.teacherColors?.[tKey] ||
          levelRuleData.teacherColors?.[String(a.teacherName || "").trim()],
      });
    });
    teacherEntries.forEach(({ key, preferredColor }, idx) => {
      const cleanPref = (preferredColor || "").trim();
      if (cleanPref && !usedColors.has(cleanPref.toLowerCase())) {
        usedColors.add(cleanPref.toLowerCase());
        map[key] = cleanPref;
      } else {
        let assigned = "";
        for (let i = 0; i < STRICT_UNIQUE_COLORS.length; i++) {
          const candidate = STRICT_UNIQUE_COLORS[(idx + i) % STRICT_UNIQUE_COLORS.length];
          if (!usedColors.has(candidate.toLowerCase())) {
            usedColors.add(candidate.toLowerCase());
            assigned = candidate;
            break;
          }
        }
        map[key] = assigned || `hsl(${(idx * 59) % 360}, 78%, 55%)`;
      }
    });
    return map;
  }, [
    levelRuleData.subjectRules,
    levelRuleData.teacherColors,
    allocationsList,
    matchesSelectedLevel,
  ]);

  const teacherAssignmentsCatalog = useMemo(() => {
    const teachersMap = new Map<
      string,
      {
        teacherId: string;
        teacherName: string;
        teacherColor: string;
        options: TeacherAssignmentOption[];
      }
    >();
    const registerAssignment = (
      rawClass: any,
      rawSubject: any,
      rawTeacherId: any,
      rawTeacherName: any,
      fallbackColor: string
    ) => {
      const cls = resolveDisplayClass(String(rawClass || ""));
      if (!cls || !levelClasses.includes(cls)) return;
      const subjectName = String(rawSubject || "Subject").trim();
      if (!subjectName) return;
      const shortSubject = getUnifiedShortSubject(subjectName);
      const teacherId = String(rawTeacherId || rawTeacherName || "").trim();
      const teacherName = String(rawTeacherName || teacherId || "Teacher").trim();
      if (!teacherId) return;
      const teacherColor = uniqueTeacherColorMap[teacherId] || fallbackColor || "#22c55e";
      if (!teachersMap.has(teacherId)) {
        teachersMap.set(teacherId, {
          teacherId,
          teacherName,
          teacherColor,
          options: [],
        });
      }
      const entry = teachersMap.get(teacherId)!;
      const optKey = `${teacherId}__${cls}__${shortSubject}`;
      if (!entry.options.some((o) => o.key === optKey)) {
        entry.options.push({
          key: optKey,
          className: cls,
          subjectName,
          shortSubject,
          teacherId,
          teacherName,
          teacherColor,
        });
      }
    };
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any, idx: number) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      registerAssignment(
        r.classStream,
        r.subjectName,
        r.teacherId,
        r.teacherName,
        r.teacherColor || STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length]
      );
    });
    allocationsList.forEach((a: any, idx: number) => {
      if (!matchesSelectedLevel(a.level, a.classStream || a.class || a.className)) return;
      registerAssignment(
        a.classStream || a.class || a.className,
        a.subjectName || a.subject,
        a.teacherId,
        a.teacherName,
        a.teacherColor || STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length]
      );
    });
    return Array.from(teachersMap.values());
  }, [
    levelRuleData.subjectRules,
    allocationsList,
    matchesSelectedLevel,
    resolveDisplayClass,
    levelClasses,
    getUnifiedShortSubject,
    uniqueTeacherColorMap,
  ]);

  const buildCandidateTimetables = useCallback(
    (batchSeedOffset: number, count = 3): CandidateTimetable[] => {
      const {
        workingDays,
        periods,
        specialEvents,
        blockedSlots,
        subjectRules,
        subjectDayPeriodRestrictions,
        globalConstraints,
      } = levelRuleData;
      const lessonSlots = periods
        .map((slot, idx) => ({ slot, idx, key: getSlotKey(slot, idx) }))
        .filter(({ slot }) => isStandardLessonSlot(slot));
      const lunchSlotIdx = periods.findIndex((p) =>
        `${p?.type || ""} ${p?.name || ""}`.toLowerCase().includes("lunch")
      );
      const isSlotBlockedForClassAndDay = (
        className: string,
        day: string,
        slot: PeriodSlot,
        slotKey: string
      ) => {
        const targetCanon = getCanonicalClassKey(className);
        for (const b of blockedSlots || []) {
          const activeDays =
            b.dayMode === "all"
              ? workingDays
              : Array.isArray(b.days) && b.days.length > 0
              ? b.days
              : b.day
              ? [b.day]
              : [];
          if (!activeDays.includes(day)) continue;
          if (b.scope === "specific" && Array.isArray(b.selectedClasses)) {
            const matchesClass = b.selectedClasses
              .map((c: string) => getCanonicalClassKey(c))
              .includes(targetCanon);
            if (!matchesClass) continue;
          }
          const blockedLabels: string[] = Array.isArray(b.periodNames) ? b.periodNames : [];
          if (
            blockedLabels.includes(slot.name) ||
            blockedLabels.includes(slotKey) ||
            blockedLabels.includes(slot.id)
          ) {
            return true;
          }
        }
        for (const ev of specialEvents || []) {
          const evDays =
            ev.dayMode === "all"
              ? workingDays
              : Array.isArray(ev.days) && ev.days.length > 0
              ? ev.days
              : ev.day
              ? [ev.day]
              : [];
          if (!evDays.includes(day)) continue;
          const appliesToClass =
            (ev.affectedClasses || "all") === "all" ||
            (Array.isArray(ev.selectedClasses) &&
              ev.selectedClasses
                .map((c: string) => getCanonicalClassKey(c))
                .includes(targetCanon));
          if (!appliesToClass) continue;
          const covered: string[] = Array.isArray(ev.coveredPeriods) ? ev.coveredPeriods : [];
          if (
            covered.includes(slot.name) ||
            covered.includes(slotKey) ||
            covered.includes(slot.id)
          ) {
            return true;
          }
        }
        return false;
      };
      const ruleEntries = Object.entries(subjectRules || {}).filter(([_, r]: [string, any]) =>
        matchesSelectedLevel(r.level, r.classStream)
      );
      const ruleByClassSubject = new Map<string, { ruleKey: string; rule: any }>();
      ruleEntries.forEach(([ruleKey, rule]) => {
        const cName = resolveDisplayClass(String(rule.classStream || levelClasses[0] || ""));
        const sName = normalizeSubjectKey(String(rule.subjectName || "Subject"));
        if (cName && sName) {
          ruleByClassSubject.set(`${getCanonicalClassKey(cName)}__${sName}`, { ruleKey, rule });
        }
      });
      const mergedEntries: { ruleKey: string; rule: any }[] = [
        ...ruleEntries.map(([ruleKey, rule]) => ({ ruleKey, rule })),
      ];
      allocationsList
        .filter((a: any) => matchesSelectedLevel(a.level, a.classStream || a.class || a.className))
        .forEach((a: any, idx: number) => {
          const cName = resolveDisplayClass(
            String(a.classStream || a.class || a.className || levelClasses[0] || "")
          );
          if (!cName) return;
          const sName = String(a.subjectName || a.subject || "General").trim();
          const lookupKey = `${getCanonicalClassKey(cName)}__${normalizeSubjectKey(sName)}`;
          if (!ruleByClassSubject.has(lookupKey)) {
            mergedEntries.push({
              ruleKey: `${cName}_${sName}`,
              rule: {
                classStream: cName,
                subjectName: sName,
                weeklyPeriods: extractExactPeriods(a),
                teacherId: a.teacherId || a.teacherName || `T_${idx}`,
                teacherName: a.teacherName || "Staff",
              },
            });
          }
        });
      const findRestrictionForSubject = (
        ruleKey: string,
        rawClass: string,
        displayClass: string,
        subjectName: string,
        shortSub: string
      ) => {
        const normSub = normalizeSubjectKey(subjectName);
        const canonCls = getCanonicalClassKey(displayClass);
        const rawCanonCls = getCanonicalClassKey(rawClass);
        const directKeys = [
          ruleKey,
          `${rawClass}_${subjectName}`,
          `${displayClass}_${subjectName}`,
          `${canonCls}_${subjectName}`,
          `${rawCanonCls}_${subjectName}`,
          `${displayClass}__${shortSub}`,
          `${displayClass}__${subjectName}`,
          `${displayClass}__${normSub}`,
          `${canonCls}__${shortSub}`,
          `${canonCls}__${normSub}`,
          shortSub,
          normSub,
        ].filter(Boolean);
        for (const k of directKeys) {
          if (subjectDayPeriodRestrictions[k]) {
            return subjectDayPeriodRestrictions[k];
          }
        }
        for (const [rk, rVal] of Object.entries(subjectRules || {})) {
          const rClsCanon = getCanonicalClassKey(String((rVal as any)?.classStream || ""));
          const rSubNorm = normalizeSubjectKey(String((rVal as any)?.subjectName || ""));
          if (
            rSubNorm === normSub &&
            (!canonCls || !rClsCanon || rClsCanon === canonCls) &&
            subjectDayPeriodRestrictions[rk]
          ) {
            return subjectDayPeriodRestrictions[rk];
          }
        }
        for (const [k, val] of Object.entries(subjectDayPeriodRestrictions || {})) {
          const lowerK = k.toLowerCase();
          const hasSub =
            (normSub && lowerK.includes(normSub)) ||
            (shortSub && lowerK.includes(shortSub.toLowerCase()));
          const hasCls =
            (canonCls && lowerK.includes(canonCls)) ||
            (displayClass && lowerK.includes(displayClass.toLowerCase()));
          if (hasSub && (!canonCls || hasCls || !lowerK.includes("_"))) {
            return val;
          }
        }
        return {};
      };
      const metaByClassAndSub = new Map<string, SubjectRuleMeta>();
      const tasks: LessonTask[] = [];
      mergedEntries.forEach(({ ruleKey, rule }, idx) => {
        const weeklyPeriods = extractExactPeriods(rule);
        if (!Number.isFinite(weeklyPeriods) || weeklyPeriods <= 0) return;
        const className = resolveDisplayClass(String(rule.classStream || levelClasses[0] || ""));
        if (!levelClasses.includes(className)) return;
        const subjectName = String(rule.subjectName || rule.subject || "Subject");
        const shortSubject = getUnifiedShortSubject(subjectName);
        const teacherKey = String(rule.teacherId || rule.teacherName || `teacher_${idx}`);
        const teacherName = String(rule.teacherName || "Teacher");
        const teacherColor =
          uniqueTeacherColorMap[teacherKey] ||
          rule.teacherColor ||
          STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length];
        const rawClass = String(rule.classStream || className).trim();
        const restr: any = findRestrictionForSubject(
          ruleKey,
          rawClass,
          className,
          subjectName,
          shortSubject
        );
        const rawDays =
          Array.isArray(restr.days) && restr.days.length > 0
            ? restr.days
            : Array.isArray(restr.allowedDays) && restr.allowedDays.length > 0
            ? restr.allowedDays
            : Array.isArray(rule.allowedDays) && rule.allowedDays.length > 0
            ? rule.allowedDays
            : Array.isArray(rule.days) && rule.days.length > 0
            ? rule.days
            : [];
        const rawAllowedPeriods =
          Array.isArray(restr.periods) && restr.periods.length > 0
            ? restr.periods
            : Array.isArray(restr.allowedPeriods) && restr.allowedPeriods.length > 0
            ? restr.allowedPeriods
            : Array.isArray(rule.allowedPeriods) && rule.allowedPeriods.length > 0
            ? rule.allowedPeriods
            : Array.isArray(rule.periods) && rule.periods.length > 0
            ? rule.periods
            : [];
        const filteredDays = rawDays.filter((d: string) => workingDays.includes(d));
        const hasExplicitDayRestriction = filteredDays.length > 0;
        const allowedDays = hasExplicitDayRestriction ? filteredDays : [...workingDays];
        const hasExplicitPeriodRestriction = rawAllowedPeriods.length > 0;
        const allowedPeriodTokens = hasExplicitPeriodRestriction
          ? rawAllowedPeriods.map((p: any) => String(p).trim().toLowerCase())
          : [];
        const isFewPeriods = weeklyPeriods <= 2;
        const meta: SubjectRuleMeta = {
          ruleKey,
          className,
          subjectName,
          shortSubject,
          weeklyPeriods,
          isFewPeriods,
          teacherKey,
          teacherName,
          teacherColor,
          allowedDays,
          allowedPeriodTokens,
          hasExplicitDayRestriction,
          hasExplicitPeriodRestriction,
        };
        metaByClassAndSub.set(
          `${getCanonicalClassKey(className)}__${normalizeSubjectKey(subjectName)}`,
          meta
        );
        for (let p = 0; p < weeklyPeriods; p++) {
          tasks.push({
            ruleKey: `${ruleKey}#${p}`,
            className,
            subjectName,
            shortSubject,
            weeklyPeriods,
            isFewPeriods,
            teacherKey,
            teacherName,
            teacherColor,
            allowedDays,
            allowedPeriodTokens,
            hasExplicitDayRestriction,
            hasExplicitPeriodRestriction,
          });
        }
      });
      const getMetaForCell = (className: string, cell: ScheduledCell): SubjectRuleMeta => {
        const lookup = `${getCanonicalClassKey(className)}__${normalizeSubjectKey(
          cell.subjectName || cell.shortSubject
        )}`;
        const found = metaByClassAndSub.get(lookup);
        if (found) return found;
        return {
          ruleKey: lookup,
          className,
          subjectName: cell.subjectName,
          shortSubject: cell.shortSubject,
          weeklyPeriods: 1,
          isFewPeriods: true,
          teacherKey: String(cell.teacherId || cell.teacherName || ""),
          teacherName: cell.teacherName,
          teacherColor: cell.teacherColor,
          allowedDays: [...workingDays],
          allowedPeriodTokens: [],
          hasExplicitDayRestriction: false,
          hasExplicitPeriodRestriction: false,
        };
      };
      const configuredDailyCap = Math.max(
        1,
        Math.min(
          lessonSlots.length || 1,
          Number(globalConstraints?.maxDailyTeacherLoad) || lessonSlots.length || 8
        )
      );
      const configuredMaxStreak = Math.max(
        1,
        Number(globalConstraints?.maxConsecutivePeriods) || 3
      );
      const enforceMorningHeavy = Boolean(globalConstraints?.enforceMorningHeavySubjects ?? true);
      const morningThresholdIdx = Math.max(1, Math.floor(lessonSlots.length / 2));
      const isMorningHeavySubject = (shortSub: string, subjName: string) => {
        const combined = `${shortSub} ${subjName}`.toLowerCase();
        return (
          combined.includes("mat") ||
          combined.includes("math") ||
          combined.includes("eng") ||
          combined.includes("sci") ||
          combined.includes("set") ||
          combined.includes("num") ||
          combined.includes("lit")
        );
      };
      const isPeriodAllowedForMeta = (
        meta: {
          hasExplicitPeriodRestriction: boolean;
          allowedPeriodTokens: string[];
        },
        ls: { slot: PeriodSlot; key: string; idx: number }
      ) => {
        if (!meta.hasExplicitPeriodRestriction) return true;
        if (!meta.allowedPeriodTokens.length) return false;
        const shortNum = String(getShortSlotHeader(ls.slot, ls.idx)).trim().toLowerCase();
        const slotNumStr = String(ls.slot.slotNumber ?? "").trim().toLowerCase();
        const slotIdStr = String(ls.slot.id || "").trim().toLowerCase();
        const slotNameStr = String(ls.slot.name || "").trim().toLowerCase();
        const slotKeyStr = String(ls.key || "").trim().toLowerCase();
        const isAfterLunch = lunchSlotIdx >= 0 && ls.idx > lunchSlotIdx;
        return meta.allowedPeriodTokens.some((tok) => {
          if (!tok) return false;
          if (
            tok === slotKeyStr ||
            (slotIdStr && tok === slotIdStr) ||
            (slotNameStr && tok === slotNameStr) ||
            (shortNum && tok === shortNum) ||
            (shortNum && tok === `period ${shortNum}`) ||
            (shortNum && tok === `p${shortNum}`) ||
            (slotNumStr && tok === slotNumStr)
          ) {
            return true;
          }
          if (
            isAfterLunch &&
            (tok.includes("after lunch") ||
              tok.includes("after-lunch") ||
              tok.includes("afternoon") ||
              tok === "pm")
          ) {
            return true;
          }
          return false;
        });
      };
      const hasAdjacentSameSubject = (
        classSchedule: Record<string, ScheduledCell | null>,
        slotIdx: number,
        shortSub: string
      ) => {
        if (slotIdx > 0) {
          const prevKey = getSlotKey(periods[slotIdx - 1], slotIdx - 1);
          if (classSchedule[prevKey]?.shortSubject === shortSub) return true;
        }
        if (slotIdx + 1 < periods.length) {
          const nextKey = getSlotKey(periods[slotIdx + 1], slotIdx + 1);
          if (classSchedule[nextKey]?.shortSubject === shortSub) return true;
        }
        return false;
      };
      const runSingleSolverAttempt = (attemptSeed: number) => {
        const rng = createSeededRandom(attemptSeed);
        const matrix: Record<string, Record<string, Record<string, ScheduledCell | null>>> = {};
        levelClasses.forEach((cls) => {
          matrix[cls] = {};
          workingDays.forEach((day) => {
            matrix[cls][day] = {};
            periods.forEach((slot, sIdx) => {
              matrix[cls][day][getSlotKey(slot, sIdx)] = null;
            });
          });
        });
        const teacherBusyAtSlot: Record<string, Record<string, boolean>> = {};
        const teacherDailyCount: Record<string, Record<string, number>> = {};
        workingDays.forEach((d) => {
          teacherBusyAtSlot[d] = {};
        });
        const getSameSubjectCountToday = (className: string, day: string, shortSub: string) => {
          let c = 0;
          for (const ls of lessonSlots) {
            if (matrix[className]?.[day]?.[ls.key]?.shortSubject === shortSub) c++;
          }
          return c;
        };
        const canPlaceCellAt = (
          meta: {
            className: string;
            shortSubject: string;
            isFewPeriods: boolean;
            teacherKey: string;
            allowedDays: string[];
            hasExplicitPeriodRestriction: boolean;
            allowedPeriodTokens: string[];
          },
          day: string,
          ls: { slot: PeriodSlot; key: string; idx: number },
          mode: "strict" | "balanced" | "open_slots_only"
        ) => {
          if (!workingDays.includes(day)) return false;
          if (!meta.allowedDays.includes(day)) return false;
          if (!isPeriodAllowedForMeta(meta, ls)) return false;
          if (isSlotBlockedForClassAndDay(meta.className, day, ls.slot, ls.key)) return false;
          const dayClassSchedule = matrix[meta.className]?.[day];
          if (!dayClassSchedule || dayClassSchedule[ls.key]) return false;
          if (teacherBusyAtSlot[day]?.[`${meta.teacherKey}__${ls.key}`]) return false;
          const tDayCount = teacherDailyCount[meta.teacherKey]?.[day] || 0;
          const maxPossibleLessonSlots = Math.max(lessonSlots.length, 1);
          if (mode === "strict" && tDayCount >= configuredDailyCap) return false;
          if (
            mode === "balanced" &&
            tDayCount >= Math.max(configuredDailyCap, maxPossibleLessonSlots - 1)
          ) {
            return false;
          }
          if (mode === "open_slots_only" && tDayCount >= maxPossibleLessonSlots) {
            return false;
          }
          const sameSubjectCountToday = getSameSubjectCountToday(
            meta.className,
            day,
            meta.shortSubject
          );
          if (mode === "strict") {
            if (sameSubjectCountToday >= 2) return false;
            if (meta.isFewPeriods && sameSubjectCountToday >= 1) return false;
          } else if (mode === "balanced") {
            if (sameSubjectCountToday >= 3) return false;
            if (meta.isFewPeriods && sameSubjectCountToday >= 1) return false;
          }
          if (mode !== "open_slots_only") {
            let subjStreak = 1;
            for (let b = ls.idx - 1; b >= 0; b--) {
              const prevKey = getSlotKey(periods[b], b);
              if (dayClassSchedule[prevKey]?.shortSubject === meta.shortSubject) subjStreak++;
              else break;
            }
            for (let f = ls.idx + 1; f < periods.length; f++) {
              const nextKey = getSlotKey(periods[f], f);
              if (dayClassSchedule[nextKey]?.shortSubject === meta.shortSubject) subjStreak++;
              else break;
            }
            const streakLimit = mode === "strict" ? configuredMaxStreak : configuredMaxStreak + 1;
            if (subjStreak > streakLimit) return false;
            let teacherStreak = 1;
            for (let back = ls.idx - 1; back >= 0; back--) {
              const prevKey = getSlotKey(periods[back], back);
              if (teacherBusyAtSlot[day]?.[`${meta.teacherKey}__${prevKey}`]) teacherStreak++;
              else break;
            }
            for (let fwd = ls.idx + 1; fwd < periods.length; fwd++) {
              const nextKey = getSlotKey(periods[fwd], fwd);
              if (teacherBusyAtSlot[day]?.[`${meta.teacherKey}__${nextKey}`]) teacherStreak++;
              else break;
            }
            if (teacherStreak > streakLimit) return false;
          }
          return true;
        };
        const placeCell = (
          cell: ScheduledCell,
          className: string,
          day: string,
          ls: { slot: PeriodSlot; key: string; idx: number }
        ) => {
          const tKey = String(cell.teacherId || cell.teacherName || "");
          matrix[className][day][ls.key] = { ...cell, classStream: className };
          teacherBusyAtSlot[day][`${tKey}__${ls.key}`] = true;
          if (!teacherDailyCount[tKey]) teacherDailyCount[tKey] = {};
          teacherDailyCount[tKey][day] = (teacherDailyCount[tKey][day] || 0) + 1;
        };
        const removeCell = (
          className: string,
          day: string,
          slotKey: string
        ): ScheduledCell | null => {
          const existing = matrix[className]?.[day]?.[slotKey] || null;
          if (!existing) return null;
          const tKey = String(existing.teacherId || existing.teacherName || "");
          matrix[className][day][slotKey] = null;
          teacherBusyAtSlot[day][`${tKey}__${slotKey}`] = false;
          if (teacherDailyCount[tKey]?.[day]) {
            teacherDailyCount[tKey][day] = Math.max(0, teacherDailyCount[tKey][day] - 1);
          }
          return existing;
        };
        const groupedMap = new Map<string, LessonTask[]>();
        tasks.forEach((t) => {
          const gKey = `${t.className}__${t.shortSubject}`;
          if (!groupedMap.has(gKey)) groupedMap.set(gKey, []);
          groupedMap.get(gKey)!.push(t);
        });
        const orderedTasks: LessonTask[] = [];
        Array.from(groupedMap.values())
          .sort((a, b) => {
            const aPeriodRestr = a[0]?.hasExplicitPeriodRestriction ? 1 : 0;
            const bPeriodRestr = b[0]?.hasExplicitPeriodRestriction ? 1 : 0;
            if (aPeriodRestr !== bPeriodRestr) return bPeriodRestr - aPeriodRestr;
            const aDayRestr = a[0]?.hasExplicitDayRestriction ? 1 : 0;
            const bDayRestr = b[0]?.hasExplicitDayRestriction ? 1 : 0;
            if (aDayRestr !== bDayRestr) return bDayRestr - aDayRestr;
            return (b[0]?.weeklyPeriods || 0) - (a[0]?.weeklyPeriods || 0) || rng() - 0.5;
          })
          .forEach((group) => {
            group.forEach((item) => orderedTasks.push(item));
          });
        const tryPlaceTaskInMode = (
          task: LessonTask,
          mode: "strict" | "balanced" | "open_slots_only"
        ) => {
          const optionsList: {
            day: string;
            ls: { slot: PeriodSlot; key: string; idx: number };
            score: number;
          }[] = [];
          const candidateDays = shuffleWithRng(
            task.allowedDays.filter((d) => workingDays.includes(d)),
            rng
          );
          for (const day of candidateDays) {
            const dayClassSchedule = matrix[task.className][day];
            const sameSubjectCountToday = getSameSubjectCountToday(
              task.className,
              day,
              task.shortSubject
            );
            const tDayCount = teacherDailyCount[task.teacherKey]?.[day] || 0;
            for (let slotPos = 0; slotPos < lessonSlots.length; slotPos++) {
              const ls = lessonSlots[slotPos];
              if (!canPlaceCellAt(task, day, ls, mode)) continue;
              const adjacent = hasAdjacentSameSubject(dayClassSchedule, ls.idx, task.shortSubject);
              let placementScore = tDayCount * 12;
              if (!task.isFewPeriods) {
                if (sameSubjectCountToday === 0) {
                  placementScore -= 15;
                } else if (sameSubjectCountToday === 1) {
                  placementScore += adjacent ? -35 : 30;
                } else {
                  placementScore += 150;
                }
              }
              if (
                enforceMorningHeavy &&
                !task.hasExplicitPeriodRestriction &&
                isMorningHeavySubject(task.shortSubject, task.subjectName)
              ) {
                placementScore += slotPos < morningThresholdIdx ? -20 : 20;
              }
              optionsList.push({
                day,
                ls,
                score: placementScore + rng() * 6,
              });
            }
          }
          optionsList.sort((a, b) => a.score - b.score);
          if (optionsList.length > 0) {
            placeCell(
              {
                subjectName: task.subjectName,
                shortSubject: task.shortSubject,
                teacherId: task.teacherKey,
                teacherName: task.teacherName,
                teacherColor: task.teacherColor,
                classStream: task.className,
              },
              task.className,
              optionsList[0].day,
              optionsList[0].ls
            );
            return true;
          }
          return false;
        };
        const pending: LessonTask[] = [];
        for (const task of orderedTasks) {
          if (!tryPlaceTaskInMode(task, "strict")) {
            pending.push(task);
          }
        }
        const afterBalanced: LessonTask[] = [];
        for (const task of pending) {
          if (!tryPlaceTaskInMode(task, "balanced")) {
            afterBalanced.push(task);
          }
        }
        const afterOpen: LessonTask[] = [];
        for (const task of afterBalanced) {
          if (!tryPlaceTaskInMode(task, "open_slots_only")) {
            afterOpen.push(task);
          }
        }
        const finalUnplaced: LessonTask[] = [];
        for (const task of afterOpen) {
          const taskCell: ScheduledCell = {
            subjectName: task.subjectName,
            shortSubject: task.shortSubject,
            teacherId: task.teacherKey,
            teacherName: task.teacherName,
            teacherColor: task.teacherColor,
            classStream: task.className,
          };
          const candidateDays = task.allowedDays.filter((d) => workingDays.includes(d));
          let placed = false;
          for (const dayA of candidateDays) {
            for (const lsA of lessonSlots) {
              if (!isPeriodAllowedForMeta(task, lsA)) continue;
              if (isSlotBlockedForClassAndDay(task.className, dayA, lsA.slot, lsA.key)) continue;
              if (teacherBusyAtSlot[dayA]?.[`${task.teacherKey}__${lsA.key}`]) continue;
              const occupantA = matrix[task.className]?.[dayA]?.[lsA.key];
              if (!occupantA) continue;
              const occMeta = getMetaForCell(task.className, occupantA);
              const removedA = removeCell(task.className, dayA, lsA.key);
              if (!removedA) continue;
              let exchanged = false;
              for (const dayB of occMeta.allowedDays.filter((d) => workingDays.includes(d))) {
                for (const lsB of lessonSlots) {
                  if (dayB === dayA && lsB.key === lsA.key) continue;
                  if (canPlaceCellAt(occMeta, dayB, lsB, "open_slots_only")) {
                    placeCell(removedA, task.className, dayB, lsB);
                    if (canPlaceCellAt(task, dayA, lsA, "open_slots_only")) {
                      placeCell(taskCell, task.className, dayA, lsA);
                      exchanged = true;
                    } else {
                      removeCell(task.className, dayB, lsB.key);
                    }
                    break;
                  }
                }
                if (exchanged) break;
              }
              if (exchanged) {
                placed = true;
                break;
              } else {
                placeCell(removedA, task.className, dayA, lsA);
              }
            }
            if (placed) break;
          }
          if (!placed) {
            for (const dayA of candidateDays) {
              for (const lsA of lessonSlots) {
                if (!isPeriodAllowedForMeta(task, lsA)) continue;
                if (isSlotBlockedForClassAndDay(task.className, dayA, lsA.slot, lsA.key)) continue;
                if (teacherBusyAtSlot[dayA]?.[`${task.teacherKey}__${lsA.key}`]) continue;
                const occupantA = matrix[task.className]?.[dayA]?.[lsA.key];
                if (!occupantA) continue;
                const occAMeta = getMetaForCell(task.className, occupantA);
                const removedA = removeCell(task.className, dayA, lsA.key);
                if (!removedA) continue;
                let chained = false;
                for (const dayB of occAMeta.allowedDays.filter((d) => workingDays.includes(d))) {
                  for (const lsB of lessonSlots) {
                    if (!isPeriodAllowedForMeta(occAMeta, lsB)) continue;
                    if (isSlotBlockedForClassAndDay(task.className, dayB, lsB.slot, lsB.key)) {
                      continue;
                    }
                    if (teacherBusyAtSlot[dayB]?.[`${occAMeta.teacherKey}__${lsB.key}`]) {
                      continue;
                    }
                    const occupantB = matrix[task.className]?.[dayB]?.[lsB.key];
                    if (!occupantB) continue;
                    const occBMeta = getMetaForCell(task.className, occupantB);
                    const removedB = removeCell(task.className, dayB, lsB.key);
                    if (!removedB) continue;
                    let movedBPos: {
                      day: string;
                      ls: { slot: PeriodSlot; key: string; idx: number };
                    } | null = null;
                    for (const dayC of occBMeta.allowedDays.filter((d) => workingDays.includes(d))) {
                      for (const lsC of lessonSlots) {
                        if (canPlaceCellAt(occBMeta, dayC, lsC, "open_slots_only")) {
                          placeCell(removedB, task.className, dayC, lsC);
                          movedBPos = { day: dayC, ls: lsC };
                          break;
                        }
                      }
                      if (movedBPos) break;
                    }
                    if (
                      movedBPos &&
                      canPlaceCellAt(occAMeta, dayB, lsB, "open_slots_only") &&
                      canPlaceCellAt(task, dayA, lsA, "open_slots_only")
                    ) {
                      placeCell(removedA, task.className, dayB, lsB);
                      placeCell(taskCell, task.className, dayA, lsA);
                      chained = true;
                    } else {
                      if (movedBPos) {
                        removeCell(task.className, movedBPos.day, movedBPos.ls.key);
                      }
                      placeCell(removedB, task.className, dayB, lsB);
                    }
                    if (chained) break;
                  }
                  if (chained) break;
                }
                if (chained) {
                  placed = true;
                  break;
                } else {
                  placeCell(removedA, task.className, dayA, lsA);
                }
              }
              if (placed) break;
            }
          }
          if (!placed) {
            finalUnplaced.push(task);
          }
        }
        const scheduledCountsByClassSub = new Map<string, number>();
        levelClasses.forEach((cls) => {
          workingDays.forEach((day) => {
            lessonSlots.forEach((ls) => {
              const c = matrix[cls]?.[day]?.[ls.key];
              if (!c) return;
              const k = `${getCanonicalClassKey(cls)}__${normalizeSubjectKey(
                c.subjectName || c.shortSubject
              )}`;
              scheduledCountsByClassSub.set(k, (scheduledCountsByClassSub.get(k) || 0) + 1);
            });
          });
        });
        let trueUnplacedCount = finalUnplaced.length;
        const unplacedDetails: string[] = [];
        metaByClassAndSub.forEach((meta, k) => {
          const actual = scheduledCountsByClassSub.get(k) || 0;
          const missing = Math.max(0, meta.weeklyPeriods - actual);
          if (missing > 0) {
            if (missing > finalUnplaced.length) {
              trueUnplacedCount += missing - finalUnplaced.length;
            }
            unplacedDetails.push(
              `${meta.className} ${meta.shortSubject} (${meta.teacherName}): ${missing} unplaced`
            );
          }
        });
        const totalRequestedPeriods = Math.max(1, tasks.length);
        const placedRatio = Math.max(0, (totalRequestedPeriods - trueUnplacedCount) / totalRequestedPeriods);
        const score = Math.max(
          0,
          Math.min(1000, Math.round(placedRatio * 1000) - trueUnplacedCount * 25)
        );
        return {
          matrix,
          unplacedCount: trueUnplacedCount,
          unplacedDetails,
          score,
        };
      };
      const generated: CandidateTimetable[] = [];
      for (let opt = 0; opt < count; opt++) {
        const baseSeed = batchSeedOffset * 137 + (opt + 1) * 53;
        let bestAttempt = runSingleSolverAttempt(baseSeed);
        for (let r = 1; r <= 3; r++) {
          const candidateAttempt = runSingleSolverAttempt(baseSeed + r * 97);
          if (
            candidateAttempt.unplacedCount < bestAttempt.unplacedCount ||
            (candidateAttempt.unplacedCount === bestAttempt.unplacedCount &&
              candidateAttempt.score > bestAttempt.score)
          ) {
            bestAttempt = candidateAttempt;
          }
        }
        generated.push({
          id: `${selectedLevel}_master_opt_${batchSeedOffset}_${opt + 1}`,
          optionNumber: opt + 1,
          seed: baseSeed,
          score: bestAttempt.score,
          unplacedCount: bestAttempt.unplacedCount,
          unplacedDetails: bestAttempt.unplacedDetails,
          matrix: bestAttempt.matrix,
        });
      }
      return generated;
    },
    [
      levelRuleData,
      levelClasses,
      allocationsList,
      matchesSelectedLevel,
      uniqueTeacherColorMap,
      getUnifiedShortSubject,
      resolveDisplayClass,
      selectedLevel,
    ]
  );

  useEffect(() => {
    const lockRec = readPersistedLockRecord(selectedLevel);
    const snap = readSavedLevelSnapshot(selectedLevel);
    const cfgLevel = (config?.levelConfigs || {})[selectedLevel] || {};
    const activeLock = Boolean(
      lockRec?.lockedTimetable ?? snap?.lockedTimetable ?? cfgLevel?.lockedTimetable ?? false
    );
    const savedMatrix =
      lockRec?.lockedMatrix || snap?.lockedMatrix || cfgLevel?.generatedTimetable || null;
    if (activeLock && savedMatrix) {
      const savedOptNum = Number(
        lockRec?.lockedOptionNumber ??
          snap?.lockedOptionNumber ??
          cfgLevel?.generatedOptionNumber ??
          1
      );
      const savedSeed = Number(
        lockRec?.lockedSeed ?? snap?.lockedSeed ?? generationBatch * 100 + savedOptNum
      );
      const lockedCandidate: CandidateTimetable = {
        id: `${selectedLevel}_locked_opt_${savedOptNum}`,
        optionNumber: savedOptNum,
        seed: savedSeed,
        score: Number(lockRec?.lockedScore ?? 1000),
        unplacedCount: Number(lockRec?.lockedUnplacedCount ?? 0),
        unplacedDetails: [],
        matrix: cloneMatrix(savedMatrix),
      };
      setCandidates([lockedCandidate]);
      setSelectedOptionIdx(0);
      return;
    }
    const built = buildCandidateTimetables(generationBatch, 3);
    setCandidates(built);
    setSelectedOptionIdx(0);
  }, [
    buildCandidateTimetables,
    generationBatch,
    selectedLevel,
    readPersistedLockRecord,
    readSavedLevelSnapshot,
    config,
  ]);

  const activeCandidate = candidates[selectedOptionIdx] || candidates[0];

  const commitUpdatedMatrix = useCallback(
    (nextMatrix: Record<string, Record<string, Record<string, ScheduledCell | null>>>) => {
      const cloned = cloneMatrix(nextMatrix);
      setCandidates((prev) => {
        if (prev.length === 0) return prev;
        const idxToUpdate =
          selectedOptionIdx >= 0 && selectedOptionIdx < prev.length ? selectedOptionIdx : 0;
        return prev.map((cand, idx) => (idx === idxToUpdate ? { ...cand, matrix: cloned } : cand));
      });
      const currentOptNum =
        candidates[selectedOptionIdx]?.optionNumber || selectedOptionIdx + 1 || 1;
      const currentSeed =
        candidates[selectedOptionIdx]?.seed || generationBatch * 100 + currentOptNum;
      if (lockedRef.current || isTimetableLocked) {
        writePersistedLockRecord(selectedLevel, {
          lockedTimetable: true,
          lockedOptionNumber: currentOptNum,
          lockedSeed: currentSeed,
          lockedMatrix: cloned,
        });
      }
      if (onChange) {
        const updatedLevelConfigs = {
          ...(config?.levelConfigs || {}),
          [selectedLevel]: {
            ...((config?.levelConfigs || {})[selectedLevel] || {}),
            generatedTimetable: cloned,
            generatedOptionNumber: currentOptNum,
            lockedTimetable: lockedRef.current || isTimetableLocked,
          },
        };
        onChange({
          levelConfigs: updatedLevelConfigs,
          generatedTimetable: cloned,
        });
      }
    },
    [
      candidates,
      selectedOptionIdx,
      generationBatch,
      isTimetableLocked,
      writePersistedLockRecord,
      selectedLevel,
      onChange,
      config,
    ]
  );

  const handleToggleLock = () => {
    const nextLock = !isTimetableLocked;
    setIsTimetableLocked(nextLock);
    lockedRef.current = nextLock;
    setMovingLesson(null);
    setManualAddTarget(null);
    if (nextLock) {
      const chosen = candidates[selectedOptionIdx] || candidates[0];
      const chosenOptNum = chosen?.optionNumber || selectedOptionIdx + 1 || 1;
      const chosenMatrix = cloneMatrix(chosen?.matrix || {});
      const frozenCandidate: CandidateTimetable = {
        id: chosen?.id || `${selectedLevel}_locked_opt_${chosenOptNum}`,
        optionNumber: chosenOptNum,
        seed: chosen?.seed || generationBatch * 100 + chosenOptNum,
        score: chosen?.score ?? 1000,
        unplacedCount: chosen?.unplacedCount ?? 0,
        unplacedDetails: chosen?.unplacedDetails || [],
        matrix: chosenMatrix,
      };
      setCandidates([frozenCandidate]);
      setSelectedOptionIdx(0);
      setLockNotice(
        `🔒 Timetable Option ${chosenOptNum} is now LOCKED. Rule changes or leaving/returning will not change it until you unlock and click Regenerate.`
      );
      writePersistedLockRecord(selectedLevel, {
        lockedTimetable: true,
        lockedOptionNumber: chosenOptNum,
        lockedSeed: frozenCandidate.seed,
        lockedScore: frozenCandidate.score,
        lockedUnplacedCount: frozenCandidate.unplacedCount,
        lockedMatrix: chosenMatrix,
      });
      if (onChange) {
        const updatedLevelConfigs = {
          ...(config?.levelConfigs || {}),
          [selectedLevel]: {
            ...((config?.levelConfigs || {})[selectedLevel] || {}),
            lockedTimetable: true,
            lockedOptionNumber: chosenOptNum,
            generatedOptionNumber: chosenOptNum,
            generatedTimetable: chosenMatrix,
          },
        };
        onChange({
          levelConfigs: updatedLevelConfigs,
          generatedTimetable: chosenMatrix,
        });
      }
    } else {
      setLockNotice(
        "🔓 Timetable UNLOCKED. Click Regenerate to pull and apply any rule changes."
      );
      writePersistedLockRecord(selectedLevel, {
        lockedTimetable: false,
        lockedMatrix: null,
      });
      if (onChange) {
        const updatedLevelConfigs = {
          ...(config?.levelConfigs || {}),
          [selectedLevel]: {
            ...((config?.levelConfigs || {})[selectedLevel] || {}),
            lockedTimetable: false,
          },
        };
        onChange({ levelConfigs: updatedLevelConfigs });
      }
      setGenerationBatch((prev) => prev + 1);
    }
  };

  const handleRegenerate = () => {
    if (lockedRef.current || isTimetableLocked) {
      setLockNotice(
        "🔒 This timetable is LOCKED! Unlock it first if you need to regenerate a new timetable."
      );
      return;
    }
    setMovingLesson(null);
    setManualAddTarget(null);
    setLockNotice(null);
    setRulesVersionTick((t) => t + 1);
    setGenerationBatch((prev) => prev + 1);
  };

  const handleConfirmUseTimetable = async () => {
    if (!activeCandidate) return;
    const curId = schoolIdRef.current;
    const curLevel = selectedLevelRef.current;
    const matrixCopy = cloneMatrix(activeCandidate.matrix);

    if (onChange) {
      const updatedLevelConfigs = {
        ...(config?.levelConfigs || {}),
        [curLevel]: {
          ...((config?.levelConfigs || {})[curLevel] || {}),
          generatedTimetable: matrixCopy,
          generatedOptionNumber: activeCandidate.optionNumber,
          lockedTimetable: isTimetableLocked,
        },
      };
      onChange({
        levelConfigs: updatedLevelConfigs,
        generatedTimetable: matrixCopy,
      });
    }

    try {
      await setDoc(
        doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`),
        {
          schoolId: curId,
          level: curLevel,
          generatedTimetable: matrixCopy,
          generatedOptionNumber: activeCandidate.optionNumber,
          lockedTimetable: isTimetableLocked,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to sync selected timetable to Firestore:", err);
    }

    if (onSelectTimetable) {
      onSelectTimetable(matrixCopy, curLevel);
    }
  };

  const currentLevelTitle =
    LEVEL_METADATA.find((l) => l.key === selectedLevel)?.title || selectedLevel;

  const getReadableTextColor = (hexColor?: string) => {
    const clean = (hexColor || "#22c55e").replace("#", "");
    if (clean.length !== 6) return "#0f172a";
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.52 ? "#0f172a" : "#ffffff";
  };

  const getSpecialEventForSlot = useCallback(
    (className: string, day: string, slot: PeriodSlot, slotKey: string) => {
      const targetCanon = getCanonicalClassKey(className);
      for (const ev of levelRuleData.specialEvents || []) {
        const evDays =
          ev.dayMode === "all"
            ? levelRuleData.workingDays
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
        const covered: string[] = Array.isArray(ev.coveredPeriods) ? ev.coveredPeriods : [];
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
    [levelRuleData.specialEvents, levelRuleData.workingDays]
  );

  const isSlotBlocked = useCallback(
    (className: string, day: string, slot: PeriodSlot, slotKey: string) => {
      const targetCanon = getCanonicalClassKey(className);
      for (const b of levelRuleData.blockedSlots || []) {
        const bDays =
          b.dayMode === "all"
            ? levelRuleData.workingDays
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
        const blockedLabels: string[] = Array.isArray(b.periodNames) ? b.periodNames : [];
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
    [levelRuleData.blockedSlots, levelRuleData.workingDays]
  );

  const activeMatrix = activeCandidate?.matrix || {};

  const isTeacherBusyAt = useCallback(
    (
      teacherId: string,
      day: string,
      slotKey: string,
      ignoreSource?: { className: string; day: string; slotKey: string }
    ) => {
      if (!teacherId) return false;
      for (const cls of levelClasses) {
        if (
          ignoreSource &&
          ignoreSource.className === cls &&
          ignoreSource.day === day &&
          ignoreSource.slotKey === slotKey
        ) {
          continue;
        }
        const cell = activeMatrix?.[cls]?.[day]?.[slotKey];
        if (cell && String(cell.teacherId || cell.teacherName || "").trim() === teacherId) {
          return true;
        }
      }
      return false;
    },
    [levelClasses, activeMatrix]
  );

  const handleScheduledCellClick = (
    className: string,
    day: string,
    slotKey: string,
    cell: ScheduledCell
  ) => {
    setManualAddTarget(null);
    if (
      movingLesson &&
      movingLesson.className === className &&
      movingLesson.day === day &&
      movingLesson.slotKey === slotKey
    ) {
      setMovingLesson(null);
      setLockNotice(null);
      return;
    }
    setMovingLesson({ className, day, slotKey, cell });
    setLockNotice(
      `✋ Selected ${getUnifiedShortSubject(cell.subjectName || cell.shortSubject)} (${cell.teacherName}) in ${className} (${day}). Click an EMPTY slot in ${className} to move it there.`
    );
  };

  const handleEmptyLessonSlotClick = (
    className: string,
    day: string,
    slot: PeriodSlot,
    slotKey: string
  ) => {
    if (!movingLesson) return;
    if (movingLesson.className !== className) {
      setLockNotice(
        `⚠️ You can only move ${getUnifiedShortSubject(movingLesson.cell.subjectName || movingLesson.cell.shortSubject)} to an empty slot within ${movingLesson.className} (or click it again to cancel).`
      );
      return;
    }
    const tId = String(movingLesson.cell.teacherId || movingLesson.cell.teacherName || "").trim();
    if (
      isTeacherBusyAt(tId, day, slotKey, {
        className: movingLesson.className,
        day: movingLesson.day,
        slotKey: movingLesson.slotKey,
      })
    ) {
      setLockNotice(
        `⚠️ ${movingLesson.cell.teacherName} is already teaching another class during ${day} (${slot.name}). Choose another open slot.`
      );
      return;
    }
    const nextMatrix = cloneMatrix(activeMatrix);
    if (!nextMatrix[className]) nextMatrix[className] = {};
    if (!nextMatrix[className][movingLesson.day]) nextMatrix[className][movingLesson.day] = {};
    if (!nextMatrix[className][day]) nextMatrix[className][day] = {};
    const movedCell: ScheduledCell = {
      ...movingLesson.cell,
      classStream: className,
    };
    nextMatrix[className][movingLesson.day][movingLesson.slotKey] = null;
    nextMatrix[className][day][slotKey] = movedCell;
    commitUpdatedMatrix(nextMatrix);
    setMovingLesson(null);
    setLockNotice(
      `✅ Moved ${getUnifiedShortSubject(movedCell.subjectName || movedCell.shortSubject)} to ${className} — ${day} (${slot.name}).`
    );
  };

  const handleEmptyLessonSlotDoubleClick = (
    className: string,
    day: string,
    slot: PeriodSlot,
    slotKey: string
  ) => {
    setMovingLesson(null);
    setLockNotice(null);
    const matchingTeachers = teacherAssignmentsCatalog.filter((t) =>
      t.options.some((opt) => opt.className === className)
    );
    const availableTeachers =
      matchingTeachers.length > 0 ? matchingTeachers : teacherAssignmentsCatalog;
    const initialTeacher = availableTeachers[0] || null;
    const initialOptionsForTeacher = initialTeacher
      ? initialTeacher.options.filter((o) => o.className === className).length > 0
        ? initialTeacher.options.filter((o) => o.className === className)
        : initialTeacher.options
      : [];
    setSelectedManualTeacherKey(initialTeacher?.teacherId || "");
    setSelectedManualChoiceKey(initialOptionsForTeacher[0]?.key || "");
    setManualAddTarget({
      className,
      day,
      slotKey,
      slotName: slot.name,
    });
  };

  const handleManualTeacherSelect = (teacherId: string) => {
    setSelectedManualTeacherKey(teacherId);
    const teacherObj = teacherAssignmentsCatalog.find((t) => t.teacherId === teacherId);
    if (!teacherObj) {
      setSelectedManualChoiceKey("");
      return;
    }
    const targetCls = manualAddTarget?.className || "";
    const matchingClassOptions = teacherObj.options.filter((o) => o.className === targetCls);
    const listToPick =
      matchingClassOptions.length > 0 ? matchingClassOptions : teacherObj.options;
    setSelectedManualChoiceKey(listToPick[0]?.key || "");
  };

  const handleConfirmManualAdd = () => {
    if (!manualAddTarget) return;
    const teacherObj = teacherAssignmentsCatalog.find(
      (t) => t.teacherId === selectedManualTeacherKey
    );
    const chosen = teacherObj?.options.find((o) => o.key === selectedManualChoiceKey);
    if (!chosen) return;
    const targetClass = chosen.className || manualAddTarget.className;
    if (activeMatrix?.[targetClass]?.[manualAddTarget.day]?.[manualAddTarget.slotKey]) {
      setLockNotice(
        `⚠️ ${targetClass} already has a lesson scheduled during ${manualAddTarget.day} (${manualAddTarget.slotName}).`
      );
      return;
    }
    if (isTeacherBusyAt(chosen.teacherId, manualAddTarget.day, manualAddTarget.slotKey)) {
      setLockNotice(
        `⚠️ ${chosen.teacherName} is already teaching another class during ${manualAddTarget.day} (${manualAddTarget.slotName}).`
      );
      return;
    }
    const nextMatrix = cloneMatrix(activeMatrix);
    if (!nextMatrix[targetClass]) nextMatrix[targetClass] = {};
    if (!nextMatrix[targetClass][manualAddTarget.day]) {
      nextMatrix[targetClass][manualAddTarget.day] = {};
    }
    nextMatrix[targetClass][manualAddTarget.day][manualAddTarget.slotKey] = {
      subjectName: chosen.subjectName,
      shortSubject: chosen.shortSubject,
      teacherId: chosen.teacherId,
      teacherName: chosen.teacherName,
      teacherColor: chosen.teacherColor,
      classStream: targetClass,
    };
    commitUpdatedMatrix(nextMatrix);
    setManualAddTarget(null);
    setLockNotice(
      `✅ Added ${chosen.shortSubject} (${chosen.subjectName}) with ${chosen.teacherName} to ${targetClass} — ${manualAddTarget.day} (${manualAddTarget.slotName}).`
    );
  };

  const teacherLegendList = useMemo(() => {
    const seen = new Map<string, { name: string; color: string }>();
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any, idx: number) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      if (extractExactPeriods(r) <= 0) return;
      const tKey = String(r.teacherId || r.teacherName || "").trim();
      if (!tKey || seen.has(tKey)) return;
      seen.set(tKey, {
        name: String(r.teacherName || tKey),
        color:
          uniqueTeacherColorMap[tKey] ||
          r.teacherColor ||
          STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length],
      });
    });
    allocationsList.forEach((a: any, idx: number) => {
      if (!matchesSelectedLevel(a.level, a.classStream || a.class || a.className)) return;
      if (extractExactPeriods(a) <= 0) return;
      const tKey = String(a.teacherId || a.teacherName || "").trim();
      if (!tKey || seen.has(tKey)) return;
      seen.set(tKey, {
        name: String(a.teacherName || tKey),
        color:
          uniqueTeacherColorMap[tKey] ||
          a.teacherColor ||
          STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length],
      });
    });
    return Array.from(seen.entries()).map(([key, val]) => ({
      key,
      name: val.name,
      color: val.color,
    }));
  }, [levelRuleData.subjectRules, allocationsList, uniqueTeacherColorMap, matchesSelectedLevel]);

  const teacherAuditRows = useMemo<TeacherAuditRow[]>(() => {
    const lessonSlots = levelRuleData.periods
      .map((slot, idx) => ({ slot, idx, key: getSlotKey(slot, idx) }))
      .filter(({ slot }) => isStandardLessonSlot(slot));
    const classesByTeacher = new Map<string, Set<string>>();
    const requestedByTeacher = new Map<string, number>();
    const metaByTeacher = new Map<string, { name: string; color: string }>();
    const registerTeacherEntry = (
      rawTeacherId: any,
      rawTeacherName: any,
      rawClass: any,
      weeklyPeriods: number,
      fallbackColor: string
    ) => {
      const tKey = String(rawTeacherId || rawTeacherName || "").trim();
      if (!tKey) return;
      const tName = String(rawTeacherName || tKey).trim();
      if (!metaByTeacher.has(tKey)) {
        metaByTeacher.set(tKey, {
          name: tName,
          color: uniqueTeacherColorMap[tKey] || fallbackColor,
        });
      }
      if (weeklyPeriods > 0) {
        requestedByTeacher.set(tKey, (requestedByTeacher.get(tKey) || 0) + weeklyPeriods);
      }
      const clsDisplay = resolveDisplayClass(String(rawClass || ""));
      if (clsDisplay && levelClasses.includes(clsDisplay)) {
        if (!classesByTeacher.has(tKey)) classesByTeacher.set(tKey, new Set<string>());
        classesByTeacher.get(tKey)!.add(clsDisplay);
      }
    };
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any, idx: number) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      const wk = extractExactPeriods(r);
      registerTeacherEntry(
        r.teacherId,
        r.teacherName,
        r.classStream,
        wk,
        r.teacherColor || STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length]
      );
    });
    allocationsList.forEach((a: any, idx: number) => {
      if (!matchesSelectedLevel(a.level, a.classStream || a.class || a.className)) return;
      const wk = extractExactPeriods(a);
      const tKey = String(a.teacherId || a.teacherName || "").trim();
      const hasRuleForTeacher = tKey && requestedByTeacher.has(tKey);
      registerTeacherEntry(
        a.teacherId,
        a.teacherName,
        a.classStream || a.class || a.className,
        hasRuleForTeacher ? 0 : wk,
        a.teacherColor || STRICT_UNIQUE_COLORS[idx % STRICT_UNIQUE_COLORS.length]
      );
    });
    const scheduledPerDay = new Map<string, Record<string, number>>();
    metaByTeacher.forEach((_, tKey) => {
      const initDays: Record<string, number> = {};
      levelRuleData.workingDays.forEach((d) => (initDays[d] = 0));
      scheduledPerDay.set(tKey, initDays);
    });
    levelClasses.forEach((cls) => {
      levelRuleData.workingDays.forEach((day) => {
        lessonSlots.forEach((ls) => {
          const cell = activeMatrix?.[cls]?.[day]?.[ls.key];
          if (!cell) return;
          const tKey = String(cell.teacherId || cell.teacherName || "").trim();
          if (!tKey) return;
          if (!metaByTeacher.has(tKey)) {
            metaByTeacher.set(tKey, {
              name: String(cell.teacherName || tKey),
              color: cell.teacherColor || "#22c55e",
            });
          }
          if (!scheduledPerDay.has(tKey)) {
            const initDays: Record<string, number> = {};
            levelRuleData.workingDays.forEach((d) => (initDays[d] = 0));
            scheduledPerDay.set(tKey, initDays);
          }
          scheduledPerDay.get(tKey)![day] = (scheduledPerDay.get(tKey)![day] || 0) + 1;
          if (!classesByTeacher.has(tKey)) classesByTeacher.set(tKey, new Set<string>());
          classesByTeacher.get(tKey)!.add(cls);
        });
      });
    });
    return Array.from(metaByTeacher.entries()).map(([tKey, info]) => {
      const dayMap = scheduledPerDay.get(tKey) || {};
      const taughtClasses = Array.from(classesByTeacher.get(tKey) || []);
      const targetClasses = taughtClasses.length > 0 ? taughtClasses : levelClasses;
      let assignedTotal = 0;
      let availableLessonSlotsWeek = 0;
      const dailyBreakdown = levelRuleData.workingDays.map((day) => {
        const count = dayMap[day] || 0;
        assignedTotal += count;
        let openSlotsOnDay = 0;
        lessonSlots.forEach((ls) => {
          const isOpenForAtLeastOneClass = targetClasses.some((cls) => {
            const ev = getSpecialEventForSlot(cls, day, ls.slot, ls.key);
            const blk = isSlotBlocked(cls, day, ls.slot, ls.key);
            return !ev && !blk;
          });
          if (isOpenForAtLeastOneClass) openSlotsOnDay += 1;
        });
        availableLessonSlotsWeek += openSlotsOnDay;
        const freeSlots = Math.max(0, openSlotsOnDay - count);
        return {
          day,
          count,
          availableSlots: openSlotsOnDay,
          freeSlots,
        };
      });
      const requested = requestedByTeacher.get(tKey) ?? assignedTotal;
      const overflowCount = Math.max(0, requested - assignedTotal);
      return {
        teacherKey: tKey,
        teacherName: info.name,
        teacherColor: info.color,
        assignedTotal,
        requestedTotal: requested,
        availableLessonSlotsWeek,
        overflowCount,
        dailyBreakdown,
      };
    });
  }, [
    levelRuleData.periods,
    levelRuleData.workingDays,
    levelRuleData.subjectRules,
    allocationsList,
    levelClasses,
    activeMatrix,
    matchesSelectedLevel,
    uniqueTeacherColorMap,
    resolveDisplayClass,
    getSpecialEventForSlot,
    isSlotBlocked,
  ]);

  const classAuditRows = useMemo<ClassAuditRow[]>(() => {
    const lessonSlots = levelRuleData.periods
      .map((slot, idx) => ({ slot, idx, key: getSlotKey(slot, idx) }))
      .filter(({ slot }) => isStandardLessonSlot(slot));
    const subjectsByClassCanon = new Map<
      string,
      Map<
        string,
        {
          subjectName: string;
          shortSubject: string;
          teacherName: string;
          assignedPeriods: number;
          hasExplicitRule: boolean;
        }
      >
    >();
    const upsertClassSubject = (
      rawClass: any,
      rawSubject: any,
      rawTeacherName: any,
      exactPeriods: number,
      fromSubjectRule: boolean
    ) => {
      const clsDisplay = resolveDisplayClass(String(rawClass || ""));
      const canon = getCanonicalClassKey(clsDisplay);
      if (!canon) return;
      const subjectName = String(rawSubject || "").trim();
      if (!subjectName) return;
      const subNorm = normalizeSubjectKey(subjectName);
      if (!subNorm) return;
      const shortSubject = getUnifiedShortSubject(subjectName);
      const teacherName = String(rawTeacherName || "").trim();
      if (!subjectsByClassCanon.has(canon)) {
        subjectsByClassCanon.set(canon, new Map());
      }
      const subMap = subjectsByClassCanon.get(canon)!;
      const existing = subMap.get(subNorm);
      if (!existing) {
        subMap.set(subNorm, {
          subjectName,
          shortSubject,
          teacherName,
          assignedPeriods: exactPeriods,
          hasExplicitRule: fromSubjectRule,
        });
      } else {
        if (fromSubjectRule && !existing.hasExplicitRule) {
          existing.assignedPeriods = exactPeriods;
          existing.hasExplicitRule = true;
        } else if (fromSubjectRule && existing.hasExplicitRule) {
          existing.assignedPeriods = exactPeriods;
        }
        if (teacherName) {
          existing.teacherName = teacherName;
        }
      }
    };
    Object.values(levelRuleData.subjectRules || {}).forEach((r: any) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      const wk = extractExactPeriods(r);
      upsertClassSubject(r.classStream, r.subjectName || r.subject, r.teacherName, wk, true);
    });
    allocationsList.forEach((a: any) => {
      if (!matchesSelectedLevel(a.level, a.classStream || a.class || a.className)) return;
      const wk = extractExactPeriods(a);
      upsertClassSubject(
        a.classStream || a.class || a.className,
        a.subjectName || a.subject,
        a.teacherName,
        wk,
        false
      );
    });
    return levelClasses.map((clsName) => {
      const canon = getCanonicalClassKey(clsName);
      const subMap = subjectsByClassCanon.get(canon) || new Map();
      const scheduledCountBySubNorm = new Map<string, number>();
      const teacherBySubNorm = new Map<string, string>();
      let scheduledPeriodsWeek = 0;
      let availableLessonSlotsWeek = 0;
      const dailyBreakdown = levelRuleData.workingDays.map((day) => {
        let openSlotsOnDay = 0;
        let scheduledCountOnDay = 0;
        lessonSlots.forEach((ls) => {
          const ev = getSpecialEventForSlot(clsName, day, ls.slot, ls.key);
          const blk = isSlotBlocked(clsName, day, ls.slot, ls.key);
          if (!ev && !blk) {
            openSlotsOnDay += 1;
          }
          const cell = activeMatrix?.[clsName]?.[day]?.[ls.key];
          if (cell) {
            scheduledCountOnDay += 1;
            const cSubNorm = normalizeSubjectKey(cell.subjectName || cell.shortSubject);
            if (cSubNorm) {
              scheduledCountBySubNorm.set(
                cSubNorm,
                (scheduledCountBySubNorm.get(cSubNorm) || 0) + 1
              );
              const cellTeacher = String(cell.teacherName || cell.teacherId || "").trim();
              if (cellTeacher && !teacherBySubNorm.has(cSubNorm)) {
                teacherBySubNorm.set(cSubNorm, cellTeacher);
              }
            }
          }
        });
        scheduledPeriodsWeek += scheduledCountOnDay;
        availableLessonSlotsWeek += openSlotsOnDay;
        const freeSlots = Math.max(0, openSlotsOnDay - scheduledCountOnDay);
        return {
          day,
          assignedCount: 0,
          scheduledCount: scheduledCountOnDay,
          availableSlots: openSlotsOnDay,
          freeSlots,
        };
      });
      const subjectsBreakdown: ClassSubjectPeriodItem[] = Array.from(subMap.entries())
        .map(([subNorm, item]) => ({
          subjectName: item.subjectName,
          shortSubject: item.shortSubject,
          teacherName: item.teacherName || teacherBySubNorm.get(subNorm) || "Unassigned",
          assignedPeriods: item.assignedPeriods,
          scheduledPeriods: scheduledCountBySubNorm.get(subNorm) || 0,
        }))
        .sort(
          (a, b) =>
            b.assignedPeriods - a.assignedPeriods || a.shortSubject.localeCompare(b.shortSubject)
        );
      const assignedPeriodsWeek = subjectsBreakdown.reduce((sum, s) => sum + s.assignedPeriods, 0);
      dailyBreakdown.forEach((d) => {
        d.assignedCount = assignedPeriodsWeek;
      });
      const freeOpenSlotsWeek = Math.max(0, availableLessonSlotsWeek - scheduledPeriodsWeek);
      const excessPeriods = Math.max(0, assignedPeriodsWeek - availableLessonSlotsWeek);
      const unassignedCapacity = Math.max(0, availableLessonSlotsWeek - assignedPeriodsWeek);
      return {
        className: clsName,
        assignedPeriodsWeek,
        scheduledPeriodsWeek,
        availableLessonSlotsWeek,
        freeOpenSlotsWeek,
        excessPeriods,
        unassignedCapacity,
        subjectsBreakdown,
        dailyBreakdown,
      };
    });
  }, [
    levelRuleData.periods,
    levelRuleData.workingDays,
    levelRuleData.subjectRules,
    allocationsList,
    levelClasses,
    activeMatrix,
    matchesSelectedLevel,
    resolveDisplayClass,
    getUnifiedShortSubject,
    getSpecialEventForSlot,
    isSlotBlocked,
  ]);

  const filteredClassAuditRows = useMemo(() => {
    if (selectedAuditClassFilter === "ALL") return classAuditRows;
    return classAuditRows.filter((r) => r.className === selectedAuditClassFilter);
  }, [classAuditRows, selectedAuditClassFilter]);

  const handlePrintA4Landscape = () => {
    if (typeof window === "undefined") return;
    const printWin = window.open("", "_blank", "width=1440,height=940");
    if (!printWin) return;
    const schoolHeaderTitle = schoolNameDisplay
      ? `${schoolNameDisplay} — ${currentLevelTitle} Timetable`
      : `${currentLevelTitle} — Master Timetable`;
    const totalSlotColumns = levelRuleData.workingDays.length * levelRuleData.periods.length;
    const slotColWidthPct = (87 / Math.max(1, totalSlotColumns)).toFixed(2);
    const headerDayCells = levelRuleData.workingDays
      .map(
        (day) =>
          `<th colspan="${levelRuleData.periods.length}" class="day-th day-boundary">${day}</th>`
      )
      .join("");
    const headerSlotCells = levelRuleData.workingDays
      .map(() =>
        levelRuleData.periods
          .map((slot, sIdx) => {
            const isLesson = isStandardLessonSlot(slot);
            const label = getShortSlotHeader(slot, sIdx);
            const isFirstOfDay = sIdx === 0;
            const isLastOfDay = sIdx === levelRuleData.periods.length - 1;
            const boundaryClass = `${isFirstOfDay ? "day-start" : ""} ${
              isLastOfDay ? "day-end" : ""
            }`.trim();
            return `<th title="${slot.name} (${slot.startTime}–${slot.endTime})" class="slot-th ${
              isLesson ? "lesson-hdr" : "nonlesson-hdr"
            } ${boundaryClass}">${label}</th>`;
          })
          .join("")
      )
      .join("");
    const bodyRows = levelClasses
      .map((clsName) => {
        const cellsHtml = levelRuleData.workingDays
          .map((day) =>
            levelRuleData.periods
              .map((slot, sIdx) => {
                const slotKey = getSlotKey(slot, sIdx);
                const isLesson = isStandardLessonSlot(slot);
                const specialEv = getSpecialEventForSlot(clsName, day, slot, slotKey);
                const blocked = isSlotBlocked(clsName, day, slot, slotKey);
                const cell = activeMatrix?.[clsName]?.[day]?.[slotKey] || null;
                const isFirstOfDay = sIdx === 0;
                const isLastOfDay = sIdx === levelRuleData.periods.length - 1;
                const boundaryClass = `${isFirstOfDay ? "day-start" : ""} ${
                  isLastOfDay ? "day-end" : ""
                }`.trim();
                if (specialEv) {
                  const evLabel = String(specialEv.name || specialEv.type || "EVT").trim();
                  return `<td class="cell-td special-td ${boundaryClass}" title="${evLabel}">${evLabel}</td>`;
                }
                if (blocked) {
                  return `<td class="cell-td empty-td ${boundaryClass}">&nbsp;</td>`;
                }
                if (!isLesson) {
                  const lowered = `${slot.type} ${slot.name}`.toLowerCase();
                  const tag = lowered.includes("lunch")
                    ? "LCH"
                    : lowered.includes("break")
                    ? "BRK"
                    : "P0";
                  return `<td class="cell-td nonlesson-td ${boundaryClass}">${tag}</td>`;
                }
                if (!cell) {
                  return `<td class="cell-td empty-td ${boundaryClass}">·</td>`;
                }
                const shortSub = getUnifiedShortSubject(cell.subjectName || cell.shortSubject);
                const bg = cell.teacherColor || "#22c55e";
                const fg = getReadableTextColor(bg);
                return `<td class="cell-td lesson-td ${boundaryClass}" style="background:${bg};color:${fg};" title="${cell.subjectName} — ${cell.teacherName}">${shortSub}</td>`;
              })
              .join("")
          )
          .join("");
        return `<tr>
          <td class="class-td">${clsName}</td>
          ${cellsHtml}
        </tr>`;
      })
      .join("");
    const legendHtml = teacherLegendList
      .map((t) => {
        const fg = getReadableTextColor(t.color);
        return `<span class="legend-chip" style="background:${t.color};color:${fg};">${t.name}</span>`;
      })
      .join("");
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${schoolHeaderTitle} (A4 Landscape)</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 5mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              font-family: Arial, Helvetica, sans-serif;
              margin: 0;
              padding: 0;
              color: #000;
              background: #fff;
            }
            .sheet {
              width: 100%;
            }
            .top-bar {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2.5px solid #000;
              padding-bottom: 4px;
              margin-bottom: 6px;
            }
            .top-bar h1 {
              margin: 0;
              font-size: 13px;
              font-weight: 900;
              text-transform: uppercase;
            }
            .top-bar .meta {
              font-size: 9.5px;
              font-weight: 700;
            }
            table.tt-table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
              text-align: center;
              border: 3px solid #000;
            }
            th.class-th {
              width: 13%;
              border: 2px solid #000;
              border-right: 3px solid #000;
              background: #cbd5e1;
              color: #000;
              font-weight: 900;
              font-size: 9.5px;
              padding: 4px;
            }
            th.day-th {
              border: 2px solid #000;
              border-left: 3px solid #000;
              border-right: 3px solid #000;
              background: #dbeafe;
              color: #000;
              font-weight: 900;
              font-size: 10.5px;
              padding: 4px 2px;
            }
            th.slot-th {
              width: ${slotColWidthPct}%;
              border: 1px solid #000;
              font-weight: 900;
              font-size: 8.5px;
              padding: 3px 1px;
              overflow: hidden;
              text-overflow: clip;
              white-space: nowrap;
            }
            th.lesson-hdr {
              background: #f8fafc;
              color: #000;
            }
            th.nonlesson-hdr {
              background: #fef3c7;
              color: #000;
            }
            th.day-start, td.day-start {
              border-left: 3px solid #000 !important;
            }
            th.day-end, td.day-end {
              border-right: 3px solid #000 !important;
            }
            td.class-td {
              width: 13%;
              border: 1.5px solid #000;
              border-right: 3px solid #000;
              background: #f1f5f9;
              color: #000;
              font-weight: 900;
              font-size: 8.5px;
              padding: 4px 5px;
              text-align: left;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            td.cell-td {
              border: 1px solid #000;
              padding: 4px 1px;
              font-size: 8px;
              font-weight: 900;
              line-height: 1.15;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: clip;
              height: 30px;
            }
            td.nonlesson-td {
              background: #e2e8f0;
              color: #000;
              font-size: 7px;
            }
            td.special-td {
              background: #fde68a;
              color: #000;
              font-size: 7px;
            }
            td.empty-td {
              background: #ffffff;
              color: #64748b;
            }
            .legend-box {
              margin-top: 7px;
              padding-top: 5px;
              border-top: 2px solid #000;
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 4px;
            }
            .legend-title {
              font-size: 8.5px;
              font-weight: 900;
              text-transform: uppercase;
              margin-right: 4px;
            }
            .legend-chip {
              display: inline-block;
              border: 1px solid #000;
              padding: 2px 6px;
              font-size: 8px;
              font-weight: 800;
            }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div class="top-bar">
              <h1>${schoolHeaderTitle} — Option ${activeCandidate?.optionNumber || 1}</h1>
              <div class="meta">${levelClasses.length} Classes &bull; ${levelRuleData.workingDays.length} Days &bull; ${levelRuleData.periods.length} Slots/Day &bull; A4 Landscape</div>
            </div>
            <table class="tt-table">
              <thead>
                <tr>
                  <th rowspan="2" class="class-th">CLASS</th>
                  ${headerDayCells}
                </tr>
                <tr>
                  ${headerSlotCells}
                </tr>
              </thead>
              <tbody>
                ${bodyRows}
              </tbody>
            </table>
            <div class="legend-box">
              <span class="legend-title">Teachers:</span>
              ${legendHtml}
            </div>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 200);
            };
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const selectedTeacherObj = teacherAssignmentsCatalog.find(
    (t) => t.teacherId === selectedManualTeacherKey
  );
  const selectedTeacherAssignedOptions = useMemo(() => {
    if (!selectedTeacherObj) return [];
    if (!manualAddTarget) return selectedTeacherObj.options;
    const forClickedClass = selectedTeacherObj.options.filter(
      (o) => o.className === manualAddTarget.className
    );
    const otherClasses = selectedTeacherObj.options.filter(
      (o) => o.className !== manualAddTarget.className
    );
    return [...forClickedClass, ...otherClasses];
  }, [selectedTeacherObj, manualAddTarget]);

  return (
    <div className="space-y-5 text-slate-900 dark:text-slate-100 pb-16">
      <div className="bg-gradient-to-r from-blue-950 via-indigo-900 to-slate-900 text-white p-6 md:p-7 rounded-3xl border-2 border-indigo-500/40 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-md border border-amber-500/40">
              ⚡ Smart Constraint &amp; Swap Timetable Engine • Cloud Firestore Sync
            </span>
            <h2 className="text-2xl font-black text-white mt-2">
              {schoolNameDisplay ? `${schoolNameDisplay} — ` : ""}
              {currentLevelTitle} Master Timetable
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Honors special day/period rules, blocked/special slots, teacher clash prevention, and swap optimization—with honest unplaced counts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onBackToRules && (
              <button
                type="button"
                onClick={onBackToRules}
                className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs rounded-xl transition uppercase tracking-wider cursor-pointer border border-slate-600"
              >
                ← Rules
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDetailsPanel((v) => !v)}
              className={`px-3.5 py-2.5 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider cursor-pointer border flex items-center gap-1.5 ${
                showDetailsPanel
                  ? "bg-amber-400 text-slate-950 border-amber-200"
                  : "bg-sky-700 hover:bg-sky-600 text-white border-sky-400/60"
              }`}
            >
              <span>📊</span>
              <span>{showDetailsPanel ? "Hide Details" : "Details"}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintA4Landscape}
              className="px-3.5 py-2.5 bg-violet-700 hover:bg-violet-600 text-white font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider cursor-pointer border border-violet-400/60 flex items-center gap-1.5"
            >
              <span>🖨</span>
              <span>Print A4 Landscape</span>
            </button>
            <button
              type="button"
              onClick={handleToggleLock}
              className={`px-3.5 py-2.5 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider cursor-pointer border flex items-center gap-1.5 ${
                isTimetableLocked
                  ? "bg-rose-700 hover:bg-rose-600 text-white border-rose-300"
                  : "bg-slate-800 hover:bg-slate-700 text-amber-200 border-slate-500"
              }`}
            >
              <span>{isTimetableLocked ? "🔒" : "🔓"}</span>
              <span>{isTimetableLocked ? "Locked" : "Lock"}</span>
            </button>
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={isTimetableLocked}
              className={`px-4 py-2.5 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider border flex items-center gap-1.5 ${
                isTimetableLocked
                  ? "bg-slate-700/70 text-slate-400 border-slate-600 cursor-not-allowed"
                  : "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-300/60 cursor-pointer"
              }`}
            >
              <span>🔄</span>
              <span>Regenerate</span>
            </button>
            <button
              type="button"
              onClick={handleConfirmUseTimetable}
              className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider cursor-pointer border-2 border-amber-400"
            >
              ✓ Use Option {activeCandidate?.optionNumber || 1}
            </button>
          </div>
        </div>
        <div className="pt-3 border-t border-indigo-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-indigo-300 uppercase mr-1">
              Active Level:
            </span>
            {activeLevels.map((lvl) => {
              const isSelected = selectedLevel === lvl.key;
              return (
                <button
                  key={lvl.key}
                  type="button"
                  onClick={() => {
                    setMovingLesson(null);
                    setManualAddTarget(null);
                    setSelectedLevel(lvl.key);
                  }}
                  className={`px-4 py-2 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 ${
                    isSelected
                      ? "bg-amber-500 text-white border-amber-400 shadow-md scale-105"
                      : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                  }`}
                >
                  {lvl.title}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-mono text-amber-200">
            {isTimetableLocked ? "🔒 LOCKED" : "🔓 UNLOCKED"} • Batch #{generationBatch} •{" "}
            {levelClasses.length} Classes • {levelRuleData.workingDays.length} Days •{" "}
            {levelRuleData.periods.length} Slots/Day
          </span>
        </div>
      </div>
      {lockNotice && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-400 text-amber-950 dark:text-amber-200 p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
          <span>{lockNotice}</span>
          <div className="flex items-center gap-3">
            {movingLesson && (
              <button
                type="button"
                onClick={() => {
                  setMovingLesson(null);
                  setLockNotice(null);
                }}
                className="px-2.5 py-1 rounded bg-amber-200 dark:bg-amber-900 text-xs font-black cursor-pointer"
              >
                Cancel Move
              </button>
            )}
            <button
              type="button"
              onClick={() => setLockNotice(null)}
              className="text-xs font-black underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {activeCandidate && activeCandidate.unplacedCount > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-400 text-rose-950 dark:text-rose-200 p-4 rounded-2xl text-xs space-y-1.5">
          <div className="font-black">
            ⚠️ {activeCandidate.unplacedCount} period(s) could not be placed without violating rules or exceeding teacher/slot capacity in Option {activeCandidate.optionNumber}:
          </div>
          {activeCandidate.unplacedDetails.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeCandidate.unplacedDetails.map((item, i) => (
                <span
                  key={i}
                  className="px-2.5 py-0.5 rounded-lg bg-rose-200/80 dark:bg-rose-900/80 font-mono text-[11px] font-bold"
                >
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {manualAddTarget && (
        <div className="bg-sky-50 dark:bg-sky-950/70 border-2 border-sky-500 text-slate-900 dark:text-slate-100 p-4 rounded-2xl shadow-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-black">
              ➕ Fill Empty Slot:{" "}
              <span className="text-sky-700 dark:text-sky-300">
                {manualAddTarget.className} — {manualAddTarget.day} ({manualAddTarget.slotName})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setManualAddTarget(null)}
              className="px-3 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-black cursor-pointer"
            >
              ✕ Close
            </button>
          </div>
          {teacherAssignmentsCatalog.length === 0 ? (
            <div className="text-xs font-bold text-rose-600 dark:text-rose-300">
              No teachers or assigned lessons found for this level.
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-black uppercase text-slate-600 dark:text-slate-300">
                  1. Choose Teacher:
                </label>
                <select
                  value={selectedManualTeacherKey}
                  onChange={(e) => handleManualTeacherSelect(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border-2 border-sky-400 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  {teacherAssignmentsCatalog.map((t) => (
                    <option key={t.teacherId} value={t.teacherId}>
                      {t.teacherName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-black uppercase text-slate-600 dark:text-slate-300">
                  2. Assigned Class &amp; Lesson:
                </label>
                {selectedTeacherAssignedOptions.length > 0 ? (
                  <select
                    value={selectedManualChoiceKey}
                    onChange={(e) => setSelectedManualChoiceKey(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border-2 border-sky-400 bg-white dark:bg-slate-900 text-xs font-bold"
                  >
                    {selectedTeacherAssignedOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.className} — {opt.shortSubject} ({opt.subjectName})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-300">
                    This teacher has no assigned classes/lessons yet.
                  </span>
                )}
              </div>
              {selectedTeacherAssignedOptions.length > 0 && (
                <button
                  type="button"
                  onClick={handleConfirmManualAdd}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase cursor-pointer shadow"
                >
                  ✓ Place Into Slot
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {showDetailsPanel && (
        <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl border-2 border-sky-500 shadow-xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-lg font-black text-blue-950 dark:text-amber-300">
                📊 Teacher &amp; Class Period Capacity Audit
              </h3>
              <p className="text-xs opacity-75">
                Shows exact assigned periods per teacher &amp; subject from your rules/allocations compared against available open lesson slots.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDetailsPanel(false)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-black text-xs cursor-pointer"
            >
              ✕ Close
            </button>
          </div>
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-black text-indigo-950 dark:text-sky-300 uppercase tracking-wide">
                🏫 Class Assigned Subjects &amp; Periods vs. Available Periods ({currentLevelTitle})
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-black uppercase opacity-75 mr-1">
                  Focus Class:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedAuditClassFilter("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border ${
                    selectedAuditClassFilter === "ALL"
                      ? "bg-indigo-600 text-white border-indigo-500"
                      : "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  }`}
                >
                  All Classes ({classAuditRows.length})
                </button>
                {classAuditRows.map((row) => (
                  <button
                    key={`filter_${row.className}`}
                    type="button"
                    onClick={() => setSelectedAuditClassFilter(row.className)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border ${
                      selectedAuditClassFilter === row.className
                        ? "bg-amber-500 text-slate-950 border-amber-400"
                        : "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    {row.className}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto border border-slate-300 dark:border-slate-700 rounded-xl">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-indigo-50 dark:bg-slate-800 font-black uppercase text-[10px]">
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700">Class</th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 min-w-[260px]">
                      Assigned Teacher • Subject &amp; Periods / Wk
                    </th>
                    {levelRuleData.workingDays.map((day) => (
                      <th
                        key={day}
                        className="p-2.5 border border-slate-300 dark:border-slate-700 text-center"
                      >
                        {day} (Sched / Open)
                      </th>
                    ))}
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Assigned / Wk
                    </th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Scheduled / Wk
                    </th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Available Open / Wk
                    </th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Free Open Slots
                    </th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Excess Over Available
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClassAuditRows.map((row) => (
                    <tr
                      key={row.className}
                      className="border-t border-slate-200 dark:border-slate-800 align-top"
                    >
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 font-black whitespace-nowrap">
                        {row.className}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700">
                        {row.subjectsBreakdown.length === 0 ? (
                          <span className="text-[11px] opacity-60 italic">
                            No subject periods assigned
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {row.subjectsBreakdown.map((sub) => {
                              const isZeroAssigned = sub.assignedPeriods === 0;
                              const isShort = sub.scheduledPeriods < sub.assignedPeriods;
                              return (
                                <span
                                  key={`${row.className}_${sub.shortSubject}_${sub.subjectName}`}
                                  title={`Teacher: ${sub.teacherName} — Subject: ${sub.subjectName} — Assigned: ${sub.assignedPeriods}/wk, Placed: ${sub.scheduledPeriods}/wk`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono ${
                                    isZeroAssigned
                                      ? "bg-slate-100/80 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                                      : isShort
                                      ? "bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-950 dark:text-amber-200"
                                      : "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                                  }`}
                                >
                                  <span className="font-bold text-slate-700 dark:text-slate-300">
                                    {sub.teacherName}
                                  </span>
                                  <span className="opacity-60">•</span>
                                  <span className="font-black">{sub.shortSubject}:</span>
                                  <span
                                    className={`font-black ${
                                      isZeroAssigned
                                        ? "text-slate-500 dark:text-slate-400"
                                        : "text-indigo-700 dark:text-indigo-300"
                                    }`}
                                  >
                                    {sub.assignedPeriods}
                                  </span>
                                  {sub.scheduledPeriods !== sub.assignedPeriods && (
                                    <span className="text-[10px] opacity-80">
                                      ({sub.scheduledPeriods} placed)
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      {row.dailyBreakdown.map((d) => (
                        <td
                          key={`${row.className}_${d.day}`}
                          className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono"
                        >
                          <span className="font-black">{d.scheduledCount}</span>{" "}
                          <span className="text-[10px] opacity-75">
                            / {d.availableSlots} open ({d.freeSlots} free)
                          </span>
                        </td>
                      ))}
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono font-black text-indigo-700 dark:text-indigo-300">
                        {row.assignedPeriodsWeek}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono font-black text-emerald-700 dark:text-emerald-400">
                        {row.scheduledPeriodsWeek}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold text-sky-700 dark:text-sky-400">
                        {row.availableLessonSlotsWeek}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold">
                        {row.freeOpenSlotsWeek}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono">
                        {row.excessPeriods > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 font-black">
                            +{row.excessPeriods} over open slots
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">0 (Fits)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-black text-indigo-950 dark:text-amber-300 uppercase tracking-wide">
              👨‍🏫 Teacher Periods, Free Slots &amp; Available Lesson Capacity
            </h4>
            <div className="overflow-x-auto border border-slate-300 dark:border-slate-700 rounded-xl">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 font-black uppercase text-[10px]">
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700">Teacher</th>
                    {levelRuleData.workingDays.map((day) => (
                      <th
                        key={day}
                        className="p-2.5 border border-slate-300 dark:border-slate-700 text-center"
                      >
                        {day}
                      </th>
                    ))}
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Assigned / Req
                    </th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Open Lesson Slots / Wk
                    </th>
                    <th className="p-2.5 border border-slate-300 dark:border-slate-700 text-center">
                      Cannot Fit / Overflow
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {teacherAuditRows.map((row) => (
                    <tr
                      key={row.teacherKey}
                      className="border-t border-slate-200 dark:border-slate-800"
                    >
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 font-black whitespace-nowrap">
                        <span
                          style={{
                            backgroundColor: row.teacherColor,
                            color: getReadableTextColor(row.teacherColor),
                          }}
                          className="inline-block px-2 py-0.5 mr-2 border border-black text-[10px] rounded-none"
                        >
                          ■
                        </span>
                        {row.teacherName}
                      </td>
                      {row.dailyBreakdown.map((d) => (
                        <td
                          key={`${row.teacherKey}_${d.day}`}
                          className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono"
                        >
                          <span className="font-black">{d.count}</span>{" "}
                          <span className="text-[10px] opacity-75">
                            ({d.freeSlots} free / {d.availableSlots} open)
                          </span>
                        </td>
                      ))}
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono font-black text-emerald-700 dark:text-emerald-400">
                        {row.assignedTotal} / {row.requestedTotal}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold text-sky-700 dark:text-sky-400">
                        {row.availableLessonSlotsWeek}
                      </td>
                      <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-center font-mono">
                        {row.overflowCount > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 font-black">
                            {row.overflowCount} cannot fit
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-800 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase text-slate-600 dark:text-slate-300 mr-1">
            Choose Timetable Option ({candidates.length}):
          </span>
          {candidates.map((cand, idx) => {
            const isChosen = idx === selectedOptionIdx;
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => {
                  setMovingLesson(null);
                  setManualAddTarget(null);
                  setSelectedOptionIdx(idx);
                }}
                className={`px-4 py-2 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 flex items-center gap-2 ${
                  isChosen
                    ? "bg-blue-900 text-amber-300 border-amber-400 shadow-md scale-[1.03]"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-blue-500"
                }`}
              >
                <span>Timetable {cand.optionNumber}</span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                    cand.unplacedCount === 0
                      ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {cand.unplacedCount} LEFT
                </span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
          Fit Score: {activeCandidate?.score ?? 0}
        </span>
      </div>
      {teacherLegendList.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-3.5 border-2 border-black rounded-none flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300 mr-1">
            Teacher Colors:
          </span>
          {teacherLegendList.map((t) => (
            <span
              key={t.key}
              style={{
                backgroundColor: t.color,
                color: getReadableTextColor(t.color),
              }}
              className="px-2.5 py-1 text-[11px] font-black border border-black rounded-none"
            >
              {t.name}
            </span>
          ))}
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 p-4 md:p-6 border-2 border-black shadow-2xl space-y-3 rounded-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-blue-950 dark:text-amber-300">
            📊 {currentLevelTitle} Master Matrix — Timetable {activeCandidate?.optionNumber || 1}
          </h3>
          <span className="text-[10px] font-mono opacity-80">
            Click lesson to move • Double-click empty slot to choose Teacher → Class &amp; Lesson • Bold day boundaries
          </span>
        </div>
        {levelClasses.length === 0 ? (
          <div className="p-8 border-2 border-black rounded-none text-center text-xs font-bold">
            No registered classes found for {currentLevelTitle}. Add or register classes for this level in Rules/Settings.
          </div>
        ) : (
          <div className="overflow-x-auto border-[3px] border-black rounded-none">
            <table className="w-full border-collapse text-center rounded-none">
              <thead>
                <tr className="bg-slate-200 dark:bg-slate-800 text-black dark:text-white text-[11px] font-black">
                  <th
                    rowSpan={2}
                    className="p-2 border-2 border-r-[3px] border-black bg-slate-300 dark:bg-slate-800 min-w-[115px] sticky left-0 z-10 rounded-none"
                  >
                    CLASS
                  </th>
                  {levelRuleData.workingDays.map((day) => (
                    <th
                      key={day}
                      colSpan={levelRuleData.periods.length}
                      className="p-1.5 border-2 border-l-[3px] border-r-[3px] border-black bg-sky-100 dark:bg-sky-950/60 tracking-wide rounded-none"
                    >
                      {day}
                    </th>
                  ))}
                </tr>
                <tr className="bg-slate-100 dark:bg-slate-900 text-black dark:text-slate-100 text-[10px] font-black">
                  {levelRuleData.workingDays.map((day) =>
                    levelRuleData.periods.map((slot, sIdx) => {
                      const isLesson = isStandardLessonSlot(slot);
                      const isFirstOfDay = sIdx === 0;
                      const isLastOfDay = sIdx === levelRuleData.periods.length - 1;
                      return (
                        <th
                          key={`${day}_${getSlotKey(slot, sIdx)}`}
                          title={`${slot.name} (${slot.startTime}–${slot.endTime})`}
                          className={`p-1 border border-black min-w-[48px] rounded-none ${
                            isFirstOfDay ? "border-l-[3px] border-l-black" : ""
                          } ${isLastOfDay ? "border-r-[3px] border-r-black" : ""} ${
                            !isLesson
                              ? "bg-amber-100 dark:bg-amber-950/50 text-black dark:text-amber-200"
                              : ""
                          }`}
                        >
                          {getShortSlotHeader(slot, sIdx)}
                        </th>
                      );
                    })
                  )}
                </tr>
              </thead>
              <tbody>
                {levelClasses.map((clsName) => (
                  <tr key={clsName} className="h-12">
                    <td className="p-2 border border-r-[3px] border-black bg-slate-200 dark:bg-slate-800 font-black text-xs text-black dark:text-white sticky left-0 z-10 whitespace-nowrap rounded-none">
                      {clsName}
                    </td>
                    {levelRuleData.workingDays.map((day) =>
                      levelRuleData.periods.map((slot, sIdx) => {
                        const slotKey = getSlotKey(slot, sIdx);
                        const isLesson = isStandardLessonSlot(slot);
                        const specialEv = getSpecialEventForSlot(clsName, day, slot, slotKey);
                        const blocked = isSlotBlocked(clsName, day, slot, slotKey);
                        const cell = activeMatrix?.[clsName]?.[day]?.[slotKey] || null;
                        const isFirstOfDay = sIdx === 0;
                        const isLastOfDay = sIdx === levelRuleData.periods.length - 1;
                        const dayBorderClass = `${
                          isFirstOfDay ? "border-l-[3px] border-l-black" : ""
                        } ${isLastOfDay ? "border-r-[3px] border-r-black" : ""}`;
                        if (specialEv) {
                          const eventLabel = (specialEv.name || specialEv.type || "EVENT").trim();
                          return (
                            <td
                              key={`${clsName}_${day}_${slotKey}`}
                              title={`${eventLabel} (${day}, ${slot.name})`}
                              className={`p-1 border border-black ${dayBorderClass} bg-amber-200/90 dark:bg-amber-900/60 text-black dark:text-amber-100 font-black text-[9px] leading-tight max-w-[76px] truncate rounded-none`}
                            >
                              {eventLabel}
                            </td>
                          );
                        }
                        if (blocked) {
                          return (
                            <td
                              key={`${clsName}_${day}_${slotKey}`}
                              title={
                                blocked.reason
                                  ? `Empty (${blocked.reason})`
                                  : `Empty slot — ${clsName}, ${day}, ${slot.name}`
                              }
                              className={`p-1 border border-black ${dayBorderClass} bg-white dark:bg-slate-950 text-transparent text-[10px] select-none rounded-none`}
                            >
                              &nbsp;
                            </td>
                          );
                        }
                        if (!isLesson) {
                          const lowered = `${slot.type} ${slot.name}`.toLowerCase();
                          const tag = lowered.includes("lunch")
                            ? "LCH"
                            : lowered.includes("break")
                            ? "BRK"
                            : "P0";
                          return (
                            <td
                              key={`${clsName}_${day}_${slotKey}`}
                              title={`${slot.name} (${slot.startTime}–${slot.endTime})`}
                              className={`p-1 border border-black ${dayBorderClass} bg-slate-200 dark:bg-slate-800 text-black dark:text-slate-200 font-black text-[9px] leading-tight rounded-none`}
                            >
                              {tag}
                            </td>
                          );
                        }
                        if (!cell) {
                          const isDropTargetForMove =
                            movingLesson && movingLesson.className === clsName;
                          const isSelectedForManual =
                            manualAddTarget &&
                            manualAddTarget.className === clsName &&
                            manualAddTarget.day === day &&
                            manualAddTarget.slotKey === slotKey;
                          return (
                            <td
                              key={`${clsName}_${day}_${slotKey}`}
                              onClick={() =>
                                handleEmptyLessonSlotClick(clsName, day, slot, slotKey)
                              }
                              onDoubleClick={() =>
                                handleEmptyLessonSlotDoubleClick(clsName, day, slot, slotKey)
                              }
                              title={
                                isDropTargetForMove
                                  ? `Click to drop ${getUnifiedShortSubject(
                                      movingLesson.cell.subjectName || movingLesson.cell.shortSubject
                                    )} here (${clsName}, ${day}, ${slot.name})`
                                  : `Double-click to choose Teacher & Lesson — ${clsName}, ${day}, ${slot.name}`
                              }
                              className={`p-1 border border-black ${dayBorderClass} text-[10px] cursor-pointer transition select-none rounded-none ${
                                isSelectedForManual
                                  ? "bg-sky-200 dark:bg-sky-900 text-sky-950 dark:text-sky-100 font-black"
                                  : isDropTargetForMove
                                  ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-white dark:bg-slate-950 text-slate-400 dark:text-slate-600 hover:bg-sky-50 dark:hover:bg-slate-900"
                              }`}
                            >
                              {isDropTargetForMove ? "+" : "·"}
                            </td>
                          );
                        }
                        const displayShort = getUnifiedShortSubject(
                          cell.subjectName || cell.shortSubject
                        );
                        const bgColor = cell.teacherColor || "#22c55e";
                        const textColor = getReadableTextColor(bgColor);
                        const isPickedUp =
                          movingLesson &&
                          movingLesson.className === clsName &&
                          movingLesson.day === day &&
                          movingLesson.slotKey === slotKey;
                        return (
                          <td
                            key={`${clsName}_${day}_${slotKey}`}
                            onClick={() =>
                              handleScheduledCellClick(clsName, day, slotKey, cell)
                            }
                            style={{
                              backgroundColor: bgColor,
                              color: textColor,
                            }}
                            title={`${cell.subjectName} (${displayShort}) — ${cell.teacherName} [${clsName}, ${day}, ${slot.name}] • Click to move`}
                            className={`p-1 border border-black ${dayBorderClass} font-black text-[10px] leading-tight transition select-none cursor-pointer rounded-none ${
                              isPickedUp ? "ring-2 ring-inset ring-black scale-95" : ""
                            }`}
                          >
                            <div className="tracking-tight">{displayShort}</div>
                          </td>
                        );
                      })
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}