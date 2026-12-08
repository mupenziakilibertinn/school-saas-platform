"use client";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";

export type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";
export type ReportAssessmentType = "midterm" | "end_of_term" | "end_of_year";
export type MidtermSlotKey = "midterm_1" | "midterm_2" | "midterm_3";
export type GeneratorPeriodOption =
  | "midterm_1"
  | "midterm_2"
  | "midterm_3"
  | "end_of_term"
  | "end_of_year";
export type PrintFitMode = "auto_landscape" | "portrait_a4" | "landscape_a4";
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

export interface AssessmentLabelsConfig {
  testsLabel: string;
  midtermsLabel: string;
  examsLabel: string;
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
  classTeacherSignatureUrl?: string;
  dosSignatureUrl?: string;
  headTeacherSignatureUrl?: string;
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

const ALL_TERMS = ["Term 1", "Term 2", "Term 3"] as const;
type TermOption = (typeof ALL_TERMS)[number];

const DEFAULT_ASSESSMENT_LABELS: AssessmentLabelsConfig = {
  testsLabel: "Tests",
  midtermsLabel: "Midterms",
  examsLabel: "Exams",
};

export interface AnnualTermSnapshot {
  term: TermOption;
  testScore: number | null;
  midOnlyScore: number | null;
  midScore: number | null;
  midMax: number;
  midPct: number | null;
  midGrade: string;
  midColor: string;
  examScore: number | null;
  examMax: number;
  combinedScore: number | null;
  combinedMax: number;
  combinedPct: number | null;
  combinedGrade: string;
  combinedColor: string;
}

export interface AnnualSubjectFormedDetail {
  subjectId: string;
  subjectName: string;
  isCoCurricular: boolean;
  maxTests: number;
  maxMidterm: number;
  maxExam: number;
  terms: Record<TermOption, AnnualTermSnapshot>;
  annualMidScore: number | null;
  annualMidMax: number;
  annualMidPct: number | null;
  annualMidGrade: string;
  annualMidColor: string;
  annualFinalScore: number | null;
  annualFinalMax: number;
  annualFinalPct: number | null;
  annualFinalGrade: string;
  annualFinalColor: string;
  annualBandLabel: string;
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
  slotScores?: Record<1 | 2 | 3, number | null>;
  termMidScores?: Record<TermOption, number | null>;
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
  isDraftPreview?: boolean;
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
  annualDetails?: AnnualSubjectFormedDetail[];
  annualMidTermTotals?: Record<
    TermOption,
    { earned: number | null; max: number; pct: number | null; grade: string; color: string; rank: number }
  >;
  annualMidGrandTotal?: number | null;
  annualMidGrandMax?: number;
  annualMidPct?: number | null;
  annualMidGrade?: string;
  annualMidColor?: string;
  annualMidRank?: number;
  annualFinalTermTotals?: Record<
    TermOption,
    { earned: number | null; max: number; pct: number | null; grade: string; color: string; rank: number }
  >;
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

function sumRegistered(values: (number | null | undefined)[]): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return null;
  return round1(valid.reduce((acc, cur) => acc + cur, 0));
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

function formatRankText(
  rank: number,
  style: LevelReportCardRules["rankDisplayStyle"]
): string {
  if (!rank || rank <= 0) return "-";
  if (style === "numbers") return String(rank);
  if (style === "words") {
    const words = [
      "First",
      "Second",
      "Third",
      "Fourth",
      "Fifth",
      "Sixth",
      "Seventh",
      "Eighth",
      "Ninth",
      "Tenth",
    ];
    return words[rank - 1] || `${rank}th`;
  }
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

function formatIssueDate(d: Date = new Date()): string {
  const day = String(d.getDate()).padStart(2, "0");
  const months = [
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
  ];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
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

function computeMidtermSubjectMax(
  sub: SubjectItem,
  showTestsColumn: boolean,
  showMidtermsColumn: boolean
): number {
  const tMax = Number(sub.testsMax ?? 0) || 0;
  const mMax = Number(sub.midtermsMax ?? 0) || 0;
  if (showTestsColumn && showMidtermsColumn) {
    return round1(tMax + mMax);
  }
  if (showTestsColumn) {
    return round1(tMax);
  }
  if (showMidtermsColumn) {
    return round1(mMax);
  }
  return round1(tMax + mMax || mMax || tMax);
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
      { id: "g1", label: th.gradeALabel || "A", minPct: Number(th.gradeAMin ?? 80), maxPct: 100, color: th.gradeAColor || "#15803d" },
      { id: "g2", label: th.gradeBLabel || "B", minPct: Number(th.gradeBMin ?? 70), maxPct: 79.9, color: th.gradeBColor || "#1d4ed8" },
      { id: "g3", label: th.gradeCLabel || "C", minPct: Number(th.gradeCMin ?? 60), maxPct: 69.9, color: th.gradeCColor || "#0e7490" },
      { id: "g4", label: th.gradeDLabel || "D", minPct: Number(th.gradeDMin ?? 50), maxPct: 59.9, color: th.gradeDColor || "#b45309" },
      { id: "g5", label: th.gradeFLabel || "F", minPct: 0, maxPct: 49.9, color: th.gradeFColor || "#b91c1c" },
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
    showSdmsCode: true,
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
    showClassAverageOverall: false,
    rankMode: "rank_numbers",
    showRank: true,
    showClassSize: true,
    rankDisplayStyle: "ordinal",
    tieRankHandling: "shared",
    showConductSection: false,
    showAttendanceSection: false,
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

function resolveBoolRule(rawVal: unknown, fallback: boolean): boolean {
  if (typeof rawVal === "boolean") return rawVal;
  if (typeof rawVal === "string") {
    const clean = rawVal.trim().toLowerCase();
    if (clean === "true" || clean === "1" || clean === "yes" || clean === "enabled") return true;
    if (clean === "false" || clean === "0" || clean === "no" || clean === "disabled") return false;
  }
  return fallback;
}

function mergeLevelRules(level: LevelKey, raw: any): LevelReportCardRules {
  const base = getDefaultRulesForLevel(level);
  if (!raw || typeof raw !== "object") return base;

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
    accentColor: String(raw.accentColor || raw.primaryColor || base.accentColor),
    showSdmsCode: resolveBoolRule(raw.showSdmsCode ?? raw.showSdmsCodeTable, base.showSdmsCode),
    showClassStream: resolveBoolRule(raw.showClassStream, base.showClassStream),
    showGender: resolveBoolRule(raw.showGender, base.showGender),
    showRegNumber: resolveBoolRule(raw.showRegNumber, base.showRegNumber),
    showTestsColumn: resolveBoolRule(raw.showTestsColumn ?? raw.showTests, base.showTestsColumn),
    showMidtermsColumn: resolveBoolRule(
      raw.showMidtermsColumn ?? raw.showMidterms,
      base.showMidtermsColumn
    ),
    showExamsColumn: resolveBoolRule(raw.showExamsColumn ?? raw.showExams, base.showExamsColumn),
    showMaxMarksColumn: resolveBoolRule(
      raw.showMaxMarksColumn ?? raw.showMaxMarks,
      base.showMaxMarksColumn
    ),
    showSubjectTotal: resolveBoolRule(raw.showSubjectTotal, base.showSubjectTotal),
    showSubjectPercentage: resolveBoolRule(
      raw.showSubjectPercentage,
      base.showSubjectPercentage
    ),
    showSubjectGrade: resolveBoolRule(raw.showSubjectGrade, base.showSubjectGrade),
    showSubjectRemark: resolveBoolRule(raw.showSubjectRemark, base.showSubjectRemark),
    useColoredGrades: resolveBoolRule(raw.useColoredGrades, base.useColoredGrades),
    applyColorsOnPrint: resolveBoolRule(raw.applyColorsOnPrint, base.applyColorsOnPrint),
    showGrandTotal: resolveBoolRule(raw.showGrandTotal, base.showGrandTotal),
    showOverallPercentage: resolveBoolRule(
      raw.showOverallPercentage,
      base.showOverallPercentage
    ),
    showOverallGrade: resolveBoolRule(raw.showOverallGrade, base.showOverallGrade),
    showClassAverageOverall: resolveBoolRule(
      raw.showClassAverageOverall,
      base.showClassAverageOverall
    ),
    showRank: resolveBoolRule(raw.showRank, base.showRank),
    showClassSize: resolveBoolRule(raw.showClassSize, base.showClassSize),
    showConductSection: resolveBoolRule(raw.showConductSection, base.showConductSection),
    showAttendanceSection: resolveBoolRule(
      raw.showAttendanceSection,
      base.showAttendanceSection
    ),
    showAutoRemarks: resolveBoolRule(raw.showAutoRemarks, base.showAutoRemarks),
    allowManualRemarkOverride: resolveBoolRule(
      raw.allowManualRemarkOverride,
      base.allowManualRemarkOverride
    ),
    showClassTeacherName: resolveBoolRule(
      raw.showClassTeacherName,
      base.showClassTeacherName
    ),
    showClassTeacherSignature: resolveBoolRule(
      raw.showClassTeacherSignature,
      base.showClassTeacherSignature
    ),
    showDosName: resolveBoolRule(raw.showDosName, base.showDosName),
    showDosSignature: resolveBoolRule(raw.showDosSignature, base.showDosSignature),
    showHeadTeacherName: resolveBoolRule(
      raw.showHeadTeacherName ?? raw.showHeadteacherName,
      base.showHeadTeacherName
    ),
    showHeadTeacherSignature: resolveBoolRule(
      raw.showHeadTeacherSignature ?? raw.showHeadteacherSignature,
      base.showHeadTeacherSignature
    ),
    showParentSignature: resolveBoolRule(raw.showParentSignature, base.showParentSignature),
    showStamp: resolveBoolRule(raw.showStamp ?? raw.showSchoolStamp, base.showStamp),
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

function buildRemarkFromGrades(
  items: { subjectName: string; pct: number | null }[],
  grades: DynamicGradeRule[],
  lang: SupportedLanguage,
  mode: "midterm" | "end_of_term" | "end_of_year"
): string {
  const valid = items.filter(
    (i): i is { subjectName: string; pct: number } => typeof i.pct === "number" && Number.isFinite(i.pct)
  );
  if (valid.length === 0) {
    if (lang === "French") {
      return mode === "end_of_year"
        ? "Aucune donnée annuelle enregistrée pour cette année scolaire."
        : mode === "end_of_term"
        ? "Aucune évaluation enregistrée pour ce trimestre."
        : "Aucune note enregistrée pour ce mi-trimestre. Bien noté : encouragez la régularité et identifiez les points à améliorer.";
    }
    if (mode === "end_of_year") {
      return "No annual marks recorded yet across terms.";
    }
    return mode === "end_of_term"
      ? "No end-of-term marks recorded yet. Regular study and revision are encouraged."
      : "Well scored areas: None recorded yet. Areas of improvement: Complete pending midterm assessments and maintain steady class revision.";
  }

  const ordered = [...grades].sort((a, b) => b.minPct - a.minPct);
  const passFloor = ordered.length > 1 ? ordered[ordered.length - 1].minPct : 50;
  const wellScoredList = valid
    .filter((r) => r.pct >= Math.max(70, passFloor + 15))
    .map((r) => `${r.subjectName} (${r.pct}%)`);
  const topFallback = [...valid]
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 2)
    .map((r) => `${r.subjectName} (${r.pct}%)`);
  const wellScoredText =
    wellScoredList.length > 0 ? wellScoredList.join(", ") : topFallback.join(", ");

  const improvementList = valid
    .filter((r) => r.pct < Math.max(60, passFloor + 10))
    .map((r) => `${r.subjectName} (${r.pct}%)`);
  const improvementText =
    improvementList.length > 0
      ? improvementList.join(", ")
      : "Keep building speed, accuracy, and consistency across all subjects.";

  if (lang === "French") {
    return `Points bien réussis : ${wellScoredText}. Axes d'amélioration : ${improvementText}.`;
  }

  return `Well scored: ${wellScoredText}. Areas of improvement: ${improvementText}.`;
}

function safeParseArray(raw: string | null): any[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object") {
      if (Array.isArray(parsed.cards)) return parsed.cards;
      if (Array.isArray(parsed.items)) return parsed.items;
      return Object.values(parsed);
    }
  } catch {}
  return [];
}

interface ReportCardGeneratorRoomProps {
  onNavigateFormationRoom?: (target: "midterm" | "end_of_term" | "end_of_year") => void;
}

export default function ReportCardGeneratorRoom({
  onNavigateFormationRoom,
}: ReportCardGeneratorRoomProps) {
  const params = useParams();
  const schoolId = ((params.schoolId as string) || "ngs").toLowerCase();
  const schoolIdRef = useRef(schoolId);
  schoolIdRef.current = schoolId;

  const [selectedLevel, setSelectedLevel] = useState<LevelKey>("primary");
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedStudentFilter, setSelectedStudentFilter] = useState<string>("ALL");
  const [selectedTerm, setSelectedTerm] = useState<TermOption>("Term 2");
  const [selectedPeriod, setSelectedPeriod] = useState<GeneratorPeriodOption>("midterm_1");
  const [printFit, setPrintFit] = useState<PrintFitMode>("auto_landscape");
  const [isPrinting, setIsPrinting] = useState(false);

  const [studentIdLabel, setStudentIdLabel] = useState<string>("SDMS Code");
  const [schoolName, setSchoolName] = useState<string>("NEW GENERATION SCHOOL");
  const [schoolMotto, setSchoolMotto] = useState<string>(
    "PREPARATION, PRAYING, POLITENESS AND PERFORMANCE"
  );
  const [schoolTagline, setSchoolTagline] = useState<string>("Forward ever, Backward never");
  const [schoolAddress, setSchoolAddress] = useState<string>("MUSANZE - NYARUBANDE - BIGSHOP");
  const [schoolEmail, setSchoolEmail] = useState<string>("newgenerationschool778@gmail.com");
  const [schoolPhone, setSchoolPhone] = useState<string>("0788803335");
  const [schoolLogo, setSchoolLogo] = useState<string>("");
  const [schoolStamp, setSchoolStamp] = useState<string>("");
  const [classTeacherName, setClassTeacherName] = useState<string>("UWIMPAYE GRACE");
  const [dosName, setDosName] = useState<string>("MUPENZI AKILI BERTIN");
  const [headTeacherName, setHeadTeacherName] = useState<string>("NDIYUNZE JERROME");
  const [classTeacherSig, setClassTeacherSig] = useState<string>("");
  const [dosSig, setDosSig] = useState<string>("");
  const [headTeacherSig, setHeadTeacherSig] = useState<string>("");
  const [academicYear, setAcademicYear] = useState<string>("2026-2027");
  const [remarkOverrides, setRemarkOverrides] = useState<Record<string, string>>({});

  const [levelAssessmentLabels, setLevelAssessmentLabels] = useState<
    Record<LevelKey, AssessmentLabelsConfig>
  >({
    nursery: { ...DEFAULT_ASSESSMENT_LABELS },
    primary: { ...DEFAULT_ASSESSMENT_LABELS },
    oLevel: { ...DEFAULT_ASSESSMENT_LABELS },
    aLevel: { ...DEFAULT_ASSESSMENT_LABELS },
  });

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
  const [otherRecords, setOtherRecords] = useState<any[]>([]);

  const loadData = useCallback(() => {
    if (typeof window === "undefined") return;
    const curId = schoolIdRef.current;

    const idLabel = localStorage.getItem(`school_student_id_label_${curId}`);
    setStudentIdLabel(idLabel && idLabel.trim() ? idLabel.trim() : "SDMS Code");
    setSchoolName(localStorage.getItem(`school_name_${curId}`) || "NEW GENERATION SCHOOL");
    setSchoolMotto(
      localStorage.getItem(`school_motto_${curId}`) ||
        "PREPARATION, PRAYING, POLITENESS AND PERFORMANCE"
    );
    setSchoolTagline(
      localStorage.getItem(`school_slogan_${curId}`) ||
        localStorage.getItem(`school_tagline_${curId}`) ||
        "Forward ever, Backward never"
    );
    const locParts = [
      localStorage.getItem(`school_loc1_${curId}`),
      localStorage.getItem(`school_loc2_${curId}`),
      localStorage.getItem(`school_loc3_${curId}`),
      localStorage.getItem(`school_loc4_${curId}`),
    ]
      .map((p) => (p || "").trim())
      .filter(Boolean);
    setSchoolAddress(
      localStorage.getItem(`school_address_${curId}`) ||
        (locParts.length > 0 ? locParts.join(" - ") : "MUSANZE - NYARUBANDE - BIGSHOP")
    );
    setSchoolEmail(
      localStorage.getItem(`school_email_${curId}`) || "newgenerationschool778@gmail.com"
    );
    setSchoolPhone(
      localStorage.getItem(`school_phone1_${curId}`) ||
        localStorage.getItem(`school_phone_${curId}`) ||
        "0788803335"
    );
    setSchoolLogo(
      localStorage.getItem(`school_logo_base64_${curId}`) ||
        localStorage.getItem(`school_logo_${curId}`) ||
        ""
    );
    setSchoolStamp(
      localStorage.getItem(`school_stamp_base64_${curId}`) ||
        localStorage.getItem(`school_stamp_${curId}`) ||
        ""
    );
    setClassTeacherName(
      localStorage.getItem(`school_class_teacher_${curId}`) ||
        localStorage.getItem(`school_class_teacher_name_${curId}`) ||
        "UWIMPAYE GRACE"
    );
    setDosName(
      localStorage.getItem(`school_dos_name_${curId}`) ||
        localStorage.getItem(`school_dos_${curId}`) ||
        "MUPENZI AKILI BERTIN"
    );
    setHeadTeacherName(
      localStorage.getItem(`school_ht_name_${curId}`) ||
        localStorage.getItem(`school_head_teacher_${curId}`) ||
        localStorage.getItem(`school_headteacher_name_${curId}`) ||
        "NDIYUNZE JERROME"
    );
    setClassTeacherSig(
      localStorage.getItem(`school_ct_signature_base64_${curId}`) ||
        localStorage.getItem(`school_ct_signature_${curId}`) ||
        localStorage.getItem(`school_class_teacher_signature_${curId}`) ||
        localStorage.getItem(`school_ct_sig_${curId}`) ||
        ""
    );
    setDosSig(
      localStorage.getItem(`school_dos_signature_base64_${curId}`) ||
        localStorage.getItem(`school_dos_signature_${curId}`) ||
        localStorage.getItem(`school_dos_sig_${curId}`) ||
        ""
    );
    setHeadTeacherSig(
      localStorage.getItem(`school_ht_signature_base64_${curId}`) ||
        localStorage.getItem(`school_ht_signature_${curId}`) ||
        localStorage.getItem(`school_head_teacher_signature_${curId}`) ||
        localStorage.getItem(`school_headteacher_signature_${curId}`) ||
        localStorage.getItem(`school_ht_sig_${curId}`) ||
        ""
    );
    setAcademicYear(localStorage.getItem(`school_academic_year_${curId}`) || "2026-2027");

    let legacyLabels: AssessmentLabelsConfig = { ...DEFAULT_ASSESSMENT_LABELS };
    const rawLegacyLabels = localStorage.getItem(`school_assessment_labels_${curId}`);
    if (rawLegacyLabels) {
      try {
        legacyLabels = { ...legacyLabels, ...JSON.parse(rawLegacyLabels) };
      } catch {}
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
                typeof parsedPerLevel[k].testsLabel === "string" && parsedPerLevel[k].testsLabel.trim()
                  ? parsedPerLevel[k].testsLabel
                  : DEFAULT_ASSESSMENT_LABELS.testsLabel,
              midtermsLabel:
                typeof parsedPerLevel[k].midtermsLabel === "string" &&
                parsedPerLevel[k].midtermsLabel.trim()
                  ? parsedPerLevel[k].midtermsLabel
                  : DEFAULT_ASSESSMENT_LABELS.midtermsLabel,
              examsLabel:
                typeof parsedPerLevel[k].examsLabel === "string" && parsedPerLevel[k].examsLabel.trim()
                  ? parsedPerLevel[k].examsLabel
                  : DEFAULT_ASSESSMENT_LABELS.examsLabel,
            };
          }
        });
      } catch {}
    }
    setLevelAssessmentLabels(nextLevelLabels);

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
      const arr = safeParseArray(rawClasses);
      setClassesList(arr.filter((c: any) => c && !deletedSet.has(normalizeKey(c.name))));
    }

    const rawSubjects = localStorage.getItem(`school_subjects_${curId}`);
    if (rawSubjects) {
      const arr = safeParseArray(rawSubjects);
      setSubjectsList(
        arr
          .filter((s: any) => s && !deletedSet.has(normalizeKey(s.classStream)))
          .map((s: any, i: number) => ({
            id: String(s.id ?? s.subjectId ?? `sub_${i}`),
            level: (s.level || "primary") as LevelKey,
            classStream: String(s.classStream ?? s.className ?? ""),
            name: String(s.name ?? s.subjectName ?? `Subject ${i + 1}`),
            testsMax: Number(s.testsMax ?? s.testMax ?? s.maxTests ?? 0),
            midtermsMax: Number(s.midtermsMax ?? s.midtermMax ?? s.maxMidterm ?? 0),
            examsMax: Number(s.examsMax ?? s.examMax ?? s.maxExam ?? 0),
          }))
      );
    }

    const rawRules =
      localStorage.getItem(`report_card_rules_${curId}`) ||
      localStorage.getItem(`school_report_card_rules_${curId}`);
    if (rawRules) {
      try {
        const parsed = JSON.parse(rawRules);
        const levelNode = (lvl: LevelKey) => parsed?.[lvl] || parsed?.levels?.[lvl] || parsed;
        setRulesByLevel({
          nursery: mergeLevelRules("nursery", levelNode("nursery")),
          primary: mergeLevelRules("primary", levelNode("primary")),
          oLevel: mergeLevelRules("oLevel", levelNode("oLevel")),
          aLevel: mergeLevelRules("aLevel", levelNode("aLevel")),
        });
      } catch {}
    }

    const rawStudents =
      localStorage.getItem(`school_students_${curId}`) ||
      localStorage.getItem(`school_learners_${curId}`);
    if (rawStudents) {
      const arr = safeParseArray(rawStudents);
      setStudentsList(
        arr
          .filter((st: any) => st && typeof st === "object")
          .map((st: any, i: number) => ({
            id: String(st.id ?? st.studentId ?? `stu_${i}`),
            fullName: String(st.fullName ?? st.name ?? `Student ${i + 1}`),
            classStream: String(st.classStream ?? st.className ?? st.class ?? ""),
            level: st.level,
            gender: String(st.gender ?? st.sex ?? ""),
            regNumber: String(st.regNumber ?? st.admissionNumber ?? ""),
            sdmsCode: String(
              st.sdmsCode ?? st.studentIdCode ?? st.sdms ?? st.code ?? st.regNumber ?? ""
            ),
            photoUrl: String(st.photoUrl ?? st.photoBase64 ?? ""),
            conduct: String(st.conduct ?? st.discipline ?? ""),
            attendancePresent: Number(st.attendancePresent ?? st.daysPresent ?? 0),
            attendanceTotal: Number(st.attendanceTotal ?? st.totalDays ?? 0),
            remarkOverride: String(st.remarkOverride ?? st.teacherRemark ?? ""),
          }))
      );
    }

    const rawMarks =
      localStorage.getItem(`school_marks_${curId}`) ||
      localStorage.getItem(`school_student_marks_${curId}`);
    if (rawMarks) {
      setMarksList(safeParseArray(rawMarks));
    } else {
      setMarksList([]);
    }

    const formedArr = safeParseArray(localStorage.getItem(FORMED_CARDS_STORAGE_KEY(curId)));
    setFormedCards(formedArr);

    const extraKeys = [
      `end_of_term_report_cards_${curId}`,
      `end_of_year_report_cards_${curId}`,
      `annual_report_cards_${curId}`,
      `report_cards_${curId}`,
    ];
    const extras: any[] = [];
    extraKeys.forEach((k) => {
      safeParseArray(localStorage.getItem(k)).forEach((item) => {
        if (item && typeof item === "object") extras.push(item);
      });
    });
    setOtherRecords(extras);
  }, []);

  useEffect(() => {
    loadData();
    const sync = () => loadData();
    window.addEventListener("marksUpdated", sync);
    window.addEventListener("formedReportCardsUpdated", sync);
    window.addEventListener("reportCardRulesUpdated", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("marksUpdated", sync);
      window.removeEventListener("formedReportCardsUpdated", sync);
      window.removeEventListener("reportCardRulesUpdated", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, [loadData]);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);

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
  const activeMidtermSlots = useMemo(
    () => ([1, 2, 3] as const).filter((n) => n <= midtermsCount),
    [midtermsCount]
  );
  const currentAssessmentLabels =
    levelAssessmentLabels[selectedLevel] || DEFAULT_ASSESSMENT_LABELS;

  const periodOptions: { key: GeneratorPeriodOption; label: string }[] = useMemo(() => {
    const list: { key: GeneratorPeriodOption; label: string }[] = [
      { key: "midterm_1", label: "Midterm 1" },
    ];
    if (midtermsCount >= 2) list.push({ key: "midterm_2", label: "Midterm 2" });
    if (midtermsCount >= 3) list.push({ key: "midterm_3", label: "Midterm 3" });
    list.push({ key: "end_of_term", label: "End of Term" });
    return list;
  }, [midtermsCount]);

  useEffect(() => {
    setSelectedStudentFilter("ALL");
  }, [selectedLevel, selectedClass, selectedTerm, selectedPeriod]);

  const rules = rulesByLevel[selectedLevel] || getDefaultRulesForLevel(selectedLevel);
  const lang = resolveLanguage(levelsConfig[selectedLevel]?.language);
  const useColorNow = rules.useColoredGrades && (!isPrinting || rules.applyColorsOnPrint);

  const effectiveClassTeacherSig = rules.classTeacherSignatureUrl || classTeacherSig;
  const effectiveDosSig = rules.dosSignatureUrl || dosSig;
  const effectiveHeadTeacherSig = rules.headTeacherSignatureUrl || headTeacherSig;

  const rosterInClass = useMemo(() => {
    const classKey = normalizeKey(selectedClass);
    return studentsList.filter((s) => normalizeKey(s.classStream) === classKey);
  }, [studentsList, selectedClass]);

  const isMidtermPeriod =
    selectedPeriod === "midterm_1" ||
    selectedPeriod === "midterm_2" ||
    selectedPeriod === "midterm_3";

  // Helper to get midterm slot score (1, 2, 3) for a student/subject/term
  const getMidtermSlotScoreForTerm = useCallback(
    (
      stuId: string,
      sub: SubjectItem,
      termIdx: number,
      slotNum: 1 | 2 | 3
    ): { testsVal: number | null; midOnlyVal: number | null; combinedVal: number | null } => {
      const classKey = normalizeKey(selectedClass);
      const matchingMarks = marksList.filter((m) => {
        const sameStu = String(m.studentId) === String(stuId);
        const sameCls = !m.classStream || normalizeKey(m.classStream) === classKey;
        const sameSub =
          (m.subjectId && String(m.subjectId) === String(sub.id)) ||
          (m.subjectName && normalizeKey(m.subjectName) === normalizeKey(sub.name));
        const sameTerm = !m.term || normalizeTermIndex(m.term) === termIdx;
        const sameYear =
          !m.academicYear || String(m.academicYear).trim() === academicYear.trim();
        return sameStu && sameCls && sameSub && sameTerm && sameYear;
      });

      const slotMatches = matchingMarks.filter((m) => extractMidtermSlotNumber(m) === slotNum);
      const nonExam = matchingMarks.filter((m) => !isExamEntry(m));
      const chosen =
        slotMatches.length > 0
          ? slotMatches[slotMatches.length - 1]
          : slotNum === 1 && nonExam.length > 0
          ? nonExam[nonExam.length - 1]
          : undefined;

      if (!chosen) {
        return { testsVal: null, midOnlyVal: null, combinedVal: null };
      }

      const metrics = getEntrySlotMetrics(
        chosen,
        slotNum,
        midtermsCount,
        rules.showTestsColumn,
        rules.showMidtermsColumn
      );
      return {
        testsVal: metrics.testsVal,
        midOnlyVal: metrics.midOnlyVal,
        combinedVal: metrics.hasSlotData ? metrics.slotCombinedVal : readFlatMark(chosen.score),
      };
    },
    [selectedClass, marksList, academicYear, midtermsCount, rules.showTestsColumn, rules.showMidtermsColumn]
  );

  const liveMidtermCardsMap = useMemo(() => {
    const map = new Map<string, FormedReportCardEntry>();
    if (!isMidtermPeriod) return map;

    const slotKey: MidtermSlotKey =
      selectedPeriod === "midterm_2"
        ? "midterm_2"
        : selectedPeriod === "midterm_3"
        ? "midterm_3"
        : "midterm_1";
    const slotNum: 1 | 2 | 3 =
      slotKey === "midterm_2" ? 2 : slotKey === "midterm_3" ? 3 : 1;
    const slotLabel =
      periodOptions.find((p) => p.key === slotKey)?.label || `Midterm ${slotNum}`;

    const classKey = normalizeKey(selectedClass);
    const termIdx = normalizeTermIndex(selectedTerm) || 1;
    const subjMap = rules.subjectsByAssessment?.midterm || {};
    const coCurMap = rules.coCurricularSubjectsByAssessment?.midterm || {};

    const allowedSubjects = subjectsList.filter((sub) => {
      if (sub.level !== selectedLevel || normalizeKey(sub.classStream) !== classKey) return false;
      if (Object.prototype.hasOwnProperty.call(subjMap, sub.id)) {
        return Boolean(subjMap[sub.id]);
      }
      return true;
    });

    const rawComputed = rosterInClass.map((stu) => {
      const subjectItems: FormedSubjectItem[] = allowedSubjects.map((sub) => {
        const isCoCur = Boolean(coCurMap[sub.id]);

        // Collect all midterm slots (1..midtermsCount) in active term + term-by-term midterm averages
        const slotScores: Record<1 | 2 | 3, number | null> = { 1: null, 2: null, 3: null };
        ([1, 2, 3] as const).forEach((sNum) => {
          if (sNum <= midtermsCount) {
            slotScores[sNum] = getMidtermSlotScoreForTerm(stu.id, sub, termIdx, sNum).combinedVal;
          }
        });

        const termMidScores = ALL_TERMS.reduce((acc, tName) => {
          const tIdx = normalizeTermIndex(tName) || 1;
          const vals = activeMidtermSlots.map(
            (sNum) => getMidtermSlotScoreForTerm(stu.id, sub, tIdx, sNum).combinedVal
          );
          acc[tName] = averageRegistered(vals);
          return acc;
        }, {} as Record<TermOption, number | null>);

        const activeMetrics = getMidtermSlotScoreForTerm(stu.id, sub, termIdx, slotNum);
        const testsVal = activeMetrics.testsVal;
        const midtermsVal = activeMetrics.midOnlyVal;
        const earnedTotal = activeMetrics.combinedVal;

        const maxTests = Number(sub.testsMax ?? 0) || 0;
        const maxMidterm = Number(sub.midtermsMax ?? 0) || 0;
        const maxTotal = computeMidtermSubjectMax(
          sub,
          rules.showTestsColumn,
          rules.showMidtermsColumn
        );
        const pct =
          earnedTotal !== null && maxTotal > 0
            ? Math.min(100, round1((earnedTotal / maxTotal) * 100))
            : null;
        const gradeInfo = resolveDynamicGrade(
          pct,
          rules.dynamicGrades,
          pct !== null && pct >= 50 ? "Satisfactory progress" : "Needs extra support"
        );
        const bandInfo = resolveColorBand(pct, rules.colorBands);

        return {
          subjectId: sub.id,
          subjectName: sub.name,
          isCoCurricular: isCoCur,
          maxTests,
          maxMidterm,
          maxExam: Number(sub.examsMax ?? 0) || 0,
          maxTotal,
          testsVal,
          midtermsVal,
          earnedTotal,
          pct,
          grade: gradeInfo.grade,
          color: gradeInfo.color,
          bandLabel: bandInfo.label,
          remark: gradeInfo.remark,
          slotScores,
          termMidScores,
        };
      });

      const coreSubjects = subjectItems.filter((s) => !s.isCoCurricular);
      const coCurricularSubjects = subjectItems.filter((s) => s.isCoCurricular);
      const grandTotal = round1(
        subjectItems.reduce((sum, item) => sum + (item.earnedTotal ?? 0), 0)
      );
      const grandMax = round1(subjectItems.reduce((sum, item) => sum + item.maxTotal, 0));
      const overallPct = grandMax > 0 ? Math.min(100, round1((grandTotal / grandMax) * 100)) : 0;
      const overallGradeInfo = resolveDynamicGrade(overallPct, rules.dynamicGrades, "");
      const overallBandInfo = resolveColorBand(overallPct, rules.colorBands);
      const autoRemark = buildRemarkFromGrades(
        subjectItems.map((s) => ({ subjectName: s.subjectName, pct: s.pct })),
        rules.dynamicGrades,
        lang,
        "midterm"
      );
      const customRemark = stu.remarkOverride || "";
      const finalRemark =
        rules.allowManualRemarkOverride && customRemark.trim()
          ? customRemark.trim()
          : rules.showAutoRemarks
          ? autoRemark
          : "";

      return {
        key: `${selectedLevel}__${classKey}__${selectedTerm}__${slotKey}__${stu.id}`,
        reportType: "midterm" as const,
        periodKey: slotKey,
        periodLabel: slotLabel,
        term: selectedTerm,
        academicYear,
        level: selectedLevel,
        classStream: selectedClass,
        formedAt: "",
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
        allSubjects: subjectItems,
        grandTotal,
        grandMax,
        overallPct,
        overallGrade: overallGradeInfo.grade,
        overallColor: overallGradeInfo.color,
        overallBandLabel: overallBandInfo.label,
        classAvgPct: 0,
        rank: 0,
        classSize: rosterInClass.length,
        autoRemark,
        customRemark,
        finalRemark,
      };
    });

    const rankMap = computeRanks(
      rawComputed.map((item) => ({ id: item.studentId, score: item.overallPct })),
      rules.tieRankHandling
    );
    const classAvgPct =
      rawComputed.length > 0
        ? round1(rawComputed.reduce((acc, item) => acc + item.overallPct, 0) / rawComputed.length)
        : 0;

    rawComputed.forEach((item) => {
      map.set(item.studentId, {
        ...item,
        rank: rankMap[item.studentId] || 0,
        classAvgPct,
      });
    });

    return map;
  }, [
    isMidtermPeriod,
    selectedPeriod,
    periodOptions,
    selectedClass,
    selectedTerm,
    rules,
    subjectsList,
    selectedLevel,
    rosterInClass,
    academicYear,
    midtermsCount,
    activeMidtermSlots,
    getMidtermSlotScoreForTerm,
    lang,
  ]);

  const liveEndOfTermCardsMap = useMemo(() => {
    const map = new Map<string, FormedReportCardEntry>();
    if (selectedPeriod !== "end_of_term") return map;

    const classKey = normalizeKey(selectedClass);
    const termIdx = normalizeTermIndex(selectedTerm) || 1;
    const coCurMap = rules.coCurricularSubjectsByAssessment?.end_of_term || {};

    const classSubjects = subjectsList.filter(
      (sub) => sub.level === selectedLevel && normalizeKey(sub.classStream) === classKey
    );
    const midMap = rules.subjectsByAssessment?.midterm || {};
    const eotMap = rules.subjectsByAssessment?.end_of_term || {};
    const midtermAllowedIds = new Set(
      classSubjects
        .filter((s) => (Object.prototype.hasOwnProperty.call(midMap, s.id) ? Boolean(midMap[s.id]) : true))
        .map((s) => s.id)
    );
    const eotAllowedIds = new Set(
      classSubjects
        .filter((s) => (Object.prototype.hasOwnProperty.call(eotMap, s.id) ? Boolean(eotMap[s.id]) : true))
        .map((s) => s.id)
    );
    const activeEotSubjects = classSubjects.filter(
      (s) => midtermAllowedIds.has(s.id) || eotAllowedIds.has(s.id)
    );

    const rawComputed = rosterInClass.map((stu) => {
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
          const sameTerm = !m.term || normalizeTermIndex(m.term) === termIdx;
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
          }
        });

        const activeSlots = ([1, 2, 3] as const).filter((s) => s <= midtermsCount);
        const midAvgScore = canMid
          ? averageRegistered(activeSlots.map((s) => slotScores[s]))
          : null;
        const maxMidterm = canMid ? Number(sub.midtermsMax ?? 0) || 0 : 0;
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
          }
        }
        const examScore = rawExam !== null ? round1(rawExam) : null;
        const maxExam = canExam ? Number(sub.examsMax ?? 0) || 0 : 0;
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
          maxTests: Number(sub.testsMax ?? 0) || 0,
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
      const autoRemark = buildRemarkFromGrades(
        allSubjects.map((s) => ({ subjectName: s.subjectName, pct: s.pct })),
        rules.dynamicGrades,
        lang,
        "end_of_term"
      );
      const customRemark = stu.remarkOverride || "";
      const finalRemark =
        rules.allowManualRemarkOverride && customRemark.trim()
          ? customRemark.trim()
          : rules.showAutoRemarks
          ? autoRemark
          : "";

      return {
        key: `${selectedLevel}__${classKey}__${selectedTerm}__end_of_term__${stu.id}`,
        reportType: "end_of_term" as const,
        periodKey: "end_of_term",
        periodLabel: "End of Term",
        term: selectedTerm,
        academicYear,
        level: selectedLevel,
        classStream: selectedClass,
        formedAt: "",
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
        classSize: rosterInClass.length,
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

    rawComputed.forEach((item) => {
      map.set(item.studentId, {
        ...item,
        rank: overallRankMap[item.studentId] || 0,
        midtermSummaryRank: midtermRankMap[item.studentId] || 0,
        classAvgPct,
      });
    });

    return map;
  }, [
    selectedPeriod,
    selectedClass,
    selectedTerm,
    rules,
    subjectsList,
    selectedLevel,
    rosterInClass,
    marksList,
    academicYear,
    midtermsCount,
    lang,
  ]);

  const liveAnnualCardsMap = useMemo(() => {
    const map = new Map<string, FormedReportCardEntry>();
    if (selectedPeriod !== "end_of_year") return map;

    const classKey = normalizeKey(selectedClass);
    const coCurMap = rules.coCurricularSubjectsByAssessment?.end_of_year || {};
    const classSubjects = subjectsList.filter(
      (sub) => sub.level === selectedLevel && normalizeKey(sub.classStream) === classKey
    );
    const annualMap = rules.subjectsByAssessment?.end_of_year || {};
    const hasExplicitAnnual = Object.keys(annualMap).length > 0;
    const midMap = rules.subjectsByAssessment?.midterm || {};
    const eotMap = rules.subjectsByAssessment?.end_of_term || {};

    const activeAnnualSubjects = hasExplicitAnnual
      ? classSubjects.filter((s) => Boolean(annualMap[s.id]))
      : classSubjects.filter((s) => {
          const mOk = Object.prototype.hasOwnProperty.call(midMap, s.id)
            ? Boolean(midMap[s.id])
            : true;
          const eOk = Object.prototype.hasOwnProperty.call(eotMap, s.id)
            ? Boolean(eotMap[s.id])
            : true;
          return mOk || eOk;
        });

    const buildTermSnap = (
      stuId: string,
      sub: SubjectItem,
      termName: TermOption
    ): AnnualTermSnapshot => {
      const tIdx = normalizeTermIndex(termName) || 1;
      const maxTests = Number(sub.testsMax ?? 0) || 0;
      const maxMid = Number(sub.midtermsMax ?? 0) || 0;
      const maxExam = Number(sub.examsMax ?? 0) || 0;

      const baseMarks = marksList.filter((m) => {
        const sameStu = String(m.studentId) === String(stuId);
        const sameCls = !m.classStream || normalizeKey(m.classStream) === classKey;
        const sameSub =
          (m.subjectId && String(m.subjectId) === String(sub.id)) ||
          (m.subjectName && normalizeKey(m.subjectName) === normalizeKey(sub.name));
        return sameStu && sameCls && sameSub;
      });
      const yearPool = baseMarks.filter(
        (m) => !m.academicYear || String(m.academicYear).trim() === academicYear.trim()
      );
      const pool = yearPool.length > 0 ? yearPool : baseMarks;
      const termMarks = pool.filter((m) => normalizeTermIndex(m.term) === tIdx);

      const slotScores: Record<1 | 2 | 3, number | null> = { 1: null, 2: null, 3: null };
      const slotTests: Record<1 | 2 | 3, number | null> = { 1: null, 2: null, 3: null };
      const slotMids: Record<1 | 2 | 3, number | null> = { 1: null, 2: null, 3: null };

      ([1, 2, 3] as const).forEach((slotNum) => {
        if (slotNum > midtermsCount) return;
        const matches = termMarks.filter((m) => extractMidtermSlotNumber(m) === slotNum);
        if (matches.length > 0) {
          const chosen = matches[matches.length - 1];
          const metrics = getEntrySlotMetrics(
            chosen,
            slotNum,
            midtermsCount,
            rules.showTestsColumn,
            rules.showMidtermsColumn
          );
          slotTests[slotNum] = metrics.testsVal;
          slotMids[slotNum] = metrics.midOnlyVal;
          slotScores[slotNum] = metrics.slotCombinedVal;
        }
      });

      const activeSlots = ([1, 2, 3] as const).filter((s) => s <= midtermsCount);
      const testScore = averageRegistered(activeSlots.map((s) => slotTests[s]));
      const midOnlyScore = averageRegistered(activeSlots.map((s) => slotMids[s]));
      const midScore = averageRegistered(activeSlots.map((s) => slotScores[s]));
      const midPct =
        midScore !== null && maxMid > 0
          ? Math.min(100, round1((midScore / maxMid) * 100))
          : null;
      const midGrade = resolveDynamicGrade(midPct, rules.dynamicGrades, "");

      let rawExam: number | null = null;
      const examEntries = termMarks.filter((m) => isExamEntry(m));
      if (examEntries.length > 0) {
        const latestExam = examEntries[examEntries.length - 1];
        rawExam = extractExamValue(latestExam) ?? readFlatMark(latestExam.score);
      }
      const examScore = rawExam !== null ? round1(rawExam) : null;

      const combinedScore =
        midScore !== null || examScore !== null
          ? round1((midScore ?? 0) + (examScore ?? 0))
          : null;
      const combinedMax = round1(maxMid + maxExam);
      const combinedPct =
        combinedScore !== null && combinedMax > 0
          ? Math.min(100, round1((combinedScore / combinedMax) * 100))
          : null;
      const combGrade = resolveDynamicGrade(combinedPct, rules.dynamicGrades, "");

      return {
        term: termName,
        testScore,
        midOnlyScore,
        midScore,
        midMax: maxMid,
        midPct,
        midGrade: midGrade.grade,
        midColor: midGrade.color,
        examScore,
        examMax: maxExam,
        combinedScore,
        combinedMax,
        combinedPct,
        combinedGrade: combGrade.grade,
        combinedColor: combGrade.color,
      };
    };

    const rawComputed = rosterInClass.map((stu) => {
      const annualDetails: AnnualSubjectFormedDetail[] = activeAnnualSubjects.map((sub) => {
        const isCoCur = Boolean(coCurMap[sub.id]);
        const maxTests = Number(sub.testsMax ?? 0) || 0;
        const maxMidterm = Number(sub.midtermsMax ?? 0) || 0;
        const maxExam = Number(sub.examsMax ?? 0) || 0;

        const t1 = buildTermSnap(stu.id, sub, "Term 1");
        const t2 = buildTermSnap(stu.id, sub, "Term 2");
        const t3 = buildTermSnap(stu.id, sub, "Term 3");

        const regMids = [t1, t2, t3]
          .map((t) => t.midScore)
          .filter((v): v is number => v !== null);
        const annualMidScore =
          regMids.length > 0 ? round1(regMids.reduce((a, b) => a + b, 0) / regMids.length) : null;
        const annualMidPct =
          annualMidScore !== null && maxMidterm > 0
            ? Math.min(100, round1((annualMidScore / maxMidterm) * 100))
            : null;
        const annualMidGradeInfo = resolveDynamicGrade(annualMidPct, rules.dynamicGrades, "");

        const regCombs = [t1, t2, t3]
          .map((t) => t.combinedScore)
          .filter((v): v is number => v !== null);
        const annualFinalScore =
          regCombs.length > 0 ? round1(regCombs.reduce((a, b) => a + b, 0) / regCombs.length) : null;
        const annualFinalMax = round1(maxMidterm + maxExam);
        const annualFinalPct =
          annualFinalScore !== null && annualFinalMax > 0
            ? Math.min(100, round1((annualFinalScore / annualFinalMax) * 100))
            : null;
        const annualFinalGradeInfo = resolveDynamicGrade(
          annualFinalPct,
          rules.dynamicGrades,
          annualFinalPct !== null && annualFinalPct >= 50 ? "Satisfactory" : "Needs support"
        );
        const annualBandInfo = resolveColorBand(annualFinalPct, rules.colorBands);

        return {
          subjectId: sub.id,
          subjectName: sub.name,
          isCoCurricular: isCoCur,
          maxTests,
          maxMidterm,
          maxExam,
          terms: { "Term 1": t1, "Term 2": t2, "Term 3": t3 },
          annualMidScore,
          annualMidMax: maxMidterm,
          annualMidPct,
          annualMidGrade: annualMidGradeInfo.grade,
          annualMidColor: annualMidGradeInfo.color,
          annualFinalScore,
          annualFinalMax,
          annualFinalPct,
          annualFinalGrade: annualFinalGradeInfo.grade,
          annualFinalColor: annualFinalGradeInfo.color,
          annualBandLabel: annualBandInfo.label,
        };
      });

      const allSubjects: FormedSubjectItem[] = annualDetails.map((d) => ({
        subjectId: d.subjectId,
        subjectName: d.subjectName,
        isCoCurricular: d.isCoCurricular,
        maxTests: d.maxTests,
        maxMidterm: d.maxMidterm,
        maxExam: d.maxExam,
        maxTotal: d.annualFinalMax,
        testsVal: null,
        midtermsVal: d.annualMidScore,
        earnedTotal: d.annualFinalScore,
        pct: d.annualFinalPct,
        grade: d.annualFinalGrade,
        color: d.annualFinalColor,
        bandLabel: d.annualBandLabel,
        remark: "",
      }));

      const coreSubjects = allSubjects.filter((s) => !s.isCoCurricular);
      const coCurricularSubjects = allSubjects.filter((s) => s.isCoCurricular);

      const annualMidTermTotals = ALL_TERMS.reduce((acc, termName) => {
        const reg = annualDetails.filter((d) => d.terms[termName].midScore !== null);
        const earned =
          reg.length > 0 ? sumRegistered(reg.map((d) => d.terms[termName].midScore)) : null;
        const max = annualDetails.reduce((s, d) => s + d.maxMidterm, 0);
        const pct = earned !== null && max > 0 ? Math.min(100, round1((earned / max) * 100)) : null;
        const g = resolveDynamicGrade(pct, rules.dynamicGrades, "");
        acc[termName] = { earned, max, pct, grade: g.grade, color: g.color, rank: 0 };
        return acc;
      }, {} as Record<TermOption, { earned: number | null; max: number; pct: number | null; grade: string; color: string; rank: number }>);

      const activeMidTerms = ALL_TERMS.filter((t) => annualMidTermTotals[t].earned !== null);
      const annualMidGrandTotal =
        activeMidTerms.length > 0
          ? round1(
              activeMidTerms.reduce((s, t) => s + (annualMidTermTotals[t].earned as number), 0) /
                activeMidTerms.length
            )
          : null;
      const annualMidGrandMax = annualDetails.reduce((s, d) => s + d.maxMidterm, 0);
      const annualMidPct =
        annualMidGrandTotal !== null && annualMidGrandMax > 0
          ? Math.min(100, round1((annualMidGrandTotal / annualMidGrandMax) * 100))
          : null;
      const annualMidGradeInfo = resolveDynamicGrade(annualMidPct, rules.dynamicGrades, "");

      const annualFinalTermTotals = ALL_TERMS.reduce((acc, termName) => {
        const reg = annualDetails.filter((d) => d.terms[termName].combinedScore !== null);
        const earned =
          reg.length > 0 ? sumRegistered(reg.map((d) => d.terms[termName].combinedScore)) : null;
        const max = annualDetails.reduce((s, d) => s + d.maxMidterm + d.maxExam, 0);
        const pct = earned !== null && max > 0 ? Math.min(100, round1((earned / max) * 100)) : null;
        const g = resolveDynamicGrade(pct, rules.dynamicGrades, "");
        acc[termName] = { earned, max, pct, grade: g.grade, color: g.color, rank: 0 };
        return acc;
      }, {} as Record<TermOption, { earned: number | null; max: number; pct: number | null; grade: string; color: string; rank: number }>);

      const activeFinalTerms = ALL_TERMS.filter((t) => annualFinalTermTotals[t].earned !== null);
      const grandTotal =
        activeFinalTerms.length > 0
          ? round1(
              activeFinalTerms.reduce((s, t) => s + (annualFinalTermTotals[t].earned as number), 0) /
                activeFinalTerms.length
            )
          : 0;
      const grandMax = annualDetails.reduce((s, d) => s + d.maxMidterm + d.maxExam, 0);
      const overallPct = grandMax > 0 ? Math.min(100, round1((grandTotal / grandMax) * 100)) : 0;
      const overallGradeInfo = resolveDynamicGrade(overallPct, rules.dynamicGrades, "");
      const overallBandInfo = resolveColorBand(overallPct, rules.colorBands);

      const autoRemark = buildRemarkFromGrades(
        annualDetails.map((d) => ({ subjectName: d.subjectName, pct: d.annualFinalPct })),
        rules.dynamicGrades,
        lang,
        "end_of_year"
      );
      const customRemark = stu.remarkOverride || "";
      const finalRemark =
        rules.allowManualRemarkOverride && customRemark.trim()
          ? customRemark.trim()
          : rules.showAutoRemarks
          ? autoRemark
          : "";

      return {
        key: `${selectedLevel}__${classKey}__ALL_TERMS__end_of_year__${stu.id}`,
        reportType: "end_of_year" as const,
        periodKey: "end_of_year",
        periodLabel: "End of Year",
        term: "ALL_TERMS",
        academicYear,
        level: selectedLevel,
        classStream: selectedClass,
        formedAt: "",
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
        annualDetails,
        annualMidTermTotals,
        annualMidGrandTotal,
        annualMidGrandMax,
        annualMidPct,
        annualMidGrade: annualMidGradeInfo.grade,
        annualMidColor: annualMidGradeInfo.color,
        annualMidRank: 0,
        annualFinalTermTotals,
        grandTotal,
        grandMax,
        overallPct,
        overallGrade: overallGradeInfo.grade,
        overallColor: overallGradeInfo.color,
        overallBandLabel: overallBandInfo.label,
        classAvgPct: 0,
        rank: 0,
        classSize: rosterInClass.length,
        autoRemark,
        customRemark,
        finalRemark,
      };
    });

    const overallRankMap = computeRanks(
      rawComputed.map((item) => ({ id: item.studentId, score: item.overallPct })),
      rules.tieRankHandling
    );
    const annualMidRankMap = computeRanks(
      rawComputed.map((item) => ({ id: item.studentId, score: item.annualMidPct ?? 0 })),
      rules.tieRankHandling
    );
    const termMidRankMaps = ALL_TERMS.reduce((acc, tName) => {
      acc[tName] = computeRanks(
        rawComputed.map((item) => ({
          id: item.studentId,
          score: item.annualMidTermTotals?.[tName]?.pct ?? 0,
        })),
        rules.tieRankHandling
      );
      return acc;
    }, {} as Record<TermOption, Record<string, number>>);
    const termFinalRankMaps = ALL_TERMS.reduce((acc, tName) => {
      acc[tName] = computeRanks(
        rawComputed.map((item) => ({
          id: item.studentId,
          score: item.annualFinalTermTotals?.[tName]?.pct ?? 0,
        })),
        rules.tieRankHandling
      );
      return acc;
    }, {} as Record<TermOption, Record<string, number>>);

    const classAvgPct =
      rawComputed.length > 0
        ? round1(rawComputed.reduce((acc, item) => acc + item.overallPct, 0) / rawComputed.length)
        : 0;

    rawComputed.forEach((item) => {
      map.set(item.studentId, {
        ...item,
        rank: overallRankMap[item.studentId] || 0,
        annualMidRank: annualMidRankMap[item.studentId] || 0,
        annualMidTermTotals: item.annualMidTermTotals
          ? {
              "Term 1": {
                ...item.annualMidTermTotals["Term 1"],
                rank: termMidRankMaps["Term 1"][item.studentId] || 0,
              },
              "Term 2": {
                ...item.annualMidTermTotals["Term 2"],
                rank: termMidRankMaps["Term 2"][item.studentId] || 0,
              },
              "Term 3": {
                ...item.annualMidTermTotals["Term 3"],
                rank: termMidRankMaps["Term 3"][item.studentId] || 0,
              },
            }
          : undefined,
        annualFinalTermTotals: item.annualFinalTermTotals
          ? {
              "Term 1": {
                ...item.annualFinalTermTotals["Term 1"],
                rank: termFinalRankMaps["Term 1"][item.studentId] || 0,
              },
              "Term 2": {
                ...item.annualFinalTermTotals["Term 2"],
                rank: termFinalRankMaps["Term 2"][item.studentId] || 0,
              },
              "Term 3": {
                ...item.annualFinalTermTotals["Term 3"],
                rank: termFinalRankMaps["Term 3"][item.studentId] || 0,
              },
            }
          : undefined,
        classAvgPct,
      });
    });

    return map;
  }, [
    selectedPeriod,
    selectedClass,
    rules,
    subjectsList,
    selectedLevel,
    rosterInClass,
    marksList,
    academicYear,
    midtermsCount,
    lang,
  ]);

  const savedFormedMap = useMemo(() => {
    const map = new Map<string, FormedReportCardEntry>();
    const classKey = normalizeKey(selectedClass);
    formedCards.forEach((fc) => {
      if (fc.level && fc.level !== selectedLevel) return;
      if (fc.classStream && classKey && normalizeKey(fc.classStream) !== classKey) return;
      if (fc.academicYear && fc.academicYear !== academicYear) return;

      if (selectedPeriod === "end_of_year") {
        if (fc.reportType === "end_of_year") map.set(String(fc.studentId), fc);
      } else if (selectedPeriod === "end_of_term") {
        if (fc.reportType === "end_of_term" && fc.term === selectedTerm) {
          map.set(String(fc.studentId), fc);
        }
      } else if (
        fc.reportType === "midterm" &&
        fc.term === selectedTerm &&
        fc.periodKey === selectedPeriod
      ) {
        map.set(String(fc.studentId), fc);
      }
    });
    return map;
  }, [formedCards, selectedLevel, selectedClass, academicYear, selectedPeriod, selectedTerm]);

  const displayStudents = useMemo(() => {
    if (selectedStudentFilter === "ALL") return rosterInClass;
    return rosterInClass.filter((s) => s.id === selectedStudentFilter);
  }, [rosterInClass, selectedStudentFilter]);

  const activePeriodLabel =
    selectedPeriod === "end_of_year"
      ? "End of Year"
      : periodOptions.find((p) => p.key === selectedPeriod)?.label || "Midterm 1";

  const printFitLabel =
    printFit === "auto_landscape"
      ? "1 A4 Sheet (LANDSCAPE)"
      : printFit === "landscape_a4"
      ? "A4 Landscape"
      : "A4 Portrait";

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setTimeout(() => setIsPrinting(false), 300);
    }, 60);
  };

  const orderedScaleGrades = useMemo(
    () => [...rules.dynamicGrades].sort((a, b) => b.minPct - a.minPct),
    [rules.dynamicGrades]
  );

  const settingsSubjectsById = useMemo(() => {
    const classKey = normalizeKey(selectedClass);
    const byId = new Map<string, SubjectItem>();
    const byName = new Map<string, SubjectItem>();
    subjectsList.forEach((s) => {
      if (s.level === selectedLevel && (!classKey || normalizeKey(s.classStream) === classKey)) {
        byId.set(String(s.id), s);
        byName.set(normalizeKey(s.name), s);
      }
    });
    return { byId, byName };
  }, [subjectsList, selectedLevel, selectedClass]);

  return (
    <div className="space-y-4 pb-10">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .rcg-print-area,
          .rcg-print-area * {
            visibility: visible !important;
          }
          .rcg-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
          }
          .no-print {
            display: none !important;
          }
          .rcg-sheet {
            page-break-after: always !important;
            break-after: page !important;
            box-shadow: none !important;
          }
          .rcg-sheet:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          @page {
            size: A4 ${printFit === "portrait_a4" ? "portrait" : "landscape"};
            margin: 8mm;
          }
        }
      `}</style>

      {/* BLUE CONTROL BANNER */}
      <div className="no-print bg-gradient-to-r from-[#09122c] via-[#0c1a42] to-[#11235a] text-white p-5 sm:p-6 rounded-[28px] border border-blue-400/30 shadow-xl space-y-4">
        <div>
          <span className="inline-block text-[10px] font-black uppercase tracking-widest text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-lg border border-amber-300/30">
            Report Card Generator
          </span>
          <h2 className="text-xl sm:text-2xl font-black mt-1.5 tracking-tight">
            {schoolName} — {LEVEL_TITLES[selectedLevel]} (
            {levelsConfig[selectedLevel]?.language || "English"})
          </h2>
          <p className="text-xs sm:text-sm text-blue-200/90 mt-1">
            Showing <strong className="text-amber-300">{activePeriodLabel}</strong>
            {selectedPeriod !== "end_of_year" ? (
              <>
                {" "}
                for <strong className="text-amber-300">{selectedTerm}</strong>
              </>
            ) : null}{" "}
            ({midtermsCount} midterm(s) configured in {LEVEL_TITLES[selectedLevel]}) in{" "}
            <strong className="text-amber-300">
              {levelsConfig[selectedLevel]?.language || "English"}
            </strong>
            . • Print fit: <strong className="text-amber-300">{printFitLabel}</strong>
          </p>
        </div>

        {/* ROW 1: PRINT FIT + PRINT BUTTON */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Print Fit"
            value={printFit}
            onChange={(e) => setPrintFit(e.target.value as PrintFitMode)}
            className="h-9 px-3.5 rounded-xl bg-[#070e22] border border-blue-400/30 text-xs font-black text-white outline-none cursor-pointer"
          >
            <option value="auto_landscape" className="bg-slate-900 text-white">
              Auto Fit (landscape)
            </option>
            <option value="landscape_a4" className="bg-slate-900 text-white">
              A4 Landscape
            </option>
            <option value="portrait_a4" className="bg-slate-900 text-white">
              A4 Portrait
            </option>
          </select>

          <button
            type="button"
            onClick={handlePrint}
            className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer transition shadow"
          >
            Print / Save PDF
          </button>
        </div>

        {/* ROW 2: COMPACT SELECTORS */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            aria-label="Level"
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value as LevelKey)}
            className="h-8 px-2.5 rounded-lg bg-[#070e22] border border-blue-400/30 text-[11px] font-bold text-white outline-none cursor-pointer shrink-0"
          >
            {enabledLevels.map((lvl) => (
              <option key={lvl} value={lvl} className="bg-slate-900 text-white">
                {LEVEL_TITLES[lvl]}
              </option>
            ))}
          </select>

          <select
            aria-label="Class"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#070e22] border border-blue-400/30 text-[11px] font-bold text-white outline-none cursor-pointer shrink-0 max-w-[165px] truncate"
          >
            {classesInLevel.map((cls) => (
              <option key={cls.id} value={cls.name} className="bg-slate-900 text-white">
                {cls.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Learner Filter"
            value={selectedStudentFilter}
            onChange={(e) => setSelectedStudentFilter(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-[#070e22] border border-blue-400/30 text-[11px] font-bold text-white outline-none cursor-pointer shrink-0 max-w-[130px] truncate"
          >
            <option value="ALL" className="bg-slate-900 text-white">
              All ({rosterInClass.length})
            </option>
            {rosterInClass.map((st) => (
              <option key={st.id} value={st.id} className="bg-slate-900 text-white">
                {st.fullName}
              </option>
            ))}
          </select>

          <select
            aria-label="Term"
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value as TermOption)}
            className="h-8 px-2.5 rounded-lg bg-[#070e22] border border-blue-400/30 text-[11px] font-bold text-white outline-none cursor-pointer shrink-0"
          >
            {ALL_TERMS.map((t) => (
              <option key={t} value={t} className="bg-slate-900 text-white">
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Period"
            value={selectedPeriod === "end_of_year" ? "end_of_term" : selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as GeneratorPeriodOption)}
            className="h-8 px-2.5 rounded-lg bg-[#070e22] border border-white/80 text-[11px] font-extrabold text-white outline-none cursor-pointer shrink-0"
          >
            {periodOptions.map((p) => (
              <option key={p.key} value={p.key} className="bg-slate-900 text-white">
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSelectedPeriod("end_of_year")}
            className={`h-8 px-3 rounded-lg text-[11px] font-extrabold cursor-pointer transition border shrink-0 ${
              selectedPeriod === "end_of_year"
                ? "bg-amber-400 text-slate-950 border-amber-200"
                : "bg-[#1a1025] hover:bg-[#271738] text-rose-200 border-rose-400/30"
            }`}
          >
            End of Year
          </button>
        </div>
      </div>

      {/* REPORT CARDS OUTPUT */}
      <div className="rcg-print-area space-y-6">
        {displayStudents.length === 0 ? (
          <div className="no-print bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-600">
            No learners found for <strong>{selectedClass || "this class"}</strong>.
          </div>
        ) : (
          displayStudents.map((student) => {
            const baseCard: FormedReportCardEntry | undefined =
              savedFormedMap.get(student.id) ||
              (selectedPeriod === "end_of_year"
                ? liveAnnualCardsMap.get(student.id)
                : selectedPeriod === "end_of_term"
                ? liveEndOfTermCardsMap.get(student.id)
                : liveMidtermCardsMap.get(student.id));

            if (!baseCard) {
              const fallbackExtra = otherRecords.find(
                (r) =>
                  String(r.studentId ?? r.learnerId ?? "") === student.id ||
                  normalizeKey(r.studentName ?? r.learnerName) === normalizeKey(student.fullName)
              );

              return (
                <div
                  key={student.id}
                  className="rcg-sheet bg-white text-slate-950 border border-slate-300 rounded-2xl p-5 shadow-sm space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-slate-950">{student.fullName}</div>
                      <div className="text-xs text-slate-600">
                        {selectedClass} • {activePeriodLabel} •{" "}
                        {selectedPeriod === "end_of_year" ? "All Terms" : selectedTerm} •{" "}
                        {academicYear}
                      </div>
                    </div>
                    {onNavigateFormationRoom && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateFormationRoom(
                            selectedPeriod === "end_of_year"
                              ? "end_of_year"
                              : selectedPeriod === "end_of_term"
                              ? "end_of_term"
                              : "midterm"
                          )
                        }
                        className="no-print px-3 py-1.5 rounded-lg bg-blue-950 text-amber-300 text-xs font-black cursor-pointer"
                      >
                        Open {activePeriodLabel} Formation
                      </button>
                    )}
                  </div>
                  {fallbackExtra ? (
                    <pre className="text-[11px] bg-slate-50 p-3 rounded-xl overflow-x-auto border border-slate-200">
                      {JSON.stringify(fallbackExtra, null, 2)}
                    </pre>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No marks or formed cards found for {activePeriodLabel} in this selection.
                    </p>
                  )}
                </div>
              );
            }

            const recomputedSubjects = baseCard.allSubjects.map((s) => {
              const cfgSub =
                settingsSubjectsById.byId.get(String(s.subjectId)) ||
                settingsSubjectsById.byName.get(normalizeKey(s.subjectName));
              const maxTests = cfgSub ? Number(cfgSub.testsMax ?? 0) || 0 : s.maxTests;
              const maxMidterm = cfgSub ? Number(cfgSub.midtermsMax ?? 0) || 0 : s.maxMidterm;
              const maxExam = cfgSub ? Number(cfgSub.examsMax ?? 0) || 0 : s.maxExam;

              let maxTotal = s.maxTotal;
              if (baseCard.reportType === "midterm") {
                maxTotal = cfgSub
                  ? computeMidtermSubjectMax(cfgSub, rules.showTestsColumn, rules.showMidtermsColumn)
                  : computeMidtermSubjectMax(
                      {
                        id: s.subjectId,
                        level: selectedLevel,
                        classStream: selectedClass,
                        name: s.subjectName,
                        testsMax: maxTests,
                        midtermsMax: maxMidterm,
                        examsMax: maxExam,
                      },
                      rules.showTestsColumn,
                      rules.showMidtermsColumn
                    );
              } else if (
                baseCard.reportType === "end_of_term" ||
                baseCard.reportType === "end_of_year"
              ) {
                if (cfgSub) maxTotal = round1(maxMidterm + maxExam);
              }

              const slotScores: Record<1 | 2 | 3, number | null> = s.slotScores || {
                1: null,
                2: null,
                3: null,
              };
              const termMidScores: Record<TermOption, number | null> = s.termMidScores || {
                "Term 1": null,
                "Term 2": null,
                "Term 3": null,
              };

              const pct =
                s.earnedTotal !== null && maxTotal > 0
                  ? Math.min(100, round1((s.earnedTotal / maxTotal) * 100))
                  : s.pct;
              const g = resolveDynamicGrade(pct, rules.dynamicGrades, s.remark);
              const b = resolveColorBand(pct, rules.colorBands);
              return {
                ...s,
                maxTests,
                maxMidterm,
                maxExam,
                maxTotal,
                pct,
                grade: g.grade,
                color: g.color,
                bandLabel: b.label,
                slotScores,
                termMidScores,
              };
            });

            const recomputedGrandTotal =
              baseCard.reportType === "midterm"
                ? round1(recomputedSubjects.reduce((acc, item) => acc + (item.earnedTotal ?? 0), 0))
                : baseCard.grandTotal;
            const recomputedGrandMax =
              baseCard.reportType === "midterm"
                ? round1(recomputedSubjects.reduce((acc, item) => acc + item.maxTotal, 0))
                : baseCard.grandMax;
            const recomputedOverallPct =
              baseCard.reportType === "midterm"
                ? recomputedGrandMax > 0
                  ? Math.min(100, round1((recomputedGrandTotal / recomputedGrandMax) * 100))
                  : 0
                : baseCard.overallPct;

            const overallRecomputed = resolveDynamicGrade(
              recomputedOverallPct,
              rules.dynamicGrades,
              ""
            );
            const bandRecomputed = resolveColorBand(recomputedOverallPct, rules.colorBands);
            const autoRemarkRecomputed = buildRemarkFromGrades(
              recomputedSubjects.map((s) => ({ subjectName: s.subjectName, pct: s.pct })),
              rules.dynamicGrades,
              lang,
              baseCard.reportType
            );
            const overrideVal =
              remarkOverrides[baseCard.key] !== undefined
                ? remarkOverrides[baseCard.key]
                : baseCard.customRemark || "";
            const effectiveRemarkText =
              rules.allowManualRemarkOverride && overrideVal.trim()
                ? overrideVal.trim()
                : rules.showAutoRemarks
                ? autoRemarkRecomputed
                : "";

            const card: FormedReportCardEntry = {
              ...baseCard,
              allSubjects: recomputedSubjects,
              coreSubjects: recomputedSubjects.filter((s) => !s.isCoCurricular),
              coCurricularSubjects: recomputedSubjects.filter((s) => s.isCoCurricular),
              grandTotal: recomputedGrandTotal,
              grandMax: recomputedGrandMax,
              overallPct: recomputedOverallPct,
              overallGrade: overallRecomputed.grade,
              overallColor: overallRecomputed.color,
              overallBandLabel: bandRecomputed.label,
              autoRemark: autoRemarkRecomputed,
              customRemark: overrideVal,
              finalRemark: effectiveRemarkText,
            };

            const accent = isPrinting && !rules.applyColorsOnPrint ? "#0f172a" : rules.accentColor;
            const rankFormatted = formatRankText(card.rank, rules.rankDisplayStyle);
            const isMidtermCard = card.reportType === "midterm";
            const isEot = card.reportType === "end_of_term";
            const isAnnual = card.reportType === "end_of_year";
            const eotBySubId = new Map<string, EndOfTermSubjectFormedDetail>(
              (card.eotDetails || []).map((d) => [d.subjectId, d])
            );
            const annualBySubId = new Map<string, AnnualSubjectFormedDetail>(
              (card.annualDetails || []).map((d) => [d.subjectId, d])
            );

            const periodTitleText = isMidtermCard
              ? `MID-TERM REPORT CARD ${card.periodKey.replace("midterm_", "")}`
              : `${card.periodLabel.toUpperCase()} REPORT CARD`;

            const academicPeriodDisplay = isAnnual
              ? `ALL TERMS - ${card.academicYear}`
              : `${card.term.toUpperCase()} - ${card.academicYear}`;

            return (
              <div
                key={card.key}
                className="rcg-sheet bg-white text-slate-950 border-[3px] border-slate-900 rounded-[28px] p-2.5 max-w-[210mm] mx-auto shadow-lg"
              >
                {/* INNER FRAME */}
                <div className="border-[1.5px] border-slate-800 rounded-[22px] p-4 sm:p-5 space-y-3">
                  {/* 1. ROUNDED SCHOOL HEADER CARD */}
                  <div
                    className="rounded-2xl border-[1.5px] px-4 py-3 bg-white flex items-center gap-3.5"
                    style={{ borderColor: accent }}
                  >
                    {schoolLogo ? (
                      <img
                        src={schoolLogo}
                        alt={schoolName}
                        className="w-16 h-16 object-contain shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-[10px] font-black text-slate-400 shrink-0">
                        LOGO
                      </div>
                    )}
                    <div className="flex-1 text-center pr-4 sm:pr-12 space-y-0.5">
                      <h1
                        className="text-base sm:text-lg font-black uppercase tracking-tight leading-tight"
                        style={{ color: accent }}
                      >
                        {schoolName}
                      </h1>
                      <div>
                        <span className="inline-block px-3 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[10px] font-black uppercase tracking-wider text-slate-800">
                          {periodTitleText}
                        </span>
                      </div>
                      {schoolMotto && (
                        <p className="text-[11px] italic font-bold text-slate-800 leading-snug">
                          Motto: &ldquo;{schoolMotto}&rdquo;
                        </p>
                      )}
                      {schoolTagline && (
                        <p className="text-[10px] font-semibold text-slate-700 leading-snug">
                          {schoolTagline}
                        </p>
                      )}
                      <p className="text-[10px] font-medium text-slate-600 leading-snug">
                        {schoolAddress}
                        {schoolEmail ? `  |  Email: ${schoolEmail}` : ""}
                      </p>
                      {schoolPhone && (
                        <p className="text-[10px] font-semibold text-slate-700 leading-snug">
                          Tel: {schoolPhone}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 2. 3-COLUMN STUDENT INFO BAR */}
                  <div
                    className="grid grid-cols-1 sm:grid-cols-3 rounded-2xl border-[1.5px] bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-300 text-xs"
                    style={{ borderColor: accent }}
                  >
                    <div className="p-2.5">
                      <div className="text-[9px] font-black uppercase tracking-wide text-slate-600">
                        STUDENT:
                      </div>
                      <div className="text-xs sm:text-[13px] font-black uppercase text-slate-950 mt-0.5">
                        {card.studentName}
                      </div>
                      {rules.showSdmsCode && (
                        <div className="text-[10px] font-mono font-bold text-slate-700 mt-0.5">
                          {studentIdLabel}: {card.sdmsCode || "-"}
                        </div>
                      )}
                      {rules.showRegNumber && card.regNumber && (
                        <div className="text-[10px] font-mono text-slate-600">
                          Reg No: {card.regNumber}
                        </div>
                      )}
                    </div>

                    <div className="p-2.5">
                      {rules.showClassStream && (
                        <>
                          <div className="text-[9px] font-black uppercase tracking-wide text-slate-600">
                            CLASS LEVEL:
                          </div>
                          <div className="text-xs font-black uppercase text-slate-950 mt-0.5">
                            {card.classStream}
                          </div>
                        </>
                      )}
                      {rules.showGender && card.gender && (
                        <div className="text-[10px] font-extrabold uppercase text-slate-800 mt-0.5">
                          GENDER: {card.gender}
                        </div>
                      )}
                    </div>

                    <div className="p-2.5">
                      <div className="text-[9px] font-black uppercase tracking-wide text-slate-600">
                        ACADEMIC PERIOD:
                      </div>
                      <div className="text-xs font-black uppercase text-slate-950 mt-0.5">
                        {academicPeriodDisplay}
                      </div>
                      {rules.showConductSection && (
                        <div className="text-[10px] font-semibold text-slate-700 mt-0.5">
                          Conduct: {card.conduct || "Good"}
                        </div>
                      )}
                      {rules.showAttendanceSection && (
                        <div className="text-[10px] font-semibold text-slate-700">
                          Attendance: {card.attendancePresent ?? 0}/{card.attendanceTotal ?? 0}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 3. SUBJECT MARKS TABLE */}
                  {(
                    [
                      { title: "SUBJECTS", items: card.coreSubjects },
                      ...(card.coCurricularSubjects.length > 0
                        ? [{ title: "CO-CURRICULAR SUBJECTS", items: card.coCurricularSubjects }]
                        : []),
                    ] as const
                  ).map((group) => (
                    <div key={group.title} className="space-y-1">
                      {card.coCurricularSubjects.length > 0 && (
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                          {group.title}
                        </div>
                      )}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse border border-slate-500 text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-950 text-[9.5px] font-black uppercase">
                              <th className="px-2.5 py-2 border border-slate-500">SUBJECT</th>
                              {isAnnual && (
                                <>
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    T1
                                  </th>
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    T2
                                  </th>
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    T3
                                  </th>
                                </>
                              )}
                              {isMidtermCard &&
                                rules.showMaxMarksColumn &&
                                rules.showTestsColumn && (
                                  <th className="px-2 py-2 border border-slate-500 text-center leading-tight">
                                    MAX
                                    <br />
                                    {currentAssessmentLabels.testsLabel.toUpperCase()}
                                  </th>
                                )}
                              {isMidtermCard &&
                                rules.showMaxMarksColumn &&
                                rules.showMidtermsColumn && (
                                  <th className="px-2 py-2 border border-slate-500 text-center leading-tight">
                                    MAX
                                    <br />
                                    {currentAssessmentLabels.midtermsLabel.toUpperCase()}
                                  </th>
                                )}
                              {rules.showMaxMarksColumn && (
                                <th className="px-2 py-2 border border-slate-500 text-center leading-tight">
                                  MAX
                                  <br />
                                  TOT
                                </th>
                              )}
                              {isMidtermCard &&
                                rules.showTestsColumn &&
                                rules.gradingMode === "marks_percentage" && (
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    {currentAssessmentLabels.testsLabel.toUpperCase()}
                                  </th>
                                )}
                              {isMidtermCard &&
                                rules.showMidtermsColumn &&
                                rules.gradingMode === "marks_percentage" && (
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    {currentAssessmentLabels.midtermsLabel.toUpperCase()}
                                  </th>
                                )}
                              {isEot && rules.showMidtermsColumn && (
                                <th className="px-2 py-2 border border-slate-500 text-center">
                                  {currentAssessmentLabels.midtermsLabel.toUpperCase()} AVG
                                </th>
                              )}
                              {isEot && rules.showExamsColumn && (
                                <th className="px-2 py-2 border border-slate-500 text-center">
                                  {currentAssessmentLabels.examsLabel.toUpperCase()}
                                </th>
                              )}
                              {rules.showSubjectTotal &&
                                rules.gradingMode === "marks_percentage" && (
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    {isAnnual ? "ANNUAL AVG" : "TOTAL"}
                                  </th>
                                )}
                              {rules.showSubjectPercentage &&
                                rules.gradingMode === "marks_percentage" && (
                                  <th className="px-2 py-2 border border-slate-500 text-center">
                                    %
                                  </th>
                                )}
                              {rules.showSubjectGrade && (
                                <th className="px-2 py-2 border border-slate-500 text-center">
                                  GRADE
                                </th>
                              )}
                              {rules.showSubjectRemark && (
                                <th className="px-2 py-2 border border-slate-500">REMARK</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {group.items.map((sub) => {
                              const eotDetail = eotBySubId.get(sub.subjectId);
                              const annDetail = annualBySubId.get(sub.subjectId);
                              const cellBg =
                                useColorNow &&
                                (rules.colorGradeStyle === "cell" || rules.colorGradeStyle === "both")
                                  ? `${sub.color}16`
                                  : undefined;
                              const gradeBoxStyle =
                                useColorNow &&
                                (rules.colorGradeStyle === "badge" ||
                                  rules.colorGradeStyle === "both")
                                  ? {
                                      color: sub.color,
                                      borderColor: sub.color,
                                      backgroundColor: `${sub.color}12`,
                                    }
                                  : {
                                      color: useColorNow ? sub.color : "#b91c1c",
                                      borderColor: useColorNow ? sub.color : "#ef4444",
                                    };

                              return (
                                <tr key={sub.subjectId} style={{ backgroundColor: cellBg }}>
                                  <td className="px-2.5 py-1.5 border border-slate-500 font-black uppercase text-[11px] text-slate-950">
                                    {sub.subjectName}
                                  </td>
                                  {isAnnual && (
                                    <>
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono">
                                        {annDetail?.terms["Term 1"].combinedScore ?? "-"}
                                      </td>
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono">
                                        {annDetail?.terms["Term 2"].combinedScore ?? "-"}
                                      </td>
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono">
                                        {annDetail?.terms["Term 3"].combinedScore ?? "-"}
                                      </td>
                                    </>
                                  )}
                                  {isMidtermCard &&
                                    rules.showMaxMarksColumn &&
                                    rules.showTestsColumn && (
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold text-slate-800">
                                        {sub.maxTests}
                                      </td>
                                    )}
                                  {isMidtermCard &&
                                    rules.showMaxMarksColumn &&
                                    rules.showMidtermsColumn && (
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold text-slate-800">
                                        {sub.maxMidterm}
                                      </td>
                                    )}
                                  {rules.showMaxMarksColumn && (
                                    <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-extrabold text-slate-950">
                                      {sub.maxTotal}
                                    </td>
                                  )}
                                  {isMidtermCard &&
                                    rules.showTestsColumn &&
                                    rules.gradingMode === "marks_percentage" && (
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold text-slate-800">
                                        {sub.testsVal ?? 0}
                                      </td>
                                    )}
                                  {isMidtermCard &&
                                    rules.showMidtermsColumn &&
                                    rules.gradingMode === "marks_percentage" && (
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold text-slate-800">
                                        {sub.midtermsVal ?? 0}
                                      </td>
                                    )}
                                  {isEot && rules.showMidtermsColumn && (
                                    <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold">
                                      {eotDetail?.midtermAvgScore ?? sub.midtermsVal ?? "-"}
                                      {eotDetail ? `/${eotDetail.maxMidterm}` : ""}
                                    </td>
                                  )}
                                  {isEot && rules.showExamsColumn && (
                                    <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold">
                                      {eotDetail?.examScore ?? "-"}
                                      {eotDetail ? `/${eotDetail.maxExam}` : ""}
                                    </td>
                                  )}
                                  {rules.showSubjectTotal &&
                                    rules.gradingMode === "marks_percentage" && (
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-black text-blue-700">
                                        {sub.earnedTotal ?? 0}
                                      </td>
                                    )}
                                  {rules.showSubjectPercentage &&
                                    rules.gradingMode === "marks_percentage" && (
                                      <td className="px-2 py-1.5 border border-slate-500 text-center font-mono font-bold text-slate-800">
                                        {sub.pct !== null ? `${sub.pct}%` : "0%"}
                                      </td>
                                    )}
                                  {rules.showSubjectGrade && (
                                    <td className="px-2 py-1.5 border border-slate-500 text-center">
                                      <span
                                        className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded border-[1.5px] text-[10.5px] font-black"
                                        style={gradeBoxStyle}
                                      >
                                        {sub.grade}
                                      </span>
                                    </td>
                                  )}
                                  {rules.showSubjectRemark && (
                                    <td className="px-2 py-1.5 border border-slate-500 text-[10.5px] text-slate-700">
                                      {sub.remark || "-"}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}

                  {/* 3B. MIDTERM BREAKDOWN TABLE (PER MIDTERM SLOT & PER TERM) */}
                  {isMidtermCard && (
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-800">
                        <span>
                          MIDTERM BREAKDOWN ({card.term.toUpperCase()} — {midtermsCount}{" "}
                          MIDTERM{midtermsCount > 1 ? "S" : ""})
                        </span>
                        <span className="text-slate-600">
                          MAX PER MIDTERM FROM SETTINGS
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse border border-slate-500 text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-950 text-[9px] font-black uppercase">
                              <th className="px-2 py-1.5 border border-slate-500">SUBJECT</th>
                              <th className="px-2 py-1.5 border border-slate-500 text-center">
                                MAX
                              </th>
                              {activeMidtermSlots.map((sNum) => (
                                <th
                                  key={sNum}
                                  className="px-2 py-1.5 border border-slate-500 text-center"
                                >
                                  MID {sNum} ({card.term.replace("Term ", "T")})
                                </th>
                              ))}
                              {ALL_TERMS.map((tName) => (
                                <th
                                  key={tName}
                                  className="px-2 py-1.5 border border-slate-500 text-center"
                                >
                                  {tName.toUpperCase()} MID AVG
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {card.allSubjects.map((sub) => {
                              const slotsMap = sub.slotScores || { 1: null, 2: null, 3: null };
                              const termsMap = sub.termMidScores || {
                                "Term 1": null,
                                "Term 2": null,
                                "Term 3": null,
                              };
                              return (
                                <tr key={`mtt_${sub.subjectId}`}>
                                  <td className="px-2 py-1 border border-slate-500 font-extrabold uppercase text-[10.5px] text-slate-950">
                                    {sub.subjectName}
                                  </td>
                                  <td className="px-2 py-1 border border-slate-500 text-center font-mono font-bold text-slate-800">
                                    {sub.maxTotal}
                                  </td>
                                  {activeMidtermSlots.map((sNum) => {
                                    const val = slotsMap[sNum];
                                    return (
                                      <td
                                        key={sNum}
                                        className="px-2 py-1 border border-slate-500 text-center font-mono font-bold text-slate-900"
                                      >
                                        {val !== null && val !== undefined ? val : "-"}
                                      </td>
                                    );
                                  })}
                                  {ALL_TERMS.map((tName) => {
                                    const tVal = termsMap[tName];
                                    const isCurTerm = tName === card.term;
                                    return (
                                      <td
                                        key={tName}
                                        className={`px-2 py-1 border border-slate-500 text-center font-mono ${
                                          isCurTerm
                                            ? "font-black text-blue-800 bg-blue-50/50"
                                            : "font-semibold text-slate-700"
                                        }`}
                                      >
                                        {tVal !== null && tVal !== undefined ? tVal : "-"}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* 4. 3-CELL SUMMARY BAR */}
                  <div className="grid grid-cols-3 border border-slate-500 bg-slate-50/60 divide-x divide-slate-500 text-center">
                    <div className="p-2">
                      {rules.showGrandTotal && rules.gradingMode === "marks_percentage" ? (
                        <>
                          <div className="text-[9.5px] font-black uppercase tracking-wide text-slate-800">
                            TOTAL SCORE:
                          </div>
                          <div className="text-xs font-black font-mono mt-0.5">
                            <span className="text-blue-700">{card.grandTotal}</span>
                            <span className="text-slate-700"> / {card.grandMax}</span>
                          </div>
                        </>
                      ) : rules.showClassAverageOverall ? (
                        <>
                          <div className="text-[9.5px] font-black uppercase tracking-wide text-slate-800">
                            CLASS AVG:
                          </div>
                          <div className="text-xs font-black font-mono text-slate-900 mt-0.5">
                            {card.classAvgPct}%
                          </div>
                        </>
                      ) : (
                        <div className="text-[10px] font-bold text-slate-400 py-1">-</div>
                      )}
                    </div>

                    <div className="p-2">
                      {rules.showOverallPercentage && rules.gradingMode === "marks_percentage" ? (
                        <>
                          <div className="text-[9.5px] font-black uppercase tracking-wide text-slate-800">
                            PERCENTAGE:
                          </div>
                          <div className="text-xs font-black font-mono text-blue-700 mt-0.5">
                            {card.overallPct}%
                          </div>
                        </>
                      ) : rules.showClassAverageOverall ? (
                        <>
                          <div className="text-[9.5px] font-black uppercase tracking-wide text-slate-800">
                            CLASS AVG:
                          </div>
                          <div className="text-xs font-black font-mono text-slate-900 mt-0.5">
                            {card.classAvgPct}%
                          </div>
                        </>
                      ) : (
                        <div className="text-[10px] font-bold text-slate-400 py-1">-</div>
                      )}
                    </div>

                    <div className="p-2">
                      {rules.rankMode === "rank_numbers" ? (
                        (rules.showRank || rules.showClassSize) && (
                          <>
                            <div className="text-[9.5px] font-black uppercase tracking-wide text-slate-800">
                              POSITION:
                            </div>
                            <div className="text-xs font-black uppercase text-emerald-700 mt-0.5">
                              {rules.showRank ? rankFormatted.toUpperCase() : ""}
                              {rules.showRank && rules.showClassSize ? " OUT OF " : ""}
                              {rules.showClassSize ? card.classSize : ""}
                            </div>
                          </>
                        )
                      ) : (
                        <>
                          <div className="text-[9.5px] font-black uppercase tracking-wide text-slate-800">
                            BAND:
                          </div>
                          <div
                            className="text-xs font-black uppercase mt-0.5"
                            style={{ color: useColorNow ? card.overallColor : "#0f172a" }}
                          >
                            {card.overallBandLabel}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 5. OVERALL GRADE PILL */}
                  {rules.showOverallGrade && (
                    <div className="pt-0.5">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border-[1.5px] border-slate-500 bg-white text-[10px] font-black uppercase tracking-wide text-slate-900">
                        <span>OVERALL GRADE:</span>
                        <span
                          className="text-xs font-black"
                          style={{ color: useColorNow ? card.overallColor : "#b91c1c" }}
                        >
                          {card.overallGrade}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* 6. HOW GRADES ARE CALCULATED + SCALE CARDS */}
                  <div className="rounded-xl border-[1.5px] border-slate-600 p-3 bg-white space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wide text-slate-950">
                      HOW GRADES ARE CALCULATED:
                    </div>
                    <p className="text-[10px] text-slate-700 leading-snug">
                      Each subject score is converted to percentage: (Earned Marks ÷ Max Marks) ×
                      100. Overall % = (Total Earned ÷ Total Max) × 100. Grades follow the scale
                      below:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-0.5">
                      {orderedScaleGrades.map((g) => (
                        <div
                          key={g.id}
                          className="rounded-lg border-[1.5px] border-slate-600 py-1.5 px-2 text-center bg-white"
                        >
                          <div
                            className="text-xs font-black leading-none"
                            style={{ color: useColorNow ? g.color : "#0f172a" }}
                          >
                            {g.label}
                          </div>
                          <div className="text-[9.5px] font-bold font-mono text-slate-700 mt-1">
                            {g.maxPct >= 100
                              ? `${g.minPct}%+`
                              : `${g.minPct}-${g.maxPct}%`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 7. ENLARGING CLASS TEACHER'S COMMENTS & GENERAL OBSERVATIONS */}
                  <div className="space-y-1.5 pt-0.5">
                    <div className="text-[10px] font-black uppercase tracking-wide text-slate-950">
                      CLASS TEACHER&apos;S COMMENTS &amp; GENERAL OBSERVATIONS:
                    </div>
                    {rules.allowManualRemarkOverride && !isPrinting ? (
                      <textarea
                        rows={Math.max(
                          2,
                          Math.ceil((card.finalRemark || "").length / 68) + 1
                        )}
                        value={overrideVal}
                        onChange={(e) =>
                          setRemarkOverrides((prev) => ({
                            ...prev,
                            [baseCard.key]: e.target.value,
                          }))
                        }
                        placeholder={card.autoRemark || "Write teacher comments..."}
                        className="w-full rounded-xl border-[1.5px] border-slate-600 px-3 py-2 text-[11px] italic font-medium text-slate-900 bg-white leading-relaxed focus:border-blue-700 outline-none resize-y"
                      />
                    ) : (
                      <div className="rounded-xl border-[1.5px] border-slate-600 px-3 py-2 text-[11px] italic font-medium text-slate-900 bg-white leading-relaxed whitespace-pre-wrap break-words min-h-[38px]">
                        {card.finalRemark ? `"${card.finalRemark}"` : "-"}
                      </div>
                    )}
                  </div>

                  {/* 8. DATE OF ISSUE + DASHED SIGNATORIES & STAMP */}
                  <div className="text-[10px] font-black uppercase tracking-wide text-slate-950 pt-0.5">
                    DATE OF ISSUE: {formatIssueDate()}
                  </div>

                  <div className="relative pt-2.5 border-t border-dashed border-slate-400 grid grid-cols-3 gap-3 items-end text-[10px]">
                    <div>
                      {(rules.showClassTeacherName || rules.showClassTeacherSignature) && (
                        <>
                          <div className="font-black uppercase text-slate-900">
                            CLASS TEACHER:
                          </div>
                          <div className="h-9 flex items-end">
                            {rules.showClassTeacherSignature && effectiveClassTeacherSig ? (
                              <img
                                src={effectiveClassTeacherSig}
                                alt="Class Teacher Signature"
                                className="max-h-8 object-contain"
                              />
                            ) : (
                              <span className="w-24 border-b border-slate-800 inline-block mb-1" />
                            )}
                          </div>
                          <div className="font-black uppercase text-slate-950">
                            {rules.showClassTeacherName ? classTeacherName : ""}
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      {(rules.showDosName || rules.showDosSignature) && (
                        <>
                          <div className="font-black uppercase text-slate-900">
                            DIRECTOR OF STUDIES (DOS):
                          </div>
                          <div className="h-9 flex items-end">
                            {rules.showDosSignature && effectiveDosSig ? (
                              <img
                                src={effectiveDosSig}
                                alt="DOS Signature"
                                className="max-h-8 object-contain"
                              />
                            ) : (
                              <span className="w-24 border-b border-slate-800 inline-block mb-1" />
                            )}
                          </div>
                          <div className="font-black uppercase text-slate-950">
                            {rules.showDosName ? dosName : ""}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="relative pr-14 sm:pr-16">
                      {(rules.showHeadTeacherName || rules.showHeadTeacherSignature) && (
                        <>
                          <div className="font-black uppercase text-slate-900">
                            HEADTEACHER:
                          </div>
                          <div className="h-9 flex items-end">
                            {rules.showHeadTeacherSignature && effectiveHeadTeacherSig ? (
                              <img
                                src={effectiveHeadTeacherSig}
                                alt="Headteacher Signature"
                                className="max-h-8 object-contain"
                              />
                            ) : (
                              <span className="w-24 border-b border-slate-800 inline-block mb-1" />
                            )}
                          </div>
                          <div className="font-black uppercase text-slate-950">
                            {rules.showHeadTeacherName ? headTeacherName : ""}
                          </div>
                        </>
                      )}

                      {rules.showStamp && schoolStamp && (
                        <img
                          src={schoolStamp}
                          alt="Official Stamp"
                          className="w-16 h-16 sm:w-20 sm:h-20 object-contain opacity-85 pointer-events-none absolute -bottom-1 right-0"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}