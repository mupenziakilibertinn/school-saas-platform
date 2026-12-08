"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  CellScore,
  ClassStream,
  LevelConfig,
  LevelKey,
  LEVEL_LABELS,
  MarkRecord,
  StudentItem,
  SubjectItem,
  TeacherSession,
  norm,
  parseLevelKey,
  usePortalLanguage,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherRegisteringMarksProps {
  session: TeacherSession;
}

interface DynamicColumnDef {
  key: string;
  label: string;
  group: "midterm" | "exam";
}

interface AssignedClassSubjectOption {
  optionKey: string;
  className: string;
  subjectId: string;
  subjectName: string;
  maxMarks: number;
}

interface TeacherAllocationRecord {
  id?: string;
  teacherId?: string;
  teacherName?: string;
  level?: string;
  classStream?: string;
  subjectName?: string;
}

type PendingAction =
  | { type: "copy"; col: DynamicColumnDef }
  | { type: "cut"; col: DynamicColumnDef }
  | { type: "clear"; col: DynamicColumnDef }
  | null;

interface MarksSnapshot {
  gridScores: Record<string, Record<string, CellScore>>;
  inputDrafts: Record<string, string>;
}

const MARKS_COPY: Record<
  PortalLanguage,
  {
    dismiss: string;
    confirmBtn: string;
    cancelBtn: string;
    headingPrefix: string;
    subtitlePrefix: string;
    subtitleMiddle: string;
    subtitleSuffix: string;
    selectClassSubjectLabel: string;
    noAssignedClassSubject: string;
    completionRateSuffix: string;
    examCompletionRate: string;
    studentsCountLabel: string;
    saveDraftBtn: string;
    retrieveRecentBtn: string;
    draftSavedOk: string;
    recentMarksRetrievedOk: string;
    noRecentMarksErr: string;
    unsavedDraftBadge: string;
    blockMarksBtn: string;
    unblockMarksBtn: string;
    marksBlockedErr: string;
    marksBlockedBanner: string;
    gridHelpBeforeEnter: string;
    gridHelpAfterEnter: string;
    gridHelpZeroRule: string;
    gridHelpAbsRule: string;
    copyBtn: string;
    cutBtn: string;
    clearBtn: string;
    confirmCopyMsgPrefix: string;
    confirmCopyMsgSuffix: string;
    confirmCutMsgPrefix: string;
    confirmClearMsgPrefix: string;
    confirmDestructiveSuffix: string;
    learnerHeader: string;
    maxColPrefix: string;
    noLearnersFound: string;
    markAbsentTitle: string;
    absLabel: string;
    footerAnalysisTitle: string;
    avgLabel: string;
    avgOf100Label: string;
    absentCountLabel: string;
    errZeroNotAllowed: string;
    errExceedsMaxPrefix: string;
    errExceedsMaxMiddle: string;
    errExceedsMaxForPrefix: string;
    errExceedsMaxInMiddle: string;
    errCopiedPrefix: string;
    errCopiedMiddle: string;
    errCopiedSuffix: string;
    errCutPrefix: string;
    errClipboardBlocked: string;
    errClipboardEmpty: string;
    okPastedPrefix: string;
    okPastedSkippedPrefix: string;
    okPastedSkippedSuffix: string;
    okPastedCleanSuffix: string;
    okClearedPrefix: string;
    testLabel: string;
    midtermLabel: string;
    examLabel: string;
    defaultSubjectPrefix: string;
    defaultLearnerPrefix: string;
  }
