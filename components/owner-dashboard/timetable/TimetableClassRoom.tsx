"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase"; // <-- Adjust path to match your Firebase config file

interface TimetableClassroomRoomProps {
  config?: any;
  onChange?: (updated: any) => void;
  selectedLevel?: string;
  onBackToGenerator?: () => void;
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
    if (/^Period\s+0$/i.test((slot?.name || "").trim()) || slot?.type === "assembly") {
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

export default function TimetableClassroomRoom({
  config,
  selectedLevel: propSelectedLevel,
  onBackToGenerator,
}: TimetableClassroomRoomProps) {
  const params = useParams();
  const schoolId = ((params?.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [activeLevels, setActiveLevels] = useState<{ key: string; title: string }[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>(propSelectedLevel || "primary");
  const [selectedClassName, setSelectedClassName] = useState<string>("ALL");
  const [allocationsList, setAllocationsList] = useState<any[]>([]);
  const [registeredClassesList, setRegisteredClassesList] = useState<any[]>([]);
  const [savedStorageSnapshot, setSavedStorageSnapshot] = useState<any>(null);
  const [lockSnapshot, setLockSnapshot] = useState<any>(null);
  const [schoolNameDisplay, setSchoolNameDisplay] = useState<string>("");
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [showPeriodTimes, setShowPeriodTimes] = useState<boolean>(true);
  const [printError, setPrintError] = useState<string | null>(null);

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
        } catch {}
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
          } catch {}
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
          } catch {}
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
      (err) => console.error("Firestore general listener error in TimetableClassroomRoom:", err)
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
  }, [schoolId, config, refreshTick, applyLevelsMap]);

  // Load saved level timetable/rules from localStorage + Firestore when selectedLevel or refreshTick changes
  useEffect(() => {
    const curId = schoolIdRef.current;
    let foundRules: any = null;
    let foundLock: any = null;

    if (typeof window !== "undefined") {
      const ruleKeys = [
        `timetable_rules_saved_${curId}_${selectedLevel}`,
        `timetable_rules_${selectedLevel}`,
      ];
      for (const rk of ruleKeys) {
        const raw = localStorage.getItem(rk);
        if (raw) {
          try {
            foundRules = JSON.parse(raw);
            break;
          } catch {}
        }
      }
      const lockKeys = [`timetable_lock_state_${curId}_${selectedLevel}`];
      for (const lk of lockKeys) {
        const raw = localStorage.getItem(lk);
        if (raw) {
          try {
            foundLock = JSON.parse(raw);
            break;
          } catch {}
        }
      }
    }

    setSavedStorageSnapshot(foundRules);
    setLockSnapshot(foundLock);

    let cancelled = false;
    const fetchFirestoreLevelRules = async () => {
      try {
        const docSnap = await getDoc(
          doc(db, "schools", curId, "settings", `timetable_rules_${selectedLevel}`)
        );
        if (cancelled || !docSnap.exists()) return;
        const data = docSnap.data();
        const mergedSnap = {
          ...(foundRules || {}),
          ...(data.currentSnapshot || {}),
          ...(typeof data.lockedTimetable === "boolean"
            ? { lockedTimetable: data.lockedTimetable }
            : {}),
          ...(data.lockedMatrix ? { lockedMatrix: data.lockedMatrix } : {}),
          ...(data.generatedTimetable ? { generatedTimetable: data.generatedTimetable } : {}),
          ...(typeof data.lockedOptionNumber === "number"
            ? { lockedOptionNumber: data.lockedOptionNumber }
            : {}),
          ...(typeof data.generatedOptionNumber === "number"
            ? { generatedOptionNumber: data.generatedOptionNumber }
            : {}),
        };
        setSavedStorageSnapshot(mergedSnap);
        setLockSnapshot({
          ...(foundLock || {}),
          lockedTimetable:
            typeof data.lockedTimetable === "boolean"
              ? data.lockedTimetable
              : foundLock?.lockedTimetable,
          lockedMatrix: data.lockedMatrix ?? foundLock?.lockedMatrix ?? null,
          lockedOptionNumber:
            data.lockedOptionNumber ??
            data.generatedOptionNumber ??
            foundLock?.lockedOptionNumber,
        });
        if (typeof window !== "undefined") {
          localStorage.setItem(
            `timetable_rules_saved_${curId}_${selectedLevel}`,
            JSON.stringify(mergedSnap)
          );
        }
      } catch (err) {
        console.error("Failed to fetch classroom timetable from Firestore:", err);
      }
    };

    fetchFirestoreLevelRules();
    return () => {
      cancelled = true;
    };
  }, [selectedLevel, schoolId, refreshTick]);

