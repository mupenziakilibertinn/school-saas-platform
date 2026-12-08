"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClassStream,
  LevelConfig,
  LevelKey,
  LEVEL_LABELS,
  MarkRecord,
  ReportSubTab,
  StudentItem,
  TeacherSession,
  norm,
  parseLevelKey,
  splitList,
  usePortalLanguage,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherReportCardViewProps {
  session: TeacherSession;
}

interface ReportColDef {
  key: string;
  label: string;
  group: "midterm" | "exam";
}

const REPORT_COPY: Record<
  PortalLanguage,
  {
    midtermTab: string;
    endOfTermTab: string;
    endOfYearTab: string;
    midtermTitle: string;
    endOfTermTitle: string;
    endOfYearTitle: string;
    headingPrefix: string;
    headingSuffix: string;
    subtitlePrefix: string;
    subtitleSuffix: string;
    viewOnlyBadge: string;
    printBlocked: string;
    shortcutBlocked: string;
    rightClickBlocked: string;
    dismiss: string;
    notClassTeacherTitle: string;
    notClassTeacherDescPrefix: string;
    notClassTeacherDescSuffix: string;
    classTeacherForLabel: string;
    selectLearnerPrefix: string;
    allLearnersPrefix: string;
    nothingFoundTitle: string;
    noLearnersInClassPrefix: string;
    classLabel: string;
    classTeacherLabel: string;
    readOnlyPreview: string;
    subjectHeader: string;
    totalHeader: string;
    noMarksRecorded: string;
    absLabel: string;
    aggregatePrefix: string;
    rulesAppliedPrefix: string;
    testLabel: string;
    midtermLabel: string;
    examLabel: string;
    defaultLearnerPrefix: string;
  }
