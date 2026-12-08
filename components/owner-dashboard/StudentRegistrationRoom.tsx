"use client";
import React, { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase"; // <-- Adjust path to match your Firebase config file

interface Student {
  id: string;
  name: string;
  sdmsCode?: string;
  classStream: string;
  gender: string;
  level: string;
}

interface ClassStreamConfig {
  id: string;
  level: "nursery" | "primary" | "oLevel" | "aLevel";
  name: string;
}

interface LevelGroup {
  levelKey: string;
  levelName: string;
  classes: string[];
}

type AlertZone = "single" | "bulk_paste" | "bulk_save" | "roster";
type AlertKind = "error" | "warning" | "success";

interface LocalAlert {
  zone: AlertZone;
  kind: AlertKind;
  message: string;
}

const LEVEL_METADATA: { key: string; title: string }[] = [
  { key: "nursery", title: "Nursery Level" },
  { key: "primary", title: "Primary Level" },
  { key: "oLevel", title: "Secondary (O-Level)" },
  { key: "aLevel", title: "Secondary (A-Level)" },
];

export default function StudentRegistrationRoom() {
  const params = useParams();
  const schoolId = ((params.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [schoolName, setSchoolName] = useState("New Generation School");
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [levelGroups, setLevelGroups] = useState<LevelGroup[]>([]);
  const [idLabel, setIdLabel] = useState("SDMS Code");

  // Theme & View Mode States
  const [systemTheme, setSystemTheme] = useState<"light" | "dark" | "system">("light");
  const [globalViewMode, setGlobalViewMode] = useState<"small" | "medium" | "large">("medium");
  const [activeTab, setActiveTab] = useState<"register" | "roster">("register");

  // Single Student Form State
  const [singleName, setSingleName] = useState("");
  const [singleSdmsCode, setSingleSdmsCode] = useState("");
  const [singleLevel, setSingleLevel] = useState("primary");
  const [singleClass, setSingleClass] = useState("");
  const [singleGender, setSingleGender] = useState("Male");

  // Editing State
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSdmsCode, setEditSdmsCode] = useState("");
  const [editGender, setEditGender] = useState("Male");

  // Deletion Confirmation Modal State
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);

  // Bulk Excel Paste State
  const [bulkLevel, setBulkLevel] = useState("primary");
  const [bulkClass, setBulkClass] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [bulkRows, setBulkRows] = useState<
    { name: string; sdmsCode: string; gender: "Male" | "Female" }[]
  >([]);

  // Roster Viewer Filter
  const [observeLevel, setObserveLevel] = useState("primary");
  const [observeClass, setObserveClass] = useState("");

  // Local Alert State (shown right where the action happens, auto-cleared after 5s)
  const [localAlert, setLocalAlert] = useState<LocalAlert | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeIdLabel = idLabel.trim() || "SDMS Code";

  const showAlert = (zone: AlertZone, kind: AlertKind, message: string) => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    setLocalAlert({ zone, kind, message });
    alertTimerRef.current = setTimeout(() => {
      setLocalAlert(null);
      alertTimerRef.current = null;
    }, 5000);
  };

  const clearAlert = (zone?: AlertZone) => {
    if (!zone || localAlert?.zone === zone) {
      if (alertTimerRef.current) {
        clearTimeout(alertTimerRef.current);
        alertTimerRef.current = null;
      }
      setLocalAlert(null);
    }
  };

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, []);

  const renderLocalAlert = (zone: AlertZone) => {
    if (!localAlert || localAlert.zone !== zone) return null;
    if (localAlert.kind === "success") {
      return (
        <div className="p-4 bg-emerald-100 border-2 border-emerald-500 text-emerald-950 text-xs rounded-2xl font-black shadow-md">
          ✨ {localAlert.message}
        </div>
      );
    }
    return (
      <div className="p-5 bg-red-600 border-4 border-red-950 text-white text-sm rounded-2xl font-black shadow-2xl tracking-wide">
        🛑 {localAlert.message}
      </div>
    );
  };

  const findDuplicateSdmsStudent = (code: string, ignoreStudentId?: string) => {
    const clean = code.trim().toLowerCase();
    if (!clean) return undefined;
    return students.find(
      (s) => s.id !== ignoreStudentId && (s.sdmsCode || "").trim().toLowerCase() === clean
    );
  };

  const handleIdLabelChange = async (newLabel: string) => {
    setIdLabel(newLabel);
    const curId = schoolIdRef.current;
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_student_id_label_${curId}`, newLabel);
    }
    try {
      await setDoc(
        doc(db, "schools", curId, "settings", "registration"),
        { idLabel: newLabel, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to sync ID field label to Firestore:", err);
    }
  };

  const loadTenantData = () => {
    if (typeof window === "undefined") return;
    const curId = schoolIdRef.current;
    const savedName = localStorage.getItem(`school_name_${curId}`);
    if (savedName) setSchoolName(savedName);
    const savedIdLabel = localStorage.getItem(`school_student_id_label_${curId}`);
    if (savedIdLabel !== null) setIdLabel(savedIdLabel);
    const savedTheme = localStorage.getItem(`school_system_theme_${curId}`);
    if (savedTheme) setSystemTheme(savedTheme as any);
    const savedViewMode = localStorage.getItem(`school_global_view_mode_${curId}`);
    if (savedViewMode) setGlobalViewMode(savedViewMode as any);

    const savedLevels = localStorage.getItem(`school_levels_v2_${curId}`);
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

    const savedClasses = localStorage.getItem(`school_classes_${curId}`);
    let parsedClasses: ClassStreamConfig[] = [];
    if (savedClasses) {
      try {
        parsedClasses = JSON.parse(savedClasses);
      } catch (e) {}
    }

    const groupsMap: Record<string, string[]> = {
      nursery: [],
      primary: [],
      oLevel: [],
      aLevel: [],
    };
    parsedClasses.forEach((cls) => {
      if (cls && cls.level && cls.name) {
        if (!groupsMap[cls.level]) groupsMap[cls.level] = [];
        if (!groupsMap[cls.level].includes(cls.name)) {
          groupsMap[cls.level].push(cls.name);
        }
      }
    });

    const activeGroups: LevelGroup[] = [];
    LEVEL_METADATA.forEach((lvlObj) => {
      const lvlKey = lvlObj.key;
      if (levelsConfig[lvlKey]?.enabled) {
        activeGroups.push({
          levelKey: lvlKey,
          levelName: lvlObj.title,
          classes: groupsMap[lvlKey] || [],
        });
      }
    });
    setLevelGroups(activeGroups);

    if (activeGroups.length > 0) {
      if (!activeGroups.some((g) => g.levelKey === singleLevel)) {
        setSingleLevel(activeGroups[0].levelKey);
        setBulkLevel(activeGroups[0].levelKey);
      }
      if (!activeGroups.some((g) => g.levelKey === observeLevel)) {
        setObserveLevel(activeGroups[0].levelKey);
        if (activeGroups[0].classes.length > 0) {
          setObserveClass(activeGroups[0].classes[0]);
        }
      }
    }
  };

  useEffect(() => {
    loadTenantData();
    const handleUpdate = () => {
      loadTenantData();
    };
    window.addEventListener("schoolSettingsUpdated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("schoolSettingsUpdated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  // Real-time listener for Firestore students & registration settings
  useEffect(() => {
    const curId = schoolIdRef.current;
    setLoadingStudents(true);

    const studentsColRef = collection(db, "schools", curId, "students");
    const unsubscribeStudents = onSnapshot(
      studentsColRef,
      (snapshot) => {
        const list: Student[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ""),
            sdmsCode: data.sdmsCode ? String(data.sdmsCode) : "",
            classStream: String(data.classStream || ""),
            gender: String(data.gender || "Male"),
            level: String(data.level || "primary"),
          };
        });
        setStudents(list);
        setLoadingStudents(false);
        if (typeof window !== "undefined") {
          localStorage.setItem(`school_students_${curId}`, JSON.stringify(list));
        }
      },
      (error) => {
        console.error("Firestore students listener error:", error);
        setLoadingStudents(false);
        if (typeof window !== "undefined") {
          const savedStudents = localStorage.getItem(`school_students_${curId}`);
          if (savedStudents) {
            try {
              setStudents(JSON.parse(savedStudents));
            } catch (e) {}
          }
        }
        showAlert(
          "roster",
          "error",
          "BLOCKED: Could not sync live student list from Cloud Firestore. Showing cached data if available."
        );
      }
    );

    const regSettingsRef = doc(db, "schools", curId, "settings", "registration");
    const unsubscribeSettings = onSnapshot(regSettingsRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (typeof data.idLabel === "string") {
          setIdLabel(data.idLabel);
          if (typeof window !== "undefined") {
            localStorage.setItem(`school_student_id_label_${curId}`, data.idLabel);
          }
        }
      }
    });

    return () => {
      unsubscribeStudents();
      unsubscribeSettings();
    };
  }, [schoolId]);

  // Apply theme & view scaling dynamically to document root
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
      root.classList.remove("text-xs", "text-sm", "text-base");
      if (globalViewMode === "small") root.style.fontSize = "13px";
      else if (globalViewMode === "large") root.style.fontSize = "17px";
      else root.style.fontSize = "15px";
    }
  }, [systemTheme, globalViewMode]);

  const handleLevelChangeForSingle = (newLevel: string) => {
    setSingleLevel(newLevel);
    const grp = levelGroups.find((g) => g.levelKey === newLevel);
    if (grp && grp.classes.length > 0) {
      setSingleClass(grp.classes[0]);
    } else {
      setSingleClass("");
    }
  };

  const handleLevelChangeForBulk = (newLevel: string) => {
    setBulkLevel(newLevel);
    const grp = levelGroups.find((g) => g.levelKey === newLevel);
    if (grp && grp.classes.length > 0) {
      setBulkClass(grp.classes[0]);
    } else {
      setBulkClass("");
    }
  };

  useEffect(() => {
    const grp = levelGroups.find((g) => g.levelKey === singleLevel);
    if (grp && grp.classes.length > 0) {
      if (!grp.classes.includes(singleClass)) {
        setSingleClass(grp.classes[0]);
      }
    } else {
      setSingleClass("");
    }
  }, [singleLevel, levelGroups]);

  useEffect(() => {
    const grp = levelGroups.find((g) => g.levelKey === bulkLevel);
    if (grp && grp.classes.length > 0) {
      if (!grp.classes.includes(bulkClass)) {
        setBulkClass(grp.classes[0]);
      }
    } else {
      setBulkClass("");
    }
  }, [bulkLevel, levelGroups]);

  useEffect(() => {
    const grp = levelGroups.find((g) => g.levelKey === observeLevel);
    if (grp && grp.classes.length > 0) {
      if (!grp.classes.includes(observeClass)) {
        setObserveClass(grp.classes[0]);
      }
    } else {
      setObserveClass("");
    }
  }, [observeLevel, levelGroups]);

  const formatStudentName = (rawName: string) => {
    const parts = rawName.trim().replace(/\s+/g, " ").split(" ");
    if (parts.length === 0) return "";
    const surname = parts[0].toUpperCase();
    const rest = parts
      .slice(1)
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
      .join(" ");
    return rest ? `${surname} ${rest}` : surname;
  };

  const handleSingleSdmsChange = (val: string) => {
    setSingleSdmsCode(val);
    const dup = findDuplicateSdmsStudent(val);
    if (dup) {
      showAlert(
        "single",
        "error",
        `BLOCKED: ${activeIdLabel} "${val.trim()}" already belongs to ANOTHER student: ${dup.name} (${dup.classStream}).`
      );
    } else {
      clearAlert("single");
    }
  };

  const handleRegisterSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const curId = schoolIdRef.current;

    if (!singleName.trim()) {
      showAlert("single", "error", "BLOCKED: Please enter the student's full name.");
      return;
    }
    if (!singleClass) {
      showAlert("single", "error", "BLOCKED: Please select a valid class stream.");
      return;
    }
    const cleanSdms = singleSdmsCode.trim();
    const dup = findDuplicateSdmsStudent(cleanSdms);
    if (dup) {
      showAlert(
        "single",
        "error",
        `BLOCKED: Cannot save! ${activeIdLabel} "${cleanSdms}" is already used by ${dup.name} (${dup.classStream}).`
      );
      return;
    }

    const formattedName = formatStudentName(singleName);
    const studentId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newStudent: Student = {
      id: studentId,
      name: formattedName,
      sdmsCode: cleanSdms,
      classStream: singleClass,
      gender: singleGender,
      level: singleLevel,
    };

    setIsSaving(true);
    try {
      await setDoc(doc(db, "schools", curId, "students", studentId), {
        name: formattedName,
        sdmsCode: cleanSdms,
        classStream: singleClass,
        gender: singleGender,
        level: singleLevel,
        schoolId: curId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const activeLevelObj = LEVEL_METADATA.find((l) => l.key === singleLevel);
      showAlert(
        "single",
        "success",
        `Saved ${formattedName} to Cloud Firestore (${singleClass} — ${activeLevelObj?.title || singleLevel})!`
      );
      setSingleName("");
      setSingleSdmsCode("");
    } catch (err) {
      console.error("Failed to register student in Firestore:", err);
      showAlert(
        "single",
        "error",
        "BLOCKED: Failed to save student to Cloud Firestore. Check your connection and permissions."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteStudent = async () => {
    if (isSaving || !deletingStudent) return;
    const curId = schoolIdRef.current;
    const target = deletingStudent;

    setIsSaving(true);
    try {
      await deleteDoc(doc(db, "schools", curId, "students", target.id));
      setDeletingStudent(null);
      showAlert("roster", "success", `Removed ${target.name} from Cloud Firestore.`);
    } catch (err) {
      console.error("Failed to delete student from Firestore:", err);
      showAlert(
        "roster",
        "error",
        `BLOCKED: Could not delete ${target.name} from Cloud Firestore.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = (student: Student) => {
    setEditingStudentId(student.id);
    setEditName(student.name);
    setEditSdmsCode(student.sdmsCode || "");
    setEditGender(student.gender);
    clearAlert("roster");
  };

  const handleEditSdmsChange = (val: string, studentId: string) => {
    setEditSdmsCode(val);
    const dup = findDuplicateSdmsStudent(val, studentId);
    if (dup) {
      showAlert(
        "roster",
        "error",
        `BLOCKED: ${activeIdLabel} "${val.trim()}" already belongs to ANOTHER student: ${dup.name} (${dup.classStream}).`
      );
    } else {
      clearAlert("roster");
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (isSaving) return;
    const curId = schoolIdRef.current;

    if (!editName.trim()) {
      showAlert("roster", "error", "BLOCKED: Student name cannot be empty.");
      return;
    }
    const cleanSdms = editSdmsCode.trim();
    const dup = findDuplicateSdmsStudent(cleanSdms, id);
    if (dup) {
      showAlert(
        "roster",
        "error",
        `BLOCKED: Cannot save! ${activeIdLabel} "${cleanSdms}" already belongs to ${dup.name} (${dup.classStream}).`
      );
      return;
    }

    const formattedName = formatStudentName(editName);
    setIsSaving(true);
    try {
      await updateDoc(doc(db, "schools", curId, "students", id), {
        name: formattedName,
        sdmsCode: cleanSdms,
        gender: editGender,
        updatedAt: serverTimestamp(),
      });
      setEditingStudentId(null);
      showAlert("roster", "success", `Updated ${formattedName} in Cloud Firestore.`);
    } catch (err) {
      console.error("Failed to update student in Firestore:", err);
      showAlert(
        "roster",
        "error",
        "BLOCKED: Failed to save edits to Cloud Firestore."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleParseBulkPaste = () => {
    if (!bulkText.trim()) {
      showAlert(
        "bulk_paste",
        "error",
        "BLOCKED: Please paste student names from Excel into the text area."
      );
      return;
    }
    const lines = bulkText.split(/\r?\n/).filter((l) => l.trim() !== "");
    const parsed = lines.map((line) => {
      const parts = line.split("\t");
      const rawName = parts[0] || "";
      const rawSdms = parts.length > 1 ? parts[1].trim() : "";
      return {
        name: formatStudentName(rawName),
        sdmsCode: rawSdms,
        gender: "Male" as const,
      };
    });
    setBulkRows(parsed);

    const seenInBatch = new Set<string>();
    const duplicatesFound: string[] = [];
    parsed.forEach((r) => {
      const codeKey = r.sdmsCode.trim().toLowerCase();
      if (!codeKey) return;
      const existing = findDuplicateSdmsStudent(r.sdmsCode);
      if (existing || seenInBatch.has(codeKey)) {
        duplicatesFound.push(r.sdmsCode.trim());
      }
      seenInBatch.add(codeKey);
    });

    if (duplicatesFound.length > 0) {
      showAlert(
        "bulk_save",
        "error",
        `BLOCKED BEFORE SAVE: Duplicate ${activeIdLabel} found: ${Array.from(new Set(duplicatesFound)).join(", ")}. Fix duplicate codes before saving.`
      );
    } else {
      showAlert(
        "bulk_paste",
        "success",
        `Successfully parsed ${parsed.length} student rows from clipboard! Review, add ${activeIdLabel}s if needed, and assign genders below.`
      );
    }
  };

  const handleSaveBulkStudents = async () => {
    if (isSaving) return;
    const curId = schoolIdRef.current;

    if (bulkRows.length === 0) {
      showAlert("bulk_save", "error", "BLOCKED: No bulk rows to save.");
      return;
    }
    if (!bulkClass) {
      showAlert("bulk_save", "error", "BLOCKED: Please select a target class stream.");
      return;
    }

    const seenInBatch = new Set<string>();
    const duplicateDetails: string[] = [];
    bulkRows.forEach((row) => {
      const codeKey = (row.sdmsCode || "").trim().toLowerCase();
      if (!codeKey) return;
      const existing = findDuplicateSdmsStudent(row.sdmsCode);
      if (existing) {
        duplicateDetails.push(
          `"${row.sdmsCode.trim()}" (${row.name} matches existing ${existing.name} in ${existing.classStream})`
        );
      } else if (seenInBatch.has(codeKey)) {
        duplicateDetails.push(`"${row.sdmsCode.trim()}" (repeated in pasted list for ${row.name})`);
      }
      seenInBatch.add(codeKey);
    });

    if (duplicateDetails.length > 0) {
      showAlert(
        "bulk_save",
        "error",
        `BLOCKED: Saving stopped! Duplicate ${activeIdLabel}: ${duplicateDetails.join("; ")}.`
      );
      return;
    }

    setIsSaving(true);
    try {
      // Firestore writeBatch supports up to 500 operations per batch
      const chunkSize = 450;
      for (let i = 0; i < bulkRows.length; i += chunkSize) {
        const chunk = bulkRows.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((row, idx) => {
          const studentId = `${Date.now()}_${i + idx}_${Math.random().toString(36).slice(2, 6)}`;
          const studentRef = doc(db, "schools", curId, "students", studentId);
          batch.set(studentRef, {
            name: row.name,
            sdmsCode: (row.sdmsCode || "").trim(),
            classStream: bulkClass,
            gender: row.gender,
            level: bulkLevel,
            schoolId: curId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }

      const activeLevelObj = LEVEL_METADATA.find((l) => l.key === bulkLevel);
      showAlert(
        "bulk_paste",
        "success",
        `Saved ${bulkRows.length} students to Cloud Firestore in ${bulkClass} (${activeLevelObj?.title || bulkLevel})!`
      );
      setBulkRows([]);
      setBulkText("");
    } catch (err) {
      console.error("Failed to batch save bulk students to Firestore:", err);
      showAlert(
        "bulk_save",
        "error",
        "BLOCKED: Failed to save bulk students to Cloud Firestore."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const observedStudents = students
    .filter((s) => s.classStream === observeClass)
    .sort((a, b) => a.name.localeCompare(b.name));
  const femaleObserveCount = observedStudents.filter((s) => s.gender === "Female").length;
  const maleObserveCount = observedStudents.filter((s) => s.gender === "Male").length;

  const handleCopyClassNames = (className: string) => {
    const classStudents = students
      .filter((s) => s.classStream === className)
      .sort((a, b) => a.name.localeCompare(b.name));
    const textList = classStudents
      .map((s, idx) => {
        const codeText = (s.sdmsCode || "").trim() ? s.sdmsCode!.trim() : `No ${activeIdLabel}`;
        return `${idx + 1}. ${s.name} — ${activeIdLabel}: ${codeText}`;
      })
      .join("\n");
    navigator.clipboard.writeText(textList);
    showAlert(
      "roster",
      "success",
      `Copied ${classStudents.length} alphabetically sorted student names with ${activeIdLabel}s for ${className} to clipboard!`
    );
  };

  const currentSingleGroup = levelGroups.find((g) => g.levelKey === singleLevel);
  const currentBulkGroup = levelGroups.find((g) => g.levelKey === bulkLevel);
  const currentObserveGroup = levelGroups.find((g) => g.levelKey === observeLevel);

  return (
    <div
      className={`space-y-8 animate-fadeIn pb-16 relative transition-colors duration-300 ${
        systemTheme === "dark" ? "bg-slate-950 text-slate-100" : "text-slate-900"
      }`}
    >
      {/* DELETION CONFIRMATION MODAL */}
      {deletingStudent && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-red-50 border-4 border-red-600 p-6 md:p-8 rounded-3xl max-w-md w-full shadow-2xl space-y-5 animate-scaleUp text-slate-900">
            <div className="flex items-center space-x-3 text-red-700">
              <span className="text-3xl">⚠️</span>
              <h3 className="text-lg font-black uppercase tracking-wide">
                Danger Zone: Delete Learner
              </h3>
            </div>
            <p className="text-xs font-bold leading-relaxed text-slate-800">
              You are about to permanently remove{" "}
              <span className="underline text-red-700">{deletingStudent.name}</span> from{" "}
              <span className="font-mono">{deletingStudent.classStream}</span> in Cloud Firestore.
              This action cannot be undone!
            </p>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setDeletingStudent(null)}
                className="flex-1 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition cursor-pointer border border-slate-400 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={confirmDeleteStudent}
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl shadow-lg transition cursor-pointer border-2 border-red-800 uppercase tracking-wider disabled:opacity-50"
              >
                {isSaving ? "Deleting..." : "Yes, Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Banner & Mode Switcher */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white p-6 md:p-8 rounded-3xl border-2 border-indigo-500/40 shadow-2xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-md border border-amber-500/40">
            👨‍🎓 Student Registration & Cloud Firestore Sync
          </span>
          <h2 className="text-2xl font-black text-white mt-2">
            Student Admissions & Level Rosters
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Register learners strictly according to your configured academic tiers for {schoolName}.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-[10px] font-black uppercase tracking-wider text-amber-200">
              ID Field Name:
            </label>
            <input
              type="text"
              value={idLabel}
              onChange={(e) => handleIdLabelChange(e.target.value)}
              placeholder="SDMS Code"
              className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-indigo-400/50 text-white text-xs font-mono font-bold outline-none focus:border-amber-400 w-44"
            />
          </div>
        </div>
        <div className="flex space-x-3">
          <button
            type="button"
            onClick={() => setActiveTab("register")}
            className={`px-5 py-2.5 rounded-xl font-black text-xs transition shadow-md cursor-pointer ${
              activeTab === "register"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white border border-amber-400"
                : "bg-slate-900/80 text-slate-200 border border-slate-700 hover:bg-slate-800"
            }`}
          >
            + Register Students
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("roster")}
            className={`px-5 py-2.5 rounded-xl font-black text-xs transition shadow-md cursor-pointer ${
              activeTab === "roster"
                ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white border border-amber-400"
                : "bg-slate-900/80 text-slate-200 border border-slate-700 hover:bg-slate-800"
            }`}
          >
            👀 Observe Class Rosters ({loadingStudents ? "..." : students.length})
          </button>
        </div>
      </div>

      {levelGroups.length === 0 ? (
        <div className="p-6 bg-amber-100 border-2 border-amber-400 text-amber-900 rounded-3xl space-y-3 shadow-md">
          <h3 className="text-sm font-black uppercase">⚠️ No Active Enabled Levels Found</h3>
          <p className="text-xs">
            Please go to **School Profile & Settings**, make sure your levels are checked/ticked
            enabled, add your classes, and click the master **💾 Save All Institutional
            Configurations** button at the bottom.
          </p>
        </div>
      ) : activeTab === "register" ? (
        <div className="space-y-8">
          {/* 1. Single Student Registration Form */}
          <div
            className={`p-6 md:p-8 rounded-3xl border-2 shadow-xl space-y-6 ${
              systemTheme === "dark"
                ? "bg-slate-900 border-slate-700 text-white"
                : "bg-white border-slate-900"
            }`}
          >
            <div className="border-b border-slate-300 pb-3">
              <h3 className="text-base font-black">Single Student Registration (Tiered by Level)</h3>
              <p className="text-xs opacity-75">
                First select the academic level, then choose the corresponding class stream. Names
                format automatically and save directly to Cloud Firestore.
              </p>
            </div>
            <form
              onSubmit={handleRegisterSingle}
              className="grid grid-cols-1 md:grid-cols-6 gap-4"
            >
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Full Student Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. mugisha keza"
                  value={singleName}
                  onChange={(e) => {
                    setSingleName(e.target.value);
                    clearAlert("single");
                  }}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-bold shadow-md outline-none transition ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  {activeIdLabel}
                </label>
                <input
                  type="text"
                  placeholder={`e.g. ${activeIdLabel}-001`}
                  value={singleSdmsCode}
                  onChange={(e) => handleSingleSdmsChange(e.target.value)}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-mono font-bold shadow-md outline-none transition ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Select Level *
                </label>
                <select
                  value={singleLevel}
                  onChange={(e) => handleLevelChangeForSingle(e.target.value)}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-bold shadow-md outline-none transition cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  {levelGroups.map((grp) => (
                    <option key={grp.levelKey} value={grp.levelKey}>
                      {grp.levelName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Class Stream *
                </label>
                <select
                  value={singleClass}
                  onChange={(e) => setSingleClass(e.target.value)}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-bold shadow-md outline-none transition cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  {currentSingleGroup?.classes.length === 0 ? (
                    <option value="">No classes in this level</option>
                  ) : (
                    currentSingleGroup?.classes.map((cls, idx) => (
                      <option key={idx} value={cls}>
                        {cls}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">Gender *</label>
                <select
                  value={singleGender}
                  onChange={(e) => setSingleGender(e.target.value)}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-bold shadow-md outline-none transition cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider cursor-pointer border-2 border-amber-700 disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : "+ Save Learner"}
                </button>
              </div>
            </form>
            {renderLocalAlert("single")}
          </div>

          {/* 2. Bulk Excel Pasting Engine */}
          <div
            className={`p-6 md:p-8 rounded-3xl border-2 shadow-xl space-y-6 ${
              systemTheme === "dark"
                ? "bg-slate-900 border-slate-700 text-white"
                : "bg-white border-slate-900"
            }`}
          >
            <div className="border-b border-slate-300 pb-3">
              <h3 className="text-base font-black">Bulk Excel Paste & Level Segregation</h3>
              <p className="text-xs opacity-75">
                Select the exact tier level and class stream, then paste student names (or two
                columns: Name + {activeIdLabel}) copied directly from Excel.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Target Academic Level *
                </label>
                <select
                  value={bulkLevel}
                  onChange={(e) => handleLevelChangeForBulk(e.target.value)}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-bold shadow-md outline-none transition cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  {levelGroups.map((grp) => (
                    <option key={grp.levelKey} value={grp.levelKey}>
                      {grp.levelName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Target Class Stream *
                </label>
                <select
                  value={bulkClass}
                  onChange={(e) => setBulkClass(e.target.value)}
                  className={`w-full px-4 py-3 border-2 rounded-xl text-xs font-bold shadow-md outline-none transition cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  {currentBulkGroup?.classes.length === 0 ? (
                    <option value="">No classes in this level</option>
                  ) : (
                    currentBulkGroup?.classes.map((cls, idx) => (
                      <option key={idx} value={cls}>
                        {cls}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="flex items-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      .readText()
                      .then((t) => setBulkText(t))
                      .catch(() =>
                        showAlert(
                          "bulk_paste",
                          "error",
                          "BLOCKED: Clipboard read failed. Paste manually into the text box."
                        )
                      );
                  }}
                  className="px-4 py-3 bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold text-xs rounded-xl transition cursor-pointer border-2 border-slate-700 shadow-md"
                >
                  📋 Paste Clipboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkText("");
                    clearAlert("bulk_paste");
                  }}
                  className="px-4 py-3 bg-red-100 hover:bg-red-200 text-red-700 font-bold text-xs rounded-xl transition cursor-pointer border-2 border-red-300"
                >
                  Clear
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase mb-1">
                Paste Excel Column Data Here (Name or Name + Tab + {activeIdLabel})
              </label>
              <textarea
                rows={5}
                placeholder={`Paste student names (or Name and ${activeIdLabel} from two Excel columns), one row per line...`}
                value={bulkText}
                onChange={(e) => {
                  setBulkText(e.target.value);
                  clearAlert("bulk_paste");
                }}
                className={`w-full p-4 border-2 rounded-2xl text-xs font-mono shadow-md outline-none transition ${
                  systemTheme === "dark"
                    ? "bg-slate-950 border-slate-700 text-white"
                    : "bg-white border-slate-900 text-slate-900"
                }`}
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleParseBulkPaste}
                className="px-6 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider cursor-pointer border-2 border-amber-700"
              >
                Process & Preview Rows →
              </button>
            </div>
            {renderLocalAlert("bulk_paste")}

            {/* Bulk Preview Table */}
            {bulkRows.length > 0 && (
              <div className="bg-slate-50 rounded-2xl border-2 border-slate-900 overflow-hidden shadow-inner space-y-4 p-4 text-slate-900">
                <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-300 pb-3">
                  <span className="text-xs font-black text-indigo-700 uppercase">
                    Parsed Rows Preview ({bulkRows.length} Students)
                  </span>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveBulkStudents}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition cursor-pointer border-2 border-emerald-800 disabled:opacity-50"
                  >
                    {isSaving
                      ? "Saving Batch..."
                      : `💾 Save All ${bulkRows.length} Students to ${bulkClass}`}
                  </button>
                </div>
                {renderLocalAlert("bulk_save")}
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-900 text-white text-[10px] uppercase font-black sticky top-0">
                      <tr>
                        <th className="p-3 border-b border-slate-700">#</th>
                        <th className="p-3 border-b border-slate-700">Formatted Name</th>
                        <th className="p-3 border-b border-slate-700">{activeIdLabel}</th>
                        <th className="p-3 border-b border-slate-700">Gender Selector</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300 text-xs">
                      {bulkRows.map((r, idx) => {
                        const existingOwner = r.sdmsCode.trim()
                          ? findDuplicateSdmsStudent(r.sdmsCode)
                          : undefined;
                        const repeatedInBatch =
                          Boolean(r.sdmsCode.trim()) &&
                          bulkRows.some(
                            (other, otherIdx) =>
                              otherIdx !== idx &&
                              other.sdmsCode.trim().toLowerCase() ===
                                r.sdmsCode.trim().toLowerCase()
                          );
                        const isDup = Boolean(existingOwner) || repeatedInBatch;
                        return (
                          <tr key={idx} className="hover:bg-white transition">
                            <td className="p-3 font-mono font-bold">{idx + 1}</td>
                            <td className="p-3 font-black text-slate-900">{r.name}</td>
                            <td className="p-3">
                              <input
                                type="text"
                                placeholder={`Enter ${activeIdLabel}`}
                                value={r.sdmsCode}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  const updated = [...bulkRows];
                                  updated[idx] = { ...updated[idx], sdmsCode: nextVal };
                                  setBulkRows(updated);
                                  const dupOwner = findDuplicateSdmsStudent(nextVal);
                                  const dupBatch =
                                    Boolean(nextVal.trim()) &&
                                    updated.some(
                                      (other, otherIdx) =>
                                        otherIdx !== idx &&
                                        other.sdmsCode.trim().toLowerCase() ===
                                          nextVal.trim().toLowerCase()
                                    );
                                  if (dupOwner) {
                                    showAlert(
                                      "bulk_save",
                                      "error",
                                      `BLOCKED: ${activeIdLabel} "${nextVal.trim()}" already belongs to ${dupOwner.name} (${dupOwner.classStream}).`
                                    );
                                  } else if (dupBatch) {
                                    showAlert(
                                      "bulk_save",
                                      "error",
                                      `BLOCKED: ${activeIdLabel} "${nextVal.trim()}" is duplicated in your pasted list.`
                                    );
                                  } else {
                                    clearAlert("bulk_save");
                                  }
                                }}
                                className={`px-2.5 py-1.5 bg-white border-2 rounded-lg font-mono font-bold text-xs outline-none shadow-sm text-slate-900 w-36 ${
                                  isDup
                                    ? "border-red-600 bg-red-50 text-red-900"
                                    : "border-slate-900 focus:border-amber-600"
                                }`}
                              />
                              {isDup && (
                                <span className="ml-2 text-[10px] font-black text-red-700">
                                  {existingOwner
                                    ? `Used by ${existingOwner.name}`
                                    : "Duplicate in list"}
                                </span>
                              )}
                            </td>
                            <td className="p-3">
                              <select
                                value={r.gender}
                                onChange={(e) => {
                                  const updated = [...bulkRows];
                                  updated[idx].gender = e.target.value as any;
                                  setBulkRows(updated);
                                }}
                                className="px-3 py-1.5 bg-white border-2 border-slate-900 rounded-lg font-bold text-xs focus:border-amber-600 outline-none shadow-sm cursor-pointer text-slate-900"
                              >
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* OBSERVATION / ROSTER VIEWER TAB - ALPHABETICALLY ORDERED (A-Z) */
        <div
          className={`p-6 md:p-8 rounded-3xl border-2 shadow-xl space-y-6 ${
            systemTheme === "dark"
              ? "bg-slate-900 border-slate-700 text-white"
              : "bg-white border-slate-900"
          }`}
        >
          <div className="flex flex-wrap justify-between items-center gap-4 border-b border-slate-300 pb-4">
            <div>
              <h3 className="text-base font-black">
                Class Roster & Observation Hub (Alphabetical A-Z)
              </h3>
              <p className="text-xs opacity-75">
                Learners are automatically sorted in alphabetical order and synced live with Cloud
                Firestore.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {/* 1. Level Filter Dropdown */}
              <div className="flex items-center space-x-2">
                <label className="text-[10px] font-black uppercase">Level:</label>
                <select
                  value={observeLevel}
                  onChange={(e) => setObserveLevel(e.target.value)}
                  className={`px-3 py-2 border-2 rounded-xl text-xs font-bold shadow-md outline-none cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  {levelGroups.map((grp) => (
                    <option key={grp.levelKey} value={grp.levelKey}>
                      {grp.levelName}
                    </option>
                  ))}
                </select>
              </div>
              {/* 2. Class Stream Filter Dropdown */}
              <div className="flex items-center space-x-2">
                <label className="text-[10px] font-black uppercase">Stream:</label>
                <select
                  value={observeClass}
                  onChange={(e) => setObserveClass(e.target.value)}
                  className={`px-3 py-2 border-2 rounded-xl text-xs font-bold shadow-md outline-none cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-slate-900 text-slate-900"
                  }`}
                >
                  {currentObserveGroup?.classes.length === 0 ? (
                    <option value="">No classes</option>
                  ) : (
                    currentObserveGroup?.classes.map((cls, idx) => (
                      <option key={idx} value={cls}>
                        {cls}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <button
                type="button"
                onClick={() => handleCopyClassNames(observeClass)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer border-2 border-indigo-900"
              >
                📋 Copy Sorted Names
              </button>
            </div>
          </div>
          {renderLocalAlert("roster")}

          <div
            className={`rounded-2xl border-2 overflow-hidden shadow-inner ${
              systemTheme === "dark"
                ? "border-slate-700 bg-slate-950"
                : "border-slate-900 bg-slate-50"
            }`}
          >
            <div className="bg-slate-900 text-white px-6 py-3.5 border-b border-slate-700 flex flex-wrap justify-between items-center text-xs font-black uppercase gap-2">
              <span>
                Academic Level:{" "}
                {LEVEL_METADATA.find((l) => l.key === observeLevel)?.title || observeLevel} |
                Stream: {observeClass || "None selected"}
              </span>
              <div className="flex items-center space-x-3 font-mono">
                <span className="text-pink-300 bg-pink-950 px-3 py-1 rounded-md border border-pink-700 font-bold">
                  Female: {femaleObserveCount}
                </span>
                <span className="text-blue-300 bg-blue-950 px-3 py-1 rounded-md border border-blue-700 font-bold">
                  Male: {maleObserveCount}
                </span>
                <span className="text-amber-300 bg-amber-950 px-3 py-1 rounded-md border border-amber-700 font-bold">
                  Total: {observedStudents.length} Students
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table
                className={`w-full text-left text-sm ${
                  systemTheme === "dark" ? "text-slate-100" : "text-slate-900"
                }`}
              >
                <thead
                  className={`text-[11px] uppercase font-black border-b-2 ${
                    systemTheme === "dark"
                      ? "bg-slate-900 text-slate-300 border-slate-700"
                      : "bg-slate-200 text-slate-700 border-slate-900"
                  }`}
                >
                  <tr>
                    <th className="px-6 py-3.5">No. (A-Z)</th>
                    <th className="px-6 py-3.5">Student Full Name</th>
                    <th className="px-6 py-3.5">{activeIdLabel}</th>
                    <th className="px-6 py-3.5">Class Stream</th>
                    <th className="px-6 py-3.5">Level Tier</th>
                    <th className="px-6 py-3.5">Gender</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody
                  className={`divide-y text-xs font-medium ${
                    systemTheme === "dark" ? "divide-slate-800" : "divide-slate-300"
                  }`}
                >
                  {loadingStudents ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center opacity-75 font-bold">
                        Loading learners from Cloud Firestore...
                      </td>
                    </tr>
                  ) : observedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center opacity-70 font-bold">
                        No students registered in{" "}
                        <span className="text-indigo-400">{observeClass || "this class"}</span>{" "}
                        yet. Use the register tab to add learners.
                      </td>
                    </tr>
                  ) : (
                    observedStudents.map((s, idx) => {
                      const isEditing = editingStudentId === s.id;
                      const activeLevelTitle =
                        LEVEL_METADATA.find((l) => l.key === s.level)?.title || s.level;
                      return (
                        <tr
                          key={s.id}
                          className={`transition ${
                            systemTheme === "dark" ? "hover:bg-slate-900" : "hover:bg-white"
                          }`}
                        >
                          <td className="px-6 py-3.5 font-mono font-bold text-indigo-500">
                            {idx + 1}
                          </td>
                          {isEditing ? (
                            <>
                              <td className="px-6 py-3.5">
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => {
                                    setEditName(e.target.value);
                                    clearAlert("roster");
                                  }}
                                  className="px-2 py-1 bg-white border-2 border-slate-900 rounded-lg text-xs font-black shadow-sm text-slate-900"
                                />
                              </td>
                              <td className="px-6 py-3.5">
                                <input
                                  type="text"
                                  placeholder={activeIdLabel}
                                  value={editSdmsCode}
                                  onChange={(e) => handleEditSdmsChange(e.target.value, s.id)}
                                  className="px-2 py-1 bg-white border-2 border-slate-900 rounded-lg text-xs font-mono font-bold shadow-sm text-slate-900 w-32"
                                />
                              </td>
                              <td className="px-6 py-3.5 font-semibold font-mono">
                                {s.classStream}
                              </td>
                              <td className="px-6 py-3.5 uppercase font-mono text-[10px] opacity-75">
                                {activeLevelTitle}
                              </td>
                              <td className="px-6 py-3.5">
                                <select
                                  value={editGender}
                                  onChange={(e) => setEditGender(e.target.value)}
                                  className="px-2 py-1 bg-white border-2 border-slate-900 rounded-lg font-bold text-xs text-slate-900"
                                >
                                  <option value="Male">Male</option>
                                  <option value="Female">Female</option>
                                </select>
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <div className="flex items-center justify-end space-x-1.5">
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSaveEdit(s.id)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
                                  >
                                    {isSaving ? "..." : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingStudentId(null);
                                      clearAlert("roster");
                                    }}
                                    className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-bold text-xs cursor-pointer"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-6 py-3.5 font-black">{s.name}</td>
                              <td className="px-6 py-3.5 font-mono text-xs font-bold">
                                {s.sdmsCode || <span className="opacity-45">—</span>}
                              </td>
                              <td className="px-6 py-3.5 font-semibold font-mono">
                                {s.classStream}
                              </td>
                              <td className="px-6 py-3.5 uppercase font-mono text-[10px] opacity-75">
                                {activeLevelTitle}
                              </td>
                              <td className="px-6 py-3.5">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                    s.gender === "Female"
                                      ? "bg-pink-100 text-pink-700 border border-pink-300"
                                      : "bg-blue-100 text-blue-700 border border-blue-300"
                                  }`}
                                >
                                  {s.gender}
                                </span>
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <div className="flex items-center justify-end space-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(s)}
                                    title="Edit Student"
                                    className="p-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg transition cursor-pointer shadow-sm inline-flex items-center justify-center text-xs"
                                  >
                                    ✏️
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingStudent(s)}
                                    title="Remove Student"
                                    className="p-1.5 bg-red-600 hover:bg-red-700 text-white border-2 border-red-800 rounded-lg transition cursor-pointer shadow-md inline-flex items-center justify-center text-xs"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}