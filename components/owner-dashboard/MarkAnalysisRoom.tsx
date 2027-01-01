"use client";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "next/navigation";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";

type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";
type MainMode = "analytics" | "daily";
type TabKey =
  | "overview"
  | "levels"
  | "matrix"
  | "teachers"
  | "classes"
  | "students"
  | "subjects";
type RiskFilter = "all" | "critical" | "watch" | "on_track" | "missing";
type GradeBandKey = "80+" | "70-79" | "60-69" | "50-59" | "0-49" | "abs";

interface CellScore {
  value: number | null;
  absent?: boolean;
}
interface MarkRecord {
  id?: string;
  studentId: string;
  subjectId: string;
  subjectName: string;
  classStream: string;
  level?: LevelKey | string;
  term?: string;
  academicYear?: string;
  slots?: Record<string, CellScore>;
  tests?: number;
  midterms?: number;
  exams?: number;
  score?: number;
  updatedAt?: string;
}
interface DailyAssessmentColumn {
  id: string;
  date: string;
  title: string;
  maxMarks: number;
}
interface DailyMarksSheetRecord {
  id?: string;
  schoolId?: string;
  teacherId?: string;
  level?: LevelKey | string;
  classStream: string;
  subjectId?: string;
  subjectName: string;
  term?: string;
  academicYear?: string;
  columns?: DailyAssessmentColumn[];
  scores?: Record<string, Record<string, CellScore>>;
  updatedAt?: string;
}
interface EnrichedDailySheet extends DailyMarksSheetRecord {
  sheetUid: string;
  teacherName: string;
  levelKey: LevelKey;
}
interface FlattenedDailyEntry {
  key: string;
  sheetId: string;
  date: string;
  term: string;
  classStream: string;
  subjectName: string;
  teacherName: string;
  assessmentId: string;
  assessmentName: string;
  maxMarks: number;
  studentId: string;
  studentName: string;
  status: "scored" | "absent" | "missing";
  score: number | null;
  pct: number | null;
}
interface StudentRecord {
  id: string;
  fullName: string;
  classStream: string;
  level?: LevelKey | string;
  gender?: string;
  regNumber?: string;
}
interface SubjectRecord {
  id: string;
  name: string;
  classStream?: string;
  level?: LevelKey | string;
  maxMarks?: number;
  testMax?: number;
  midtermMax?: number;
  examMax?: number;
}
interface ClassRecord {
  id: string;
  name: string;
  level?: LevelKey | string;
}
interface AllocationRecord {
  id?: string;
  teacherId?: string;
  teacherName?: string;
  level?: string;
  classStream?: string;
  subjectName?: string;
}
interface StaffRecord {
  id?: string;
  name?: string;
  fullName?: string;
  role?: string;
}
interface SlotDiagnostic {
  slotKey: string;
  label: string;
  avgPct: number;
  entered: number;
  absent: number;
  missing: number;
  deltaFromPrev: number | null;
}
interface TeacherDiagnostic {
  key: string;
  teacherName: string;
  allocationsCount: number;
  classes: string[];
  subjects: string[];
  expectedCells: number;
  enteredCells: number;
  absentCells: number;
  missingCells: number;
  completionPct: number;
  avgPct: number;
  passRatePct: number;
  trendDelta: number | null;
  trendLabel: "Improving" | "Declining" | "Steady" | "No Trend";
  problemArea: string;
  severity: "critical" | "watch" | "on_track" | "missing";
}
interface ClassDiagnostic {
  className: string;
  level: LevelKey;
  studentCount: number;
  avgPct: number;
  passRatePct: number;
  completionPct: number;
  absentCount: number;
  missingCount: number;
  atRiskStudents: number;
  trendDelta: number | null;
  trendLabel: "Improving" | "Declining" | "Steady" | "No Trend";
  weakestSubject: string;
  weakestSubjectPct: number;
  problemSummary: string;
  severity: "critical" | "watch" | "on_track" | "missing";
}
interface StudentDiagnostic {
  studentId: string;
  fullName: string;
  classStream: string;
  level: LevelKey;
  gender: string;
  subjectsTracked: number;
  avgPct: number;
  absentCount: number;
  missingCount: number;
  trendDelta: number | null;
  trendLabel: "Improving" | "Declining" | "Steady" | "No Trend";
  strongestSubject: string;
  weakestSubject: string;
  weakestPct: number;
  rootCauseExplanation: string;
  dailyContextNote: string;
  status: "critical" | "watch" | "on_track" | "missing";
  subjectBreakdown: {
    subjectName: string;
    pct: number | null;
    absentSlots: number;
    missingSlots: number;
    assessments: {
      key: string;
      label: string;
      display: string;
      pct: number | null;
    }[];
  }[];
}
interface SubjectDiagnostic {
  key: string;
  subjectName: string;
  classStream: string;
  level: LevelKey;
  teacherName: string;
  avgPct: number;
  passRatePct: number;
  completionPct: number;
  absentCount: number;
  missingCount: number;
  trendDelta: number | null;
  trendLabel: "Improving" | "Declining" | "Steady" | "No Trend";
  slotDiagnostics: SlotDiagnostic[];
  bottleneck: string;
}
interface DailySheetTableRow {
  idx: number;
  stuId: string;
  name: string;
  earned: number;
  possible: number;
  pct: number;
  absCount: number;
  cells: {
    colId: string;
    label: string;
    isAbs: boolean;
    pct: number | null;
  }[];
}
interface DailySheetTableModel {
  cols: DailyAssessmentColumn[];
  visibleCols: DailyAssessmentColumn[];
  rows: DailySheetTableRow[];
}
interface CohortStudentEntry {
  studentId: string;
  studentName: string;
  pct: number | null;
  isAbsent: boolean;
  slotsSummary: string;
}
interface MatrixSubjectRow {
  subjectKey: string;
  subjectName: string;
  teacherName: string;
  avgPct: number;
  counts: Record<GradeBandKey, number>;
  buckets: Record<GradeBandKey, CohortStudentEntry[]>;
}
interface ActiveCohortSelection {
  subjectName: string;
  teacherName: string;
  band: GradeBandKey;
  students: CohortStudentEntry[];
}

const LEVEL_LABELS: Record<LevelKey, string> = {
  nursery: "Nursery Level",
  primary: "Primary Level",
  oLevel: "Secondary (O-Level)",
  aLevel: "Secondary (A-Level)",
};
const LEVEL_CARD_STYLES: Record<LevelKey, string> = {
  nursery: "from-pink-500 via-rose-500 to-fuchsia-600 border-pink-300",
  primary: "from-blue-600 via-indigo-600 to-violet-700 border-indigo-300",
  oLevel: "from-emerald-600 via-teal-600 to-cyan-700 border-emerald-300",
  aLevel: "from-amber-500 via-orange-500 to-red-600 border-amber-300",
};
const SLOT_LABELS: Record<string, string> = {
  test_1: "Test 1",
  test_2: "Test 2",
  test_3: "Test 3",
  midterm_1: "Midterm 1",
  midterm_2: "Midterm 2",
  midterm_3: "Midterm 3",
  exam: "End of Term Exam",
};
const GRADE_BAND_META: {
  key: GradeBandKey;
  label: string;
  barClass: string;
  pillClass: string;
}[] = [
  {
    key: "80+",
    label: "80+",
    barClass: "bg-emerald-500",
    pillClass: "bg-emerald-50 text-emerald-900 border-emerald-300",
  },
  {
    key: "70-79",
    label: "70-79",
    barClass: "bg-blue-500",
    pillClass: "bg-blue-50 text-blue-900 border-blue-300",
  },
  {
    key: "60-69",
    label: "60-69",
    barClass: "bg-indigo-400",
    pillClass: "bg-indigo-50 text-indigo-900 border-indigo-300",
  },
  {
    key: "50-59",
    label: "50-59",
    barClass: "bg-amber-500",
    pillClass: "bg-amber-50 text-amber-900 border-amber-300",
  },
  {
    key: "0-49",
    label: "0-49",
    barClass: "bg-rose-500",
    pillClass: "bg-rose-50 text-rose-900 border-rose-300",
  },
  {
    key: "abs",
    label: "ABS",
    barClass: "bg-slate-500",
    pillClass: "bg-slate-100 text-slate-800 border-slate-300",
  },
];

function classifyGradeBand(pct: number): Exclude<GradeBandKey, "abs"> {
  if (pct >= 80) return "80+";
  if (pct >= 70) return "70-79";
  if (pct >= 60) return "60-69";
  if (pct >= 50) return "50-59";
  return "0-49";
}
function formatSlugTitle(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
function norm(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}
function parseLevel(raw: unknown, className = ""): LevelKey {
  const s = `${String(raw ?? "")} ${className}`.toLowerCase();
  if (
    s.includes("nursery") ||
    s.includes("baby") ||
    s.includes("middle") ||
    s.includes("top")
  ) {
    return "nursery";
  }
  if (
    s.includes("a-level") ||
    s.includes("alevel") ||
    s.includes("s5") ||
    s.includes("s6")
  ) {
    return "aLevel";
  }
  if (
    s.includes("o-level") ||
    s.includes("olevel") ||
    /\bs[1-4]\b/.test(s)
  ) {
    return "oLevel";
  }
  return "primary";
}
function getSlotMax(
  sub: SubjectRecord | undefined,
  slotKey: string,
  totalSlots: number
): number {
  const baseMax =
    sub?.maxMarks && sub.maxMarks > 0
      ? sub.maxMarks
      : (sub?.testMax || 0) + (sub?.midtermMax || 0) + (sub?.examMax || 0) ||
        100;
  if (slotKey === "exam" && sub?.examMax && sub.examMax > 0) return sub.examMax;
  if (slotKey.startsWith("test_") && sub?.testMax && sub.testMax > 0)
    return sub.testMax;
  if (slotKey.startsWith("midterm_") && sub?.midtermMax && sub.midtermMax > 0) {
    return sub.midtermMax;
  }
  return Math.max(1, baseMax / Math.max(1, totalSlots));
}
function classifySeverity(
  avgPct: number,
  completionPct: number
): "critical" | "watch" | "on_track" | "missing" {
  if (completionPct === 0) return "missing";
  if (avgPct < 50 || completionPct < 60) return "critical";
  if (avgPct < 65 || completionPct < 90) return "watch";
  return "on_track";
}
function severityBadge(status: "critical" | "watch" | "on_track" | "missing") {
  switch (status) {
    case "critical":
      return {
        label: "Critical Problem",
        classes: "bg-rose-600 text-white border-rose-800",
      };
    case "watch":
      return {
        label: "Needs Intervention",
        classes: "bg-amber-400 text-slate-950 border-amber-700",
      };
    case "missing":
      return {
        label: "Marks Pending",
        classes: "bg-slate-600 text-white border-slate-800",
      };
    default:
      return {
        label: "On Track",
        classes: "bg-emerald-600 text-white border-emerald-800",
      };
  }
}
function computeTrend(values: number[]): {
  delta: number | null;
  label: "Improving" | "Declining" | "Steady" | "No Trend";
} {
  if (values.length < 2) return { delta: null, label: "No Trend" };
  const first = values[0];
  const last = values[values.length - 1];
  const delta = Math.round((last - first) * 10) / 10;
  if (delta >= 4) return { delta, label: "Improving" };
  if (delta <= -4) return { delta, label: "Declining" };
  return { delta, label: "Steady" };
}
function matchesCustomScoreQuery(pct: number, rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q) return true;
  const rangeMatch = q.match(
    /^(\d+(?:\.\d+)?)\s*(?:-|\.\.|to)\s*(\d+(?:\.\d+)?)$/i
  );
  if (rangeMatch) {
    const lo = Number(rangeMatch[1]);
    const hi = Number(rangeMatch[2]);
    return pct >= Math.min(lo, hi) && pct <= Math.max(lo, hi);
  }
  const cmpMatch = q.match(/^(>=|<=|>|<)\s*(\d+(?:\.\d+)?)$/);
  if (cmpMatch) {
    const op = cmpMatch[1];
    const target = Number(cmpMatch[2]);
    if (op === ">=") return pct >= target;
    if (op === ">") return pct > target;
    if (op === "<=") return pct <= target;
    return pct < target;
  }
  const exact = Number(q);
  if (Number.isFinite(exact)) {
    return Math.abs(pct - exact) <= 1;
  }
  return true;
}
function TrendPill({
  delta,
  label,
}: {
  delta: number | null;
  label: "Improving" | "Declining" | "Steady" | "No Trend";
}) {
  if (delta === null || label === "No Trend") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-600 border border-slate-300">
        No Trend
      </span>
    );
  }
  if (label === "Improving") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-400">
        ↑ +{delta}% Improving
      </span>
    );
  }
  if (label === "Declining") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-900 border border-rose-400">
        ↓ {delta}% Declining
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-100 text-sky-900 border border-sky-400">
      → {delta >= 0 ? `+${delta}` : delta}% Steady
    </span>
  );
}