> = {
  en: {
    midtermTab: "Midterm",
    endOfTermTab: "End of Term",
    endOfYearTab: "End of Year",
    midtermTitle: "Midterm Report Cards",
    endOfTermTitle: "End of Term Report Cards",
    endOfYearTitle: "End of Year Report Cards",
    headingPrefix: "4. Report Card —",
    headingSuffix: "(View Only)",
    subtitlePrefix:
      "Shows finished report cards for learners in the class(es) where you are registered as class teacher at",
    subtitleSuffix: ". Printing and saving as PDF are disabled.",
    viewOnlyBadge: "View Only • No Print • No PDF",
    printBlocked:
      "Printing and saving report cards as PDF are disabled in the Teacher Dashboard.",
    shortcutBlocked:
      "Printing (Ctrl/Cmd+P) and saving (Ctrl/Cmd+S) are disabled for report cards.",
    rightClickBlocked:
      "Right-click / download options are disabled on view-only report cards.",
    dismiss: "Dismiss",
    notClassTeacherTitle: "Nothing Found Here",
    notClassTeacherDescPrefix:
      "You are not registered as a class teacher for any class in",
    notClassTeacherDescSuffix:
      ". Only class teachers can view their assigned class's report cards here.",
    classTeacherForLabel: "Class Teacher For",
    selectLearnerPrefix: "Select Learner in",
    allLearnersPrefix: "All Learners in",
    nothingFoundTitle: "Nothing Found Here",
    noLearnersInClassPrefix: "No learners found in",
    classLabel: "Class:",
    classTeacherLabel: "Class Teacher:",
    readOnlyPreview: "Read-Only Preview",
    subjectHeader: "Subject",
    totalHeader: "Total",
    noMarksRecorded: "No marks recorded for this learner yet.",
    absLabel: "ABS",
    aggregatePrefix: "Aggregate / Total",
    rulesAppliedPrefix: "School report card rules applied",
    testLabel: "Test",
    midtermLabel: "Midterm",
    examLabel: "Exam",
    defaultLearnerPrefix: "Learner",
  },
  fr: {
    midtermTab: "Mi-trimestre",
    endOfTermTab: "Fin de Trimestre",
    endOfYearTab: "Fin d'Année",
    midtermTitle: "Bulletins de Mi-trimestre",
    endOfTermTitle: "Bulletins de Fin de Trimestre",
    endOfYearTitle: "Bulletins de Fin d'Année",
    headingPrefix: "4. Bulletin —",
    headingSuffix: "(Lecture Seule)",
    subtitlePrefix:
      "Affiche les bulletins des élèves des classes où vous êtes enregistré comme professeur principal à",
    subtitleSuffix: ". L'impression et l'enregistrement en PDF sont désactivés.",
    viewOnlyBadge: "Lecture Seule • Sans Impression • Sans PDF",
    printBlocked:
      "L'impression et l'enregistrement des bulletins en PDF sont désactivés dans le tableau de bord enseignant.",
    shortcutBlocked:
      "L'impression (Ctrl/Cmd+P) et l'enregistrement (Ctrl/Cmd+S) sont désactivés pour les bulletins.",
    rightClickBlocked:
      "Le clic droit / téléchargement est désactivé sur les bulletins en lecture seule.",
    dismiss: "Fermer",
    notClassTeacherTitle: "Rien Trouvé Ici",
    notClassTeacherDescPrefix:
      "Vous n'êtes pas enregistré comme professeur principal pour une classe à",
    notClassTeacherDescSuffix:
      ". Seuls les professeurs principaux peuvent consulter les bulletins de leur classe ici.",
    classTeacherForLabel: "Professeur Principal de",
    selectLearnerPrefix: "Choisir un Élève dans",
    allLearnersPrefix: "Tous les Élèves de",
    nothingFoundTitle: "Rien Trouvé Ici",
    noLearnersInClassPrefix: "Aucun élève trouvé dans",
    classLabel: "Classe :",
    classTeacherLabel: "Professeur Principal :",
    readOnlyPreview: "Aperçu en Lecture Seule",
    subjectHeader: "Matière",
    totalHeader: "Total",
    noMarksRecorded: "Aucune note enregistrée pour cet élève pour l'instant.",
    absLabel: "ABS",
    aggregatePrefix: "Total Général",
    rulesAppliedPrefix: "Règles de bulletin appliquées",
    testLabel: "Interro",
    midtermLabel: "Mi-trimestre",
    examLabel: "Examen",
    defaultLearnerPrefix: "Élève",
  },
  rw: {
    midtermTab: "Hagati y'Igihembwe",
    endOfTermTab: "Imperuka y'Igihembwe",
    endOfYearTab: "Imperuka y'Umwaka",
    midtermTitle: "Indangamanota za Hagati y'Igihembwe",
    endOfTermTitle: "Indangamanota z'Imperuka y'Igihembwe",
    endOfYearTitle: "Indangamanota z'Imperuka y'Umwaka",
    headingPrefix: "4. Indangamanota —",
    headingSuffix: "(Gusoma Gusa)",
    subtitlePrefix:
      "Yerekana indangamanota z'abanyeshuri bo mu mashuri wanditsweho nk'umwarimu w'ishuri muri",
    subtitleSuffix: ". Gucapa no kubika nka PDF byarahagaritswe.",
    viewOnlyBadge: "Gusoma Gusa • Ntibicapwa • Nta PDF",
    printBlocked:
      "Gucapa no kubika indangamanota nka PDF byarahagaritswe ku rubuga rw'umwarimu.",
    shortcutBlocked:
      "Gucapa (Ctrl/Cmd+P) no kubika (Ctrl/Cmd+S) birahagaritswe ku ndangamanota.",
    rightClickBlocked:
      "Gukanda iburyo / gukurura byahagaritswe ku ndangamanota zo gusoma gusa.",
    dismiss: "Hisha",
    notClassTeacherTitle: "Nta Kintu Kiboneka Hano",
    notClassTeacherDescPrefix:
      "NtWanditswe nk'umwarimu w'ishuri iryo ari ryo ryose muri",
    notClassTeacherDescSuffix:
      ". Abarimu b'amashuri gusa ni bo bashobora kureba indangamanota z'ishuri ryabo hano.",
    classTeacherForLabel: "Umwarimu w'Ishuri rya",
    selectLearnerPrefix: "Hitamo Umunyeshuri muri",
    allLearnersPrefix: "Abanyeshuri Bose ba",
    nothingFoundTitle: "Nta Kintu Kiboneka Hano",
    noLearnersInClassPrefix: "Nta banyeshuri babonetse muri",
    classLabel: "Ishuri:",
    classTeacherLabel: "Umwarimu w'Ishuri:",
    readOnlyPreview: "Igaragaza ryo Gusoma Gusa",
    subjectHeader: "Isomo",
    totalHeader: "Igiteranyo",
    noMarksRecorded: "Nta manota arandikwa kuri uyu munyeshuri ubu.",
    absLabel: "ABS",
    aggregatePrefix: "Igiteranyo Cyose",
    rulesAppliedPrefix: "Amategeko y'indangamanota yakoreshejwe",
    testLabel: "Akazami",
    midtermLabel: "Hagati",
    examLabel: "Ikizamini",
    defaultLearnerPrefix: "Umunyeshuri",
  },
  sw: {
    midtermTab: "Katika ya Muhula",
    endOfTermTab: "Mwisho wa Muhula",
    endOfYearTab: "Mwisho wa Mwaka",
    midtermTitle: "Kadi za Ripoti za Katika ya Muhula",
    endOfTermTitle: "Kadi za Ripoti za Mwisho wa Muhula",
    endOfYearTitle: "Kadi za Ripoti za Mwisho wa Mwaka",
    headingPrefix: "4. Kadi ya Ripoti —",
    headingSuffix: "(Kutazama Tu)",
    subtitlePrefix:
      "Inaonyesha kadi za ripoti za wanafunzi katika madarasa uliyosajiliwa kama mwalimu wa darasa katika",
    subtitleSuffix: ". Kuchapisha na kuhifadhi kama PDF kumezimwa.",
    viewOnlyBadge: "Kutazama Tu • Hakuna Kuchapisha • Hakuna PDF",
    printBlocked:
      "Kuchapisha na kuhifadhi kadi za ripoti kama PDF kumezimwa kwenye Dashibodi ya Mwalimu.",
    shortcutBlocked:
      "Kuchapisha (Ctrl/Cmd+P) na kuhifadhi (Ctrl/Cmd+S) kumezimwa kwa kadi za ripoti.",
    rightClickBlocked:
      "Chaguo za kubofya kulia / kupakua zimezimwa kwenye kadi za ripoti za kutazama tu.",
    dismiss: "Funga",
    notClassTeacherTitle: "Hakuna Kilichopatikana Hapa",
    notClassTeacherDescPrefix:
      "Hujasajiliwa kama mwalimu wa darasa kwa darasa lolote katika",
    notClassTeacherDescSuffix:
      ". Walimu wa darasa pekee ndio wanaoweza kuona kadi za ripoti za darasa lao hapa.",
    classTeacherForLabel: "Mwalimu wa Darasa la",
    selectLearnerPrefix: "Chagua Mwanafunzi katika",
    allLearnersPrefix: "Wanafunzi Wote wa",
    nothingFoundTitle: "Hakuna Kilichopatikana Hapa",
    noLearnersInClassPrefix: "Hakuna wanafunzi waliopatikana katika",
    classLabel: "Darasa:",
    classTeacherLabel: "Mwalimu wa Darasa:",
    readOnlyPreview: "Muonekano wa Kutazama Tu",
    subjectHeader: "Somo",
    totalHeader: "Jumla",
    noMarksRecorded: "Hakuna alama zilizorekodiwa kwa mwanafunzi huyu bado.",
    absLabel: "ABS",
    aggregatePrefix: "Jumla Kuu",
    rulesAppliedPrefix: "Sheria za kadi ya ripoti zimetumika",
    testLabel: "Jaribio",
    midtermLabel: "Katika ya muhula",
    examLabel: "Mtihani",
    defaultLearnerPrefix: "Mwanafunzi",
  },
};

