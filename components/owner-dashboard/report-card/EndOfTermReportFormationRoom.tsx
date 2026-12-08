"use client";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";

export type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";
export type ReportAssessmentType = "midterm" | "end_of_term" | "end_of_year";
type SupportedLanguage = "English" | "French" | "Kinyarwanda" | "Kiswahili";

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

export interface LevelReportCardRules {
  level: LevelKey;
  accentColor: string;
  showSdmsCode: boolean;
  showClassStream: boolean;
  showGender: boolean;
  showRegNumber: boolean;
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
  showClassTeacherName: boolean;
  showClassTeacherSignature: boolean;
  showDosName: boolean;
  showDosSignature: boolean;
  showHeadTeacherName: boolean;
  showHeadTeacherSignature: boolean;
  showParentSignature: boolean;
  showStamp: boolean;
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
  testsMax: number;
  midtermsMax: number;
  examsMax: number;
}

interface StudentRecord {
  id: string;
  fullName: string;
  classStream: string;
  level?: LevelKey;
  gender?: string;
  regNumber?: string;
  sdmsCode?: string;
  photoUrl?: string;
  conduct?: string;
  attendancePresent?: number;
  attendanceTotal?: number;
  remarkOverride?: string;
}

interface SlotCellValue {
  value?: number | null;
  absent?: boolean;
}

interface MarkEntryRecord {
  studentId: string;
  subjectId?: string;
  subjectName?: string;
  classStream?: string;
  assessmentType?: string;
  assessmentSlot?: string;
  midtermNumber?: number | string;
  term?: string;
  academicYear?: string;
  slots?: Record<string, SlotCellValue>;
  tests?: number | null;
  midterms?: number | null;
  exams?: number | null;
  score?: number | null;
}

export interface FormedSubjectItem {
  subjectId: string;
  subjectName: string;
  isCoCurricular: boolean;
  maxTests: number;
  maxMidterm: number;
  maxExam: number;
  maxTotal: number;
  testsVal: number | null;
  midtermsVal: number | null;
  earnedTotal: number | null;
  pct: number | null;
  grade: string;
  color: string;
  bandLabel: string;
  remark: string;
}

export interface EndOfTermSubjectFormedDetail {
  subjectId: string;
  subjectName: string;
  isCoCurricular: boolean;
  maxMidterm: number;
  maxExam: number;
  maxCombined: number;
  midtermSlotScores: Record<1 | 2 | 3, number | null>;
  midtermAvgScore: number | null;
  midtermPct: number | null;
  midtermGrade: string;
  midtermColor: string;
  examScore: number | null;
  examPct: number | null;
  combinedScore: number | null;
  combinedPct: number | null;
  combinedGrade: string;
  combinedColor: string;
  combinedBandLabel: string;
}

export interface FormedReportCardEntry {
  key: string;
  reportType: "midterm" | "end_of_term" | "end_of_year";
  periodKey: string;
  periodLabel: string;
  term: string;
  academicYear: string;
  level: LevelKey;
  classStream: string;
  formedAt: string;
  studentId: string;
  studentName: string;
  gender?: string;
  regNumber?: string;
  sdmsCode?: string;
  photoUrl?: string;
  conduct?: string;
  attendancePresent?: number;
  attendanceTotal?: number;
  coreSubjects: FormedSubjectItem[];
  coCurricularSubjects: FormedSubjectItem[];
  allSubjects: FormedSubjectItem[];
  eotDetails?: EndOfTermSubjectFormedDetail[];
  midtermSummaryTotal?: number;
  midtermSummaryMax?: number;
  midtermSummaryPct?: number;
  midtermSummaryGrade?: string;
  midtermSummaryColor?: string;
  midtermSummaryRank?: number;
  grandTotal: number;
  grandMax: number;
  overallPct: number;
  overallGrade: string;
  overallColor: string;
  overallBandLabel: string;
  classAvgPct: number;
  rank: number;
  classSize: number;
  autoRemark: string;
  customRemark: string;
  finalRemark: string;
}

const ALL_TERMS = ["Term 1", "Term 2", "Term 3"] as const;
type TermOption = (typeof ALL_TERMS)[number];

const LEVEL_TITLES: Record<LevelKey, string> = {
  nursery: "Nursery",
  primary: "Primary",
  oLevel: "O-Level",
  aLevel: "A-Level",
};

const FORMED_CARDS_STORAGE_KEY = (id: string) => `formed_report_cards_${id}`;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function averageRegistered(values: (number | null | undefined)[]): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return null;
  return round1(valid.reduce((acc, cur) => acc + cur, 0) / valid.length);
}

