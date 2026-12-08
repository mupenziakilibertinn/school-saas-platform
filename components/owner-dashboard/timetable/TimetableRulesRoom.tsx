"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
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

interface TimetableRulesRoomProps {
  config: any;
  onChange: (updated: any) => void;
  selectedLevel: string;
  onNext: () => void;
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

interface LevelRuleSnapshot {
  workingDays: string[];
  periods: PeriodSlot[];
  specialEvents: any[];
  customActivityTypes: string[];
  blockedSlots: any[];
  subjectRules: Record<string, any>;
  teacherColors: Record<string, string>;
  subjectDayPeriodRestrictions: Record<string, { days: string[]; periods: string[] }>;
  globalConstraints: any;
  savedAt?: string;
}

const LEVEL_METADATA: { key: string; title: string }[] = [
  { key: "nursery", title: "Nursery Level" },
  { key: "primary", title: "Primary Level" },
  { key: "oLevel", title: "Secondary (O-Level)" },
  { key: "aLevel", title: "Secondary (A-Level)" },
];

const PRESET_PERIOD_NAMES = [
  "Period 0",
  "Morning Break",
  "Short Break",
  "Lunch Time",
  "Assembly",
];

const DEFAULT_TEACHER_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#4f46e5",
  "#ea580c",
  "#16a34a",
  "#9333ea",
];

const DEFAULT_PERIODS: PeriodSlot[] = [
  {
    id: "p0",
    slotNumber: 0,
    name: "Period 0",
    type: "assembly",
    startTime: "07:30",
    durationMinutes: 30,
    endTime: "08:00",
  },
  {
    id: "p1",
    slotNumber: 1,
    name: "Period 1",
    type: "lesson",
    startTime: "08:00",
    durationMinutes: 40,
    endTime: "08:40",
  },
  {
    id: "p2",
    slotNumber: 2,
    name: "Period 2",
    type: "lesson",
    startTime: "08:40",
    durationMinutes: 40,
    endTime: "09:20",
  },
  {
    id: "p3",
    slotNumber: 3,
    name: "Period 3",
    type: "lesson",
    startTime: "09:20",
    durationMinutes: 40,
    endTime: "10:00",
  },
  {
    id: "b1",
    slotNumber: 4,
    name: "Morning Break",
    type: "break",
    startTime: "10:00",
    durationMinutes: 20,
    endTime: "10:20",
  },
  {
    id: "p4",
    slotNumber: 5,
    name: "Period 4",
    type: "lesson",
    startTime: "10:20",
    durationMinutes: 40,
    endTime: "11:00",
  },
  {
    id: "p5",
    slotNumber: 6,
    name: "Period 5",
    type: "lesson",
    startTime: "11:00",
    durationMinutes: 40,
    endTime: "11:40",
  },
  {
    id: "l1",
    slotNumber: 7,
    name: "Lunch Time",
    type: "lunch",
    startTime: "11:40",
    durationMinutes: 60,
    endTime: "12:40",
  },
  {
    id: "p6",
    slotNumber: 8,
    name: "Period 6",
    type: "lesson",
    startTime: "12:40",
    durationMinutes: 40,
    endTime: "13:20",
  },
];

const DEFAULT_SPECIAL_EVENTS = [
  {
    id: "e1",
    name: "School Assembly",
    type: "Assembly",
    dayMode: "single",
    day: "Monday",
    days: ["Monday"],
    startTime: "07:30",
    durationMinutes: 30,
    endTime: "08:00",
    coveredPeriods: [],
    affectedClasses: "all",
    selectedClasses: [],
  },
  {
    id: "e2",
    name: "Sports & Games",
    type: "Sports & Games",
    dayMode: "single",
    day: "Friday",
    days: ["Friday"],
    startTime: "14:00",
    durationMinutes: 80,
    endTime: "15:20",
    coveredPeriods: [],
    affectedClasses: "all",
    selectedClasses: [],
  },
];

const DEFAULT_GLOBAL_CONSTRAINTS = {
  maxDailyTeacherLoad: 6,
  maxConsecutivePeriods: 3,
  enforceMorningHeavySubjects: true,
};