function buildReportColumns(
  midtermCount: number,
  labels: { testLabel: string; midtermLabel: string; examLabel: string }
): ReportColDef[] {
  const safeCount =
    midtermCount === 1 || midtermCount === 2 || midtermCount === 3
      ? midtermCount
      : 2;
  const cols: ReportColDef[] = [];
  for (let i = 1; i <= safeCount; i++) {
    const suffix = safeCount === 1 ? "" : ` ${i}`;
    cols.push({
      key: `test_${i}`,
      label: `${labels.testLabel}${suffix}`,
      group: "midterm",
    });
    cols.push({
      key: `midterm_${i}`,
      label: `${labels.midtermLabel}${suffix}`,
      group: "midterm",
    });
  }
  cols.push({
    key: "exam",
    label: labels.examLabel,
    group: "exam",
  });
  return cols;
}

export default function TeacherReportCardView({
  session,
}: TeacherReportCardViewProps) {
  const { schoolId, teacherName, role, assignedClasses } = session;
  const lang = usePortalLanguage(schoolId);
  const t = REPORT_COPY[lang];

  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>("midterm");
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("ALL");
  const [blockNotice, setBlockNotice] = useState<string>("");
  const [schoolName, setSchoolName] = useState<string>(
    session.schoolName || "SCHOOL PORTAL"
  );
  const [schoolMotto, setSchoolMotto] = useState<string>("");
  const [activeTerm, setActiveTerm] = useState<string>("TERM 1");
  const [academicYear, setAcademicYear] = useState<string>("2026-2027");
  const [levelsConfig, setLevelsConfig] = useState<Record<LevelKey, LevelConfig>>({
    nursery: { enabled: true, language: "English", midtermsCount: 1 },
    primary: { enabled: true, language: "English", midtermsCount: 2 },
    oLevel: { enabled: false, language: "English", midtermsCount: 2 },
    aLevel: { enabled: false, language: "English", midtermsCount: 2 },
  });
  const [classesList, setClassesList] = useState<ClassStream[]>([]);
  const [studentsList, setStudentsList] = useState<StudentItem[]>([]);
  const [marksList, setMarksList] = useState<MarkRecord[]>([]);
  const [reportRules, setReportRules] = useState<any>(null);

  const loadSchoolReportData = useCallback(() => {
    if (typeof window === "undefined" || !schoolId) return;
    setSchoolName(
      localStorage.getItem(`school_name_${schoolId}`) ||
        session.schoolName ||
        "SCHOOL PORTAL"
    );
    setSchoolMotto(localStorage.getItem(`school_motto_${schoolId}`) || "");
    setActiveTerm(
      localStorage.getItem(`school_active_term_${schoolId}`) || "TERM 1"
    );
    setAcademicYear(
      localStorage.getItem(`school_academic_year_${schoolId}`) || "2026-2027"
    );

    const deletedRaw = localStorage.getItem(
      `school_deleted_classes_${schoolId}`
    );
    const deletedSet = new Set<string>();
    if (deletedRaw) {
      try {
        const arr = JSON.parse(deletedRaw);
        if (Array.isArray(arr)) {
          arr.forEach((x: any) => deletedSet.add(norm(String(x))));
        }
      } catch {}
    }

    let parsedLevels: Record<LevelKey, LevelConfig> = {
      nursery: { enabled: true, language: "English", midtermsCount: 1 },
      primary: { enabled: true, language: "English", midtermsCount: 2 },
      oLevel: { enabled: false, language: "English", midtermsCount: 2 },
      aLevel: { enabled: false, language: "English", midtermsCount: 2 },
    };
    const rawLvls = localStorage.getItem(`school_levels_v2_${schoolId}`);
    if (rawLvls) {
      try {
        parsedLevels = { ...parsedLevels, ...JSON.parse(rawLvls) };
      } catch {}
    }
    setLevelsConfig(parsedLevels);

    let parsedClasses: ClassStream[] = [];
    const rawCls = localStorage.getItem(`school_classes_${schoolId}`);
    if (rawCls) {
      try {
        const arr = JSON.parse(rawCls);
        if (Array.isArray(arr)) {
          parsedClasses = arr
            .filter(
              (c: any) =>
                !deletedSet.has(norm(String(c.name ?? c.className ?? "")))
            )
            .map((c: any, idx: number) => ({
              id: String(c.id ?? `cls_${idx}`),
              level: (parseLevelKey(c.level) || "primary") as LevelKey,
              name: String(c.name ?? c.className ?? ""),
            }));
        }
      } catch {}
    }
    setClassesList(parsedClasses);

    let parsedStudents: StudentItem[] = [];
    const rawStu =
      localStorage.getItem(`school_students_${schoolId}`) ||
      localStorage.getItem(`school_learners_${schoolId}`);
    if (rawStu) {
      try {
        const arr = JSON.parse(rawStu);
        if (Array.isArray(arr)) {
          parsedStudents = arr.map((st: any, idx: number) => ({
            id: String(st.id ?? st.studentId ?? `stu_${idx}`),
            fullName: String(
              st.fullName ??
                st.name ??
                `${t.defaultLearnerPrefix} ${idx + 1}`
            ),
            classStream: String(
              st.classStream ?? st.className ?? st.class ?? ""
            ),
            level: parseLevelKey(st.level) || undefined,
            regNumber: String(
              st.regNumber ?? st.admissionNumber ?? st.code ?? ""
            ),
            gender: String(st.gender ?? st.sex ?? ""),
          }));
        }
      } catch {}
    }
    setStudentsList(parsedStudents);

    const rawMarks =
      localStorage.getItem(`school_marks_${schoolId}`) ||
      localStorage.getItem(`school_student_marks_${schoolId}`);
    if (rawMarks) {
      try {
        const arr = JSON.parse(rawMarks);
        if (Array.isArray(arr)) {
          setMarksList(arr);
        }
      } catch {}
    } else {
      setMarksList([]);
    }

    const rawRules =
      localStorage.getItem(`report_card_rules_${schoolId}`) ||
      localStorage.getItem(`school_report_card_rules_${schoolId}`);
    if (rawRules) {
      try {
        setReportRules(JSON.parse(rawRules));
      } catch {}
    } else {
      setReportRules(null);
    }
  }, [schoolId, session.schoolName, t.defaultLearnerPrefix]);

  useEffect(() => {
    loadSchoolReportData();
    const sync = () => loadSchoolReportData();
    window.addEventListener("storage", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("reportCardRulesUpdated", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("reportCardRulesUpdated", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
    };
  }, [loadSchoolReportData]);

  useEffect(() => {
    const onBeforePrint = (e: Event) => {
      e.preventDefault();
      setBlockNotice(t.printBlocked);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && ["p", "s"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        setBlockNotice(t.shortcutBlocked);
      }
    };
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [t.printBlocked, t.shortcutBlocked]);

  const classTeacherClasses = useMemo(() => {
    const isClassTeacherRole = /class\s*teacher/i.test(role || "");
    const directAssigned = [
      ...(assignedClasses || []),
      ...splitList(assignedClasses),
    ]
      .map((c) => c.trim())
      .filter(Boolean);
    if (isClassTeacherRole || directAssigned.length > 0) {
      return Array.from(new Set(directAssigned));
    }
    return [];
  }, [role, assignedClasses]);

  useEffect(() => {
    if (
      classTeacherClasses.length > 0 &&
      !classTeacherClasses.some((c) => norm(c) === norm(selectedClass))
    ) {
      setSelectedClass(classTeacherClasses[0]);
      setSelectedStudentId("ALL");
    } else if (classTeacherClasses.length === 0) {
      setSelectedClass("");
      setSelectedStudentId("ALL");
    }
  }, [classTeacherClasses, selectedClass]);

  const classLearners = useMemo(() => {
    if (!selectedClass) return [];
    return studentsList.filter(
      (st) => norm(st.classStream) === norm(selectedClass)
    );
  }, [studentsList, selectedClass]);

  const displayedLearners = useMemo(() => {
    if (selectedStudentId === "ALL") return classLearners;
    return classLearners.filter((st) => st.id === selectedStudentId);
  }, [classLearners, selectedStudentId]);

  const tabTitle =
    reportSubTab === "midterm"
      ? t.midtermTitle
      : reportSubTab === "end_of_term"
      ? t.endOfTermTitle
      : t.endOfYearTitle;

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        setBlockNotice(t.rightClickBlocked);
      }}
      className="space-y-4 select-none"
    >
      {/* HEADER & MIDTERM / END OF TERM / END OF YEAR SUB-TABS */}
      <div className="bg-white rounded-3xl border-2 border-slate-900 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black uppercase text-slate-950">
              {t.headingPrefix} {tabTitle} {t.headingSuffix}
            </h2>
            <p className="text-xs text-slate-600">
              {t.subtitlePrefix} <strong>{schoolName}</strong>
              {t.subtitleSuffix}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300 text-[10px] font-black uppercase">
            {t.viewOnlyBadge}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "midterm", label: t.midtermTab },
              { id: "end_of_term", label: t.endOfTermTab },
              { id: "end_of_year", label: t.endOfYearTab },
            ] as { id: ReportSubTab; label: string }[]
          ).map((tab) => {
            const active = reportSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportSubTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                  active
                    ? "bg-slate-950 text-amber-300 shadow"
                    : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {blockNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border-2 border-rose-600 text-rose-950 text-xs font-black flex items-center justify-between">
          <span>{blockNotice}</span>
          <button
            type="button"
            onClick={() => setBlockNotice("")}
            className="ml-4 underline cursor-pointer"
          >
            {t.dismiss}
          </button>
        </div>
      )}

      {classTeacherClasses.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-slate-900 p-10 text-center space-y-2 shadow-sm">
          <div className="text-base font-black uppercase text-slate-950">
            {t.notClassTeacherTitle}
          </div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            {t.notClassTeacherDescPrefix} <strong>{schoolName}</strong>
            {t.notClassTeacherDescSuffix}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* CLASS TEACHER'S ASSIGNED CLASS & LEARNER SELECTOR */}
          <div className="bg-white rounded-2xl border-2 border-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 shadow-sm">
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                {t.classTeacherForLabel}
              </label>
              <select
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setSelectedStudentId("ALL");
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-400 text-xs font-black bg-white"
              >
                {classTeacherClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                {t.selectLearnerPrefix} {selectedClass}
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-400 text-xs font-black bg-white"
              >
                <option value="ALL">
                  {t.allLearnersPrefix} {selectedClass} ({classLearners.length})
                </option>
                {classLearners.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {displayedLearners.length === 0 ? (
            <div className="bg-white rounded-3xl border-2 border-slate-900 p-8 text-center space-y-1 shadow-sm">
              <div className="text-sm font-black uppercase text-slate-950">
                {t.nothingFoundTitle}
              </div>
              <p className="text-xs text-slate-600">
                {t.noLearnersInClassPrefix} {selectedClass}.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {displayedLearners.map((learner) => {
                const levelKeyForLearner: LevelKey =
                  learner.level ||
                  classesList.find(
                    (c) => norm(c.name) === norm(selectedClass)
                  )?.level ||
                  "primary";
                const midtermsCount = Number(
                  levelsConfig[levelKeyForLearner]?.midtermsCount ?? 2
                );
                const allCols = buildReportColumns(midtermsCount, {
                  testLabel: t.testLabel,
                  midtermLabel: t.midtermLabel,
                  examLabel: t.examLabel,
                });
                const visibleCols =
                  reportSubTab === "midterm"
                    ? allCols.filter((c) => c.group === "midterm")
                    : allCols;
                const learnerMarks = marksList.filter(
                  (m) =>
                    m.studentId === learner.id &&
                    norm(m.classStream) === norm(selectedClass)
                );
                const overallTotal = learnerMarks.reduce((acc, rec) => {
                  const rowSum = visibleCols.reduce((s, col) => {
                    const cell = rec.slots?.[col.key];
                    if (
                      cell &&
                      !cell.absent &&
                      typeof cell.value === "number"
                    ) {
                      return s + cell.value;
                    }
                    return s;
                  }, 0);
                  return acc + rowSum;
                }, 0);

                return (
                  <div
                    key={`${reportSubTab}-${learner.id}`}
                    className="bg-white rounded-3xl border-2 border-slate-950 p-5 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-slate-900 pb-3">
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                          {schoolName}{" "}
                          {schoolMotto ? `• "${schoolMotto}"` : ""}
                        </div>
                        <h3 className="text-base font-black uppercase text-slate-950 mt-0.5">
                          {tabTitle.toUpperCase()} — {learner.fullName}
                        </h3>
                        <div className="text-xs font-bold text-slate-700">
                          {t.classLabel} {selectedClass} (
                          {LEVEL_LABELS[levelKeyForLearner]}) •{" "}
                          {t.classTeacherLabel} {teacherName}
                        </div>
                      </div>
                      <div className="text-right text-xs">
                        <div className="font-black text-slate-950">
                          {activeTerm} • {academicYear}
                        </div>
                        <div className="text-[10px] font-extrabold text-rose-700 uppercase mt-0.5">
                          {t.readOnlyPreview}
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-slate-900 rounded-xl">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-950">
                            <th className="p-2 border border-slate-900 font-black">
                              {t.subjectHeader}
                            </th>
                            {visibleCols.map((col) => (
                              <th
                                key={col.key}
                                className="p-2 border border-slate-900 font-black text-center"
                              >
                                {col.label}
                              </th>
                            ))}
                            <th className="p-2 border border-slate-900 font-black text-center">
                              {t.totalHeader}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {learnerMarks.length === 0 ? (
                            <tr>
                              <td
                                colSpan={2 + visibleCols.length}
                                className="p-4 text-center text-slate-500 font-semibold"
                              >
                                {t.noMarksRecorded}
                              </td>
                            </tr>
                          ) : (
                            learnerMarks.map((rec) => {
                              const rowTotal = visibleCols.reduce((s, col) => {
                                const cell = rec.slots?.[col.key];
                                if (
                                  cell &&
                                  !cell.absent &&
                                  typeof cell.value === "number"
                                ) {
                                  return s + cell.value;
                                }
                                return s;
                              }, 0);
                              return (
                                <tr key={rec.id}>
                                  <td className="p-2 border border-slate-900 font-black">
                                    {rec.subjectName}
                                  </td>
                                  {visibleCols.map((col) => {
                                    const cell = rec.slots?.[col.key];
                                    return (
                                      <td
                                        key={col.key}
                                        className="p-2 border border-slate-900 text-center font-mono font-bold"
                                      >
                                        {cell?.absent
                                          ? t.absLabel
                                          : typeof cell?.value === "number"
                                          ? cell.value
                                          : "—"}
                                      </td>
                                    );
                                  })}
                                  <td className="p-2 border border-slate-900 text-center font-mono font-black text-indigo-950">
                                    {Math.round(rowTotal * 100) / 100}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="font-black text-slate-900">
                        {t.aggregatePrefix} ({tabTitle}):{" "}
                        <span className="font-mono text-indigo-900">
                          {Math.round(overallTotal * 100) / 100}
                        </span>
                      </span>
                      {reportRules && (
                        <span className="text-[10px] font-bold text-slate-500">
                          {t.rulesAppliedPrefix} (
                          {LEVEL_LABELS[levelKeyForLearner]}).
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}