export default function MarkAnalysisRoom() {
  const params = useParams<{ schoolId?: string | string[] }>();
  const rawParam = Array.isArray(params?.schoolId)
    ? params?.schoolId[0]
    : params?.schoolId;
  const rawSchoolId = decodeURIComponent(String(rawParam || "ngs")).trim();
  const schoolId = rawSchoolId.toLowerCase().replace(/\s+/g, "") || "ngs";

  const [schoolName, setSchoolName] = useState<string>("New Generation School");
  const [overallAverage, setOverallAverage] = useState<string>("76.4%");
  const [bestClass, setBestClass] = useState<string>("Primary 5 A");
  const [divisionRate, setDivisionRate] = useState<string>("92.0%");
  const [hasLiveMarks, setHasLiveMarks] = useState<boolean>(false);

  const [mainMode, setMainMode] = useState<MainMode>("analytics");
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [selectedTerm, setSelectedTerm] = useState<string>("ALL");
  const [selectedLevel, setSelectedLevel] = useState<string>("ALL");
  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [selectedTeacher, setSelectedTeacher] = useState<string>("ALL");
  const [selectedAssessment, setSelectedAssessment] = useState<string>("ALL");
  const [selectedStudentFocus, setSelectedStudentFocus] =
    useState<string>("ALL");

  // Matrix state
  const [matrixClassStream, setMatrixClassStream] = useState<string>("PRIMARY P6");
  const [selectedCohort, setSelectedCohort] =
    useState<ActiveCohortSelection | null>(null);

  // Daily mark sheet puller (per lesson)
  const [selectedDailySheetId, setSelectedDailySheetId] = useState<string>("");
  const [dailySubjectFilter, setDailySubjectFilter] = useState<string>("ALL");
  const [dailyAssessmentFilter, setDailyAssessmentFilter] =
    useState<string>("ALL");

  const [riskFilter, setRiskFilter] = useState<RiskFilter>("all");
  const [studentSearch, setStudentSearch] = useState<string>("");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(
    null
  );
  const [passThreshold, setPassThreshold] = useState<number>(50);
  const [customScoreQuery, setCustomScoreQuery] = useState<string>("");

  const [classesList, setClassesList] = useState<ClassRecord[]>([]);
  const [subjectsList, setSubjectsList] = useState<SubjectRecord[]>([]);
  const [studentsList, setStudentsList] = useState<StudentRecord[]>([]);
  const [marksList, setMarksList] = useState<MarkRecord[]>([]);
  const [dailySheetsList, setDailySheetsList] = useState<
    DailyMarksSheetRecord[]
  >([]);
  const [allocationsList, setAllocationsList] = useState<AllocationRecord[]>(
    []
  );
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [midtermsCount, setMidtermsCount] = useState<number>(2);

  const loadLocalData = useCallback(() => {
    if (typeof window === "undefined" || !schoolId) return;
    const savedName = localStorage.getItem(`school_name_${schoolId}`);
    if (savedName) {
      setSchoolName(savedName);
    } else if (schoolId !== "ngs") {
      setSchoolName(formatSlugTitle(schoolId));
    }
    const savedAnalysis = localStorage.getItem(
      `school_marks_analysis_${schoolId}`
    );
    if (savedAnalysis) {
      try {
        const data = JSON.parse(savedAnalysis) as Record<string, unknown>;
        if (data.overallAverage) setOverallAverage(String(data.overallAverage));
        if (data.bestClass) setBestClass(String(data.bestClass));
        if (data.divisionRate) setDivisionRate(String(data.divisionRate));
      } catch {
        // ignore malformed cache
      }
    }
    const keys = Array.from(
      new Set(
        [schoolId, rawSchoolId, "ngs"]
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const readJson = <T,>(prefix: string, fallback: T): T => {
      for (const k of keys) {
        const raw =
          localStorage.getItem(`${prefix}_${k}`) ||
          localStorage.getItem(`${prefix}_${k.toUpperCase()}`);
        if (raw) {
          try {
            return JSON.parse(raw) as T;
          } catch {
            // ignore malformed JSON
          }
        }
      }
      return fallback;
    };
    const rawClasses = readJson<Record<string, unknown>[]>(
      "school_classes",
      []
    );
    setClassesList(
      rawClasses.map((c, i) => ({
        id: String(c.id ?? `cls_${i}`),
        name: String(c.name ?? c.className ?? ""),
        level: parseLevel(c.level, String(c.name ?? "")),
      }))
    );
    const rawSubjects = readJson<Record<string, unknown>[]>(
      "school_subjects",
      []
    );
    setSubjectsList(
      rawSubjects.map((s, i) => ({
        id: String(s.id ?? s.subjectId ?? `sub_${i}`),
        name: String(s.name ?? s.subjectName ?? `Subject ${i + 1}`),
        classStream: String(s.classStream ?? s.className ?? ""),
        level: parseLevel(s.level, String(s.classStream ?? "")),
        maxMarks: Number(s.maxMarks ?? s.totalMax ?? 100) || 100,
        testMax: s.testMax ? Number(s.testMax) : undefined,
        midtermMax: s.midtermMax ? Number(s.midtermMax) : undefined,
        examMax: s.examMax ? Number(s.examMax) : undefined,
      }))
    );
    const rawStudents = readJson<Record<string, unknown>[]>(
      "school_students",
      readJson<Record<string, unknown>[]>("school_learners", [])
    );
    setStudentsList(
      rawStudents.map((st, i) => ({
        id: String(st.id ?? st.studentId ?? `stu_${i}`),
        fullName: String(
          st.fullName ?? st.name ?? st.studentName ?? `Learner ${i + 1}`
        ),
        classStream: String(st.classStream ?? st.className ?? st.class ?? ""),
        level: parseLevel(st.level, String(st.classStream ?? "")),
        gender: String(st.gender ?? st.sex ?? ""),
        regNumber: String(st.regNumber ?? st.admissionNumber ?? ""),
      }))
    );
    const rawMarks = readJson<MarkRecord[]>(
      "school_marks",
      readJson<MarkRecord[]>("school_student_marks", [])
    );
    const marksArr = Array.isArray(rawMarks) ? rawMarks : [];
    setMarksList(marksArr);
    if (marksArr.length > 0) setHasLiveMarks(true);
    const rawDaily = readJson<DailyMarksSheetRecord[]>(
      "school_daily_marks",
      []
    );
    setDailySheetsList(Array.isArray(rawDaily) ? rawDaily : []);
    const rawAlloc = readJson<AllocationRecord[]>(
      "school_teacher_allocations",
      []
    );
    setAllocationsList(Array.isArray(rawAlloc) ? rawAlloc : []);
    const rawStaff = readJson<StaffRecord[]>(
      "school_staff_directory",
      readJson<StaffRecord[]>("school_staff", [])
    );
    setStaffList(Array.isArray(rawStaff) ? rawStaff : []);
    const levelsCfg = readJson<{ primary?: { midtermsCount?: number } } | null>(
      "school_levels_v2",
      null
    );
    if (levelsCfg?.primary?.midtermsCount) {
      setMidtermsCount(Number(levelsCfg.primary.midtermsCount) || 2);
    }
  }, [schoolId, rawSchoolId]);

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;
    loadLocalData();
    const sync = () => loadLocalData();
    window.addEventListener("storage", sync);
    window.addEventListener("marksUpdated", sync);
    window.addEventListener("dailyMarksUpdated", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    getDoc(doc(db, "schools", schoolId))
      .then((snap) => {
        if (!snap.exists()) return;
        const d = snap.data() as Record<string, unknown>;
        if (d?.schoolName) {
          const remoteName = String(d.schoolName);
          setSchoolName(remoteName);
          localStorage.setItem(`school_name_${schoolId}`, remoteName);
        }
        const cfg = d?.levelsConfig as
          | { primary?: { midtermsCount?: number } }
          | undefined;
        if (cfg?.primary?.midtermsCount) {
          setMidtermsCount(Number(cfg.primary.midtermsCount) || 2);
        }
      })
      .catch(() => {});
    const analysisRef = doc(
      db,
      "schools",
      schoolId,
      "analytics",
      "marksSummary"
    );
    const unsubscribe = onSnapshot(
      analysisRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const nextOverall = data.overallAverage
          ? String(data.overallAverage)
          : overallAverage;
        const nextBest = data.bestClass ? String(data.bestClass) : bestClass;
        const nextDiv = data.divisionRate
          ? String(data.divisionRate)
          : divisionRate;
        setOverallAverage(nextOverall);
        setBestClass(nextBest);
        setDivisionRate(nextDiv);
        localStorage.setItem(
          `school_marks_analysis_${schoolId}`,
          JSON.stringify({
            overallAverage: nextOverall,
            bestClass: nextBest,
            divisionRate: nextDiv,
          })
        );
      },
      () => {}
    );
    const unsubMarks = onSnapshot(
      collection(db, "schools", schoolId, "marks"),
      (snap) => {
        if (snap.empty) return;
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as MarkRecord),
        }));
        setMarksList(docs);
        setHasLiveMarks(true);
      },
      () => {}
    );
    const unsubDaily = onSnapshot(
      collection(db, "schools", schoolId, "dailyMarks"),
      (snap) => {
        if (snap.empty) return;
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as DailyMarksSheetRecord),
        }));
        setDailySheetsList(docs);
      },
      () => {}
    );
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("marksUpdated", sync);
      window.removeEventListener("dailyMarksUpdated", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
      unsubscribe();
      unsubMarks();
      unsubDaily();
    };
  }, [schoolId, loadLocalData, overallAverage, bestClass, divisionRate]);

  const availableTerms = useMemo(() => {
    const set = new Set<string>();
    marksList.forEach((m) => {
      if (m.term) set.add(String(m.term).trim());
    });
    dailySheetsList.forEach((d) => {
      if (d.term) set.add(String(d.term).trim());
    });
    return Array.from(set).sort();
  }, [marksList, dailySheetsList]);

  const activeSlotKeys = useMemo(() => {
    const count = midtermsCount === 1 || midtermsCount === 3 ? midtermsCount : 2;
    const keys: string[] = [];
    for (let i = 1; i <= count; i++) {
      keys.push(`test_${i}`, `midterm_${i}`);
    }
    keys.push("exam");
    return keys;
  }, [midtermsCount]);

  const filteredMarks = useMemo(() => {
    return marksList.filter((m) => {
      if (selectedTerm !== "ALL" && norm(m.term) !== norm(selectedTerm))
        return false;
      const lvl = parseLevel(m.level, m.classStream);
      if (selectedLevel !== "ALL" && lvl !== selectedLevel) return false;
      if (
        selectedClass !== "ALL" &&
        norm(m.classStream) !== norm(selectedClass)
      )
        return false;
      return true;
    });
  }, [marksList, selectedTerm, selectedLevel, selectedClass]);

  const subjectLookup = useMemo(() => {
    const map = new Map<string, SubjectRecord>();
    subjectsList.forEach((s) => {
      map.set(`${norm(s.classStream)}__${norm(s.name)}`, s);
      map.set(`__${norm(s.name)}`, s);
    });
    return map;
  }, [subjectsList]);

  const teacherByClassSubject = useMemo(() => {
    const map = new Map<string, string>();
    allocationsList.forEach((a) => {
      const name = String(a.teacherName || a.teacherId || "Unassigned").trim();
      map.set(`${norm(a.classStream)}__${norm(a.subjectName)}`, name);
    });
    return map;
  }, [allocationsList]);

  const staffNameById = useMemo(() => {
    const map = new Map<string, string>();
    staffList.forEach((st) => {
      const label = String(st.name || st.fullName || "").trim();
      if (st.id && label) map.set(norm(st.id), label);
    });
    return map;
  }, [staffList]);

  const studentNameById = useMemo(() => {
    const map = new Map<string, string>();
    studentsList.forEach((st) => map.set(st.id, st.fullName));
    return map;
  }, [studentsList]);

  const enrichedDailySheets = useMemo<EnrichedDailySheet[]>(() => {
    return dailySheetsList
      .map((sheet, idx) => {
        const teacherName =
          teacherByClassSubject.get(
            `${norm(sheet.classStream)}__${norm(sheet.subjectName)}`
          ) ||
          (sheet.teacherId ? staffNameById.get(norm(sheet.teacherId)) : "") ||
          "Unassigned Teacher";
        return {
          ...sheet,
          sheetUid:
            sheet.id || `${sheet.classStream}__${sheet.subjectName}__${idx}`,
          teacherName,
          levelKey: parseLevel(sheet.level, sheet.classStream),
        };
      })
      .filter((sh) => {
        if (
          selectedTerm !== "ALL" &&
          sh.term &&
          norm(sh.term) !== norm(selectedTerm)
        )
          return false;
        if (selectedLevel !== "ALL" && sh.levelKey !== selectedLevel)
          return false;
        if (
          selectedClass !== "ALL" &&
          norm(sh.classStream) !== norm(selectedClass)
        )
          return false;
        if (
          selectedTeacher !== "ALL" &&
          norm(sh.teacherName) !== norm(selectedTeacher)
        )
          return false;
        return true;
      });
  }, [
    dailySheetsList,
    teacherByClassSubject,
    staffNameById,
    selectedTerm,
    selectedLevel,
    selectedClass,
    selectedTeacher,
  ]);

  useEffect(() => {
    if (enrichedDailySheets.length === 0) {
      setSelectedDailySheetId("");
      return;
    }
    const exists = enrichedDailySheets.some(
      (s) => s.sheetUid === selectedDailySheetId
    );
    if (!exists) {
      setSelectedDailySheetId(enrichedDailySheets[0].sheetUid);
      setDailyAssessmentFilter("ALL");
    }
  }, [enrichedDailySheets, selectedDailySheetId]);

  const activeDailySheet = useMemo<EnrichedDailySheet | null>(() => {
    return (
      enrichedDailySheets.find((s) => s.sheetUid === selectedDailySheetId) ||
      null
    );
  }, [enrichedDailySheets, selectedDailySheetId]);

  const dailySheetTable = useMemo<DailySheetTableModel>(() => {
    if (!activeDailySheet) {
      return { cols: [], visibleCols: [], rows: [] };
    }
    const cols = Array.isArray(activeDailySheet.columns)
      ? activeDailySheet.columns
      : [];
    const visibleCols =
      dailyAssessmentFilter === "ALL"
        ? cols
        : cols.filter((c) => c.id === dailyAssessmentFilter);
    const scores =
      activeDailySheet.scores && typeof activeDailySheet.scores === "object"
        ? activeDailySheet.scores
        : {};
    const classStudents = studentsList
      .filter((st) => norm(st.classStream) === norm(activeDailySheet.classStream))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    const ids = Array.from(
      new Set([...classStudents.map((s) => s.id), ...Object.keys(scores)])
    );
    const rows: DailySheetTableRow[] = ids.map((stuId, idx) => {
      const name = studentNameById.get(stuId) || stuId;
      let earned = 0;
      let possible = 0;
      let absCount = 0;
      const cells = visibleCols.map((col) => {
        const maxMarks = Number(col.maxMarks) > 0 ? Number(col.maxMarks) : 100;
        const cell = scores[stuId]?.[col.id];
        if (cell?.absent) {
          absCount++;
          return {
            colId: col.id,
            label: "ABS",
            isAbs: true,
            pct: null as number | null,
          };
        }
        if (
          typeof cell?.value === "number" &&
          Number.isFinite(cell.value) &&
          cell.value > 0
        ) {
          earned += cell.value;
          possible += maxMarks;
          return {
            colId: col.id,
            label: `${cell.value}/${maxMarks}`,
            isAbs: false,
            pct: (cell.value / maxMarks) * 100,
          };
        }
        return {
          colId: col.id,
          label: "—",
          isAbs: false,
          pct: null as number | null,
        };
      });
      const pct =
        possible > 0 ? Math.round((earned / possible) * 1000) / 10 : 0;
      return {
        idx: idx + 1,
        stuId,
        name,
        earned,
        possible,
        pct,
        absCount,
        cells,
      };
    });
    return { cols, visibleCols, rows };
  }, [activeDailySheet, dailyAssessmentFilter, studentsList, studentNameById]);

  const dailyAnalytics = useMemo(() => {
    const entries: FlattenedDailyEntry[] = [];
    const byStudent = new Map<string, FlattenedDailyEntry[]>();
    enrichedDailySheets.forEach((sheet) => {
      const cols = Array.isArray(sheet.columns) ? sheet.columns : [];
      const scores =
        sheet.scores && typeof sheet.scores === "object" ? sheet.scores : {};
      const classStudents = studentsList.filter(
        (st) => norm(st.classStream) === norm(sheet.classStream)
      );
      const studentIds = Array.from(
        new Set([...classStudents.map((st) => st.id), ...Object.keys(scores)])
      );
      cols.forEach((col) => {
        const maxMarks = Number(col.maxMarks) > 0 ? Number(col.maxMarks) : 100;
        studentIds.forEach((stuId) => {
          const cell = scores[stuId]?.[col.id];
          const studentName = studentNameById.get(stuId) || stuId;
          let entry: FlattenedDailyEntry;
          if (cell?.absent) {
            entry = {
              key: `${sheet.sheetUid}__${col.id}__${stuId}`,
              sheetId: sheet.sheetUid,
              date: col.date || "—",
              term: sheet.term || "—",
              classStream: sheet.classStream || "—",
              subjectName: sheet.subjectName || "—",
              teacherName: sheet.teacherName,
              assessmentId: col.id,
              assessmentName: col.title || "Daily Assessment",
              maxMarks,
              studentId: stuId,
              studentName,
              status: "absent",
              score: null,
              pct: null,
            };
          } else if (
            typeof cell?.value === "number" &&
            Number.isFinite(cell.value) &&
            cell.value > 0
          ) {
            const pct = Math.min(100, (cell.value / maxMarks) * 100);
            entry = {
              key: `${sheet.sheetUid}__${col.id}__${stuId}`,
              sheetId: sheet.sheetUid,
              date: col.date || "—",
              term: sheet.term || "—",
              classStream: sheet.classStream || "—",
              subjectName: sheet.subjectName || "—",
              teacherName: sheet.teacherName,
              assessmentId: col.id,
              assessmentName: col.title || "Daily Assessment",
              maxMarks,
              studentId: stuId,
              studentName,
              status: "scored",
              score: cell.value,
              pct: Math.round(pct * 10) / 10,
            };
          } else {
            entry = {
              key: `${sheet.sheetUid}__${col.id}__${stuId}`,
              sheetId: sheet.sheetUid,
              date: col.date || "—",
              term: sheet.term || "—",
              classStream: sheet.classStream || "—",
              subjectName: sheet.subjectName || "—",
              teacherName: sheet.teacherName,
              assessmentId: col.id,
              assessmentName: col.title || "Daily Assessment",
              maxMarks,
              studentId: stuId,
              studentName,
              status: "missing",
              score: null,
              pct: null,
            };
          }
          entries.push(entry);
          const arr = byStudent.get(stuId) || [];
          arr.push(entry);
          byStudent.set(stuId, arr);
        });
      });
    });
    const subjects = Array.from(
      new Set(entries.map((e) => e.subjectName).filter(Boolean))
    ).sort();
    const filteredEntries = entries.filter((e) => {
      if (
        dailySubjectFilter !== "ALL" &&
        norm(e.subjectName) !== norm(dailySubjectFilter)
      )
        return false;
      return true;
    });
    return { entries: filteredEntries, subjects, byStudent };
  }, [enrichedDailySheets, studentsList, studentNameById, dailySubjectFilter]);

  const subjectDiagnostics = useMemo<SubjectDiagnostic[]>(() => {
    const groups = new Map<string, MarkRecord[]>();
    filteredMarks.forEach((m) => {
      const key = `${norm(m.classStream)}__${norm(m.subjectName)}`;
      const arr = groups.get(key) || [];
      arr.push(m);
      groups.set(key, arr);
    });
    const results: SubjectDiagnostic[] = [];
    groups.forEach((records, key) => {
      const first = records[0];
      const classStream = first.classStream || "Unknown Class";
      const subjectName = first.subjectName || "Unknown Subject";
      const level = parseLevel(first.level, classStream);
      const subMeta =
        subjectLookup.get(key) || subjectLookup.get(`__${norm(subjectName)}`);
      const teacherName =
        teacherByClassSubject.get(key) || "Unassigned Teacher";
      const rawSlots = activeSlotKeys.map((slotKey) => {
        const slotMax = getSlotMax(subMeta, slotKey, activeSlotKeys.length);
        let sumPct = 0;
        let entered = 0;
        let absent = 0;
        let missing = 0;
        records.forEach((rec) => {
          const cell = rec.slots?.[slotKey];
          if (cell?.absent) {
            absent++;
          } else if (
            typeof cell?.value === "number" &&
            Number.isFinite(cell.value) &&
            cell.value > 0
          ) {
            entered++;
            sumPct += Math.min(100, (cell.value / slotMax) * 100);
          } else {
            missing++;
          }
        });
        return {
          slotKey,
          label: SLOT_LABELS[slotKey] || slotKey,
          avgPct: entered > 0 ? Math.round((sumPct / entered) * 10) / 10 : 0,
          entered,
          absent,
          missing,
        };
      });
      const slotDiagnostics: SlotDiagnostic[] = rawSlots.map((slot, idx) => {
        let prevEnteredIdx = idx - 1;
        while (prevEnteredIdx >= 0 && rawSlots[prevEnteredIdx].entered === 0) {
          prevEnteredIdx--;
        }
        const deltaFromPrev =
          slot.entered > 0 && prevEnteredIdx >= 0
            ? Math.round((slot.avgPct - rawSlots[prevEnteredIdx].avgPct) * 10) /
              10
            : null;
        return { ...slot, deltaFromPrev };
      });
      const trend = computeTrend(
        slotDiagnostics.filter((s) => s.entered > 0).map((s) => s.avgPct)
      );
      const totalEntered = slotDiagnostics.reduce((s, x) => s + x.entered, 0);
      const totalAbsent = slotDiagnostics.reduce((s, x) => s + x.absent, 0);
      const totalMissing = slotDiagnostics.reduce((s, x) => s + x.missing, 0);
      const totalExpected = totalEntered + totalAbsent + totalMissing;
      const completionPct =
        totalExpected > 0
          ? Math.round(((totalEntered + totalAbsent) / totalExpected) * 1000) /
            10
          : 0;
      const scopedSlots =
        selectedAssessment === "ALL"
          ? slotDiagnostics.filter((s) => s.entered > 0)
          : slotDiagnostics.filter(
              (s) => s.slotKey === selectedAssessment && s.entered > 0
            );
      const scopedEntered = scopedSlots.reduce((a, x) => a + x.entered, 0);
      const avgPct =
        scopedEntered > 0
          ? Math.round(
              (scopedSlots.reduce((acc, s) => acc + s.avgPct * s.entered, 0) /
                scopedEntered) *
                10
            ) / 10
          : 0;
      let passingStudents = 0;
      let scoredStudents = 0;
      records.forEach((rec) => {
        const keysToCheck =
          selectedAssessment === "ALL" ? activeSlotKeys : [selectedAssessment];
        const pcts = keysToCheck
          .map((k) => {
            const c = rec.slots?.[k];
            if (!c || c.absent || typeof c.value !== "number" || c.value <= 0)
              return null;
            return (
              (c.value / getSlotMax(subMeta, k, activeSlotKeys.length)) * 100
            );
          })
          .filter((x): x is number => x !== null);
        if (pcts.length > 0) {
          scoredStudents++;
          const avg = pcts.reduce((a, b) => a + b, 0) / pcts.length;
          if (avg >= passThreshold) passingStudents++;
        }
      });
      const passRatePct =
        scoredStudents > 0
          ? Math.round((passingStudents / scoredStudents) * 1000) / 10
          : 0;
      const examSlot = slotDiagnostics.find((s) => s.slotKey === "exam");
      const midSlots = slotDiagnostics.filter((s) =>
        s.slotKey.startsWith("midterm_")
      );
      const avgMidPct =
        midSlots.length > 0
          ? midSlots.reduce((a, b) => a + b.avgPct, 0) / midSlots.length
          : avgPct;
      let bottleneck = "Balanced performance across assessments";
      if (totalMissing > totalExpected * 0.25) {
        bottleneck = `Incomplete entry (${totalMissing} missing cells)`;
      } else if (totalAbsent > records.length * 0.2) {
        bottleneck = `High absenteeism (${totalAbsent} ABS records)`;
      } else if (
        examSlot &&
        examSlot.entered > 0 &&
        examSlot.avgPct + 12 < avgMidPct
      ) {
        bottleneck = `Exam drop-off (${examSlot.avgPct}% End of Term Exam vs ${Math.round(avgMidPct)}% Midterms)`;
      } else if (trend.label === "Declining") {
        bottleneck = `Declining trend (${trend.delta}% from first assessment)`;
      } else if (avgPct < passThreshold) {
        bottleneck = `Below ${passThreshold}% pass benchmark (${avgPct}%)`;
      }
      results.push({
        key,
        subjectName,
        classStream,
        level,
        teacherName,
        avgPct,
        passRatePct,
        completionPct,
        absentCount: totalAbsent,
        missingCount: totalMissing,
        trendDelta: trend.delta,
        trendLabel: trend.label,
        slotDiagnostics,
        bottleneck,
      });
    });
    return results
      .filter(
        (r) =>
          selectedTeacher === "ALL" || norm(r.teacherName) === norm(selectedTeacher)
      )
      .sort((a, b) => a.avgPct - b.avgPct);
  }, [
    filteredMarks,
    activeSlotKeys,
    subjectLookup,
    teacherByClassSubject,
    passThreshold,
    selectedAssessment,
    selectedTeacher,
  ]);

  const levelDiagnostics = useMemo(() => {
    return (Object.keys(LEVEL_LABELS) as LevelKey[]).map((lvl) => {
      const subs = subjectDiagnostics.filter((s) => s.level === lvl);
      const avgPct =
        subs.length > 0
          ? Math.round(
              (subs.reduce((a, s) => a + s.avgPct, 0) / subs.length) * 10
            ) / 10
          : 0;
      const passRatePct =
        subs.length > 0
          ? Math.round(
              (subs.reduce((a, s) => a + s.passRatePct, 0) / subs.length) * 10
            ) / 10
          : 0;
      const deltas = subs
        .map((s) => s.trendDelta)
        .filter((d): d is number => d !== null);
      const trend = computeTrend(deltas.length > 0 ? [0, ...deltas] : []);
      return {
        level: lvl,
        label: LEVEL_LABELS[lvl],
        streamsCount: subs.length,
        avgPct,
        passRatePct,
        trendDelta: deltas.length > 0 ? trend.delta : null,
        trendLabel: deltas.length > 0 ? trend.label : ("No Trend" as const),
      };
    });
  }, [subjectDiagnostics]);

  const teacherDiagnostics = useMemo<TeacherDiagnostic[]>(() => {
    const map = new Map<
      string,
      { teacherName: string; allocations: AllocationRecord[] }
    >();
    allocationsList.forEach((a) => {
      const lvl = parseLevel(a.level, a.classStream);
      if (selectedLevel !== "ALL" && lvl !== selectedLevel) return;
      if (
        selectedClass !== "ALL" &&
        norm(a.classStream) !== norm(selectedClass)
      )
        return;
      const name = String(a.teacherName || a.teacherId || "Unassigned").trim();
      const key = norm(name);
      const entry = map.get(key) || { teacherName: name, allocations: [] };
      entry.allocations.push(a);
      map.set(key, entry);
    });
    if (map.size === 0 && staffList.length > 0) {
      staffList.forEach((st) => {
        const name = String(st.name || st.fullName || "").trim();
        if (!name) return;
        map.set(norm(name), { teacherName: name, allocations: [] });
      });
    }
    const rows: TeacherDiagnostic[] = [];
    map.forEach(({ teacherName, allocations }, key) => {
      const matchingSubjects = subjectDiagnostics.filter(
        (sd) => norm(sd.teacherName) === key
      );
      const classes = Array.from(
        new Set(
          allocations
            .map((a) => String(a.classStream || "").trim())
            .filter(Boolean)
        )
      );
      const subjects = Array.from(
        new Set(
          allocations
            .map((a) => String(a.subjectName || "").trim())
            .filter(Boolean)
        )
      );
      let expectedCells = 0;
      let enteredCells = 0;
      let absentCells = 0;
      let missingCells = 0;
      let weightedAvgSum = 0;
      let weightedPassSum = 0;
      let weightCount = 0;
      const deltas: number[] = [];
      matchingSubjects.forEach((sd) => {
        const sEntered = sd.slotDiagnostics.reduce((acc, x) => acc + x.entered, 0);
        const sAbsent = sd.slotDiagnostics.reduce((acc, x) => acc + x.absent, 0);
        const sMissing = sd.slotDiagnostics.reduce((acc, x) => acc + x.missing, 0);
        expectedCells += sEntered + sAbsent + sMissing;
        enteredCells += sEntered;
        absentCells += sAbsent;
        missingCells += sMissing;
        if (sEntered > 0) {
          weightedAvgSum += sd.avgPct * sEntered;
          weightedPassSum += sd.passRatePct * sEntered;
          weightCount += sEntered;
        }
        if (sd.trendDelta !== null) deltas.push(sd.trendDelta);
      });
      const completionPct =
        expectedCells > 0
          ? Math.round(((enteredCells + absentCells) / expectedCells) * 1000) / 10
          : 0;
      const avgPct =
        weightCount > 0
          ? Math.round((weightedAvgSum / weightCount) * 10) / 10
          : 0;
      const passRatePct =
        weightCount > 0
          ? Math.round((weightedPassSum / weightCount) * 10) / 10
          : 0;
      const avgDelta =
        deltas.length > 0
          ? Math.round(
              (deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10
            ) / 10
          : null;
      const trendLabel: TeacherDiagnostic["trendLabel"] =
        avgDelta === null
          ? "No Trend"
          : avgDelta >= 4
            ? "Improving"
            : avgDelta <= -4
              ? "Declining"
              : "Steady";
      const weakest = matchingSubjects[0];
      let problemArea = "All assigned subjects meeting targets";
      if (expectedCells === 0) {
        problemArea = "No marks registered yet for assigned classes/subjects";
      } else if (completionPct < 75) {
        problemArea = `Delayed marking (${missingCells} missing cells in ${weakest?.subjectName || "subjects"})`;
      } else if (avgPct < passThreshold) {
        problemArea = `Low average in (${weakest?.classStream || ""}) ${weakest?.subjectName || ""} (${weakest?.avgPct ?? 0}%)`;
      } else if (trendLabel === "Declining") {
        problemArea = `Score decline across assessments (${avgDelta}%)`;
      } else if (absentCells > enteredCells * 0.15) {
        problemArea = `High learner ABS count (${absentCells} absent records)`;
      }
      rows.push({
        key,
        teacherName,
        allocationsCount: allocations.length,
        classes,
        subjects,
        expectedCells,
        enteredCells,
        absentCells,
        missingCells,
        completionPct,
        avgPct,
        passRatePct,
        trendDelta: avgDelta,
        trendLabel,
        problemArea,
        severity: classifySeverity(avgPct, completionPct),
      });
    });
    return rows
      .filter((r) => selectedTeacher === "ALL" || r.key === norm(selectedTeacher))
      .sort((a, b) => {
        const order = { critical: 0, missing: 1, watch: 2, on_track: 3 };
        return order[a.severity] - order[b.severity] || a.avgPct - b.avgPct;
      });
  }, [
    allocationsList,
    staffList,
    subjectDiagnostics,
    selectedLevel,
    selectedClass,
    selectedTeacher,
    passThreshold,
  ]);

  const classDiagnostics = useMemo<ClassDiagnostic[]>(() => {
    const classNames = new Set<string>();
    classesList.forEach((c) => c.name && classNames.add(c.name));
    studentsList.forEach((s) => s.classStream && classNames.add(s.classStream));
    filteredMarks.forEach((m) => m.classStream && classNames.add(m.classStream));
    const rows: ClassDiagnostic[] = [];
    classNames.forEach((className) => {
      const level = parseLevel(
        classesList.find((c) => norm(c.name) === norm(className))?.level,
        className
      );
      if (selectedLevel !== "ALL" && level !== selectedLevel) return;
      if (selectedClass !== "ALL" && norm(className) !== norm(selectedClass))
        return;
      const cSubjects = subjectDiagnostics.filter(
        (s) => norm(s.classStream) === norm(className)
      );
      const cStudents = studentsList.filter(
        (s) => norm(s.classStream) === norm(className)
      );
      const entered = cSubjects.reduce(
        (acc, s) => acc + s.slotDiagnostics.reduce((a, x) => a + x.entered, 0),
        0
      );
      const absent = cSubjects.reduce(
        (acc, s) => acc + s.slotDiagnostics.reduce((a, x) => a + x.absent, 0),
        0
      );
      const missing = cSubjects.reduce(
        (acc, s) => acc + s.slotDiagnostics.reduce((a, x) => a + x.missing, 0),
        0
      );
      const expected = entered + absent + missing;
      const completionPct =
        expected > 0
          ? Math.round(((entered + absent) / expected) * 1000) / 10
          : 0;
      const avgPct =
        cSubjects.length > 0
          ? Math.round(
              (cSubjects.reduce((acc, s) => acc + s.avgPct, 0) /
                cSubjects.length) *
                10
            ) / 10
          : 0;
      const passRatePct =
        cSubjects.length > 0
          ? Math.round(
              (cSubjects.reduce((acc, s) => acc + s.passRatePct, 0) /
                cSubjects.length) *
                10
            ) / 10
          : 0;
      const deltas = cSubjects
        .map((s) => s.trendDelta)
        .filter((d): d is number => d !== null);
      const avgDelta =
        deltas.length > 0
          ? Math.round(
              (deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10
            ) / 10
          : null;
      const trendLabel: ClassDiagnostic["trendLabel"] =
        avgDelta === null
          ? "No Trend"
          : avgDelta >= 4
            ? "Improving"
            : avgDelta <= -4
              ? "Declining"
              : "Steady";
      const weakest = cSubjects[0];
      const classMarks = filteredMarks.filter(
        (m) => norm(m.classStream) === norm(className)
      );
      const studentPcts = new Map<string, number[]>();
      classMarks.forEach((m) => {
        const vals = activeSlotKeys
          .map((k) => {
            const c = m.slots?.[k];
            if (!c || c.absent || typeof c.value !== "number" || c.value <= 0)
              return null;
            const subMeta = subjectLookup.get(
              `${norm(className)}__${norm(m.subjectName)}`
            );
            return (
              (c.value / getSlotMax(subMeta, k, activeSlotKeys.length)) * 100
            );
          })
          .filter((v): v is number => v !== null);
        if (vals.length > 0) {
          const arr = studentPcts.get(m.studentId) || [];
          arr.push(vals.reduce((a, b) => a + b, 0) / vals.length);
          studentPcts.set(m.studentId, arr);
        }
      });
      let atRiskStudents = 0;
      studentPcts.forEach((arr) => {
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        if (avg < passThreshold) atRiskStudents++;
      });
      const problemSummary = weakest
        ? `${weakest.bottleneck} in ${weakest.subjectName} (${weakest.teacherName})`
        : "No mark records registered yet";
      rows.push({
        className,
        level,
        studentCount: cStudents.length,
        avgPct,
        passRatePct,
        completionPct,
        absentCount: absent,
        missingCount: missing,
        atRiskStudents,
        trendDelta: avgDelta,
        trendLabel,
        weakestSubject: weakest?.subjectName || "—",
        weakestSubjectPct: weakest?.avgPct ?? 0,
        problemSummary,
        severity: classifySeverity(avgPct, completionPct),
      });
    });
    return rows.sort((a, b) => b.avgPct - a.avgPct);
  }, [
    classesList,
    studentsList,
    filteredMarks,
    selectedLevel,
    selectedClass,
    subjectDiagnostics,
    activeSlotKeys,
    subjectLookup,
    passThreshold,
  ]);

  const studentDiagnostics = useMemo<StudentDiagnostic[]>(() => {
    const marksByStudent = new Map<string, MarkRecord[]>();
    filteredMarks.forEach((m) => {
      const arr = marksByStudent.get(m.studentId) || [];
      arr.push(m);
      marksByStudent.set(m.studentId, arr);
    });
    return studentsList
      .filter((st) => {
        if (selectedStudentFocus !== "ALL" && st.id !== selectedStudentFocus)
          return false;
        const lvl = parseLevel(st.level, st.classStream);
        if (selectedLevel !== "ALL" && lvl !== selectedLevel) return false;
        if (
          selectedClass !== "ALL" &&
          norm(st.classStream) !== norm(selectedClass)
        )
          return false;
        if (studentSearch.trim()) {
          const q = studentSearch.trim().toLowerCase();
          if (
            !st.fullName.toLowerCase().includes(q) &&
            !st.classStream.toLowerCase().includes(q) &&
            !(st.regNumber || "").toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .map((st) => {
        const recs = marksByStudent.get(st.id) || [];
        let absentCount = 0;
        let missingCount = 0;
        const slotSeries: number[] = [];
        const breakdown = recs.map((r) => {
          const subMeta = subjectLookup.get(
            `${norm(r.classStream)}__${norm(r.subjectName)}`
          );
          let absentSlots = 0;
          let missingSlots = 0;
          const pcts: number[] = [];
          const assessments = activeSlotKeys.map((k) => {
            const label = SLOT_LABELS[k] || k;
            const c = r.slots?.[k];
            if (c?.absent) {
              absentSlots++;
              absentCount++;
              return { key: k, label, display: "ABS", pct: null };
            }
            if (typeof c?.value === "number" && c.value > 0) {
              const max = getSlotMax(subMeta, k, activeSlotKeys.length);
              const pct = Math.min(100, (c.value / max) * 100);
              pcts.push(pct);
              slotSeries.push(pct);
              return {
                key: k,
                label,
                display: `${c.value}/${Math.round(max)}`,
                pct: Math.round(pct * 10) / 10,
              };
            }
            missingSlots++;
            missingCount++;
            return { key: k, label, display: "—", pct: null };
          });
          const pct =
            pcts.length > 0
              ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) /
                10
              : null;
          return {
            subjectName: r.subjectName,
            pct,
            absentSlots,
            missingSlots,
            assessments,
          };
        });
        const validSubjects = breakdown.filter(
          (b): b is typeof b & { pct: number } => b.pct !== null
        );
        const avgPct =
          validSubjects.length > 0
            ? Math.round(
                (validSubjects.reduce((a, b) => a + b.pct, 0) /
                  validSubjects.length) *
                  10
              ) / 10
            : 0;
        const sortedSubs = [...validSubjects].sort((a, b) => a.pct - b.pct);
        const weakest = sortedSubs[0];
        const strongest = sortedSubs[sortedSubs.length - 1];
        const trend = computeTrend(slotSeries);
        const dailyRows = dailyAnalytics.byStudent.get(st.id) || [];
        const dailyAbsRows = dailyRows.filter((d) => d.status === "absent");
        const dailyLowRows = dailyRows.filter(
          (d) => d.status === "scored" && (d.pct ?? 100) < passThreshold
        );
        const dailyContextNote =
          dailyRows.length > 0
            ? `Daily sheets: ${dailyRows.length} checks, ${dailyAbsRows.length} ABS${
                dailyLowRows.length > 0
                  ? `, low in ${dailyLowRows[0].assessmentName} (${dailyLowRows[0].subjectName})`
                  : ""
              }`
            : "No daily mark sheet entries recorded for this learner.";
        let rootCauseExplanation = "Consistent performance across subjects.";
        if (recs.length === 0 && dailyRows.length === 0) {
          rootCauseExplanation =
            "No term or daily marks registered yet; verify teacher allocation and entry.";
        } else if (absentCount >= 2 || dailyAbsRows.length >= 2) {
          rootCauseExplanation = `Attendance gap is driving low scores (${absentCount} term ABS, ${dailyAbsRows.length} daily ABS${
            dailyAbsRows[0] ? ` on ${dailyAbsRows[0].assessmentName}` : ""
          }).`;
        } else if (missingCount >= 3) {
          rootCauseExplanation = `Incomplete assessment record (${missingCount} missing term slots) is masking true mastery.`;
        } else if (trend.label === "Declining" && weakest) {
          rootCauseExplanation = `Declining trajectory (${trend.delta}%), sharpest in ${weakest.subjectName} (${weakest.pct}%).`;
        } else if (weakest && weakest.pct < passThreshold) {
          rootCauseExplanation = `Subject-specific gap in ${weakest.subjectName} (${weakest.pct}%) compared to ${strongest?.subjectName || "peers"}.`;
        } else if (dailyLowRows.length >= 2) {
          rootCauseExplanation = `Repeated daily-assessment gaps (${dailyLowRows
            .slice(0, 2)
            .map((d) => `${d.assessmentName} in ${d.subjectName}`)
            .join(", ")}).`;
        }
        const completion =
          recs.length * activeSlotKeys.length > 0
            ? ((recs.length * activeSlotKeys.length - missingCount) /
                (recs.length * activeSlotKeys.length)) *
              100
            : 0;
        return {
          studentId: st.id,
          fullName: st.fullName,
          classStream: st.classStream || "—",
          level: parseLevel(st.level, st.classStream),
          gender: st.gender || "—",
          subjectsTracked: recs.length,
          avgPct,
          absentCount,
          missingCount,
          trendDelta: trend.delta,
          trendLabel: trend.label,
          strongestSubject: strongest
            ? `${strongest.subjectName} (${strongest.pct}%)`
            : "—",
          weakestSubject: weakest
            ? `${weakest.subjectName} (${weakest.pct}%)`
            : "—",
          weakestPct: weakest?.pct ?? 0,
          rootCauseExplanation,
          dailyContextNote,
          status: classifySeverity(avgPct, completion),
          subjectBreakdown: breakdown,
        };
      })
      .filter((sd) => {
        if (riskFilter !== "all" && sd.status !== riskFilter) return false;
        if (customScoreQuery.trim()) {
          if (sd.avgPct === 0 && sd.status === "missing") return false;
          return matchesCustomScoreQuery(sd.avgPct, customScoreQuery);
        }
        return true;
      })
      .sort((a, b) => a.avgPct - b.avgPct);
  }, [
    studentsList,
    filteredMarks,
    selectedStudentFocus,
    selectedLevel,
    selectedClass,
    studentSearch,
    subjectLookup,
    activeSlotKeys,
    dailyAnalytics,
    passThreshold,
    riskFilter,
    customScoreQuery,
  ]);

  // Matrix stream pills & master teacher lookup
  const matrixStreamOptions = useMemo(() => {
    const defaults = [
      "PRIMARY P1",
      "PRIMARY P2",
      "PRIMARY P3",
      "PRIMARY P4",
      "PRIMARY P5",
      "PRIMARY P6",
    ];
    const fromData = [
      ...classesList.map((c) => c.name),
      ...studentsList.map((s) => s.classStream),
      ...marksList.map((m) => m.classStream),
    ]
      .map((v) => String(v || "").trim())
      .filter(Boolean);
    return Array.from(new Set([...defaults, ...fromData]));
  }, [classesList, studentsList, marksList]);

  useEffect(() => {
    if (selectedClass !== "ALL") {
      setMatrixClassStream(selectedClass);
      setSelectedCohort(null);
    }
  }, [selectedClass]);

  const classMasterTeacher = useMemo(() => {
    const target = norm(matrixClassStream);
    const allocMatch = allocationsList.find((a) => {
      const sameClass = norm(a.classStream) === target;
      const roleHint = `${a.subjectName ?? ""}`.toLowerCase();
      return (
        sameClass && (roleHint.includes("class") || roleHint.includes("master"))
      );
    });
    if (allocMatch?.teacherName) return allocMatch.teacherName;

    const staffMatch = staffList.find((st) =>
      String(st.role ?? "").toLowerCase().includes("master")
    );
    if (staffMatch?.name || staffMatch?.fullName) {
      return String(staffMatch.name || staffMatch.fullName);
    }
    return "MUPENZI Akili Bertin";
  }, [allocationsList, staffList, matrixClassStream]);

  const classPerformanceMatrix = useMemo(() => {
    const targetClass = norm(matrixClassStream);
    const slotKeysToUse =
      selectedAssessment === "ALL" ? activeSlotKeys : [selectedAssessment];

    const marksForClass = filteredMarks.filter(
      (m) => norm(m.classStream) === targetClass
    );

    const bySubject = new Map<string, MarkRecord[]>();
    marksForClass.forEach((rec) => {
      const key = norm(rec.subjectName || "Untitled Subject");
      const arr = bySubject.get(key) ?? [];
      arr.push(rec);
      bySubject.set(key, arr);
    });

    const rows: MatrixSubjectRow[] = [];
    let sumSubjectAvgs = 0;

    bySubject.forEach((records, subKey) => {
      const sample = records[0];
      const subjectName = sample.subjectName || "Untitled Subject";
      const teacherName =
        teacherByClassSubject.get(`${targetClass}__${subKey}`) ||
        "NO TEACHER ASSIGNED";
      const subMeta =
        subjectLookup.get(`${targetClass}__${subKey}`) ||
        subjectLookup.get(`__${subKey}`);

      const buckets: Record<GradeBandKey, CohortStudentEntry[]> = {
        "80+": [],
        "70-79": [],
        "60-69": [],
        "50-59": [],
        "0-49": [],
        abs: [],
      };

      let pctTotal = 0;
      let scoredCount = 0;

      records.forEach((rec) => {
        const studentName = studentNameById.get(rec.studentId) || rec.studentId;
        let absSlots = 0;
        const pcts: number[] = [];
        const slotParts: string[] = [];

        slotKeysToUse.forEach((slotKey) => {
          const cell = rec.slots?.[slotKey];
          const max = getSlotMax(subMeta, slotKey, activeSlotKeys.length);
          const label = SLOT_LABELS[slotKey] ?? slotKey;
          if (cell?.absent) {
            absSlots++;
            slotParts.push(`${label}: ABS`);
          } else if (
            typeof cell?.value === "number" &&
            Number.isFinite(cell.value) &&
            cell.value > 0
          ) {
            const p = Math.min(100, (cell.value / max) * 100);
            pcts.push(p);
            slotParts.push(`${label}: ${cell.value}/${Math.round(max)}`);
          }
        });

        const entryBase = {
          studentId: rec.studentId,
          studentName,
          slotsSummary: slotParts.join(" • ") || "No slot entries",
        };

        if (pcts.length === 0 && absSlots > 0) {
          buckets.abs.push({ ...entryBase, pct: null, isAbsent: true });
          return;
        }
        if (pcts.length === 0) return;

        const avg =
          Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10;
        pctTotal += avg;
        scoredCount++;

        const band = classifyGradeBand(avg);
        buckets[band].push({ ...entryBase, pct: avg, isAbsent: false });
      });

      (Object.keys(buckets) as GradeBandKey[]).forEach((k) => {
        buckets[k].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
      });

      const avgPct =
        scoredCount > 0 ? Math.round((pctTotal / scoredCount) * 10) / 10 : 0;
      sumSubjectAvgs += avgPct;

      rows.push({
        subjectKey: subKey,
        subjectName,
        teacherName,
        avgPct,
        counts: {
          "80+": buckets["80+"].length,
          "70-79": buckets["70-79"].length,
          "60-69": buckets["60-69"].length,
          "50-59": buckets["50-59"].length,
          "0-49": buckets["0-49"].length,
          abs: buckets.abs.length,
        },
        buckets,
      });
    });

    rows.sort((a, b) => a.avgPct - b.avgPct);
    const streamAvg =
      rows.length > 0 ? Math.round((sumSubjectAvgs / rows.length) * 10) / 10 : 0;

    return { rows, streamAvg };
  }, [
    matrixClassStream,
    selectedAssessment,
    activeSlotKeys,
    filteredMarks,
    teacherByClassSubject,
    subjectLookup,
    studentNameById,
  ]);

  const exportSelectedCohortCsv = useCallback(() => {
    if (!selectedCohort || typeof window === "undefined") return;
    const header = ["Learner", "Percentage", "Assessment Breakdown"];
    const lines = selectedCohort.students.map((st) => [
      `"${st.studentName.replace(/"/g, '""')}"`,
      st.isAbsent ? "ABS" : `${st.pct ?? 0}%`,
      `"${st.slotsSummary.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${matrixClassStream}_${selectedCohort.subjectName}_${selectedCohort.band}.csv`.replace(
      /\s+/g,
      "_"
    );
    a.click();
    URL.revokeObjectURL(url);
  }, [selectedCohort, matrixClassStream]);

  const computedKpis = useMemo(() => {
    if (!hasLiveMarks || subjectDiagnostics.length === 0) {
      return {
        overallAvgText: overallAverage,
        bestClassText: bestClass,
        divisionRateText: divisionRate,
      };
    }
    const avg =
      Math.round(
        (subjectDiagnostics.reduce((a, s) => a + s.avgPct, 0) /
          subjectDiagnostics.length) *
          10
      ) / 10;
    const topClass = classDiagnostics[0]?.className || bestClass;
    const primarySubs = subjectDiagnostics.filter((s) => s.level === "primary");
    const pass =
      primarySubs.length > 0
        ? Math.round(
            (primarySubs.reduce((a, s) => a + s.passRatePct, 0) /
              primarySubs.length) *
              10
          ) / 10
        : avg;
    return {
      overallAvgText: `${avg}%`,
      bestClassText: topClass,
      divisionRateText: `${pass}%`,
    };
  }, [
    hasLiveMarks,
    subjectDiagnostics,
    classDiagnostics,
    overallAverage,
    bestClass,
    divisionRate,
  ]);

  const summary = useMemo(() => {
    const totalMissing = subjectDiagnostics.reduce(
      (a, s) => a + s.missingCount,
      0
    );
    const totalAbsent = subjectDiagnostics.reduce(
      (a, s) => a + s.absentCount,
      0
    );
    const criticalTeachers = teacherDiagnostics.filter(
      (t) => t.severity === "critical"
    ).length;
    const criticalStudents = studentDiagnostics.filter(
      (s) => s.status === "critical"
    ).length;
    const rootCauseSubject = subjectDiagnostics[0];
    return {
      totalMissing,
      totalAbsent,
      criticalTeachers,
      criticalStudents,
      rootCauseSubject,
    };
  }, [subjectDiagnostics, teacherDiagnostics, studentDiagnostics]);

  return (
    <div className="space-y-5 animate-fadeIn text-slate-900 pb-16">
      {/* Header Banner + 2-Mode Switch */}
      <div className="print:hidden bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl border-2 border-amber-400/60 shadow-xl space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-white/10 px-3 py-1 rounded-md border border-amber-300/40">
              Mark Analysis &amp; Performance ({schoolId.toUpperCase()})
            </span>
            <h2 className="text-2xl font-black text-white mt-2">
              {schoolName} — Academic Command
            </h2>
          </div>
          <div className="flex rounded-2xl bg-slate-900 p-1 border border-slate-700">
            <button
              type="button"
              onClick={() => setMainMode("analytics")}
              className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                mainMode === "analytics"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              School Analytics
            </button>
            <button
              type="button"
              onClick={() => setMainMode("daily")}
              className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                mainMode === "daily"
                  ? "bg-cyan-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Daily Mark Sheets ({enrichedDailySheets.length})
            </button>
          </div>
        </div>
        {/* Custom Admin Score Benchmark & Free-Form Score Filter */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <label
            htmlFor="pass-threshold"
            className="flex items-center gap-1.5 bg-slate-900/90 px-3 py-1.5 rounded-xl border border-slate-700"
          >
            <span className="text-amber-300">Pass %:</span>
            <input
              id="pass-threshold"
              type="number"
              min={0}
              max={100}
              value={passThreshold}
              onChange={(e) => setPassThreshold(Number(e.target.value) || 0)}
              className="w-14 bg-transparent font-mono font-black text-white focus:outline-none"
            />
          </label>
          <label
            htmlFor="custom-score-filter"
            className="flex items-center gap-1.5 bg-slate-900/90 px-3 py-1.5 rounded-xl border border-cyan-500/60"
          >
            <span className="text-cyan-300">Score Filter:</span>
            <input
              id="custom-score-filter"
              type="text"
              value={customScoreQuery}
              onChange={(e) => setCustomScoreQuery(e.target.value)}
              placeholder="e.g. 90-100, 76, 49, >=80"
              className="w-44 bg-transparent font-mono font-bold text-white placeholder:text-slate-500 focus:outline-none"
            />
          </label>
          {[
            ["90-100", "90s"],
            ["70-89", "70–89%"],
            ["<50", "<50%"],
            ["", "Clear"],
          ].map(([val, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setCustomScoreQuery(val)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="print:hidden grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-5 rounded-3xl border-2 border-emerald-300 shadow-lg">
          <p className="text-xs font-black text-emerald-100 uppercase">
            Overall School Average
          </p>
          <p className="text-3xl font-black mt-1">
            {computedKpis.overallAvgText}
          </p>
        </div>
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-5 rounded-3xl border-2 border-blue-300 shadow-lg">
          <p className="text-xs font-black text-blue-100 uppercase">
            Best Performing Class
          </p>
          <p className="text-3xl font-black mt-1 truncate">
            {computedKpis.bestClassText}
          </p>
        </div>
        <div className="bg-gradient-to-br from-amber-500 to-orange-600 text-white p-5 rounded-3xl border-2 border-amber-300 shadow-lg">
          <p className="text-xs font-black text-amber-50 uppercase">
            Candidates Division 1 Rate
          </p>
          <p className="text-3xl font-black mt-1">
            {computedKpis.divisionRateText}
          </p>
        </div>
      </div>

      {/* Problem Diagnostic Strip */}
      <div className="print:hidden rounded-2xl bg-amber-50 border-2 border-amber-400 px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-semibold text-slate-900">
          {summary.rootCauseSubject ? (
            <>
              <strong className="text-rose-700 uppercase mr-1">
                Bottleneck:
              </strong>
              ({summary.rootCauseSubject.classStream}){" "}
              <strong>{summary.rootCauseSubject.subjectName}</strong> by{" "}
              <strong>{summary.rootCauseSubject.teacherName}</strong> —{" "}
              {summary.rootCauseSubject.bottleneck}.
            </>
          ) : (
            "Waiting for live marks records to compute diagnostics."
          )}
        </p>
        <div className="flex flex-wrap gap-2 text-xs font-black shrink-0">
          <span className="px-3 py-1 rounded-xl bg-rose-600 text-white">
            {summary.criticalTeachers} Teachers Critical
          </span>
          <span className="px-3 py-1 rounded-xl bg-orange-600 text-white">
            {summary.criticalStudents} Students At Risk
          </span>
          <span className="px-3 py-1 rounded-xl bg-slate-950 text-amber-300">
            {summary.totalMissing} Missing • {summary.totalAbsent} ABS
          </span>
        </div>
      </div>

      {/* Shared Filters */}
      <div className="print:hidden rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select
          value={selectedTerm}
          onChange={(e) => setSelectedTerm(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="ALL">Term: All Terms</option>
          {availableTerms.map((term) => (
            <option key={term} value={term}>
              {term}
            </option>
          ))}
        </select>
        <select
          value={selectedLevel}
          onChange={(e) => {
            setSelectedLevel(e.target.value);
            setSelectedClass("ALL");
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="ALL">Level: All Levels</option>
          {(Object.keys(LEVEL_LABELS) as LevelKey[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {LEVEL_LABELS[lvl]}
            </option>
          ))}
        </select>
        <select
          value={selectedClass}
          onChange={(e) => setSelectedClass(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="ALL">Class: All Classes</option>
          {classDiagnostics.map((c) => (
            <option key={c.className} value={c.className}>
              {c.className}
            </option>
          ))}
        </select>
        <select
          value={selectedTeacher}
          onChange={(e) => setSelectedTeacher(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="ALL">Teacher: All Teachers</option>
          {teacherDiagnostics.map((t) => (
            <option key={t.key} value={t.teacherName}>
              {t.teacherName}
            </option>
          ))}
        </select>
        <select
          value={selectedAssessment}
          onChange={(e) => setSelectedAssessment(e.target.value)}
          className="rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-950 px-3 py-2 text-xs font-black"
        >
          <option value="ALL">Assessment: All Slots</option>
          {activeSlotKeys.map((k) => (
            <option key={k} value={k}>
              {SLOT_LABELS[k] || k}
            </option>
          ))}
        </select>
      </div>

      {/* MODE A: SCHOOL ANALYTICS */}
      {mainMode === "analytics" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["overview", "Problem Overview"],
                ["levels", "Levels %"],
                ["matrix", "Performance Matrix"],
                ["teachers", `Teachers (${teacherDiagnostics.length})`],
                ["classes", `Classes (${classDiagnostics.length})`],
                ["students", `Students (${studentDiagnostics.length})`],
                ["subjects", `Subjects (${subjectDiagnostics.length})`],
              ] as [TabKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-4 py-2 rounded-xl text-xs font-black border cursor-pointer ${
                  activeTab === key
                    ? "bg-slate-950 text-amber-300 border-slate-950"
                    : "bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === "overview" && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-black uppercase text-rose-800">
                  Lowest-Performing Class &amp; Subject Streams
                </h3>
                {subjectDiagnostics.slice(0, 6).map((s) => {
                  const badge = severityBadge(
                    classifySeverity(s.avgPct, s.completionPct)
                  );
                  return (
                    <div
                      key={s.key}
                      className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-black">
                            ({s.classStream}) {s.subjectName}
                          </div>
                          <div className="text-xs text-slate-600">
                            Teacher: <strong>{s.teacherName}</strong> •{" "}
                            {s.bottleneck}
                          </div>
                        </div>
                        <div className="text-right space-y-1">
                          <div className="text-base font-black">{s.avgPct}%</div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full ${
                              s.avgPct < passThreshold
                                ? "bg-rose-600"
                                : s.avgPct < passThreshold + 15
                                  ? "bg-amber-500"
                                  : "bg-emerald-600"
                            }`}
                            style={{ width: `${Math.min(100, s.avgPct)}%` }}
                          />
                        </div>
                        <TrendPill delta={s.trendDelta} label={s.trendLabel} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-black uppercase text-indigo-900">
                  Teacher Submission &amp; Trend Watchlist
                </h3>
                {teacherDiagnostics.slice(0, 6).map((t) => {
                  const badge = severityBadge(t.severity);
                  return (
                    <div
                      key={t.key}
                      className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black">
                          {t.teacherName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <TrendPill delta={t.trendDelta} label={t.trendLabel} />
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-slate-600">
                        {t.problemArea}
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] font-bold text-slate-700">
                        <span>Completion: {t.completionPct}%</span>
                        <span>Avg: {t.avgPct}%</span>
                        <span>Missing: {t.missingCells}</span>
                        <span>ABS: {t.absentCells}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "levels" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {levelDiagnostics.map((lvl) => (
                <div
                  key={lvl.level}
                  className={`rounded-3xl bg-gradient-to-br ${LEVEL_CARD_STYLES[lvl.level]} text-white border-2 p-6 shadow-xl space-y-3`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-black">{lvl.label}</h3>
                    <TrendPill delta={lvl.trendDelta} label={lvl.trendLabel} />
                  </div>
                  <div className="text-4xl font-black">{lvl.avgPct}%</div>
                  <div className="flex justify-between text-xs font-bold text-white/90 border-t border-white/25 pt-2">
                    <span>Active Streams: {lvl.streamsCount}</span>
                    <span>Pass Rate: {lvl.passRatePct}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "matrix" && (
            <div className="space-y-4">
              {/* Stream Selector Bar */}
              <div className="rounded-3xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
                <div className="text-[11px] font-black uppercase tracking-wider text-indigo-950">
                  Select Class Stream to Inspect
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {matrixStreamOptions.slice(0, 12).map((stream) => {
                    const active = norm(stream) === norm(matrixClassStream);
                    return (
                      <button
                        key={stream}
                        type="button"
                        onClick={() => {
                          setMatrixClassStream(stream);
                          setSelectedCohort(null);
                        }}
                        className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs font-black uppercase border transition cursor-pointer ${
                          active
                            ? "bg-indigo-900 text-white border-indigo-950 shadow-sm"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {stream}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Matrix Header Card */}
              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Cohort Focus Stream •{" "}
                    {selectedTerm === "ALL" ? "All Terms" : selectedTerm}
                  </div>
                  <h3 className="text-xl font-black text-indigo-950 mt-0.5">
                    Class Performance Matrix — {matrixClassStream}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Class Master Teacher:{" "}
                    <strong className="text-indigo-900">
                      {classMasterTeacher}
                    </strong>{" "}
                    • Click any score band bar to inspect learners and exact
                    marks.
                  </p>
                </div>

                <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-5 py-3 text-center">
                  <div className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                    Class Stream Avg
                  </div>
                  <div className="text-3xl font-black text-indigo-950">
                    {classPerformanceMatrix.streamAvg}%
                  </div>
                </div>
              </div>

              {/* Matrix Table */}
              <div className="rounded-3xl bg-white border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="p-4">Subject / Lesson</th>
                      <th className="p-4">Teacher-in-Charge</th>
                      <th className="p-4 text-center">
                        Grade Cohort Breakdown (Click Range)
                      </th>
                      <th className="p-4 text-right">Subject Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classPerformanceMatrix.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="p-6 text-center text-xs text-slate-500"
                        >
                          No marks recorded for {matrixClassStream} under the
                          current filters.
                        </td>
                      </tr>
                    ) : (
                      classPerformanceMatrix.rows.map((row) => (
                        <tr
                          key={row.subjectKey}
                          className="border-b border-slate-100 hover:bg-slate-50/70"
                        >
                          <td className="p-4 font-black text-sm text-slate-950 uppercase">
                            {row.subjectName}
                          </td>
                          <td className="p-4 text-xs font-bold text-indigo-800 uppercase">
                            {row.teacherName}
                          </td>
                          <td className="p-4">
                            <div className="grid grid-cols-6 gap-2 items-end">
                              {GRADE_BAND_META.map((band) => {
                                const count = row.counts[band.key];
                                const isSelected =
                                  selectedCohort?.subjectName ===
                                    row.subjectName &&
                                  selectedCohort?.band === band.key;
                                return (
                                  <button
                                    key={band.key}
                                    type="button"
                                    disabled={count === 0}
                                    onClick={() =>
                                      setSelectedCohort({
                                        subjectName: row.subjectName,
                                        teacherName: row.teacherName,
                                        band: band.key,
                                        students: row.buckets[band.key],
                                      })
                                    }
                                    className={`group text-center rounded-xl p-1.5 transition cursor-pointer disabled:cursor-default disabled:opacity-45 ${
                                      isSelected
                                        ? "ring-2 ring-indigo-900 bg-indigo-50/80"
                                        : "hover:bg-slate-100"
                                    }`}
                                  >
                                    <div className="text-[11px] font-black text-slate-900 mb-1">
                                      {band.label}{" "}
                                      <span className="text-slate-600">
                                        ({count})
                                      </span>
                                    </div>
                                    <div
                                      className={`h-2.5 w-full rounded-full ${
                                        count > 0 ? band.barClass : "bg-slate-200"
                                      }`}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="p-4 text-right font-black text-base text-slate-950">
                            {row.avgPct}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Click-to-Inspect Cohort Drawer */}
              {selectedCohort && (
                <div className="rounded-3xl bg-slate-950 text-white border-2 border-amber-400/70 p-5 shadow-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400 text-slate-950">
                        Cohort Drilldown • Band{" "}
                        {selectedCohort.band.toUpperCase()}
                      </span>
                      <h4 className="text-base font-black mt-1.5">
                        {matrixClassStream} — {selectedCohort.subjectName} (
                        {selectedCohort.students.length} learners)
                      </h4>
                      <p className="text-xs text-slate-300">
                        Teacher: {selectedCohort.teacherName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={exportSelectedCohortCsv}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
                      >
                        Export CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCohort(null)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {selectedCohort.students.map((st) => (
                      <div
                        key={st.studentId}
                        className="rounded-2xl bg-slate-900 border border-slate-700 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-white">
                            {st.studentName}
                          </span>
                          <span className="text-xs font-mono font-black text-amber-300">
                            {st.isAbsent ? "ABS" : `${st.pct ?? 0}%`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono">
                          {st.slotsSummary}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "teachers" && (
            <div className="rounded-3xl bg-white border border-[#E2E8F0] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-950 text-amber-300">
                    <th className="p-3 font-black">Teacher</th>
                    <th className="p-3 font-black">Classes &amp; Subjects</th>
                    <th className="p-3 font-black">Trend</th>
                    <th className="p-3 font-black">Completion</th>
                    <th className="p-3 font-black">Avg Score</th>
                    <th className="p-3 font-black">Pass Rate</th>
                    <th className="p-3 font-black">Missing / ABS</th>
                    <th className="p-3 font-black">Diagnostic Problem</th>
                  </tr>
                </thead>
                <tbody>
                  {teacherDiagnostics.map((t) => {
                    const badge = severityBadge(t.severity);
                    return (
                      <tr
                        key={t.key}
                        className="border-b border-slate-100 align-top"
                      >
                        <td className="p-3 font-black">
                          <div>{t.teacherName}</div>
                          <span
                            className={`mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] border ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700">
                          <div>
                            <strong>Classes:</strong>{" "}
                            {t.classes.join(", ") || "—"}
                          </div>
                          <div>
                            <strong>Subjects:</strong>{" "}
                            {t.subjects.join(", ") || "—"}
                          </div>
                        </td>
                        <td className="p-3">
                          <TrendPill delta={t.trendDelta} label={t.trendLabel} />
                        </td>
                        <td className="p-3 font-mono font-bold">
                          {t.completionPct}%
                        </td>
                        <td className="p-3 font-mono font-bold">{t.avgPct}%</td>
                        <td className="p-3 font-mono font-bold">
                          {t.passRatePct}%
                        </td>
                        <td className="p-3 font-mono">
                          {t.missingCells} / {t.absentCells}
                        </td>
                        <td className="p-3 font-medium">{t.problemArea}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "classes" && (
            <div className="rounded-3xl bg-white border border-[#E2E8F0] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-950 text-amber-300">
                    <th className="p-3 font-black">Class / Stream</th>
                    <th className="p-3 font-black">Students</th>
                    <th className="p-3 font-black">Avg %</th>
                    <th className="p-3 font-black">Trend</th>
                    <th className="p-3 font-black">Pass Rate</th>
                    <th className="p-3 font-black">Completion</th>
                    <th className="p-3 font-black">At-Risk</th>
                    <th className="p-3 font-black">Weakest Subject &amp; Cause</th>
                  </tr>
                </thead>
                <tbody>
                  {classDiagnostics.map((c) => {
                    const badge = severityBadge(c.severity);
                    return (
                      <tr
                        key={c.className}
                        className="border-b border-slate-100 align-top"
                      >
                        <td className="p-3 font-black">
                          <div>{c.className}</div>
                          <span
                            className={`mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] border ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="p-3 font-mono">{c.studentCount}</td>
                        <td className="p-3 font-mono font-bold">{c.avgPct}%</td>
                        <td className="p-3">
                          <TrendPill delta={c.trendDelta} label={c.trendLabel} />
                        </td>
                        <td className="p-3 font-mono font-bold">
                          {c.passRatePct}%
                        </td>
                        <td className="p-3 font-mono">{c.completionPct}%</td>
                        <td className="p-3 font-mono font-bold text-rose-700">
                          {c.atRiskStudents}
                        </td>
                        <td className="p-3">{c.problemSummary}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "students" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search student name, class, or reg no..."
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium min-w-[240px]"
                />
                <select
                  value={selectedStudentFocus}
                  onChange={(e) => setSelectedStudentFocus(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="ALL">Focus Learner: All Learners</option>
                  {studentsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.classStream || "—"})
                    </option>
                  ))}
                </select>
                {(
                  [
                    ["all", "All Students"],
                    ["critical", "Critical"],
                    ["watch", "Needs Watch"],
                    ["on_track", "On Track"],
                    ["missing", "Pending Marks"],
                  ] as [RiskFilter, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRiskFilter(k)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      riskFilter === k
                        ? "bg-indigo-700 text-white border-indigo-900"
                        : "bg-white text-slate-700 border-slate-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="rounded-3xl bg-white border border-[#E2E8F0] overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-amber-300">
                      <th className="p-3 font-black">Learner</th>
                      <th className="p-3 font-black">Class</th>
                      <th className="p-3 font-black">Avg %</th>
                      <th className="p-3 font-black">Trend</th>
                      <th className="p-3 font-black">Weakest / Strongest</th>
                      <th className="p-3 font-black">Root Problem &amp; Daily</th>
                      <th className="p-3 font-black">Assessments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentDiagnostics.map((st) => {
                      const isOpen = expandedStudentId === st.studentId;
                      const badge = severityBadge(st.status);
                      return (
                        <React.Fragment key={st.studentId}>
                          <tr className="border-b border-slate-100 align-top">
                            <td className="p-3 font-black">
                              <div>{st.fullName}</div>
                              <span
                                className={`mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] border ${badge.classes}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="p-3 font-bold">{st.classStream}</td>
                            <td className="p-3 font-mono font-bold">
                              {st.avgPct}%
                            </td>
                            <td className="p-3">
                              <TrendPill
                                delta={st.trendDelta}
                                label={st.trendLabel}
                              />
                            </td>
                            <td className="p-3 space-y-0.5">
                              <div className="text-rose-700 font-bold">
                                Weak: {st.weakestSubject}
                              </div>
                              <div className="text-emerald-700 font-bold">
                                Best: {st.strongestSubject}
                              </div>
                            </td>
                            <td className="p-3 space-y-1 max-w-xs">
                              <div className="font-semibold">
                                {st.rootCauseExplanation}
                              </div>
                              <div className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1">
                                {st.dailyContextNote}
                              </div>
                            </td>
                            <td className="p-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStudentId(
                                    isOpen ? null : st.studentId
                                  )
                                }
                                className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {isOpen ? "Hide" : "Details"}
                              </button>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-slate-50 border-b border-slate-200">
                              <td colSpan={7} className="p-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                  {st.subjectBreakdown.map((sub) => (
                                    <div
                                      key={sub.subjectName}
                                      className="rounded-xl bg-white border border-slate-200 p-3 space-y-2"
                                    >
                                      <div className="flex justify-between font-black">
                                        <span>{sub.subjectName}</span>
                                        <span>
                                          {sub.pct !== null
                                            ? `${sub.pct}%`
                                            : "Pending"}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {sub.assessments.map((a) => (
                                          <span
                                            key={a.key}
                                            className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold"
                                          >
                                            {a.label}: {a.display}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "subjects" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subjectDiagnostics.map((sub) => (
                <div
                  key={sub.key}
                  className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black">
                        ({sub.classStream}) {sub.subjectName}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Teacher: {sub.teacherName}
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <div className="text-lg font-black">{sub.avgPct}%</div>
                      <TrendPill delta={sub.trendDelta} label={sub.trendLabel} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {sub.slotDiagnostics.map((slot) => (
                      <div
                        key={slot.slotKey}
                        className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] space-y-0.5"
                      >
                        <div className="font-black text-indigo-900">
                          {slot.label}
                        </div>
                        <div className="text-sm font-black">{slot.avgPct}%</div>
                        <div className="text-[10px] text-slate-500">
                          {slot.entered} in • {slot.missing} miss • {slot.absent}{" "}
                          ABS
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs font-semibold text-amber-950 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
                    {sub.bottleneck}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODE B: DAILY MARK SHEETS (PULL TEACHER LESSON RECORD + PRINTABLE) */}
      {mainMode === "daily" && (
        <div className="rounded-3xl bg-white border-2 border-cyan-600 p-5 space-y-4 shadow-sm">
          <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={dailySubjectFilter}
                onChange={(e) => setDailySubjectFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                <option value="ALL">Lesson Subject: All</option>
                {dailyAnalytics.subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={selectedDailySheetId}
                onChange={(e) => {
                  setSelectedDailySheetId(e.target.value);
                  setDailyAssessmentFilter("ALL");
                }}
                className="rounded-xl border-2 border-slate-900 bg-slate-950 text-cyan-300 px-3 py-2 text-xs font-black cursor-pointer"
              >
                {enrichedDailySheets.length === 0 && (
                  <option value="">No teacher daily sheets found</option>
                )}
                {enrichedDailySheets.map((sh) => (
                  <option key={sh.sheetUid} value={sh.sheetUid}>
                    ({sh.classStream}) {sh.subjectName} — {sh.teacherName} (
                    {sh.term || "Term"})
                  </option>
                ))}
              </select>
              {activeDailySheet && (
                <select
                  value={dailyAssessmentFilter}
                  onChange={(e) => setDailyAssessmentFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
                >
                  <option value="ALL">Assessment: All Columns</option>
                  {dailySheetTable.cols.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.title} ({col.date} • /{col.maxMarks})
                    </option>
                  ))}
                </select>
              )}
            </div>
            {activeDailySheet && (
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-amber-300 text-xs font-black cursor-pointer"
              >
                Print Lesson Sheet
              </button>
            )}
          </div>
          {!activeDailySheet ? (
            <p className="text-xs text-slate-600 bg-slate-50 rounded-2xl p-4">
              No daily mark sheets match the active filters.
            </p>
          ) : (
            <>
              <div className="text-center border-b border-slate-200 pb-2">
                <h3 className="text-base font-black uppercase">
                  {schoolName} — ({activeDailySheet.classStream}){" "}
                  {activeDailySheet.subjectName}
                </h3>
                <p className="text-xs text-slate-600 font-semibold">
                  Teacher: {activeDailySheet.teacherName} •{" "}
                  {activeDailySheet.term || "TERM"} •{" "}
                  {dailySheetTable.rows.length} learners
                </p>
              </div>
              <div className="overflow-x-auto border border-slate-900 rounded-xl">
                <table className="w-full text-xs border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-950 text-white">
                      <th className="p-2 border border-slate-700 w-9 text-center">
                        #
                      </th>
                      <th className="p-2 border border-slate-700">Learner</th>
                      {dailySheetTable.visibleCols.map((col) => (
                        <th
                          key={col.id}
                          className="p-2 border border-slate-700 text-center"
                        >
                          <div>{col.title}</div>
                          <div className="text-[10px] text-amber-300 font-mono">
                            {col.date} (/{col.maxMarks})
                          </div>
                        </th>
                      ))}
                      <th className="p-2 border border-slate-700 text-center">
                        Total
                      </th>
                      <th className="p-2 border border-slate-700 text-center">
                        % Rate
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailySheetTable.rows.map((r) => (
                      <tr
                        key={r.stuId}
                        className="odd:bg-white even:bg-slate-50"
                      >
                        <td className="p-2 border border-slate-300 text-center font-mono">
                          {r.idx}
                        </td>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {r.name}
                        </td>
                        {r.cells.map((c) => (
                          <td
                            key={c.colId}
                            className={`p-2 border border-slate-300 text-center font-mono font-bold ${
                              c.isAbs
                                ? "bg-amber-100 text-amber-900"
                                : c.pct !== null && c.pct < passThreshold
                                  ? "bg-rose-50 text-rose-700"
                                  : ""
                            }`}
                          >
                            {c.label}
                          </td>
                        ))}
                        <td className="p-2 border border-slate-300 text-center font-mono font-black">
                          {r.earned}/{r.possible}
                        </td>
                        <td className="p-2 border border-slate-300 text-center font-mono font-black">
                          {r.pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