export default function TimetableRulesRoom({
  config,
  onChange,
  selectedLevel: propSelectedLevel,
  onNext,
}: TimetableRulesRoomProps) {
  const params = useParams();
  const schoolId = ((params?.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [activeLevels, setActiveLevels] = useState<{ key: string; title: string }[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>(propSelectedLevel || "primary");
  const selectedLevelRef = useRef(selectedLevel);
  selectedLevelRef.current = selectedLevel;

  const [teachersList, setTeachersList] = useState<any[]>([]);
  const [allocationsList, setAllocationsList] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<number>(1);
  const [ruleBannerNotice, setRuleBannerNotice] = useState<string>("");
  const [isSyncingRules, setIsSyncingRules] = useState<boolean>(false);
  const [preRetrieveSnapshot, setPreRetrieveSnapshot] = useState<LevelRuleSnapshot | null>(null);
  const [hasSavedHistory, setHasSavedHistory] = useState<boolean>(false);

  const getRuleStorageKeys = (levelKey: string, scope = schoolIdRef.current) => {
    return {
      savedKey: `timetable_rules_saved_${scope}_${levelKey}`,
      backupBeforeRetrieveKey: `timetable_rules_pre_retrieve_${scope}_${levelKey}`,
    };
  };

  // True if slot is a standard lesson period (Period 1, Period 2, etc.); false for Lunch, Break, Assembly, Period 0, etc.
  const isStandardLessonSlot = (slot: PeriodSlot) => {
    const cleanName = (slot?.name || "").trim();
    const isNumberedLesson = /^Period\s+[1-9]\d*$/i.test(cleanName);
    return slot?.type === "lesson" && isNumberedLesson;
  };

  const getNonLessonRowStyle = (slot: PeriodSlot) => {
    if (isStandardLessonSlot(slot)) return "";
    const lowered = `${slot?.type || ""} ${slot?.name || ""}`.toLowerCase();
    if (lowered.includes("lunch")) {
      return "bg-rose-50/90 dark:bg-rose-950/35 border-l-4 border-l-rose-500";
    }
    if (lowered.includes("break") || lowered.includes("recess")) {
      return "bg-amber-50/90 dark:bg-amber-950/35 border-l-4 border-l-amber-500";
    }
    return "bg-violet-50/90 dark:bg-violet-950/35 border-l-4 border-l-violet-500";
  };

  const getNonLessonBadge = (slot: PeriodSlot) => {
    if (isStandardLessonSlot(slot)) return null;
    const lowered = `${slot?.type || ""} ${slot?.name || ""}`.toLowerCase();
    if (lowered.includes("lunch")) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-rose-200/80 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700">
          🍽️ Lunch Slot
        </span>
      );
    }
    if (lowered.includes("break") || lowered.includes("recess")) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-200/80 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
          ☕ Break Slot
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-violet-200/80 dark:bg-violet-900/70 text-violet-950 dark:text-violet-200 border border-violet-300 dark:border-violet-700">
        📌 Non-Lesson Slot
      </span>
    );
  };

  const calculateEndTime = (startTime: string, durationMinutes: number) => {
    if (!startTime) return startTime;
    const dur = Number(durationMinutes || 0);
    const [hours, minutes] = startTime.split(":").map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return startTime;
    const totalMinutes = hours * 60 + minutes + dur;
    const newHours = ((Math.floor(totalMinutes / 60) % 24) + 24) % 24;
    const newMins = ((totalMinutes % 60) + 60) % 60;
    return `${String(newHours).padStart(2, "0")}:${String(newMins).padStart(2, "0")}`;
  };

  const formatTime24 = (timeStr?: string) => {
    if (!timeStr) return "--:--";
    const parts = timeStr.split(":");
    if (parts.length < 2) return timeStr;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
    return `${String(((h % 24) + 24) % 24).padStart(2, "0")}:${String(
      ((m % 60) + 60) % 60
    ).padStart(2, "0")}`;
  };

  // Renumbers lesson periods sequentially (Period 1, Period 2, Period 3...) while keeping "Period 0" intact
  const renumberLessonPeriods = (list: PeriodSlot[]): PeriodSlot[] => {
    let lessonCounter = 0;
    return list.map((item, idx) => {
      const trimmed = (item.name || "").trim();
      const isPeriodZero =
        /^Period\s+0$/i.test(trimmed) || (idx === 0 && item.type === "assembly");
      if (isPeriodZero) {
        return {
          ...item,
          slotNumber: 0,
          name: "Period 0",
        };
      }
      const isAutoNumberedLesson = item.type === "lesson" && /^Period\s+\d+$/i.test(trimmed);
      if (item.type === "lesson") {
        lessonCounter += 1;
      }
      return {
        ...item,
        slotNumber: idx,
        name: isAutoNumberedLesson ? `Period ${lessonCounter}` : item.name,
      };
    });
  };

  const cascadePeriodTimes = (list: PeriodSlot[], startFromIndex = 0): PeriodSlot[] => {
    const next = list.map((item) => ({ ...item }));
    for (let i = Math.max(0, startFromIndex); i < next.length; i++) {
      if (i > 0) {
        next[i].startTime = next[i - 1].endTime || next[i].startTime;
      }
      const dur = Number(next[i].durationMinutes ?? 0);
      if (next[i].startTime) {
        next[i].endTime = calculateEndTime(next[i].startTime, dur);
      }
    }
    return next;
  };

  const normalizePeriodsList = (rawList?: PeriodSlot[]): PeriodSlot[] => {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return renumberLessonPeriods(cascadePeriodTimes(DEFAULT_PERIODS, 0));
    }
    return renumberLessonPeriods(cascadePeriodTimes(rawList, 0));
  };

  const applyLevelsMap = useCallback((levelsConfig: Record<string, { enabled?: boolean }>) => {
    const enabledList = LEVEL_METADATA.filter((lvl) => levelsConfig[lvl.key]?.enabled);
    const resolvedLevels = enabledList.length > 0 ? enabledList : [LEVEL_METADATA[1]];
    setActiveLevels(resolvedLevels);
    setSelectedLevel((prev) =>
      resolvedLevels.some((l) => l.key === prev) ? prev : resolvedLevels[0].key
    );
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const curId = schoolIdRef.current;
      const savedLevels =
        localStorage.getItem(`school_levels_v2_${curId}`) || localStorage.getItem(`school_levels`);
      let levelsConfig: Record<string, { enabled: boolean }> = {
        nursery: { enabled: true },
        primary: { enabled: true },
        oLevel: { enabled: false },
        aLevel: { enabled: false },
      };
      if (savedLevels) {
        try {
          levelsConfig = JSON.parse(savedLevels);
        } catch (e) {}
      }
      applyLevelsMap(levelsConfig);
    }

    const curId = schoolIdRef.current;
    const generalDocRef = doc(db, "schools", curId, "settings", "general");
    const unsubscribeGeneral = onSnapshot(
      generalDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.levels && typeof data.levels === "object") {
          applyLevelsMap(data.levels);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_levels_v2_${curId}`, JSON.stringify(data.levels));
          }
        }
      },
      (error) => {
        console.error("Firestore general settings listener error in TimetableRulesRoom:", error);
      }
    );

    return () => unsubscribeGeneral();
  }, [schoolId, applyLevelsMap]);

  useEffect(() => {
    if (propSelectedLevel) {
      setSelectedLevel(propSelectedLevel);
    }
  }, [propSelectedLevel]);

  const levelConfigs = config?.levelConfigs || {};
  const currentLevelConfig = levelConfigs[selectedLevel] || {};

  const [workingDays, setWorkingDays] = useState<string[]>(
    currentLevelConfig.workingDays || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
  );
  const [periods, setPeriods] = useState<PeriodSlot[]>(
    normalizePeriodsList(currentLevelConfig.periods)
  );
  const [customActivityTypes, setCustomActivityTypes] = useState<string[]>(
    currentLevelConfig.customActivityTypes || []
  );
  const [specialEvents, setSpecialEvents] = useState<any[]>(
    currentLevelConfig.specialEvents || DEFAULT_SPECIAL_EVENTS
  );
  const [blockedSlots, setBlockedSlots] = useState<any[]>(
    currentLevelConfig.blockedSlots || []
  );
  const [isSpecialEventsSaved, setIsSpecialEventsSaved] = useState<boolean>(false);
  const [isBlockedSlotsSaved, setIsBlockedSlotsSaved] = useState<boolean>(false);
  const [subjectRules, setSubjectRules] = useState<Record<string, any>>(
    currentLevelConfig.subjectRules || {}
  );
  const [teacherColors, setTeacherColors] = useState<Record<string, string>>(
    currentLevelConfig.teacherColors || {}
  );
  const [subjectDayPeriodRestrictions, setSubjectDayPeriodRestrictions] = useState<
    Record<string, { days: string[]; periods: string[] }>
  >(currentLevelConfig.subjectDayPeriodRestrictions || {});
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>("");
  const [globalConstraints, setGlobalConstraints] = useState<any>(
    currentLevelConfig.globalConstraints || DEFAULT_GLOBAL_CONSTRAINTS
  );

  const buildCurrentSnapshot = (): LevelRuleSnapshot => ({
    workingDays: [...workingDays],
    periods: normalizePeriodsList(periods).map((p) => ({ ...p })),
    specialEvents: specialEvents.map((e) => ({ ...e })),
    customActivityTypes: [...customActivityTypes],
    blockedSlots: blockedSlots.map((b) => ({ ...b })),
    subjectRules: JSON.parse(JSON.stringify(subjectRules || {})),
    teacherColors: { ...(teacherColors || {}) },
    subjectDayPeriodRestrictions: JSON.parse(JSON.stringify(subjectDayPeriodRestrictions || {})),
    globalConstraints: { ...(globalConstraints || {}) },
    savedAt: new Date().toISOString(),
  });

  const applySnapshotToState = (snap: LevelRuleSnapshot, propagateParent = true) => {
    const nextWorkingDays =
      snap.workingDays || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const nextPeriods = normalizePeriodsList(snap.periods);
    const nextEvents = snap.specialEvents || DEFAULT_SPECIAL_EVENTS;
    const nextCustomTypes = snap.customActivityTypes || [];
    const nextBlocked = snap.blockedSlots || [];
    const nextSubjectRules = snap.subjectRules || {};
    const nextTeacherColors = snap.teacherColors || {};
    const nextRestrictions = snap.subjectDayPeriodRestrictions || {};
    const nextGlobal = snap.globalConstraints || DEFAULT_GLOBAL_CONSTRAINTS;

    setWorkingDays(nextWorkingDays);
    setPeriods(nextPeriods);
    setSpecialEvents(nextEvents);
    setCustomActivityTypes(nextCustomTypes);
    setBlockedSlots(nextBlocked);
    setSubjectRules(nextSubjectRules);
    setTeacherColors(nextTeacherColors);
    setSubjectDayPeriodRestrictions(nextRestrictions);
    setGlobalConstraints(nextGlobal);

    if (propagateParent) {
      const updatedLevelConfig = {
        workingDays: nextWorkingDays,
        periods: nextPeriods,
        specialEvents: nextEvents,
        customActivityTypes: nextCustomTypes,
        blockedSlots: nextBlocked,
        subjectRules: nextSubjectRules,
        teacherColors: nextTeacherColors,
        globalConstraints: nextGlobal,
        subjectDayPeriodRestrictions: nextRestrictions,
      };
      onChange({
        levelConfigs: {
          ...levelConfigs,
          [selectedLevelRef.current]: updatedLevelConfig,
        },
        workingDays: nextWorkingDays,
        periods: nextPeriods,
        specialEvents: nextEvents,
        customActivityTypes: nextCustomTypes,
        blockedSlots: nextBlocked,
        subjectRules: nextSubjectRules,
        teacherColors: nextTeacherColors,
        globalConstraints: nextGlobal,
        subjectDayPeriodRestrictions: nextRestrictions,
      });
    }
  };

  // Refresh saved & pre-retrieve indicators and fetch Firestore snapshot when switching levels
  useEffect(() => {
    const curId = schoolIdRef.current;
    const curLevel = selectedLevel;
    setRuleBannerNotice("");

    let localHasSaved = false;
    let localPreSnap: LevelRuleSnapshot | null = null;

    if (typeof window !== "undefined") {
      const { savedKey, backupBeforeRetrieveKey } = getRuleStorageKeys(curLevel, curId);
      localHasSaved = Boolean(localStorage.getItem(savedKey));
      setHasSavedHistory(localHasSaved);

      const rawPre = localStorage.getItem(backupBeforeRetrieveKey);
      if (rawPre) {
        try {
          localPreSnap = JSON.parse(rawPre);
          setPreRetrieveSnapshot(localPreSnap);
        } catch (e) {
          setPreRetrieveSnapshot(null);
        }
      } else {
        setPreRetrieveSnapshot(null);
      }
    }

    let cancelled = false;
    const syncLevelRulesFromFirestore = async () => {
      try {
        const rulesDocRef = doc(
          db,
          "schools",
          curId,
          "settings",
          `timetable_rules_${curLevel}`
        );
        const snap = await getDoc(rulesDocRef);
        if (cancelled || !snap.exists()) return;

        const data = snap.data();
        if (data.currentSnapshot) {
          setHasSavedHistory(true);
          applySnapshotToState(data.currentSnapshot as LevelRuleSnapshot, true);
          if (typeof window !== "undefined") {
            const { savedKey } = getRuleStorageKeys(curLevel, curId);
            localStorage.setItem(savedKey, JSON.stringify(data.currentSnapshot));
          }
        }
        if (data.preRetrieveSnapshot) {
          setPreRetrieveSnapshot(data.preRetrieveSnapshot as LevelRuleSnapshot);
          if (typeof window !== "undefined") {
            const { backupBeforeRetrieveKey } = getRuleStorageKeys(curLevel, curId);
            localStorage.setItem(
              backupBeforeRetrieveKey,
              JSON.stringify(data.preRetrieveSnapshot)
            );
          }
        }
      } catch (err) {
        console.error("Failed to load level timetable rules from Firestore:", err);
      }
    };

    syncLevelRulesFromFirestore();
    return () => {
      cancelled = true;
    };
  }, [selectedLevel, schoolId]);

  const handleSaveAllRules = async () => {
    if (isSyncingRules) return;
    const curId = schoolIdRef.current;
    const curLevel = selectedLevelRef.current;
    const snapshot = buildCurrentSnapshot();

    if (typeof window !== "undefined") {
      const { savedKey } = getRuleStorageKeys(curLevel, curId);
      try {
        localStorage.setItem(savedKey, JSON.stringify(snapshot));
        setHasSavedHistory(true);
      } catch (e) {}
    }

    const updatedLevelConfig = {
      workingDays: snapshot.workingDays,
      periods: snapshot.periods,
      specialEvents: snapshot.specialEvents,
      customActivityTypes: snapshot.customActivityTypes,
      blockedSlots: snapshot.blockedSlots,
      subjectRules: snapshot.subjectRules,
      teacherColors: snapshot.teacherColors,
      globalConstraints: snapshot.globalConstraints,
      subjectDayPeriodRestrictions: snapshot.subjectDayPeriodRestrictions,
    };

    onChange({
      levelConfigs: {
        ...levelConfigs,
        [curLevel]: updatedLevelConfig,
      },
      workingDays: snapshot.workingDays,
      periods: snapshot.periods,
      specialEvents: snapshot.specialEvents,
      customActivityTypes: snapshot.customActivityTypes,
      blockedSlots: snapshot.blockedSlots,
      subjectRules: snapshot.subjectRules,
      teacherColors: snapshot.teacherColors,
      globalConstraints: snapshot.globalConstraints,
      subjectDayPeriodRestrictions: snapshot.subjectDayPeriodRestrictions,
    });

    const levelTitle =
      LEVEL_METADATA.find((l) => l.key === curLevel)?.title || curLevel;

    setIsSyncingRules(true);
    try {
      await setDoc(
        doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`),
        {
          schoolId: curId,
          level: curLevel,
          currentSnapshot: snapshot,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setRuleBannerNotice(`Saved all rules to Cloud Firestore for ${levelTitle}.`);
    } catch (err) {
      console.error("Failed to save rules to Firestore:", err);
      setRuleBannerNotice(
        `Saved locally for ${levelTitle}, but Cloud Firestore sync failed. Check connection.`
      );
    } finally {
      setIsSyncingRules(false);
    }
  };

  const handleRetrievePreviousRules = async () => {
    if (isSyncingRules) return;
    const curId = schoolIdRef.current;
    const curLevel = selectedLevelRef.current;
    const currentSnapshot = buildCurrentSnapshot();
    let previousSnapshot: LevelRuleSnapshot | null = null;

    if (typeof window !== "undefined") {
      const { savedKey, backupBeforeRetrieveKey } = getRuleStorageKeys(curLevel, curId);
      const savedRaw = localStorage.getItem(savedKey);
      if (savedRaw) {
        try {
          previousSnapshot = JSON.parse(savedRaw);
        } catch (e) {}
      }
      setPreRetrieveSnapshot(currentSnapshot);
      try {
        localStorage.setItem(backupBeforeRetrieveKey, JSON.stringify(currentSnapshot));
      } catch (e) {}
    } else {
      setPreRetrieveSnapshot(currentSnapshot);
    }

    if (!previousSnapshot) {
      try {
        const snap = await getDoc(
          doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`)
        );
        if (snap.exists() && snap.data().currentSnapshot) {
          previousSnapshot = snap.data().currentSnapshot as LevelRuleSnapshot;
        }
      } catch (err) {
        console.error("Failed to fetch previous rules snapshot from Firestore:", err);
      }
    }

    if (!previousSnapshot) {
      const cfgSnap = (config?.levelConfigs || {})[curLevel];
      if (cfgSnap) {
        previousSnapshot = {
          workingDays: cfgSnap.workingDays || [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
          ],
          periods: cfgSnap.periods || DEFAULT_PERIODS,
          specialEvents: cfgSnap.specialEvents || DEFAULT_SPECIAL_EVENTS,
          customActivityTypes: cfgSnap.customActivityTypes || [],
          blockedSlots: cfgSnap.blockedSlots || [],
          subjectRules: cfgSnap.subjectRules || {},
          teacherColors: cfgSnap.teacherColors || {},
          subjectDayPeriodRestrictions: cfgSnap.subjectDayPeriodRestrictions || {},
          globalConstraints: cfgSnap.globalConstraints || DEFAULT_GLOBAL_CONSTRAINTS,
        };
      }
    }

    setIsSyncingRules(true);
    try {
      await setDoc(
        doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`),
        {
          schoolId: curId,
          level: curLevel,
          preRetrieveSnapshot: currentSnapshot,
          ...(previousSnapshot ? { currentSnapshot: previousSnapshot } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to persist pre-retrieve backup to Firestore:", err);
    } finally {
      setIsSyncingRules(false);
    }

    if (!previousSnapshot) {
      setRuleBannerNotice(
        "No earlier saved rules found yet. Your current state is backed up—click Restore Pre-Retrieve if needed."
      );
      return;
    }

    applySnapshotToState(previousSnapshot, true);
    setRuleBannerNotice(
      "Retrieved previous saved rules. Click Restore Pre-Retrieve to bring back what you had before retrieving."
    );
  };

  const handleRestorePreRetrieveRules = async () => {
    if (isSyncingRules) return;
    const curId = schoolIdRef.current;
    const curLevel = selectedLevelRef.current;
    let target = preRetrieveSnapshot;

    if (!target && typeof window !== "undefined") {
      const { backupBeforeRetrieveKey } = getRuleStorageKeys(curLevel, curId);
      const raw = localStorage.getItem(backupBeforeRetrieveKey);
      if (raw) {
        try {
          target = JSON.parse(raw);
        } catch (e) {}
      }
    }

    if (!target) {
      try {
        const snap = await getDoc(
          doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`)
        );
        if (snap.exists() && snap.data().preRetrieveSnapshot) {
          target = snap.data().preRetrieveSnapshot as LevelRuleSnapshot;
        }
      } catch (err) {
        console.error("Failed to fetch pre-retrieve snapshot from Firestore:", err);
      }
    }

    if (!target) {
      setRuleBannerNotice("Nothing to restore from before a retrieve action.");
      return;
    }

    applySnapshotToState(target, true);
    setIsSyncingRules(true);
    try {
      await setDoc(
        doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`),
        {
          schoolId: curId,
          level: curLevel,
          currentSnapshot: target,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to sync restored rules to Firestore:", err);
    } finally {
      setIsSyncingRules(false);
    }
    setRuleBannerNotice("Restored the rules state from right before clicking Retrieve.");
  };

  // Sync when switching school level; preserve selectedClassFilter across restriction toggles
  useEffect(() => {
    const lvlCfg = (config?.levelConfigs || {})[selectedLevel] || {};
    setWorkingDays(lvlCfg.workingDays || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    setPeriods(normalizePeriodsList(lvlCfg.periods));
    setCustomActivityTypes(lvlCfg.customActivityTypes || []);
    setSpecialEvents(lvlCfg.specialEvents || DEFAULT_SPECIAL_EVENTS);
    setBlockedSlots(lvlCfg.blockedSlots || []);
    setIsSpecialEventsSaved(false);
    setIsBlockedSlotsSaved(false);
    setSubjectRules(lvlCfg.subjectRules || {});
    setTeacherColors(lvlCfg.teacherColors || {});
    setSubjectDayPeriodRestrictions(lvlCfg.subjectDayPeriodRestrictions || {});
    setGlobalConstraints(lvlCfg.globalConstraints || DEFAULT_GLOBAL_CONSTRAINTS);
  }, [selectedLevel, config]);

  useEffect(() => {
    setSelectedClassFilter("");
  }, [selectedLevel]);

  // Real-time Firestore sync + localStorage fallback for staff & allocations
  useEffect(() => {
    const curId = schoolIdRef.current;

    if (typeof window !== "undefined") {
      let loadedTeachers: any[] = [];
      const rawStaff =
        localStorage.getItem(`school_staff_directory_${curId}`) ||
        localStorage.getItem(`school_staff_${curId}`) ||
        localStorage.getItem(`staff_directory_${curId}`);
      if (rawStaff) {
        try {
          const parsed = JSON.parse(rawStaff);
          if (Array.isArray(parsed)) loadedTeachers = parsed;
        } catch (e) {}
      } else if (curId.includes("ngs") || curId === "primary") {
        const genericStaff =
          localStorage.getItem("school_staff_directory_ngs") ||
          localStorage.getItem("school_staff_directory") ||
          localStorage.getItem("school_staff");
        if (genericStaff) {
          try {
            const parsed = JSON.parse(genericStaff);
            if (Array.isArray(parsed)) loadedTeachers = parsed;
          } catch (e) {}
        }
      }
      if (loadedTeachers.length > 0) setTeachersList(loadedTeachers);

      let loadedAllocations: any[] = [];
      const rawAlloc =
        localStorage.getItem(`school_teacher_allocations_${curId}`) ||
        localStorage.getItem(`school_staff_allocations_${curId}`) ||
        localStorage.getItem(`teacher_allocations_${curId}`);
      if (rawAlloc) {
        try {
          const parsed = JSON.parse(rawAlloc);
          if (Array.isArray(parsed)) loadedAllocations = parsed;
        } catch (e) {}
      } else if (curId.includes("ngs") || curId === "primary") {
        const genericAlloc =
          localStorage.getItem("school_teacher_allocations_ngs") ||
          localStorage.getItem("school_teacher_allocations");
        if (genericAlloc) {
          try {
            const parsed = JSON.parse(genericAlloc);
            if (Array.isArray(parsed)) loadedAllocations = parsed;
          } catch (e) {}
        }
      }
      if (loadedAllocations.length > 0) setAllocationsList(loadedAllocations);
    }

    const staffColRef = collection(db, "schools", curId, "staff");
    const unsubscribeStaff = onSnapshot(
      staffColRef,
      (snap) => {
        if (!snap.empty) {
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setTeachersList(docs);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_staff_directory_${curId}`, JSON.stringify(docs));
          }
        }
      },
      (error) => {
        console.error("Firestore staff listener error:", error);
      }
    );

    const allocColRef = collection(db, "schools", curId, "allocations");
    const unsubscribeAlloc = onSnapshot(
      allocColRef,
      (snap) => {
        if (!snap.empty) {
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setAllocationsList(docs);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_teacher_allocations_${curId}`, JSON.stringify(docs));
          }
        }
      },
      (error) => {
        console.error("Firestore allocations listener error:", error);
      }
    );

    return () => {
      unsubscribeStaff();
      unsubscribeAlloc();
    };
  }, [schoolId]);

  useEffect(() => {
    if (Object.keys(subjectRules).length === 0 && allocationsList.length > 0) {
      const defaultRules: Record<string, any> = {};
      allocationsList.forEach((alloc: any) => {
        const cName = alloc.classStream || alloc.class || "Class";
        const sName = alloc.subjectName || alloc.subject || "Subject";
        const key = `${cName}_${sName}`;
        defaultRules[key] = {
          weeklyPeriods: alloc.weeklyPeriods || 5,
          teacherId: alloc.teacherId || "",
          teacherName: alloc.teacherName || "",
          classStream: cName,
          subjectName: sName,
          level: alloc.level || selectedLevel,
        };
      });
      setSubjectRules(defaultRules);
    }
  }, [allocationsList, selectedLevel]);

  const getTeacherColor = (teacherKey: string, fallbackIndex = 0) => {
    return (
      teacherColors[teacherKey] ||
      DEFAULT_TEACHER_COLORS[fallbackIndex % DEFAULT_TEACHER_COLORS.length]
    );
  };

  const triggerUpdate = (updatedFieldData: {
    workingDays?: any;
    periods?: any;
    specialEvents?: any;
    customActivityTypes?: any;
    blockedSlots?: any;
    subjectRules?: any;
    teacherColors?: Record<string, string>;
    globalConstraints?: any;
    subjectDayPeriodRestrictions?: any;
  }) => {
    const updatedLevelConfig = {
      workingDays,
      periods,
      specialEvents,
      customActivityTypes,
      blockedSlots,
      subjectRules,
      teacherColors,
      globalConstraints,
      subjectDayPeriodRestrictions,
      ...updatedFieldData,
    };
    const newLevelConfigs = {
      ...levelConfigs,
      [selectedLevel]: updatedLevelConfig,
    };
    onChange({
      levelConfigs: newLevelConfigs,
      workingDays: updatedLevelConfig.workingDays,
      periods: updatedLevelConfig.periods,
      specialEvents: updatedLevelConfig.specialEvents,
      customActivityTypes: updatedLevelConfig.customActivityTypes,
      blockedSlots: updatedLevelConfig.blockedSlots,
      subjectRules: updatedLevelConfig.subjectRules,
      teacherColors: updatedLevelConfig.teacherColors,
      globalConstraints: updatedLevelConfig.globalConstraints,
      subjectDayPeriodRestrictions: updatedLevelConfig.subjectDayPeriodRestrictions,
    });
  };

  const handleTeacherColorChange = (teacherKey: string, colorHex: string) => {
    const updatedColors = {
      ...teacherColors,
      [teacherKey]: colorHex,
    };
    setTeacherColors(updatedColors);
    const updatedRules: Record<string, any> = {};
    Object.entries(subjectRules).forEach(([k, rule]) => {
      const rTeacherKey = String(rule?.teacherId || rule?.teacherName || "");
      if (rTeacherKey === teacherKey) {
        updatedRules[k] = { ...rule, teacherColor: colorHex };
      } else {
        updatedRules[k] = rule;
      }
    });
    setSubjectRules(updatedRules);
    triggerUpdate({ teacherColors: updatedColors, subjectRules: updatedRules });
  };

  const handleDayToggle = (day: string) => {
    const updated = workingDays.includes(day)
      ? workingDays.filter((d: string) => d !== day)
      : [...workingDays, day];
    setWorkingDays(updated);
    triggerUpdate({ workingDays: updated });
  };

  const handlePeriodChange = (index: number, field: string, val: any) => {
    let updated = periods.map((p, i) => (i === index ? { ...p, [field]: val } : { ...p }));
    if (field === "type") {
      if (val === "break" && /^Period\s+\d+$/i.test(updated[index].name)) {
        updated[index].name = "Morning Break";
      } else if (val === "lunch" && /^Period\s+\d+$/i.test(updated[index].name)) {
        updated[index].name = "Lunch Time";
      } else if (val === "assembly" && /^Period\s+\d+$/i.test(updated[index].name)) {
        updated[index].name = "Period 0";
      } else if (val === "lesson" && !/^Period\s+\d+$/i.test(updated[index].name)) {
        updated[index].name = "Period 1";
      }
    }
    if (field === "startTime" || field === "durationMinutes") {
      updated = cascadePeriodTimes(updated, index);
    }
    updated = renumberLessonPeriods(updated);
    setPeriods(updated);
    triggerUpdate({ periods: updated });
  };

  const handlePresetPeriodSelect = (index: number, presetValue: string) => {
    if (!presetValue) return;
    if (presetValue === "__CUSTOM__") {
      const customName =
        typeof window !== "undefined"
          ? window.prompt("Enter custom period / activity name:")
          : "";
      const clean = (customName || "").trim();
      if (!clean) return;
      const updated = renumberLessonPeriods(
        periods.map((p, i) => (i === index ? { ...p, name: clean } : p))
      );
      setPeriods(updated);
      triggerUpdate({ periods: updated });
      return;
    }
    let nextType = periods[index].type;
    if (presetValue === "Period 0") nextType = "assembly";
    else if (presetValue.includes("Assembly")) nextType = "assembly";
    else if (presetValue.includes("Break")) nextType = "break";
    else if (presetValue.includes("Lunch")) nextType = "lunch";
    else if (/^Period\s+\d+$/i.test(presetValue)) nextType = "lesson";
    const updated = renumberLessonPeriods(
      periods.map((p, i) => (i === index ? { ...p, name: presetValue, type: nextType } : p))
    );
    setPeriods(updated);
    triggerUpdate({ periods: updated });
  };

  const addPeriod = (insertAtStart = false) => {
    const defaultDuration = insertAtStart ? 30 : 40;
    const newSlot: PeriodSlot = insertAtStart
      ? {
          id: `p0_${Date.now()}`,
          name: "Period 0",
          type: "assembly",
          startTime: periods[0]?.startTime || "07:30",
          durationMinutes: defaultDuration,
          endTime: calculateEndTime(periods[0]?.startTime || "07:30", defaultDuration),
        }
      : {
          id: Date.now().toString(),
          name: "Period 1",
          type: "lesson",
          startTime: periods[periods.length - 1]?.endTime || "08:00",
          durationMinutes: defaultDuration,
          endTime: calculateEndTime(
            periods[periods.length - 1]?.endTime || "08:00",
            defaultDuration
          ),
        };
    const combined = insertAtStart ? [newSlot, ...periods] : [...periods, newSlot];
    const updated = renumberLessonPeriods(
      cascadePeriodTimes(combined, insertAtStart ? 0 : combined.length - 1)
    );
    setPeriods(updated);
    triggerUpdate({ periods: updated });
  };

  const removePeriod = (index: number) => {
    const slot = periods[index];
    const label = slot?.name || `Slot ${index + 1}`;
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        `Are you sure you want to remove "${label}"? Click OK to remove it or Cancel to keep it.`
      );
      if (!confirmed) return;
    }
    const filtered = periods.filter((_, i) => i !== index);
    const cascaded = cascadePeriodTimes(filtered, Math.max(0, index - 1));
    const updated = renumberLessonPeriods(cascaded);
    setPeriods(updated);
    triggerUpdate({ periods: updated });
  };

  // Special events handlers
  const handleEventChange = (index: number, field: string, val: any) => {
    const updated = [...specialEvents];
    const current = { ...updated[index], [field]: val };
    if (field === "startTime" || field === "durationMinutes") {
      const start = field === "startTime" ? val : current.startTime || "08:00";
      const dur =
        field === "durationMinutes" ? Number(val) : Number(current.durationMinutes || 40);
      current.endTime = calculateEndTime(start, dur);
    }
    if (field === "dayMode") {
      if (val === "all") {
        current.days = [...workingDays];
      } else if (val === "single") {
        const d = current.day || workingDays[0] || "Monday";
        current.day = d;
        current.days = [d];
      } else if (val === "chosen" && (!current.days || current.days.length === 0)) {
        current.days = current.day ? [current.day] : ["Monday"];
      }
    }
    if (field === "day") {
      current.days = [val];
    }
    updated[index] = current;
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  const handleActivityTypeSelect = (index: number, selectedValue: string) => {
    if (selectedValue === "__ADD_CUSTOM__") {
      const enteredName =
        typeof window !== "undefined"
          ? window.prompt(
              "Enter the new activity name (e.g., Club Day, Debate, ICT Session, Parent Meeting):"
            )
          : "";
      const cleanName = (enteredName || "").trim();
      if (!cleanName) return;
      const updatedTypes = customActivityTypes.includes(cleanName)
        ? customActivityTypes
        : [...customActivityTypes, cleanName];
      setCustomActivityTypes(updatedTypes);
      const updatedEvents = [...specialEvents];
      updatedEvents[index] = {
        ...updatedEvents[index],
        type: cleanName,
        name: cleanName,
      };
      setSpecialEvents(updatedEvents);
      triggerUpdate({ customActivityTypes: updatedTypes, specialEvents: updatedEvents });
      return;
    }
    const updatedEvents = [...specialEvents];
    updatedEvents[index] = {
      ...updatedEvents[index],
      type: selectedValue,
      name: selectedValue,
    };
    setSpecialEvents(updatedEvents);
    triggerUpdate({ specialEvents: updatedEvents });
  };

  const toggleEventChosenDay = (index: number, day: string) => {
    const updated = [...specialEvents];
    const currentDays: string[] = updated[index].days || [];
    const nextDays = currentDays.includes(day)
      ? currentDays.filter((d) => d !== day)
      : [...currentDays, day];
    updated[index] = {
      ...updated[index],
      dayMode: "chosen",
      days: nextDays,
      day: nextDays[0] || updated[index].day || "Monday",
    };
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  const toggleEventCoveredPeriod = (index: number, periodLabel: string) => {
    const updated = [...specialEvents];
    const currentPeriods: string[] = updated[index].coveredPeriods || [];
    const nextPeriods = currentPeriods.includes(periodLabel)
      ? currentPeriods.filter((p) => p !== periodLabel)
      : [...currentPeriods, periodLabel];
    updated[index] = {
      ...updated[index],
      coveredPeriods: nextPeriods,
    };
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  const addSpecialEvent = () => {
    const defaultStart = "15:00";
    const defaultDur = 80;
    const updated = [
      ...specialEvents,
      {
        id: Date.now().toString(),
        name: "Staff Meeting",
        type: "Staff Meeting",
        dayMode: "single",
        day: "Wednesday",
        days: ["Wednesday"],
        startTime: defaultStart,
        durationMinutes: defaultDur,
        endTime: calculateEndTime(defaultStart, defaultDur),
        coveredPeriods: [],
        affectedClasses: "all",
        selectedClasses: [],
      },
    ];
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  const removeSpecialEvent = (index: number) => {
    const evName = specialEvents[index]?.name || "this special event";
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        `Are you sure you want to remove "${evName}"? Click OK to Remove or Cancel to keep it.`
      );
      if (!confirmed) return;
    }
    const updated = specialEvents.filter((_, i) => i !== index);
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  // Blocked slots handlers for the selected level
  const addBlockedSlot = () => {
    const firstDay = workingDays[0] || "Wednesday";
    const updated = [
      ...blockedSlots,
      {
        id: Date.now().toString(),
        dayMode: "single",
        day: firstDay,
        days: [firstDay],
        periodNames: [],
        reason: "Blocked Period (CPD / Meeting / Event)",
        scope: "all",
      },
    ];
    setBlockedSlots(updated);
    triggerUpdate({ blockedSlots: updated });
  };

  const updateBlockedSlot = (index: number, field: string, val: any) => {
    const updated = [...blockedSlots];
    const item = { ...updated[index], [field]: val };
    if (field === "dayMode") {
      if (val === "all") item.days = [...workingDays];
      else if (val === "single") item.days = [item.day || workingDays[0] || "Monday"];
      else if (val === "chosen" && (!item.days || item.days.length === 0)) {
        item.days = [item.day || "Monday"];
      }
    }
    if (field === "day") {
      item.days = [val];
    }
    updated[index] = item;
    setBlockedSlots(updated);
    triggerUpdate({ blockedSlots: updated });
  };

  const toggleBlockedSlotDay = (index: number, day: string) => {
    const updated = [...blockedSlots];
    const currentDays: string[] = updated[index].days || [];
    const nextDays = currentDays.includes(day)
      ? currentDays.filter((d) => d !== day)
      : [...currentDays, day];
    updated[index] = {
      ...updated[index],
      dayMode: "chosen",
      days: nextDays,
      day: nextDays[0] || "Monday",
    };
    setBlockedSlots(updated);
    triggerUpdate({ blockedSlots: updated });
  };

  const toggleBlockedSlotPeriod = (index: number, periodLabel: string) => {
    const updated = [...blockedSlots];
    const currentPeriods: string[] = updated[index].periodNames || [];
    const nextPeriods = currentPeriods.includes(periodLabel)
      ? currentPeriods.filter((p) => p !== periodLabel)
      : [...currentPeriods, periodLabel];
    updated[index] = {
      ...updated[index],
      periodNames: nextPeriods,
    };
    setBlockedSlots(updated);
    triggerUpdate({ blockedSlots: updated });
  };

  const removeBlockedSlot = (index: number) => {
    const slotLabel = blockedSlots[index]?.reason || "this blocked period rule";
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        `Are you sure you want to remove "${slotLabel}"? Click OK to Remove or Cancel to keep it.`
      );
      if (!confirmed) return;
    }
    const updated = blockedSlots.filter((_, i) => i !== index);
    setBlockedSlots(updated);
    triggerUpdate({ blockedSlots: updated });
  };

  const handleSaveSpecialEvents = async () => {
    const curId = schoolIdRef.current;
    const curLevel = selectedLevelRef.current;
    const updatedLevelConfig = {
      ...(levelConfigs[curLevel] || {}),
      workingDays,
      periods,
      specialEvents,
      customActivityTypes,
      blockedSlots,
      subjectRules,
      teacherColors,
      globalConstraints,
      subjectDayPeriodRestrictions,
    };
    onChange({
      levelConfigs: {
        ...levelConfigs,
        [curLevel]: updatedLevelConfig,
      },
      specialEvents,
      customActivityTypes,
    });
    setIsSpecialEventsSaved(true);

    try {
      await setDoc(
        doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`),
        {
          schoolId: curId,
          level: curLevel,
          specialEvents,
          customActivityTypes,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to sync special events to Firestore:", err);
    }
  };

  const handleSaveBlockedSlots = async () => {
    const curId = schoolIdRef.current;
    const curLevel = selectedLevelRef.current;
    const updatedLevelConfig = {
      ...(levelConfigs[curLevel] || {}),
      workingDays,
      periods,
      specialEvents,
      customActivityTypes,
      blockedSlots,
      subjectRules,
      teacherColors,
      globalConstraints,
      subjectDayPeriodRestrictions,
    };
    onChange({
      levelConfigs: {
        ...levelConfigs,
        [curLevel]: updatedLevelConfig,
      },
      blockedSlots,
    });
    setIsBlockedSlotsSaved(true);

    try {
      await setDoc(
        doc(db, "schools", curId, "settings", `timetable_rules_${curLevel}`),
        {
          schoolId: curId,
          level: curLevel,
          blockedSlots,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to sync blocked slots to Firestore:", err);
    }
  };

  const handleQuickAddLevelSubjects = () => {
    const defaultClassName =
      selectedLevel === "nursery"
        ? "NURSERY TOP"
        : selectedLevel === "aLevel"
        ? "S4 SCIENCES"
        : "CLASS 1";
    const defaultSubjects =
      selectedLevel === "nursery"
        ? ["Numeracy", "Literacy", "Rhymes & Art", "Activity"]
        : ["Mathematics", "English", "Science", "Social Studies"];
    const updatedRules = { ...subjectRules };
    defaultSubjects.forEach((sName, idx) => {
      const rKey = `${defaultClassName}_${sName}`;
      const tKey = String(teachersList[0]?.id || teachersList[0]?.name || "Staff 1");
      updatedRules[rKey] = {
        weeklyPeriods: 5,
        teacherId: teachersList[0]?.id || "Staff 1",
        teacherName: teachersList[0]?.name || teachersList[0]?.fullName || "Teacher",
        teacherColor: getTeacherColor(tKey, idx),
        classStream: defaultClassName,
        subjectName: sName,
        level: selectedLevel,
      };
    });
    setSubjectRules(updatedRules);
    triggerUpdate({ subjectRules: updatedRules });
  };

  // Canonical normalization function to prevent duplicate classes like "PRIMARY TREE" vs "PRIMARY THREE"
  const normalizeClassName = (cName: string) => {
    const clean = cName.trim();
    const upper = clean.toUpperCase();
    if (upper.includes("TREE") || upper.includes("THREE") || upper.includes("P3")) {
      return "PRIMARY THREE (P3)";
    }
    if (upper.includes("ONE") || upper.includes("P1")) return "PRIMARY ONE (P1)";
    if (upper.includes("TWO") || upper.includes("P2")) return "PRIMARY TWO (P2)";
    if (upper.includes("FOUR") || upper.includes("P4")) return "PRIMARY FOUR (P4)";
    if (upper.includes("FIVE") || upper.includes("P5")) return "PRIMARY FIVE (P5)";
    if (upper.includes("SIX") || upper.includes("P6")) return "PRIMARY SIX (P6)";
    return clean.toUpperCase();
  };

  const matchesSelectedLevel = (itemLevel?: string, itemClass?: string) => {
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
  };

  const levelClassOptions: string[] = Array.from(
    new Set([
      ...allocationsList
        .filter((a: any) => matchesSelectedLevel(a.level, a.classStream || a.class))
        .map((a: any) => normalizeClassName(String(a.classStream || a.class || "")))
        .filter(Boolean),
      ...Object.values(subjectRules)
        .filter((r: any) => matchesSelectedLevel(r.level, r.classStream))
        .map((r: any) => normalizeClassName(String(r.classStream || "")))
        .filter(Boolean),
    ])
  ).sort((a, b) => {
    const numA = parseInt((a.match(/\d+/) || ["0"])[0]);
    const numB = parseInt((b.match(/\d+/) || ["0"])[0]);
    if (numA && numB) return numA - numB;
    return a.localeCompare(b);
  });

  const toggleEventTargetClass = (index: number, className: string) => {
    const updated = [...specialEvents];
    const currentSelected: string[] = updated[index].selectedClasses || [];
    const nextSelected = currentSelected.includes(className)
      ? currentSelected.filter((c) => c !== className)
      : [...currentSelected, className];
    updated[index] = {
      ...updated[index],
      affectedClasses: "specific",
      selectedClasses: nextSelected,
    };
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  const setEventAllClasses = (index: number, selectAll: boolean) => {
    const updated = [...specialEvents];
    updated[index] = {
      ...updated[index],
      affectedClasses: selectAll ? "all" : "specific",
      selectedClasses: selectAll ? [...levelClassOptions] : [],
    };
    setSpecialEvents(updated);
    triggerUpdate({ specialEvents: updated });
  };

  const currentLevelTitle =
    LEVEL_METADATA.find((l) => l.key === selectedLevel)?.title || selectedLevel;

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100 pb-16">
      {/* HEADER BANNER WITH DYNAMIC ACTIVE LEVEL TABS & RULE HISTORY CONTROLS */}
      <div className="bg-gradient-to-r from-blue-950 via-indigo-900 to-slate-900 text-white p-6 md:p-8 rounded-3xl border-2 border-indigo-500/40 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-md border border-amber-500/40">
              👩‍🏫 Professional Tabbed Workload Engine • Cloud Firestore Sync
            </span>
            <h2 className="text-2xl font-black text-white mt-2">
              Timetable Rules & Teacher Workloads
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Select a category tab below to instantly open its specific configuration screen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSyncingRules}
              onClick={handleSaveAllRules}
              title="Save all current rules for this school level"
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider cursor-pointer border border-emerald-400/60 flex items-center gap-1.5 disabled:opacity-50"
            >
              <span>💾</span>
              <span>{isSyncingRules ? "Syncing..." : "Save All Changes"}</span>
            </button>
            <button
              type="button"
              disabled={isSyncingRules}
              onClick={handleRetrievePreviousRules}
              title="Retrieve previously saved rules (backs up current rules first)"
              className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-600 text-amber-200 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider cursor-pointer border border-indigo-400/50 flex items-center gap-1.5 disabled:opacity-50"
            >
              <span>↩️</span>
              <span>Retrieve Previous</span>
            </button>
            <button
              type="button"
              disabled={!preRetrieveSnapshot || isSyncingRules}
              onClick={handleRestorePreRetrieveRules}
              title={
                preRetrieveSnapshot
                  ? "Bring back the exact rules from right before clicking Retrieve"
                  : "Available after clicking Retrieve Previous"
              }
              className={`px-4 py-2.5 font-black text-xs rounded-xl shadow-md transition uppercase tracking-wider border flex items-center gap-1.5 ${
                preRetrieveSnapshot && !isSyncingRules
                  ? "bg-sky-600 hover:bg-sky-500 text-white border-sky-300/70 cursor-pointer"
                  : "bg-slate-800/70 text-slate-400 border-slate-700 cursor-not-allowed opacity-60"
              }`}
            >
              <span>♻️</span>
              <span>Restore Pre-Retrieve</span>
            </button>
            <button
              type="button"
              onClick={onNext}
              className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider cursor-pointer border-2 border-amber-400"
            >
              Proceed to Generator ➔
            </button>
          </div>
        </div>
        {ruleBannerNotice && (
          <div className="px-4 py-2 rounded-xl bg-slate-950/65 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center justify-between gap-2">
            <span>ℹ️ {ruleBannerNotice}</span>
            <button
              type="button"
              onClick={() => setRuleBannerNotice("")}
              className="text-[10px] uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {/* ACTIVE LEVEL SELECTOR TABS */}
        <div className="pt-2 border-t border-indigo-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-indigo-300 uppercase mr-2">
              Active School Levels:
            </span>
            {activeLevels.length === 0 ? (
              <span className="text-xs text-amber-300 font-bold">
                No levels enabled in School Settings! Please enable them in School Profile &
                Settings.
              </span>
            ) : (
              activeLevels.map((lvl) => {
                const isSelected = selectedLevel === lvl.key;
                return (
                  <button
                    key={lvl.key}
                    type="button"
                    onClick={() => setSelectedLevel(lvl.key)}
                    className={`px-4 py-2 rounded-xl font-black text-xs uppercase transition cursor-pointer border-2 ${
                      isSelected
                        ? "bg-amber-500 text-white border-amber-400 shadow-md scale-105"
                        : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                    }`}
                  >
                    {lvl.title}
                  </button>
                );
              })
            )}
          </div>
          <span className="text-[10px] font-mono text-indigo-200/80">
            {hasSavedHistory ? "Saved snapshot available" : "No saved snapshot yet"}
          </span>
        </div>
      </div>

      {activeLevels.length > 0 && (
        <div className="space-y-6">
          {/* PROFESSIONAL TOP NAVIGATION BUTTON TABS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab(1)}
              className={`p-4 rounded-2xl font-black text-xs uppercase transition cursor-pointer border-2 flex flex-col items-center justify-center space-y-1 shadow-md ${
                activeTab === 1
                  ? "bg-blue-900 text-amber-300 border-amber-400 scale-[1.02] shadow-xl ring-4 ring-blue-900/30"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-800 hover:border-blue-500"
              }`}
            >
              <span className="text-lg">📅</span>
              <span>1. Working Days</span>
              <span className="text-[9px] font-mono opacity-75">
                ({workingDays.length} Active Days)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(2)}
              className={`p-4 rounded-2xl font-black text-xs uppercase transition cursor-pointer border-2 flex flex-col items-center justify-center space-y-1 shadow-md ${
                activeTab === 2
                  ? "bg-emerald-700 text-amber-300 border-amber-400 scale-[1.02] shadow-xl ring-4 ring-emerald-700/30"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-800 hover:border-emerald-500"
              }`}
            >
              <span className="text-lg">⏰</span>
              <span>2. Periods, Special Events & Blocked Periods</span>
              <span className="text-[9px] font-mono opacity-75">({periods.length} Slots)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(3)}
              className={`p-4 rounded-2xl font-black text-xs uppercase transition cursor-pointer border-2 flex flex-col items-center justify-center space-y-1 shadow-md ${
                activeTab === 3
                  ? "bg-indigo-700 text-amber-300 border-amber-400 scale-[1.02] shadow-xl ring-4 ring-indigo-700/30"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-800 hover:border-indigo-500"
              }`}
            >
              <span className="text-lg">👥</span>
              <span>3. Teacher Workloads</span>
              <span className="text-[9px] font-mono opacity-75">
                ({teachersList.length} Teachers)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab(4)}
              className={`p-4 rounded-2xl font-black text-xs uppercase transition cursor-pointer border-2 flex flex-col items-center justify-center space-y-1 shadow-md ${
                activeTab === 4
                  ? "bg-amber-600 text-white border-amber-400 scale-[1.02] shadow-xl ring-4 ring-amber-600/30"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-800 hover:border-amber-500"
              }`}
            >
              <span className="text-lg">🔒</span>
              <span>4. Subject Rules</span>
              <span className="text-[9px] font-mono opacity-75">
                ({Object.keys(subjectRules).length} Subjects)
              </span>
            </button>
          </div>

          {/* TAB CONTENT CONTAINER */}
          <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-3xl border-2 border-slate-200 dark:border-slate-800 shadow-2xl transition animate-fadeIn">
            {/* TAB 1: WORKING DAYS */}
            {activeTab === 1 && (
              <div className="space-y-6">
                <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                  <h3 className="text-lg font-black text-blue-900 dark:text-blue-400">
                    📅 Active Operating Working Days for [{currentLevelTitle}]
                  </h3>
                  <p className="text-xs opacity-75 mt-1">
                    Select the active days of the week when classes will be held for this school
                    level.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 pt-2">
                  {[
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                    "Sunday",
                  ].map((day) => {
                    const isActive = workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleDayToggle(day)}
                        className={`px-5 py-3 rounded-2xl font-black text-xs transition cursor-pointer border-2 ${
                          isActive
                            ? "bg-blue-900 text-amber-300 border-blue-950 dark:bg-blue-700 dark:border-blue-600 shadow-md scale-105"
                            : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 hover:border-blue-400"
                        }`}
                      >
                        {isActive ? `✓ ${day}` : day}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: PERIODS, SPECIAL EVENTS & BLOCKED PERIODS */}
            {activeTab === 2 && (
              <div className="space-y-8">
                {/* PART A: BELL TIMES & PERIODS */}
                <div className="space-y-6">
                  <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <h3 className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                        ⏰ Periods, Period 0 & Bell Times for [{currentLevelTitle}]
                      </h3>
                      <p className="text-xs opacity-75 mt-1">
                        Set the day start time once on the first slot, then adjust minutes/duration
                        to auto-calculate every following time. Non-lesson slots (Lunch, Break,
                        Period 0, etc.) are highlighted automatically.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addPeriod(true)}
                        className="px-3.5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-amber-300 font-bold text-xs rounded-xl transition cursor-pointer border border-indigo-900 shadow-sm"
                      >
                        + Add Period 0
                      </button>
                      <button
                        type="button"
                        onClick={() => addPeriod(false)}
                        className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-amber-300 font-bold text-xs rounded-xl transition cursor-pointer border border-emerald-900 shadow-sm"
                      >
                        + Add Slot / Period
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-900 text-white text-[10px] uppercase font-black">
                        <tr>
                          <th className="p-3">#</th>
                          <th className="p-3">Period / Slot Name & Preset</th>
                          <th className="p-3">Type</th>
                          <th className="p-3">Start Time</th>
                          <th className="p-3">Duration (Mins)</th>
                          <th className="p-3">Calculated Time</th>
                          <th className="p-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                        {periods.map((p, idx) => {
                          const displayNumber =
                            /^Period\s+0$/i.test((p.name || "").trim()) ||
                            (idx === 0 && p.type === "assembly")
                              ? 0
                              : idx;
                          const rowAccentClass = getNonLessonRowStyle(p);
                          const nonLessonBadge = getNonLessonBadge(p);
                          return (
                            <tr
                              key={p.id || idx}
                              className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition ${rowAccentClass}`}
                            >
                              <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                {displayNumber}
                              </td>
                              <td className="p-3">
                                <div className="space-y-1.5">
                                  <div className="flex flex-col sm:flex-row gap-1.5">
                                    <input
                                      type="text"
                                      value={p.name}
                                      onChange={(e) =>
                                        handlePeriodChange(idx, "name", e.target.value)
                                      }
                                      className="px-3 py-1.5 bg-white dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-700 rounded-lg font-bold text-xs flex-1 min-w-[140px]"
                                    />
                                    <select
                                      aria-label={`Preset name for slot ${displayNumber}`}
                                      value=""
                                      onChange={(e) =>
                                        handlePresetPeriodSelect(idx, e.target.value)
                                      }
                                      className="px-2 py-1.5 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-lg font-bold text-[11px] cursor-pointer"
                                    >
                                      <option value="">▾ Preset...</option>
                                      {PRESET_PERIOD_NAMES.map((preset) => (
                                        <option key={preset} value={preset}>
                                          {preset}
                                        </option>
                                      ))}
                                      {Array.from({ length: 12 }, (_, n) => `Period ${n + 1}`).map(
                                        (pNumName) => (
                                          <option key={pNumName} value={pNumName}>
                                            {pNumName}
                                          </option>
                                        )
                                      )}
                                      <option value="__CUSTOM__">✎ Custom Name...</option>
                                    </select>
                                  </div>
                                  {nonLessonBadge && <div>{nonLessonBadge}</div>}
                                </div>
                              </td>
                              <td className="p-3">
                                <select
                                  value={p.type}
                                  onChange={(e) =>
                                    handlePeriodChange(idx, "type", e.target.value)
                                  }
                                  className="px-3 py-1.5 bg-white dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-700 rounded-lg font-bold text-xs cursor-pointer"
                                >
                                  <option value="assembly">Period 0</option>
                                  <option value="lesson">Lesson Period</option>
                                  <option value="break">Morning / Short Break</option>
                                  <option value="lunch">Lunch Time</option>
                                </select>
                              </td>
                              <td className="p-3">
                                {idx === 0 ? (
                                  <input
                                    type="time"
                                    value={p.startTime}
                                    onChange={(e) =>
                                      handlePeriodChange(idx, "startTime", e.target.value)
                                    }
                                    className="px-3 py-1.5 bg-white dark:bg-slate-950 border-2 border-emerald-500/60 dark:border-emerald-700 rounded-lg font-mono font-bold text-xs"
                                  />
                                ) : (
                                  <span className="px-3 py-1.5 inline-block bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-bold text-xs text-slate-700 dark:text-slate-300">
                                    {formatTime24(p.startTime)}
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  min="5"
                                  max="180"
                                  value={p.durationMinutes}
                                  onChange={(e) =>
                                    handlePeriodChange(
                                      idx,
                                      "durationMinutes",
                                      parseInt(e.target.value) || 0
                                    )
                                  }
                                  className="w-20 px-3 py-1.5 bg-white dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-xs text-center"
                                />
                              </td>
                              <td className="p-3 font-mono font-black text-emerald-600 dark:text-emerald-400">
                                {formatTime24(p.startTime)} – {formatTime24(p.endTime)} ⏰
                              </td>
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => removePeriod(idx)}
                                  className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-bold text-xs cursor-pointer border border-red-300"
                                >
                                  ✕ Remove
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* PART B: SPECIAL EVENTS (CPD, SPORTS, MEETINGS) */}
                <div className="space-y-4 pt-4 border-t-2 border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h3 className="text-base font-black text-amber-600 dark:text-amber-400">
                        ⚡ Special School Events (Meetings, CPD, Sports & Extra-curriculars)
                      </h3>
                      <p className="text-xs opacity-75 mt-0.5">
                        Configure start/end times, multi-period spans, day frequency (All Days / 1
                        Day / Chosen Days), and class scope.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSpecialEventsSaved ? (
                        <>
                          <button
                            type="button"
                            onClick={addSpecialEvent}
                            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition cursor-pointer border border-amber-700 shadow-sm"
                          >
                            + Add Special Event
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveSpecialEvents}
                            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-amber-300 font-black text-xs rounded-xl transition cursor-pointer border border-emerald-900 shadow-sm"
                          >
                            💾 Save Special School Events
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsSpecialEventsSaved(false)}
                          className="px-4 py-2 bg-blue-900 hover:bg-blue-950 text-amber-300 font-black text-xs rounded-xl transition cursor-pointer border border-blue-950 shadow-sm"
                        >
                          ✏️ Edit / Update Special Events
                        </button>
                      )}
                    </div>
                  </div>
                  {isSpecialEventsSaved ? (
                    <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-2xl border-2 border-emerald-300 dark:border-emerald-800 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                          ✓ Saved {specialEvents.length} Special School Event(s) for [
                          {currentLevelTitle}]
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsSpecialEventsSaved(false)}
                          className="text-[11px] font-bold underline text-blue-900 dark:text-amber-300 cursor-pointer"
                        >
                          Open to Edit / Update
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {specialEvents.map((ev: any, idx: number) => (
                          <span
                            key={ev.id || idx}
                            className="px-3 py-1 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl text-[11px] font-bold"
                          >
                            {ev.name || ev.type || "Event"} •{" "}
                            {ev.dayMode === "all"
                              ? "All Days"
                              : ev.days && ev.days.length > 0
                              ? ev.days.join(", ")
                              : ev.day || "Monday"}{" "}
                            • {formatTime24(ev.startTime)}–{formatTime24(ev.endTime)}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {specialEvents.map((ev, eIdx) => {
                        const currentDayMode = ev.dayMode || "single";
                        const chosenDaysList: string[] = ev.days || (ev.day ? [ev.day] : []);
                        const coveredPeriodsList: string[] = ev.coveredPeriods || [];
                        const matchedPeriods = periods.filter((p: any, idx: number) =>
                          coveredPeriodsList.includes(p.name || `Slot ${idx + 1}`)
                        );
                        const hasSelectedPeriods = matchedPeriods.length > 0;
                        const derivedStart = hasSelectedPeriods
                          ? formatTime24(matchedPeriods[0].startTime)
                          : formatTime24(ev.startTime || "08:00");
                        const derivedEnd = hasSelectedPeriods
                          ? formatTime24(
                              matchedPeriods[matchedPeriods.length - 1].endTime ||
                                calculateEndTime(
                                  matchedPeriods[matchedPeriods.length - 1].startTime,
                                  matchedPeriods[matchedPeriods.length - 1].durationMinutes
                                )
                            )
                          : formatTime24(
                              ev.endTime ||
                                calculateEndTime(
                                  ev.startTime || "08:00",
                                  Number(ev.durationMinutes || 40)
                                )
                            );
                        return (
                          <div
                            key={ev.id || eIdx}
                            className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border-2 border-amber-200 dark:border-slate-800 space-y-3"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <span className="text-xs font-black text-amber-700 dark:text-amber-300">
                                {ev.name || ev.type || "Special Event"}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeSpecialEvent(eIdx)}
                                className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-xs font-bold cursor-pointer border border-red-300"
                                title="Remove Event"
                              >
                                ✕ Remove
                              </button>
                            </div>
                            <div
                              className={`grid grid-cols-1 ${
                                hasSelectedPeriods ? "sm:grid-cols-2" : "sm:grid-cols-4"
                              } gap-2 text-xs`}
                            >
                              <div>
                                <span className="text-[10px] font-bold opacity-75 block mb-1">
                                  Type:
                                </span>
                                <select
                                  value={ev.type || ev.name || "Assembly"}
                                  onChange={(e) => handleActivityTypeSelect(eIdx, e.target.value)}
                                  className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold cursor-pointer"
                                >
                                  <option value="Assembly">Assembly</option>
                                  <option value="Staff Meeting">Staff Meeting</option>
                                  <option value="CPD Training">CPD Training</option>
                                  <option value="Sports & Games">Sports & Games</option>
                                  {Array.from(
                                    new Set([
                                      ...customActivityTypes,
                                      ...(ev.type &&
                                      ![
                                        "Assembly",
                                        "Staff Meeting",
                                        "CPD Training",
                                        "Sports & Games",
                                        "assembly",
                                        "meeting",
                                        "cpd",
                                        "sport",
                                      ].includes(ev.type)
                                        ? [ev.type]
                                        : []),
                                    ])
                                  ).map((customAct) => (
                                    <option key={customAct} value={customAct}>
                                      {customAct}
                                    </option>
                                  ))}
                                  <option value="__ADD_CUSTOM__">
                                    + Add Custom Activity Name...
                                  </option>
                                </select>
                              </div>
                              {hasSelectedPeriods ? (
                                <div>
                                  <span className="text-[10px] font-bold opacity-75 block mb-1">
                                    Period Time (From Selected Periods):
                                  </span>
                                  <div className="w-full px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-lg font-mono font-black text-emerald-700 dark:text-emerald-400">
                                    {derivedStart} – {derivedEnd}
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div>
                                    <span className="text-[10px] font-bold opacity-75 block mb-1">
                                      Start Time (24h):
                                    </span>
                                    <input
                                      type="time"
                                      value={ev.startTime || "08:00"}
                                      onChange={(e) =>
                                        handleEventChange(eIdx, "startTime", e.target.value)
                                      }
                                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                                    />
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-bold opacity-75 block mb-1">
                                      Duration (Min):
                                    </span>
                                    <input
                                      type="number"
                                      min="5"
                                      max="300"
                                      value={ev.durationMinutes || 40}
                                      onChange={(e) =>
                                        handleEventChange(
                                          eIdx,
                                          "durationMinutes",
                                          parseInt(e.target.value) || 0
                                        )
                                      }
                                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                                    />
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-bold opacity-75 block mb-1">
                                      End Time (24h):
                                    </span>
                                    <div className="w-full px-2 py-1.5 bg-slate-200/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-black text-emerald-700 dark:text-emerald-400">
                                      {derivedEnd}
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>
                            <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-black uppercase text-slate-500">
                                  Day Schedule:
                                </span>
                                <div className="flex gap-1.5">
                                  {[
                                    { id: "all", label: "All Days" },
                                    { id: "single", label: "1 Day" },
                                    { id: "chosen", label: "Chosen Days" },
                                  ].map((mode) => (
                                    <button
                                      key={mode.id}
                                      type="button"
                                      onClick={() => handleEventChange(eIdx, "dayMode", mode.id)}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                        currentDayMode === mode.id
                                          ? "bg-amber-600 text-white border-amber-500"
                                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                                      }`}
                                    >
                                      {mode.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              {currentDayMode === "single" && (
                                <select
                                  value={ev.day || workingDays[0] || "Monday"}
                                  onChange={(e) => handleEventChange(eIdx, "day", e.target.value)}
                                  className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold text-xs"
                                >
                                  {workingDays.map((d) => (
                                    <option key={d} value={d}>
                                      {d}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {currentDayMode === "chosen" && (
                                <div className="flex flex-wrap gap-1.5">
                                  {workingDays.map((d) => {
                                    const active = chosenDaysList.includes(d);
                                    return (
                                      <button
                                        key={d}
                                        type="button"
                                        onClick={() => toggleEventChosenDay(eIdx, d)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                          active
                                            ? "bg-blue-900 text-amber-300 border-blue-800"
                                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                                        }`}
                                      >
                                        {active ? `✓ ${d}` : d}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              {currentDayMode === "all" && (
                                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                  Applies to all active working days ({workingDays.join(", ")}).
                                </div>
                              )}
                            </div>
                            <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                              <span className="text-[10px] font-black uppercase text-slate-500 block">
                                Covered Periods (Select 1 or more periods this activity spans):
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {periods.map((p: any, pIdx: number) => {
                                  const pLabel = p.name || `Slot ${pIdx + 1}`;
                                  const selected = coveredPeriodsList.includes(pLabel);
                                  return (
                                    <button
                                      key={p.id || pLabel}
                                      type="button"
                                      onClick={() => toggleEventCoveredPeriod(eIdx, pLabel)}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                        selected
                                          ? "bg-indigo-700 text-white border-indigo-600"
                                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                                      }`}
                                    >
                                      {selected ? `✓ ${pLabel}` : pLabel}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-black uppercase text-slate-500">
                                  Applies To:
                                </span>
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEventAllClasses(eIdx, true)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                      (ev.affectedClasses || "all") === "all"
                                        ? "bg-emerald-700 text-white border-emerald-600"
                                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                                    }`}
                                  >
                                    All Classes ({currentLevelTitle})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleEventChange(eIdx, "affectedClasses", "specific")
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                      ev.affectedClasses === "specific"
                                        ? "bg-blue-900 text-amber-300 border-blue-800"
                                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                                    }`}
                                  >
                                    Chosen Classes
                                  </button>
                                </div>
                              </div>
                              {ev.affectedClasses === "specific" && (
                                <div className="space-y-1.5 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-bold text-slate-500">
                                      Select specific classes to include (leave others unchecked):
                                    </span>
                                    <div className="flex gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setEventAllClasses(eIdx, true)}
                                        className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded text-[10px] font-bold cursor-pointer"
                                      >
                                        Select All
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEventAllClasses(eIdx, false)}
                                        className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-[10px] font-bold cursor-pointer"
                                      >
                                        Clear All
                                      </button>
                                    </div>
                                  </div>
                                  {levelClassOptions.length === 0 ? (
                                    <div className="text-[10px] opacity-75 italic">
                                      No classes found for {currentLevelTitle} yet. Add subjects or
                                      allocations first.
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap gap-1.5">
                                      {levelClassOptions.map((clsName) => {
                                        const isChecked = (ev.selectedClasses || []).includes(
                                          clsName
                                        );
                                        return (
                                          <button
                                            key={clsName}
                                            type="button"
                                            onClick={() => toggleEventTargetClass(eIdx, clsName)}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                              isChecked
                                                ? "bg-indigo-700 text-white border-indigo-600"
                                                : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                                            }`}
                                          >
                                            {isChecked ? `✓ ${clsName}` : clsName}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* PART C: BLOCK PERIODS ON SPECIFIC DAYS FOR THE SELECTED LEVEL */}
                <div className="space-y-4 pt-4 border-t-2 border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h3 className="text-base font-black text-rose-600 dark:text-rose-400">
                        🚫 Block Periods on Specific Days for [{currentLevelTitle}]
                      </h3>
                      <p className="text-xs opacity-75 mt-0.5">
                        Block one or more periods on a single day, chosen days, or all days for the
                        selected level.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isBlockedSlotsSaved ? (
                        <>
                          <button
                            type="button"
                            onClick={addBlockedSlot}
                            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition cursor-pointer border border-rose-700 shadow-sm"
                          >
                            + Block Period(s)
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveBlockedSlots}
                            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-amber-300 font-black text-xs rounded-xl transition cursor-pointer border border-emerald-900 shadow-sm"
                          >
                            💾 Save Blocked Periods
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsBlockedSlotsSaved(false)}
                          className="px-4 py-2 bg-blue-900 hover:bg-blue-950 text-amber-300 font-black text-xs rounded-xl transition cursor-pointer border border-blue-950 shadow-sm"
                        >
                          ✏️ Edit / Update Blocked Periods
                        </button>
                      )}
                    </div>
                  </div>
                  {isBlockedSlotsSaved ? (
                    <div className="p-4 bg-rose-50/70 dark:bg-rose-950/30 rounded-2xl border-2 border-rose-300 dark:border-rose-800 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-rose-800 dark:text-rose-300">
                          ✓ Saved {blockedSlots.length} Blocked Period Rule(s) for [
                          {currentLevelTitle}]
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsBlockedSlotsSaved(false)}
                          className="text-[11px] font-bold underline text-blue-900 dark:text-amber-300 cursor-pointer"
                        >
                          Open to Edit / Update
                        </button>
                      </div>
                      {blockedSlots.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {blockedSlots.map((bSlot: any, idx: number) => (
                            <span
                              key={bSlot.id || idx}
                              className="px-3 py-1 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-xl text-[11px] font-bold"
                            >
                              {bSlot.reason || "Blocked Slot"} •{" "}
                              {bSlot.dayMode === "all"
                                ? "All Days"
                                : bSlot.days && bSlot.days.length > 0
                                ? bSlot.days.join(", ")
                                : bSlot.day || "Monday"}{" "}
                              • {(bSlot.periodNames || []).join(", ") || "No periods selected"}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : blockedSlots.length === 0 ? (
                    <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-xs opacity-75 text-center">
                      No blocked periods configured for [{currentLevelTitle}] yet. Click
                      &ldquo;+ Block Period(s)&rdquo; to block specific slots.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {blockedSlots.map((bSlot, bIdx) => {
                        const bDayMode = bSlot.dayMode || "single";
                        const bDays: string[] = bSlot.days || (bSlot.day ? [bSlot.day] : []);
                        const bPeriods: string[] = bSlot.periodNames || [];
                        return (
                          <div
                            key={bSlot.id || bIdx}
                            className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border-2 border-rose-200 dark:border-slate-800 space-y-3"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <input
                                type="text"
                                value={bSlot.reason || ""}
                                onChange={(e) =>
                                  updateBlockedSlot(bIdx, "reason", e.target.value)
                                }
                                placeholder="Reason (e.g., CPD, Staff Meeting, Exam)"
                                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold text-xs flex-1"
                              />
                              <button
                                type="button"
                                onClick={() => removeBlockedSlot(bIdx)}
                                className="px-2.5 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-bold cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-black uppercase text-slate-500">
                                  Days to Block:
                                </span>
                                <div className="flex gap-1.5">
                                  {[
                                    { id: "all", label: "All Days" },
                                    { id: "single", label: "1 Day" },
                                    { id: "chosen", label: "Chosen Days" },
                                  ].map((m) => (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => updateBlockedSlot(bIdx, "dayMode", m.id)}
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                        bDayMode === m.id
                                          ? "bg-rose-600 text-white border-rose-500"
                                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                                      }`}
                                    >
                                      {m.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              {bDayMode === "single" && (
                                <select
                                  value={bSlot.day || workingDays[0] || "Monday"}
                                  onChange={(e) => updateBlockedSlot(bIdx, "day", e.target.value)}
                                  className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold text-xs"
                                >
                                  {workingDays.map((d) => (
                                    <option key={d} value={d}>
                                      {d}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {bDayMode === "chosen" && (
                                <div className="flex flex-wrap gap-1.5">
                                  {workingDays.map((d) => {
                                    const active = bDays.includes(d);
                                    return (
                                      <button
                                        key={d}
                                        type="button"
                                        onClick={() => toggleBlockedSlotDay(bIdx, d)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                          active
                                            ? "bg-rose-600 text-white border-rose-500"
                                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                                        }`}
                                      >
                                        {active ? `✓ ${d}` : d}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            <div className="space-y-1.5">
                              <span className="text-[10px] font-black uppercase text-slate-500 block">
                                Blocked Periods (Select 1 or more periods for [{currentLevelTitle}]):
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {periods.map((p: any, pIdx: number) => {
                                  const pLabel = p.name || `Slot ${pIdx + 1}`;
                                  const isBlocked = bPeriods.includes(pLabel);
                                  return (
                                    <button
                                      key={p.id || pLabel}
                                      type="button"
                                      onClick={() => toggleBlockedSlotPeriod(bIdx, pLabel)}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                                        isBlocked
                                          ? "bg-rose-700 text-white border-rose-600"
                                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                                      }`}
                                    >
                                      {isBlocked ? `🚫 ${pLabel}` : pLabel}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: TEACHER WORKLOADS & UNIQUE TEACHER COLORS */}
            {activeTab === 3 && (
              <div className="space-y-6">
                <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex justify-between items-center">
                  <div>
                    <h3 className="text-lg font-black text-indigo-700 dark:text-indigo-400">
                      👥 Teacher Workloads & Timetable Subject Colors for [{currentLevelTitle}]
                    </h3>
                    <p className="text-xs opacity-75 mt-1">
                      Assign weekly periods and pick a unique color for each teacher so their
                      subjects stand out clearly in the timetable.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 px-3 py-1.5 rounded-xl border border-indigo-300 font-bold">
                    👥 {teachersList.length} Total Staff
                  </span>
                </div>
                {teachersList.length === 0 ? (
                  <div className="p-6 bg-amber-100 border-2 border-amber-400 text-amber-900 rounded-2xl space-y-2">
                    <h4 className="text-xs font-black uppercase">⚠️ No Staff Members Found</h4>
                    <p className="text-xs">
                      Please register your teachers in the Staff Directory first.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {teachersList.map((teacher, tIdx) => {
                      const teacherNameStr = (teacher.name || teacher.fullName || "")
                        .trim()
                        .toLowerCase();
                      const teacherKey = String(
                        teacher.id || teacher.name || teacher.fullName || tIdx
                      );
                      const activeColor = getTeacherColor(teacherKey, tIdx);
                      const allTeacherAllocs = allocationsList.filter((a: any) => {
                        const aTeacherName = (a.teacherName || "").trim().toLowerCase();
                        const aTeacherId = String(a.teacherId || "");
                        const tId = String(teacher.id || "");
                        const matchesId = tId && aTeacherId && tId === aTeacherId;
                        const matchesName =
                          teacherNameStr &&
                          aTeacherName &&
                          (teacherNameStr === aTeacherName ||
                            teacherNameStr.includes(aTeacherName) ||
                            aTeacherName.includes(teacherNameStr));
                        return matchesId || matchesName;
                      });
                      const teacherAllocs = allTeacherAllocs.filter((a: any) =>
                        matchesSelectedLevel(a.level, a.classStream || a.class)
                      );
                      if (teacherAllocs.length === 0) return null;
                      const teacherDisplayName = teacher.name || teacher.fullName || "Teacher";
                      return (
                        <div
                          key={teacher.id || teacherNameStr}
                          style={{ borderColor: activeColor }}
                          className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border-2 space-y-3 shadow-sm"
                        >
                          <div className="flex items-center space-x-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                            {teacher.photoUrl ? (
                              <img
                                src={teacher.photoUrl}
                                alt=""
                                style={{ borderColor: activeColor }}
                                className="w-10 h-10 rounded-full object-cover border-2 flex-shrink-0"
                              />
                            ) : (
                              <div
                                style={{ backgroundColor: activeColor }}
                                className="w-10 h-10 rounded-full text-white flex items-center justify-center font-black text-xs flex-shrink-0"
                              >
                                {teacherDisplayName.substring(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm font-black text-slate-900 dark:text-slate-100 truncate">
                                {teacherDisplayName}
                              </h4>
                              <p className="text-[10px] opacity-75 font-mono">
                                {teacher.role || "Staff"} • {teacher.phone || "No phone"}
                              </p>
                            </div>
                            <label
                              title="Choose unique subject color for this teacher"
                              className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer text-[10px] font-bold"
                            >
                              <span>Color:</span>
                              <input
                                type="color"
                                value={activeColor}
                                onChange={(e) =>
                                  handleTeacherColorChange(teacherKey, e.target.value)
                                }
                                className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                              />
                            </label>
                            <div className="text-right">
                              <span className="px-2.5 py-1 bg-amber-500/20 text-amber-600 dark:text-amber-300 font-mono font-black text-[10px] rounded-lg border border-amber-500/40 block">
                                🔥{" "}
                                {teacherAllocs.reduce((sum: number, alloc: any) => {
                                  const cName = alloc.classStream || alloc.class || "Class";
                                  const sName = alloc.subjectName || alloc.subject || "Subject";
                                  const rKey = `${cName}_${sName}`;
                                  const r = subjectRules[rKey];
                                  return (
                                    sum +
                                    (r
                                      ? Number(r.weeklyPeriods || 0)
                                      : Number(alloc.weeklyPeriods || 5))
                                  );
                                }, 0)}{" "}
                                Periods / Wk
                              </span>
                              <span className="text-[9px] opacity-75 font-mono mt-0.5 block">
                                {teacherAllocs.length} Subjects
                              </span>
                            </div>
                          </div>
                          <div className="space-y-2">
                            {teacherAllocs.map((alloc: any, aIdx: number) => {
                              const cName = alloc.classStream || alloc.class || "Class";
                              const sName = alloc.subjectName || alloc.subject || "Subject";
                              const ruleKey = `${cName}_${sName}`;
                              const currentRule = subjectRules[ruleKey] || { weeklyPeriods: 5 };
                              const updateWeeklyPeriods = (val: number) => {
                                const updated = {
                                  ...subjectRules,
                                  [ruleKey]: {
                                    ...currentRule,
                                    weeklyPeriods: val,
                                    teacherId: teacher.id || teacherDisplayName,
                                    teacherName: teacherDisplayName,
                                    teacherColor: activeColor,
                                    classStream: cName,
                                    subjectName: sName,
                                  },
                                };
                                setSubjectRules(updated);
                                triggerUpdate({ subjectRules: updated });
                              };
                              return (
                                <div
                                  key={aIdx}
                                  style={{ borderLeftColor: activeColor, borderLeftWidth: "4px" }}
                                  className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-3"
                                >
                                  <div>
                                    <span className="text-xs font-black block text-slate-900 dark:text-slate-100">
                                      {sName}
                                    </span>
                                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                                      Class: {cName}
                                    </span>
                                  </div>
                                  <div className="flex items-center space-x-2">
                                    <span className="text-[10px] font-bold opacity-75">
                                      Weekly Lessons:
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      max="15"
                                      value={currentRule.weeklyPeriods}
                                      onChange={(e) =>
                                        updateWeeklyPeriods(parseInt(e.target.value) || 0)
                                      }
                                      className="w-16 px-2.5 py-1 bg-slate-100 dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-700 rounded-lg text-center font-bold font-mono text-xs"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: SUBJECT RESTRICTIONS */}
            {activeTab === 4 && (
              <div className="space-y-6">
                <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex justify-between items-center">
                  <div>
                    <h3 className="text-lg font-black text-amber-600 dark:text-amber-400">
                      🔒 Subject-Specific Day & Period Restrictions for [{currentLevelTitle}]
                    </h3>
                    <p className="text-xs opacity-75 mt-1">
                      Select a class stream below to configure custom day and period rules.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-3 py-1.5 rounded-xl border border-amber-300 font-bold">
                    ⚡ Custom Scheduling
                  </span>
                </div>
                {Object.keys(subjectRules).length === 0 ? (
                  <div className="p-6 bg-slate-50 dark:bg-slate-950 rounded-2xl border-2 border-dashed border-amber-300 text-center space-y-3">
                    <span className="text-2xl">🏫</span>
                    <h4 className="text-xs font-black uppercase text-amber-600">
                      No Subjects Assigned for [{currentLevelTitle}]
                    </h4>
                    <p className="text-xs opacity-75">
                      Would you like to quickly initialize default subjects for this level?
                    </p>
                    <button
                      type="button"
                      onClick={handleQuickAddLevelSubjects}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow-sm"
                    >
                      ⚡ Quick Add Default Subjects for {currentLevelTitle}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center gap-3 p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border-2 border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-black uppercase text-amber-600 dark:text-amber-400">
                        Filter by Class Stream:
                      </span>
                      <select
                        value={selectedClassFilter}
                        onChange={(e) => setSelectedClassFilter(e.target.value)}
                        className="px-4 py-2 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-xl font-bold text-xs cursor-pointer flex-1 min-w-[200px]"
                      >
                        <option value="">-- Select a Class Stream --</option>
                        {levelClassOptions.map((cName: string) => (
                          <option key={cName} value={cName}>
                            Class: {cName}
                          </option>
                        ))}
                      </select>
                    </div>
                    {selectedClassFilter === "" ? (
                      <div className="p-8 bg-slate-50 dark:bg-slate-950 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
                        <span className="text-2xl">☝️</span>
                        <h4 className="text-xs font-black uppercase text-slate-600 dark:text-slate-400">
                          No Class Selected
                        </h4>
                        <p className="text-xs opacity-75">
                          Please choose a class stream from the dropdown above to view and configure
                          its scheduling rules.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4">
                        {Object.entries(subjectRules)
                          .filter(([_, ruleData]: [string, any]) =>
                            matchesSelectedLevel(ruleData.level, ruleData.classStream)
                          )
                          .filter(
                            ([_, ruleData]: [string, any]) =>
                              normalizeClassName(ruleData.classStream || "") === selectedClassFilter
                          )
                          .map(([ruleKey, ruleData]: [string, any]) => {
                            const sName = ruleData.subjectName || "Subject";
                            const cName = ruleData.classStream || "Class";
                            const currentRestr = subjectDayPeriodRestrictions[ruleKey] || {
                              days: [],
                              periods: [],
                            };
                            const toggleDay = (day: string) => {
                              const currentDays = currentRestr.days || [];
                              const updatedDays = currentDays.includes(day)
                                ? currentDays.filter((d: string) => d !== day)
                                : [...currentDays, day];
                              const updated = {
                                ...subjectDayPeriodRestrictions,
                                [ruleKey]: { ...currentRestr, days: updatedDays },
                              };
                              setSubjectDayPeriodRestrictions(updated);
                              triggerUpdate({ subjectDayPeriodRestrictions: updated });
                            };
                            const togglePeriod = (pId: string) => {
                              const currentPeriods = currentRestr.periods || [];
                              const updatedPeriods = currentPeriods.includes(pId)
                                ? currentPeriods.filter((p: string) => p !== pId)
                                : [...currentPeriods, pId];
                              const updated = {
                                ...subjectDayPeriodRestrictions,
                                [ruleKey]: { ...currentRestr, periods: updatedPeriods },
                              };
                              setSubjectDayPeriodRestrictions(updated);
                              triggerUpdate({ subjectDayPeriodRestrictions: updated });
                            };
                            return (
                              <div
                                key={ruleKey}
                                className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 space-y-3"
                              >
                                <div className="flex justify-between items-center">
                                  <div>
                                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 block">
                                      {sName}
                                    </span>
                                    <span className="text-[10px] font-bold opacity-75 uppercase">
                                      Class: {cName}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 px-2.5 py-1 rounded-lg">
                                    {currentRestr.days?.length > 0 ||
                                    currentRestr.periods?.length > 0
                                      ? "⚡ Restricted"
                                      : "🌐 Any Day / Period"}
                                  </span>
                                </div>
                                <div className="space-y-1.5 pt-1">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                    Allowed Teaching Days (Active Operating Days Only):
                                  </span>
                                  <div className="flex flex-wrap gap-2">
                                    {workingDays.map((day: string) => {
                                      const isAllowed = currentRestr.days?.includes(day);
                                      return (
                                        <button
                                          key={day}
                                          type="button"
                                          onClick={() => toggleDay(day)}
                                          className={`px-3 py-1.5 rounded-lg font-bold text-[10px] transition cursor-pointer border ${
                                            isAllowed
                                              ? "bg-amber-500 text-white border-amber-400 shadow-sm"
                                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                          }`}
                                        >
                                          {isAllowed ? `✓ ${day}` : day}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                                <div className="space-y-1.5 pt-1">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                    Allowed Period Slots (Leave blank for all periods):
                                  </span>
                                  <div className="flex flex-wrap gap-2">
                                    {periods
                                      .filter((p: any) => p.type === "lesson")
                                      .map((p: any) => {
                                        const isAllowed = currentRestr.periods?.includes(
                                          p.id || p.name
                                        );
                                        return (
                                          <button
                                            key={p.id || p.name}
                                            type="button"
                                            onClick={() => togglePeriod(p.id || p.name)}
                                            className={`px-3 py-1.5 rounded-lg font-bold text-[10px] transition cursor-pointer border ${
                                              isAllowed
                                                ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                            }`}
                                          >
                                            {isAllowed
                                              ? `✓ ${p.name} (${p.startTime})`
                                              : `${p.name} (${p.startTime})`}
                                          </button>
                                        );
                                      })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}