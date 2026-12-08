"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase"; // <-- Adjust path to match your Firebase config file

// Import Modular Rooms
import TimetableMenuRoom from "./timetable/TimetableMenuRoom";
import TimetableRulesRoom from "./timetable/TimetableRulesRoom";
import TimetableGeneratorRoom from "./timetable/TimetableGeneratorRoom";
import TimetableClassRoom from "./timetable/TimetableClassRoom";
import TimetableTeacherRoom from "./timetable/TimetableTeacherRoom";

type TimetableRoomType = "menu" | "rules" | "generator" | "classView" | "teacherView";

export interface TimetableLevelConfig {
  schoolName?: string;
  academicYear?: string;
  workingDays?: string[];
  rules?: {
    avoidTeacherGaps?: boolean;
    maxConsecutiveTeacherPeriods?: boolean;
    [key: string]: any;
  };
  [key: string]: any;
}

export default function TimetableMasterRoom() {
  const params = useParams();
  const schoolId = ((params.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [schoolName, setSchoolName] = useState<string>("New Generation School");
  const [selectedLevel, setSelectedLevel] = useState<string>("primary");
  const [activeRoom, setActiveRoom] = useState<TimetableRoomType>("menu");

  // Theme & View Mode States (matching your settings pattern)
  const [systemTheme, setSystemTheme] = useState<"light" | "dark" | "system">("light");
  const [globalViewMode, setGlobalViewMode] = useState<"small" | "medium" | "large">("medium");

  const [levelConfigs, setLevelConfigs] = useState<Record<string, TimetableLevelConfig>>({});
  const levelConfigsRef = useRef<Record<string, TimetableLevelConfig>>({});
  levelConfigsRef.current = levelConfigs;

  const schoolNameRef = useRef(schoolName);
  schoolNameRef.current = schoolName;

  const [autoSaveStatus, setAutoSaveStatus] = useState("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadLocalTenantData = useCallback(() => {
    if (typeof window === "undefined") return;
    const curId = schoolIdRef.current;

    const savedName = localStorage.getItem(`school_name_${curId}`);
    if (savedName) setSchoolName(savedName);

    const savedTheme = localStorage.getItem(`school_system_theme_${curId}`);
    if (savedTheme) setSystemTheme(savedTheme as "light" | "dark" | "system");

    const savedViewMode = localStorage.getItem(`school_global_view_mode_${curId}`);
    if (savedViewMode) setGlobalViewMode(savedViewMode as "small" | "medium" | "large");

    const savedConfigs = localStorage.getItem(`timetable_room_configs_${curId}`);
    if (savedConfigs) {
      try {
        const parsed = JSON.parse(savedConfigs);
        setLevelConfigs(parsed);
        levelConfigsRef.current = parsed;
      } catch (e) {}
    }
  }, []);

  useEffect(() => {
    loadLocalTenantData();
    const handleUpdate = () => loadLocalTenantData();
    window.addEventListener("schoolSettingsUpdated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("schoolSettingsUpdated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [schoolId, loadLocalTenantData]);

  // Real-time Cloud Firestore sync for timetable configs & general school settings
  useEffect(() => {
    const curId = schoolIdRef.current;

    const timetableDocRef = doc(db, "schools", curId, "settings", "timetable");
    const unsubscribeTimetable = onSnapshot(
      timetableDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.levelConfigs && typeof data.levelConfigs === "object") {
            setLevelConfigs(data.levelConfigs);
            levelConfigsRef.current = data.levelConfigs;
            if (typeof window !== "undefined") {
              localStorage.setItem(
                `timetable_room_configs_${curId}`,
                JSON.stringify(data.levelConfigs)
              );
            }
          }
          if (typeof data.schoolName === "string" && data.schoolName.trim()) {
            setSchoolName(data.schoolName);
            if (typeof window !== "undefined") {
              localStorage.setItem(`school_name_${curId}`, data.schoolName);
            }
          }
        }
      },
      (error) => {
        console.error("Firestore timetable settings listener error:", error);
      }
    );

    const generalDocRef = doc(db, "schools", curId, "settings", "general");
    const unsubscribeGeneral = onSnapshot(
      generalDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (typeof data.schoolName === "string" && data.schoolName.trim()) {
            setSchoolName(data.schoolName);
            if (typeof window !== "undefined") {
              localStorage.setItem(`school_name_${curId}`, data.schoolName);
            }
          }
          if (
            data.systemTheme === "light" ||
            data.systemTheme === "dark" ||
            data.systemTheme === "system"
          ) {
            setSystemTheme(data.systemTheme);
            if (typeof window !== "undefined") {
              localStorage.setItem(`school_system_theme_${curId}`, data.systemTheme);
            }
          }
          if (
            data.globalViewMode === "small" ||
            data.globalViewMode === "medium" ||
            data.globalViewMode === "large"
          ) {
            setGlobalViewMode(data.globalViewMode);
            if (typeof window !== "undefined") {
              localStorage.setItem(`school_global_view_mode_${curId}`, data.globalViewMode);
            }
          }
        }
      },
      (error) => {
        console.error("Firestore general settings listener error:", error);
      }
    );

    return () => {
      unsubscribeTimetable();
      unsubscribeGeneral();
    };
  }, [schoolId]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Apply theme & view scaling dynamically to document root (matching your registration room)
  useEffect(() => {
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      if (systemTheme === "dark") {
        root.classList.add("dark");
      } else if (systemTheme === "light") {
        root.classList.remove("dark");
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        if (prefersDark) root.classList.add("dark");
        else root.classList.remove("dark");
      }
      if (globalViewMode === "small") root.style.fontSize = "13px";
      else if (globalViewMode === "large") root.style.fontSize = "17px";
      else root.style.fontSize = "15px";
    }
  }, [systemTheme, globalViewMode]);

  const currentConfig: TimetableLevelConfig = levelConfigs[selectedLevel] || {
    schoolName,
    academicYear: "2026/2027",
    workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    rules: { avoidTeacherGaps: true, maxConsecutiveTeacherPeriods: false },
  };

  const setTimedStatus = (msg: string, durationMs = 2000) => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    setAutoSaveStatus(msg);
    statusTimerRef.current = setTimeout(() => {
      setAutoSaveStatus("");
      statusTimerRef.current = null;
    }, durationMs);
  };

  const persistTimetableConfigs = async (
    targetSchoolId: string,
    configsToSave: Record<string, TimetableLevelConfig>,
    currentSchoolName: string
  ) => {
    try {
      await setDoc(
        doc(db, "schools", targetSchoolId, "settings", "timetable"),
        {
          schoolId: targetSchoolId,
          schoolName: currentSchoolName,
          levelConfigs: configsToSave,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setTimedStatus("Synced to Cloud", 2000);
    } catch (err) {
      console.error("Failed to sync timetable config to Firestore:", err);
      setTimedStatus("Saved locally (offline)", 3000);
    }
  };

  const updateConfig = (updates: Partial<TimetableLevelConfig>) => {
    const curId = schoolIdRef.current;
    const curSchoolName = schoolNameRef.current;
    const baseConfig = levelConfigsRef.current[selectedLevel] || {
      schoolName: curSchoolName,
      academicYear: "2026/2027",
      workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      rules: { avoidTeacherGaps: true, maxConsecutiveTeacherPeriods: false },
    };

    const updatedLevelData: TimetableLevelConfig = {
      ...baseConfig,
      ...updates,
      schoolName: curSchoolName,
    };

    const newConfigs: Record<string, TimetableLevelConfig> = {
      ...levelConfigsRef.current,
      [selectedLevel]: updatedLevelData,
    };

    setLevelConfigs(newConfigs);
    levelConfigsRef.current = newConfigs;

    if (typeof window !== "undefined") {
      localStorage.setItem(`timetable_room_configs_${curId}`, JSON.stringify(newConfigs));
    }

    setAutoSaveStatus("Saving...");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      persistTimetableConfigs(curId, newConfigs, curSchoolName);
    }, 350);
  };

  const roomsList: { id: TimetableRoomType; label: string }[] = [
    { id: "menu", label: "🏠 Hub" },
    { id: "rules", label: "⚙️ Rules" },
    { id: "generator", label: "⚡ Generator" },
    { id: "classView", label: "📖 Classes" },
    { id: "teacherView", label: "👨‍🏫 Teachers" },
  ];

  const handleSelectRoom = (room: string) => {
    if (
      room === "menu" ||
      room === "rules" ||
      room === "generator" ||
      room === "classView" ||
      room === "teacherView"
    ) {
      setActiveRoom(room);
    } else {
      setActiveRoom("menu");
    }
  };

  return (
    <div
      className={`space-y-2 animate-fadeIn pb-12 relative transition-colors duration-300 mt-[-10px] ${
        systemTheme === "dark" ? "bg-slate-950 text-slate-100" : "text-slate-900"
      }`}
    >
      {/* THEME-RESPONSIVE COMPACT TOP BAR */}
      <div
        className={`p-2.5 md:px-4 rounded-2xl border-2 shadow-xs flex flex-wrap justify-between items-center gap-2 transition-colors ${
          systemTheme === "dark"
            ? "bg-slate-900 border-slate-700 text-slate-100"
            : "bg-white border-blue-200 text-slate-900"
        }`}
      >
        {/* Horizontal Room Tabs */}
        <div className="flex items-center space-x-1.5 overflow-x-auto py-0.5">
          {roomsList.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveRoom(r.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer border ${
                activeRoom === r.id
                  ? systemTheme === "dark"
                    ? "bg-blue-800 text-amber-300 border-blue-600 shadow-xs"
                    : "bg-blue-900 text-amber-300 border-blue-950 shadow-xs"
                  : systemTheme === "dark"
                  ? "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Real-time Auto-Save status badge */}
        <div className="flex items-center space-x-2">
          {autoSaveStatus && (
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                autoSaveStatus.includes("offline")
                  ? "text-amber-700 bg-amber-50 border-amber-300"
                  : systemTheme === "dark"
                  ? "text-emerald-400 bg-emerald-950/50 border-emerald-800"
                  : "text-emerald-700 bg-emerald-50 border-emerald-300"
              }`}
            >
              ☁️ {autoSaveStatus}
            </span>
          )}
        </div>
      </div>

      {/* RENDER ACTIVE MODULAR ROOM */}
      {activeRoom === "menu" && (
        <TimetableMenuRoom onSelectRoom={handleSelectRoom} schoolName={schoolName} />
      )}
      {activeRoom === "rules" && (
        <TimetableRulesRoom
          config={currentConfig}
          onChange={updateConfig}
          selectedLevel={selectedLevel}
          onNext={() => setActiveRoom("generator")}
        />
      )}
      {activeRoom === "generator" && (
        <TimetableGeneratorRoom
          config={currentConfig}
          onChange={updateConfig}
          selectedLevel={selectedLevel}
          onBackToRules={() => setActiveRoom("rules")}
        />
      )}
      {activeRoom === "classView" && (
        <TimetableClassRoom
          config={currentConfig}
          onChange={updateConfig}
          selectedLevel={selectedLevel}
          onBackToGenerator={() => setActiveRoom("generator")}
        />
      )}
      {activeRoom === "teacherView" && (
        <TimetableTeacherRoom
          config={currentConfig}
          selectedLevel={selectedLevel}
          onBackToGenerator={() => setActiveRoom("generator")}
        />
      )}
    </div>
  );
}