  useEffect(() => {
    if (propSelectedLevel) {
      setSelectedLevel(propSelectedLevel);
    }
  }, [propSelectedLevel]);

  const levelData = useMemo(() => {
    const cfgLevel = (config?.levelConfigs || {})[selectedLevel] || {};
    const snap = savedStorageSnapshot || {};
    const lockRec = lockSnapshot || {};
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
    const subjectRules: Record<string, any> =
      cfgLevel.subjectRules && Object.keys(cfgLevel.subjectRules).length > 0
        ? cfgLevel.subjectRules
        : config?.subjectRules && Object.keys(config.subjectRules).length > 0
        ? config.subjectRules
        : snap.subjectRules || {};
    const teacherColors: Record<string, string> = {
      ...(snap.teacherColors || {}),
      ...(config?.teacherColors || {}),
      ...(cfgLevel.teacherColors || {}),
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
    const matrix: Record<string, Record<string, Record<string, ScheduledCell | null>>> =
      (lockRec.lockedTimetable && lockRec.lockedMatrix) ||
      cfgLevel.generatedTimetable ||
      snap.generatedTimetable ||
      snap.lockedMatrix ||
      config?.generatedTimetable ||
      {};
    return {
      workingDays,
      periods,
      specialEvents,
      blockedSlots,
      subjectRules,
      teacherColors,
      registeredLevelClasses: registeredLevelClasses.filter(Boolean),
      matrix,
      isLocked: Boolean(
        lockRec.lockedTimetable ?? snap.lockedTimetable ?? cfgLevel.lockedTimetable
      ),
      optionNumber: Number(
        lockRec.lockedOptionNumber ??
          cfgLevel.generatedOptionNumber ??
          snap.generatedOptionNumber ??
          snap.lockedOptionNumber ??
          1
      ),
    };
  }, [config, selectedLevel, savedStorageSnapshot, lockSnapshot]);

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
    Object.keys(levelData.matrix || {}).forEach((clsKey) => {
      if (matchesSelectedLevel(selectedLevel, clsKey)) pushUnique(clsKey);
    });
    levelData.registeredLevelClasses.forEach((cls) => {
      if (matchesSelectedLevel(selectedLevel, cls)) pushUnique(cls);
    });
    registeredClassesList.forEach((item: any) => {
      const label =
        typeof item === "string" ? item : item?.name || item?.className || item?.class || "";
      const lvl = typeof item === "object" ? item?.level : undefined;
      if (matchesSelectedLevel(lvl, label)) pushUnique(label);
    });
    Object.values(levelData.subjectRules || {}).forEach((r: any) => {
      if (!matchesSelectedLevel(r.level, r.classStream)) return;
      if (Number(r.weeklyPeriods ?? 4) > 0) pushUnique(r.classStream);
    });
    allocationsList.forEach((a: any) => {
      const label = a?.classStream || a?.class || a?.className || "";
      if (!matchesSelectedLevel(a.level, label)) return;
      if (Number(a.weeklyPeriods ?? 4) > 0) pushUnique(label);
    });
    return Array.from(byCanonical.values()).sort((a, b) => {
      const numA = parseInt((a.match(/\d+/) || ["0"])[0], 10);
      const numB = parseInt((b.match(/\d+/) || ["0"])[0], 10);
      if (numA && numB && numA !== numB) return numA - numB;
      if (numA && !numB) return -1;
      if (!numA && numB) return 1;
      return a.localeCompare(b);
    });
  }, [
    levelData.matrix,
    levelData.registeredLevelClasses,
    levelData.subjectRules,
    registeredClassesList,
    allocationsList,
    matchesSelectedLevel,
    selectedLevel,
  ]);

  useEffect(() => {
    if (selectedClassName !== "ALL" && !levelClasses.includes(selectedClassName)) {
      setSelectedClassName("ALL");
    }
  }, [levelClasses, selectedClassName]);

  const getMatrixRowForClass = useCallback(
    (className: string) => {
      if (levelData.matrix?.[className]) return levelData.matrix[className];
      const targetCanon = getCanonicalClassKey(className);
      const matchedKey = Object.keys(levelData.matrix || {}).find(
        (k) => getCanonicalClassKey(k) === targetCanon
      );
      return matchedKey ? levelData.matrix[matchedKey] : {};
    },
    [levelData.matrix]
  );

  const uniqueTeacherColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    const usedColors = new Set<string>();
    const entries: { key: string; preferredColor?: string }[] = [];
    const seen = new Set<string>();
    Object.values(levelData.subjectRules || {}).forEach((r: any) => {
      const tKey = String(r.teacherId || r.teacherName || "").trim();
      if (!tKey || seen.has(tKey)) return;
      seen.add(tKey);
      entries.push({
        key: tKey,
        preferredColor:
          r.teacherColor ||
          levelData.teacherColors?.[tKey] ||
          levelData.teacherColors?.[String(r.teacherName || "").trim()],
      });
    });
    allocationsList.forEach((a: any) => {
      const tKey = String(a.teacherId || a.teacherName || "").trim();
      if (!tKey || seen.has(tKey)) return;
      seen.add(tKey);
      entries.push({
        key: tKey,
        preferredColor:
          a.teacherColor ||
          levelData.teacherColors?.[tKey] ||
          levelData.teacherColors?.[String(a.teacherName || "").trim()],
      });
    });
    levelClasses.forEach((cls) => {
      const row = getMatrixRowForClass(cls);
      levelData.workingDays.forEach((day) => {
        levelData.periods.forEach((slot, sIdx) => {
          const cell = row?.[day]?.[getSlotKey(slot, sIdx)];
          if (!cell) return;
          const tKey = String(cell.teacherId || cell.teacherName || "").trim();
          if (!tKey || seen.has(tKey)) return;
          seen.add(tKey);
          entries.push({
            key: tKey,
            preferredColor: cell.teacherColor || levelData.teacherColors?.[tKey],
          });
        });
      });
    });
    entries.forEach(({ key, preferredColor }, idx) => {
      const cleanPref = (preferredColor || "").trim();
      if (cleanPref && !usedColors.has(cleanPref.toLowerCase())) {
        usedColors.add(cleanPref.toLowerCase());
        map[key] = cleanPref;
      } else {
        let assigned = "";
        for (let i = 0; i < STRICT_UNIQUE_COLORS.length; i++) {
          const cand = STRICT_UNIQUE_COLORS[(idx + i) % STRICT_UNIQUE_COLORS.length];
          if (!usedColors.has(cand.toLowerCase())) {
            usedColors.add(cand.toLowerCase());
            assigned = cand;
            break;
          }
        }
        map[key] = assigned || `hsl(${(idx * 59) % 360}, 78%, 55%)`;
      }
    });
    return map;
  }, [
    levelData.subjectRules,
    levelData.teacherColors,
    levelData.workingDays,
    levelData.periods,
    allocationsList,
    levelClasses,
    getMatrixRowForClass,
  ]);

  const getSpecialEventForSlot = useCallback(
    (className: string, day: string, slot: PeriodSlot, slotKey: string) => {
      const targetCanon = getCanonicalClassKey(className);
      for (const ev of levelData.specialEvents || []) {
        const evDays =
          ev.dayMode === "all"
            ? levelData.workingDays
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
    [levelData.specialEvents, levelData.workingDays]
  );

  const isSlotBlocked = useCallback(
    (className: string, day: string, slot: PeriodSlot, slotKey: string) => {
      const targetCanon = getCanonicalClassKey(className);
      for (const b of levelData.blockedSlots || []) {
        const bDays =
          b.dayMode === "all"
            ? levelData.workingDays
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
    [levelData.blockedSlots, levelData.workingDays]
  );

  const classesToRender = useMemo(() => {
    if (selectedClassName === "ALL") return levelClasses;
    return levelClasses.filter((c) => c === selectedClassName);
  }, [levelClasses, selectedClassName]);

  const currentLevelTitle =
    LEVEL_METADATA.find((l) => l.key === selectedLevel)?.title || selectedLevel;

  const handlePrintClassrooms = (targetClasses: string[]) => {
    setPrintError(null);
    if (typeof window === "undefined") return;
    if (!Array.isArray(targetClasses) || targetClasses.length === 0) {
      setPrintError("No classroom timetable available to print for this selection.");
      return;
    }
    try {
      const printWin = window.open("", "_blank", "width=1440,height=960");
      if (!printWin) {
        setPrintError(
          "Pop-up blocked by browser. Please allow pop-ups for this site and click Print again."
        );
        return;
      }
      const schoolLabel = schoolNameDisplay || "School";
      const pagesHtml = targetClasses
        .map((clsName, pageIdx) => {
          const row = getMatrixRowForClass(clsName);
          const headerCells = levelData.periods
            .map((slot, sIdx) => {
              const code = escapeHtml(getShortSlotHeader(slot, sIdx));
              const timeRange =
                showPeriodTimes && slot.startTime && slot.endTime
                  ? `<div class="slot-time">${escapeHtml(slot.startTime)}–${escapeHtml(
                      slot.endTime
                    )}</div>`
                  : "";
              return `<th class="slot-th ${
                isStandardLessonSlot(slot) ? "lesson-th" : "nonlesson-th"
              }"><div class="slot-code">${code}</div>${timeRange}</th>`;
            })
            .join("");
          const dayRowsHtml = levelData.workingDays
            .map((day) => {
              const dayCells = levelData.periods
                .map((slot, sIdx) => {
                  const slotKey = getSlotKey(slot, sIdx);
                  const isLesson = isStandardLessonSlot(slot);
                  const ev = getSpecialEventForSlot(clsName, day, slot, slotKey);
                  const blk = isSlotBlocked(clsName, day, slot, slotKey);
                  const cell = row?.[day]?.[slotKey] || null;
                  if (ev) {
                    const evLabel = escapeHtml(
                      String(ev.name || ev.type || "EVENT").trim()
                    );
                    return `<td class="cell-td special-td">${evLabel}</td>`;
                  }
                  if (blk) {
                    return `<td class="cell-td empty-td">&nbsp;</td>`;
                  }
                  if (!isLesson) {
                    const lowered = `${slot.type || ""} ${slot.name || ""}`.toLowerCase();
                    const tag = lowered.includes("lunch")
                      ? "LUNCH"
                      : lowered.includes("break")
                      ? "BREAK"
                      : "P0";
                    return `<td class="cell-td nonlesson-td">${tag}</td>`;
                  }
                  if (!cell) {
                    return `<td class="cell-td empty-td">—</td>`;
                  }
                  const shortSub = escapeHtml(
                    toShortSubjectForm(cell.subjectName || cell.shortSubject || "")
                  );
                  const tKey = String(cell.teacherId || cell.teacherName || "").trim();
                  const bg =
                    cell.teacherColor || uniqueTeacherColorMap[tKey] || "#22c55e";
                  const fg = getReadableTextColor(bg);
                  const safeBg = escapeHtml(bg);
                  const safeFg = escapeHtml(fg);
                  const safeTeacher = escapeHtml(cell.teacherName || "");
                  return `<td class="cell-td lesson-td" style="background:${safeBg};color:${safeFg};">
                    <div class="sub-code">${shortSub}</div>
                    <div class="t-name">${safeTeacher}</div>
                  </td>`;
                })
                .join("");
              return `<tr>
                <td class="day-td">${escapeHtml(day)}</td>
                ${dayCells}
              </tr>`;
            })
            .join("");
          const pageBreakClass =
            pageIdx < targetClasses.length - 1 ? "page-break" : "";
          return `
            <section class="class-page ${pageBreakClass}">
              <div class="sheet-frame">
                <div class="banner">
                  <div class="school-line">${escapeHtml(schoolLabel)} &bull; ${escapeHtml(
            currentLevelTitle
          )}</div>
                  <div class="room-title">${escapeHtml(clsName)} — CLASSROOM TIMETABLE</div>
                </div>
                <div class="table-wrap">
                  <table class="room-table">
                    <thead>
                      <tr>
                        <th class="day-th">DAY</th>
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
          `;
        })
        .join("");
      const docHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(schoolLabel)} — Classroom Timetables</title>
    <style>
      @page {
        size: A4 landscape;
        margin: 10mm;
      }
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        font-family: Arial, Helvetica, sans-serif;
        color: #000;
        background: #fff;
      }
      .class-page {
        width: 100%;
        height: 189mm;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        padding: 8mm;
        background: #ffffff;
      }
      .sheet-frame {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: 8mm 10mm;
        border: 7px solid #1e1b4b;
        outline: 2.5px solid #b45309;
        outline-offset: -11px;
        border-radius: 6px;
        background: #ffffff;
      }
      .page-break {
        break-after: page;
        page-break-after: always;
      }
      .banner {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 4px solid #1e1b4b;
        padding-bottom: 6px;
        margin-bottom: 8px;
        flex-shrink: 0;
      }
      .school-line {
        font-size: 13px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: #1e1b4b;
      }
      .room-title {
        font-size: 20px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.6px;
        color: #0f172a;
      }
      .table-wrap {
        width: 100%;
        flex: 0 1 auto;
      }
      table.room-table {
        width: 100%;
        height: 122mm;
        border-collapse: collapse;
        table-layout: fixed;
        border: 4px solid #1e1b4b;
        text-align: center;
      }
      th.day-th {
        width: 12%;
        border: 2.5px solid #1e293b;
        border-right: 4px solid #1e1b4b;
        background: #94a3b8;
        color: #0f172a;
        font-size: 13px;
        font-weight: 900;
        padding: 6px 5px;
      }
      th.slot-th {
        border: 2.5px solid #1e293b;
        padding: 5px 2px;
        font-weight: 900;
      }
      th.lesson-th {
        background: #93c5fd;
        color: #0f172a;
      }
      th.nonlesson-th {
        background: #fcd34d;
        color: #0f172a;
      }
      .slot-code {
        font-size: 13px;
        font-weight: 900;
        line-height: 1.1;
      }
      .slot-time {
        font-size: 8.5px;
        font-weight: 800;
        margin-top: 2px;
        line-height: 1.1;
      }
      td.day-td {
        width: 12%;
        border: 2.5px solid #1e293b;
        border-right: 4px solid #1e1b4b;
        background: #cbd5e1;
        color: #0f172a;
        font-weight: 900;
        font-size: 13px;
        padding: 6px 7px;
        text-align: left;
        text-transform: uppercase;
      }
      td.cell-td {
        border: 2.5px solid #1e293b;
        padding: 4px 2px;
        vertical-align: middle;
      }
      .sub-code {
        font-size: 16px;
        font-weight: 900;
        line-height: 1.15;
        letter-spacing: 0.3px;
      }
      .t-name {
        font-size: 9.5px;
        font-weight: 800;
        line-height: 1.15;
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      td.nonlesson-td {
        background: #cbd5e1;
        color: #0f172a;
        font-size: 10.5px;
        font-weight: 900;
        letter-spacing: 0.4px;
      }
      td.special-td {
        background: #fbbf24;
        color: #0f172a;
        font-size: 10.5px;
        font-weight: 900;
      }
      td.empty-td {
        background: #f8fafc;
        color: #64748b;
        font-size: 13px;
        font-weight: 800;
      }
      .bottom-space {
        margin-top: 10px;
        padding-top: 4px;
        display: flex;
        justify-content: flex-end;
        align-items: center;
      }
      .mab-footer {
        font-size: 14px;
        font-weight: 900;
        letter-spacing: 0.6px;
        color: #1e1b4b;
        white-space: nowrap;
      }
    </style>
  </head>
  <body>
    ${pagesHtml}
    <script>
      (function () {
        var printed = false;
        var closed = false;
        function returnToSystem() {
          if (closed) return;
          closed = true;
          try {
            if (window.opener && !window.opener.closed) {
              window.opener.focus();
            }
          } catch (err) {}
          try {
            window.close();
          } catch (err) {}
        }
        function triggerPrint() {
          if (printed) return;
          printed = true;
          try {
            window.focus();
            window.print();
          } catch (err) {
            returnToSystem();
          }
        }
        window.addEventListener("afterprint", function () {
          setTimeout(returnToSystem, 80);
        });
        window.addEventListener("load", function () {
          setTimeout(triggerPrint, 250);
        });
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
      setPrintError("Could not open the print window cleanly. Please try again.");
    }
  };

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100 pb-16">
      {/* TOP CLASSROOM TIMETABLE BANNER */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-6 md:p-7 rounded-3xl border-2 border-indigo-500/40 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-md border border-amber-500/40">
              🏫 Classroom Wall Timetables • Cloud Firestore Sync
            </span>
            <h2 className="text-2xl font-black text-white mt-2">
              {schoolNameDisplay ? `${schoolNameDisplay} — ` : ""}
              {currentLevelTitle} Classroom Timetables
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Framed with deep blended borders, equal side spacing, and balanced top and bottom space.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onBackToGenerator && (
              <button
                type="button"
                onClick={onBackToGenerator}
                className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs rounded-xl transition uppercase tracking-wider cursor-pointer border border-slate-600"
              >
                ← Master Generator
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPrintError(null);
                setRefreshTick((t) => t + 1);
              }}
              className="px-3.5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-amber-200 font-black text-xs rounded-xl transition uppercase tracking-wider cursor-pointer border border-emerald-400/50"
            >
              🔃 Refresh Timetable
            </button>
            <button
              type="button"
              onClick={() => handlePrintClassrooms(classesToRender)}
              disabled={classesToRender.length === 0}
              className={`px-4 py-2.5 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider border ${
                classesToRender.length === 0
                  ? "bg-slate-700 text-slate-400 border-slate-600 cursor-not-allowed"
                  : "bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-200 cursor-pointer"
              }`}
            >
              🖨 Print{" "}
              {selectedClassName === "ALL"
                ? `All (${classesToRender.length})`
                : selectedClassName}
            </button>
          </div>
        </div>
        {/* LEVEL SELECTOR & DISPLAY TOGGLES */}
        <div className="pt-3 border-t border-indigo-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-indigo-300 uppercase mr-1">
              Level:
            </span>
            {activeLevels.map((lvl) => {
              const isSelected = selectedLevel === lvl.key;
              return (
                <button
                  key={lvl.key}
                  type="button"
                  onClick={() => {
                    setPrintError(null);
                    setSelectedLevel(lvl.key);
                    setSelectedClassName("ALL");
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
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-200">
              <input
                type="checkbox"
                checked={showPeriodTimes}
                onChange={(e) => setShowPeriodTimes(e.target.checked)}
                className="rounded"
              />
              <span>Period Times</span>
            </label>
            <span className="text-[11px] font-mono text-amber-200">
              {levelData.isLocked ? "🔒 Locked Source" : "📋 Active Source"} • Option #
              {levelData.optionNumber}
            </span>
          </div>
        </div>
      </div>
      {/* PRINT ERROR / NOTICE BANNER */}
      {printError && (
        <div className="bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-400 text-rose-900 dark:text-rose-200 p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
          <span>⚠️ {printError}</span>
          <button
            type="button"
            onClick={() => setPrintError(null)}
            className="text-xs font-black underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* CLASSROOM FILTER BAR */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-800 shadow-md flex flex-wrap items-center gap-2">
        <span className="text-xs font-black uppercase text-slate-600 dark:text-slate-300 mr-1">
          Classroom:
        </span>
        <button
          type="button"
          onClick={() => setSelectedClassName("ALL")}
          className={`px-3.5 py-1.5 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 ${
            selectedClassName === "ALL"
              ? "bg-blue-900 text-amber-300 border-amber-400"
              : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
          }`}
        >
          All Classes ({levelClasses.length})
        </button>
        {levelClasses.map((cls) => {
          const active = selectedClassName === cls;
          return (
            <button
              key={cls}
              type="button"
              onClick={() => setSelectedClassName(cls)}
              className={`px-3.5 py-1.5 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 ${
                active
                  ? "bg-blue-900 text-amber-300 border-amber-400"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
              }`}
            >
              {cls}
            </button>
          );
        })}
      </div>
      {/* CLASS-BY-CLASS TIMETABLE SHEETS (MATCHING PRINT LAYOUT WITH BOLD DEEP BORDERS) */}
      {classesToRender.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl border-2 border-black text-center text-xs font-bold">
          No classroom timetable data found for {currentLevelTitle} yet. Generate or select a timetable in the Master Timetable Generator first.
        </div>
      ) : (
        <div className="space-y-8">
          {classesToRender.map((clsName) => {
            const row = getMatrixRowForClass(clsName);
            return (
              <div
                key={clsName}
                className="bg-white text-black p-6 md:p-8 border-[6px] border-indigo-950 ring-2 ring-inset ring-amber-700 shadow-xl rounded-md flex flex-col justify-center min-h-[580px]"
              >
                <div>
                  {/* PRINT-MATCHING SHEET BANNER */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b-[4px] border-indigo-950 pb-2 mb-3">
                    <div className="text-xs md:text-sm font-black uppercase tracking-wide text-indigo-950">
                      {schoolNameDisplay ? `${schoolNameDisplay} • ` : ""}
                      {currentLevelTitle}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-lg md:text-2xl font-black uppercase tracking-wide text-slate-900">
                        {clsName} — CLASSROOM TIMETABLE
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePrintClassrooms([clsName])}
                        className="px-3 py-1.5 bg-indigo-950 hover:bg-indigo-900 text-amber-300 font-black text-xs rounded-lg transition uppercase tracking-wider cursor-pointer border border-amber-500"
                      >
                        🖨 Print
                      </button>
                    </div>
                  </div>
                  {/* FULL TIMETABLE GRID */}
                  <div className="overflow-x-auto border-[4px] border-indigo-950 rounded-none">
                    <table className="w-full border-collapse table-fixed text-center rounded-none">
                      <thead>
                        <tr className="text-black text-xs font-black">
                          <th className="w-[12%] p-2.5 border-2 border-r-[4px] border-indigo-950 bg-slate-400 text-slate-950 text-left text-sm rounded-none">
                            DAY
                          </th>
                          {levelData.periods.map((slot, sIdx) => {
                            const isLesson = isStandardLessonSlot(slot);
                            return (
                              <th
                                key={getSlotKey(slot, sIdx)}
                                className={`p-2 border-2 border-slate-800 min-w-[84px] text-slate-950 rounded-none ${
                                  isLesson ? "bg-blue-300" : "bg-amber-300"
                                }`}
                              >
                                <div className="font-black text-sm leading-tight">
                                  {getShortSlotHeader(slot, sIdx)}
                                </div>
                                {showPeriodTimes && slot.startTime && slot.endTime && (
                                  <div className="text-[10px] font-extrabold mt-0.5 leading-tight">
                                    {slot.startTime}–{slot.endTime}
                                  </div>
                                )}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {levelData.workingDays.map((day) => (
                          <tr key={`${clsName}_${day}`} className="h-20">
                            <td className="w-[12%] p-2.5 border-2 border-r-[4px] border-indigo-950 bg-slate-300 font-black text-sm text-slate-950 text-left uppercase whitespace-nowrap rounded-none">
                              {day}
                            </td>
                            {levelData.periods.map((slot, sIdx) => {
                              const slotKey = getSlotKey(slot, sIdx);
                              const isLesson = isStandardLessonSlot(slot);
                              const ev = getSpecialEventForSlot(
                                clsName,
                                day,
                                slot,
                                slotKey
                              );
                              const blk = isSlotBlocked(clsName, day, slot, slotKey);
                              const cell = row?.[day]?.[slotKey] || null;
                              if (ev) {
                                const evLabel = String(
                                  ev.name || ev.type || "EVENT"
                                ).trim();
                                return (
                                  <td
                                    key={`${clsName}_${day}_${slotKey}`}
                                    className="p-2 border-2 border-slate-800 bg-amber-300 text-slate-950 font-black text-xs rounded-none"
                                  >
                                    {evLabel}
                                  </td>
                                );
                              }
                              if (blk) {
                                return (
                                  <td
                                    key={`${clsName}_${day}_${slotKey}`}
                                    className="p-2 border-2 border-slate-800 bg-slate-100 text-transparent text-xs select-none rounded-none"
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
                                  ? "LUNCH"
                                  : lowered.includes("break")
                                  ? "BREAK"
                                  : "P0";
                                return (
                                  <td
                                    key={`${clsName}_${day}_${slotKey}`}
                                    className="p-2 border-2 border-slate-800 bg-slate-300 text-slate-950 font-black text-xs rounded-none"
                                  >
                                    {tag}
                                  </td>
                                );
                              }
                              if (!cell) {
                                return (
                                  <td
                                    key={`${clsName}_${day}_${slotKey}`}
                                    className="p-2 border-2 border-slate-800 bg-slate-50 text-slate-500 text-sm font-bold rounded-none"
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
                                uniqueTeacherColorMap[tKey] ||
                                "#22c55e";
                              const textColor = getReadableTextColor(bgColor);
                              return (
                                <td
                                  key={`${clsName}_${day}_${slotKey}`}
                                  style={{
                                    backgroundColor: bgColor,
                                    color: textColor,
                                  }}
                                  title={`${cell.subjectName || shortSub} (${shortSub}) — ${
                                    cell.teacherName || ""
                                  }`}
                                  className="p-2 border-2 border-slate-800 font-black leading-tight rounded-none"
                                >
                                  <div className="text-base font-black tracking-wide">
                                    {shortSub}
                                  </div>
                                  <div className="text-[10px] font-extrabold truncate max-w-[100px] mx-auto mt-0.5">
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
                {/* BALANCED BOTTOM AREA WITH MABtimetables */}
                <div className="pt-4 pb-2 flex items-center justify-end">
                  <span className="text-sm font-black tracking-wide text-indigo-950">
                    MABtimetables
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}