> = {
  en: {
    dismiss: "Dismiss",
    confirmBtn: "Confirm",
    cancelBtn: "Cancel",
    headingPrefix: "1. Registering Marks",
    subtitlePrefix: "Only levels, classes, and subjects assigned to you in",
    subtitleMiddle: "appear here (",
    subtitleSuffix: "configured for",
    selectClassSubjectLabel: "Assigned Class & Subject",
    noAssignedClassSubject:
      "No assigned class and subject combinations found in",
    completionRateSuffix: "",
    examCompletionRate: "Exam",
    studentsCountLabel: "students",
    saveDraftBtn: "Save Draft",
    retrieveRecentBtn: "Retrieve Recent Marks",
    draftSavedOk: "Draft marks saved and synced to report cards.",
    recentMarksRetrievedOk: "Recent marks retrieved successfully.",
    noRecentMarksErr: "No recent marks snapshot available to retrieve.",
    unsavedDraftBadge: "Unsaved draft edits",
    blockMarksBtn: "Block Marks",
    unblockMarksBtn: "Unblock Marks",
    marksBlockedErr:
      "Marks entry is currently blocked. Click 'Unblock Marks' to edit.",
    marksBlockedBanner: "Marks are currently blocked for editing.",
    gridHelpBeforeEnter: "Press",
    gridHelpAfterEnter: "to move to the next box. Typed",
    gridHelpZeroRule: "or marks above registered max are blocked; use",
    gridHelpAbsRule: "for learners who did not sit (counted as 0 on report cards).",
    copyBtn: "Copy",
    cutBtn: "Cut",
    clearBtn: "Clear",
    confirmCopyMsgPrefix: "Confirm copying all marks from",
    confirmCopyMsgSuffix: "to clipboard?",
    confirmCutMsgPrefix: "WARNING: Cutting",
    confirmClearMsgPrefix: "WARNING: Clearing all marks in",
    confirmDestructiveSuffix: "will remove existing marks in this column. Confirm?",
    learnerHeader: "Learner Name",
    maxColPrefix: "Max /",
    noLearnersFound: "No learners found in",
    markAbsentTitle: "Mark as Did Not Sit (Absent)",
    absLabel: "ABS",
    footerAnalysisTitle: "Live Column Analysis (Averages & /100)",
    avgLabel: "Avg:",
    avgOf100Label: "/100:",
    absentCountLabel: "Absent:",
    errZeroNotAllowed:
      "0 is not allowed as a typed mark. Use 'ABS' if a learner did not sit.",
    errExceedsMaxPrefix: "BLOCKED: Mark (",
    errExceedsMaxMiddle: ") exceeds maximum allowed (",
    errExceedsMaxForPrefix: ") for",
    errExceedsMaxInMiddle: "in",
    errCopiedPrefix: "Copied all",
    errCopiedMiddle: "marks in order (",
    errCopiedSuffix: "rows).",
    errCutPrefix: "Cut all marks from",
    errClipboardBlocked: "Clipboard access blocked by browser.",
    errClipboardEmpty: "Clipboard is empty.",
    okPastedPrefix: "Pasted",
    okPastedSkippedPrefix: "marks (",
    okPastedSkippedSuffix: "invalid/0/>max values skipped).",
    okPastedCleanSuffix: "marks successfully.",
    okClearedPrefix: "Cleared all marks in",
    testLabel: "Test",
    midtermLabel: "Midterm",
    examLabel: "Exam",
    defaultSubjectPrefix: "Subject",
    defaultLearnerPrefix: "Learner",
  },
  fr: {
    dismiss: "Fermer",
    confirmBtn: "Confirmer",
    cancelBtn: "Annuler",
    headingPrefix: "1. Saisie des Notes",
    subtitlePrefix:
      "Seuls les niveaux, classes et matières qui vous sont assignés à",
    subtitleMiddle: "apparaissent ici (",
    subtitleSuffix: "configuré(s) pour",
    selectClassSubjectLabel: "Classe & Matière Assignée",
    noAssignedClassSubject:
      "Aucune combinaison classe et matière assignée trouvée en",
    completionRateSuffix: "",
    examCompletionRate: "Examen",
    studentsCountLabel: "élèves",
    saveDraftBtn: "Enregistrer Brouillon",
    retrieveRecentBtn: "Récupérer Notes Récentes",
    draftSavedOk: "Brouillon enregistré et synchronisé avec les bulletins.",
    recentMarksRetrievedOk: "Notes récentes récupérées avec succès.",
    noRecentMarksErr: "Aucune sauvegarde récente disponible.",
    unsavedDraftBadge: "Modifications non enregistrées",
    blockMarksBtn: "Bloquer Notes",
    unblockMarksBtn: "Débloquer Notes",
    marksBlockedErr:
      "La saisie des notes est bloquée. Cliquez sur 'Débloquer Notes' pour modifier.",
    marksBlockedBanner: "Les notes sont actuellement bloquées.",
    gridHelpBeforeEnter: "Appuyez sur",
    gridHelpAfterEnter: "pour passer à la case suivante. La saisie de",
    gridHelpZeroRule:
      "ou de notes supérieures au maximum est bloquée ; utilisez",
    gridHelpAbsRule: "pour les élèves absents (comptés comme 0 sur le bulletin).",
    copyBtn: "Copier",
    cutBtn: "Couper",
    clearBtn: "Effacer",
    confirmCopyMsgPrefix: "Confirmer la copie des notes de",
    confirmCopyMsgSuffix: "dans le presse-papiers ?",
    confirmCutMsgPrefix: "ATTENTION : Couper",
    confirmClearMsgPrefix: "ATTENTION : Effacer toutes les notes de",
    confirmDestructiveSuffix: "supprimera les notes de cette colonne. Confirmer ?",
    learnerHeader: "Nom de l'Élève",
    maxColPrefix: "Max /",
    noLearnersFound: "Aucun élève trouvé dans",
    markAbsentTitle: "Marquer Absent (N'a pas composé)",
    absLabel: "ABS",
    footerAnalysisTitle: "Analyse Colonne (Moyennes & /100)",
    avgLabel: "Moy. :",
    avgOf100Label: "/100 :",
    absentCountLabel: "Absents :",
    errZeroNotAllowed:
      "0 n'est pas autorisé comme note saisie. Utilisez 'ABS' si l'élève était absent.",
    errExceedsMaxPrefix: "BLOQUÉ : La note (",
    errExceedsMaxMiddle: ") dépasse le maximum autorisé (",
    errExceedsMaxForPrefix: ") pour",
    errExceedsMaxInMiddle: "dans",
    errCopiedPrefix: "Toutes les notes de",
    errCopiedMiddle: "ont été copiées dans l'ordre (",
    errCopiedSuffix: "lignes).",
    errCutPrefix: "Notes coupées depuis",
    errClipboardBlocked: "Accès au presse-papiers bloqué par le navigateur.",
    errClipboardEmpty: "Le presse-papiers est vide.",
    okPastedPrefix: "Notes de",
    okPastedSkippedPrefix: "collées (",
    okPastedSkippedSuffix: "valeurs invalides/0/>max ignorées).",
    okPastedCleanSuffix: "collées avec succès.",
    okClearedPrefix: "Toutes les notes effacées dans",
    testLabel: "Interro",
    midtermLabel: "Mi-trimestre",
    examLabel: "Examen",
    defaultSubjectPrefix: "Matière",
    defaultLearnerPrefix: "Élève",
  },
  rw: {
    dismiss: "Hisha",
    confirmBtn: "Emeza",
    cancelBtn: "Hagarika",
    headingPrefix: "1. Kwandika Amanota",
    subtitlePrefix: "Inzego, amashuri n'amasomo wagenwe gusa muri",
    subtitleMiddle: "ni byo bigaragara hano (",
    subtitleSuffix: "byagenwe kuri",
    selectClassSubjectLabel: "Ishuri n'Isomo Wagenwe",
    noAssignedClassSubject: "Nta shuri n'isomo wagenwe bibonetse muri",
    completionRateSuffix: "",
    examCompletionRate: "Ikizamini",
    studentsCountLabel: "abanyeshuri",
    saveDraftBtn: "Bika Inyandiko",
    retrieveRecentBtn: "Garura Amanota Ashize",
    draftSavedOk: "Inyandiko y'amanota yabitswe kandi yoherejwe ku ndangamanota.",
    recentMarksRetrievedOk: "Amanota ashize yagaruwe neza.",
    noRecentMarksErr: "Nta manota ashize aboneka yo kugarura.",
    unsavedDraftBadge: "Hari ibitarabikwa",
    blockMarksBtn: "Funga Amanota",
    unblockMarksBtn: "Fungura Amanota",
    marksBlockedErr:
      "Kwandika amanota birafunze. Kanda 'Fungura Amanota' kugira ngo uhindure.",
    marksBlockedBanner: "Amanota arafunze ntashobora guhindurwa.",
    gridHelpBeforeEnter: "Kanda",
    gridHelpAfterEnter: "kugira ngo ujye mu gasanduku gakurikira. Kwandika",
    gridHelpZeroRule:
      "cyangwa amanota arenze ntarengwa birabujijwe; koresha",
    gridHelpAbsRule: "ku banyeshuri batasibye/batakoze (bibarwa nka 0).",
    copyBtn: "Koporora",
    cutBtn: "Kata",
    clearBtn: "Siba",
    confirmCopyMsgPrefix: "Emeza gukoporora amanota ya",
    confirmCopyMsgSuffix: "?",
    confirmCutMsgPrefix: "IBURIRA : Gukata",
    confirmClearMsgPrefix: "IBURIRA : Gusiba amanota yose ya",
    confirmDestructiveSuffix: "bizahanagura amanota y'iyi nkingi. Emeza ?",
    learnerHeader: "Amazina y'Umunyeshuri",
    maxColPrefix: "Ntarengwa /",
    noLearnersFound: "Nta banyeshuri babonetse muri",
    markAbsentTitle: "Shyiraho ko Yasibye (Ntiyakozemo)",
    absLabel: "ABS",
    footerAnalysisTitle: "Isesengura ry'Inkingi (Impuzandengo & /100)",
    avgLabel: "Impuz.:",
    avgOf100Label: "/100:",
    absentCountLabel: "Abasibye:",
    errZeroNotAllowed:
      "0 ntishobora kwandikwa nk'inota. Koresha 'ABS' niba umunyeshuri atakoze.",
    errExceedsMaxPrefix: "BIRABUJIJWE : Inota (",
    errExceedsMaxMiddle: ") rirenze ntarengwa (",
    errExceedsMaxForPrefix: ") kuri",
    errExceedsMaxInMiddle: "muri",
    errCopiedPrefix: "Amanota yose ya",
    errCopiedMiddle: "yakoporowe uko akurikirana (",
    errCopiedSuffix: "imirongo).",
    errCutPrefix: "Amanota yakuwe muri",
    errClipboardBlocked:
      "Uburenganzira bwo gukoporora bwahagaritswe na navigateur.",
    errClipboardEmpty: "Nta kintu kiri aho wakoporora.",
    okPastedPrefix: "Amanota ya",
    okPastedSkippedPrefix: "yashyizweho (",
    okPastedSkippedSuffix: "atemewe/0/>ntarengwa yasimbukiwe).",
    okPastedCleanSuffix: "yashyizweho neza.",
    okClearedPrefix: "Amanota yose yahanaguwe muri",
    testLabel: "Akazami",
    midtermLabel: "Igihembwe hagati",
    examLabel: "Ikizamini",
    defaultSubjectPrefix: "Isomo",
    defaultLearnerPrefix: "Umunyeshuri",
  },
  sw: {
    dismiss: "Funga",
    confirmBtn: "Thibitisha",
    cancelBtn: "Ghairi",
    headingPrefix: "1. Kusajili Alama",
    subtitlePrefix: "Ngazi, madarasa, na masomo uliyopangiwa pekee katika",
    subtitleMiddle: "yanaonekana hapa (",
    subtitleSuffix: "yamewekwa kwa",
    selectClassSubjectLabel: "Darasa na Somo Ulilopangiwa",
    noAssignedClassSubject:
      "Hakuna darasa na somo lililopangiwa lililopatikana katika",
    completionRateSuffix: "",
    examCompletionRate: "Mtihani",
    studentsCountLabel: "wanafunzi",
    saveDraftBtn: "Hifadhi Rasimu",
    retrieveRecentBtn: "Rejesha Alama za Hivi Karibuni",
    draftSavedOk: "Rasimu imehifadhiwa na kutumwa kwenye ripoti.",
    recentMarksRetrievedOk: "Alama za hivi karibuni zimerejeshwa.",
    noRecentMarksErr: "Hakuna alama za hivi karibuni za kurejesha.",
    unsavedDraftBadge: "Mabadiliko hayajahifadhiwa",
    blockMarksBtn: "Zuia Alama",
    unblockMarksBtn: "Fungua Alama",
    marksBlockedErr:
      "Uingizaji wa alama umezuiwa. Bonyeza 'Fungua Alama' ili kuhariri.",
    marksBlockedBanner: "Alama zimezuiwa kwa sasa.",
    gridHelpBeforeEnter: "Bonyeza",
    gridHelpAfterEnter: "kwenda kwenye kisanduku kinachofuata. Kuandika",
    gridHelpZeroRule:
      "au alama zinazozidi kiwango cha juu kumezuiwa; tumia",
    gridHelpAbsRule: "kwa wanafunzi wasiofanya (huhesabiwa 0 kwenye ripoti).",
    copyBtn: "Nakili",
    cutBtn: "Kata",
    clearBtn: "Futa",
    confirmCopyMsgPrefix: "Thibitisha kunakili alama za",
    confirmCopyMsgSuffix: "?",
    confirmCutMsgPrefix: "ONYO : Kukata",
    confirmClearMsgPrefix: "ONYO : Kufuta alama zote za",
    confirmDestructiveSuffix: "kutafuta alama za safu hii. Thibitisha?",
    learnerHeader: "Jina la Mwanafunzi",
    maxColPrefix: "Juu /",
    noLearnersFound: "Hakuna wanafunzi waliopatikana katika",
    markAbsentTitle: "Weka Hakufanya (Hayupo)",
    absLabel: "ABS",
    footerAnalysisTitle: "Uchambuzi wa Safu (Wastani & /100)",
    avgLabel: "Wast.:",
    avgOf100Label: "/100:",
    absentCountLabel: "Wasiofika:",
    errZeroNotAllowed:
      "0 hairuhusiwi kama alama iliyoandikwa. Tumia 'ABS' ikiwa mwanafunzi hakufanya.",
    errExceedsMaxPrefix: "IMEZUIWA : Alama (",
    errExceedsMaxMiddle: ") imezidi kiwango cha juu (",
    errExceedsMaxForPrefix: ") kwa",
    errExceedsMaxInMiddle: "katika",
    errCopiedPrefix: "Zimenakiliwa alama zote za",
    errCopiedMiddle: "kwa mpangilio (",
    errCopiedSuffix: "mistari).",
    errCutPrefix: "Alama zimekatwa kutoka",
    errClipboardBlocked: "Ufikiaji wa ubao wa kunakili umezuiwa na kivinjari.",
    errClipboardEmpty: "Ubao wa kunakili hauna kitu.",
    okPastedPrefix: "Alama za",
    okPastedSkippedPrefix: "zimebandikwa (",
    okPastedSkippedSuffix: "thamani zisizo sahihi/0/>juu zimerukwa).",
    okPastedCleanSuffix: "zimebandikwa kwa mafanikio.",
    okClearedPrefix: "Zimefutwa alama zote katika",
    testLabel: "Jaribio",
    midtermLabel: "Muhula wa kati",
    examLabel: "Mtihani",
    defaultSubjectPrefix: "Somo",
    defaultLearnerPrefix: "Mwanafunzi",
  },
};

const ALERT_DURATION_MS = 6000;

function getSlotNumericValue(cell: CellScore | undefined): number {
  if (!cell || cell.absent) return 0;
  if (
    typeof cell.value === "number" &&
    Number.isFinite(cell.value) &&
    cell.value > 0
  ) {
    return Math.round(cell.value * 10) / 10;
  }
  return 0;
}

