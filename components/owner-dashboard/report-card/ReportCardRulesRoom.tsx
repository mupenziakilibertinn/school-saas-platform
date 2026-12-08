"use client";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";

export type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";
export type ReportAssessmentType = "midterm" | "end_of_term" | "end_of_year";
export type RuleSectionKey =
  | "signatories"
  | "subjects"
  | "grades"
  | "ranking"
  | "fields";

export interface AssessmentLabelsConfig {
  testsLabel: string;
  midtermsLabel: string;
  examsLabel: string;
}

export interface DynamicGradeRule {
  id: string;
  label: string;
  minPct: number;
  maxPct: number;
  color: string;
}

export interface MarksColorBandRule {
  id: string;
  label: string;
  minPct: number;
  maxPct: number;
  color: string;
}

export interface GradeThresholds {
  excellentMin: number;
  veryGoodMin: number;
  goodMin: number;
  passMin: number;
  excellentLabel: string;
  veryGoodLabel: string;
  goodLabel: string;
  passLabel: string;
  failLabel: string;
  excellentColor: string;
  veryGoodColor: string;
  goodColor: string;
  passColor: string;
  failColor: string;
}

export interface LevelReportCardRules {
  level: LevelKey;
  layoutFormat: "standard" | "compact" | "detailed";
  borderStyle: "formal_double" | "clean_single" | "modern_card";
  accentColor: string;
  showLogo: boolean;
  showMotto: boolean;
  showSlogan: boolean;
  showLocationHierarchy: boolean;
  locationDepth: "province_only" | "province_district" | "full_hierarchy";
  showSchoolEmail: boolean;
  showPhone1: boolean;
  showPhone2: boolean;
  showAcademicYear: boolean;
  showActiveTerm: boolean;
  showStudentPhoto: boolean;
  showRegNumber: boolean;
  showSdmsCode: boolean;
  showClassStream: boolean;
  showGender: boolean;
  gradingMode: "marks_percentage" | "grades_only";
  showTestsColumn: boolean;
  showMidtermsColumn: boolean;
  showExamsColumn: boolean;
  showMaxMarksColumn: boolean;
  showSubjectTotal: boolean;
  showSubjectPercentage: boolean;
  showSubjectGrade: boolean;
  showSubjectRemark: boolean;
  useColoredGrades: boolean;
  applyColorsOnPrint: boolean;
  colorGradeStyle: "badge" | "cell" | "both";
  gradeThresholds: GradeThresholds;
  dynamicGrades: DynamicGradeRule[];
  colorBands: MarksColorBandRule[];
  subjectsByAssessment: Record<ReportAssessmentType, Record<string, boolean>>;
  coCurricularSubjectsByAssessment: Record<ReportAssessmentType, Record<string, boolean>>;
  showGrandTotal: boolean;
  showOverallPercentage: boolean;
  showOverallGrade: boolean;
  showClassAverageOverall: boolean;
  rankMode: "rank_numbers" | "colors_by_marks";
  showRank: boolean;
  showClassSize: boolean;
  rankDisplayStyle: "ordinal" | "numbers" | "words";
  tieRankHandling: "shared" | "sequential" | "standard";
  showConductSection: boolean;
  showAttendanceSection: boolean;
  showAutoRemarks: boolean;
  allowManualRemarkOverride: boolean;
  showNextTermDate: boolean;
  nextTermDate: string;
  showIssueDate: boolean;
  showClassTeacherName: boolean;
  showClassTeacherSignature: boolean;
  showDosName: boolean;
  showDosSignature: boolean;
  showHeadTeacherName: boolean;
  showHeadTeacherSignature: boolean;
  showParentSignature: boolean;
  showStamp: boolean;
  showPromotionDecision: boolean;
}

interface ClassStreamItem {
  id: string;
  level: LevelKey;
  name: string;
}

interface SubjectItem {
  id: string;
  level: LevelKey;
  classStream: string;
  name: string;
  testsMax?: number;
  midtermsMax?: number;
  examsMax?: number;
}

interface RegisteredStaffMember {
  id: string;
  name: string;
  role?: string;
  assignedClassStream?: string;
  badgeExtraRole?: string;
  levels?: LevelKey[];
  photoUrl?: string;
  signatureUrl?: string;
}

interface SectionColorTheme {
  buttonActive: string;
  buttonIdle: string;
  badgeActive: string;
  badgeIdle: string;
  cardBg: string;
  headerBorder: string;
  titleText: string;
}

const RULE_SECTIONS: {
  key: RuleSectionKey;
  number: string;
  title: string;
  shortDesc: string;
  theme: SectionColorTheme;
}[] = [
  {
    key: "signatories",
    number: "1",
    title: "Signatories & Class Teachers",
    shortDesc: "Names, signatures & teachers",
    theme: {
      buttonActive:
        "bg-gradient-to-br from-blue-800 to-indigo-950 text-white border-blue-950 shadow-md",
      buttonIdle: "bg-blue-50/80 hover:bg-blue-100/80 text-blue-950 border-blue-300",
      badgeActive: "bg-amber-300 text-slate-950",
      badgeIdle: "bg-blue-200 text-blue-950",
      cardBg:
        "bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/55 border-blue-400",
      headerBorder: "border-blue-200",
      titleText: "text-blue-950",
    },
  },
  {
    key: "subjects",
    number: "2",
    title: "Subjects & Co-Curricular",
    shortDesc: "Subjects & co-curricular group",
    theme: {
      buttonActive:
        "bg-gradient-to-br from-teal-700 to-emerald-900 text-white border-teal-950 shadow-md",
      buttonIdle: "bg-teal-50/80 hover:bg-teal-100/80 text-teal-950 border-teal-300",
      badgeActive: "bg-amber-300 text-slate-950",
      badgeIdle: "bg-teal-200 text-teal-950",
      cardBg:
        "bg-gradient-to-br from-teal-50/65 via-white to-emerald-50/50 border-teal-400",
      headerBorder: "border-teal-200",
      titleText: "text-teal-950",
    },
  },
  {
    key: "grades",
    number: "3",
    title: "Dynamic Grades & Print Colors",
    shortDesc: "Grades, ranges & print color",
    theme: {
      buttonActive:
        "bg-gradient-to-br from-cyan-700 to-sky-900 text-white border-cyan-950 shadow-md",
      buttonIdle: "bg-cyan-50/80 hover:bg-cyan-100/80 text-cyan-950 border-cyan-300",
      badgeActive: "bg-amber-300 text-slate-950",
      badgeIdle: "bg-cyan-200 text-cyan-950",
      cardBg:
        "bg-gradient-to-br from-cyan-50/65 via-white to-sky-50/50 border-cyan-400",
      headerBorder: "border-cyan-200",
      titleText: "text-cyan-950",
    },
  },
  {
    key: "ranking",
    number: "4",
    title: "Ranking & Marks Color Bands",
    shortDesc: "Positions or marks colors",
    theme: {
      buttonActive:
        "bg-gradient-to-br from-violet-700 to-purple-950 text-white border-violet-950 shadow-md",
      buttonIdle: "bg-violet-50/80 hover:bg-violet-100/80 text-violet-950 border-violet-300",
      badgeActive: "bg-amber-300 text-slate-950",
      badgeIdle: "bg-violet-200 text-violet-950",
      cardBg:
        "bg-gradient-to-br from-violet-50/65 via-white to-purple-50/50 border-violet-400",
      headerBorder: "border-violet-200",
      titleText: "text-violet-950",
    },
  },
  {
    key: "fields",
    number: "5",
    title: "Fields, Columns & Dates",
    shortDesc: "Totals, columns & report fields",
    theme: {
      buttonActive:
        "bg-gradient-to-br from-amber-600 to-orange-800 text-white border-orange-950 shadow-md",
      buttonIdle: "bg-amber-50/85 hover:bg-amber-100/80 text-amber-950 border-amber-300",
      badgeActive: "bg-white text-orange-950",
      badgeIdle: "bg-amber-200 text-amber-950",
      cardBg:
        "bg-gradient-to-br from-amber-50/65 via-white to-orange-50/50 border-amber-400",
      headerBorder: "border-amber-200",
      titleText: "text-amber-950",
    },
  },
];