function normalizeKey(val?: string): string {
  return (val || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function resolveLanguage(raw?: string): SupportedLanguage {
  const clean = (raw || "").trim().toLowerCase();
  if (clean.startsWith("fr")) return "French";
  if (clean.startsWith("kin") || clean.startsWith("rw")) return "Kinyarwanda";
  if (clean.startsWith("swa") || clean.startsWith("kis")) return "Kiswahili";
  return "English";
}

function normalizeTermIndex(rawTerm?: string): 1 | 2 | 3 | 0 {
  const t = (rawTerm || "").trim().toLowerCase();
  if (!t) return 0;
  if (/(^|\b)(1|1st|1er|one|term\s*1|trimestre\s*1|igihembwe\s*cya\s*1|muhula\s*wa\s*1)\b/i.test(t)) {
    return 1;
  }
  if (/(^|\b)(2|2nd|2e|two|term\s*2|trimestre\s*2|igihembwe\s*cya\s*2|muhula\s*wa\s*2)\b/i.test(t)) {
    return 2;
  }
  if (/(^|\b)(3|3rd|3e|three|term\s*3|trimestre\s*3|igihembwe\s*cya\s*3|muhula\s*wa\s*3)\b/i.test(t)) {
    return 3;
  }
  return 0;
}

function parseMidtermsCount(rawCount: unknown): 1 | 2 | 3 {
  const n = Number(String(rawCount ?? "2").trim());
  if (n === 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

function readSlotMark(slots: Record<string, SlotCellValue> | undefined, key: string): number | null {
  const cell = slots?.[key];
  if (!cell || cell.absent) return null;
  if (typeof cell.value === "number" && Number.isFinite(cell.value) && cell.value >= 0) {
    return round1(cell.value);
  }
  return null;
}

function readFlatMark(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
    return round1(val);
  }
  return null;
}

function extractMidtermSlotNumber(entry: MarkEntryRecord): 1 | 2 | 3 | 0 {
  const rawSlot = `${entry.assessmentSlot || ""} ${entry.midtermNumber || ""} ${
    entry.assessmentType || ""
  }`.toLowerCase();
  if (/\b(midterm[\s_-]*1|mid[\s_-]*1|m1|1st[\s_-]*midterm)\b/.test(rawSlot)) return 1;
  if (/\b(midterm[\s_-]*2|mid[\s_-]*2|m2|2nd[\s_-]*midterm)\b/.test(rawSlot)) return 2;
  if (/\b(midterm[\s_-]*3|mid[\s_-]*3|m3|3rd[\s_-]*midterm)\b/.test(rawSlot)) return 3;
  if (typeof entry.midtermNumber === "number" || /^\d+$/.test(String(entry.midtermNumber || ""))) {
    const num = Number(entry.midtermNumber);
    if (num === 1 || num === 2 || num === 3) return num;
  }
  return 0;
}

function extractExamValue(entry: MarkEntryRecord): number | null {
  if (entry.slots && typeof entry.slots === "object") {
    const sExam = readSlotMark(entry.slots, "exam");
    if (sExam !== null) return sExam;
  }
  const fExam = readFlatMark(entry.exams);
  if (fExam !== null) return fExam;
  if (/\bexam(s|ination)?\b/i.test(`${entry.assessmentType || ""} ${entry.assessmentSlot || ""}`)) {
    return readFlatMark(entry.score);
  }
  return null;
}

function isExamEntry(entry: MarkEntryRecord): boolean {
  if (extractExamValue(entry) !== null) return true;
  return /\bexam(s|ination)?\b/i.test(`${entry.assessmentType || ""} ${entry.assessmentSlot || ""}`);
}

function getEntrySlotMetrics(
  entry: MarkEntryRecord,
  slotNum: 1 | 2 | 3,
  midtermsCountForLevel: number,
  canShowTests: boolean,
  canShowMidterms: boolean
): {
  hasSlotData: boolean;
  testsVal: number | null;
  midOnlyVal: number | null;
  slotCombinedVal: number | null;
} {
  const slots = entry.slots;
  if (slots && typeof slots === "object") {
    const rawT = readSlotMark(slots, `test_${slotNum}`);
    const rawM = readSlotMark(slots, `midterm_${slotNum}`);
    const usedT = canShowTests ? rawT : null;
    const usedM = canShowMidterms ? rawM : null;
    if (usedT !== null || usedM !== null) {
      return {
        hasSlotData: true,
        testsVal: usedT,
        midOnlyVal: usedM,
        slotCombinedVal: round1((usedT ?? 0) + (usedM ?? 0)),
      };
    }
    const anyOtherSlotPresent = ([1, 2, 3] as const).some(
      (n) =>
        n <= midtermsCountForLevel &&
        ((canShowTests && readSlotMark(slots, `test_${n}`) !== null) ||
          (canShowMidterms && readSlotMark(slots, `midterm_${n}`) !== null))
    );
    if (!anyOtherSlotPresent && slotNum === 1) {
      return { hasSlotData: false, testsVal: null, midOnlyVal: null, slotCombinedVal: null };
    }
    return { hasSlotData: false, testsVal: null, midOnlyVal: null, slotCombinedVal: null };
  }

  const tFlat = readFlatMark(entry.tests);
  const mFlat = readFlatMark(entry.midterms);
  const usedT = canShowTests ? tFlat : null;
  const usedM = canShowMidterms ? mFlat : null;
  const scoreFlat = readFlatMark(entry.score);
  const hasFlatParts = usedT !== null || usedM !== null;
  return {
    hasSlotData: hasFlatParts || scoreFlat !== null,
    testsVal: usedT,
    midOnlyVal: usedM,
    slotCombinedVal: hasFlatParts ? round1((usedT ?? 0) + (usedM ?? 0)) : scoreFlat,
  };
}

function computeRanks(
  entries: { id: string; score: number | null }[],
  mode: LevelReportCardRules["tieRankHandling"]
): Record<string, number> {
  const validEntries = entries.filter(
    (e): e is { id: string; score: number } => typeof e.score === "number" && Number.isFinite(e.score)
  );
  const sorted = [...validEntries].sort((a, b) => b.score - a.score);
  const rankMap: Record<string, number> = {};
  let currentRank = 0;
  sorted.forEach((item, idx) => {
    if (idx === 0) {
      currentRank = 1;
    } else if (item.score !== sorted[idx - 1].score) {
      currentRank = mode === "standard" ? idx + 1 : currentRank + 1;
    }
    rankMap[item.id] = currentRank;
  });
  return rankMap;
}

function getDefaultDynamicGradesFromRaw(raw: any): DynamicGradeRule[] {
  const th = raw?.gradeThresholds;
  if (th) {
    return [
      { id: "g1", label: th.gradeALabel || "A", minPct: Number(th.gradeAMin ?? 85), maxPct: 100, color: th.gradeAColor || "#15803d" },
      { id: "g2", label: th.gradeBLabel || "B", minPct: Number(th.gradeBMin ?? 75), maxPct: 84.9, color: th.gradeBColor || "#1d4ed8" },
      { id: "g3", label: th.gradeCLabel || "C", minPct: Number(th.gradeCMin ?? 65), maxPct: 74.9, color: th.gradeCColor || "#0e7490" },
      { id: "g4", label: th.gradeDLabel || "D", minPct: Number(th.gradeDMin ?? 55), maxPct: 64.9, color: th.gradeDColor || "#4f46e5" },
      { id: "g5", label: th.gradeELabel || "E", minPct: Number(th.gradeEMin ?? 45), maxPct: 54.9, color: th.gradeEColor || "#b45309" },
      { id: "g6", label: th.gradeSLabel || "S", minPct: Number(th.gradeSMin ?? 35), maxPct: 44.9, color: th.gradeSColor || "#d97706" },
      { id: "g7", label: th.gradeFLabel || "F", minPct: 0, maxPct: 34.9, color: th.gradeFColor || "#b91c1c" },
    ];
  }
  return [
    { id: "g1", label: "A", minPct: 80, maxPct: 100, color: "#15803d" },
    { id: "g2", label: "B", minPct: 70, maxPct: 79.9, color: "#1d4ed8" },
    { id: "g3", label: "C", minPct: 60, maxPct: 69.9, color: "#0e7490" },
    { id: "g4", label: "D", minPct: 50, maxPct: 59.9, color: "#b45309" },
    { id: "g5", label: "F", minPct: 0, maxPct: 49.9, color: "#b91c1c" },
  ];
}

function getDefaultRulesForLevel(level: LevelKey): LevelReportCardRules {
  return {
    level,
    accentColor: "#1e3a8a",
    showSdmsCode: false,
    showClassStream: true,
    showGender: true,
    showRegNumber: false,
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
    dynamicGrades: [
      { id: "g1", label: "A", minPct: 80, maxPct: 100, color: "#15803d" },
      { id: "g2", label: "B", minPct: 70, maxPct: 79.9, color: "#1d4ed8" },
      { id: "g3", label: "C", minPct: 60, maxPct: 69.9, color: "#0e7490" },
      { id: "g4", label: "D", minPct: 50, maxPct: 59.9, color: "#b45309" },
      { id: "g5", label: "F", minPct: 0, maxPct: 49.9, color: "#b91c1c" },
    ],
    colorBands: [
      { id: "b1", label: "Excellent", minPct: 80, maxPct: 100, color: "#15803d" },
      { id: "b2", label: "Very Good", minPct: 70, maxPct: 79.9, color: "#1d4ed8" },
      { id: "b3", label: "Good", minPct: 60, maxPct: 69.9, color: "#0e7490" },
      { id: "b4", label: "Pass", minPct: 50, maxPct: 59.9, color: "#b45309" },
      { id: "b5", label: "Below Pass", minPct: 0, maxPct: 49.9, color: "#b91c1c" },
    ],
    subjectsByAssessment: { midterm: {}, end_of_term: {}, end_of_year: {} },
    coCurricularSubjectsByAssessment: { midterm: {}, end_of_term: {}, end_of_year: {} },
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
    showClassTeacherName: true,
    showClassTeacherSignature: true,
    showDosName: true,
    showDosSignature: true,
    showHeadTeacherName: true,
    showHeadTeacherSignature: true,
    showParentSignature: false,
    showStamp: true,
  };
}

function mergeLevelRules(level: LevelKey, raw: any): LevelReportCardRules {
  const base = getDefaultRulesForLevel(level);
  if (!raw) return base;
  const dynamicGrades: DynamicGradeRule[] =
    Array.isArray(raw.dynamicGrades) && raw.dynamicGrades.length > 0
      ? raw.dynamicGrades.map((g: any, idx: number) => ({
          id: String(g?.id || `grade_${idx + 1}`),
          label: String(g?.label ?? ""),
          minPct: Number(g?.minPct ?? 0),
          maxPct: Number(g?.maxPct ?? 100),
          color: String(g?.color || "#1e3a8a"),
        }))
      : getDefaultDynamicGradesFromRaw(raw);

  const colorBands: MarksColorBandRule[] =
    Array.isArray(raw.colorBands) && raw.colorBands.length > 0
      ? raw.colorBands.map((b: any, idx: number) => ({
          id: String(b?.id || `band_${idx + 1}`),
          label: String(b?.label ?? ""),
          minPct: Number(b?.minPct ?? 0),
          maxPct: Number(b?.maxPct ?? 100),
          color: String(b?.color || "#1e3a8a"),
        }))
      : base.colorBands;

  return {
    ...base,
    ...raw,
    level,
    showSdmsCode:
      typeof raw.showSdmsCode === "boolean"
        ? raw.showSdmsCode
        : Boolean(raw.showSdmsCodeTable ?? base.showSdmsCode),
    applyColorsOnPrint:
      typeof raw.applyColorsOnPrint === "boolean"
        ? raw.applyColorsOnPrint
        : base.applyColorsOnPrint,
    dynamicGrades,
    colorBands,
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

function resolveDynamicGrade(
  pct: number | null,
  grades: DynamicGradeRule[],
  fallbackRemark: string
): { grade: string; color: string; remark: string } {
  if (pct === null || !Number.isFinite(pct)) {
    return { grade: "-", color: "#64748b", remark: "" };
  }
  const ordered = [...grades].sort((a, b) => b.minPct - a.minPct);
  const matched =
    ordered.find((g) => pct >= g.minPct && pct <= g.maxPct) || ordered.find((g) => pct >= g.minPct);
  if (matched) {
    return { grade: matched.label || "-", color: matched.color || "#1e3a8a", remark: fallbackRemark };
  }
  const lowest = ordered[ordered.length - 1];
  return {
    grade: lowest?.label || "F",
    color: lowest?.color || "#b91c1c",
    remark: fallbackRemark,
  };
}

function resolveColorBand(
  pct: number | null,
  bands: MarksColorBandRule[]
): { label: string; color: string } {
  if (pct === null || !Number.isFinite(pct)) {
    return { label: "-", color: "#64748b" };
  }
  const ordered = [...bands].sort((a, b) => b.minPct - a.minPct);
  const matched =
    ordered.find((b) => pct >= b.minPct && pct <= b.maxPct) || ordered.find((b) => pct >= b.minPct);
  if (matched) {
    return { label: matched.label || "Band", color: matched.color || "#1e3a8a" };
  }
  const lowest = ordered[ordered.length - 1];
  return { label: lowest?.label || "Below Pass", color: lowest?.color || "#b91c1c" };
}

function buildEndOfTermRemark(
  items: { subjectName: string; pct: number | null }[],
  grades: DynamicGradeRule[],
  lang: SupportedLanguage
): string {
  const valid = items.filter(
    (i): i is { subjectName: string; pct: number } => typeof i.pct === "number" && Number.isFinite(i.pct)
  );
  if (valid.length === 0) {
    return lang === "French"
      ? "Aucune évaluation enregistrée pour ce trimestre."
      : "No end-of-term marks recorded yet. Regular study and revision are encouraged.";
  }
  const ordered = [...grades].sort((a, b) => b.minPct - a.minPct);
  const passFloor = ordered.length > 1 ? ordered[ordered.length - 1].minPct : 50;
  const strong = valid.filter((r) => r.pct >= 70).map((r) => `${r.subjectName} (${r.pct}%)`);
  const top =
    strong.length > 0
      ? strong
      : [...valid]
          .sort((a, b) => b.pct - a.pct)
          .slice(0, 1)
          .map((r) => `${r.subjectName} (${r.pct}%)`);
  const weak = valid.filter((r) => r.pct < passFloor).map((r) => `${r.subjectName} (${r.pct}%)`);

  const p1 = `Strong performance in ${top.join(", ")} — keep up this good standard.`;
  const p2 =
    weak.length > 0
      ? `Lessons needing extra attention for the next term: ${weak.join(", ")}.`
      : "Solid overall progress across assessed subjects.";
  return `${p1} ${p2}`;
}

interface EndOfTermReportFormationRoomProps {
  onPublishedToGenerator?: () => void;
}

export default function EndOfTermReportFormationRoom({
  onPublishedToGenerator,
}: EndOfTermReportFormationRoomProps) {
  const params = useParams();
  const schoolId = ((params.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [selectedLevel, setSelectedLevel] = useState<LevelKey>("primary");
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedTerm, setSelectedTerm] = useState<TermOption>("Term 1");
  const [studentIdLabel, setStudentIdLabel] = useState<string>("SDMS Code");
  const [academicYear, setAcademicYear] = useState<string>("2026-2027");
  const [schoolName, setSchoolName] = useState<string>("NEW GENERATION SCHOOL");
  const [levelsConfig, setLevelsConfig] = useState<
    Record<LevelKey, { enabled: boolean; language: string; midtermsCount: string }>
  >({
    nursery: { enabled: true, language: "English", midtermsCount: "1" },
    primary: { enabled: true, language: "English", midtermsCount: "2" },
    oLevel: { enabled: false, language: "English", midtermsCount: "2" },
    aLevel: { enabled: false, language: "French", midtermsCount: "2" },
  });
  const [rulesByLevel, setRulesByLevel] = useState<Record<LevelKey, LevelReportCardRules>>({
    nursery: getDefaultRulesForLevel("nursery"),
    primary: getDefaultRulesForLevel("primary"),
    oLevel: getDefaultRulesForLevel("oLevel"),
    aLevel: getDefaultRulesForLevel("aLevel"),
  });
  const [classesList, setClassesList] = useState<ClassStreamItem[]>([]);
  const [subjectsList, setSubjectsList] = useState<SubjectItem[]>([]);
  const [studentsList, setStudentsList] = useState<StudentRecord[]>([]);
  const [marksList, setMarksList] = useState<MarkEntryRecord[]>([]);
  const [formedCards, setFormedCards] = useState<FormedReportCardEntry[]>([]);
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});
  const [selectedPreviewStudentId, setSelectedPreviewStudentId] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");

  const loadSourceData = useCallback(() => {
    if (typeof window === "undefined") return;
    const curId = schoolIdRef.current;

    const idLabel = localStorage.getItem(`school_student_id_label_${curId}`);
    setStudentIdLabel(idLabel && idLabel.trim() ? idLabel.trim() : "SDMS Code");
    setSchoolName(localStorage.getItem(`school_name_${curId}`) || "NEW GENERATION SCHOOL");
    setAcademicYear(localStorage.getItem(`school_academic_year_${curId}`) || "2026-2027");

    let nextLevels = {
      nursery: { enabled: true, language: "English", midtermsCount: "1" },
      primary: { enabled: true, language: "English", midtermsCount: "2" },
      oLevel: { enabled: false, language: "English", midtermsCount: "2" },
      aLevel: { enabled: false, language: "French", midtermsCount: "2" },
    };
    const rawLevels = localStorage.getItem(`school_levels_v2_${curId}`);
    if (rawLevels) {
      try {
        nextLevels = { ...nextLevels, ...JSON.parse(rawLevels) };
      } catch {}
    }
    setLevelsConfig(nextLevels);

    const deletedRaw = localStorage.getItem(`school_deleted_classes_${curId}`);
    const deletedSet = new Set<string>();
    if (deletedRaw) {
      try {
        const arr = JSON.parse(deletedRaw);
        if (Array.isArray(arr)) arr.forEach((x) => deletedSet.add(normalizeKey(String(x))));
      } catch {}
    }

    const rawClasses = localStorage.getItem(`school_classes_${curId}`);
    if (rawClasses) {
      try {
        const arr = JSON.parse(rawClasses);
        if (Array.isArray(arr)) {
          setClassesList(arr.filter((c: ClassStreamItem) => !deletedSet.has(normalizeKey(c.name))));
        }
      } catch {}
    }

    const rawSubjects = localStorage.getItem(`school_subjects_${curId}`);
    if (rawSubjects) {
      try {
        const arr = JSON.parse(rawSubjects);
        if (Array.isArray(arr)) {
          setSubjectsList(
            arr
              .filter((s: SubjectItem) => !deletedSet.has(normalizeKey(s.classStream)))
              .map((s: any, i: number) => ({
                id: String(s.id ?? s.subjectId ?? `sub_${i}`),
                level: (s.level || "primary") as LevelKey,
                classStream: String(s.classStream ?? s.className ?? ""),
                name: String(s.name ?? s.subjectName ?? `Subject ${i + 1}`),
                testsMax: Number(s.testsMax ?? s.testMax ?? s.maxTests ?? 50) || 50,
                midtermsMax: Number(s.midtermsMax ?? s.midtermMax ?? s.maxMidterm ?? 50) || 50,
                examsMax: Number(s.examsMax ?? s.examMax ?? s.maxExam ?? 50) || 50,
              }))
          );
        }
      } catch {}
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
      } catch {}
    }

    const rawStudents =
      localStorage.getItem(`school_students_${curId}`) ||
      localStorage.getItem(`school_learners_${curId}`);
    if (rawStudents) {
      try {
        const arr = JSON.parse(rawStudents);
        if (Array.isArray(arr)) {
          setStudentsList(
            arr.map((st: any, i: number) => ({
              id: String(st.id ?? st.studentId ?? `stu_${i}`),
              fullName: String(st.fullName ?? st.name ?? `Student ${i + 1}`),
              classStream: String(st.classStream ?? st.className ?? st.class ?? ""),
              level: st.level,
              gender: String(st.gender ?? st.sex ?? ""),
              regNumber: String(st.regNumber ?? st.admissionNumber ?? ""),
              sdmsCode: String(st.sdmsCode ?? st.studentIdCode ?? st.code ?? st.regNumber ?? ""),
              photoUrl: String(st.photoUrl ?? st.photoBase64 ?? ""),
              conduct: String(st.conduct ?? st.discipline ?? ""),
              attendancePresent: Number(st.attendancePresent ?? st.daysPresent ?? 0),
              attendanceTotal: Number(st.attendanceTotal ?? st.totalDays ?? 0),
              remarkOverride: String(st.remarkOverride ?? st.teacherRemark ?? ""),
            }))
          );
        }
      } catch {}
    }

    const rawMarks =
      localStorage.getItem(`school_marks_${curId}`) ||
      localStorage.getItem(`school_student_marks_${curId}`);
    if (rawMarks) {
      try {
        const arr = JSON.parse(rawMarks);
        setMarksList(Array.isArray(arr) ? arr : []);
      } catch {}
    } else {
      setMarksList([]);
    }

    const rawFormed = localStorage.getItem(FORMED_CARDS_STORAGE_KEY(curId));
    if (rawFormed) {
      try {
        const arr = JSON.parse(rawFormed);
        setFormedCards(Array.isArray(arr) ? arr : []);
      } catch {}
    } else {
      setFormedCards([]);
    }
  }, []);

  useEffect(() => {
    loadSourceData();
    const sync = () => loadSourceData();
    window.addEventListener("marksUpdated", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("reportCardRulesUpdated", sync);
    window.addEventListener("formedReportCardsUpdated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("marksUpdated", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("reportCardRulesUpdated", sync);
      window.removeEventListener("formedReportCardsUpdated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [loadSourceData]);

  const enabledLevels = useMemo(
    () => (Object.keys(LEVEL_TITLES) as LevelKey[]).filter((k) => levelsConfig[k]?.enabled),
    [levelsConfig]
  );

  useEffect(() => {
    if (enabledLevels.length > 0 && !enabledLevels.includes(selectedLevel)) {
      setSelectedLevel(enabledLevels[0]);
    }
  }, [enabledLevels, selectedLevel]);

  const classesInLevel = useMemo(
    () => classesList.filter((c) => c.level === selectedLevel),
    [classesList, selectedLevel]
  );

  useEffect(() => {
    if (
      classesInLevel.length > 0 &&
      !classesInLevel.some((c) => normalizeKey(c.name) === normalizeKey(selectedClass))
    ) {
      setSelectedClass(classesInLevel[0].name);
    } else if (classesInLevel.length === 0) {
      setSelectedClass("");
    }
  }, [classesInLevel, selectedClass]);

  const midtermsCount = parseMidtermsCount(levelsConfig[selectedLevel]?.midtermsCount);
  const rules = rulesByLevel[selectedLevel] || getDefaultRulesForLevel(selectedLevel);
  const lang = resolveLanguage(levelsConfig[selectedLevel]?.language);

  const classSubjects = useMemo(() => {
    const classKey = normalizeKey(selectedClass);
    return subjectsList.filter(
      (sub) => sub.level === selectedLevel && normalizeKey(sub.classStream) === classKey
    );
  }, [subjectsList, selectedLevel, selectedClass]);

  const midtermAllowedIds = useMemo(() => {
    const map = rules.subjectsByAssessment?.midterm || {};
    return new Set(
      classSubjects
        .filter((s) => (Object.prototype.hasOwnProperty.call(map, s.id) ? Boolean(map[s.id]) : true))
        .map((s) => s.id)
    );
  }, [classSubjects, rules.subjectsByAssessment]);

  const eotAllowedIds = useMemo(() => {
    const map = rules.subjectsByAssessment?.end_of_term || {};
    return new Set(
      classSubjects
        .filter((s) => (Object.prototype.hasOwnProperty.call(map, s.id) ? Boolean(map[s.id]) : true))
        .map((s) => s.id)
    );
  }, [classSubjects, rules.subjectsByAssessment]);

  const activeEotSubjects = useMemo(
    () => classSubjects.filter((s) => midtermAllowedIds.has(s.id) || eotAllowedIds.has(s.id)),
    [classSubjects, midtermAllowedIds, eotAllowedIds]
  );

  const classStudents = useMemo(() => {
    const classKey = normalizeKey(selectedClass);
    return studentsList.filter((st) => normalizeKey(st.classStream) === classKey);
  }, [studentsList, selectedClass]);

  const draftEntries = useMemo<FormedReportCardEntry[]>(() => {
    const classKey = normalizeKey(selectedClass);
    const termIdx = normalizeTermIndex(selectedTerm) || 1;
    const coCurMap = rules.coCurricularSubjectsByAssessment?.end_of_term || {};

    const rawComputed = classStudents.map((stu) => {
      let midTotalAcc = 0;
      let midMaxAcc = 0;
      let combinedTotalAcc = 0;
      let combinedMaxAcc = 0;

      const eotDetails: EndOfTermSubjectFormedDetail[] = [];
      const allSubjects: FormedSubjectItem[] = activeEotSubjects.map((sub) => {
        const isCoCur = Boolean(coCurMap[sub.id]);
        const canMid = midtermAllowedIds.has(sub.id);
        const canExam = eotAllowedIds.has(sub.id);

        const matchingMarks = marksList.filter((m) => {
          const sameStu = String(m.studentId) === String(stu.id);
          const sameCls = !m.classStream || normalizeKey(m.classStream) === classKey;
          const sameSub =
            (m.subjectId && String(m.subjectId) === String(sub.id)) ||
            (m.subjectName && normalizeKey(m.subjectName) === normalizeKey(sub.name));
          const sameTerm = normalizeTermIndex(m.term) === termIdx;
          const sameYear =
            !m.academicYear || String(m.academicYear).trim() === academicYear.trim();
          return sameStu && sameCls && sameSub && sameTerm && sameYear;
        });

        const slotScores: Record<1 | 2 | 3, number | null> = { 1: null, 2: null, 3: null };
        ([1, 2, 3] as const).forEach((slotNum) => {
          if (slotNum > midtermsCount || !canMid) return;
          const slotMatches = matchingMarks.filter((m) => extractMidtermSlotNumber(m) === slotNum);
          if (slotMatches.length > 0) {
            const chosen = slotMatches[slotMatches.length - 1];
            const metrics = getEntrySlotMetrics(
              chosen,
              slotNum,
              midtermsCount,
              rules.showTestsColumn,
              rules.showMidtermsColumn
            );
            slotScores[slotNum] = metrics.slotCombinedVal;
          } else if (matchingMarks.length > 0) {
            const latest = matchingMarks[matchingMarks.length - 1];
            if (latest.slots && typeof latest.slots === "object") {
              const metrics = getEntrySlotMetrics(
                latest,
                slotNum,
                midtermsCount,
                rules.showTestsColumn,
                rules.showMidtermsColumn
              );
              slotScores[slotNum] = metrics.slotCombinedVal;
            } else if (slotNum === 1) {
              const nonExam = matchingMarks.filter((m) => !isExamEntry(m));
              const fallback = nonExam.length > 0 ? nonExam[nonExam.length - 1] : undefined;
              if (fallback && extractMidtermSlotNumber(fallback) === 0) {
                const metrics = getEntrySlotMetrics(
                  fallback,
                  1,
                  midtermsCount,
                  rules.showTestsColumn,
                  rules.showMidtermsColumn
                );
                slotScores[1] = metrics.slotCombinedVal;
              }
            }
          }
        });

        const activeSlots = ([1, 2, 3] as const).filter((s) => s <= midtermsCount);
        const midAvgScore = canMid
          ? averageRegistered(activeSlots.map((s) => slotScores[s]))
          : null;
        const maxMidterm = canMid ? Number(sub.midtermsMax || 50) : 0;
        const midPct =
          midAvgScore !== null && maxMidterm > 0
            ? Math.min(100, round1((midAvgScore / maxMidterm) * 100))
            : null;
        const midGradeInfo = resolveDynamicGrade(midPct, rules.dynamicGrades, "");

        let rawExam: number | null = null;
        if (canExam) {
          const examEntries = matchingMarks.filter((m) => isExamEntry(m));
          if (examEntries.length > 0) {
            const latestExam = examEntries[examEntries.length - 1];
            rawExam = extractExamValue(latestExam) ?? readFlatMark(latestExam.score);
          } else {
            const fallbackExam = [...matchingMarks]
              .reverse()
              .find((m) => extractExamValue(m) !== null);
            if (fallbackExam) rawExam = extractExamValue(fallbackExam);
          }
        }
        const examScore = rawExam !== null ? round1(rawExam) : null;
        const maxExam = canExam ? Number(sub.examsMax || 50) : 0;
        const examPct =
          examScore !== null && maxExam > 0
            ? Math.min(100, round1((examScore / maxExam) * 100))
            : null;

        const combinedScore =
          midAvgScore !== null || examScore !== null
            ? round1((midAvgScore ?? 0) + (examScore ?? 0))
            : null;
        const maxCombined = round1(maxMidterm + maxExam);
        const combinedPct =
          combinedScore !== null && maxCombined > 0
            ? Math.min(100, round1((combinedScore / maxCombined) * 100))
            : null;
        const combGradeInfo = resolveDynamicGrade(
          combinedPct,
          rules.dynamicGrades,
          combinedPct !== null && combinedPct >= 50 ? "Satisfactory" : "Needs support"
        );
        const combBandInfo = resolveColorBand(combinedPct, rules.colorBands);

        if (canMid) {
          midTotalAcc += midAvgScore ?? 0;
          midMaxAcc += maxMidterm;
        }
        combinedTotalAcc += combinedScore ?? 0;
        combinedMaxAcc += maxCombined;

        eotDetails.push({
          subjectId: sub.id,
          subjectName: sub.name,
          isCoCurricular: isCoCur,
          maxMidterm,
          maxExam,
          maxCombined,
          midtermSlotScores: slotScores,
          midtermAvgScore: midAvgScore,
          midtermPct: midPct,
          midtermGrade: midGradeInfo.grade,
          midtermColor: midGradeInfo.color,
          examScore,
          examPct,
          combinedScore,
          combinedPct,
          combinedGrade: combGradeInfo.grade,
          combinedColor: combGradeInfo.color,
          combinedBandLabel: combBandInfo.label,
        });

        return {
          subjectId: sub.id,
          subjectName: sub.name,
          isCoCurricular: isCoCur,
          maxTests: Number(sub.testsMax || 50),
          maxMidterm,
          maxExam,
          maxTotal: maxCombined,
          testsVal: null,
          midtermsVal: midAvgScore,
          earnedTotal: combinedScore,
          pct: combinedPct,
          grade: combGradeInfo.grade,
          color: combGradeInfo.color,
          bandLabel: combBandInfo.label,
          remark: combGradeInfo.remark,
        };
      });

      const coreSubjects = allSubjects.filter((s) => !s.isCoCurricular);
      const coCurricularSubjects = allSubjects.filter((s) => s.isCoCurricular);

      const roundedMidTotal = round1(midTotalAcc);
      const roundedMidMax = round1(midMaxAcc);
      const midtermSummaryPct =
        roundedMidMax > 0 ? Math.min(100, round1((roundedMidTotal / roundedMidMax) * 100)) : 0;
      const midSummaryGrade = resolveDynamicGrade(midtermSummaryPct, rules.dynamicGrades, "");

      const grandTotal = round1(combinedTotalAcc);
      const grandMax = round1(combinedMaxAcc);
      const overallPct = grandMax > 0 ? Math.min(100, round1((grandTotal / grandMax) * 100)) : 0;
      const overallGradeInfo = resolveDynamicGrade(overallPct, rules.dynamicGrades, "");
      const overallBandInfo = resolveColorBand(overallPct, rules.colorBands);

      const autoRemark = buildEndOfTermRemark(
        allSubjects.map((s) => ({ subjectName: s.subjectName, pct: s.pct })),
        rules.dynamicGrades,
        lang
      );

      const key = `${selectedLevel}__${normalizeKey(selectedClass)}__${selectedTerm}__end_of_term__${stu.id}`;
      const draftKey = `${key}__${academicYear}`;
      const customRemark =
        remarkDrafts[draftKey] !== undefined
          ? remarkDrafts[draftKey]
          : stu.remarkOverride || "";
      const finalRemark =
        rules.allowManualRemarkOverride && customRemark.trim()
          ? customRemark.trim()
          : rules.showAutoRemarks
          ? autoRemark
          : "";

      return {
        key,
        reportType: "end_of_term" as const,
        periodKey: "end_of_term",
        periodLabel: "End of Term",
        term: selectedTerm,
        academicYear,
        level: selectedLevel,
        classStream: selectedClass,
        formedAt: new Date().toISOString(),
        studentId: stu.id,
        studentName: stu.fullName,
        gender: stu.gender,
        regNumber: stu.regNumber,
        sdmsCode: stu.sdmsCode,
        photoUrl: stu.photoUrl,
        conduct: stu.conduct,
        attendancePresent: stu.attendancePresent,
        attendanceTotal: stu.attendanceTotal,
        coreSubjects,
        coCurricularSubjects,
        allSubjects,
        eotDetails,
        midtermSummaryTotal: roundedMidTotal,
        midtermSummaryMax: roundedMidMax,
        midtermSummaryPct,
        midtermSummaryGrade: midSummaryGrade.grade,
        midtermSummaryColor: midSummaryGrade.color,
        midtermSummaryRank: 0,
        grandTotal,
        grandMax,
        overallPct,
        overallGrade: overallGradeInfo.grade,
        overallColor: overallGradeInfo.color,
        overallBandLabel: overallBandInfo.label,
        classAvgPct: 0,
        rank: 0,
        classSize: classStudents.length,
        autoRemark,
        customRemark,
        finalRemark,
      };
    });

    const overallRankMap = computeRanks(
      rawComputed.map((item) => ({ id: item.studentId, score: item.overallPct })),
      rules.tieRankHandling
    );
    const midtermRankMap = computeRanks(
      rawComputed.map((item) => ({ id: item.studentId, score: item.midtermSummaryPct ?? 0 })),
      rules.tieRankHandling
    );
    const classAvgPct =
      rawComputed.length > 0
        ? round1(rawComputed.reduce((acc, item) => acc + item.overallPct, 0) / rawComputed.length)
        : 0;

    return rawComputed.map((item) => ({
      ...item,
      rank: overallRankMap[item.studentId] || 0,
      midtermSummaryRank: midtermRankMap[item.studentId] || 0,
      classAvgPct,
    }));
  }, [
    classStudents,
    activeEotSubjects,
    midtermAllowedIds,
    eotAllowedIds,
    marksList,
    selectedClass,
    selectedTerm,
    selectedLevel,
    academicYear,
    midtermsCount,
    rules,
    lang,
    remarkDrafts,
  ]);

  useEffect(() => {
    if (draftEntries.length > 0 && !draftEntries.some((d) => d.studentId === selectedPreviewStudentId)) {
      setSelectedPreviewStudentId(draftEntries[0].studentId);
    } else if (draftEntries.length === 0) {
      setSelectedPreviewStudentId("");
    }
  }, [draftEntries, selectedPreviewStudentId]);

  const formedMapForBatch = useMemo(() => {
    const map = new Map<string, FormedReportCardEntry>();
    formedCards.forEach((fc) => {
      if (
        fc.reportType === "end_of_term" &&
        fc.level === selectedLevel &&
        normalizeKey(fc.classStream) === normalizeKey(selectedClass) &&
        fc.term === selectedTerm &&
        fc.academicYear === academicYear
      ) {
        map.set(fc.studentId, fc);
      }
    });
    return map;
  }, [formedCards, selectedLevel, selectedClass, selectedTerm, academicYear]);

  const publishEntries = useCallback(
    (entriesToPublish: FormedReportCardEntry[], goToGenerator = false) => {
      if (typeof window === "undefined" || entriesToPublish.length === 0) return;
      const curId = schoolIdRef.current;
      const stamped = entriesToPublish.map((item) => ({
        ...item,
        formedAt: new Date().toISOString(),
      }));
      const incomingKeys = new Set(stamped.map((s) => s.key));
      const remaining = formedCards.filter((existing) => !incomingKeys.has(existing.key));
      const nextAll = [...remaining, ...stamped];
      localStorage.setItem(FORMED_CARDS_STORAGE_KEY(curId), JSON.stringify(nextAll));
      setFormedCards(nextAll);
      window.dispatchEvent(new Event("formedReportCardsUpdated"));
      setStatusMessage(
        `Formed & published ${stamped.length} End of Term report card(s) for ${selectedClass} (${selectedTerm}) to Report Card Generator.`
      );
      setTimeout(() => setStatusMessage(""), 4000);
      if (goToGenerator && onPublishedToGenerator) {
        onPublishedToGenerator();
      }
    },
    [formedCards, selectedClass, selectedTerm, onPublishedToGenerator]
  );

  const activePreviewCard =
    draftEntries.find((d) => d.studentId === selectedPreviewStudentId) || draftEntries[0] || null;

  return (
    <div className="space-y-4 pb-10">
      <div className="bg-gradient-to-r from-teal-950 via-emerald-900 to-blue-950 text-white p-4 rounded-3xl border-2 border-emerald-400/60 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-amber-300 bg-amber-500/20 px-2.5 py-0.5 rounded-lg border border-amber-300/40">
            End of Term Formation Room
          </span>
          <h2 className="text-lg font-black mt-1">
            {schoolName} — End of Term Formation ({LEVEL_TITLES[selectedLevel]})
          </h2>
          <p className="text-xs text-emerald-100">
            Combines Midterm & Exam marks per Rules, separates Core and Co-Curricular subjects,
            applies dynamic grades & ranking/color bands, and publishes finished cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => publishEntries(draftEntries, false)}
            disabled={draftEntries.length === 0}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-black cursor-pointer transition shadow"
          >
            Form All ({draftEntries.length}) for Generator
          </button>
          {onPublishedToGenerator && (
            <button
              type="button"
              onClick={() => publishEntries(draftEntries, true)}
              disabled={draftEntries.length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-slate-950 text-xs font-black cursor-pointer transition shadow"
            >
              Form & Open Finished Cards →
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 text-emerald-950 text-xs font-extrabold">
          ✅ {statusMessage}
        </div>
      )}

      {/* FILTER BAR */}
      <div className="p-3 rounded-2xl bg-white border-2 border-slate-200 flex flex-wrap items-center gap-2.5 text-xs">
        <select
          aria-label="Level"
          value={selectedLevel}
          onChange={(e) => setSelectedLevel(e.target.value as LevelKey)}
          className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-slate-50 font-bold text-slate-900"
        >
          {enabledLevels.map((lvl) => (
            <option key={lvl} value={lvl}>
              {LEVEL_TITLES[lvl]}
            </option>
          ))}
        </select>

        <select
          aria-label="Class"
          value={selectedClass}
          onChange={(e) => setSelectedClass(e.target.value)}
          className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-slate-50 font-bold text-slate-900"
        >
          {classesInLevel.map((cls) => (
            <option key={cls.id} value={cls.name}>
              {cls.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Term"
          value={selectedTerm}
          onChange={(e) => setSelectedTerm(e.target.value as TermOption)}
          className="h-9 px-3 rounded-xl border-2 border-slate-300 bg-slate-50 font-bold text-slate-900"
        >
          {ALL_TERMS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <div className="ml-auto text-[11px] font-bold text-slate-700">
          Formed in Generator:{" "}
          <span className="text-emerald-700 font-black">
            {formedMapForBatch.size} / {draftEntries.length}
          </span>{" "}
          • Active Subjects:{" "}
          <span className="text-teal-900 font-black">{activeEotSubjects.length}</span>
        </div>
      </div>

      {/* ROSTER & BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white rounded-2xl border-2 border-slate-200 p-3 space-y-2">
          <div className="text-xs font-black uppercase text-slate-800 px-1">
            Learners ({draftEntries.length})
          </div>
          <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
            {draftEntries.map((entry) => {
              const isFormed = formedMapForBatch.has(entry.studentId);
              const isSelected = activePreviewCard?.studentId === entry.studentId;
              return (
                <div
                  key={entry.studentId}
                  onClick={() => setSelectedPreviewStudentId(entry.studentId)}
                  className={`p-2.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition ${
                    isSelected ? "bg-teal-50 border border-teal-300" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-950 truncate">
                      {entry.studentName}
                    </div>
                    <div className="text-[10px] text-slate-600 flex flex-wrap gap-2">
                      {rules.showSdmsCode && entry.sdmsCode && (
                        <span>
                          {studentIdLabel}: <strong>{entry.sdmsCode}</strong>
                        </span>
                      )}
                      <span>
                        Final:{" "}
                        <strong>
                          {entry.grandTotal}/{entry.grandMax}
                        </strong>{" "}
                        ({entry.overallPct}%)
                      </span>
                      {rules.rankMode === "rank_numbers" && rules.showRank ? (
                        <span>Rank: #{entry.rank}</span>
                      ) : (
                        <span style={{ color: entry.overallColor }} className="font-bold">
                          {entry.overallBandLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        isFormed
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {isFormed ? "Formed" : "Draft"}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        publishEntries([entry], false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-teal-800 hover:bg-teal-700 text-amber-300 text-[10px] font-black cursor-pointer"
                    >
                      Form
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border-2 border-slate-200 p-4 space-y-3">
          {!activePreviewCard ? (
            <div className="text-xs text-slate-500 py-8 text-center">
              No learners available for this class selection.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-black text-slate-950">
                    {activePreviewCard.studentName}
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    {activePreviewCard.classStream} • {activePreviewCard.term} • End of Term
                    {rules.showSdmsCode && activePreviewCard.sdmsCode
                      ? ` • ${studentIdLabel}: ${activePreviewCard.sdmsCode}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => publishEntries([activePreviewCard], false)}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                >
                  Save / Form This Card
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 text-[10px] font-black uppercase">
                      <th className="p-2 border-b">Subject</th>
                      <th className="p-2 border-b">Group</th>
                      <th className="p-2 border-b text-center">Midterm Avg</th>
                      <th className="p-2 border-b text-center">Exam</th>
                      <th className="p-2 border-b text-center">Total</th>
                      <th className="p-2 border-b text-center">%</th>
                      <th className="p-2 border-b text-center">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(activePreviewCard.eotDetails || []).map((d) => (
                      <tr key={d.subjectId}>
                        <td className="p-2 font-bold text-slate-900">{d.subjectName}</td>
                        <td className="p-2 text-[10px]">
                          <span
                            className={`px-2 py-0.5 rounded font-black ${
                              d.isCoCurricular
                                ? "bg-amber-100 text-amber-900"
                                : "bg-teal-50 text-teal-900"
                            }`}
                          >
                            {d.isCoCurricular ? "Co-Curricular" : "Core"}
                          </span>
                        </td>
                        <td className="p-2 text-center font-mono">
                          {d.midtermAvgScore ?? "-"} / {d.maxMidterm}
                        </td>
                        <td className="p-2 text-center font-mono">
                          {d.examScore ?? "-"} / {d.maxExam}
                        </td>
                        <td className="p-2 text-center font-mono font-bold">
                          {d.combinedScore ?? "-"} / {d.maxCombined}
                        </td>
                        <td className="p-2 text-center font-mono">
                          {d.combinedPct !== null ? `${d.combinedPct}%` : "-"}
                        </td>
                        <td className="p-2 text-center font-black">
                          <span style={{ color: rules.useColoredGrades ? d.combinedColor : "#0f172a" }}>
                            {d.combinedGrade}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {rules.allowManualRemarkOverride && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-black uppercase text-slate-700">
                    Class Teacher Comment / Override (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={activePreviewCard.customRemark}
                    onChange={(e) => {
                      const draftKey = `${activePreviewCard.key}__${academicYear}`;
                      setRemarkDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }));
                    }}
                    placeholder={activePreviewCard.autoRemark || "Enter custom remark..."}
                    className="w-full p-2.5 rounded-xl border-2 border-slate-200 text-xs text-slate-900 focus:border-teal-500 outline-none"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}