function buildLinkedMarkPayload(params: {
  schoolId: string;
  studentId: string;
  subjectId: string;
  subjectName: string;
  classStream: string;
  level: LevelKey;
  term: string;
  academicYear: string;
  slots: Record<string, CellScore>;
  midtermCountForLevel: number;
  updatedAt: string;
}): MarkRecord & Record<string, unknown> {
  const {
    schoolId,
    studentId,
    subjectId,
    subjectName,
    classStream,
    level,
    term,
    academicYear,
    slots,
    midtermCountForLevel,
    updatedAt,
  } = params;

  const activeNums = ([1, 2, 3] as const).filter(
    (n) => n <= midtermCountForLevel
  );

  const totalTests =
    Math.round(
      activeNums.reduce((sum, n) => sum + getSlotNumericValue(slots[`test_${n}`]), 0) * 10
    ) / 10;
  const totalMidterms =
    Math.round(
      activeNums.reduce(
        (sum, n) => sum + getSlotNumericValue(slots[`midterm_${n}`]),
        0
      ) * 10
    ) / 10;
  const examsVal = getSlotNumericValue(slots.exam);

  const midterm1Combined =
    Math.round(
      (getSlotNumericValue(slots.test_1) + getSlotNumericValue(slots.midterm_1)) * 10
    ) / 10;
  const midterm2Combined =
    Math.round(
      (getSlotNumericValue(slots.test_2) + getSlotNumericValue(slots.midterm_2)) * 10
    ) / 10;
  const midterm3Combined =
    Math.round(
      (getSlotNumericValue(slots.test_3) + getSlotNumericValue(slots.midterm_3)) * 10
    ) / 10;

  const combinedScore =
    Math.round((totalTests + totalMidterms + examsVal) * 10) / 10;

  return {
    id: `${schoolId}_${studentId}_${subjectId}_${term}`,
    studentId,
    subjectId,
    subjectName,
    classStream,
    level,
    term,
    academicYear,
    slots,
    tests: totalTests,
    midterms: totalMidterms,
    midterm1: midterm1Combined,
    midterm2: midterm2Combined,
    midterm3: midterm3Combined,
    exams: examsVal,
    score: combinedScore,
    assessmentType: examsVal > 0 ? "end_of_term" : "midterm",
    updatedAt,
  };
}

function getChronologicalClassRank(className: string): number {
  const s = className.toUpperCase();
  if (/\bBABY\b/.test(s)) return 10;
  if (/\bMIDDLE\b/.test(s)) return 20;
  if (/\bTOP\b|\bPRE-?PRIMARY\b|\bNURSERY\b/.test(s)) return 30;
  const pMatch =
    s.match(/\bP\s*([1-6])\b/) ||
    s.match(/\bPRIMARY\s*(?:ONE|TWO|THREE|FOUR|FIVE|SIX|[1-6])\b/);
  if (pMatch) {
    const wordMap: Record<string, number> = {
      ONE: 1,
      TWO: 2,
      THREE: 3,
      FOUR: 4,
      FIVE: 5,
      SIX: 6,
    };
    const token = pMatch[1] || pMatch[0].split(/\s+/).pop() || "";
    const num = wordMap[token] || Number(token) || 0;
    if (num >= 1 && num <= 6) return 100 + num * 10;
  }
  const sMatch = s.match(/\b(?:S|SENIOR|FORM)\s*([1-6])\b/);
  if (sMatch) {
    const num = Number(sMatch[1]) || 0;
    if (num >= 1 && num <= 6) return 200 + num * 10;
  }
  return 500;
}

function compareClassNamesChronologically(a: string, b: string): number {
  const rankDiff = getChronologicalClassRank(a) - getChronologicalClassRank(b);
  if (rankDiff !== 0) return rankDiff;
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

function extractClassGradeToken(label: string): string {
  const s = String(label || "").toUpperCase();
  const pMatch =
    s.match(/\bP\s*([1-6])\b/) ||
    s.match(/\bPRIMARY\s*(?:ONE|TWO|THREE|FOUR|FIVE|SIX|[1-6])\b/);
  if (pMatch) {
    const wordMap: Record<string, string> = {
      ONE: "1",
      TWO: "2",
      THREE: "3",
      FOUR: "4",
      FIVE: "5",
      SIX: "6",
    };
    const token = pMatch[1] || pMatch[0].split(/\s+/).pop() || "";
    const digit = wordMap[token] || token;
    if (["1", "2", "3", "4", "5", "6"].includes(digit)) return `P${digit}`;
  }
  const sMatch = s.match(/\b(?:S|SENIOR|FORM)\s*([1-6])\b/);
  if (sMatch && sMatch[1]) return `S${sMatch[1]}`;
  return "";
}

function studentMatchesSelectedClass(
  student: StudentItem,
  selectedClass: string,
  selectedLevel: LevelKey
): boolean {
  if (!selectedClass) return false;
  const stuCls = String(student.classStream || "").trim();
  if (stuCls) {
    if (norm(stuCls) === norm(selectedClass)) return true;
    const stuToken = extractClassGradeToken(stuCls);
    const selToken = extractClassGradeToken(selectedClass);
    if (stuToken && selToken && stuToken === selToken) return true;
    return false;
  }
  const selToken = extractClassGradeToken(selectedClass);
  if (selToken && student.level === selectedLevel) return true;
  return false;
}

function isCellAccounted(cell: CellScore | undefined): boolean {
  if (!cell) return false;
  if (cell.absent) return true;
  return (
    typeof cell.value === "number" &&
    Number.isFinite(cell.value) &&
    cell.value > 0
  );
}

function buildColumnsForMidtermCount(
  count: number,
  labels: { testLabel: string; midtermLabel: string; examLabel: string }
): DynamicColumnDef[] {
  const safeCount = count === 1 || count === 2 || count === 3 ? count : 2;
  const cols: DynamicColumnDef[] = [];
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

function getColumnMaxMarks(
  sub: SubjectItem,
  col: DynamicColumnDef,
  totalCols: number
): number {
  const baseMax =
    typeof sub.maxMarks === "number" && sub.maxMarks > 0
      ? sub.maxMarks
      : (sub.testMax || 0) + (sub.midtermMax || 0) + (sub.examMax || 0) || 100;
  if (
    col.group === "exam" &&
    typeof sub.examMax === "number" &&
    sub.examMax > 0
  ) {
    return sub.examMax;
  }
  if (
    col.key.startsWith("test_") &&
    typeof sub.testMax === "number" &&
    sub.testMax > 0
  ) {
    return sub.testMax;
  }
  if (
    col.key.startsWith("midterm_") &&
    typeof sub.midtermMax === "number" &&
    sub.midtermMax > 0
  ) {
    return sub.midtermMax;
  }
  return Math.max(1, Math.round((baseMax / Math.max(1, totalCols)) * 10) / 10);
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function extractAssignedSubjectsFromRecord(
  rec: Record<string, unknown> | null | undefined,
  sessionSubs: string[]
): string[] {
  const collected: string[] = [];
  const pushItems = (val: unknown) => {
    if (Array.isArray(val)) {
      val.forEach((item) => {
        if (typeof item === "string" && item.trim()) {
          collected.push(item.trim());
        } else if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          const label = String(
            obj.name ?? obj.subjectName ?? obj.title ?? obj.label ?? ""
          ).trim();
          if (label) collected.push(label);
        }
      });
    } else if (typeof val === "string" && val.trim()) {
      val
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((s) => collected.push(s));
    }
  };
  if (rec) {
    pushItems(rec.assignedSubjects);
    pushItems(rec.subjects);
    pushItems(rec.lessons);
    pushItems(rec.subjectNames);
    pushItems(rec.taughtSubjects);
  }
  if (collected.length === 0) {
    pushItems(sessionSubs);
  }
  return Array.from(new Set(collected));
}

function normalizeSnapshot(raw: unknown): MarksSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawGrid =
    obj.gridScores && typeof obj.gridScores === "object"
      ? (obj.gridScores as Record<string, unknown>)
      : {};
  const rawDrafts =
    obj.inputDrafts && typeof obj.inputDrafts === "object"
      ? (obj.inputDrafts as Record<string, unknown>)
      : {};
  const gridScores: Record<string, Record<string, CellScore>> = {};
  for (const [stuId, colsObj] of Object.entries(rawGrid)) {
    if (!colsObj || typeof colsObj !== "object") continue;
    gridScores[stuId] = {};
    for (const [colKey, cellObj] of Object.entries(
      colsObj as Record<string, unknown>
    )) {
      const c = (cellObj || {}) as Record<string, unknown>;
      const numVal =
        typeof c.value === "number" && Number.isFinite(c.value) ? c.value : null;
      gridScores[stuId][colKey] = {
        value: numVal,
        absent: Boolean(c.absent),
      };
    }
  }
  const inputDrafts: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawDrafts)) {
    inputDrafts[k] = typeof v === "string" ? v : "";
  }
  return { gridScores, inputDrafts };
}