const DEFAULT_ASSESSMENT_LABELS: AssessmentLabelsConfig = {
  testsLabel: "Tests",
  midtermsLabel: "Midterms",
  examsLabel: "Exams",
};

const RULES_STORAGE_KEYS = [
  (id: string) => `report_card_rules_${id}`,
  (id: string) => `school_report_card_rules_${id}`,
];

function normalizeKey(val?: string): string {
  return (val || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getDefaultDynamicGrades(th: GradeThresholds): DynamicGradeRule[] {
  return [
    {
      id: "grade_1",
      label: th.excellentLabel || "A",
      minPct: th.excellentMin ?? 80,
      maxPct: 100,
      color: th.excellentColor || "#15803d",
    },
    {
      id: "grade_2",
      label: th.veryGoodLabel || "B",
      minPct: th.veryGoodMin ?? 70,
      maxPct: Math.max(0, (th.excellentMin ?? 80) - 0.1),
      color: th.veryGoodColor || "#1d4ed8",
    },
    {
      id: "grade_3",
      label: th.goodLabel || "C",
      minPct: th.goodMin ?? 60,
      maxPct: Math.max(0, (th.veryGoodMin ?? 70) - 0.1),
      color: th.goodColor || "#0e7490",
    },
    {
      id: "grade_4",
      label: th.passLabel || "D",
      minPct: th.passMin ?? 50,
      maxPct: Math.max(0, (th.goodMin ?? 60) - 0.1),
      color: th.passColor || "#b45309",
    },
    {
      id: "grade_5",
      label: th.failLabel || "F",
      minPct: 0,
      maxPct: Math.max(0, (th.passMin ?? 50) - 0.1),
      color: th.failColor || "#b91c1c",
    },
  ];
}

function getDefaultColorBands(th: GradeThresholds): MarksColorBandRule[] {
  return [
    {
      id: "band_1",
      label: "Excellent",
      minPct: th.excellentMin ?? 80,
      maxPct: 100,
      color: th.excellentColor || "#15803d",
    },
    {
      id: "band_2",
      label: "Very Good",
      minPct: th.veryGoodMin ?? 70,
      maxPct: Math.max(0, (th.excellentMin ?? 80) - 0.1),
      color: th.veryGoodColor || "#1d4ed8",
    },
    {
      id: "band_3",
      label: "Good",
      minPct: th.goodMin ?? 60,
      maxPct: Math.max(0, (th.veryGoodMin ?? 70) - 0.1),
      color: th.goodColor || "#0e7490",
    },
    {
      id: "band_4",
      label: "Pass",
      minPct: th.passMin ?? 50,
      maxPct: Math.max(0, (th.goodMin ?? 60) - 0.1),
      color: th.passColor || "#b45309",
    },
    {
      id: "band_5",
      label: "Below Pass",
      minPct: 0,
      maxPct: Math.max(0, (th.passMin ?? 50) - 0.1),
      color: th.failColor || "#b91c1c",
    },
  ];
}

function mergeLevelRules(
  level: LevelKey,
  raw: Partial<LevelReportCardRules> | undefined
): LevelReportCardRules {
  const base = getDefaultRulesForLevel(level);
  if (!raw) return base;

  const legacyDosEnabled =
    typeof (raw as any).showDosSignature === "boolean"
      ? (raw as any).showDosSignature
      : base.showDosName;
  const legacyHtEnabled =
    typeof (raw as any).showHeadTeacherSignature === "boolean"
      ? (raw as any).showHeadTeacherSignature
      : base.showHeadTeacherName;

  const mergedThresholds: GradeThresholds = {
    ...base.gradeThresholds,
    ...(raw.gradeThresholds || {}),
  };

  const safeDynamicGrades: DynamicGradeRule[] =
    Array.isArray(raw.dynamicGrades) && raw.dynamicGrades.length > 0
      ? raw.dynamicGrades.map((g, idx) => ({
          id: String(g?.id || `grade_${idx + 1}`),
          label: String(g?.label ?? ""),
          minPct: Number(g?.minPct ?? 0),
          maxPct: Number(g?.maxPct ?? 100),
          color: String(g?.color || "#1e3a8a"),
        }))
      : getDefaultDynamicGrades(mergedThresholds);

  const safeColorBands: MarksColorBandRule[] =
    Array.isArray(raw.colorBands) && raw.colorBands.length > 0
      ? raw.colorBands.map((b, idx) => ({
          id: String(b?.id || `band_${idx + 1}`),
          label: String(b?.label ?? ""),
          minPct: Number(b?.minPct ?? 0),
          maxPct: Number(b?.maxPct ?? 100),
          color: String(b?.color || "#1e3a8a"),
        }))
      : getDefaultColorBands(mergedThresholds);

  return {
    ...base,
    ...raw,
    level,
    showSdmsCode:
      typeof raw.showSdmsCode === "boolean"
        ? raw.showSdmsCode
        : typeof (raw as any).showSdmsCodeTable === "boolean"
        ? (raw as any).showSdmsCodeTable
        : base.showSdmsCode,
    applyColorsOnPrint:
      typeof raw.applyColorsOnPrint === "boolean"
        ? raw.applyColorsOnPrint
        : base.applyColorsOnPrint,
    showDosName: typeof raw.showDosName === "boolean" ? raw.showDosName : legacyDosEnabled,
    showDosSignature:
      typeof raw.showDosSignature === "boolean" ? raw.showDosSignature : legacyDosEnabled,
    showHeadTeacherName:
      typeof raw.showHeadTeacherName === "boolean"
        ? raw.showHeadTeacherName
        : legacyHtEnabled,
    showHeadTeacherSignature:
      typeof raw.showHeadTeacherSignature === "boolean"
        ? raw.showHeadTeacherSignature
        : legacyHtEnabled,
    gradeThresholds: mergedThresholds,
    dynamicGrades: safeDynamicGrades,
    colorBands: safeColorBands,
    subjectsByAssessment: {
      midterm: { ...(raw.subjectsByAssessment?.midterm || {}) },
      end_of_term: { ...(raw.subjectsByAssessment?.end_of_term || {}) },
      end_of_year: { ...(raw.subjectsByAssessment?.end_of_year || {}) },
    },
    coCurricularSubjectsByAssessment: {
      midterm: { ...(raw.coCurricularSubjectsByAssessment?.midterm || {}) },
      end_of_term: { ...(raw.coCurricularSubjectsByAssessment?.end_of_term || {}) },
      end_of_year: { ...(raw.coCurricularSubjectsByAssessment?.end_of_year || {}) },
    },
  };
}

export function getDefaultRulesForLevel(level: LevelKey): LevelReportCardRules {
  const baseThresholds: GradeThresholds = {
    excellentMin: 80,
    veryGoodMin: 70,
    goodMin: 60,
    passMin: 50,
    excellentLabel: "A",
    veryGoodLabel: "B",
    goodLabel: "C",
    passLabel: "D",
    failLabel: "F",
    excellentColor: "#15803d",
    veryGoodColor: "#1d4ed8",
    goodColor: "#0e7490",
    passColor: "#b45309",
    failColor: "#b91c1c",
  };

  return {
    level,
    layoutFormat: "standard",
    borderStyle: "formal_double",
    accentColor: "#1e3a8a",
    showLogo: true,
    showMotto: true,
    showSlogan: true,
    showLocationHierarchy: true,
    locationDepth: "full_hierarchy",
    showSchoolEmail: true,
    showPhone1: true,
    showPhone2: false,
    showAcademicYear: true,
    showActiveTerm: true,
    showStudentPhoto: false,
    showRegNumber: false,
    showSdmsCode: false,
    showClassStream: true,
    showGender: true,
    gradingMode: "marks_percentage",
    showTestsColumn: true,
    showMidtermsColumn: true,
    showExamsColumn: true,
    showMaxMarksColumn: true,
    showSubjectTotal: true,
    showSubjectPercentage: true,
    showSubjectGrade: true,
    showSubjectRemark: false,
    useColoredGrades: true,
    applyColorsOnPrint: true,
    colorGradeStyle: "badge",
    gradeThresholds: baseThresholds,
    dynamicGrades: getDefaultDynamicGrades(baseThresholds),
    colorBands: getDefaultColorBands(baseThresholds),
    subjectsByAssessment: {
      midterm: {},
      end_of_term: {},
      end_of_year: {},
    },
    coCurricularSubjectsByAssessment: {
      midterm: {},
      end_of_term: {},
      end_of_year: {},
    },
    showGrandTotal: true,
    showOverallPercentage: true,
    showOverallGrade: true,
    showClassAverageOverall: true,
    rankMode: "rank_numbers",
    showRank: true,
    showClassSize: true,
    rankDisplayStyle: "ordinal",
    tieRankHandling: "shared",
    showConductSection: true,
    showAttendanceSection: true,
    showAutoRemarks: true,
    allowManualRemarkOverride: true,
    showNextTermDate: false,
    nextTermDate: "",
    showIssueDate: true,
    showClassTeacherName: true,
    showClassTeacherSignature: true,
    showDosName: true,
    showDosSignature: true,
    showHeadTeacherName: true,
    showHeadTeacherSignature: true,
    showParentSignature: false,
    showStamp: true,
    showPromotionDecision: level === "primary" || level === "oLevel" || level === "aLevel",
  };
}

const LEVEL_LABELS: Record<LevelKey, string> = {
  nursery: "Nursery",
  primary: "Primary",
  oLevel: "O-Level",
  aLevel: "A-Level",
};

interface ReportCardRulesRoomProps {
  onProceedToGenerator?: () => void;
}

export default function ReportCardRulesRoom({ onProceedToGenerator }: ReportCardRulesRoomProps) {
  const params = useParams();
  const schoolId = ((params.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [activeLevel, setActiveLevel] = useState<LevelKey>("primary");
  const [selectedSection, setSelectedSection] = useState<RuleSectionKey>("signatories");
  const [showAllSections, setShowAllSections] = useState<boolean>(false);
  const [activeAssessmentTab, setActiveAssessmentTab] = useState<ReportAssessmentType>("midterm");
  const [savedToast, setSavedToast] = useState<string>("");
  const [studentIdLabel, setStudentIdLabel] = useState<string>("SDMS Code");

  const [schoolMeta, setSchoolMeta] = useState({
    schoolName: "New Generation School",
    schoolEmail: "",
    schoolMotto: "",
    schoolSlogan: "",
    headTeacherName: "",
    dosName: "",
    phone1: "",
    phone2: "",
    academicYear: "2026-2027",
    activeTerm: "Term 1",
    loc1: "",
    loc2: "",
    loc3: "",
    loc4: "",
    logoBase64: "",
    stampBase64: "",
    levels: {
      nursery: { enabled: true, language: "English", midtermsCount: "1" },
      primary: { enabled: true, language: "English", midtermsCount: "2" },
      oLevel: { enabled: false, language: "English", midtermsCount: "2" },
      aLevel: { enabled: false, language: "French", midtermsCount: "2" },
    } as Record<LevelKey, { enabled: boolean; language: string; midtermsCount: string }>,
  });

  const [levelAssessmentLabels, setLevelAssessmentLabels] = useState<
    Record<LevelKey, AssessmentLabelsConfig>
  >({
    nursery: { ...DEFAULT_ASSESSMENT_LABELS },
    primary: { ...DEFAULT_ASSESSMENT_LABELS },
    oLevel: { ...DEFAULT_ASSESSMENT_LABELS },
    aLevel: { ...DEFAULT_ASSESSMENT_LABELS },
  });

  const [classesList, setClassesList] = useState<ClassStreamItem[]>([]);
  const [subjectsList, setSubjectsList] = useState<SubjectItem[]>([]);
  const [staffList, setStaffList] = useState<RegisteredStaffMember[]>([]);

  const [rulesByLevel, setRulesByLevel] = useState<Record<LevelKey, LevelReportCardRules>>({
    nursery: getDefaultRulesForLevel("nursery"),
    primary: getDefaultRulesForLevel("primary"),
    oLevel: getDefaultRulesForLevel("oLevel"),
    aLevel: getDefaultRulesForLevel("aLevel"),
  });

  const rulesByLevelRef = useRef(rulesByLevel);
  rulesByLevelRef.current = rulesByLevel;

  const persistRulesToStorage = useCallback(
    (nextRules: Record<LevelKey, LevelReportCardRules>) => {
      if (typeof window === "undefined") return;
      const curId = schoolIdRef.current;
      const serialized = JSON.stringify(nextRules);
      RULES_STORAGE_KEYS.forEach((makeKey) => {
        localStorage.setItem(makeKey(curId), serialized);
      });
      window.dispatchEvent(new Event("reportCardRulesUpdated"));
    },
    []
  );

  const loadSchoolAndRules = useCallback(() => {
    if (typeof window === "undefined") return;
    const curId = schoolIdRef.current;

    const savedIdLabel = localStorage.getItem(`school_student_id_label_${curId}`);
    setStudentIdLabel(savedIdLabel && savedIdLabel.trim() ? savedIdLabel.trim() : "SDMS Code");

    let parsedLevels: Record<
      LevelKey,
      { enabled: boolean; language: string; midtermsCount: string }
    > = {
      nursery: { enabled: true, language: "English", midtermsCount: "1" },
      primary: { enabled: true, language: "English", midtermsCount: "2" },
      oLevel: { enabled: false, language: "English", midtermsCount: "2" },
      aLevel: { enabled: false, language: "French", midtermsCount: "2" },
    };

    const rawLevels = localStorage.getItem(`school_levels_v2_${curId}`);
    if (rawLevels) {
      try {
        parsedLevels = { ...parsedLevels, ...JSON.parse(rawLevels) };
      } catch (e) {}
    }

    setSchoolMeta({
      schoolName: localStorage.getItem(`school_name_${curId}`) || "NEW GENERATION SCHOOL",
      schoolEmail: localStorage.getItem(`school_email_${curId}`) || "",
      schoolMotto: localStorage.getItem(`school_motto_${curId}`) || "",
      schoolSlogan: localStorage.getItem(`school_slogan_${curId}`) || "",
      headTeacherName: localStorage.getItem(`school_ht_name_${curId}`) || "",
      dosName: localStorage.getItem(`school_dos_name_${curId}`) || "",
      phone1: localStorage.getItem(`school_phone1_${curId}`) || "",
      phone2: localStorage.getItem(`school_phone2_${curId}`) || "",
      academicYear: localStorage.getItem(`school_academic_year_${curId}`) || "2026-2027",
      activeTerm: localStorage.getItem(`school_active_term_${curId}`) || "Term 1",
      loc1: localStorage.getItem(`school_loc1_${curId}`) || "",
      loc2: localStorage.getItem(`school_loc2_${curId}`) || "",
      loc3: localStorage.getItem(`school_loc3_${curId}`) || "",
      loc4: localStorage.getItem(`school_loc4_${curId}`) || "",
      logoBase64: localStorage.getItem(`school_logo_base64_${curId}`) || "",
      stampBase64: localStorage.getItem(`school_stamp_base64_${curId}`) || "",
      levels: parsedLevels,
    });

    let legacyLabels: AssessmentLabelsConfig = { ...DEFAULT_ASSESSMENT_LABELS };
    const rawLegacyLabels = localStorage.getItem(`school_assessment_labels_${curId}`);
    if (rawLegacyLabels) {
      try {
        legacyLabels = { ...legacyLabels, ...JSON.parse(rawLegacyLabels) };
      } catch (e) {}
    }

    const nextLevelLabels: Record<LevelKey, AssessmentLabelsConfig> = {
      nursery: { ...legacyLabels },
      primary: { ...legacyLabels },
      oLevel: { ...legacyLabels },
      aLevel: { ...legacyLabels },
    };

    const rawPerLevelLabels = localStorage.getItem(`school_level_assessment_labels_${curId}`);
    if (rawPerLevelLabels) {
      try {
        const parsedPerLevel = JSON.parse(rawPerLevelLabels);
        (Object.keys(nextLevelLabels) as LevelKey[]).forEach((k) => {
          if (parsedPerLevel?.[k]) {
            nextLevelLabels[k] = {
              testsLabel:
                typeof parsedPerLevel[k].testsLabel === "string"
                  ? parsedPerLevel[k].testsLabel
                  : legacyLabels.testsLabel,
              midtermsLabel:
                typeof parsedPerLevel[k].midtermsLabel === "string"
                  ? parsedPerLevel[k].midtermsLabel
                  : legacyLabels.midtermsLabel,
              examsLabel:
                typeof parsedPerLevel[k].examsLabel === "string"
                  ? parsedPerLevel[k].examsLabel
                  : legacyLabels.examsLabel,
            };
          }
        });
      } catch (e) {}
    }
    setLevelAssessmentLabels(nextLevelLabels);

    const deletedRaw = localStorage.getItem(`school_deleted_classes_${curId}`);
    let deletedSet = new Set<string>();
    if (deletedRaw) {
      try {
        const arr = JSON.parse(deletedRaw);
        if (Array.isArray(arr)) {
          deletedSet = new Set(arr.map((x: any) => normalizeKey(String(x))));
        }
      } catch (e) {}
    }

    const rawClasses = localStorage.getItem(`school_classes_${curId}`);
    if (rawClasses) {
      try {
        const parsed = JSON.parse(rawClasses);
        if (Array.isArray(parsed)) {
          setClassesList(
            parsed.filter((c: ClassStreamItem) => !deletedSet.has(normalizeKey(c.name)))
          );
        }
      } catch (e) {}
    }

    const rawSubjects = localStorage.getItem(`school_subjects_${curId}`);
    if (rawSubjects) {
      try {
        const parsed = JSON.parse(rawSubjects);
        setSubjectsList(Array.isArray(parsed) ? parsed : []);
      } catch (e) {}
    }

    const rawStaff =
      localStorage.getItem(`school_staff_directory_${curId}`) ||
      localStorage.getItem(`school_teachers_${curId}`) ||
      localStorage.getItem(`school_staff_${curId}`);
    if (rawStaff) {
      try {
        const parsed = JSON.parse(rawStaff);
        if (Array.isArray(parsed)) {
          setStaffList(
            parsed.map((t: any, idx: number) => {
              const rawClassVal =
                t.assignedClassStream ??
                t.assignedClass ??
                t.classStream ??
                t.className ??
                t.class ??
                "";
              const assignedVal = Array.isArray(rawClassVal)
                ? rawClassVal.join(", ")
                : String(rawClassVal);
              return {
                id: String(t.id ?? `staff_${idx}`),
                name: String(t.name ?? t.fullName ?? `Staff ${idx + 1}`),
                role: String(t.role ?? t.position ?? ""),
                assignedClassStream: deletedSet.has(normalizeKey(assignedVal)) ? "" : assignedVal,
                badgeExtraRole: String(t.badgeExtraRole ?? ""),
                levels: Array.isArray(t.levels) ? t.levels : [],
                photoUrl: String(t.photoUrl ?? ""),
                signatureUrl: String(t.signatureUrl ?? t.signatureBase64 ?? ""),
              };
            })
          );
        }
      } catch (e) {}
    }

    const rawRules =
      localStorage.getItem(`report_card_rules_${curId}`) ||
      localStorage.getItem(`school_report_card_rules_${curId}`);
    if (rawRules) {
      try {
        const parsed = JSON.parse(rawRules);
        setRulesByLevel({
          nursery: mergeLevelRules("nursery", parsed?.nursery),
          primary: mergeLevelRules("primary", parsed?.primary),
          oLevel: mergeLevelRules("oLevel", parsed?.oLevel),
          aLevel: mergeLevelRules("aLevel", parsed?.aLevel),
        });
      } catch (e) {}
    }
  }, []);

  useEffect(() => {
    loadSchoolAndRules();
    const handleSync = () => loadSchoolAndRules();
    window.addEventListener("schoolSettingsUpdated", handleSync);
    window.addEventListener("staffAssignmentsUpdated", handleSync);
    window.addEventListener("reportCardRulesUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    window.addEventListener("focus", handleSync);
    return () => {
      window.removeEventListener("schoolSettingsUpdated", handleSync);
      window.removeEventListener("staffAssignmentsUpdated", handleSync);
      window.removeEventListener("reportCardRulesUpdated", handleSync);
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("focus", handleSync);
    };
  }, [loadSchoolAndRules]);

  const enabledLevels = useMemo(
    () => (Object.keys(LEVEL_LABELS) as LevelKey[]).filter((k) => schoolMeta.levels[k]?.enabled),
    [schoolMeta.levels]
  );

  useEffect(() => {
    if (enabledLevels.length > 0 && !enabledLevels.includes(activeLevel)) {
      setActiveLevel(enabledLevels[0]);
    }
  }, [enabledLevels, activeLevel]);

  const currentRules = rulesByLevel[activeLevel] || getDefaultRulesForLevel(activeLevel);
  const currentLabels = levelAssessmentLabels[activeLevel] || DEFAULT_ASSESSMENT_LABELS;

  const updateCurrentRules = useCallback(
    (updater: (prev: LevelReportCardRules) => LevelReportCardRules) => {
      setRulesByLevel((prev) => {
        const existing = prev[activeLevel] || getDefaultRulesForLevel(activeLevel);
        const next = {
          ...prev,
          [activeLevel]: updater(existing),
        };
        rulesByLevelRef.current = next;
        return next;
      });
    },
    [activeLevel]
  );

  const toggleBoolRule = (key: keyof LevelReportCardRules) => {
    updateCurrentRules((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Dynamic grade CRUD helpers
  const addDynamicGrade = () => {
    updateCurrentRules((prev) => {
      const list = Array.isArray(prev.dynamicGrades) ? prev.dynamicGrades : [];
      const nextIndex = list.length + 1;
      return {
        ...prev,
        dynamicGrades: [
          ...list,
          {
            id: `grade_${Date.now()}_${nextIndex}`,
            label: `G${nextIndex}`,
            minPct: 0,
            maxPct: 100,
            color: prev.accentColor || "#1e3a8a",
          },
        ],
      };
    });
  };

  const updateDynamicGrade = (
    id: string,
    patch: Partial<Pick<DynamicGradeRule, "label" | "minPct" | "maxPct" | "color">>
  ) => {
    updateCurrentRules((prev) => ({
      ...prev,
      dynamicGrades: (Array.isArray(prev.dynamicGrades) ? prev.dynamicGrades : []).map((g) =>
        g.id === id ? { ...g, ...patch } : g
      ),
    }));
  };

  const removeDynamicGrade = (id: string) => {
    updateCurrentRules((prev) => {
      const list = Array.isArray(prev.dynamicGrades) ? prev.dynamicGrades : [];
      if (list.length <= 1) return prev;
      return {
        ...prev,
        dynamicGrades: list.filter((g) => g.id !== id),
      };
    });
  };

  // Marks-range color bands CRUD helpers (when rankMode === "colors_by_marks")
  const addColorBand = () => {
    updateCurrentRules((prev) => {
      const list = Array.isArray(prev.colorBands) ? prev.colorBands : [];
      const nextIndex = list.length + 1;
      return {
        ...prev,
        colorBands: [
          ...list,
          {
            id: `band_${Date.now()}_${nextIndex}`,
            label: `Range ${nextIndex}`,
            minPct: 0,
            maxPct: 100,
            color: prev.accentColor || "#1e3a8a",
          },
        ],
      };
    });
  };

  const updateColorBand = (
    id: string,
    patch: Partial<Pick<MarksColorBandRule, "label" | "minPct" | "maxPct" | "color">>
  ) => {
    updateCurrentRules((prev) => ({
      ...prev,
      colorBands: (Array.isArray(prev.colorBands) ? prev.colorBands : []).map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    }));
  };

  const removeColorBand = (id: string) => {
    updateCurrentRules((prev) => {
      const list = Array.isArray(prev.colorBands) ? prev.colorBands : [];
      if (list.length <= 1) return prev;
      return {
        ...prev,
        colorBands: list.filter((b) => b.id !== id),
      };
    });
  };

  const levelClasses = useMemo(
    () => classesList.filter((c) => c.level === activeLevel),
    [classesList, activeLevel]
  );

  const levelSubjects = useMemo(
    () => subjectsList.filter((s) => s.level === activeLevel),
    [subjectsList, activeLevel]
  );

  const groupedSubjectsByClass = useMemo(() => {
    const groups: { key: string; label: string; subjects: SubjectItem[] }[] = [];
    const byStream = new Map<string, SubjectItem[]>();
    levelSubjects.forEach((sub) => {
      const streamLabel = (sub.classStream || "").trim() || "General / Unassigned Class";
      const list = byStream.get(streamLabel) || [];
      list.push(sub);
      byStream.set(streamLabel, list);
    });
    levelClasses.forEach((cls) => {
      const list = byStream.get(cls.name);
      if (list && list.length > 0) {
        groups.push({ key: cls.id || cls.name, label: cls.name, subjects: list });
        byStream.delete(cls.name);
      }
    });
    byStream.forEach((list, streamLabel) => {
      groups.push({ key: streamLabel, label: streamLabel, subjects: list });
    });
    return groups;
  }, [levelSubjects, levelClasses]);

  const classTeacherAssignmentsForLevel = useMemo(() => {
    return levelClasses.map((cls) => {
      const clsKey = normalizeKey(cls.name);
      const assignedTeachers = staffList.filter((st) => {
        const rawAssignment = st.assignedClassStream || "";
        const parts = rawAssignment
          .split(/[,;/|]+/)
          .map((p) => normalizeKey(p))
          .filter(Boolean);
        return parts.includes(clsKey) || normalizeKey(rawAssignment) === clsKey;
      });
      return {
        classId: cls.id,
        className: cls.name,
        teachers: assignedTeachers,
      };
    });
  }, [levelClasses, staffList]);

  const totalAssignedClassTeachersCount = useMemo(() => {
    const uniqueIds = new Set<string>();
    classTeacherAssignmentsForLevel.forEach((item) => {
      item.teachers.forEach((t) => uniqueIds.add(t.id));
    });
    return uniqueIds.size;
  }, [classTeacherAssignmentsForLevel]);

  const isSubjectEnabledForAssessment = (
    assessment: ReportAssessmentType,
    subjectId: string
  ): boolean => {
    const map = currentRules.subjectsByAssessment?.[assessment] || {};
    if (Object.prototype.hasOwnProperty.call(map, subjectId)) {
      return Boolean(map[subjectId]);
    }
    return true;
  };

  const toggleSubjectForAssessment = (subjectId: string) => {
    updateCurrentRules((prev) => {
      const currentMap = prev.subjectsByAssessment?.[activeAssessmentTab] || {};
      const nextVal = !isSubjectEnabledForAssessment(activeAssessmentTab, subjectId);
      return {
        ...prev,
        subjectsByAssessment: {
          ...prev.subjectsByAssessment,
          [activeAssessmentTab]: {
            ...currentMap,
            [subjectId]: nextVal,
          },
        },
      };
    });
  };

  const setSubsetSubjectsForAssessment = (targets: SubjectItem[], enabled: boolean) => {
    updateCurrentRules((prev) => {
      const currentMap = prev.subjectsByAssessment?.[activeAssessmentTab] || {};
      const nextMap: Record<string, boolean> = { ...currentMap };
      targets.forEach((sub) => {
        nextMap[sub.id] = enabled;
      });
      return {
        ...prev,
        subjectsByAssessment: {
          ...prev.subjectsByAssessment,
          [activeAssessmentTab]: nextMap,
        },
      };
    });
  };

  // Co-curricular activities helpers per assessment
  const isCoCurricularSubject = (
    assessment: ReportAssessmentType,
    subjectId: string
  ): boolean => {
    const map = currentRules.coCurricularSubjectsByAssessment?.[assessment] || {};
    return Boolean(map[subjectId]);
  };

  const toggleCoCurricularSubject = (subjectId: string) => {
    updateCurrentRules((prev) => {
      const currentMap = prev.coCurricularSubjectsByAssessment?.[activeAssessmentTab] || {};
      const nextVal = !Boolean(currentMap[subjectId]);
      return {
        ...prev,
        coCurricularSubjectsByAssessment: {
          ...prev.coCurricularSubjectsByAssessment,
          [activeAssessmentTab]: {
            ...currentMap,
            [subjectId]: nextVal,
          },
        },
      };
    });
  };

  const setSubsetCoCurricularForAssessment = (targets: SubjectItem[], isCoCurricular: boolean) => {
    updateCurrentRules((prev) => {
      const currentMap = prev.coCurricularSubjectsByAssessment?.[activeAssessmentTab] || {};
      const nextMap: Record<string, boolean> = { ...currentMap };
      targets.forEach((sub) => {
        nextMap[sub.id] = isCoCurricular;
      });
      return {
        ...prev,
        coCurricularSubjectsByAssessment: {
          ...prev.coCurricularSubjectsByAssessment,
          [activeAssessmentTab]: nextMap,
        },
      };
    });
  };

  const saveRules = (goNext = false) => {
    const snapshot = rulesByLevelRef.current;
    persistRulesToStorage(snapshot);
    setSavedToast(`Saved report card rules for ${LEVEL_LABELS[activeLevel]}.`);
    setTimeout(() => setSavedToast(""), 3000);
    if (goNext && onProceedToGenerator) {
      onProceedToGenerator();
    }
  };

  const renderToggleRow = (
    label: string,
    checked: boolean,
    onChange: () => void,
    hint?: string,
    boxStyle = "bg-indigo-50/70 border-2 border-indigo-300 hover:bg-indigo-100/70"
  ) => (
    <label
      className={`flex items-center justify-between gap-3 p-2.5 rounded-xl cursor-pointer transition shadow-xs ${boxStyle}`}
    >
      <div className="min-w-0">
        <span className="text-xs font-extrabold text-slate-950 block truncate">{label}</span>
        {hint && (
          <span className="text-[10px] font-semibold text-slate-600 block truncate">{hint}</span>
        )}
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="w-4 h-4 accent-blue-700 cursor-pointer shrink-0"
      />
    </label>
  );

  const shouldShowSection = (key: RuleSectionKey) => showAllSections || selectedSection === key;

  const sectionThemes = useMemo(() => {
    const map = {} as Record<RuleSectionKey, SectionColorTheme>;
    RULE_SECTIONS.forEach((s) => {
      map[s.key] = s.theme;
    });
    return map;
  }, []);

  return (
    <div className="space-y-5 pb-12">
      {/* HEADER BAR */}
      <div className="bg-gradient-to-r from-indigo-950 via-blue-900 to-teal-900 text-white p-5 rounded-3xl border-2 border-indigo-400 shadow-xl flex flex-wrap justify-between items-center gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-amber-300 bg-amber-500/20 px-2.5 py-1 rounded-lg border border-amber-300/50">
            ⚙️ Part 1: Report Card Rules Engine
          </span>
          <h2 className="text-xl font-black mt-1.5">
            {schoolMeta.schoolName} — Report Card Rules
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => saveRules(false)}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer transition shadow border border-amber-200"
          >
            💾 Save Rules
          </button>
          {onProceedToGenerator && (
            <button
              type="button"
              onClick={() => saveRules(true)}
              className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black cursor-pointer transition shadow border border-emerald-200"
            >
              📄 Generate Report Cards →
            </button>
          )}
        </div>
      </div>

      {savedToast && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 text-emerald-950 text-xs font-extrabold shadow-xs">
          ✅ {savedToast}
        </div>
      )}

      {/* LEVEL SELECTOR TABS */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-violet-50/70 border-2 border-violet-300">
        <div className="flex flex-wrap gap-2">
          {enabledLevels.map((lvl) => {
            const isActive = lvl === activeLevel;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setActiveLevel(lvl)}
                className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer border-2 ${
                  isActive
                    ? "bg-gradient-to-r from-blue-800 to-indigo-900 text-amber-200 border-blue-950 shadow"
                    : "bg-white text-slate-800 border-violet-200 hover:bg-violet-100/70"
                }`}
              >
                {LEVEL_LABELS[lvl]} ({schoolMeta.levels[lvl]?.language || "English"})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAllSections((prev) => !prev)}
          className={`px-3 py-1.5 rounded-xl text-[11px] font-black border-2 cursor-pointer transition ${
            showAllSections
              ? "bg-amber-300 text-slate-950 border-amber-500"
              : "bg-white text-slate-800 border-violet-200 hover:bg-violet-100/60"
          }`}
        >
          {showAllSections ? "Single-Section Mode" : "Show All 5 Together"}
        </button>
      </div>

      {/* 5 COLORED CHOICE BUTTONS SHOWN IMMEDIATELY ON SCREEN */}
      <div className="bg-white/95 p-3 rounded-3xl border-2 border-slate-300 shadow-sm space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wide text-slate-900 px-1">
          Choose What You Want to Set (5 Colored Rule Parts):
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {RULE_SECTIONS.map((sec) => {
            const isSelected = !showAllSections && selectedSection === sec.key;
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => {
                  setShowAllSections(false);
                  setSelectedSection(sec.key);
                }}
                className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                  isSelected ? sec.theme.buttonActive : sec.theme.buttonIdle
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      isSelected ? sec.theme.badgeActive : sec.theme.badgeIdle
                    }`}
                  >
                    Part {sec.number}
                  </span>
                </div>
                <div className="text-xs font-black leading-snug mt-0.5">{sec.title}</div>
                <div
                  className={`text-[10px] leading-tight ${
                    isSelected ? "opacity-90" : "opacity-75"
                  }`}
                >
                  {sec.shortDesc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* PART 1: SIGNATORIES & CLASS TEACHERS (BLUE / INDIGO) */}
      {shouldShowSection("signatories") && (
        <div
          className={`p-5 rounded-3xl border-2 shadow-sm space-y-4 ${sectionThemes.signatories.cardBg}`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 ${sectionThemes.signatories.headerBorder}`}
          >
            <div>
              <h3 className={`text-sm font-black uppercase ${sectionThemes.signatories.titleText}`}>
                1. Signatories & Assigned Class Teachers
              </h3>
              <p className="text-[11px] text-slate-600">
                Toggle names and signatures independently for Class Teacher, DOS, Headteacher, and
                Parent.
              </p>
            </div>
            <span className="text-[10px] font-black px-3 py-1 rounded-full bg-blue-100 text-blue-950 border border-blue-300">
              {totalAssignedClassTeachersCount} assigned class teacher(s) in{" "}
              {LEVEL_LABELS[activeLevel]}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {renderToggleRow(
              "Class Teacher Name",
              currentRules.showClassTeacherName,
              () => toggleBoolRule("showClassTeacherName"),
              "Each class shows its own assigned teacher",
              "bg-sky-50/80 border-2 border-sky-300 hover:bg-sky-100/70"
            )}
            {renderToggleRow(
              "Class Teacher Signature",
              currentRules.showClassTeacherSignature,
              () => toggleBoolRule("showClassTeacherSignature"),
              "Each class teacher's saved signature",
              "bg-sky-50/80 border-2 border-sky-300 hover:bg-sky-100/70"
            )}
            {renderToggleRow(
              "DOS Name",
              currentRules.showDosName,
              () => toggleBoolRule("showDosName"),
              schoolMeta.dosName || "Not set in Settings/Staff",
              "bg-emerald-50/80 border-2 border-emerald-300 hover:bg-emerald-100/70"
            )}
            {renderToggleRow(
              "DOS Signature",
              currentRules.showDosSignature,
              () => toggleBoolRule("showDosSignature"),
              "DOS signature from settings/staff",
              "bg-emerald-50/80 border-2 border-emerald-300 hover:bg-emerald-100/70"
            )}
            {renderToggleRow(
              "Headteacher Name",
              currentRules.showHeadTeacherName,
              () => toggleBoolRule("showHeadTeacherName"),
              schoolMeta.headTeacherName || "Not set in Settings/Staff",
              "bg-amber-50/80 border-2 border-amber-300 hover:bg-amber-100/70"
            )}
            {renderToggleRow(
              "Headteacher Signature",
              currentRules.showHeadTeacherSignature,
              () => toggleBoolRule("showHeadTeacherSignature"),
              "Headteacher signature from settings/staff",
              "bg-amber-50/80 border-2 border-amber-300 hover:bg-amber-100/70"
            )}
            {renderToggleRow(
              "Parent / Guardian Signature",
              currentRules.showParentSignature,
              () => toggleBoolRule("showParentSignature"),
              "Parent signature line on report card",
              "bg-violet-50/80 border-2 border-violet-300 hover:bg-violet-100/70"
            )}
          </div>

          <div className="p-3.5 rounded-2xl border-2 border-indigo-300 bg-indigo-50/45 space-y-2.5">
            <div className="text-[11px] font-black uppercase text-indigo-950">
              Assigned Class Teachers by Class ({LEVEL_LABELS[activeLevel]})
            </div>
            {classTeacherAssignmentsForLevel.length === 0 ? (
              <div className="text-xs text-slate-600">No classes registered for this level.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {classTeacherAssignmentsForLevel.map((item) => {
                  const hasTeacher = item.teachers.length > 0;
                  return (
                    <div
                      key={item.classId}
                      className={`px-3 py-2 rounded-xl border-2 flex items-center justify-between gap-2 text-xs ${
                        hasTeacher
                          ? "bg-white border-emerald-300"
                          : "bg-amber-50/60 border-amber-300"
                      }`}
                    >
                      <span className="font-black text-blue-950 shrink-0">{item.className}:</span>
                      <span
                        className={`font-bold truncate text-right ${
                          hasTeacher ? "text-emerald-900" : "text-amber-800"
                        }`}
                      >
                        {hasTeacher ? item.teachers.map((t) => t.name).join(", ") : "Unassigned"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PART 2: SUBJECTS & CO-CURRICULAR ACTIVITIES BY ASSESSMENT TYPE (TEAL / EMERALD) */}
      {shouldShowSection("subjects") && (
        <div
          className={`p-5 rounded-3xl border-2 shadow-sm space-y-4 ${sectionThemes.subjects.cardBg}`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b-2 ${sectionThemes.subjects.headerBorder}`}
          >
            <div>
              <h3 className={`text-sm font-black uppercase ${sectionThemes.subjects.titleText}`}>
                2. Subjects & Co-Curricular Activities (Class by Class)
              </h3>
              <p className="text-[11px] text-slate-600">
                Tick which subjects appear on each assessment report, and flag any subject as a{" "}
                <span className="font-bold text-amber-800">Co-Curricular Activity</span> so it
                groups separately from core subjects.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 bg-teal-100/80 p-1 rounded-2xl border border-teal-300">
              {(
                [
                  { key: "midterm", label: "Midterm" },
                  { key: "end_of_term", label: "End of Term" },
                  { key: "end_of_year", label: "End of Year" },
                ] as { key: ReportAssessmentType; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveAssessmentTab(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${
                    activeAssessmentTab === tab.key
                      ? "bg-teal-800 text-amber-200 shadow"
                      : "text-teal-950 hover:bg-white/80"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-bold text-slate-800">
              {LEVEL_LABELS[activeLevel]} — {groupedSubjectsByClass.length} class group(s),{" "}
              {levelSubjects.length} subject(s)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSubsetSubjectsForAssessment(levelSubjects, true)}
                className="px-2.5 py-1 rounded-lg bg-teal-100 hover:bg-teal-200 border border-teal-300 text-[11px] font-bold text-teal-950 cursor-pointer"
              >
                Tick All Shown
              </button>
              <button
                type="button"
                onClick={() => setSubsetSubjectsForAssessment(levelSubjects, false)}
                className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 border border-rose-300 text-[11px] font-bold text-rose-950 cursor-pointer"
              >
                Untick All Shown
              </button>
              <button
                type="button"
                onClick={() => setSubsetCoCurricularForAssessment(levelSubjects, false)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer"
              >
                Clear Co-Curricular Flags
              </button>
            </div>
          </div>

          {groupedSubjectsByClass.length === 0 ? (
            <div className="p-3 rounded-xl bg-amber-50 border-2 border-amber-300 text-xs font-semibold text-amber-900">
              No subjects found for {LEVEL_LABELS[activeLevel]}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {groupedSubjectsByClass.map((group) => (
                <div
                  key={group.key}
                  className="p-3 rounded-2xl border-2 border-teal-300 bg-white/90 space-y-2 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b-2 border-teal-100">
                    <span className="text-[11px] font-black uppercase text-teal-950 truncate">
                      {group.label} ({group.subjects.length})
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSubsetSubjectsForAssessment(group.subjects, true)}
                        className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-300 hover:bg-teal-100 text-[10px] font-bold text-teal-900 cursor-pointer"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubsetSubjectsForAssessment(group.subjects, false)}
                        className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                      >
                        None
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {group.subjects.map((sub) => {
                      const shown = isSubjectEnabledForAssessment(activeAssessmentTab, sub.id);
                      const isCoCur = isCoCurricularSubject(activeAssessmentTab, sub.id);
                      return (
                        <div
                          key={`${activeAssessmentTab}_${sub.id}`}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] transition ${
                            shown
                              ? isCoCur
                                ? "bg-amber-50/75 border-amber-300 text-slate-950 font-bold"
                                : "bg-teal-50/60 border-teal-300 text-slate-950 font-bold"
                              : "bg-slate-100/80 border-slate-200 text-slate-400"
                          }`}
                        >
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={shown}
                              onChange={() => toggleSubjectForAssessment(sub.id)}
                              className="w-3.5 h-3.5 accent-teal-700 cursor-pointer shrink-0"
                            />
                            <span className="truncate">{sub.name}</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => toggleCoCurricularSubject(sub.id)}
                            title="Toggle Co-Curricular Activity grouping"
                            className={`px-2 py-0.5 rounded-md border text-[9.5px] font-black uppercase shrink-0 cursor-pointer transition ${
                              isCoCur
                                ? "bg-amber-400/90 border-amber-600 text-slate-950"
                                : "bg-white border-slate-300 text-slate-600 hover:bg-amber-50"
                            }`}
                          >
                            {isCoCur ? "Co-Curricular" : "Core"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PART 3: DYNAMIC GRADING SCALE & PRINT COLOR MODE (CYAN / SKY) */}
      {shouldShowSection("grades") && (
        <div
          className={`p-5 rounded-3xl border-2 shadow-sm space-y-4 ${sectionThemes.grades.cardBg}`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 ${sectionThemes.grades.headerBorder}`}
          >
            <div>
              <h3 className={`text-sm font-black uppercase ${sectionThemes.grades.titleText}`}>
                3. Dynamic Grades, Marks Ranges, Colors & Print Color Control
              </h3>
              <p className="text-[11px] text-slate-600">
                Create any number of grades with custom letters/labels, percentage ranges, and
                colors—and choose whether colors print or stay blank for hand-coloring.
              </p>
            </div>
            <button
              type="button"
              onClick={addDynamicGrade}
              className="px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-black cursor-pointer transition shadow-xs"
            >
              + Add Grade
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {renderToggleRow(
              "Enable Grade Colors on Screen",
              currentRules.useColoredGrades,
              () => toggleBoolRule("useColoredGrades"),
              "Show grade colors in report card preview",
              "bg-cyan-50/80 border-2 border-cyan-300 hover:bg-cyan-100/70"
            )}
            {renderToggleRow(
              "Apply Colors When Printing",
              currentRules.applyColorsOnPrint,
              () => toggleBoolRule("applyColorsOnPrint"),
              currentRules.applyColorsOnPrint
                ? "Prints with configured colors"
                : "Prints without colors so teachers can color by hand",
              "bg-amber-50/80 border-2 border-amber-300 hover:bg-amber-100/70"
            )}
          </div>

          <div className="space-y-2">
            {(currentRules.dynamicGrades ?? []).map((g, idx) => (
              <div
                key={g.id}
                className="p-2.5 rounded-2xl border-2 border-cyan-200 bg-white flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-slate-500 w-5">#{idx + 1}</span>
                  <label className="text-[10px] font-black uppercase text-slate-700">
                    Grade / Letter
                    <input
                      type="text"
                      value={g.label}
                      onChange={(e) => updateDynamicGrade(g.id, { label: e.target.value })}
                      placeholder="e.g. A, B+, Distinction"
                      className="ml-1.5 w-24 px-2 py-1 rounded-lg border-2 border-slate-300 text-xs font-black text-slate-950"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="text-[10px] font-black uppercase text-slate-700 flex items-center gap-1">
                    Min %
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={g.minPct}
                      onChange={(e) =>
                        updateDynamicGrade(g.id, { minPct: Number(e.target.value) || 0 })
                      }
                      className="w-16 px-2 py-1 rounded-lg border-2 border-slate-300 text-xs font-mono font-bold"
                    />
                  </label>

                  <label className="text-[10px] font-black uppercase text-slate-700 flex items-center gap-1">
                    Max %
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={g.maxPct}
                      onChange={(e) =>
                        updateDynamicGrade(g.id, { maxPct: Number(e.target.value) || 0 })
                      }
                      className="w-16 px-2 py-1 rounded-lg border-2 border-slate-300 text-xs font-mono font-bold"
                    />
                  </label>

                  <label className="text-[10px] font-black uppercase text-slate-700 flex items-center gap-1">
                    Color
                    <input
                      type="color"
                      value={g.color}
                      onChange={(e) => updateDynamicGrade(g.id, { color: e.target.value })}
                      className="w-8 h-7 rounded border-2 border-slate-300 cursor-pointer bg-white"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => removeDynamicGrade(g.id)}
                    disabled={(currentRules.dynamicGrades ?? []).length <= 1}
                    className="px-2.5 py-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-[10px] font-black text-rose-800 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PART 4: RANKING MODE (RANKS VS COLORS BY MARKS RANGE) (VIOLET / PURPLE) */}
      {shouldShowSection("ranking") && (
        <div
          className={`p-5 rounded-3xl border-2 shadow-sm space-y-4 ${sectionThemes.ranking.cardBg}`}
        >
          <div className={`pb-2 border-b-2 ${sectionThemes.ranking.headerBorder}`}>
            <h3 className={`text-sm font-black uppercase ${sectionThemes.ranking.titleText}`}>
              4. Ranking Mode: Positions (1st, 2nd, 3rd...) or Colors by Marks Range
            </h3>
            <p className="text-[11px] text-slate-600">
              Choose whether report cards rank learners by position or use custom marks ranges and
              colors instead of rank numbers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                updateCurrentRules((prev) => ({
                  ...prev,
                  rankMode: "rank_numbers",
                  showRank: true,
                }))
              }
              className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
                currentRules.rankMode === "rank_numbers"
                  ? "border-violet-700 bg-violet-100/75 shadow-xs"
                  : "border-violet-200 bg-white hover:bg-violet-50/60"
              }`}
            >
              <div className="text-xs font-black text-violet-950">
                Show Ranks (1st, 2nd, 3rd...)
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Displays class rank/position alongside totals and grades.
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                updateCurrentRules((prev) => ({
                  ...prev,
                  rankMode: "colors_by_marks",
                  showRank: false,
                  useColoredGrades: true,
                }))
              }
              className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer ${
                currentRules.rankMode === "colors_by_marks"
                  ? "border-violet-700 bg-violet-100/75 shadow-xs"
                  : "border-violet-200 bg-white hover:bg-violet-50/60"
              }`}
            >
              <div className="text-xs font-black text-violet-950">
                Colors by Marks Range (No Ranks Shown)
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Hides rank positions and defines custom marks ranges & colors for performance
                bands.
              </div>
            </button>
          </div>

          {currentRules.rankMode === "rank_numbers" ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-2.5 rounded-2xl border-2 border-violet-200 bg-white">
                <label className="block text-[10px] font-black uppercase text-violet-950 mb-1">
                  Rank Format
                </label>
                <select
                  value={currentRules.rankDisplayStyle}
                  onChange={(e) =>
                    updateCurrentRules((prev) => ({
                      ...prev,
                      rankDisplayStyle: e.target.value as LevelReportCardRules["rankDisplayStyle"],
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 bg-white text-xs font-bold"
                >
                  <option value="ordinal">1st, 2nd, 3rd...</option>
                  <option value="numbers">1, 2, 3...</option>
                  <option value="words">First, Second, Third...</option>
                </select>
              </div>

              <div className="p-2.5 rounded-2xl border-2 border-violet-200 bg-white">
                <label className="block text-[10px] font-black uppercase text-violet-950 mb-1">
                  Tie Handling
                </label>
                <select
                  value={currentRules.tieRankHandling}
                  onChange={(e) =>
                    updateCurrentRules((prev) => ({
                      ...prev,
                      tieRankHandling: e.target.value as LevelReportCardRules["tieRankHandling"],
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 bg-white text-xs font-bold"
                >
                  <option value="shared">Shared Rank (e.g., two 1st)</option>
                  <option value="standard">Standard Competition (1, 1, 3)</option>
                  <option value="sequential">Dense Sequential (1, 1, 2)</option>
                </select>
              </div>

              <div className="flex items-end">
                {renderToggleRow(
                  "Show Class Size",
                  currentRules.showClassSize,
                  () => toggleBoolRule("showClassSize"),
                  undefined,
                  "w-full bg-white border-2 border-violet-300 hover:bg-violet-50/70"
                )}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl border-2 border-violet-300 bg-violet-50/40 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase text-violet-950">
                  Marks-Range Color Rules (Shown When Ranks Are Off)
                </span>
                <button
                  type="button"
                  onClick={addColorBand}
                  className="px-2.5 py-1 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-black cursor-pointer"
                >
                  + Add Marks Range
                </button>
              </div>

              <div className="space-y-2">
                {(currentRules.colorBands ?? []).map((band, idx) => (
                  <div
                    key={band.id}
                    className="p-2.5 rounded-xl border-2 border-violet-200 bg-white flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black text-slate-500 w-5">#{idx + 1}</span>
                      <label className="text-[10px] font-black uppercase text-slate-700">
                        Band Name
                        <input
                          type="text"
                          value={band.label}
                          onChange={(e) => updateColorBand(band.id, { label: e.target.value })}
                          placeholder="e.g. Distinction"
                          className="ml-1.5 w-28 px-2 py-1 rounded-lg border-2 border-slate-300 text-xs font-bold text-slate-950"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="text-[10px] font-black uppercase text-slate-700 flex items-center gap-1">
                        Min %
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={band.minPct}
                          onChange={(e) =>
                            updateColorBand(band.id, { minPct: Number(e.target.value) || 0 })
                          }
                          className="w-16 px-2 py-1 rounded-lg border-2 border-slate-300 text-xs font-mono font-bold"
                        />
                      </label>

                      <label className="text-[10px] font-black uppercase text-slate-700 flex items-center gap-1">
                        Max %
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={band.maxPct}
                          onChange={(e) =>
                            updateColorBand(band.id, { maxPct: Number(e.target.value) || 0 })
                          }
                          className="w-16 px-2 py-1 rounded-lg border-2 border-slate-300 text-xs font-mono font-bold"
                        />
                      </label>

                      <label className="text-[10px] font-black uppercase text-slate-700 flex items-center gap-1">
                        Color
                        <input
                          type="color"
                          value={band.color}
                          onChange={(e) => updateColorBand(band.id, { color: e.target.value })}
                          className="w-8 h-7 rounded border-2 border-slate-300 cursor-pointer bg-white"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => removeColorBand(band.id)}
                        disabled={(currentRules.colorBands ?? []).length <= 1}
                        className="px-2.5 py-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-[10px] font-black text-rose-800 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PART 5: REPORT CARD FIELDS, COLUMNS & DATES (AMBER / ORANGE) */}
      {shouldShowSection("fields") && (
        <div
          className={`p-5 rounded-3xl border-2 shadow-sm space-y-3 ${sectionThemes.fields.cardBg}`}
        >
          <div className={`pb-2 border-b-2 ${sectionThemes.fields.headerBorder}`}>
            <h3 className={`text-sm font-black uppercase ${sectionThemes.fields.titleText}`}>
              5. Report Card Fields, Columns & Dates
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {renderToggleRow(
              "Show Academic Year",
              currentRules.showAcademicYear,
              () => toggleBoolRule("showAcademicYear"),
              undefined,
              "bg-amber-50/75 border-2 border-amber-300 hover:bg-amber-100/70"
            )}
            {renderToggleRow(
              "Show Active Term",
              currentRules.showActiveTerm,
              () => toggleBoolRule("showActiveTerm"),
              undefined,
              "bg-amber-50/75 border-2 border-amber-300 hover:bg-amber-100/70"
            )}
            {renderToggleRow(
              `Show ${studentIdLabel} on Report Cards`,
              currentRules.showSdmsCode,
              () => toggleBoolRule("showSdmsCode"),
              "Pulled directly from Student Registration",
              "bg-orange-50/80 border-2 border-orange-300 hover:bg-orange-100/70"
            )}
            {renderToggleRow(
              "Show Grand Total",
              currentRules.showGrandTotal,
              () => toggleBoolRule("showGrandTotal"),
              undefined,
              "bg-blue-50/75 border-2 border-blue-300 hover:bg-blue-100/70"
            )}
            {renderToggleRow(
              "Show Overall Average %",
              currentRules.showOverallPercentage,
              () => toggleBoolRule("showOverallPercentage"),
              undefined,
              "bg-blue-50/75 border-2 border-blue-300 hover:bg-blue-100/70"
            )}
            {renderToggleRow(
              "Show Overall Grade",
              currentRules.showOverallGrade,
              () => toggleBoolRule("showOverallGrade"),
              undefined,
              "bg-blue-50/75 border-2 border-blue-300 hover:bg-blue-100/70"
            )}
            {renderToggleRow(
              "Show Class Average",
              currentRules.showClassAverageOverall,
              () => toggleBoolRule("showClassAverageOverall"),
              undefined,
              "bg-blue-50/75 border-2 border-blue-300 hover:bg-blue-100/70"
            )}
            {renderToggleRow(
              "Show Conduct",
              currentRules.showConductSection,
              () => toggleBoolRule("showConductSection"),
              undefined,
              "bg-emerald-50/75 border-2 border-emerald-300 hover:bg-emerald-100/70"
            )}
            {renderToggleRow(
              "Show Attendance",
              currentRules.showAttendanceSection,
              () => toggleBoolRule("showAttendanceSection"),
              undefined,
              "bg-emerald-50/75 border-2 border-emerald-300 hover:bg-emerald-100/70"
            )}
            {renderToggleRow(
              "Show Official Stamp",
              currentRules.showStamp,
              () => toggleBoolRule("showStamp"),
              undefined,
              "bg-emerald-50/75 border-2 border-emerald-300 hover:bg-emerald-100/70"
            )}
            {renderToggleRow(
              `Show ${currentLabels.testsLabel || "Tests"} Column`,
              currentRules.showTestsColumn,
              () => toggleBoolRule("showTestsColumn"),
              undefined,
              "bg-violet-50/75 border-2 border-violet-300 hover:bg-violet-100/70"
            )}
            {renderToggleRow(
              `Show ${currentLabels.midtermsLabel || "Midterms"} Column`,
              currentRules.showMidtermsColumn,
              () => toggleBoolRule("showMidtermsColumn"),
              undefined,
              "bg-violet-50/75 border-2 border-violet-300 hover:bg-violet-100/70"
            )}
            {renderToggleRow(
              `Show ${currentLabels.examsLabel || "Exams"} Column`,
              currentRules.showExamsColumn,
              () => toggleBoolRule("showExamsColumn"),
              undefined,
              "bg-violet-50/75 border-2 border-violet-300 hover:bg-violet-100/70"
            )}
          </div>
        </div>
      )}
    </div>
  );
}