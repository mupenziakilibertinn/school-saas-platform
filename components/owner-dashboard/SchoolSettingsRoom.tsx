"use client";
import React, { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";

interface SubjectConfig {
  id: string;
  level: LevelKey;
  classStream: string;
  name: string;
  testsMax: number;
  midtermsMax: number;
  examsMax: number;
}

interface LevelConfig {
  enabled: boolean;
  language: string;
  midtermsCount: "1" | "2" | "3";
}

interface ClassStreamConfig {
  id: string;
  level: LevelKey;
  name: string;
}

interface PerLevelSubjectDraft {
  classStream: string;
  name: string;
  testsMax: string;
  midtermsMax: string;
  examsMax: string;
}

interface AssessmentLabelsConfig {
  testsLabel: string;
  midtermsLabel: string;
  examsLabel: string;
}

const DEFAULT_ASSESSMENT_LABELS: AssessmentLabelsConfig = {
  testsLabel: "Tests",
  midtermsLabel: "Midterms",
  examsLabel: "Exams",
};

const LEVEL_METADATA: {
  key: LevelKey;
  title: string;
  badgeColor: string;
  borderAccent: string;
}[] = [
  {
    key: "nursery",
    title: "Nursery",
    badgeColor: "bg-rose-100 text-rose-900 border-rose-300",
    borderAccent: "border-rose-300 dark:border-rose-800/70",
  },
  {
    key: "primary",
    title: "Primary",
    badgeColor: "bg-indigo-100 text-indigo-900 border-indigo-300",
    borderAccent: "border-indigo-300 dark:border-indigo-800/70",
  },
  {
    key: "oLevel",
    title: "O-Level",
    badgeColor: "bg-amber-100 text-amber-950 border-amber-300",
    borderAccent: "border-amber-300 dark:border-amber-800/70",
  },
  {
    key: "aLevel",
    title: "A-Level",
    badgeColor: "bg-emerald-100 text-emerald-950 border-emerald-300",
    borderAccent: "border-emerald-300 dark:border-emerald-800/70",
  },
];

function safeSetLocalStorage(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function extractClassSortKey(name: string): { rank: number; normalized: string } {
  const upper = name.toUpperCase();
  const wordMap: Record<string, number> = {
    ONE: 1,
    TWO: 2,
    THREE: 3,
    FOUR: 4,
    FIVE: 5,
    SIX: 6,
    SEVEN: 7,
    BABY: 0.1,
    MIDDLE: 0.2,
    TOP: 0.3,
  };
  const parenMatch = upper.match(/\(([A-Z]+)\s*(\d+)\)/);
  if (parenMatch) {
    return { rank: parseInt(parenMatch[2], 10), normalized: upper };
  }
  const codeMatch = upper.match(
    /\b(?:P|S|SENIOR|PRIMARY|FORM|GRADE|Y)\s*[-_ ]?\s*(\d+)\b/
  );
  if (codeMatch) {
    return { rank: parseInt(codeMatch[1], 10), normalized: upper };
  }
  for (const [word, val] of Object.entries(wordMap)) {
    if (new RegExp(`\\b${word}\\b`).test(upper)) {
      return { rank: val, normalized: upper };
    }
  }
  const anyNum = upper.match(/(\d+)/);
  if (anyNum) {
    return { rank: parseInt(anyNum[1], 10), normalized: upper };
  }
  return { rank: 9999, normalized: upper };
}

function sortClassesIntelligently(list: ClassStreamConfig[]): ClassStreamConfig[] {
  const levelOrder: Record<LevelKey, number> = {
    nursery: 1,
    primary: 2,
    oLevel: 3,
    aLevel: 4,
  };
  return [...list].sort((a, b) => {
    if (a.level !== b.level) {
      return (levelOrder[a.level] || 99) - (levelOrder[b.level] || 99);
    }
    const ka = extractClassSortKey(a.name);
    const kb = extractClassSortKey(b.name);
    if (ka.rank !== kb.rank) {
      return ka.rank - kb.rank;
    }
    return ka.normalized.localeCompare(kb.normalized);
  });
}

export default function SchoolSettingsRoom() {
  const params = useParams();
  const schoolId = (
    decodeURIComponent(String(params?.schoolId || "ngs")).trim() || "ngs"
  ).toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [activePart, setActivePart] = useState<"general" | "level">("general");
  const getInitialTheme = (): "light" | "dark" | "system" => {
    if (typeof window === "undefined") return "light";
    const saved = localStorage.getItem(`school_system_theme_${schoolIdRef.current}`);
    return (saved as "light" | "dark" | "system") || "light";
  };
  const getInitialViewMode = (): "small" | "medium" | "large" => {
    if (typeof window === "undefined") return "medium";
    const saved = localStorage.getItem(
      `school_global_view_mode_${schoolIdRef.current}`
    );
    return (saved as "small" | "medium" | "large") || "medium";
  };

  // School Identity & Optional Fields
  const [schoolName, setSchoolName] = useState("");
  const [schoolEmail, setSchoolEmail] = useState("");
  const [schoolMotto, setSchoolMotto] = useState(
    "Excellence and Integrity in Education"
  );
  const [schoolSlogan, setSchoolSlogan] = useState("");
  const [headTeacherName, setHeadTeacherName] = useState("");
  const [dosName, setDosName] = useState("");
  const [headTeacherSignatureName, setHeadTeacherSignatureName] =
    useState("ht_signature.png");
  const [headTeacherSignatureBase64, setHeadTeacherSignatureBase64] =
    useState("");
  const [dosSignatureName, setDosSignatureName] = useState("dos_signature.png");
  const [dosSignatureBase64, setDosSignatureBase64] = useState("");
  const [phone1, setPhone1] = useState("+250 788 000 000");
  const [phone2, setPhone2] = useState("+250 788 111 111");

  // Academic Year & Term Switcher
  const [academicYearsList, setAcademicYearsList] = useState<string[]>([
    "2025-2026",
    "2026-2027",
    "2027-2028",
    "2028-2029",
    "2029-2030",
  ]);
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [activeTerm, setActiveTerm] = useState("Term 1");

  // 4 Hierarchical Location Fields
  const [loc1, setLoc1] = useState("Kigali");
  const [loc2, setLoc2] = useState("");
  const [loc3, setLoc3] = useState("");
  const [loc4, setLoc4] = useState("");

  // System Theme Mode & Accessibility Scaling Dropdowns
  const [systemTheme, setSystemTheme] = useState<"light" | "dark" | "system">(
    getInitialTheme
  );
  const [globalViewMode, setGlobalViewMode] = useState<
    "small" | "medium" | "large"
  >(getInitialViewMode);

  // Persistent Logo & Stamp Base64 States
  const [logoName, setLogoName] = useState("school_logo.png");
  const [logoBase64, setLogoBase64] = useState("");
  const [stampName, setStampName] = useState("official_stamp.png");
  const [stampBase64, setStampBase64] = useState("");

  // Per-Level Editable Assessment Terminology
  const [levelAssessmentLabels, setLevelAssessmentLabels] = useState<
    Record<LevelKey, AssessmentLabelsConfig>
  >({
    nursery: { ...DEFAULT_ASSESSMENT_LABELS },
    primary: { ...DEFAULT_ASSESSMENT_LABELS },
    oLevel: { ...DEFAULT_ASSESSMENT_LABELS },
    aLevel: { ...DEFAULT_ASSESSMENT_LABELS },
  });

  // Level Toggles, Languages & Per-Level Midterm Frequencies
  const [levels, setLevels] = useState<Record<LevelKey, LevelConfig>>({
    nursery: { enabled: true, language: "English", midtermsCount: "1" },
    primary: { enabled: true, language: "Kinyarwanda", midtermsCount: "2" },
    oLevel: { enabled: false, language: "English", midtermsCount: "2" },
    aLevel: { enabled: false, language: "French", midtermsCount: "2" },
  });

  const [selectedLevelTab, setSelectedLevelTab] = useState<LevelKey>("primary");
  const [deletedClasses, setDeletedClasses] = useState<string[]>([]);
  const [classStreams, setClassStreams] = useState<ClassStreamConfig[]>([]);
  const [newClassInputs, setNewClassInputs] = useState<Record<LevelKey, string>>({
    nursery: "",
    primary: "",
    oLevel: "",
    aLevel: "",
  });

  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editClassName, setEditClassName] = useState("");

  const [subjects, setSubjects] = useState<SubjectConfig[]>([]);
  const [levelSubjectDrafts, setLevelSubjectDrafts] = useState<
    Record<LevelKey, PerLevelSubjectDraft>
  >({
    nursery: {
      classStream: "",
      name: "",
      testsMax: "",
      midtermsMax: "",
      examsMax: "",
    },
    primary: {
      classStream: "",
      name: "",
      testsMax: "",
      midtermsMax: "",
      examsMax: "",
    },
    oLevel: {
      classStream: "",
      name: "",
      testsMax: "",
      midtermsMax: "",
      examsMax: "",
    },
    aLevel: {
      classStream: "",
      name: "",
      testsMax: "",
      midtermsMax: "",
      examsMax: "",
    },
  });

  const [selectedViewStreams, setSelectedViewStreams] = useState<
    Record<LevelKey, string>
  >({
    nursery: "",
    primary: "",
    oLevel: "",
    aLevel: "",
  });

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<SubjectConfig>({
    id: "",
    level: "primary",
    classStream: "",
    name: "",
    testsMax: 0,
    midtermsMax: 0,
    examsMax: 0,
  });

  const [deletingSubject, setDeletingSubject] = useState<SubjectConfig | null>(
    null
  );
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const buildSettingsPayload = (
    curId: string,
    override: Partial<{
      schoolName: string;
      schoolEmail: string;
      schoolMotto: string;
      schoolSlogan: string;
      headTeacherName: string;
      dosName: string;
      headTeacherSignatureName: string;
      headTeacherSignatureBase64: string;
      dosSignatureName: string;
      dosSignatureBase64: string;
      phone1: string;
      phone2: string;
      academicYearsList: string[];
      academicYear: string;
      activeTerm: string;
      loc1: string;
      loc2: string;
      loc3: string;
      loc4: string;
      systemTheme: "light" | "dark" | "system";
      globalViewMode: "small" | "medium" | "large";
      logoName: string;
      logoBase64: string;
      stampName: string;
      stampBase64: string;
      levelAssessmentLabels: Record<LevelKey, AssessmentLabelsConfig>;
      levels: Record<LevelKey, LevelConfig>;
      deletedClasses: string[];
    }> = {}
  ) => {
    const resolvedLogo = override.logoBase64 ?? logoBase64;
    const resolvedStamp = override.stampBase64 ?? stampBase64;
    const resolvedHtSig =
      override.headTeacherSignatureBase64 ?? headTeacherSignatureBase64;
    const resolvedDosSig = override.dosSignatureBase64 ?? dosSignatureBase64;

    return {
      schoolId: curId,
      schoolName: override.schoolName ?? schoolName,
      schoolEmail: override.schoolEmail ?? schoolEmail,
      schoolMotto: override.schoolMotto ?? schoolMotto,
      schoolSlogan: override.schoolSlogan ?? schoolSlogan,
      headTeacherName: override.headTeacherName ?? headTeacherName,
      dosName: override.dosName ?? dosName,
      headTeacherSignatureName:
        override.headTeacherSignatureName ?? headTeacherSignatureName,
      // Avoid writing oversized inline base64 blobs if they exceed Firestore limits
      headTeacherSignatureBase64:
        resolvedHtSig.length < 700_000 ? resolvedHtSig : "",
      dosSignatureName: override.dosSignatureName ?? dosSignatureName,
      dosSignatureBase64: resolvedDosSig.length < 700_000 ? resolvedDosSig : "",
      phone1: override.phone1 ?? phone1,
      phone2: override.phone2 ?? phone2,
      academicYearsList: (override.academicYearsList ?? academicYearsList).filter(
        (y) => y !== "ADD_NEW"
      ),
      academicYear: override.academicYear ?? academicYear,
      activeTerm: override.activeTerm ?? activeTerm,
      loc1: override.loc1 ?? loc1,
      loc2: override.loc2 ?? loc2,
      loc3: override.loc3 ?? loc3,
      loc4: override.loc4 ?? loc4,
      systemTheme: override.systemTheme ?? systemTheme,
      globalViewMode: override.globalViewMode ?? globalViewMode,
      logoName: override.logoName ?? logoName,
      logoBase64: resolvedLogo.length < 700_000 ? resolvedLogo : "",
      logoUrl: resolvedLogo.length < 700_000 ? resolvedLogo : "",
      stampName: override.stampName ?? stampName,
      stampBase64: resolvedStamp.length < 700_000 ? resolvedStamp : "",
      levelAssessmentLabels:
        override.levelAssessmentLabels ?? levelAssessmentLabels,
      levelsConfig: override.levels ?? levels,
      deletedClasses: override.deletedClasses ?? deletedClasses,
      updatedAt: new Date().toISOString(),
    };
  };

  const syncSettingsToFirestore = async (
    curId: string,
    override: Parameters<typeof buildSettingsPayload>[1] = {}
  ): Promise<boolean> => {
    try {
      await setDoc(
        doc(db, "schools", curId),
        buildSettingsPayload(curId, override),
        { merge: true }
      );
      return true;
    } catch {
      return false;
    }
  };

  const persistLevelLabels = (
    curId: string,
    nextLabelsByLevel: Record<LevelKey, AssessmentLabelsConfig>
  ) => {
    if (typeof window === "undefined") return;
    safeSetLocalStorage(
      `school_level_assessment_labels_${curId}`,
      JSON.stringify(nextLabelsByLevel)
    );
    safeSetLocalStorage(
      `school_assessment_labels_${curId}`,
      JSON.stringify(nextLabelsByLevel.primary || DEFAULT_ASSESSMENT_LABELS)
    );
    void syncSettingsToFirestore(curId, {
      levelAssessmentLabels: nextLabelsByLevel,
    });
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
  };

  const handleUpdateLevelLabel = (
    levelKey: LevelKey,
    field: keyof AssessmentLabelsConfig,
    value: string
  ) => {
    const curId = schoolIdRef.current;
    setLevelAssessmentLabels((prev) => {
      const next = {
        ...prev,
        [levelKey]: {
          ...prev[levelKey],
          [field]: value,
        },
      };
      persistLevelLabels(curId, next);
      return next;
    });
  };

  const handleResetLevelLabels = (levelKey: LevelKey) => {
    const curId = schoolIdRef.current;
    setLevelAssessmentLabels((prev) => {
      const next = {
        ...prev,
        [levelKey]: { ...DEFAULT_ASSESSMENT_LABELS },
      };
      persistLevelLabels(curId, next);
      return next;
    });
  };

  const purgeDeletedClassesAcrossSystem = (
    curId: string,
    deletedSet: Set<string>
  ) => {
    if (typeof window === "undefined" || deletedSet.size === 0) return;
    const isDeleted = (name?: string) =>
      Boolean(name && deletedSet.has(name.trim().toLowerCase()));
    const rawSubs = localStorage.getItem(`school_subjects_${curId}`);
    if (rawSubs) {
      try {
        const parsedSubs = JSON.parse(rawSubs);
        if (Array.isArray(parsedSubs)) {
          const cleanedSubs = parsedSubs.filter(
            (s: SubjectConfig) => !isDeleted(s.classStream)
          );
          safeSetLocalStorage(
            `school_subjects_${curId}`,
            JSON.stringify(cleanedSubs)
          );
          setSubjects(cleanedSubs);
        }
      } catch {}
    }
    const rawStaff = localStorage.getItem(`school_staff_directory_${curId}`);
    if (rawStaff) {
      try {
        const parsedStaff = JSON.parse(rawStaff);
        if (Array.isArray(parsedStaff)) {
          const cleanedStaff = parsedStaff.map((st: Record<string, unknown>) =>
            isDeleted(String(st.assignedClassStream || ""))
              ? { ...st, assignedClassStream: "" }
              : st
          );
          safeSetLocalStorage(
            `school_staff_directory_${curId}`,
            JSON.stringify(cleanedStaff)
          );
        }
      } catch {}
    }
    const rawAlloc = localStorage.getItem(`school_teacher_allocations_${curId}`);
    if (rawAlloc) {
      try {
        const parsedAlloc = JSON.parse(rawAlloc);
        if (Array.isArray(parsedAlloc)) {
          const cleanedAlloc = parsedAlloc.filter(
            (a: Record<string, unknown>) => !isDeleted(String(a.classStream || ""))
          );
          safeSetLocalStorage(
            `school_teacher_allocations_${curId}`,
            JSON.stringify(cleanedAlloc)
          );
        }
      } catch {}
    }
    ["school_marks_", "school_student_marks_"].forEach((prefix) => {
      const rawM = localStorage.getItem(`${prefix}${curId}`);
      if (rawM) {
        try {
          const parsedM = JSON.parse(rawM);
          if (Array.isArray(parsedM)) {
            const cleanedM = parsedM.filter(
              (m: Record<string, unknown>) =>
                !isDeleted(String(m.classStream || ""))
            );
            safeSetLocalStorage(
              `${prefix}${curId}`,
              JSON.stringify(cleanedM)
            );
          }
        } catch {}
      }
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const curId = schoolIdRef.current;
    const storedSchoolsJson = localStorage.getItem("super_admin_schools");
    let matchedRegSchool: Record<string, string> | null = null;
    if (storedSchoolsJson) {
      try {
        const list = JSON.parse(storedSchoolsJson);
        if (Array.isArray(list)) {
          matchedRegSchool =
            list.find(
              (s: Record<string, string>) =>
                s.tenantCode?.toLowerCase() === curId ||
                s.schoolName?.toLowerCase().includes(curId)
            ) || null;
        }
      } catch {}
    }
    const defaultName =
      matchedRegSchool?.schoolName ||
      curId
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    const defaultEmail = matchedRegSchool?.ownerEmail || `${curId}@school.rw`;
    const defaultPhone = matchedRegSchool?.ownerPhone || "+250 788 000 000";

    const savedName = localStorage.getItem(`school_name_${curId}`);
    const savedEmail = localStorage.getItem(`school_email_${curId}`);
    const savedMotto = localStorage.getItem(`school_motto_${curId}`);
    const savedSlogan = localStorage.getItem(`school_slogan_${curId}`);
    const savedHT = localStorage.getItem(`school_ht_name_${curId}`);
    const savedDOS = localStorage.getItem(`school_dos_name_${curId}`);
    const savedHTSig = localStorage.getItem(
      `school_ht_signature_base64_${curId}`
    );
    const savedHTSigName = localStorage.getItem(
      `school_ht_signature_name_${curId}`
    );
    const savedDOSSig = localStorage.getItem(
      `school_dos_signature_base64_${curId}`
    );
    const savedDOSSigName = localStorage.getItem(
      `school_dos_signature_name_${curId}`
    );
    const savedPhone1 = localStorage.getItem(`school_phone1_${curId}`);
    const savedPhone2 = localStorage.getItem(`school_phone2_${curId}`);
    const savedYearsList = localStorage.getItem(
      `school_academic_years_list_${curId}`
    );
    const savedYear = localStorage.getItem(`school_academic_year_${curId}`);
    const savedTerm = localStorage.getItem(`school_active_term_${curId}`);
    const savedLoc1 = localStorage.getItem(`school_loc1_${curId}`);
    const savedLoc2 = localStorage.getItem(`school_loc2_${curId}`);
    const savedLoc3 = localStorage.getItem(`school_loc3_${curId}`);
    const savedLoc4 = localStorage.getItem(`school_loc4_${curId}`);
    const savedTheme = localStorage.getItem(`school_system_theme_${curId}`);
    const savedViewMode = localStorage.getItem(
      `school_global_view_mode_${curId}`
    );
    const savedLogo = localStorage.getItem(`school_logo_base64_${curId}`);
    const savedLogoName = localStorage.getItem(`school_logo_name_${curId}`);
    const savedStamp = localStorage.getItem(`school_stamp_base64_${curId}`);
    const savedStampName = localStorage.getItem(`school_stamp_name_${curId}`);
    const savedLevelAssessmentLabels = localStorage.getItem(
      `school_level_assessment_labels_${curId}`
    );
    const savedLegacyAssessmentLabels = localStorage.getItem(
      `school_assessment_labels_${curId}`
    );
    const savedLevels = localStorage.getItem(`school_levels_v2_${curId}`);
    const savedDeletedClasses = localStorage.getItem(
      `school_deleted_classes_${curId}`
    );
    const savedClasses = localStorage.getItem(`school_classes_${curId}`);
    const savedSubjects = localStorage.getItem(`school_subjects_${curId}`);

    setSchoolName(savedName || defaultName);
    setSchoolEmail(savedEmail || defaultEmail);
    if (savedMotto) setSchoolMotto(savedMotto);
    if (savedSlogan) setSchoolSlogan(savedSlogan);
    if (savedHT) setHeadTeacherName(savedHT);
    if (savedDOS) setDosName(savedDOS);
    if (savedHTSig) setHeadTeacherSignatureBase64(savedHTSig);
    if (savedHTSigName) setHeadTeacherSignatureName(savedHTSigName);
    if (savedDOSSig) setDosSignatureBase64(savedDOSSig);
    if (savedDOSSigName) setDosSignatureName(savedDOSSigName);
    setPhone1(savedPhone1 || defaultPhone);
    if (savedPhone2) setPhone2(savedPhone2);
    if (savedYearsList) {
      try {
        setAcademicYearsList(JSON.parse(savedYearsList));
      } catch {}
    }
    if (savedYear) setAcademicYear(savedYear);
    if (savedTerm) setActiveTerm(savedTerm);
    if (savedLoc1 !== null) setLoc1(savedLoc1);
    if (savedLoc2 !== null) setLoc2(savedLoc2);
    if (savedLoc3 !== null) setLoc3(savedLoc3);
    if (savedLoc4 !== null) setLoc4(savedLoc4);
    if (savedTheme) setSystemTheme(savedTheme as "light" | "dark" | "system");
    if (savedViewMode)
      setGlobalViewMode(savedViewMode as "small" | "medium" | "large");
    if (savedLogo) setLogoBase64(savedLogo);
    if (savedLogoName) setLogoName(savedLogoName);
    if (savedStamp) setStampBase64(savedStamp);
    if (savedStampName) setStampName(savedStampName);

    let legacyLabels = { ...DEFAULT_ASSESSMENT_LABELS };
    if (savedLegacyAssessmentLabels) {
      try {
        legacyLabels = {
          ...legacyLabels,
          ...JSON.parse(savedLegacyAssessmentLabels),
        };
      } catch {}
    }
    const initialLevelLabels: Record<LevelKey, AssessmentLabelsConfig> = {
      nursery: { ...legacyLabels },
      primary: { ...legacyLabels },
      oLevel: { ...legacyLabels },
      aLevel: { ...legacyLabels },
    };
    if (savedLevelAssessmentLabels) {
      try {
        const parsedPerLevel = JSON.parse(savedLevelAssessmentLabels);
        (Object.keys(initialLevelLabels) as LevelKey[]).forEach((k) => {
          if (parsedPerLevel?.[k]) {
            initialLevelLabels[k] = {
              testsLabel:
                typeof parsedPerLevel[k].testsLabel === "string"
                  ? parsedPerLevel[k].testsLabel
                  : DEFAULT_ASSESSMENT_LABELS.testsLabel,
              midtermsLabel:
                typeof parsedPerLevel[k].midtermsLabel === "string"
                  ? parsedPerLevel[k].midtermsLabel
                  : DEFAULT_ASSESSMENT_LABELS.midtermsLabel,
              examsLabel:
                typeof parsedPerLevel[k].examsLabel === "string"
                  ? parsedPerLevel[k].examsLabel
                  : DEFAULT_ASSESSMENT_LABELS.examsLabel,
            };
          }
        });
      } catch {}
    }
    setLevelAssessmentLabels(initialLevelLabels);

    let parsedLevels: Record<LevelKey, LevelConfig> = {
      nursery: { enabled: true, language: "English", midtermsCount: "1" },
      primary: { enabled: true, language: "Kinyarwanda", midtermsCount: "2" },
      oLevel: { enabled: false, language: "English", midtermsCount: "2" },
      aLevel: { enabled: false, language: "French", midtermsCount: "2" },
    };
    if (savedLevels) {
      try {
        parsedLevels = { ...parsedLevels, ...JSON.parse(savedLevels) };
      } catch {}
    }
    setLevels(parsedLevels);

    const firstEnabled = LEVEL_METADATA.find(
      (m) => parsedLevels[m.key]?.enabled
    );
    if (firstEnabled) {
      setSelectedLevelTab(firstEnabled.key);
    }

    let deletedArr: string[] = [];
    if (savedDeletedClasses) {
      try {
        deletedArr = JSON.parse(savedDeletedClasses);
        setDeletedClasses(deletedArr);
      } catch {}
    }
    const deletedSet = new Set(deletedArr.map((x) => x.trim().toLowerCase()));

    let initialClasses: ClassStreamConfig[] = [
      { id: "c1", level: "primary", name: "P1 A" },
    ];
    if (savedClasses) {
      try {
        initialClasses = JSON.parse(savedClasses);
      } catch {}
    }
    const filteredSortedClasses = sortClassesIntelligently(
      initialClasses.filter(
        (c) => !deletedSet.has(c.name.trim().toLowerCase())
      )
    );
    setClassStreams(filteredSortedClasses);

    if (savedSubjects) {
      try {
        const parsedSubs: SubjectConfig[] = JSON.parse(savedSubjects);
        setSubjects(
          parsedSubs.filter(
            (s) => !deletedSet.has(s.classStream.trim().toLowerCase())
          )
        );
      } catch {}
    }

    getDoc(doc(db, "schools", curId))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.schoolName) {
          setSchoolName(String(data.schoolName));
          safeSetLocalStorage(`school_name_${curId}`, String(data.schoolName));
        }
        if (data.schoolEmail) {
          setSchoolEmail(String(data.schoolEmail));
          safeSetLocalStorage(`school_email_${curId}`, String(data.schoolEmail));
        }
        if (data.schoolMotto) {
          setSchoolMotto(String(data.schoolMotto));
          safeSetLocalStorage(`school_motto_${curId}`, String(data.schoolMotto));
        }
        if (typeof data.schoolSlogan === "string") {
          setSchoolSlogan(data.schoolSlogan);
          safeSetLocalStorage(`school_slogan_${curId}`, data.schoolSlogan);
        }
        if (typeof data.headTeacherName === "string") {
          setHeadTeacherName(data.headTeacherName);
          safeSetLocalStorage(`school_ht_name_${curId}`, data.headTeacherName);
        }
        if (typeof data.dosName === "string") {
          setDosName(data.dosName);
          safeSetLocalStorage(`school_dos_name_${curId}`, data.dosName);
        }
        if (
          typeof data.headTeacherSignatureBase64 === "string" &&
          data.headTeacherSignatureBase64
        ) {
          setHeadTeacherSignatureBase64(data.headTeacherSignatureBase64);
          safeSetLocalStorage(
            `school_ht_signature_base64_${curId}`,
            data.headTeacherSignatureBase64
          );
        }
        if (typeof data.headTeacherSignatureName === "string") {
          setHeadTeacherSignatureName(data.headTeacherSignatureName);
          safeSetLocalStorage(
            `school_ht_signature_name_${curId}`,
            data.headTeacherSignatureName
          );
        }
        if (
          typeof data.dosSignatureBase64 === "string" &&
          data.dosSignatureBase64
        ) {
          setDosSignatureBase64(data.dosSignatureBase64);
          safeSetLocalStorage(
            `school_dos_signature_base64_${curId}`,
            data.dosSignatureBase64
          );
        }
        if (typeof data.dosSignatureName === "string") {
          setDosSignatureName(data.dosSignatureName);
          safeSetLocalStorage(
            `school_dos_signature_name_${curId}`,
            data.dosSignatureName
          );
        }
        if (typeof data.phone1 === "string" && data.phone1) {
          setPhone1(data.phone1);
          safeSetLocalStorage(`school_phone1_${curId}`, data.phone1);
        }
        if (typeof data.phone2 === "string") {
          setPhone2(data.phone2);
          safeSetLocalStorage(`school_phone2_${curId}`, data.phone2);
        }
        if (
          Array.isArray(data.academicYearsList) &&
          data.academicYearsList.length > 0
        ) {
          const cleanYrs = data.academicYearsList
            .map(String)
            .filter((y) => y !== "ADD_NEW");
          setAcademicYearsList(cleanYrs);
          safeSetLocalStorage(
            `school_academic_years_list_${curId}`,
            JSON.stringify(cleanYrs)
          );
        }
        if (data.academicYear) {
          setAcademicYear(String(data.academicYear));
          safeSetLocalStorage(
            `school_academic_year_${curId}`,
            String(data.academicYear)
          );
        }
        if (data.activeTerm) {
          setActiveTerm(String(data.activeTerm));
          safeSetLocalStorage(
            `school_active_term_${curId}`,
            String(data.activeTerm)
          );
        }
        if (typeof data.loc1 === "string") {
          setLoc1(data.loc1);
          safeSetLocalStorage(`school_loc1_${curId}`, data.loc1);
        }
        if (typeof data.loc2 === "string") {
          setLoc2(data.loc2);
          safeSetLocalStorage(`school_loc2_${curId}`, data.loc2);
        }
        if (typeof data.loc3 === "string") {
          setLoc3(data.loc3);
          safeSetLocalStorage(`school_loc3_${curId}`, data.loc3);
        }
        if (typeof data.loc4 === "string") {
          setLoc4(data.loc4);
          safeSetLocalStorage(`school_loc4_${curId}`, data.loc4);
        }
        const remoteLogo = data.logoBase64 || data.logoUrl || "";
        if (remoteLogo) {
          setLogoBase64(String(remoteLogo));
          safeSetLocalStorage(
            `school_logo_base64_${curId}`,
            String(remoteLogo)
          );
        }
        if (typeof data.logoName === "string") {
          setLogoName(data.logoName);
          safeSetLocalStorage(`school_logo_name_${curId}`, data.logoName);
        }
        if (typeof data.stampBase64 === "string" && data.stampBase64) {
          setStampBase64(data.stampBase64);
          safeSetLocalStorage(
            `school_stamp_base64_${curId}`,
            data.stampBase64
          );
        }
        if (typeof data.stampName === "string") {
          setStampName(data.stampName);
          safeSetLocalStorage(`school_stamp_name_${curId}`, data.stampName);
        }
        if (data.levelsConfig && typeof data.levelsConfig === "object") {
          const mergedLvls = { ...parsedLevels, ...data.levelsConfig };
          setLevels(mergedLvls);
          safeSetLocalStorage(
            `school_levels_v2_${curId}`,
            JSON.stringify(mergedLvls)
          );
        }
        if (
          data.levelAssessmentLabels &&
          typeof data.levelAssessmentLabels === "object"
        ) {
          setLevelAssessmentLabels((prev) => ({
            ...prev,
            ...data.levelAssessmentLabels,
          }));
          safeSetLocalStorage(
            `school_level_assessment_labels_${curId}`,
            JSON.stringify(data.levelAssessmentLabels)
          );
        }
        if (Array.isArray(data.deletedClasses)) {
          const cleanDel = data.deletedClasses.map(String);
          setDeletedClasses(cleanDel);
          safeSetLocalStorage(
            `school_deleted_classes_${curId}`,
            JSON.stringify(cleanDel)
          );
        }
      })
      .catch(() => {});

    const unsubClasses = onSnapshot(
      collection(db, "schools", curId, "classes"),
      (snap) => {
        if (snap.empty) return;
        const remoteClasses: ClassStreamConfig[] = snap.docs.map((d) => {
          const raw = d.data();
          const lvlKey: LevelKey =
            raw.level === "nursery" ||
            raw.level === "primary" ||
            raw.level === "oLevel" ||
            raw.level === "aLevel"
              ? raw.level
              : "primary";
          return {
            id: String(raw.id || d.id),
            level: lvlKey,
            name: String(raw.name || d.id).toUpperCase(),
          };
        });
        const sorted = sortClassesIntelligently(remoteClasses);
        setClassStreams(sorted);
        safeSetLocalStorage(`school_classes_${curId}`, JSON.stringify(sorted));
      },
      () => {}
    );

    const unsubSubjects = onSnapshot(
      collection(db, "schools", curId, "subjects"),
      (snap) => {
        if (snap.empty) return;
        const remoteSubjects: SubjectConfig[] = snap.docs.map((d) => {
          const raw = d.data();
          const lvlKey: LevelKey =
            raw.level === "nursery" ||
            raw.level === "primary" ||
            raw.level === "oLevel" ||
            raw.level === "aLevel"
              ? raw.level
              : "primary";
          return {
            id: String(raw.id || d.id),
            level: lvlKey,
            classStream: String(raw.classStream || "").toUpperCase(),
            name: String(raw.name || "").toUpperCase(),
            testsMax: Number(raw.testsMax ?? 0),
            midtermsMax: Number(raw.midtermsMax ?? 0),
            examsMax: Number(raw.examsMax ?? 0),
          };
        });
        setSubjects(remoteSubjects);
        safeSetLocalStorage(
          `school_subjects_${curId}`,
          JSON.stringify(remoteSubjects)
        );
      },
      () => {}
    );

    return () => {
      unsubClasses();
      unsubSubjects();
    };
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      const curId = schoolIdRef.current;
      if (systemTheme === "dark") {
        root.classList.add("dark");
      } else if (systemTheme === "light") {
        root.classList.remove("dark");
      } else {
        const prefersDark = window.matchMedia(
          "(prefers-color-scheme: dark)"
        ).matches;
        if (prefersDark) root.classList.add("dark");
        else root.classList.remove("dark");
      }
      root.classList.remove("text-xs", "text-sm", "text-base");
      if (globalViewMode === "small") root.style.fontSize = "14px";
      else if (globalViewMode === "large") root.style.fontSize = "18px";
      else root.style.fontSize = "16px";
      safeSetLocalStorage(`school_system_theme_${curId}`, systemTheme);
      safeSetLocalStorage(`school_global_view_mode_${curId}`, globalViewMode);
      window.dispatchEvent(new Event("schoolSettingsUpdated"));
    }
  }, [systemTheme, globalViewMode]);

  const enabledLevelsList = LEVEL_METADATA.filter(
    (lvl) => levels[lvl.key].enabled
  );

  useEffect(() => {
    if (
      enabledLevelsList.length > 0 &&
      !enabledLevelsList.some((l) => l.key === selectedLevelTab)
    ) {
      setSelectedLevelTab(enabledLevelsList[0].key);
    }
  }, [enabledLevelsList, selectedLevelTab]);

  const handleAddNewAcademicYear = () => {
    const curId = schoolIdRef.current;
    const validYears = academicYearsList.filter((y) => y !== "ADD_NEW");
    if (validYears.length === 0) return;
    const lastYearStr = validYears[validYears.length - 1];
    const parts = lastYearStr.split("-");
    if (parts.length === 2) {
      const start = parseInt(parts[0], 10);
      const end = parseInt(parts[1], 10);
      if (!isNaN(start) && !isNaN(end)) {
        const nextYearStr = `${start + 1}-${end + 1}`;
        const updatedList = [...validYears, nextYearStr];
        setAcademicYearsList(updatedList);
        setAcademicYear(nextYearStr);
        safeSetLocalStorage(
          `school_academic_years_list_${curId}`,
          JSON.stringify(updatedList)
        );
        safeSetLocalStorage(`school_academic_year_${curId}`, nextYearStr);
        void syncSettingsToFirestore(curId, {
          academicYearsList: updatedList,
          academicYear: nextYearStr,
        });
        setSuccessMessage(`Added academic year: ${nextYearStr}`);
        setTimeout(() => setSuccessMessage(""), 3500);
      }
    }
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onDone: (fileName: string, base64: string) => void,
    storagePrefix: string
  ) => {
    const curId = schoolIdRef.current;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      onDone(file.name, base64String);
      const savedOk = safeSetLocalStorage(
        `${storagePrefix}_base64_${curId}`,
        base64String
      );
      safeSetLocalStorage(`${storagePrefix}_name_${curId}`, file.name);
      if (!savedOk) {
        setErrorMessage(
          `Image "${file.name}" is too large for browser cache; try a smaller image.`
        );
      }
      if (storagePrefix === "school_logo") {
        void syncSettingsToFirestore(curId, {
          logoBase64: base64String,
          logoName: file.name,
        });
      } else if (storagePrefix === "school_stamp") {
        void syncSettingsToFirestore(curId, {
          stampBase64: base64String,
          stampName: file.name,
        });
      } else if (storagePrefix === "school_ht_signature") {
        void syncSettingsToFirestore(curId, {
          headTeacherSignatureBase64: base64String,
          headTeacherSignatureName: file.name,
        });
      } else if (storagePrefix === "school_dos_signature") {
        void syncSettingsToFirestore(curId, {
          dosSignatureBase64: base64String,
          dosSignatureName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    setLevelSubjectDrafts((prev) => {
      const updated = { ...prev };
      (Object.keys(updated) as LevelKey[]).forEach((lvl) => {
        const available = sortClassesIntelligently(
          classStreams.filter((c) => c.level === lvl)
        );
        if (
          available.length > 0 &&
          !available.some((c) => c.name === updated[lvl].classStream)
        ) {
          updated[lvl] = { ...updated[lvl], classStream: available[0].name };
        } else if (available.length === 0) {
          updated[lvl] = { ...updated[lvl], classStream: "" };
        }
      });
      return updated;
    });
    setSelectedViewStreams((prev) => {
      const updated = { ...prev };
      (Object.keys(updated) as LevelKey[]).forEach((lvl) => {
        const available = sortClassesIntelligently(
          classStreams.filter((c) => c.level === lvl)
        );
        if (
          available.length > 0 &&
          !available.some((c) => c.name === updated[lvl])
        ) {
          updated[lvl] = available[0].name;
        } else if (available.length === 0) {
          updated[lvl] = "";
        }
      });
      return updated;
    });
  }, [classStreams]);

  const handleAddClassForLevel = async (levelKey: LevelKey) => {
    const curId = schoolIdRef.current;
    const rawName = newClassInputs[levelKey]?.trim();
    if (!rawName) {
      alert("Please enter a class or stream name.");
      return;
    }
    const upperName = rawName.toUpperCase();
    const exists = classStreams.some(
      (c) =>
        c.level === levelKey &&
        c.name.toLowerCase() === upperName.toLowerCase()
    );
    if (exists) {
      alert("This class name is already registered under this level.");
      return;
    }
    const nextDeleted = deletedClasses.filter(
      (d) => d.trim().toLowerCase() !== upperName.toLowerCase()
    );
    setDeletedClasses(nextDeleted);
    const newClassEntry: ClassStreamConfig = {
      id: Date.now().toString(),
      level: levelKey,
      name: upperName,
    };
    const updatedClasses = sortClassesIntelligently([
      ...classStreams,
      newClassEntry,
    ]);
    setClassStreams(updatedClasses);
    setNewClassInputs((prev) => ({ ...prev, [levelKey]: "" }));
    safeSetLocalStorage(
      `school_deleted_classes_${curId}`,
      JSON.stringify(nextDeleted)
    );
    safeSetLocalStorage(
      `school_classes_${curId}`,
      JSON.stringify(updatedClasses)
    );
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    try {
      await setDoc(
        doc(db, "schools", curId, "classes", newClassEntry.id),
        newClassEntry,
        { merge: true }
      );
      await syncSettingsToFirestore(curId, { deletedClasses: nextDeleted });
    } catch {}
  };

  const handleRemoveClassStream = async (id: string) => {
    const curId = schoolIdRef.current;
    const target = classStreams.find((c) => c.id === id);
    const updatedClasses = sortClassesIntelligently(
      classStreams.filter((c) => c.id !== id)
    );
    setClassStreams(updatedClasses);
    const nextDeletedSet = new Set(
      deletedClasses.map((d) => d.trim().toLowerCase())
    );
    if (target?.name) {
      nextDeletedSet.add(target.name.trim().toLowerCase());
    }
    const nextDeletedList = Array.from(nextDeletedSet);
    setDeletedClasses(nextDeletedList);
    const removedSubjects = subjects.filter(
      (s) =>
        s.level === target?.level &&
        s.classStream.trim().toLowerCase() ===
          (target?.name || "").trim().toLowerCase()
    );
    const updatedSubjects = subjects.filter(
      (s) =>
        !(
          s.level === target?.level &&
          s.classStream.trim().toLowerCase() ===
            (target?.name || "").trim().toLowerCase()
        )
    );
    setSubjects(updatedSubjects);
    safeSetLocalStorage(
      `school_deleted_classes_${curId}`,
      JSON.stringify(nextDeletedList)
    );
    safeSetLocalStorage(
      `school_classes_${curId}`,
      JSON.stringify(updatedClasses)
    );
    safeSetLocalStorage(
      `school_subjects_${curId}`,
      JSON.stringify(updatedSubjects)
    );
    purgeDeletedClassesAcrossSystem(curId, nextDeletedSet);
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    try {
      await deleteDoc(doc(db, "schools", curId, "classes", id));
      for (const rs of removedSubjects) {
        await deleteDoc(doc(db, "schools", curId, "subjects", rs.id));
      }
      await syncSettingsToFirestore(curId, { deletedClasses: nextDeletedList });
    } catch {}
    if (target?.name) {
      setSuccessMessage(`Removed "${target.name}" across the system.`);
      setTimeout(() => setSuccessMessage(""), 3500);
    }
  };

  const handleMoveClassInLevel = (
    levelKey: LevelKey,
    classId: string,
    direction: "up" | "down"
  ) => {
    const curId = schoolIdRef.current;
    const levelOnly = classStreams.filter((c) => c.level === levelKey);
    const otherLevels = classStreams.filter((c) => c.level !== levelKey);
    const idx = levelOnly.findIndex((c) => c.id === classId);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= levelOnly.length) return;
    const reorderedLevel = [...levelOnly];
    const temp = reorderedLevel[idx];
    reorderedLevel[idx] = reorderedLevel[swapIdx];
    reorderedLevel[swapIdx] = temp;
    const merged = [...otherLevels, ...reorderedLevel];
    setClassStreams(merged);
    safeSetLocalStorage(`school_classes_${curId}`, JSON.stringify(merged));
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
  };

  const handleIntelligentSortLevelClasses = (levelKey: LevelKey) => {
    const curId = schoolIdRef.current;
    const otherLevels = classStreams.filter((c) => c.level !== levelKey);
    const sortedLevel = sortClassesIntelligently(
      classStreams.filter((c) => c.level === levelKey)
    );
    const merged = [...otherLevels, ...sortedLevel];
    setClassStreams(merged);
    safeSetLocalStorage(`school_classes_${curId}`, JSON.stringify(merged));
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    setSuccessMessage("Classes arranged in order.");
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const handleSaveClassEdit = async (id: string, levelKey: LevelKey) => {
    const curId = schoolIdRef.current;
    const trimmed = editClassName.trim();
    if (!trimmed) {
      alert("Class name cannot be empty.");
      return;
    }
    const oldClassObj = classStreams.find((c) => c.id === id);
    const oldName = oldClassObj ? oldClassObj.name : "";
    const newNameUpper = trimmed.toUpperCase();
    const exists = classStreams.some(
      (c) =>
        c.level === levelKey &&
        c.id !== id &&
        c.name.toLowerCase() === newNameUpper.toLowerCase()
    );
    if (exists) {
      alert("Another class with this name already exists under this level.");
      return;
    }
    const updatedClasses = sortClassesIntelligently(
      classStreams.map((c) => (c.id === id ? { ...c, name: newNameUpper } : c))
    );
    setClassStreams(updatedClasses);
    const updatedSubjects = subjects.map((s) => {
      if (s.level === levelKey && s.classStream === oldName) {
        return { ...s, classStream: newNameUpper };
      }
      return s;
    });
    setSubjects(updatedSubjects);
    setEditingClassId(null);
    safeSetLocalStorage(
      `school_classes_${curId}`,
      JSON.stringify(updatedClasses)
    );
    safeSetLocalStorage(
      `school_subjects_${curId}`,
      JSON.stringify(updatedSubjects)
    );
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    try {
      await setDoc(
        doc(db, "schools", curId, "classes", id),
        { id, level: levelKey, name: newNameUpper },
        { merge: true }
      );
      const batch = writeBatch(db);
      for (const sub of updatedSubjects) {
        if (sub.level === levelKey && sub.classStream === newNameUpper) {
          batch.set(doc(db, "schools", curId, "subjects", sub.id), sub, {
            merge: true,
          });
        }
      }
      await batch.commit();
    } catch {}
    setSuccessMessage(`Updated class name to ${newNameUpper}.`);
    setTimeout(() => setSuccessMessage(""), 3500);
  };

  const handleAddSubjectForLevel = async (levelKey: LevelKey) => {
    const curId = schoolIdRef.current;
    const draft = levelSubjectDrafts[levelKey];
    if (!draft.classStream) {
      alert(
        "Please register at least one Class Stream in this level before adding subjects."
      );
      return;
    }
    if (!draft.name.trim()) {
      alert("Please enter a subject name.");
      return;
    }
    const tests = Number(draft.testsMax) || 0;
    const midterms = Number(draft.midtermsMax) || 0;
    const exams = Number(draft.examsMax) || 0;
    if (tests < 0 || midterms < 0 || exams < 0) {
      alert("Maximum marks cannot be negative.");
      return;
    }
    const newEntry: SubjectConfig = {
      id: Date.now().toString(),
      level: levelKey,
      classStream: draft.classStream,
      name: draft.name.trim().toUpperCase(),
      testsMax: tests,
      midtermsMax: midterms,
      examsMax: exams,
    };
    const updatedSubjects = [...subjects, newEntry];
    setSubjects(updatedSubjects);
    safeSetLocalStorage(
      `school_subjects_${curId}`,
      JSON.stringify(updatedSubjects)
    );
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    try {
      await setDoc(
        doc(db, "schools", curId, "subjects", newEntry.id),
        newEntry,
        { merge: true }
      );
    } catch {}
    setLevelSubjectDrafts((prev) => ({
      ...prev,
      [levelKey]: {
        ...prev[levelKey],
        name: "",
        testsMax: "",
        midtermsMax: "",
        examsMax: "",
      },
    }));
  };

  const confirmDeleteSubject = async () => {
    const curId = schoolIdRef.current;
    if (!deletingSubject) return;
    const targetId = deletingSubject.id;
    const updated = subjects.filter((s) => s.id !== targetId);
    setSubjects(updated);
    safeSetLocalStorage(`school_subjects_${curId}`, JSON.stringify(updated));
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    try {
      await deleteDoc(doc(db, "schools", curId, "subjects", targetId));
    } catch {}
    setSuccessMessage(
      `Removed "${deletingSubject.name}" from ${deletingSubject.classStream}.`
    );
    setDeletingSubject(null);
    setTimeout(() => setSuccessMessage(""), 3500);
  };

  const handleStartEdit = (subject: SubjectConfig) => {
    setEditingSubjectId(subject.id);
    setEditForm({ ...subject });
  };

  const handleSaveEdit = async (id: string) => {
    const curId = schoolIdRef.current;
    if (
      editForm.testsMax < 0 ||
      editForm.midtermsMax < 0 ||
      editForm.examsMax < 0
    ) {
      alert("Maximum marks cannot be negative.");
      return;
    }
    const nextEntry: SubjectConfig = {
      ...editForm,
      name: editForm.name.toUpperCase(),
    };
    const updated = subjects.map((s) => (s.id === id ? nextEntry : s));
    setSubjects(updated);
    setEditingSubjectId(null);
    safeSetLocalStorage(`school_subjects_${curId}`, JSON.stringify(updated));
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    try {
      await setDoc(doc(db, "schools", curId, "subjects", id), nextEntry, {
        merge: true,
      });
    } catch {}
  };

  const handleCopySubjectsToLevelClasses = async (
    levelKey: LevelKey,
    sourceClass: string
  ) => {
    const curId = schoolIdRef.current;
    const sourceSubjects = subjects.filter(
      (s) => s.level === levelKey && s.classStream === sourceClass
    );
    if (sourceSubjects.length === 0) {
      alert(`No subjects found in ${sourceClass} to copy.`);
      return;
    }
    const levelClasses = sortClassesIntelligently(
      classStreams.filter((c) => c.level === levelKey)
    ).map((c) => c.name);
    const targetClasses = levelClasses.filter((c) => c !== sourceClass);
    if (targetClasses.length === 0) {
      alert("No other classes found in this level to copy into.");
      return;
    }
    const updatedSubjects = [...subjects];
    const addedEntries: SubjectConfig[] = [];
    targetClasses.forEach((targetClass) => {
      sourceSubjects.forEach((src) => {
        const exists = updatedSubjects.some(
          (s) =>
            s.level === levelKey &&
            s.classStream === targetClass &&
            s.name === src.name
        );
        if (!exists) {
          const copyEntry: SubjectConfig = {
            ...src,
            id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            classStream: targetClass,
          };
          updatedSubjects.push(copyEntry);
          addedEntries.push(copyEntry);
        }
      });
    });
    setSubjects(updatedSubjects);
    safeSetLocalStorage(
      `school_subjects_${curId}`,
      JSON.stringify(updatedSubjects)
    );
    window.dispatchEvent(new Event("schoolSettingsUpdated"));
    if (addedEntries.length > 0) {
      try {
        const batch = writeBatch(db);
        for (const item of addedEntries) {
          batch.set(doc(db, "schools", curId, "subjects", item.id), item, {
            merge: true,
          });
        }
        await batch.commit();
      } catch {}
    }
    alert(
      `Copied subjects from ${sourceClass} to remaining classes in this level.`
    );
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingAll) return;

    setIsSavingAll(true);
    setErrorMessage("");
    setSuccessMessage("");

    const curId = schoolIdRef.current;
    const sortedClasses = sortClassesIntelligently(classStreams);
    const activeClassNames = new Set(
      sortedClasses.map((c) => c.name.trim().toLowerCase())
    );
    const deletedSet = new Set(
      deletedClasses.map((d) => d.trim().toLowerCase())
    );
    const cleanedSubjects = subjects.filter((s) => {
      const key = s.classStream.trim().toLowerCase();
      return !deletedSet.has(key) && activeClassNames.has(key);
    });
    const cleanedLevelLabels: Record<LevelKey, AssessmentLabelsConfig> = {
      nursery: { ...levelAssessmentLabels.nursery },
      primary: { ...levelAssessmentLabels.primary },
      oLevel: { ...levelAssessmentLabels.oLevel },
      aLevel: { ...levelAssessmentLabels.aLevel },
    };

    setClassStreams(sortedClasses);
    setSubjects(cleanedSubjects);
    setLevelAssessmentLabels(cleanedLevelLabels);

    let localWriteFailed = false;
    const writes: [string, string][] = [
      [`school_name_${curId}`, schoolName],
      [`school_email_${curId}`, schoolEmail],
      [`school_motto_${curId}`, schoolMotto],
      [`school_slogan_${curId}`, schoolSlogan],
      [`school_ht_name_${curId}`, headTeacherName],
      [`school_dos_name_${curId}`, dosName],
      [`school_ht_signature_name_${curId}`, headTeacherSignatureName],
      [`school_dos_signature_name_${curId}`, dosSignatureName],
      [`school_phone1_${curId}`, phone1],
      [`school_phone2_${curId}`, phone2],
      [
        `school_academic_years_list_${curId}`,
        JSON.stringify(academicYearsList.filter((y) => y !== "ADD_NEW")),
      ],
      [`school_academic_year_${curId}`, academicYear],
      [`school_active_term_${curId}`, activeTerm],
      [`school_loc1_${curId}`, loc1],
      [`school_loc2_${curId}`, loc2],
      [`school_loc3_${curId}`, loc3],
      [`school_loc4_${curId}`, loc4],
      [`school_system_theme_${curId}`, systemTheme],
      [`school_global_view_mode_${curId}`, globalViewMode],
      [`school_logo_name_${curId}`, logoName],
      [`school_stamp_name_${curId}`, stampName],
      [
        `school_level_assessment_labels_${curId}`,
        JSON.stringify(cleanedLevelLabels),
      ],
      [
        `school_assessment_labels_${curId}`,
        JSON.stringify(cleanedLevelLabels.primary || DEFAULT_ASSESSMENT_LABELS),
      ],
      [`school_levels_v2_${curId}`, JSON.stringify(levels)],
      [`school_deleted_classes_${curId}`, JSON.stringify(deletedClasses)],
      [`school_classes_${curId}`, JSON.stringify(sortedClasses)],
      [`school_subjects_${curId}`, JSON.stringify(cleanedSubjects)],
    ];

    if (headTeacherSignatureBase64) {
      writes.push([
        `school_ht_signature_base64_${curId}`,
        headTeacherSignatureBase64,
      ]);
    }
    if (dosSignatureBase64) {
      writes.push([
        `school_dos_signature_base64_${curId}`,
        dosSignatureBase64,
      ]);
    }
    if (logoBase64) {
      writes.push([`school_logo_base64_${curId}`, logoBase64]);
    }
    if (stampBase64) {
      writes.push([`school_stamp_base64_${curId}`, stampBase64]);
    }

    for (const [k, v] of writes) {
      if (!safeSetLocalStorage(k, v)) {
        localWriteFailed = true;
      }
    }

    purgeDeletedClassesAcrossSystem(curId, deletedSet);
    window.dispatchEvent(new Event("schoolSettingsUpdated"));

    let firestoreSynced = false;
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, "schools", curId),
        buildSettingsPayload(curId, {
          levelAssessmentLabels: cleanedLevelLabels,
        }),
        { merge: true }
      );
      for (const cls of sortedClasses) {
        batch.set(doc(db, "schools", curId, "classes", cls.id), cls, {
          merge: true,
        });
      }
      for (const sub of cleanedSubjects) {
        batch.set(doc(db, "schools", curId, "subjects", sub.id), sub, {
          merge: true,
        });
      }
      await batch.commit();
      firestoreSynced = true;
    } catch {
      firestoreSynced = false;
    }

    setIsSavingAll(false);

    if (firestoreSynced && !localWriteFailed) {
      setSuccessMessage("Saved all configurations.");
    } else if (firestoreSynced && localWriteFailed) {
      setSuccessMessage("Synced to cloud (some large images skipped locally).");
    } else {
      setErrorMessage(
        "Saved locally, but cloud sync failed. Check connection or Firestore rules."
      );
    }

    setTimeout(() => {
      setSuccessMessage("");
      setErrorMessage("");
    }, 4500);
  };

  const activeLevelObj =
    enabledLevelsList.find((l) => l.key === selectedLevelTab) ||
    enabledLevelsList[0];
  const isDark = systemTheme === "dark";
  const fieldClass = `w-full px-3 py-2 rounded-xl text-sm font-semibold border transition ${
    isDark
      ? "bg-slate-950/90 border-slate-700 text-white focus:border-amber-400"
      : "bg-white/95 border-slate-300 text-slate-900 focus:border-blue-600"
  }`;

  return (
    <div
      className={`space-y-4 pb-8 text-sm transition-colors duration-200 ${
        isDark ? "bg-slate-950 text-slate-100" : "text-slate-900"
      }`}
    >
      {/* SUBJECT DELETION CONFIRMATION MODAL */}
      {deletingSubject && (
        <div className="fixed inset-0 bg-slate-950/75 z-50 flex items-center justify-center p-4">
          <div className="bg-rose-50 border-2 border-rose-600 p-5 rounded-2xl max-w-sm w-full shadow-xl space-y-3.5 text-slate-900">
            <div className="flex items-center space-x-2 text-rose-700 font-black text-sm uppercase">
              <span>⚠️</span>
              <span>Remove Subject</span>
            </div>
            <p className="text-xs font-semibold text-slate-800">
              Delete{" "}
              <span className="underline text-rose-700">
                {deletingSubject.name}
              </span>{" "}
              from{" "}
              <span className="font-mono">{deletingSubject.classStream}</span>?
            </p>
            <div className="flex space-x-2.5">
              <button
                type="button"
                onClick={() => setDeletingSubject(null)}
                className="flex-1 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteSubject}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-indigo-950 via-blue-900 to-teal-900 text-white px-4 py-3.5 rounded-2xl border-2 border-indigo-400/70 shadow-sm flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-lg">
            ⚙️
          </span>
          <div>
            <h2 className="text-base font-black text-white leading-tight tracking-wide">
              School Profile &amp; Settings
            </h2>
            <p className="text-xs text-indigo-200">
              General settings &amp; level classes and subjects.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {successMessage && (
            <span className="px-3 py-1.5 bg-emerald-100 border border-emerald-500 text-emerald-950 text-xs rounded-xl font-black">
              ✓ {successMessage}
            </span>
          )}
          {errorMessage && (
            <span className="px-3 py-1.5 bg-rose-100 border border-rose-500 text-rose-950 text-xs rounded-xl font-black">
              ! {errorMessage}
            </span>
          )}
          <button
            type="button"
            disabled={isSavingAll}
            onClick={handleSaveAll}
            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-black text-xs rounded-xl shadow-sm border border-amber-200 transition cursor-pointer"
          >
            {isSavingAll ? "⏳ Saving..." : "💾 Save All"}
          </button>
        </div>
      </div>

      {/* COLORED TWO-PART SWITCHER */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActivePart("general")}
          className={`px-3.5 py-2.5 rounded-xl border-2 text-left transition flex items-center gap-3 cursor-pointer ${
            activePart === "general"
              ? "bg-gradient-to-r from-blue-900 to-indigo-900 text-white border-blue-500 shadow-sm"
              : isDark
              ? "bg-slate-900 text-slate-200 border-blue-800/60 hover:border-blue-600"
              : "bg-blue-50/60 text-blue-950 border-blue-300 hover:bg-blue-100/60"
          }`}
        >
          <span className="w-8 h-8 rounded-lg bg-blue-500/25 border border-blue-400/40 flex items-center justify-center text-base shrink-0">
            🏛️
          </span>
          <div>
            <span className="text-[10px] uppercase tracking-wider font-extrabold opacity-80 block">
              Part 1
            </span>
            <span className="text-sm font-black">General Setting</span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setActivePart("level")}
          className={`px-3.5 py-2.5 rounded-xl border-2 text-left transition flex items-center gap-3 cursor-pointer ${
            activePart === "level"
              ? "bg-gradient-to-r from-violet-900 to-purple-900 text-white border-violet-400 shadow-sm"
              : isDark
              ? "bg-slate-900 text-slate-200 border-violet-800/60 hover:border-violet-600"
              : "bg-violet-50/60 text-violet-950 border-violet-300 hover:bg-violet-100/60"
          }`}
        >
          <span className="w-8 h-8 rounded-lg bg-violet-500/25 border border-violet-400/40 flex items-center justify-center text-base shrink-0">
            🎓
          </span>
          <div>
            <span className="text-[10px] uppercase tracking-wider font-extrabold opacity-80 block">
              Part 2
            </span>
            <span className="text-sm font-black">Level Setting</span>
          </div>
        </button>
      </div>

      <form onSubmit={handleSaveAll} className="space-y-4">
        {/* ==================== PART 1: GENERAL SETTING ==================== */}
        {activePart === "general" && (
          <div className="space-y-4">
            {/* GROUP 1: THEME, SCALE & ACADEMIC PERIOD */}
            <div
              className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
                isDark
                  ? "bg-slate-900/95 border-blue-700/80"
                  : "bg-blue-50/35 border-blue-400"
              }`}
            >
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between ${
                  isDark
                    ? "bg-blue-950/70 border-blue-800 text-blue-200"
                    : "bg-blue-100/80 border-blue-300 text-blue-950"
                }`}
              >
                <span className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
                  <span>🗓️</span>
                  <span>Theme, Scale &amp; Academic Period</span>
                </span>
              </div>
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-blue-900 dark:text-blue-300">
                    Appearance Mode
                  </label>
                  <select
                    value={systemTheme}
                    onChange={(e) =>
                      setSystemTheme(
                        e.target.value as "light" | "dark" | "system"
                      )
                    }
                    className={fieldClass}
                  >
                    <option value="light">☀️ Light Mode</option>
                    <option value="dark">🌙 Dark Mode</option>
                    <option value="system">💻 System Default</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-blue-900 dark:text-blue-300">
                    Master View Scale
                  </label>
                  <select
                    value={globalViewMode}
                    onChange={(e) =>
                      setGlobalViewMode(
                        e.target.value as "small" | "medium" | "large"
                      )
                    }
                    className={fieldClass}
                  >
                    <option value="small">Compact (Small)</option>
                    <option value="medium">Normal (Standard)</option>
                    <option value="large">Large</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-blue-900 dark:text-blue-300">
                    Academic Year *
                  </label>
                  <select
                    value={academicYear}
                    onChange={(e) => {
                      if (e.target.value === "ADD_NEW") {
                        handleAddNewAcademicYear();
                      } else {
                        setAcademicYear(e.target.value);
                      }
                    }}
                    className={fieldClass}
                  >
                    {academicYearsList.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                    <option value="ADD_NEW">+ Add New Academic Year...</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-blue-900 dark:text-blue-300">
                    Active Term *
                  </label>
                  <select
                    value={activeTerm}
                    onChange={(e) => setActiveTerm(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="Term 1">Term 1</option>
                    <option value="Term 2">Term 2</option>
                    <option value="Term 3">Term 3</option>
                  </select>
                </div>
              </div>
            </div>

            {/* GROUP 2: ACTIVE LEVELS, LANGUAGES & MIDTERMS */}
            <div
              className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
                isDark
                  ? "bg-slate-900/95 border-violet-700/80"
                  : "bg-violet-50/35 border-violet-400"
              }`}
            >
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between ${
                  isDark
                    ? "bg-violet-950/70 border-violet-800 text-violet-200"
                    : "bg-violet-100/85 border-violet-300 text-violet-950"
                }`}
              >
                <span className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
                  <span>🌐</span>
                  <span>Active Levels, Languages &amp; Midterms</span>
                </span>
                <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-violet-600 text-white">
                  {enabledLevelsList.length} Active
                </span>
              </div>
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {LEVEL_METADATA.map((lvl) => {
                  const cfg = levels[lvl.key];
                  return (
                    <div
                      key={lvl.key}
                      className={`p-3 rounded-xl border-2 space-y-2.5 transition ${
                        lvl.borderAccent
                      } ${
                        cfg.enabled
                          ? isDark
                            ? "bg-slate-950/90"
                            : "bg-white"
                          : isDark
                          ? "bg-slate-950/40 opacity-65"
                          : "bg-slate-100/70 opacity-75"
                      }`}
                    >
                      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
                        <span
                          className={`text-xs font-black uppercase px-2.5 py-0.5 rounded-md border ${lvl.badgeColor}`}
                        >
                          {lvl.title}
                        </span>
                        <input
                          type="checkbox"
                          checked={cfg.enabled}
                          onChange={(e) =>
                            setLevels({
                              ...levels,
                              [lvl.key]: { ...cfg, enabled: e.target.checked },
                            })
                          }
                          className="w-4 h-4 accent-violet-700 rounded cursor-pointer"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                            Language
                          </label>
                          <select
                            value={cfg.language}
                            disabled={!cfg.enabled}
                            onChange={(e) =>
                              setLevels({
                                ...levels,
                                [lvl.key]: { ...cfg, language: e.target.value },
                              })
                            }
                            className={`w-full px-2 py-1.5 rounded-lg text-xs font-bold disabled:opacity-45 border ${fieldClass}`}
                          >
                            <option value="English">English</option>
                            <option value="French">French</option>
                            <option value="Kinyarwanda">Kinyarwanda</option>
                            <option value="Kiswahili">Kiswahili</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                            Midterms
                          </label>
                          <select
                            value={cfg.midtermsCount}
                            disabled={!cfg.enabled}
                            onChange={(e) =>
                              setLevels({
                                ...levels,
                                [lvl.key]: {
                                  ...cfg,
                                  midtermsCount: e.target.value as
                                    | "1"
                                    | "2"
                                    | "3",
                                },
                              })
                            }
                            className={`w-full px-2 py-1.5 rounded-lg text-xs font-bold disabled:opacity-45 border ${fieldClass}`}
                          >
                            <option value="1">1 Midterm</option>
                            <option value="2">2 Midterms</option>
                            <option value="3">3 Midterms</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* GROUP 3: SCHOOL IDENTITY, LEADERSHIP & SIGNATURES */}
            <div
              className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
                isDark
                  ? "bg-slate-900/95 border-emerald-700/80"
                  : "bg-emerald-50/35 border-emerald-400"
              }`}
            >
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between ${
                  isDark
                    ? "bg-emerald-950/65 border-emerald-800 text-emerald-200"
                    : "bg-emerald-100/85 border-emerald-300 text-emerald-950"
                }`}
              >
                <span className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
                  <span>🏷️</span>
                  <span>School Identity, Leadership &amp; Signatures</span>
                </span>
              </div>
              <div className="p-3.5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      School Name *
                    </label>
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      Official Email *
                    </label>
                    <input
                      type="email"
                      value={schoolEmail}
                      onChange={(e) => setSchoolEmail(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      School Motto *
                    </label>
                    <input
                      type="text"
                      value={schoolMotto}
                      onChange={(e) => setSchoolMotto(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      Slogan (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Optional"
                      value={schoolSlogan}
                      onChange={(e) => setSchoolSlogan(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      Head Teacher Name (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Optional"
                      value={headTeacherName}
                      onChange={(e) => setHeadTeacherName(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      DOS Name (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Optional"
                      value={dosName}
                      onChange={(e) => setDosName(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      Phone 1 *
                    </label>
                    <input
                      type="text"
                      value={phone1}
                      onChange={(e) => setPhone1(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase mb-1 text-emerald-950 dark:text-emerald-300">
                      Phone 2 *
                    </label>
                    <input
                      type="text"
                      value={phone2}
                      onChange={(e) => setPhone2(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                </div>

                {/* Logo, Stamp & Optional Signatures */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-emerald-200 dark:border-emerald-900/60">
                  <div
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                      isDark
                        ? "bg-slate-950/80 border-slate-700"
                        : "bg-white border-emerald-200"
                    }`}
                  >
                    {logoBase64 ? (
                      <img
                        src={logoBase64}
                        alt="Logo"
                        className="w-10 h-10 object-contain rounded bg-white p-0.5 border shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded border border-dashed flex items-center justify-center text-[10px] opacity-60 shrink-0">
                        Logo
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black uppercase truncate text-emerald-900 dark:text-emerald-300">
                        School Logo
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-1">
                        <span className="text-xs truncate opacity-75">
                          {logoName}
                        </span>
                        <label className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageUpload(
                                e,
                                (name, b64) => {
                                  setLogoName(name);
                                  setLogoBase64(b64);
                                },
                                "school_logo"
                              )
                            }
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                      isDark
                        ? "bg-slate-950/80 border-slate-700"
                        : "bg-white border-emerald-200"
                    }`}
                  >
                    {stampBase64 ? (
                      <img
                        src={stampBase64}
                        alt="Stamp"
                        className="w-10 h-10 object-contain rounded bg-white p-0.5 border shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded border border-dashed flex items-center justify-center text-[10px] opacity-60 shrink-0">
                        Stamp
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black uppercase truncate text-emerald-900 dark:text-emerald-300">
                        Official Stamp
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-1">
                        <span className="text-xs truncate opacity-75">
                          {stampName}
                        </span>
                        <label className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageUpload(
                                e,
                                (name, b64) => {
                                  setStampName(name);
                                  setStampBase64(b64);
                                },
                                "school_stamp"
                              )
                            }
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                      isDark
                        ? "bg-slate-950/80 border-slate-700"
                        : "bg-white border-emerald-200"
                    }`}
                  >
                    {headTeacherSignatureBase64 ? (
                      <img
                        src={headTeacherSignatureBase64}
                        alt="HT Sig"
                        className="w-12 h-10 object-contain rounded bg-white p-0.5 border shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-10 rounded border border-dashed flex items-center justify-center text-[9px] opacity-60 shrink-0">
                        HT Sign
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase truncate text-emerald-900 dark:text-emerald-300">
                          HT Sign (Opt.)
                        </span>
                        {headTeacherSignatureBase64 && (
                          <button
                            type="button"
                            onClick={() => {
                              setHeadTeacherSignatureBase64("");
                              localStorage.removeItem(
                                `school_ht_signature_base64_${schoolIdRef.current}`
                              );
                              void syncSettingsToFirestore(
                                schoolIdRef.current,
                                { headTeacherSignatureBase64: "" }
                              );
                            }}
                            className="text-[10px] text-rose-600 font-bold cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-1">
                        <span className="text-xs truncate opacity-75">
                          {headTeacherSignatureName}
                        </span>
                        <label className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageUpload(
                                e,
                                (name, b64) => {
                                  setHeadTeacherSignatureName(name);
                                  setHeadTeacherSignatureBase64(b64);
                                },
                                "school_ht_signature"
                              )
                            }
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                      isDark
                        ? "bg-slate-950/80 border-slate-700"
                        : "bg-white border-emerald-200"
                    }`}
                  >
                    {dosSignatureBase64 ? (
                      <img
                        src={dosSignatureBase64}
                        alt="DOS Sig"
                        className="w-12 h-10 object-contain rounded bg-white p-0.5 border shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-10 rounded border border-dashed flex items-center justify-center text-[9px] opacity-60 shrink-0">
                        DOS Sign
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase truncate text-emerald-900 dark:text-emerald-300">
                          DOS Sign (Opt.)
                        </span>
                        {dosSignatureBase64 && (
                          <button
                            type="button"
                            onClick={() => {
                              setDosSignatureBase64("");
                              localStorage.removeItem(
                                `school_dos_signature_base64_${schoolIdRef.current}`
                              );
                              void syncSettingsToFirestore(
                                schoolIdRef.current,
                                { dosSignatureBase64: "" }
                              );
                            }}
                            className="text-[10px] text-rose-600 font-bold cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-1">
                        <span className="text-xs truncate opacity-75">
                          {dosSignatureName}
                        </span>
                        <label className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageUpload(
                                e,
                                (name, b64) => {
                                  setDosSignatureName(name);
                                  setDosSignatureBase64(b64);
                                },
                                "school_dos_signature"
                              )
                            }
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* GROUP 4: LOCATION HIERARCHY */}
            <div
              className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
                isDark
                  ? "bg-slate-900/95 border-sky-700/80"
                  : "bg-sky-50/35 border-sky-400"
              }`}
            >
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between ${
                  isDark
                    ? "bg-sky-950/65 border-sky-800 text-sky-200"
                    : "bg-sky-100/85 border-sky-300 text-sky-950"
                }`}
              >
                <span className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
                  <span>📍</span>
                  <span>Location Hierarchy</span>
                </span>
              </div>
              <div className="p-3.5 grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-sky-900 dark:text-sky-300">
                    1. Province / City
                  </label>
                  <input
                    type="text"
                    placeholder="Kigali"
                    value={loc1}
                    onChange={(e) => setLoc1(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-sky-900 dark:text-sky-300">
                    2. District
                  </label>
                  <input
                    type="text"
                    placeholder="Kicukiro"
                    value={loc2}
                    onChange={(e) => setLoc2(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-sky-900 dark:text-sky-300">
                    3. Sector
                  </label>
                  <input
                    type="text"
                    placeholder="Masaka"
                    value={loc3}
                    onChange={(e) => setLoc3(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1 text-sky-900 dark:text-sky-300">
                    4. Cell / Village
                  </label>
                  <input
                    type="text"
                    placeholder="Cyimo"
                    value={loc4}
                    onChange={(e) => setLoc4(e.target.value)}
                    className={fieldClass}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PART 2: LEVEL SETTING ==================== */}
        {activePart === "level" && (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
                isDark
                  ? "bg-slate-900/95 border-violet-700/80"
                  : "bg-violet-50/35 border-violet-400"
              }`}
            >
              <div
                className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 ${
                  isDark
                    ? "bg-violet-950/70 border-violet-800 text-violet-200"
                    : "bg-violet-100/85 border-violet-300 text-violet-950"
                }`}
              >
                <span className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
                  <span>🎓</span>
                  <span>Level Setting</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  {enabledLevelsList.map((lvl) => {
                    const isSelected = activeLevelObj?.key === lvl.key;
                    return (
                      <button
                        key={lvl.key}
                        type="button"
                        onClick={() => setSelectedLevelTab(lvl.key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition cursor-pointer border ${
                          isSelected
                            ? "bg-violet-700 text-amber-200 border-violet-900 shadow-sm"
                            : isDark
                            ? "bg-slate-950 text-slate-300 border-slate-700"
                            : "bg-white text-slate-800 border-violet-300 hover:bg-violet-50"
                        }`}
                      >
                        {lvl.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!activeLevelObj ? (
                <div className="p-4 text-xs font-bold">
                  Enable a level in General Setting first.
                </div>
              ) : (
                (() => {
                  const lvl = activeLevelObj;
                  const levelLabels =
                    levelAssessmentLabels[lvl.key] ||
                    DEFAULT_ASSESSMENT_LABELS;
                  const classesInLevel = classStreams.filter(
                    (c) => c.level === lvl.key
                  );
                  let currentViewStream = selectedViewStreams[lvl.key];
                  if (
                    !classesInLevel.some((c) => c.name === currentViewStream) &&
                    classesInLevel.length > 0
                  ) {
                    currentViewStream = classesInLevel[0].name;
                  }
                  const levelSubjects = subjects.filter(
                    (s) =>
                      s.level === lvl.key && s.classStream === currentViewStream
                  );
                  const draft = levelSubjectDrafts[lvl.key];
                  return (
                    <div className="p-3.5 space-y-4">
                      {/* PER-LEVEL ASSESSMENT NAMES BOX */}
                      <div
                        className={`rounded-2xl border-2 overflow-hidden shadow-sm ${
                          isDark
                            ? "bg-slate-950/85 border-amber-700/80"
                            : "bg-amber-50/45 border-amber-400"
                        }`}
                      >
                        <div
                          className={`px-4 py-2 border-b flex items-center justify-between ${
                            isDark
                              ? "bg-amber-950/65 border-amber-800 text-amber-200"
                              : "bg-amber-100/90 border-amber-300 text-amber-950"
                          }`}
                        >
                          <span className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
                            <span>✏️</span>
                            <span>Assessment Names ({lvl.title})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleResetLevelLabels(lvl.key)}
                            className="text-xs font-extrabold underline cursor-pointer"
                          >
                            Reset Default
                          </button>
                        </div>
                        <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div
                            className={`p-2.5 rounded-xl border ${
                              isDark
                                ? "bg-slate-900/90 border-amber-800/60"
                                : "bg-white border-amber-200"
                            }`}
                          >
                            <label className="block text-[10px] font-extrabold uppercase mb-1 text-amber-950 dark:text-amber-300">
                              Tests Label
                            </label>
                            <input
                              type="text"
                              value={levelLabels.testsLabel}
                              onChange={(e) =>
                                handleUpdateLevelLabel(
                                  lvl.key,
                                  "testsLabel",
                                  e.target.value
                                )
                              }
                              className={fieldClass}
                            />
                          </div>
                          <div
                            className={`p-2.5 rounded-xl border ${
                              isDark
                                ? "bg-slate-900/90 border-amber-800/60"
                                : "bg-white border-amber-200"
                            }`}
                          >
                            <label className="block text-[10px] font-extrabold uppercase mb-1 text-amber-950 dark:text-amber-300">
                              Midterms Label
                            </label>
                            <input
                              type="text"
                              value={levelLabels.midtermsLabel}
                              onChange={(e) =>
                                handleUpdateLevelLabel(
                                  lvl.key,
                                  "midtermsLabel",
                                  e.target.value
                                )
                              }
                              className={fieldClass}
                            />
                          </div>
                          <div
                            className={`p-2.5 rounded-xl border ${
                              isDark
                                ? "bg-slate-900/90 border-amber-800/60"
                                : "bg-white border-amber-200"
                            }`}
                          >
                            <label className="block text-[10px] font-extrabold uppercase mb-1 text-amber-950 dark:text-amber-300">
                              Exams Label
                            </label>
                            <input
                              type="text"
                              value={levelLabels.examsLabel}
                              onChange={(e) =>
                                handleUpdateLevelLabel(
                                  lvl.key,
                                  "examsLabel",
                                  e.target.value
                                )
                              }
                              className={fieldClass}
                            />
                          </div>
                        </div>
                      </div>

                      {/* SUB-BOX 1: CLASSES */}
                      <div
                        className={`rounded-xl border-2 overflow-hidden ${
                          isDark
                            ? "bg-slate-950/85 border-indigo-700/70"
                            : "bg-white border-indigo-300"
                        }`}
                      >
                        <div
                          className={`px-3.5 py-2 border-b flex flex-wrap justify-between items-center gap-2 ${
                            isDark
                              ? "bg-indigo-950/60 border-indigo-800"
                              : "bg-indigo-50 border-indigo-200"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`text-xs font-black uppercase px-2.5 py-0.5 rounded border ${lvl.badgeColor}`}
                            >
                              {lvl.title} ({classesInLevel.length})
                            </span>
                            <span className="text-xs opacity-80">
                              {levels[lvl.key].language} •{" "}
                              {levels[lvl.key].midtermsCount} Midterm(s)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleIntelligentSortLevelClasses(lvl.key)
                            }
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg cursor-pointer"
                          >
                            ↕️ Smart Order
                          </button>
                        </div>
                        <div className="p-3 space-y-2.5">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="Class name..."
                              value={newClassInputs[lvl.key]}
                              onChange={(e) =>
                                setNewClassInputs({
                                  ...newClassInputs,
                                  [lvl.key]: e.target.value,
                                })
                              }
                              className={`flex-1 ${fieldClass}`}
                            />
                            <button
                              type="button"
                              onClick={() => handleAddClassForLevel(lvl.key)}
                              className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-amber-200 font-black text-xs rounded-xl cursor-pointer shrink-0"
                            >
                              + Add Class
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {classesInLevel.map((cls, clsIdx) => {
                              const classSubCount = subjects.filter(
                                (s) =>
                                  s.level === lvl.key &&
                                  s.classStream === cls.name
                              ).length;
                              const isEditingThisClass =
                                editingClassId === cls.id;
                              return (
                                <span
                                  key={cls.id}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                                    isDark
                                      ? "bg-slate-900 border-indigo-800/70 text-white"
                                      : "bg-indigo-50/70 border-indigo-200 text-indigo-950"
                                  }`}
                                >
                                  {isEditingThisClass ? (
                                    <span className="inline-flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={editClassName}
                                        onChange={(e) =>
                                          setEditClassName(e.target.value)
                                        }
                                        className="px-2 py-0.5 bg-white border border-indigo-500 rounded text-xs text-slate-900 w-24"
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSaveClassEdit(cls.id, lvl.key)
                                        }
                                        className="px-2 py-0.5 bg-emerald-600 text-white rounded text-xs font-bold cursor-pointer"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingClassId(null)}
                                        className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-xs cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </span>
                                  ) : (
                                    <>
                                      <span>{cls.name}</span>
                                      <span className="text-[10px] font-mono bg-indigo-200/80 text-indigo-950 px-1.5 rounded">
                                        {classSubCount}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={clsIdx === 0}
                                        onClick={() =>
                                          handleMoveClassInLevel(
                                            lvl.key,
                                            cls.id,
                                            "up"
                                          )
                                        }
                                        className="text-xs font-bold disabled:opacity-25 cursor-pointer"
                                        title="Move Left"
                                      >
                                        ↑
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          clsIdx === classesInLevel.length - 1
                                        }
                                        onClick={() =>
                                          handleMoveClassInLevel(
                                            lvl.key,
                                            cls.id,
                                            "down"
                                          )
                                        }
                                        className="text-xs font-bold disabled:opacity-25 cursor-pointer"
                                        title="Move Right"
                                      >
                                        ↓
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingClassId(cls.id);
                                          setEditClassName(cls.name);
                                        }}
                                        className="text-amber-600 hover:text-amber-800 text-xs cursor-pointer"
                                        title="Rename"
                                      >
                                        ✏️
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveClassStream(cls.id)
                                        }
                                        className="text-rose-600 hover:text-rose-800 font-black text-sm leading-none cursor-pointer"
                                        title="Delete"
                                      >
                                        ×
                                      </button>
                                    </>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* SUB-BOX 2: SUBJECTS & MAX MARKS */}
                      <div
                        className={`rounded-xl border-2 overflow-hidden ${
                          isDark
                            ? "bg-slate-950/85 border-teal-700/70"
                            : "bg-white border-teal-300"
                        }`}
                      >
                        <div
                          className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${
                            isDark
                              ? "bg-teal-950/60 border-teal-800"
                              : "bg-teal-50 border-teal-200"
                          }`}
                        >
                          <span className="text-xs font-black uppercase text-teal-950 dark:text-teal-200">
                            📚 Subjects — {currentViewStream || "None"} (
                            {levelSubjects.length})
                          </span>
                          {classesInLevel.length > 1 && (
                            <div className="flex items-center gap-2">
                              <select
                                id={`copySource_${lvl.key}`}
                                className="px-2.5 py-1 rounded-lg border text-xs font-bold bg-white text-slate-900 border-teal-300 cursor-pointer"
                              >
                                {classesInLevel.map((c) => {
                                  const cCount = subjects.filter(
                                    (s) =>
                                      s.level === lvl.key &&
                                      s.classStream === c.name
                                  ).length;
                                  return (
                                    <option key={c.id} value={c.name}>
                                      {c.name} ({cCount})
                                    </option>
                                  );
                                })}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  const selectEl = document.getElementById(
                                    `copySource_${lvl.key}`
                                  ) as HTMLSelectElement | null;
                                  if (selectEl)
                                    handleCopySubjectsToLevelClasses(
                                      lvl.key,
                                      selectEl.value
                                    );
                                }}
                                className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs rounded-lg cursor-pointer"
                              >
                                Copy Subjects
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="p-3 space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                            <div>
                              <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                                Class
                              </label>
                              <select
                                value={draft.classStream}
                                onChange={(e) =>
                                  setLevelSubjectDrafts({
                                    ...levelSubjectDrafts,
                                    [lvl.key]: {
                                      ...draft,
                                      classStream: e.target.value,
                                    },
                                  })
                                }
                                className={fieldClass}
                              >
                                {classesInLevel.length === 0 ? (
                                  <option value="">None</option>
                                ) : (
                                  classesInLevel.map((c) => (
                                    <option key={c.id} value={c.name}>
                                      {c.name}
                                    </option>
                                  ))
                                )}
                              </select>
                            </div>
                            <div className="col-span-2 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                                Subject
                              </label>
                              <input
                                type="text"
                                placeholder="Subject name"
                                value={draft.name}
                                onChange={(e) =>
                                  setLevelSubjectDrafts({
                                    ...levelSubjectDrafts,
                                    [lvl.key]: {
                                      ...draft,
                                      name: e.target.value,
                                    },
                                  })
                                }
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                                {levelLabels.testsLabel}
                              </label>
                              <input
                                type="number"
                                min="0"
                                placeholder="20"
                                value={draft.testsMax}
                                onChange={(e) =>
                                  setLevelSubjectDrafts({
                                    ...levelSubjectDrafts,
                                    [lvl.key]: {
                                      ...draft,
                                      testsMax: e.target.value,
                                    },
                                  })
                                }
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                                {levelLabels.midtermsLabel}
                              </label>
                              <input
                                type="number"
                                min="0"
                                placeholder="30"
                                value={draft.midtermsMax}
                                onChange={(e) =>
                                  setLevelSubjectDrafts({
                                    ...levelSubjectDrafts,
                                    [lvl.key]: {
                                      ...draft,
                                      midtermsMax: e.target.value,
                                    },
                                  })
                                }
                                className={fieldClass}
                              />
                            </div>
                            <div className="flex gap-2">
                              <div className="flex-1">
                                <label className="block text-[10px] font-bold uppercase mb-1 opacity-75">
                                  {levelLabels.examsLabel}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="50"
                                  value={draft.examsMax}
                                  onChange={(e) =>
                                    setLevelSubjectDrafts({
                                      ...levelSubjectDrafts,
                                      [lvl.key]: {
                                        ...draft,
                                        examsMax: e.target.value,
                                      },
                                    })
                                  }
                                  className={fieldClass}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAddSubjectForLevel(lvl.key)}
                                className="px-3 py-2 bg-teal-700 hover:bg-teal-800 text-amber-200 font-black text-xs rounded-xl cursor-pointer shrink-0"
                              >
                                + Add
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {classesInLevel.map((cls) => {
                              const isSelected = currentViewStream === cls.name;
                              const count = subjects.filter(
                                (s) =>
                                  s.level === lvl.key &&
                                  s.classStream === cls.name
                              ).length;
                              return (
                                <button
                                  key={cls.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedViewStreams({
                                      ...selectedViewStreams,
                                      [lvl.key]: cls.name,
                                    })
                                  }
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border inline-flex items-center gap-1.5 ${
                                    isSelected
                                      ? "bg-teal-800 text-white border-teal-950"
                                      : isDark
                                      ? "bg-slate-900 text-slate-300 border-slate-700"
                                      : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
                                  }`}
                                >
                                  <span>{cls.name}</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                      isSelected
                                        ? "bg-amber-300 text-slate-950"
                                        : "bg-slate-200 text-slate-800"
                                    }`}
                                  >
                                    {count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="rounded-xl border overflow-x-auto border-teal-200 dark:border-slate-700">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead className="bg-gradient-to-r from-indigo-950 via-blue-950 to-teal-950 text-white text-[11px] uppercase font-bold">
                                <tr>
                                  <th className="px-3 py-2">Subject</th>
                                  <th className="px-3 py-2 font-mono">
                                    {levelLabels.testsLabel}
                                  </th>
                                  <th className="px-3 py-2 font-mono">
                                    {levelLabels.midtermsLabel}
                                  </th>
                                  <th className="px-3 py-2 font-mono">
                                    {levelLabels.examsLabel}
                                  </th>
                                  <th className="px-3 py-2 text-right">
                                    Actions
                                  </th>
                                </tr>
                              </thead>
                              <tbody
                                className={`divide-y ${
                                  isDark
                                    ? "divide-slate-800 bg-slate-900"
                                    : "divide-slate-200 bg-white"
                                }`}
                              >
                                {levelSubjects.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={5}
                                      className="px-3 py-4 text-center opacity-60"
                                    >
                                      No subjects yet.
                                    </td>
                                  </tr>
                                ) : (
                                  levelSubjects.map((s) => {
                                    const isEditing = editingSubjectId === s.id;
                                    return (
                                      <tr key={s.id}>
                                        {isEditing ? (
                                          <>
                                            <td className="px-2.5 py-1.5">
                                              <input
                                                type="text"
                                                value={editForm.name}
                                                onChange={(e) =>
                                                  setEditForm({
                                                    ...editForm,
                                                    name: e.target.value,
                                                  })
                                                }
                                                className="w-full px-2 py-1 bg-white border border-teal-400 rounded text-xs font-bold text-slate-900"
                                              />
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                              <input
                                                type="number"
                                                min="0"
                                                value={editForm.testsMax}
                                                onChange={(e) =>
                                                  setEditForm({
                                                    ...editForm,
                                                    testsMax: Number(
                                                      e.target.value
                                                    ),
                                                  })
                                                }
                                                className="w-16 px-2 py-1 bg-white border border-teal-400 rounded text-xs font-mono text-slate-900"
                                              />
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                              <input
                                                type="number"
                                                min="0"
                                                value={editForm.midtermsMax}
                                                onChange={(e) =>
                                                  setEditForm({
                                                    ...editForm,
                                                    midtermsMax: Number(
                                                      e.target.value
                                                    ),
                                                  })
                                                }
                                                className="w-16 px-2 py-1 bg-white border border-teal-400 rounded text-xs font-mono text-slate-900"
                                              />
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                              <input
                                                type="number"
                                                min="0"
                                                value={editForm.examsMax}
                                                onChange={(e) =>
                                                  setEditForm({
                                                    ...editForm,
                                                    examsMax: Number(
                                                      e.target.value
                                                    ),
                                                  })
                                                }
                                                className="w-16 px-2 py-1 bg-white border border-teal-400 rounded text-xs font-mono text-slate-900"
                                              />
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right space-x-1.5 whitespace-nowrap">
                                              <button
                                                type="button"
                                                onClick={() => handleSaveEdit(s.id)}
                                                className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                                              >
                                                Save
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingSubjectId(null)
                                                }
                                                className="px-2 py-1 bg-slate-200 text-slate-800 rounded-lg text-xs cursor-pointer"
                                              >
                                                ✕
                                              </button>
                                            </td>
                                          </>
                                        ) : (
                                          <>
                                            <td className="px-3 py-2 font-bold">
                                              {s.name}
                                            </td>
                                            <td className="px-3 py-2 font-mono">
                                              {s.testsMax}
                                            </td>
                                            <td className="px-3 py-2 font-mono">
                                              {s.midtermsMax}
                                            </td>
                                            <td className="px-3 py-2 font-mono">
                                              {s.examsMax}
                                            </td>
                                            <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                                              <button
                                                type="button"
                                                onClick={() => handleStartEdit(s)}
                                                className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg text-xs font-bold cursor-pointer"
                                              >
                                                Edit
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setDeletingSubject(s)
                                                }
                                                className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 rounded-lg text-xs font-bold cursor-pointer"
                                              >
                                                Remove
                                              </button>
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
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