export default function TeacherRegisteringMarks({
  session,
}: TeacherRegisteringMarksProps) {
  const { teacherId, teacherName } = session;
  const schoolId = (session.schoolId || "ngs").toLowerCase();
  const lang = usePortalLanguage(schoolId);
  const t = MARKS_COPY[lang];

  const [statusBanner, setStatusBanner] = useState<{
    type: "ok" | "err" | "warn";
    text: string;
  } | null>(null);
  const [cellAlerts, setCellAlerts] = useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [isMarksBlocked, setIsMarksBlocked] = useState<boolean>(false);
  const [hasUnsavedDraft, setHasUnsavedDraft] = useState<boolean>(false);
  const [recentSnapshot, setRecentSnapshot] = useState<MarksSnapshot | null>(
    null
  );
  const [activeTerm, setActiveTerm] = useState<string>("TERM 1");
  const [academicYear, setAcademicYear] = useState<string>("2026-2027");
  const [levelsConfig, setLevelsConfig] = useState<Record<LevelKey, LevelConfig>>({
    nursery: { enabled: true, language: "English", midtermsCount: 1 },
    primary: { enabled: true, language: "English", midtermsCount: 2 },
    oLevel: { enabled: false, language: "English", midtermsCount: 2 },
    aLevel: { enabled: false, language: "English", midtermsCount: 2 },
  });
  const [classesList, setClassesList] = useState<ClassStream[]>([]);
  const [subjectsList, setSubjectsList] = useState<SubjectItem[]>([]);
  const [studentsList, setStudentsList] = useState<StudentItem[]>([]);
  const [marksList, setMarksList] = useState<MarkRecord[]>([]);
  const [allocationsList, setAllocationsList] = useState<TeacherAllocationRecord[]>(
    []
  );
  const [matchedStaffRecord, setMatchedStaffRecord] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [teacherAssignedClasses, setTeacherAssignedClasses] = useState<string[]>(
    session.assignedClasses || []
  );
  const [teacherAssignedSubjects, setTeacherAssignedSubjects] = useState<
    string[]
  >(session.assignedSubjects || []);
  const [selectedLevel, setSelectedLevel] = useState<LevelKey>(
    session.assignedLevels[0] || "primary"
  );
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [gridScores, setGridScores] = useState<
    Record<string, Record<string, CellScore>>
  >({});
  const [inputDrafts, setInputDrafts] = useState<Record<string, string>>({});

  const cellInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const hydratedContextRef = useRef<string>("");
  const activeSubjectIdRef = useRef<string>("");
  const activeTermRef = useRef<string>(activeTerm);
  const statusTimerRef = useRef<number | null>(null);
  const cellAlertTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    activeTermRef.current = activeTerm;
  }, [activeTerm]);

  const clearStatusBanner = useCallback(() => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusBanner(null);
  }, []);

  const notify = useCallback((type: "ok" | "err" | "warn", text: string) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusBanner({ type, text });
    statusTimerRef.current = window.setTimeout(() => {
      setStatusBanner(null);
      statusTimerRef.current = null;
    }, ALERT_DURATION_MS);
  }, []);

  const showCellAlert = useCallback(
    (cellKey: string, msg: string) => {
      if (cellAlertTimersRef.current[cellKey]) {
        window.clearTimeout(cellAlertTimersRef.current[cellKey]);
      }
      setCellAlerts((prev) => ({ ...prev, [cellKey]: msg }));
      notify("err", msg);
      cellAlertTimersRef.current[cellKey] = window.setTimeout(() => {
        delete cellAlertTimersRef.current[cellKey];
        setCellAlerts((prev) => {
          if (!prev[cellKey]) return prev;
          const copy = { ...prev };
          delete copy[cellKey];
          return copy;
        });
      }, ALERT_DURATION_MS);
    },
    [notify]
  );

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      Object.values(cellAlertTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  const captureSnapshot = useCallback(
    (
      scores: Record<string, Record<string, CellScore>>,
      drafts: Record<string, string>
    ): MarksSnapshot => ({
      gridScores: JSON.parse(JSON.stringify(scores || {})),
      inputDrafts: { ...(drafts || {}) },
    }),
    []
  );

  const saveRecentSnapshotToStorage = useCallback(
    (snap: MarksSnapshot) => {
      setRecentSnapshot(snap);
      const subId = activeSubjectIdRef.current;
      const termVal = activeTermRef.current;
      if (typeof window !== "undefined" && selectedClass && subId) {
        const snapKey = `school_recent_marks_${schoolId}_${selectedClass}_${subId}_${termVal}`;
        localStorage.setItem(snapKey, JSON.stringify(snap));
      }
    },
    [schoolId, selectedClass]
  );

  const loadSchoolMarksData = useCallback(() => {
    if (typeof window === "undefined" || !schoolId) return;

    setActiveTerm(
      localStorage.getItem(`school_active_term_${schoolId}`) || "TERM 1"
    );
    setAcademicYear(
      localStorage.getItem(`school_academic_year_${schoolId}`) || "2026-2027"
    );

    const rawStaff =
      localStorage.getItem(`school_staff_directory_${schoolId}`) ||
      localStorage.getItem(`school_teachers_${schoolId}`) ||
      localStorage.getItem(`school_staff_${schoolId}`);
    let matchedStaff: Record<string, unknown> | null = null;
    if (rawStaff) {
      try {
        const parsed = JSON.parse(rawStaff);
        if (Array.isArray(parsed)) {
          matchedStaff =
            parsed.find(
              (m: Record<string, unknown>) =>
                (teacherId && norm(String(m.id ?? "")) === norm(teacherId)) ||
                (teacherName &&
                  norm(String(m.name ?? m.fullName ?? "")) === norm(teacherName))
            ) || null;
        }
      } catch {}
    }
    setMatchedStaffRecord(matchedStaff);

    let parsedAllocations: TeacherAllocationRecord[] = [];
    const rawAllocations = localStorage.getItem(
      `school_teacher_allocations_${schoolId}`
    );
    if (rawAllocations) {
      try {
        const arr = JSON.parse(rawAllocations);
        if (Array.isArray(arr)) {
          parsedAllocations = arr;
        }
      } catch {}
    }
    setAllocationsList(parsedAllocations);

    const resolvedSubs = extractAssignedSubjectsFromRecord(
      matchedStaff,
      session.assignedSubjects || []
    );
    setTeacherAssignedSubjects(resolvedSubs);

    const rawStaffCls =
      matchedStaff?.assignedClasses ??
      matchedStaff?.assignedClassStream ??
      matchedStaff?.assignedClass ??
      matchedStaff?.classStream ??
      session.assignedClasses;
    if (Array.isArray(rawStaffCls)) {
      const cleaned = rawStaffCls.map(String).filter(Boolean);
      if (cleaned.length > 0) setTeacherAssignedClasses(cleaned);
    } else if (typeof rawStaffCls === "string" && rawStaffCls.trim()) {
      setTeacherAssignedClasses(
        rawStaffCls
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      );
    }

    const deletedRaw = localStorage.getItem(
      `school_deleted_classes_${schoolId}`
    );
    const deletedSet = new Set<string>();
    if (deletedRaw) {
      try {
        const arr = JSON.parse(deletedRaw);
        if (Array.isArray(arr)) {
          arr.forEach((x: unknown) => deletedSet.add(norm(String(x))));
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
              (c: Record<string, unknown>) =>
                !deletedSet.has(norm(String(c.name ?? c.className ?? "")))
            )
            .map((c: Record<string, unknown>, idx: number) => ({
              id: String(c.id ?? `cls_${idx}`),
              level: (parseLevelKey(String(c.level ?? "")) ||
                "primary") as LevelKey,
              name: String(c.name ?? c.className ?? ""),
            }));
        }
      } catch {}
    }
    setClassesList(parsedClasses);

    let optionalMaxMap: Record<string, Record<string, unknown>> = {};
    const rawOptionalMax =
      localStorage.getItem(`school_subject_max_marks_${schoolId}`) ||
      localStorage.getItem(`school_level_subject_max_${schoolId}`);
    if (rawOptionalMax) {
      try {
        optionalMaxMap = JSON.parse(rawOptionalMax) || {};
      } catch {}
    }

    let parsedSubjects: SubjectItem[] = [];
    const rawSubs = localStorage.getItem(`school_subjects_${schoolId}`);
    if (rawSubs) {
      try {
        const arr = JSON.parse(rawSubs);
        if (Array.isArray(arr)) {
          parsedSubjects = arr
            .filter(
              (s: Record<string, unknown>) =>
                !deletedSet.has(
                  norm(String(s.classStream ?? s.className ?? ""))
                )
            )
            .map((s: Record<string, unknown>, idx: number) => {
              const subId = String(s.id ?? s.subjectId ?? `sub_${idx}`);
              const subName = String(
                s.name ??
                  s.subjectName ??
                  `${t.defaultSubjectPrefix} ${idx + 1}`
              );
              const extra =
                optionalMaxMap[subId] || optionalMaxMap[norm(subName)] || {};
              const numOrUndef = (v: unknown) =>
                v !== undefined &&
                v !== null &&
                v !== "" &&
                Number.isFinite(Number(v))
                  ? Number(v)
                  : undefined;
              return {
                id: subId,
                level: (parseLevelKey(String(s.level ?? "")) ||
                  parseLevelKey(String(s.classStream ?? "")) ||
                  "primary") as LevelKey,
                classStream: String(s.classStream ?? s.className ?? ""),
                name: subName,
                testMax: numOrUndef(
                  s.testMax ?? s.testsMax ?? extra.testsMax
                ),
                midtermMax: numOrUndef(
                  s.midtermMax ?? s.midtermsMax ?? extra.midtermsMax
                ),
                examMax: numOrUndef(
                  s.examMax ?? s.examsMax ?? extra.examsMax
                ),
                maxMarks:
                  numOrUndef(
                    s.maxMarks ??
                      s.totalMax ??
                      s.maxScore ??
                      s.outOf ??
                      extra.maxMarks
                  ) ?? 100,
              };
            });
        }
      } catch {}
    }
    setSubjectsList(parsedSubjects);

    let parsedStudents: StudentItem[] = [];
    const rawStu =
      localStorage.getItem(`school_students_${schoolId}`) ||
      localStorage.getItem(`school_learners_${schoolId}`);
    if (rawStu) {
      try {
        const arr = JSON.parse(rawStu);
        if (Array.isArray(arr)) {
          parsedStudents = arr.map((st: Record<string, unknown>, idx: number) => ({
            id: String(st.id ?? st.studentId ?? `stu_${idx}`),
            fullName: String(
              st.name ??
                st.fullName ??
                st.studentName ??
                `${t.defaultLearnerPrefix} ${idx + 1}`
            ),
            classStream: String(
              st.classStream ?? st.className ?? st.class ?? st.stream ?? ""
            ),
            level: parseLevelKey(String(st.level ?? "")) || undefined,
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
  }, [
    schoolId,
    teacherId,
    teacherName,
    session.assignedClasses,
    session.assignedSubjects,
    t.defaultSubjectPrefix,
    t.defaultLearnerPrefix,
  ]);

  useEffect(() => {
    loadSchoolMarksData();
    const sync = () => loadSchoolMarksData();
    window.addEventListener("storage", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
    };
  }, [loadSchoolMarksData]);

  const teacherAllocations = useMemo(() => {
    const matchedId = norm(String(matchedStaffRecord?.id ?? teacherId ?? ""));
    const matchedName = norm(
      String(matchedStaffRecord?.name ?? teacherName ?? "")
    );
    return allocationsList.filter((a) => {
      const aTid = norm(String(a.teacherId ?? ""));
      const aTname = norm(String(a.teacherName ?? ""));
      return (
        (matchedId && aTid === matchedId) ||
        (matchedName && aTname === matchedName)
      );
    });
  }, [allocationsList, matchedStaffRecord, teacherId, teacherName]);

  const registeredLevels = useMemo(() => {
    const found = new Set<LevelKey>();
    const staffLevels = Array.isArray(matchedStaffRecord?.levels)
      ? (matchedStaffRecord.levels as unknown[])
      : [];
    for (const rawLvl of [...staffLevels, ...(session.assignedLevels || [])]) {
      const parsed = parseLevelKey(String(rawLvl ?? ""));
      if (parsed && levelsConfig[parsed]?.enabled !== false) {
        found.add(parsed);
      }
    }
    for (const alloc of teacherAllocations) {
      const parsed =
        parseLevelKey(String(alloc.level ?? "")) ||
        parseLevelKey(String(alloc.classStream ?? ""));
      if (parsed && levelsConfig[parsed]?.enabled !== false) {
        found.add(parsed);
      }
    }
    for (const cName of teacherAssignedClasses) {
      const clsMatch = classesList.find((c) => norm(c.name) === norm(cName));
      if (clsMatch && levelsConfig[clsMatch.level]?.enabled !== false) {
        found.add(clsMatch.level);
      } else {
        const inferred = parseLevelKey(cName);
        if (inferred && levelsConfig[inferred]?.enabled !== false) {
          found.add(inferred);
        }
      }
    }
    if (found.size === 0) {
      (Object.keys(LEVEL_LABELS) as LevelKey[]).forEach((k) => {
        if (levelsConfig[k]?.enabled) found.add(k);
      });
    }
    return Array.from(found);
  }, [
    matchedStaffRecord,
    session.assignedLevels,
    teacherAllocations,
    teacherAssignedClasses,
    classesList,
    levelsConfig,
  ]);

  useEffect(() => {
    if (
      registeredLevels.length > 0 &&
      !registeredLevels.includes(selectedLevel)
    ) {
      setSelectedLevel(registeredLevels[0]);
    }
  }, [registeredLevels, selectedLevel]);

  const assignedClassSubjectOptions = useMemo<AssignedClassSubjectOption[]>(() => {
    const levelAllocs = teacherAllocations.filter((a) => {
      const clsObj = classesList.find(
        (c) => norm(c.name) === norm(String(a.classStream ?? ""))
      );
      const lvl =
        parseLevelKey(String(a.level ?? "")) ||
        clsObj?.level ||
        parseLevelKey(String(a.classStream ?? "")) ||
        "primary";
      return lvl === selectedLevel && a.classStream && a.subjectName;
    });
    const options: AssignedClassSubjectOption[] = [];
    const seen = new Set<string>();
    for (const alloc of levelAllocs) {
      const className = String(alloc.classStream ?? "").trim();
      const subjectName = String(alloc.subjectName ?? "").trim();
      const matchedSub =
        subjectsList.find(
          (s) =>
            s.level === selectedLevel &&
            norm(s.name) === norm(subjectName) &&
            (!s.classStream || norm(s.classStream) === norm(className))
        ) ||
        subjectsList.find(
          (s) => s.level === selectedLevel && norm(s.name) === norm(subjectName)
        );
      const subId = matchedSub?.id || norm(subjectName);
      const key = `${norm(className)}__${norm(subjectName)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({
        optionKey: `${className}__${subId}`,
        className,
        subjectId: subId,
        subjectName: matchedSub?.name || subjectName,
        maxMarks: matchedSub?.maxMarks || 100,
      });
    }
    if (options.length === 0) {
      const levelClasses = teacherAssignedClasses.filter((cName) => {
        const clsObj = classesList.find((c) => norm(c.name) === norm(cName));
        const lvl = clsObj?.level || parseLevelKey(cName) || "primary";
        return lvl === selectedLevel;
      });
      const assignedNorms = teacherAssignedSubjects.map(norm).filter(Boolean);
      if (assignedNorms.length > 0 && levelClasses.length > 0) {
        for (const className of levelClasses) {
          const classSubjects = subjectsList.filter((sub) => {
            const sameLevel = sub.level === selectedLevel;
            const matchesClass =
              !sub.classStream || norm(sub.classStream) === norm(className);
            if (!sameLevel || !matchesClass) return false;
            return assignedNorms.includes(norm(sub.name));
          });
          for (const sub of classSubjects) {
            const key = `${norm(className)}__${norm(sub.name)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            options.push({
              optionKey: `${className}__${sub.id}`,
              className,
              subjectId: sub.id,
              subjectName: sub.name,
              maxMarks: sub.maxMarks || 100,
            });
          }
        }
      }
    }
    return options.sort((a, b) => {
      const clsCmp = compareClassNamesChronologically(a.className, b.className);
      if (clsCmp !== 0) return clsCmp;
      return a.subjectName.localeCompare(b.subjectName, undefined, {
        sensitivity: "base",
      });
    });
  }, [
    teacherAllocations,
    teacherAssignedClasses,
    teacherAssignedSubjects,
    classesList,
    selectedLevel,
    subjectsList,
  ]);

  useEffect(() => {
    if (assignedClassSubjectOptions.length === 0) {
      setSelectedClass("");
      setSelectedSubjectId("");
      return;
    }
    const stillValid = assignedClassSubjectOptions.some(
      (opt) =>
        norm(opt.className) === norm(selectedClass) &&
        opt.subjectId === selectedSubjectId
    );
    if (!stillValid) {
      setSelectedClass(assignedClassSubjectOptions[0].className);
      setSelectedSubjectId(assignedClassSubjectOptions[0].subjectId);
    }
  }, [assignedClassSubjectOptions, selectedClass, selectedSubjectId]);

  const activeSubject = useMemo(() => {
    const found =
      subjectsList.find(
        (s) =>
          s.id === selectedSubjectId &&
          (!s.classStream || norm(s.classStream) === norm(selectedClass))
      ) ||
      subjectsList.find((s) => s.id === selectedSubjectId) ||
      null;
    if (found) return found;
    const opt = assignedClassSubjectOptions.find(
      (o) =>
        norm(o.className) === norm(selectedClass) &&
        o.subjectId === selectedSubjectId
    );
    if (!opt) return null;
    return {
      id: opt.subjectId,
      level: selectedLevel,
      classStream: opt.className,
      name: opt.subjectName,
      maxMarks: opt.maxMarks,
    } as SubjectItem;
  }, [
    subjectsList,
    selectedSubjectId,
    selectedClass,
    assignedClassSubjectOptions,
    selectedLevel,
  ]);

  useEffect(() => {
    activeSubjectIdRef.current = activeSubject?.id || "";
  }, [activeSubject]);

  const midtermCountForLevel = useMemo(() => {
    const raw = Number(levelsConfig[selectedLevel]?.midtermsCount ?? 2);
    if (raw === 1) return 1;
    if (raw === 3) return 3;
    return 2;
  }, [levelsConfig, selectedLevel]);

  const dynamicColumns = useMemo(
    () =>
      buildColumnsForMidtermCount(midtermCountForLevel, {
        testLabel: t.testLabel,
        midtermLabel: t.midtermLabel,
        examLabel: t.examLabel,
      }),
    [midtermCountForLevel, t.testLabel, t.midtermLabel, t.examLabel]
  );

  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    return studentsList
      .filter((st) => studentMatchesSelectedClass(st, selectedClass, selectedLevel))
      .slice()
      .sort((a, b) =>
        String(a.fullName || "").localeCompare(
          String(b.fullName || ""),
          undefined,
          {
            sensitivity: "base",
            numeric: true,
          }
        )
      );
  }, [studentsList, selectedClass, selectedLevel]);

  const contextKey = useMemo(
    () =>
      `${selectedClass}__${activeSubject?.id || ""}__${activeTerm}__${
        classStudents.length
      }__${dynamicColumns.map((c) => c.key).join(",")}`,
    [selectedClass, activeSubject, activeTerm, classStudents.length, dynamicColumns]
  );

  useEffect(() => {
    if (!selectedClass || !activeSubject) {
      setGridScores({});
      setInputDrafts({});
      setCellAlerts({});
      setHasUnsavedDraft(false);
      setPendingAction(null);
      setRecentSnapshot(null);
      hydratedContextRef.current = "";
      return;
    }
    if (hydratedContextRef.current === contextKey) {
      return;
    }
    hydratedContextRef.current = contextKey;
    setCellAlerts({});
    setHasUnsavedDraft(false);
    setPendingAction(null);

    const existing = marksList.find(
      (m) =>
        norm(m.classStream) === norm(selectedClass) &&
        (m.subjectId === activeSubject.id ||
          norm(m.subjectName) === norm(activeSubject.name)) &&
        norm(m.term || activeTerm) === norm(activeTerm)
    );

    const nextGrid: Record<string, Record<string, CellScore>> = {};
    const nextDrafts: Record<string, string> = {};
    for (const stu of classStudents) {
      nextGrid[stu.id] = {};
      for (const col of dynamicColumns) {
        const savedSlot = existing?.slots?.[col.key];
        const cell: CellScore = savedSlot
          ? {
              value: savedSlot.value ?? null,
              absent: Boolean(savedSlot.absent),
            }
          : { value: null, absent: false };
        nextGrid[stu.id][col.key] = cell;
        nextDrafts[`${stu.id}__${col.key}`] = cell.absent
          ? t.absLabel
          : cell.value !== null && cell.value !== undefined
          ? String(cell.value)
          : "";
      }
    }
    setGridScores(nextGrid);
    setInputDrafts(nextDrafts);

    if (typeof window !== "undefined") {
      const snapKey = `school_recent_marks_${schoolId}_${selectedClass}_${activeSubject.id}_${activeTerm}`;
      const savedSnap = localStorage.getItem(snapKey);
      if (savedSnap) {
        try {
          const parsedSnap = normalizeSnapshot(JSON.parse(savedSnap));
          if (parsedSnap) {
            setRecentSnapshot(parsedSnap);
            return;
          }
        } catch {}
      }
    }
    setRecentSnapshot(captureSnapshot(nextGrid, nextDrafts));
  }, [
    contextKey,
    selectedClass,
    activeSubject,
    classStudents,
    dynamicColumns,
    marksList,
    activeTerm,
    schoolId,
    t.absLabel,
    captureSnapshot,
  ]);

  const ensureUnlocked = useCallback(
    (cellKey?: string) => {
      if (isMarksBlocked) {
        if (cellKey) {
          showCellAlert(cellKey, t.marksBlockedErr);
        } else {
          notify("err", t.marksBlockedErr);
        }
        return false;
      }
      return true;
    },
    [isMarksBlocked, showCellAlert, notify, t.marksBlockedErr]
  );

  const handleSaveDraft = useCallback(() => {
    if (!selectedClass || !activeSubject || typeof window === "undefined")
      return;
    const snap = captureSnapshot(gridScores, inputDrafts);
    saveRecentSnapshotToStorage(snap);
    const nowIso = new Date().toISOString();

    const updatedRecords: MarkRecord[] = classStudents.map((stu) =>
      buildLinkedMarkPayload({
        schoolId,
        studentId: stu.id,
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        classStream: selectedClass,
        level: selectedLevel,
        term: activeTerm,
        academicYear,
        slots: gridScores[stu.id] || {},
        midtermCountForLevel,
        updatedAt: nowIso,
      })
    );

    setMarksList((prev) => {
      const filtered = prev.filter(
        (m) =>
          !(
            norm(m.classStream) === norm(selectedClass) &&
            (m.subjectId === activeSubject.id ||
              norm(m.subjectName) === norm(activeSubject.name)) &&
            norm(m.term || activeTerm) === norm(activeTerm)
          )
      );
      const merged = [...filtered, ...updatedRecords];
      localStorage.setItem(`school_marks_${schoolId}`, JSON.stringify(merged));
      window.dispatchEvent(new Event("marksUpdated"));
      window.dispatchEvent(new Event("schoolSettingsUpdated"));
      return merged;
    });
    setHasUnsavedDraft(false);
    notify("ok", t.draftSavedOk);
  }, [
    selectedClass,
    activeSubject,
    captureSnapshot,
    gridScores,
    inputDrafts,
    saveRecentSnapshotToStorage,
    classStudents,
    schoolId,
    selectedLevel,
    activeTerm,
    academicYear,
    midtermCountForLevel,
    notify,
    t.draftSavedOk,
  ]);

  const handleRetrieveRecentMarks = useCallback(() => {
    if (!ensureUnlocked()) return;
    let sourceSnap = recentSnapshot;
    if (
      !sourceSnap &&
      typeof window !== "undefined" &&
      selectedClass &&
      activeSubject
    ) {
      const snapKey = `school_recent_marks_${schoolId}_${selectedClass}_${activeSubject.id}_${activeTerm}`;
      const raw = localStorage.getItem(snapKey);
      if (raw) {
        try {
          sourceSnap = normalizeSnapshot(JSON.parse(raw));
        } catch {}
      }
    }
    if (!sourceSnap) {
      notify("err", t.noRecentMarksErr);
      return;
    }
    setGridScores(JSON.parse(JSON.stringify(sourceSnap.gridScores || {})));
    setInputDrafts({ ...(sourceSnap.inputDrafts || {}) });
    setCellAlerts({});
    setHasUnsavedDraft(true);
    notify("ok", t.recentMarksRetrievedOk);
  }, [
    ensureUnlocked,
    recentSnapshot,
    selectedClass,
    activeSubject,
    schoolId,
    activeTerm,
    notify,
    t.noRecentMarksErr,
    t.recentMarksRetrievedOk,
  ]);

  const handleCellChange = (
    studentId: string,
    col: DynamicColumnDef,
    rawVal: string
  ) => {
    const draftKey = `${studentId}__${col.key}`;
    if (!ensureUnlocked(draftKey) || !activeSubject) return;
    const maxAllowed = getColumnMaxMarks(
      activeSubject,
      col,
      dynamicColumns.length
    );
    const trimmed = rawVal.trim();
    if (trimmed === "") {
      if (!hasUnsavedDraft) {
        saveRecentSnapshotToStorage(captureSnapshot(gridScores, inputDrafts));
      }
      setCellAlerts((prev) => {
        if (!prev[draftKey]) return prev;
        const nextA = { ...prev };
        delete nextA[draftKey];
        return nextA;
      });
      setInputDrafts((prev) => ({ ...prev, [draftKey]: "" }));
      setGridScores((prev) => ({
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [col.key]: { value: null, absent: false },
        },
      }));
      setHasUnsavedDraft(true);
      return;
    }
    const upper = trimmed.toUpperCase();
    if (upper === "ABS" || upper === "N/A") {
      if (!hasUnsavedDraft) {
        saveRecentSnapshotToStorage(captureSnapshot(gridScores, inputDrafts));
      }
      setInputDrafts((prev) => ({ ...prev, [draftKey]: t.absLabel }));
      setGridScores((prev) => ({
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [col.key]: { value: null, absent: true },
        },
      }));
      setHasUnsavedDraft(true);
      return;
    }
    if (!/^\d*\.?\d*$/.test(trimmed)) {
      return;
    }
    const numeric = Number(trimmed);
    if (Number.isNaN(numeric)) {
      return;
    }
    if (trimmed === "0" || (numeric === 0 && !trimmed.includes("."))) {
      showCellAlert(draftKey, t.errZeroNotAllowed);
      return;
    }
    if (numeric > maxAllowed) {
      showCellAlert(
        draftKey,
        `${t.errExceedsMaxPrefix}${numeric}${t.errExceedsMaxMiddle}${maxAllowed}${t.errExceedsMaxForPrefix} ${activeSubject.name} ${t.errExceedsMaxInMiddle} ${col.label}.`
      );
      return;
    }
    if (!hasUnsavedDraft) {
      saveRecentSnapshotToStorage(captureSnapshot(gridScores, inputDrafts));
    }
    setCellAlerts((prev) => {
      if (!prev[draftKey]) return prev;
      const nextA = { ...prev };
      delete nextA[draftKey];
      return nextA;
    });
    setInputDrafts((prev) => ({ ...prev, [draftKey]: trimmed }));
    if (!trimmed.endsWith(".")) {
      setGridScores((prev) => ({
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [col.key]: { value: numeric, absent: false },
        },
      }));
      setHasUnsavedDraft(true);
    }
  };

  const applyPastedValuesToColumn = (
    col: DynamicColumnDef,
    rawText: string,
    startStudentIdx: number
  ) => {
    const firstKey =
      classStudents[startStudentIdx]
        ? `${classStudents[startStudentIdx].id}__${col.key}`
        : undefined;
    if (!ensureUnlocked(firstKey) || !activeSubject) return;
    const rows = rawText
      .split(/\r?\n/)
      .map((r) => r.split("\t")[0].trim())
      .filter((r, idx, arr) => !(idx === arr.length - 1 && r === ""));
    if (rows.length === 0) {
      notify("err", t.errClipboardEmpty);
      return;
    }
    saveRecentSnapshotToStorage(captureSnapshot(gridScores, inputDrafts));
    const maxAllowed = getColumnMaxMarks(
      activeSubject,
      col,
      dynamicColumns.length
    );
    let skippedZeroOrOver = 0;
    let pastedCount = 0;
    const nextGrid: Record<string, Record<string, CellScore>> = {
      ...gridScores,
    };
    const nextDrafts: Record<string, string> = { ...inputDrafts };
    rows.forEach((rawLine, offset) => {
      const targetIdx = startStudentIdx + offset;
      if (targetIdx >= classStudents.length) return;
      const stu = classStudents[targetIdx];
      const key = `${stu.id}__${col.key}`;
      const rawItem = rawLine.trim().toUpperCase();
      if (rawItem === "" || rawItem === "-") {
        nextGrid[stu.id] = {
          ...(nextGrid[stu.id] || {}),
          [col.key]: { value: null, absent: false },
        };
        nextDrafts[key] = "";
        return;
      }
      if (rawItem === "ABS" || rawItem === "N/A") {
        nextGrid[stu.id] = {
          ...(nextGrid[stu.id] || {}),
          [col.key]: { value: null, absent: true },
        };
        nextDrafts[key] = t.absLabel;
        pastedCount++;
        return;
      }
      const num = Number(rawItem);
      if (Number.isNaN(num) || num <= 0 || num > maxAllowed) {
        skippedZeroOrOver++;
        return;
      }
      nextGrid[stu.id] = {
        ...(nextGrid[stu.id] || {}),
        [col.key]: { value: num, absent: false },
      };
      nextDrafts[key] = String(num);
      pastedCount++;
    });
    setGridScores(nextGrid);
    setInputDrafts(nextDrafts);
    setHasUnsavedDraft(true);
    if (skippedZeroOrOver > 0) {
      notify(
        "ok",
        `${t.okPastedPrefix} ${pastedCount} ${col.label} ${t.okPastedSkippedPrefix}${skippedZeroOrOver} ${t.okPastedSkippedSuffix}`
      );
    } else {
      notify(
        "ok",
        `${t.okPastedPrefix} ${pastedCount} ${col.label} ${t.okPastedCleanSuffix}`
      );
    }
  };

  const handleCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    col: DynamicColumnDef,
    studentIdx: number
  ) => {
    const text = e.clipboardData.getData("text");
    if (!text) return;
    e.preventDefault();
    applyPastedValuesToColumn(col, text, studentIdx);
  };

  const toggleAbsentForStudentColumn = (
    studentId: string,
    col: DynamicColumnDef
  ) => {
    const draftKey = `${studentId}__${col.key}`;
    if (!ensureUnlocked(draftKey)) return;
    saveRecentSnapshotToStorage(captureSnapshot(gridScores, inputDrafts));
    const current = gridScores[studentId]?.[col.key] || {
      value: null,
      absent: false,
    };
    const nextAbsent = !current.absent;
    setInputDrafts((prev) => ({
      ...prev,
      [draftKey]: nextAbsent ? t.absLabel : "",
    }));
    setGridScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [col.key]: { value: null, absent: nextAbsent },
      },
    }));
    setHasUnsavedDraft(true);
  };

  const handleKeyDownCell = (
    e: React.KeyboardEvent<HTMLInputElement>,
    studentIdx: number,
    colIdx: number
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (studentIdx + 1 < classStudents.length) {
        const nextStudent = classStudents[studentIdx + 1];
        const nextCol = dynamicColumns[colIdx];
        cellInputRefs.current[`${nextStudent.id}__${nextCol.key}`]?.focus();
      } else if (colIdx + 1 < dynamicColumns.length) {
        const firstStudent = classStudents[0];
        const nextCol = dynamicColumns[colIdx + 1];
        cellInputRefs.current[`${firstStudent.id}__${nextCol.key}`]?.focus();
      }
    }
  };

  const clearColumnDraftValues = useCallback(
    (col: DynamicColumnDef, message: string) => {
      saveRecentSnapshotToStorage(captureSnapshot(gridScores, inputDrafts));
      setGridScores((prevGrid) => {
        const nextGrid: Record<string, Record<string, CellScore>> = {
          ...prevGrid,
        };
        for (const stu of classStudents) {
          nextGrid[stu.id] = {
            ...(nextGrid[stu.id] || {}),
            [col.key]: { value: null, absent: false },
          };
        }
        return nextGrid;
      });
      setInputDrafts((prevDrafts) => {
        const nextDrafts: Record<string, string> = { ...prevDrafts };
        for (const stu of classStudents) {
          nextDrafts[`${stu.id}__${col.key}`] = "";
        }
        return nextDrafts;
      });
      setHasUnsavedDraft(true);
      notify("ok", message);
    },
    [
      saveRecentSnapshotToStorage,
      captureSnapshot,
      gridScores,
      inputDrafts,
      classStudents,
      notify,
    ]
  );

  const getColumnLines = useCallback(
    (col: DynamicColumnDef) =>
      classStudents.map((stu) => {
        const cell = gridScores[stu.id]?.[col.key];
        if (!cell) return "";
        if (cell.absent) return t.absLabel;
        if (cell.value !== null && cell.value !== undefined)
          return String(cell.value);
        return inputDrafts[`${stu.id}__${col.key}`] || "";
      }),
    [classStudents, gridScores, inputDrafts, t.absLabel]
  );

  const executeCopyColumn = async (col: DynamicColumnDef) => {
    const lines = getColumnLines(col);
    const copied = await copyTextWithFallback(lines.join("\n"));
    if (copied) {
      notify(
        "ok",
        `${t.errCopiedPrefix} ${col.label} ${t.errCopiedMiddle}${lines.length} ${t.errCopiedSuffix}`
      );
    } else {
      notify("err", t.errClipboardBlocked);
    }
  };

  const executeCutColumn = async (col: DynamicColumnDef) => {
    const lines = getColumnLines(col);
    const copied = await copyTextWithFallback(lines.join("\n"));
    clearColumnDraftValues(
      col,
      copied
        ? `${t.errCutPrefix} ${col.label}.`
        : `${t.errCutPrefix} ${col.label} (${t.errClipboardBlocked})`
    );
  };

  const executeClearColumn = (col: DynamicColumnDef) => {
    clearColumnDraftValues(col, `${t.okClearedPrefix} ${col.label}.`);
  };

  const requestColumnAction = (
    type: "copy" | "cut" | "clear",
    col: DynamicColumnDef
  ) => {
    if ((type === "cut" || type === "clear") && !ensureUnlocked()) return;
    setPendingAction({ type, col });
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    if (action.type === "copy") {
      await executeCopyColumn(action.col);
    } else if (action.type === "cut") {
      await executeCutColumn(action.col);
    } else if (action.type === "clear") {
      executeClearColumn(action.col);
    }
  };

  const columnAnalysis = useMemo(() => {
    const stats: Record<
      string,
      {
        enteredCount: number;
        absentCount: number;
        maxPerStudent: number;
        completionPct: number;
        avgScore: number;
        avgOf100: number;
      }
    > = {};
    const totalLearners = classStudents.length;
    for (const col of dynamicColumns) {
      const maxPerStudent = activeSubject
        ? getColumnMaxMarks(activeSubject, col, dynamicColumns.length)
        : 20;
      let enteredCount = 0;
      let absentCount = 0;
      let totalEarned = 0;
      for (const stu of classStudents) {
        const cell = gridScores[stu.id]?.[col.key];
        if (cell?.absent) {
          absentCount++;
        } else if (
          cell &&
          typeof cell.value === "number" &&
          cell.value > 0
        ) {
          enteredCount++;
          totalEarned += cell.value;
        }
      }
      const accountedLearners = enteredCount + absentCount;
      const completionPct =
        totalLearners > 0
          ? Math.round((accountedLearners / totalLearners) * 1000) / 10
          : 0;
      const avgScore =
        enteredCount > 0
          ? Math.round((totalEarned / enteredCount) * 100) / 100
          : 0;
      const avgOf100 =
        enteredCount > 0 && maxPerStudent > 0
          ? Math.round(((avgScore / maxPerStudent) * 100) * 100) / 100
          : 0;
      stats[col.key] = {
        enteredCount,
        absentCount,
        maxPerStudent,
        completionPct,
        avgScore,
        avgOf100,
      };
    }
    return stats;
  }, [classStudents, dynamicColumns, gridScores, activeSubject]);

  const completionBoxes = useMemo(() => {
    const optionsToEvaluate =
      assignedClassSubjectOptions.length > 0
        ? assignedClassSubjectOptions
        : selectedClass && activeSubject
        ? [
            {
              optionKey: `${selectedClass}__${activeSubject.id}`,
              className: selectedClass,
              subjectId: activeSubject.id,
              subjectName: activeSubject.name,
              maxMarks: activeSubject.maxMarks || 100,
            },
          ]
        : [];
    return dynamicColumns.map((col) => {
      let totalExpectedCells = 0;
      let totalAccountedCells = 0;
      for (const opt of optionsToEvaluate) {
        const isCurrentActive =
          norm(opt.className) === norm(selectedClass) &&
          activeSubject &&
          (opt.subjectId === activeSubject.id ||
            norm(opt.subjectName) === norm(activeSubject.name));
        const optStudents = isCurrentActive
          ? classStudents
          : studentsList.filter((st) =>
              studentMatchesSelectedClass(st, opt.className, selectedLevel)
            );
        if (optStudents.length === 0) continue;
        const savedRecord = marksList.find(
          (m) =>
            norm(m.classStream) === norm(opt.className) &&
            (m.subjectId === opt.subjectId ||
              norm(m.subjectName) === norm(opt.subjectName)) &&
            norm(m.term || activeTerm) === norm(activeTerm)
        );
        totalExpectedCells += optStudents.length;
        for (const stu of optStudents) {
          const cell = isCurrentActive
            ? gridScores[stu.id]?.[col.key]
            : savedRecord?.slots?.[col.key];
          if (isCellAccounted(cell)) {
            totalAccountedCells++;
          }
        }
      }
      const rate =
        totalExpectedCells > 0
          ? Math.round((totalAccountedCells / totalExpectedCells) * 1000) / 10
          : 0;
      return {
        key: col.key,
        label: col.label,
        rate,
      };
    });
  }, [
    assignedClassSubjectOptions,
    selectedClass,
    activeSubject,
    dynamicColumns,
    classStudents,
    studentsList,
    selectedLevel,
    marksList,
    activeTerm,
    gridScores,
  ]);

  const activeSelectValue =
    selectedClass && selectedSubjectId
      ? `${selectedClass}__${selectedSubjectId}`
      : "";

  return (
    <div className="space-y-3 rounded-3xl bg-gradient-to-br from-sky-300 via-sky-200 to-cyan-200 p-3 sm:p-4 border-2 border-sky-500/80 shadow-inner">
      {/* LEVEL & ASSIGNED CLASS + SUBJECT DROPDOWN */}
      <div className="bg-sky-200/85 rounded-3xl border-2 border-slate-900 p-4 shadow-sm space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black uppercase text-slate-950">
              {t.headingPrefix} ({activeTerm} • {academicYear})
            </h2>
            <p className="text-xs font-medium text-slate-800">
              {t.subtitlePrefix} <strong>{session.schoolName}</strong>{" "}
              {t.subtitleMiddle}
              {midtermCountForLevel} {t.subtitleSuffix}{" "}
              {LEVEL_LABELS[selectedLevel]}).
            </p>
          </div>
          {registeredLevels.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-sky-300/85 p-1 rounded-2xl border border-sky-500">
              {registeredLevels.map((lvl) => {
                const isSel = selectedLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                      isSel
                        ? "bg-indigo-700 text-white shadow"
                        : "text-slate-900 hover:bg-sky-400/50"
                    }`}
                  >
                    {LEVEL_LABELS[lvl]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="space-y-1 pt-0.5">
          <label
            htmlFor="teacher-assigned-class-subject-select"
            className="block text-[10px] font-black uppercase text-sky-950"
          >
            {t.selectClassSubjectLabel}
          </label>
          {assignedClassSubjectOptions.length === 0 ? (
            <div className="text-xs font-bold text-amber-950 bg-amber-100 border border-amber-400 rounded-xl px-3 py-1.5 w-fit">
              {t.noAssignedClassSubject} {LEVEL_LABELS[selectedLevel]}.
            </div>
          ) : (
            <select
              id="teacher-assigned-class-subject-select"
              value={activeSelectValue}
              onChange={(e) => {
                const [clsName, subId] = e.target.value.split("__");
                setSelectedClass(clsName || "");
                setSelectedSubjectId(subId || "");
              }}
              className="w-fit min-w-[220px] max-w-xs px-3 py-2 rounded-xl border-2 border-slate-900 bg-slate-950 text-amber-300 text-xs font-black shadow cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              {assignedClassSubjectOptions.map((opt) => (
                <option
                  key={opt.optionKey}
                  value={opt.optionKey}
                  className="bg-slate-900 text-white font-bold"
                >
                  ({opt.className}) {opt.subjectName}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* COMPLETION RATE BOXES */}
      <div className="flex flex-wrap items-center gap-1.5">
        {completionBoxes.map((item) => {
          const isComplete = item.rate >= 100;
          return (
            <div
              key={item.key}
              className={`rounded-lg px-2 py-1 min-w-[78px] border transition-colors ${
                isComplete
                  ? "bg-emerald-700 border-emerald-950 text-white shadow-sm"
                  : "bg-amber-100 border-amber-600 text-amber-950 shadow-2xs"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[9px] font-black uppercase leading-none">
                <span className="truncate">{item.label}</span>
                <span>{item.rate}%</span>
              </div>
              <div
                className={`w-full h-1 rounded-full overflow-hidden mt-1 ${
                  isComplete ? "bg-emerald-950/60" : "bg-amber-300"
                }`}
              >
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.min(100, item.rate)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* MARKS ENTRY BOX */}
      {selectedClass && activeSubject && (
        <div className="bg-sky-200/85 rounded-3xl border-2 border-slate-900 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black uppercase text-slate-950">
                  ({selectedClass}) {activeSubject.name} —{" "}
                  {classStudents.length} {t.studentsCountLabel}
                </h3>
                {hasUnsavedDraft && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-300 border border-amber-700 text-amber-950 text-[10px] font-black">
                    {t.unsavedDraftBadge}
                  </span>
                )}
                {isMarksBlocked && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-200 border border-rose-700 text-rose-950 text-[10px] font-black">
                    {t.marksBlockedBanner}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-slate-800 mt-0.5">
                {t.gridHelpBeforeEnter}{" "}
                <kbd className="px-1.5 py-0.5 bg-sky-300 border border-sky-500 rounded">
                  Enter
                </kbd>{" "}
                {t.gridHelpAfterEnter} <strong>0</strong> {t.gridHelpZeroRule}{" "}
                <strong>{t.absLabel}</strong> {t.gridHelpAbsRule}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-black border border-black shadow-sm cursor-pointer"
              >
                {t.saveDraftBtn}
              </button>
              <button
                type="button"
                disabled={isMarksBlocked}
                onClick={handleRetrieveRecentMarks}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white text-xs font-black border border-slate-950 shadow-sm cursor-pointer"
              >
                {t.retrieveRecentBtn}
              </button>
              <button
                type="button"
                onClick={() => setIsMarksBlocked((prev) => !prev)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black border shadow-sm cursor-pointer ${
                  isMarksBlocked
                    ? "bg-rose-700 hover:bg-rose-800 text-white border-rose-950"
                    : "bg-amber-300 hover:bg-amber-400 text-slate-950 border-slate-900"
                }`}
              >
                {isMarksBlocked ? t.unblockMarksBtn : t.blockMarksBtn}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border-2 border-slate-900 rounded-2xl bg-sky-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="sticky left-0 z-20 bg-slate-900 p-2 border-r-2 border-slate-600 font-black w-10 text-center">
                    #
                  </th>
                  <th className="sticky left-10 z-20 bg-slate-900 p-2 border-r-4 border-black font-black min-w-[165px] shadow-[3px_0_6px_rgba(0,0,0,0.45)]">
                    {t.learnerHeader}
                  </th>
                  {dynamicColumns.map((col) => {
                    const colMax = getColumnMaxMarks(
                      activeSubject,
                      col,
                      dynamicColumns.length
                    );
                    return (
                      <th
                        key={col.key}
                        className="p-2 border-r-2 border-slate-600 last:border-r-0 font-black text-center min-w-[144px] align-top"
                      >
                        <div className="space-y-1">
                          <div>{col.label}</div>
                          <div className="text-[10px] font-bold text-amber-300">
                            {t.maxColPrefix}
                            {colMax}
                          </div>
                          <div className="flex items-center justify-center gap-1 pt-0.5">
                            <button
                              type="button"
                              onClick={() => requestColumnAction("copy", col)}
                              className="px-1.5 py-0.5 rounded bg-indigo-200 hover:bg-indigo-300 text-indigo-950 text-[9px] font-black leading-none cursor-pointer"
                            >
                              {t.copyBtn}
                            </button>
                            <button
                              type="button"
                              disabled={isMarksBlocked}
                              onClick={() => requestColumnAction("cut", col)}
                              className="px-1.5 py-0.5 rounded bg-amber-200 hover:bg-amber-300 disabled:opacity-40 text-amber-950 text-[9px] font-black leading-none cursor-pointer"
                            >
                              {t.cutBtn}
                            </button>
                            <button
                              type="button"
                              disabled={isMarksBlocked}
                              onClick={() => requestColumnAction("clear", col)}
                              className="px-1.5 py-0.5 rounded bg-rose-200 hover:bg-rose-300 disabled:opacity-40 text-rose-950 text-[9px] font-black leading-none cursor-pointer"
                            >
                              {t.clearBtn}
                            </button>
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {classStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={2 + dynamicColumns.length}
                      className="p-6 text-center text-slate-800 font-bold bg-sky-200"
                    >
                      {t.noLearnersFound} {selectedClass}.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((stu, sIdx) => {
                    const stickySolidBg =
                      sIdx % 2 === 0 ? "bg-[#bae6fd]" : "bg-[#7dd3fc]";
                    const rowBg =
                      sIdx % 2 === 0 ? "bg-sky-200" : "bg-sky-300/90";
                    return (
                      <tr key={stu.id} className={rowBg}>
                        <td
                          className={`sticky left-0 z-10 ${stickySolidBg} p-2 border-b border-r-2 border-sky-600 font-bold text-slate-700 text-center`}
                        >
                          {sIdx + 1}
                        </td>
                        <td
                          className={`sticky left-10 z-10 ${stickySolidBg} p-2 border-b border-r-4 border-black font-black text-slate-950 whitespace-nowrap shadow-[3px_0_6px_rgba(0,0,0,0.25)]`}
                        >
                          {stu.fullName}
                        </td>
                        {dynamicColumns.map((col, cIdx) => {
                          const draftKey = `${stu.id}__${col.key}`;
                          const cell = gridScores[stu.id]?.[col.key] || {
                            value: null,
                            absent: false,
                          };
                          const maxAllowed = getColumnMaxMarks(
                            activeSubject,
                            col,
                            dynamicColumns.length
                          );
                          const cellDisabled = cell.absent || isMarksBlocked;
                          const isBelowHalf =
                            !cell.absent &&
                            typeof cell.value === "number" &&
                            cell.value < maxAllowed / 2;
                          const alertMsg = cellAlerts[draftKey];
                          return (
                            <td
                              key={col.key}
                              className="p-1.5 border-b border-r-2 border-sky-600 last:border-r-0 text-center align-top"
                            >
                              <div className="flex flex-col items-center gap-1">
                                <div className="flex items-center justify-center gap-1">
                                  <input
                                    ref={(el) => {
                                      cellInputRefs.current[draftKey] = el;
                                    }}
                                    type="text"
                                    inputMode="decimal"
                                    disabled={cellDisabled}
                                    placeholder={`1-${maxAllowed}`}
                                    value={
                                      cell.absent
                                        ? t.absLabel
                                        : inputDrafts[draftKey] ?? ""
                                    }
                                    onChange={(e) =>
                                      handleCellChange(
                                        stu.id,
                                        col,
                                        e.target.value
                                      )
                                    }
                                    onPaste={(e) =>
                                      handleCellPaste(e, col, sIdx)
                                    }
                                    onKeyDown={(e) =>
                                      handleKeyDownCell(e, sIdx, cIdx)
                                    }
                                    className={`w-16 px-2 py-1 rounded-lg border-2 text-center font-mono font-black text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                                      alertMsg
                                        ? "bg-red-100 border-red-600 text-red-800"
                                        : cell.absent
                                        ? "bg-amber-200 border-amber-600 text-amber-950"
                                        : isBelowHalf
                                        ? "bg-red-100 border-red-600 text-red-700"
                                        : isMarksBlocked
                                        ? "bg-slate-200 border-slate-500 text-slate-600"
                                        : "bg-sky-100 border-sky-600 text-slate-950"
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    disabled={isMarksBlocked}
                                    title={t.markAbsentTitle}
                                    onClick={() =>
                                      toggleAbsentForStudentColumn(stu.id, col)
                                    }
                                    className={`px-1.5 py-1 rounded-lg text-[10px] font-black border disabled:opacity-40 cursor-pointer ${
                                      cell.absent
                                        ? "bg-amber-400 border-amber-700 text-slate-950"
                                        : "bg-sky-300 border-sky-600 text-slate-800 hover:bg-amber-100"
                                    }`}
                                  >
                                    {t.absLabel}
                                  </button>
                                </div>
                                {alertMsg && (
                                  <div
                                    role="alert"
                                    className="max-w-[140px] px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black leading-tight text-left"
                                  >
                                    {alertMsg}
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
              {classStudents.length > 0 && (
                <tfoot>
                  <tr className="bg-indigo-950 text-white font-black text-[11px]">
                    <td
                      colSpan={2}
                      className="sticky left-0 z-20 bg-indigo-950 p-2.5 border-r-4 border-black uppercase shadow-[3px_0_6px_rgba(0,0,0,0.45)]"
                    >
                      {t.footerAnalysisTitle}
                    </td>
                    {dynamicColumns.map((col) => {
                      const st = columnAnalysis[col.key];
                      return (
                        <td
                          key={`analysis-${col.key}`}
                          className="p-2 border-r-2 border-indigo-700 last:border-r-0 text-center leading-tight"
                        >
                          <div className="text-amber-300">
                            {t.avgLabel} {st?.avgScore ?? 0} /{" "}
                            {st?.maxPerStudent ?? 0}
                          </div>
                          <div className="text-[10px] text-indigo-200">
                            {t.avgOf100Label} {st?.avgOf100 ?? 0}%
                          </div>
                          <div className="text-[10px] text-rose-200">
                            {t.absentCountLabel} {st?.absentCount ?? 0}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* ON-SCREEN FLOATING ALERTS */}
      {(pendingAction || statusBanner) && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm w-[calc(100vw-2rem)] space-y-2 pointer-events-auto">
          {pendingAction && (
            <div
              role="alertdialog"
              aria-live="assertive"
              className={`p-3.5 rounded-2xl border-2 text-xs font-black shadow-2xl space-y-2.5 ${
                pendingAction.type === "copy"
                  ? "bg-amber-100 border-amber-700 text-amber-950"
                  : "bg-red-100 border-red-700 text-red-950"
              }`}
            >
              <div className="leading-snug">
                {pendingAction.type === "copy"
                  ? `${t.confirmCopyMsgPrefix} ${pendingAction.col.label} ${t.confirmCopyMsgSuffix}`
                  : pendingAction.type === "cut"
                  ? `${t.confirmCutMsgPrefix} ${pendingAction.col.label} ${t.confirmDestructiveSuffix}`
                  : `${t.confirmClearMsgPrefix} ${pendingAction.col.label} ${t.confirmDestructiveSuffix}`}
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleConfirmPendingAction}
                  className={`px-3 py-1 rounded-xl text-white font-black cursor-pointer ${
                    pendingAction.type === "copy"
                      ? "bg-amber-700 hover:bg-amber-800"
                      : "bg-red-700 hover:bg-red-800"
                  }`}
                >
                  {t.confirmBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-black cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
              </div>
            </div>
          )}
          {statusBanner && (
            <div
              key={statusBanner.text}
              role="alert"
              aria-live="polite"
              className={`rounded-2xl border-2 text-xs font-black shadow-xl overflow-hidden ${
                statusBanner.type === "ok"
                  ? "bg-emerald-100 border-emerald-700 text-emerald-950"
                  : statusBanner.type === "warn"
                  ? "bg-amber-100 border-amber-700 text-amber-950"
                  : "bg-red-100 border-red-700 text-red-950"
              }`}
            >
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="leading-snug">{statusBanner.text}</span>
                <button
                  type="button"
                  onClick={clearStatusBanner}
                  className="shrink-0 underline cursor-pointer"
                >
                  {t.dismiss}
                </button>
              </div>
              <div className="w-full h-1 bg-black/10">
                <div
                  className={`h-full ${
                    statusBanner.type === "ok"
                      ? "bg-emerald-700"
                      : statusBanner.type === "warn"
                      ? "bg-amber-700"
                      : "bg-red-700"
                  }`}
                  style={{
                    animation: `shrinkAlertBar ${ALERT_DURATION_MS}ms linear forwards`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
      <style jsx>{`
        @keyframes shrinkAlertBar {
          from {
            width: 100%;
          }
          to {
            width: 0%;
          }
        }
      `}</style>
    </div>
  );
}