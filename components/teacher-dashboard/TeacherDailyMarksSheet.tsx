"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  CellScore,
  ClassStream,
  DailyAssessmentColumn,
  DailyMarksSheetRecord,
  LevelConfig,
  LevelKey,
  LEVEL_LABELS,
  StudentItem,
  SubjectItem,
  TeacherSession,
  norm,
  parseLevelKey,
  usePortalLanguage,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherDailyMarksSheetProps {
  session: TeacherSession;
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

interface GradeRule {
  letter: string;
  minPct: number;
  badgeClass: string;
}

/**
 * PRINTABLE SHEET GRADE & COLOR CONFIGURATION
 * Edit `minPct` (highest to lowest), `letter`, and `badgeClass` here anytime.
 */
const GRADE_SCALE_CONFIG: GradeRule[] = [
  {
    letter: "A",
    minPct: 80,
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-600",
  },
  {
    letter: "B",
    minPct: 65,
    badgeClass: "bg-blue-100 text-blue-800 border-blue-600",
  },
  {
    letter: "C",
    minPct: 50,
    badgeClass: "bg-amber-100 text-amber-900 border-amber-600",
  },
  {
    letter: "D",
    minPct: 0,
    badgeClass: "bg-rose-100 text-rose-800 border-rose-600",
  },
];

function resolveGradeFromPct(pct: number, hasAnyMark: boolean): GradeRule {
  if (!hasAnyMark) {
    return {
      letter: "-",
      minPct: 0,
      badgeClass: "bg-slate-100 text-slate-600 border-slate-400",
    };
  }
  const sorted = [...GRADE_SCALE_CONFIG].sort((a, b) => b.minPct - a.minPct);
  for (const rule of sorted) {
    if (pct >= rule.minPct) return rule;
  }
  return sorted[sorted.length - 1];
}

type ColumnActionKind = "copy" | "clear" | "delete";

const CELL_ALERT_MS = 5000;
const LOCAL_NOTICE_MS = 4000;

const SHEET_COPY: Record<
  PortalLanguage,
  {
    title: string;
    subtitlePrefix: string;
    subtitleSuffix: string;
    dismiss: string;
    selectClassSubject: string;
    assessmentDate: string;
    assessmentName: string;
    assessmentPlaceholder: string;
    defaultQuizTitle: string;
    defaultCheckTitle: string;
    maxMark: string;
    addColumnBtn: string;
    saveMarksBtn: string;
    saveConfirmPrompt: string;
    saveConfirmYesBtn: string;
    retrieveMarksBtn: string;
    viewPrintSheetBtn: string;
    backToEntryBtn: string;
    printSheetBtn: string;
    converterBtn: string;
    converterTitle: string;
    converterPickColLabel: string;
    converterManualOption: string;
    converterCombineOption: string;
    converterTickColsLabel: string;
    converterNoColsHint: string;
    converterSelectAllBtn: string;
    converterClearTicksBtn: string;
    converterCombinedSumLabel: string;
    converterSourceLabel: string;
    converterFromMaxLabel: string;
    converterToMaxLabel: string;
    converterConvertBtn: string;
    converterCopyOutBtn: string;
    converterClearBtn: string;
    sheetHeadingPrefix: string;
    dailyColsLabel: string;
    learnersLabel: string;
    copyBtn: string;
    clearBtn: string;
    deleteColBtn: string;
    editColBtn: string;
    saveColEditBtn: string;
    cancelBtn: string;
    okBtn: string;
    confirmCopyMsg: string;
    confirmClearMsg: string;
    confirmDeleteMsg: string;
    learnerHeader: string;
    maxPrefix: string;
    totalEarnedHeader: string;
    avgPctHeader: string;
    rankHeader: string;
    gradeHeader: string;
    classAvgLabel: string;
    passRateLabel: string;
    completionLabel: string;
    allRegisteredLabel: string;
    missingLearnersLabel: string;
    noLearnersInClass: string;
    noClassOrSubjectSelected: string;
    markAbsentTitle: string;
    absLabel: string;
    errSelectClassSubject: string;
    errInvalidMax: string;
    okAddedColPrefix: string;
    okAddedColMiddle: string;
    okDeletedCol: string;
    okSavedMarks: string;
    okRetrievedMarks: string;
    errNoSavedMarks: string;
    errZeroNotAllowed: string;
    errExceedsMaxPrefix: string;
    errExceedsMaxMiddle: string;
    errExceedsMaxSuffix: string;
    okCopiedColPrefix: string;
    okCopiedColSuffix: string;
    errClipboardAccess: string;
    errClipboardEmpty: string;
    okPastedPrefix: string;
    okPastedSkippedPrefix: string;
    okPastedSkippedSuffix: string;
    okPastedCleanSuffix: string;
    okClearedColPrefix: string;
    defaultSubjectPrefix: string;
    defaultLearnerPrefix: string;
  }
> = {
  en: {
    title: "Daily Marks Sheet",
    subtitlePrefix: "Register and manage daily marks for",
    subtitleSuffix: ".",
    dismiss: "Close",
    selectClassSubject: "Assigned Class & Subject",
    assessmentDate: "Date",
    assessmentName: "Assessment Type / Name",
    assessmentPlaceholder: "Test, Quiz, Homework, Classwork...",
    defaultQuizTitle: "Quiz",
    defaultCheckTitle: "Daily Assessment",
    maxMark: "Max Marks (Out Of)",
    addColumnBtn: "+ Add Column",
    saveMarksBtn: "Save Marks",
    saveConfirmPrompt:
      "Save marks now? Overwrites previous saved marks—confirm you don't need to retrieve saved marks first.",
    saveConfirmYesBtn: "Yes, Save",
    retrieveMarksBtn: "Retrieve Marks",
    viewPrintSheetBtn: "View / Print Sheet",
    backToEntryBtn: "Back to Entry",
    printSheetBtn: "Print Marks Paper",
    converterBtn: "Marks Converter",
    converterTitle: "Marks Converter",
    converterPickColLabel: "Choose Column / Combine (or Paste Below)",
    converterManualOption: "-- Paste or Type Marks Manually --",
    converterCombineOption: "++ Combine Multiple Columns (Tick) ++",
    converterTickColsLabel: "Tick Assessments to Combine & Convert Sum",
    converterNoColsHint: "No registered assessment columns yet.",
    converterSelectAllBtn: "Tick All",
    converterClearTicksBtn: "Untick All",
    converterCombinedSumLabel: "Combined Sum",
    converterSourceLabel: "Marks to Convert (one per row)",
    converterFromMaxLabel: "Current Max",
    converterToMaxLabel: "Convert To Max",
    converterConvertBtn: "Convert Marks",
    converterCopyOutBtn: "Copy Converted",
    converterClearBtn: "Clear Box",
    sheetHeadingPrefix: "Daily Sheet",
    dailyColsLabel: "columns",
    learnersLabel: "learners",
    copyBtn: "Copy",
    clearBtn: "Clear",
    deleteColBtn: "Delete",
    editColBtn: "Edit",
    saveColEditBtn: "Save",
    cancelBtn: "Cancel",
    okBtn: "OK",
    confirmCopyMsg: "Copy marks in this column?",
    confirmClearMsg: "Clear all marks in this column?",
    confirmDeleteMsg: "Delete this column and its marks?",
    learnerHeader: "Learner",
    maxPrefix: "/",
    totalEarnedHeader: "Total",
    avgPctHeader: "% Rate",
    rankHeader: "Rank",
    gradeHeader: "Grade",
    classAvgLabel: "Class Avg",
    passRateLabel: "Rate %",
    completionLabel: "Done",
    allRegisteredLabel: "All registered",
    missingLearnersLabel: "missing",
    noLearnersInClass: "No learners registered in",
    noClassOrSubjectSelected:
      "No assigned class or subject available for this level yet.",
    markAbsentTitle: "Mark Absent",
    absLabel: "ABS",
    errSelectClassSubject: "Please select an assigned class and subject first.",
    errInvalidMax: "Max marks must be greater than 0.",
    okAddedColPrefix: "Added",
    okAddedColMiddle: "•",
    okDeletedCol: "Column deleted.",
    okSavedMarks: "Marks saved.",
    okRetrievedMarks: "Saved marks retrieved.",
    errNoSavedMarks: "No saved marks found. Click Save Marks first.",
    errZeroNotAllowed: "0 is not allowed. Use ABS for absent learners.",
    errExceedsMaxPrefix: "Max is ",
    errExceedsMaxMiddle: ", cannot enter ",
    errExceedsMaxSuffix: ".",
    okCopiedColPrefix: "Copied",
    okCopiedColSuffix: "marks.",
    errClipboardAccess: "Clipboard access failed.",
    errClipboardEmpty: "Nothing to convert or copy.",
    okPastedPrefix: "Pasted",
    okPastedSkippedPrefix: "(",
    okPastedSkippedSuffix: "invalid/0/>max skipped).",
    okPastedCleanSuffix: "marks.",
    okClearedColPrefix: "Cleared",
    defaultSubjectPrefix: "Subject",
    defaultLearnerPrefix: "Learner",
  },
  fr: {
    title: "Feuille de Notes Journalières",
    subtitlePrefix: "Enregistrer les notes journalières pour",
    subtitleSuffix: ".",
    dismiss: "Fermer",
    selectClassSubject: "Classe & Matière Assignée",
    assessmentDate: "Date",
    assessmentName: "Type / Nom d'Évaluation",
    assessmentPlaceholder: "Interro, Quiz, Devoir, Exercice...",
    defaultQuizTitle: "Quiz",
    defaultCheckTitle: "Évaluation Journalière",
    maxMark: "Note Max",
    addColumnBtn: "+ Ajouter Colonne",
    saveMarksBtn: "Enregistrer",
    saveConfirmPrompt:
      "Enregistrer maintenant ? Cela remplace les notes enregistrées—vérifiez de ne pas devoir les récupérer d'abord.",
    saveConfirmYesBtn: "Oui, Enregistrer",
    retrieveMarksBtn: "Récupérer Notes",
    viewPrintSheetBtn: "Voir / Imprimer",
    backToEntryBtn: "Retour Saisie",
    printSheetBtn: "Imprimer Feuille",
    converterBtn: "Convertisseur",
    converterTitle: "Convertisseur de Notes",
    converterPickColLabel: "Choisir Colonne / Combiner (ou Coller)",
    converterManualOption: "-- Coller ou Saisir Manuellement --",
    converterCombineOption: "++ Combiner Plusieurs Colonnes (Cocher) ++",
    converterTickColsLabel: "Cocher les Évaluations à Combiner",
    converterNoColsHint: "Aucune colonne enregistrée pour le moment.",
    converterSelectAllBtn: "Tout Cocher",
    converterClearTicksBtn: "Tout Décocher",
    converterCombinedSumLabel: "Somme Combinée",
    converterSourceLabel: "Notes à Convertir (une par ligne)",
    converterFromMaxLabel: "Max Actuel",
    converterToMaxLabel: "Convertir Sur",
    converterConvertBtn: "Convertir",
    converterCopyOutBtn: "Copier Résultat",
    converterClearBtn: "Vider",
    sheetHeadingPrefix: "Feuille Journalière",
    dailyColsLabel: "colonnes",
    learnersLabel: "élèves",
    copyBtn: "Copier",
    clearBtn: "Effacer",
    deleteColBtn: "Supprimer",
    editColBtn: "Modifier",
    saveColEditBtn: "Valider",
    cancelBtn: "Annuler",
    okBtn: "OK",
    confirmCopyMsg: "Copier les notes de cette colonne ?",
    confirmClearMsg: "Effacer toutes les notes de cette colonne ?",
    confirmDeleteMsg: "Supprimer cette colonne et ses notes ?",
    learnerHeader: "Élève",
    maxPrefix: "/",
    totalEarnedHeader: "Total",
    avgPctHeader: "Taux %",
    rankHeader: "Rang",
    gradeHeader: "Grade",
    classAvgLabel: "Moy. Classe",
    passRateLabel: "Taux %",
    completionLabel: "Rempli",
    allRegisteredLabel: "Tous enregistrés",
    missingLearnersLabel: "manquants",
    noLearnersInClass: "Aucun élève inscrit dans",
    noClassOrSubjectSelected:
      "Aucune classe ou matière assignée pour ce niveau.",
    markAbsentTitle: "Marquer Absent",
    absLabel: "ABS",
    errSelectClassSubject:
      "Veuillez d'abord sélectionner une classe et une matière.",
    errInvalidMax: "La note maximale doit être supérieure à 0.",
    okAddedColPrefix: "Ajouté",
    okAddedColMiddle: "•",
    okDeletedCol: "Colonne supprimée.",
    okSavedMarks: "Notes enregistrées.",
    okRetrievedMarks: "Notes récupérées.",
    errNoSavedMarks: "Aucune note enregistrée. Cliquez sur Enregistrer d'abord.",
    errZeroNotAllowed: "0 n'est pas autorisé. Utilisez ABS si absent.",
    errExceedsMaxPrefix: "Max est ",
    errExceedsMaxMiddle: ", impossible d'entrer ",
    errExceedsMaxSuffix: ".",
    okCopiedColPrefix: "Copié",
    okCopiedColSuffix: ".",
    errClipboardAccess: "Accès presse-papiers impossible.",
    errClipboardEmpty: "Rien à convertir ou copier.",
    okPastedPrefix: "Collé",
    okPastedSkippedPrefix: "(",
    okPastedSkippedSuffix: "invalides/0/>max ignorés).",
    okPastedCleanSuffix: "notes.",
    okClearedColPrefix: "Effacé",
    defaultSubjectPrefix: "Matière",
    defaultLearnerPrefix: "Élève",
  },
  rw: {
    title: "Urupapuro rw'Amanota ya Buri Munsi",
    subtitlePrefix: "Andika amanota ya buri munsi muri",
    subtitleSuffix: ".",
    dismiss: "Funga",
    selectClassSubject: "Ishuri n'Isomo Wagenwe",
    assessmentDate: "Itariki",
    assessmentName: "Ubwoko / Izina ry'Isuzuma",
    assessmentPlaceholder: "Akazami, Quiz, Umukoro...",
    defaultQuizTitle: "Quiz",
    defaultCheckTitle: "Isuzuma rya Buri Munsi",
    maxMark: "Amanota Ntarengwa",
    addColumnBtn: "+ Ongeraho Inkingi",
    saveMarksBtn: "Bika Amanota",
    saveConfirmPrompt:
      "Bika amanota ubu? Bisimbura ayabitswe—banza umenye neza ko udakeneye kugarura ayabitswe mbere.",
    saveConfirmYesBtn: "Yego, Bika",
    retrieveMarksBtn: "Garura Amanota",
    viewPrintSheetBtn: "Reba / Capa Urupapuro",
    backToEntryBtn: "Subira Kwandika",
    printSheetBtn: "Capa Amanota Gusa",
    converterBtn: "Guhindura Amanota",
    converterTitle: "Guhindura Amanota",
    converterPickColLabel: "Hitamo Inkingi / Guteranya (cyangwa Komeka)",
    converterManualOption: "-- Komeka cyangwa Andika Amanota --",
    converterCombineOption: "++ Guteranya Inkingi Nyinshi (Hitamo) ++",
    converterTickColsLabel: "Hitamo Isuzuma Wifuza Guteranya no Guhindura",
    converterNoColsHint: "Nta nkingi z'isuzuma zirandikwa.",
    converterSelectAllBtn: "Hitamo Zose",
    converterClearTicksBtn: "Kura Akamenyetso",
    converterCombinedSumLabel: "Igiteranyo cy'Amanota",
    converterSourceLabel: "Amanota yo Guhindura (kimwe ku murongo)",
    converterFromMaxLabel: "Ntarengwa Ubu",
    converterToMaxLabel: "Hindura Kuri",
    converterConvertBtn: "Hindura",
    converterCopyOutBtn: "Koporora Ayahinduwe",
    converterClearBtn: "Siba",
    sheetHeadingPrefix: "Urupapuro rwa Buri Munsi",
    dailyColsLabel: "inkingi",
    learnersLabel: "abanyeshuri",
    copyBtn: "Koporora",
    clearBtn: "Siba",
    deleteColBtn: "Siba Inkingi",
    editColBtn: "Hindura",
    saveColEditBtn: "Bika",
    cancelBtn: "Reka",
    okBtn: "Yego",
    confirmCopyMsg: "Koporora amanota y'iyi nkingi?",
    confirmClearMsg: "Gusiba amanota yose y'iyi nkingi?",
    confirmDeleteMsg: "Gusiba iyi nkingi n'amanota yayo?",
    learnerHeader: "Umunyeshuri",
    maxPrefix: "/",
    totalEarnedHeader: "Total",
    avgPctHeader: "Igipimo %",
    rankHeader: "Umwanya",
    gradeHeader: "Grade",
    classAvgLabel: "Impuz. Ishuri",
    passRateLabel: "Igipimo %",
    completionLabel: "Byuzuye",
    allRegisteredLabel: "Bose banditswe",
    missingLearnersLabel: "ntibanditswe",
    noLearnersInClass: "Nta banyeshuri banditse muri",
    noClassOrSubjectSelected:
      "Nta shuri cyangwa isomo wagenwe kuri uru rwego.",
    markAbsentTitle: "Shyiraho ABS",
    absLabel: "ABS",
    errSelectClassSubject: "Banza uhitemo ishuri n'isomo wagenwe.",
    errInvalidMax: "Amanota ntarengwa agomba kurenza 0.",
    okAddedColPrefix: "Hongeweho",
    okAddedColMiddle: "•",
    okDeletedCol: "Inkingi yasibwe.",
    okSavedMarks: "Amanota yabitswe neza.",
    okRetrievedMarks: "Amanota yabitswe yagaruwe.",
    errNoSavedMarks: "Nta manota abitswe araboneka. Banza ukande Bika Amanota.",
    errZeroNotAllowed: "0 ntibyemewe. Koresha ABS ku wasibye.",
    errExceedsMaxPrefix: "Ntarengwa ni ",
    errExceedsMaxMiddle: ", ntushobora kwandika ",
    errExceedsMaxSuffix: ".",
    okCopiedColPrefix: "Byakoporowe",
    okCopiedColSuffix: ".",
    errClipboardAccess: "Ntibishobotse kugera ku byakoporowe.",
    errClipboardEmpty: "Nta manota yo guhindura cyangwa gukoporora.",
    okPastedPrefix: "Hashyizweho",
    okPastedSkippedPrefix: "(",
    okPastedSkippedSuffix: "atemewe/0/>max yasimbukiwe).",
    okPastedCleanSuffix: "amanota.",
    okClearedColPrefix: "Byahanaguwe",
    defaultSubjectPrefix: "Isomo",
    defaultLearnerPrefix: "Umunyeshuri",
  },
  sw: {
    title: "Laha ya Alama za Kila Siku",
    subtitlePrefix: "Weka na kuhifadhi alama za kila siku katika",
    subtitleSuffix: ".",
    dismiss: "Funga",
    selectClassSubject: "Darasa na Somo Ulilopangiwa",
    assessmentDate: "Tarehe",
    assessmentName: "Aina / Jina la Tathmini",
    assessmentPlaceholder: "Jaribio, Quiz, Kazi ya nyumbani...",
    defaultQuizTitle: "Quiz",
    defaultCheckTitle: "Tathmini ya Kila Siku",
    maxMark: "Alama ya Juu",
    addColumnBtn: "+ Ongeza Safu",
    saveMarksBtn: "Hifadhi Alama",
    saveConfirmPrompt:
      "Hifadhi alama sasa? Hufuta zilizohifadhiwa awali—hakikisha huhitaji kuzirudisha kwanza.",
    saveConfirmYesBtn: "Ndiyo, Hifadhi",
    retrieveMarksBtn: "Rudisha Alama",
    viewPrintSheetBtn: "Tazama / Chapisha",
    backToEntryBtn: "Rudi Kuingiza",
    printSheetBtn: "Chapisha Laha Pekee",
    converterBtn: "Badili Alama",
    converterTitle: "Kubadili Alama",
    converterPickColLabel: "Chagua Safu / Unganisha (au Bandika)",
    converterManualOption: "-- Bandika au Andika Alama --",
    converterCombineOption: "++ Unganisha Safu Nyingi (Weka Tiki) ++",
    converterTickColsLabel: "Weka Tiki Tathmini za Kujumlisha na Kubadili",
    converterNoColsHint: "Hakuna safu za tathmini zilizosajiliwa bado.",
    converterSelectAllBtn: "Weka Tiki Zote",
    converterClearTicksBtn: "Ondoa Tiki",
    converterCombinedSumLabel: "Jumla Iliyounganishwa",
    converterSourceLabel: "Alama za Kubadili (moja kwa kila mstari)",
    converterFromMaxLabel: "Juu ya Sasa",
    converterToMaxLabel: "Badili Kuwa",
    converterConvertBtn: "Badili Sasa",
    converterCopyOutBtn: "Nakili Zilizobadilishwa",
    converterClearBtn: "Futa",
    sheetHeadingPrefix: "Laha ya Kila Siku",
    dailyColsLabel: "safu",
    learnersLabel: "wanafunzi",
    copyBtn: "Nakili",
    clearBtn: "Futa",
    deleteColBtn: "Futa Safu",
    editColBtn: "Hariri",
    saveColEditBtn: "Hifadhi",
    cancelBtn: "Ghairi",
    okBtn: "Sawa",
    confirmCopyMsg: "Nakili alama za safu hii?",
    confirmClearMsg: "Futa alama zote za safu hii?",
    confirmDeleteMsg: "Futa safu hii na alama zake?",
    learnerHeader: "Mwanafunzi",
    maxPrefix: "/",
    totalEarnedHeader: "Total",
    avgPctHeader: "Kiwango %",
    rankHeader: "Nafasi",
    gradeHeader: "Grade",
    classAvgLabel: "Wast. Darasa",
    passRateLabel: "Kiwango %",
    completionLabel: "Imekamilika",
    allRegisteredLabel: "Wote wameingizwa",
    missingLearnersLabel: "hawajaingizwa",
    noLearnersInClass: "Hakuna wanafunzi waliosajiliwa katika",
    noClassOrSubjectSelected:
      "Hakuna darasa au somo lililopangiwa ngazi hii.",
    markAbsentTitle: "Weka ABS",
    absLabel: "ABS",
    errSelectClassSubject: "Tafadhali chagua darasa na somo ulilopangiwa.",
    errInvalidMax: "Alama ya juu lazima iwe kubwa kuliko 0.",
    okAddedColPrefix: "Imeongezwa",
    okAddedColMiddle: "•",
    okDeletedCol: "Safu imefutwa.",
    okSavedMarks: "Alama zimehifadhiwa.",
    okRetrievedMarks: "Alama zilizohifadhiwa zimerejeshwa.",
    errNoSavedMarks: "Hakuna alama zilizohifadhiwa. Bonyeza Hifadhi Alama kwanza.",
    errZeroNotAllowed: "0 hairuhusiwi. Tumia ABS kwa asiyefika.",
    errExceedsMaxPrefix: "Juu ni ",
    errExceedsMaxMiddle: ", huwezi kuweka ",
    errExceedsMaxSuffix: ".",
    okCopiedColPrefix: "Imenakiliwa",
    okCopiedColSuffix: ".",
    errClipboardAccess: "Imeshindikana kufikia ubao wa kunakili.",
    errClipboardEmpty: "Hakuna alama za kubadili au kunakili.",
    okPastedPrefix: "Zimebandikwa",
    okPastedSkippedPrefix: "(",
    okPastedSkippedSuffix: "zisizo sahihi/0/>juu zimerukwa).",
    okPastedCleanSuffix: "alama.",
    okClearedColPrefix: "Zimefutwa",
    defaultSubjectPrefix: "Somo",
    defaultLearnerPrefix: "Mwanafunzi",
  },
};

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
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

function parsePastedMarkLine(rawLine: string): {
  matchedName?: string;
  token: string;
} {
  const line = rawLine.trim();
  if (!line) return { token: "" };
  if (line.includes("\t")) {
    const parts = line
      .split("\t")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const first = parts[0];
      if (
        !Number.isNaN(Number(last)) ||
        ["ABS", "N/A", "-"].includes(last.toUpperCase())
      ) {
        return { matchedName: first, token: last };
      }
      if (
        !Number.isNaN(Number(first)) ||
        ["ABS", "N/A", "-"].includes(first.toUpperCase())
      ) {
        return { matchedName: last, token: first };
      }
    }
  }
  return { token: line };
}

function findMatchingSheetRecord(
  records: DailyMarksSheetRecord[] | undefined | null,
  sheetKeyId: string,
  targetSchoolId: string,
  targetClass: string,
  targetSubjectName: string,
  targetTerm: string
): DailyMarksSheetRecord | undefined {
  if (!Array.isArray(records) || records.length === 0) return undefined;
  const exact = records.find((s) => s.id === sheetKeyId);
  if (exact) return exact;

  return records.find(
    (s) =>
      norm(String(s.schoolId || targetSchoolId)) === norm(targetSchoolId) &&
      norm(String(s.classStream || "")) === norm(targetClass) &&
      norm(String(s.subjectName || "")) === norm(targetSubjectName) &&
      norm(String(s.term || "")) === norm(targetTerm)
  );
}

export default function TeacherDailyMarksSheet({
  session,
}: TeacherDailyMarksSheetProps) {
  const { teacherId, teacherName } = session;
  const schoolId = (session.schoolId || "ngs").toLowerCase();
  const lang = usePortalLanguage(schoolId);
  const t = SHEET_COPY[lang];

  // Inline local notice on active screen (never at top banner)
  const [localNotice, setLocalNotice] = useState<{
    scope: string;
    text: string;
  } | null>(null);
  const localNoticeTimerRef = useRef<number | null>(null);

  // Confirmation prompt before overwriting saved marks
  const [confirmSaveOpen, setConfirmSaveOpen] = useState<boolean>(false);

  // OK / Cancel confirmation prompt on a specific column & action
  const [pendingColAction, setPendingColAction] = useState<{
    colId: string;
    action: ColumnActionKind;
  } | null>(null);

  // Expanded missing-learner name list per column (hidden until clicked)
  const [expandedMissingColIds, setExpandedMissingColIds] = useState<
    Record<string, boolean>
  >({});

  // Inline editing state inside a black column header
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColTitle, setEditColTitle] = useState<string>("");
  const [editColDate, setEditColDate] = useState<string>("");
  const [editColMax, setEditColMax] = useState<string>("");

  // Per-cell 5-second alert right next to the cell
  const [cellAlerts, setCellAlerts] = useState<Record<string, string>>({});
  const cellAlertTimersRef = useRef<Record<string, number>>({});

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
  const [allSheets, setAllSheets] = useState<DailyMarksSheetRecord[]>([]);
  const [allocationsList, setAllocationsList] = useState<TeacherAllocationRecord[]>([]);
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

  const [newColDate, setNewColDate] = useState<string>(getTodayIsoDate());
  const [newColTitle, setNewColTitle] = useState<string>(t.defaultQuizTitle);
  const [newColMax, setNewColMax] = useState<number>(20);

  const [columns, setColumns] = useState<DailyAssessmentColumn[]>([]);
  const [scoresMap, setScoresMap] = useState<
    Record<string, Record<string, CellScore>>
  >({});
  const [draftsMap, setDraftsMap] = useState<Record<string, string>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // View / Print sheet toggle & dedicated Marks Converter screen
  const [showPrintSheetView, setShowPrintSheetView] = useState<boolean>(false);
  const [showConverter, setShowConverter] = useState<boolean>(false);
  const [combineDropdownMode, setCombineDropdownMode] = useState<boolean>(false);
  const [converterSourceColId, setConverterSourceColId] = useState<string>("");
  const [selectedConverterColIds, setSelectedConverterColIds] = useState<string[]>([]);
  const [converterRawInput, setConverterRawInput] = useState<string>("");
  const [converterFromMax, setConverterFromMax] = useState<number>(20);
  const [converterToMax, setConverterToMax] = useState<number>(100);
  const [converterOutput, setConverterOutput] = useState<string>("");

  const showLocalNotice = useCallback((scope: string, text: string) => {
    if (localNoticeTimerRef.current !== null) {
      window.clearTimeout(localNoticeTimerRef.current);
      localNoticeTimerRef.current = null;
    }
    setLocalNotice({ scope, text });
    localNoticeTimerRef.current = window.setTimeout(() => {
      setLocalNotice(null);
      localNoticeTimerRef.current = null;
    }, LOCAL_NOTICE_MS);
  }, []);

  const triggerCellAlert = useCallback((cellKey: string, message: string) => {
    if (cellAlertTimersRef.current[cellKey]) {
      window.clearTimeout(cellAlertTimersRef.current[cellKey]);
    }
    setCellAlerts((prev) => ({ ...prev, [cellKey]: message }));
    cellAlertTimersRef.current[cellKey] = window.setTimeout(() => {
      setCellAlerts((prev) => {
        const next = { ...prev };
        delete next[cellKey];
        return next;
      });
      delete cellAlertTimersRef.current[cellKey];
    }, CELL_ALERT_MS);
  }, []);

  useEffect(() => {
    const timersRef = cellAlertTimersRef.current;
    const handleBeforePrint = () => {
      setShowConverter(false);
      setCombineDropdownMode(false);
      setPendingColAction(null);
      setConfirmSaveOpen(false);
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    return () => {
      window.removeEventListener("beforeprint", handleBeforePrint);
      if (localNoticeTimerRef.current !== null) {
        window.clearTimeout(localNoticeTimerRef.current);
      }
      Object.values(timersRef).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  const loadSchoolDailyData = useCallback(() => {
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
        if (Array.isArray(arr)) parsedAllocations = arr;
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

    let parsedSubjects: SubjectItem[] = [];
    const rawSubs = localStorage.getItem(`school_subjects_${schoolId}`);
    if (rawSubs) {
      try {
        const arr = JSON.parse(rawSubs);
        if (Array.isArray(arr)) {
          parsedSubjects = arr
            .filter(
              (s: Record<string, unknown>) =>
                !deletedSet.has(norm(String(s.classStream ?? s.className ?? "")))
            )
            .map((s: Record<string, unknown>, idx: number) => ({
              id: String(s.id ?? s.subjectId ?? `sub_${idx}`),
              level: (parseLevelKey(String(s.level ?? "")) ||
                parseLevelKey(String(s.classStream ?? "")) ||
                "primary") as LevelKey,
              classStream: String(s.classStream ?? s.className ?? ""),
              name: String(
                s.name ??
                  s.subjectName ??
                  `${t.defaultSubjectPrefix} ${idx + 1}`
              ),
              maxMarks:
                typeof s.maxMarks === "number" && s.maxMarks > 0
                  ? s.maxMarks
                  : 100,
            }));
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
              st.fullName ??
                st.name ??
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

    const rawDaily = localStorage.getItem(`school_daily_marks_${schoolId}`);
    if (rawDaily) {
      try {
        const parsed = JSON.parse(rawDaily);
        if (Array.isArray(parsed)) {
          setAllSheets(parsed);
        }
      } catch {}
    } else {
      setAllSheets([]);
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
    loadSchoolDailyData();
    const sync = () => loadSchoolDailyData();
    window.addEventListener("storage", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
    };
  }, [loadSchoolDailyData]);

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

  // Alphabetical learner list for registration
  const alphabeticalStudents = useMemo(() => {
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

  const sheetKeyId = useMemo(() => {
    if (!selectedClass || !activeSubject) return "";
    return `${schoolId}__${norm(selectedClass)}__${activeSubject.id}__${norm(
      activeTerm
    )}`;
  }, [schoolId, selectedClass, activeSubject, activeTerm]);

  const applySheetRecord = useCallback(
    (found: DailyMarksSheetRecord | undefined) => {
      const loadedCols = Array.isArray(found?.columns) ? found.columns : [];
      const loadedScores =
        found?.scores && typeof found.scores === "object" ? found.scores : {};
      setColumns(loadedCols);
      setScoresMap(loadedScores);
      const nextDrafts: Record<string, string> = {};
      for (const stu of alphabeticalStudents) {
        for (const col of loadedCols) {
          const cell = loadedScores[stu.id]?.[col.id];
          nextDrafts[`${stu.id}__${col.id}`] = cell?.absent
            ? t.absLabel
            : typeof cell?.value === "number"
            ? String(cell.value)
            : "";
        }
      }
      setDraftsMap(nextDrafts);
      setPendingColAction(null);
      setExpandedMissingColIds({});
      setEditingColId(null);
      setConfirmSaveOpen(false);
    },
    [alphabeticalStudents, t.absLabel]
  );

  useEffect(() => {
    if (!sheetKeyId || !selectedClass || !activeSubject) {
      setColumns([]);
      setScoresMap({});
      setDraftsMap({});
      return;
    }
    const found = findMatchingSheetRecord(
      allSheets,
      sheetKeyId,
      schoolId,
      selectedClass,
      activeSubject.name,
      activeTerm
    );
    applySheetRecord(found);
  }, [
    sheetKeyId,
    selectedClass,
    activeSubject,
    schoolId,
    activeTerm,
    allSheets,
    applySheetRecord,
  ]);

  const buildCurrentSheetRecord = useCallback(
    (
      nextCols: DailyAssessmentColumn[],
      nextScores: Record<string, Record<string, CellScore>>
    ): DailyMarksSheetRecord | null => {
      if (!sheetKeyId || !selectedClass || !activeSubject) return null;
      return {
        id: sheetKeyId,
        schoolId,
        teacherId,
        level: selectedLevel,
        classStream: selectedClass,
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        term: activeTerm,
        academicYear,
        columns: nextCols,
        scores: nextScores,
        updatedAt: new Date().toISOString(),
      };
    },
    [
      sheetKeyId,
      selectedClass,
      activeSubject,
      schoolId,
      teacherId,
      selectedLevel,
      activeTerm,
      academicYear,
    ]
  );

  const persistDailySheet = useCallback(
    (
      nextCols: DailyAssessmentColumn[],
      nextScores: Record<string, Record<string, CellScore>>
    ): boolean => {
      const record = buildCurrentSheetRecord(nextCols, nextScores);
      if (!record || typeof window === "undefined") return false;

      setAllSheets((prev) => {
        const withoutCurrent = prev.filter(
          (item) =>
            item.id !== sheetKeyId &&
            !(
              norm(String(item.schoolId || schoolId)) === norm(schoolId) &&
              norm(String(item.classStream || "")) === norm(selectedClass) &&
              norm(String(item.subjectName || "")) ===
                norm(activeSubject?.name || "") &&
              norm(String(item.term || "")) === norm(activeTerm)
            )
        );
        const merged = [...withoutCurrent, record];
        try {
          localStorage.setItem(
            `school_daily_marks_${schoolId}`,
            JSON.stringify(merged)
          );
        } catch {}
        return merged;
      });
      return true;
    },
    [
      buildCurrentSheetRecord,
      sheetKeyId,
      schoolId,
      selectedClass,
      activeSubject?.name,
      activeTerm,
    ]
  );

  const handleSaveMarks = () => {
    setShowConverter(false);
    setCombineDropdownMode(false);
    setConfirmSaveOpen(false);
    const record = buildCurrentSheetRecord(columns, scoresMap);
    if (!record || typeof window === "undefined") {
      showLocalNotice("sheet", t.errSelectClassSubject);
      return;
    }

    const clonedRecord: DailyMarksSheetRecord = JSON.parse(
      JSON.stringify(record)
    );

    persistDailySheet(clonedRecord.columns, clonedRecord.scores);

    try {
      const rawSaved = localStorage.getItem(
        `school_daily_marks_saved_${schoolId}`
      );
      const existing: DailyMarksSheetRecord[] = rawSaved
        ? JSON.parse(rawSaved)
        : [];
      const withoutCurrent = Array.isArray(existing)
        ? existing.filter(
            (item) =>
              item.id !== sheetKeyId &&
              !(
                norm(String(item.schoolId || schoolId)) === norm(schoolId) &&
                norm(String(item.classStream || "")) === norm(selectedClass) &&
                norm(String(item.subjectName || "")) ===
                  norm(activeSubject?.name || "") &&
                norm(String(item.term || "")) === norm(activeTerm)
              )
          )
        : [];
      localStorage.setItem(
        `school_daily_marks_saved_${schoolId}`,
        JSON.stringify([...withoutCurrent, clonedRecord])
      );
    } catch {}

    showLocalNotice("sheet", t.okSavedMarks);
  };

  const handleRetrieveMarks = () => {
    setShowConverter(false);
    setCombineDropdownMode(false);
    setConfirmSaveOpen(false);
    if (!selectedClass || !activeSubject || typeof window === "undefined") {
      showLocalNotice("sheet", t.errSelectClassSubject);
      return;
    }

    try {
      const rawSaved = localStorage.getItem(
        `school_daily_marks_saved_${schoolId}`
      );
      const rawDraft = localStorage.getItem(`school_daily_marks_${schoolId}`);
      const savedList: DailyMarksSheetRecord[] = rawSaved
        ? JSON.parse(rawSaved)
        : [];
      const draftList: DailyMarksSheetRecord[] = rawDraft
        ? JSON.parse(rawDraft)
        : [];

      const found =
        findMatchingSheetRecord(
          savedList,
          sheetKeyId,
          schoolId,
          selectedClass,
          activeSubject.name,
          activeTerm
        ) ||
        findMatchingSheetRecord(
          draftList,
          sheetKeyId,
          schoolId,
          selectedClass,
          activeSubject.name,
          activeTerm
        );

      if (!found) {
        showLocalNotice("sheet", t.errNoSavedMarks);
        return;
      }

      const restored: DailyMarksSheetRecord = JSON.parse(JSON.stringify(found));
      persistDailySheet(restored.columns, restored.scores);
      applySheetRecord(restored);
      showLocalNotice("sheet", t.okRetrievedMarks);
    } catch {
      showLocalNotice("sheet", t.errNoSavedMarks);
    }
  };

  const handleAddDailyColumn = (e: React.FormEvent) => {
    e.preventDefault();
    setShowConverter(false);
    setCombineDropdownMode(false);
    setConfirmSaveOpen(false);
    if (!selectedClass || !activeSubject) {
      showLocalNotice("form", t.errSelectClassSubject);
      return;
    }
    const maxVal = Number(newColMax);
    if (!Number.isFinite(maxVal) || maxVal <= 0) {
      showLocalNotice("form", t.errInvalidMax);
      return;
    }
    const created: DailyAssessmentColumn = {
      id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: newColDate || getTodayIsoDate(),
      title: (newColTitle || t.defaultCheckTitle).trim(),
      maxMarks: maxVal,
    };
    const nextCols = [...columns, created];
    setColumns(nextCols);
    persistDailySheet(nextCols, scoresMap);
    showLocalNotice(
      "form",
      `${t.okAddedColPrefix} "${created.title} ${t.okAddedColMiddle} /${created.maxMarks}".`
    );
  };

  const startEditingColumn = (col: DailyAssessmentColumn) => {
    setShowConverter(false);
    setCombineDropdownMode(false);
    setPendingColAction(null);
    setConfirmSaveOpen(false);
    setEditingColId(col.id);
    setEditColTitle(col.title);
    setEditColDate(col.date);
    setEditColMax(String(col.maxMarks));
  };

  const saveEditedColumn = (colId: string) => {
    const parsedMax = Number(editColMax);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      showLocalNotice(`col-${colId}`, t.errInvalidMax);
      return;
    }
    const nextCols = columns.map((c) =>
      c.id === colId
        ? {
            ...c,
            title: (editColTitle || t.defaultCheckTitle).trim(),
            date: editColDate || getTodayIsoDate(),
            maxMarks: parsedMax,
          }
        : c
    );
    setColumns(nextCols);
    persistDailySheet(nextCols, scoresMap);
    setEditingColId(null);
    showLocalNotice(`col-${colId}`, t.okSavedMarks);
  };

  const applyMarkToStudentInColumn = (
    studentId: string,
    col: DailyAssessmentColumn,
    rawVal: string,
    draftKey: string
  ) => {
    const trimmed = rawVal.trim();
    if (trimmed === "") {
      setScoresMap((prev) => {
        const next = {
          ...prev,
          [studentId]: {
            ...(prev[studentId] || {}),
            [col.id]: { value: null, absent: false },
          },
        };
        persistDailySheet(columns, next);
        return next;
      });
      return;
    }

    const upper = trimmed.toUpperCase();
    if (upper === "ABS" || upper === "N/A") {
      setDraftsMap((prev) => ({ ...prev, [draftKey]: t.absLabel }));
      setScoresMap((prev) => {
        const next = {
          ...prev,
          [studentId]: {
            ...(prev[studentId] || {}),
            [col.id]: { value: null, absent: true },
          },
        };
        persistDailySheet(columns, next);
        return next;
      });
      return;
    }

    if (!/^\d*\.?\d*$/.test(trimmed)) return;
    const num = Number(trimmed);
    if (Number.isNaN(num)) return;

    if (trimmed === "0") {
      triggerCellAlert(draftKey, t.errZeroNotAllowed);
      const prevVal = scoresMap[studentId]?.[col.id]?.value;
      setDraftsMap((prev) => ({
        ...prev,
        [draftKey]: typeof prevVal === "number" ? String(prevVal) : "",
      }));
      return;
    }

    if (num > col.maxMarks) {
      triggerCellAlert(
        draftKey,
        `${t.errExceedsMaxPrefix}${col.maxMarks}${t.errExceedsMaxMiddle}${num}${t.errExceedsMaxSuffix}`
      );
      const prevVal = scoresMap[studentId]?.[col.id]?.value;
      setDraftsMap((prev) => ({
        ...prev,
        [draftKey]: typeof prevVal === "number" ? String(prevVal) : "",
      }));
      return;
    }

    if (!trimmed.endsWith(".")) {
      setScoresMap((prev) => {
        const next = {
          ...prev,
          [studentId]: {
            ...(prev[studentId] || {}),
            [col.id]: { value: num, absent: false },
          },
        };
        persistDailySheet(columns, next);
        return next;
      });
    }
  };

  const handleCellChange = (
    studentId: string,
    col: DailyAssessmentColumn,
    rawVal: string
  ) => {
    const draftKey = `${studentId}__${col.id}`;
    setDraftsMap((prev) => ({ ...prev, [draftKey]: rawVal }));
    applyMarkToStudentInColumn(studentId, col, rawVal, draftKey);
  };

  const handleCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startStuIdx: number,
    col: DailyAssessmentColumn
  ) => {
    const clipboardText = e.clipboardData.getData("text");
    if (!clipboardText) return;

    const lines = clipboardText
      .split(/\r?\n/)
      .filter((r, i, arr) => !(i === arr.length - 1 && r.trim() === ""));

    if (lines.length <= 1 && !clipboardText.includes("\t")) {
      return;
    }

    e.preventDefault();
    let pastedCount = 0;
    let skipped = 0;
    const nextScores: Record<string, Record<string, CellScore>> = {
      ...scoresMap,
    };
    const nextDrafts: Record<string, string> = { ...draftsMap };

    lines.forEach((line, offset) => {
      const parsed = parsePastedMarkLine(line);
      const targetStudent = parsed.matchedName
        ? alphabeticalStudents.find(
            (st) =>
              norm(st.fullName) === norm(parsed.matchedName!) ||
              norm(st.fullName).includes(norm(parsed.matchedName!))
          ) || alphabeticalStudents[startStuIdx + offset]
        : alphabeticalStudents[startStuIdx + offset];

      if (!targetStudent) return;
      const key = `${targetStudent.id}__${col.id}`;
      const token = parsed.token.trim();

      if (token === "" || token === "-") {
        nextScores[targetStudent.id] = {
          ...(nextScores[targetStudent.id] || {}),
          [col.id]: { value: null, absent: false },
        };
        nextDrafts[key] = "";
        return;
      }

      const upper = token.toUpperCase();
      if (upper === "ABS" || upper === "N/A") {
        nextScores[targetStudent.id] = {
          ...(nextScores[targetStudent.id] || {}),
          [col.id]: { value: null, absent: true },
        };
        nextDrafts[key] = t.absLabel;
        pastedCount++;
        return;
      }

      const num = Number(token);
      if (!Number.isFinite(num) || num <= 0 || num > col.maxMarks) {
        skipped++;
        return;
      }

      nextScores[targetStudent.id] = {
        ...(nextScores[targetStudent.id] || {}),
        [col.id]: { value: num, absent: false },
      };
      nextDrafts[key] = String(num);
      pastedCount++;
    });

    setScoresMap(nextScores);
    setDraftsMap(nextDrafts);
    persistDailySheet(columns, nextScores);
    showLocalNotice(
      `col-${col.id}`,
      skipped > 0
        ? `${t.okPastedPrefix} ${pastedCount} ${t.okPastedSkippedPrefix}${skipped} ${t.okPastedSkippedSuffix}`
        : `${t.okPastedPrefix} ${pastedCount} ${t.okPastedCleanSuffix}`
    );
  };

  const toggleAbsent = (studentId: string, col: DailyAssessmentColumn) => {
    const cur = scoresMap[studentId]?.[col.id] || {
      value: null,
      absent: false,
    };
    const nextAbsent = !cur.absent;
    const draftKey = `${studentId}__${col.id}`;
    setDraftsMap((prev) => ({
      ...prev,
      [draftKey]: nextAbsent ? t.absLabel : "",
    }));
    setScoresMap((prev) => {
      const next = {
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [col.id]: { value: null, absent: nextAbsent },
        },
      };
      persistDailySheet(columns, next);
      return next;
    });
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    stuIdx: number,
    colIdx: number
  ) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (stuIdx + 1 < alphabeticalStudents.length) {
        const nextStu = alphabeticalStudents[stuIdx + 1];
        const curCol = columns[colIdx];
        inputRefs.current[`${nextStu.id}__${curCol.id}`]?.focus();
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (stuIdx - 1 >= 0) {
        const prevStu = alphabeticalStudents[stuIdx - 1];
        const curCol = columns[colIdx];
        inputRefs.current[`${prevStu.id}__${curCol.id}`]?.focus();
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (stuIdx + 1 < alphabeticalStudents.length) {
        const nextStu = alphabeticalStudents[stuIdx + 1];
        const curCol = columns[colIdx];
        inputRefs.current[`${nextStu.id}__${curCol.id}`]?.focus();
      } else if (colIdx + 1 < columns.length) {
        const firstStu = alphabeticalStudents[0];
        const nextCol = columns[colIdx + 1];
        inputRefs.current[`${firstStu.id}__${nextCol.id}`]?.focus();
      }
    }
  };

  const executeCopyColumn = async (col: DailyAssessmentColumn) => {
    const lines = alphabeticalStudents.map((stu) => {
      const cell = scoresMap[stu.id]?.[col.id];
      if (!cell) return "";
      if (cell.absent) return t.absLabel;
      return cell.value !== null ? String(cell.value) : "";
    });
    const payload = lines.join("\n");
    try {
      await navigator.clipboard.writeText(payload);
      showLocalNotice(
        `col-${col.id}`,
        `${t.okCopiedColPrefix} ${col.title} ${t.okCopiedColSuffix}`
      );
    } catch {
      showLocalNotice(`col-${col.id}`, t.errClipboardAccess);
    }
  };

  const executeClearColumn = (col: DailyAssessmentColumn) => {
    const nextScores: Record<string, Record<string, CellScore>> = {
      ...scoresMap,
    };
    const nextDrafts: Record<string, string> = { ...draftsMap };
    for (const stu of alphabeticalStudents) {
      nextScores[stu.id] = {
        ...(nextScores[stu.id] || {}),
        [col.id]: { value: null, absent: false },
      };
      nextDrafts[`${stu.id}__${col.id}`] = "";
    }
    setScoresMap(nextScores);
    setDraftsMap(nextDrafts);
    persistDailySheet(columns, nextScores);
    showLocalNotice(`col-${col.id}`, `${t.okClearedColPrefix} ${col.title}.`);
  };

  const executeDeleteColumn = (col: DailyAssessmentColumn) => {
    const nextCols = columns.filter((c) => c.id !== col.id);
    const nextScores: Record<string, Record<string, CellScore>> = {};
    for (const [stuId, rowScores] of Object.entries(scoresMap)) {
      const updatedRow: Record<string, CellScore> = {};
      for (const [cId, cell] of Object.entries(rowScores || {})) {
        if (cId !== col.id) {
          updatedRow[cId] = cell;
        }
      }
      nextScores[stuId] = updatedRow;
    }

    setDraftsMap((prev) => {
      const nextDrafts = { ...prev };
      for (const stu of alphabeticalStudents) {
        delete nextDrafts[`${stu.id}__${col.id}`];
      }
      return nextDrafts;
    });

    setExpandedMissingColIds((prev) => {
      const next = { ...prev };
      delete next[col.id];
      return next;
    });

    setSelectedConverterColIds((prev) => prev.filter((id) => id !== col.id));
    if (converterSourceColId === col.id) {
      setConverterSourceColId("");
    }
    if (editingColId === col.id) {
      setEditingColId(null);
    }

    setColumns(nextCols);
    setScoresMap(nextScores);
    persistDailySheet(nextCols, nextScores);
    showLocalNotice("sheet", `${t.okDeletedCol} (${col.title})`);
  };

  const confirmPendingColumnAction = async (col: DailyAssessmentColumn) => {
    if (!pendingColAction || pendingColAction.colId !== col.id) return;
    const action = pendingColAction.action;
    setPendingColAction(null);
    if (action === "copy") {
      await executeCopyColumn(col);
    } else if (action === "clear") {
      executeClearColumn(col);
    } else if (action === "delete") {
      executeDeleteColumn(col);
    }
  };

  const buildCombinedMarksFromColIds = useCallback(
    (colIds: string[]) => {
      const orderedSelectedCols = columns.filter((c) => colIds.includes(c.id));
      const combinedMax = orderedSelectedCols.reduce(
        (acc, c) => acc + (Number(c.maxMarks) || 0),
        0
      );
      const lines = alphabeticalStudents.map((stu) => {
        if (orderedSelectedCols.length === 0) return "";
        let sum = 0;
        let hasNumeric = false;
        let allAbsent = true;

        for (const col of orderedSelectedCols) {
          const cell = scoresMap[stu.id]?.[col.id];
          if (cell?.absent) {
            continue;
          }
          allAbsent = false;
          if (typeof cell?.value === "number" && Number.isFinite(cell.value)) {
            sum += cell.value;
            hasNumeric = true;
          }
        }

        if (hasNumeric) {
          return String(Math.round(sum * 100) / 100);
        }
        if (allAbsent) {
          return t.absLabel;
        }
        return "";
      });

      return {
        combinedMax: Math.round(combinedMax * 100) / 100,
        text: lines.join("\n"),
      };
    },
    [columns, alphabeticalStudents, scoresMap, t.absLabel]
  );

  const openMarksConverter = () => {
    setShowPrintSheetView(false);
    setPendingColAction(null);
    setConfirmSaveOpen(false);
    setEditingColId(null);
    setCombineDropdownMode(false);
    setConverterSourceColId("");
    setSelectedConverterColIds([]);
    setConverterRawInput("");
    setConverterOutput("");
    setShowConverter(true);
  };

  const applyCheckedColumns = (nextColIds: string[]) => {
    const validIds = columns
      .map((c) => c.id)
      .filter((id) => nextColIds.includes(id));
    setSelectedConverterColIds(validIds);
    setConverterSourceColId("");
    setConverterOutput("");

    if (validIds.length === 0) {
      setConverterRawInput("");
      return;
    }

    const built = buildCombinedMarksFromColIds(validIds);
    setConverterFromMax(built.combinedMax > 0 ? built.combinedMax : 20);
    setConverterRawInput(built.text);
  };

  const toggleConverterColumnCheck = (colId: string) => {
    const exists = selectedConverterColIds.includes(colId);
    const nextIds = exists
      ? selectedConverterColIds.filter((id) => id !== colId)
      : [...selectedConverterColIds, colId];
    applyCheckedColumns(nextIds);
  };

  const handleSelectConverterColumn = (colId: string) => {
    setConverterSourceColId(colId);
    setConverterOutput("");
    if (!colId) {
      setSelectedConverterColIds([]);
      setConverterRawInput("");
      return;
    }
    const chosenCol = columns.find((c) => c.id === colId);
    if (!chosenCol) return;
    setSelectedConverterColIds([colId]);
    setConverterFromMax(chosenCol.maxMarks);
    const colMarks = alphabeticalStudents
      .map((stu) => {
        const cell = scoresMap[stu.id]?.[chosenCol.id];
        if (!cell) return "";
        if (cell.absent) return t.absLabel;
        return cell.value !== null ? String(cell.value) : "";
      })
      .join("\n");
    setConverterRawInput(colMarks);
  };

  const selectedCombinedMax = useMemo(() => {
    return (
      Math.round(
        columns
          .filter((c) => selectedConverterColIds.includes(c.id))
          .reduce((acc, c) => acc + (Number(c.maxMarks) || 0), 0) * 100
      ) / 100
    );
  }, [columns, selectedConverterColIds]);

  const handleRunConverter = () => {
    const fromMax = Number(converterFromMax);
    const toMax = Number(converterToMax);
    if (
      !Number.isFinite(fromMax) ||
      fromMax <= 0 ||
      !Number.isFinite(toMax) ||
      toMax <= 0
    ) {
      showLocalNotice("converter", t.errInvalidMax);
      return;
    }

    const lines = converterRawInput.split(/\r?\n/);
    const hasAny = lines.some((l) => l.trim() !== "");
    if (!hasAny) {
      showLocalNotice("converter", t.errClipboardEmpty);
      return;
    }

    const convertedLines = lines.map((line) => {
      const clean = line.trim();
      if (!clean) return "";
      const upper = clean.toUpperCase();
      if (upper === "ABS" || upper === "N/A") {
        return t.absLabel;
      }
      const x = Number(clean);
      if (!Number.isFinite(x)) return clean;
      const scaled = (x / fromMax) * toMax;
      return String(Math.round(scaled * 100) / 100);
    });

    setConverterOutput(convertedLines.join("\n"));
  };

  const handleCopyConverterOutput = async () => {
    if (!converterOutput) {
      showLocalNotice("converter", t.errClipboardEmpty);
      return;
    }
    try {
      await navigator.clipboard.writeText(converterOutput);
      showLocalNotice(
        "converter",
        `${t.okCopiedColPrefix} ${t.converterCopyOutBtn}.`
      );
    } catch {
      showLocalNotice("converter", t.errClipboardAccess);
    }
  };

  const getStudentRowSummary = useCallback(
    (studentId: string) => {
      let totalEarned = 0;
      let totalPossible = 0;
      let satCount = 0;
      for (const col of columns) {
        const cell = scoresMap[studentId]?.[col.id];
        if (
          cell &&
          !cell.absent &&
          typeof cell.value === "number" &&
          cell.value > 0
        ) {
          totalEarned += cell.value;
          totalPossible += col.maxMarks;
          satCount++;
        }
      }
      const avgPct =
        totalPossible > 0
          ? Math.round((totalEarned / totalPossible) * 1000) / 10
          : 0;
      const hasAnyMark = satCount > 0;
      const grade = resolveGradeFromPct(avgPct, hasAnyMark);
      return {
        totalEarned: Math.round(totalEarned * 100) / 100,
        totalPossible: Math.round(totalPossible * 100) / 100,
        satCount,
        hasAnyMark,
        avgPct,
        grade,
      };
    },
    [columns, scoresMap]
  );

  // Used ONLY on View / Print Sheet: sorted 1st -> last by marks with standard competition ranking (1, 1, 3) & grade
  const printableRankedStudents = useMemo(() => {
    const withSummaries = alphabeticalStudents.map((stu) => ({
      student: stu,
      summary: getStudentRowSummary(stu.id),
    }));

    withSummaries.sort((a, b) => {
      if (a.summary.hasAnyMark !== b.summary.hasAnyMark) {
        return a.summary.hasAnyMark ? -1 : 1;
      }
      if (b.summary.avgPct !== a.summary.avgPct) {
        return b.summary.avgPct - a.summary.avgPct;
      }
      if (b.summary.totalEarned !== a.summary.totalEarned) {
        return b.summary.totalEarned - a.summary.totalEarned;
      }
      return String(a.student.fullName || "").localeCompare(
        String(b.student.fullName || ""),
        undefined,
        { sensitivity: "base", numeric: true }
      );
    });

    let currentRank = 0;
    return withSummaries.map((item, idx) => {
      if (!item.summary.hasAnyMark) {
        return {
          ...item,
          rank: idx + 1,
        };
      }
      if (idx === 0) {
        currentRank = 1;
      } else {
        const prev = withSummaries[idx - 1];
        const tied =
          prev.summary.hasAnyMark &&
          prev.summary.avgPct === item.summary.avgPct &&
          prev.summary.totalEarned === item.summary.totalEarned;
        if (!tied) {
          currentRank = idx + 1;
        }
      }
      return {
        ...item,
        rank: currentRank,
      };
    });
  }, [alphabeticalStudents, getStudentRowSummary]);

  const columnStats = useMemo(() => {
    const totalLearners = alphabeticalStudents.length;
    const stats: Record<
      string,
      {
        classAvg: number;
        ratePct: number;
        completionPct: number;
        missingLearners: StudentItem[];
      }
    > = {};

    for (const col of columns) {
      let sumMarks = 0;
      let satCount = 0;
      let absentCount = 0;
      const missingLearners: StudentItem[] = [];

      for (const stu of alphabeticalStudents) {
        const cell = scoresMap[stu.id]?.[col.id];
        if (cell?.absent) {
          absentCount++;
        } else if (typeof cell?.value === "number" && Number.isFinite(cell.value)) {
          if (cell.value > 0) {
            sumMarks += cell.value;
            satCount++;
          }
        } else {
          missingLearners.push(stu);
        }
      }

      const classAvg =
        satCount > 0 ? Math.round((sumMarks / satCount) * 100) / 100 : 0;
      const ratePct =
        satCount > 0 && col.maxMarks > 0
          ? Math.round(((classAvg / col.maxMarks) * 100) * 10) / 10
          : 0;
      const completionPct =
        totalLearners > 0
          ? Math.round(((satCount + absentCount) / totalLearners) * 1000) / 10
          : 0;

      stats[col.id] = { classAvg, ratePct, completionPct, missingLearners };
    }

    return stats;
  }, [columns, alphabeticalStudents, scoresMap]);

  const overallSheetSummary = useMemo(() => {
    if (alphabeticalStudents.length === 0 || columns.length === 0) {
      return { classAvgPct: 0, totalAvgEarned: 0, totalPossibleMarks: 0 };
    }
    let pctSum = 0;
    let earnedSum = 0;
    let possibleSum = 0;
    let activeRows = 0;

    for (const stu of alphabeticalStudents) {
      const row = getStudentRowSummary(stu.id);
      if (row.satCount > 0) {
        pctSum += row.avgPct;
        earnedSum += row.totalEarned;
        possibleSum += row.totalPossible;
        activeRows++;
      }
    }

    const avgRowCount = alphabeticalStudents.length;
    return {
      classAvgPct:
        activeRows > 0 ? Math.round((pctSum / activeRows) * 10) / 10 : 0,
      totalAvgEarned:
        avgRowCount > 0 ? Math.round((earnedSum / avgRowCount) * 100) / 100 : 0,
      totalPossibleMarks:
        avgRowCount > 0
          ? Math.round((possibleSum / avgRowCount) * 100) / 100
          : 0,
    };
  }, [alphabeticalStudents, columns, getStudentRowSummary]);

  const activeSelectValue =
    selectedClass && selectedSubjectId
      ? `${selectedClass}__${selectedSubjectId}`
      : "";

  const getConfirmText = (action: ColumnActionKind) => {
    if (action === "copy") return t.confirmCopyMsg;
    if (action === "clear") return t.confirmClearMsg;
    return t.confirmDeleteMsg;
  };

  const isDenseColumns = columns.length >= 8;

  return (
    <div
      onClick={() => {
        if (pendingColAction) setPendingColAction(null);
        if (confirmSaveOpen) setConfirmSaveOpen(false);
      }}
      className="daily-marks-root space-y-4 rounded-3xl bg-gradient-to-br from-sky-300 via-cyan-200 to-teal-200 p-3 sm:p-4 border-2 border-teal-700 shadow-inner"
    >
      {/* FILTER BAR, ASSIGNED CLASS + SUBJECT DROPDOWN & ACTIONS */}
      <div className="no-print bg-sky-200/90 rounded-3xl border-2 border-slate-900 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black uppercase text-slate-950">
              {t.title} ({activeTerm} • {academicYear})
            </h2>
            <p className="text-xs font-medium text-slate-800">
              {t.subtitlePrefix} <strong>{session.schoolName}</strong>
              {t.subtitleSuffix}
            </p>
          </div>

          {registeredLevels.length > 1 && (
            <div className="flex flex-wrap gap-1.5 bg-teal-300/80 p-1 rounded-2xl border border-teal-700">
              {registeredLevels.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setShowConverter(false);
                    setCombineDropdownMode(false);
                    setConfirmSaveOpen(false);
                    setSelectedLevel(lvl);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                    selectedLevel === lvl
                      ? "bg-teal-900 text-amber-300 shadow"
                      : "text-slate-950 hover:bg-teal-400/50"
                  }`}
                >
                  {LEVEL_LABELS[lvl]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <label
              htmlFor="daily-assigned-class-subject-select"
              className="block text-[10px] font-black uppercase text-teal-950"
            >
              {t.selectClassSubject}
            </label>
            {assignedClassSubjectOptions.length === 0 ? (
              <div className="text-xs font-bold text-amber-950 bg-amber-100 border border-amber-500 rounded-xl px-3 py-2 w-fit">
                {t.noClassOrSubjectSelected}
              </div>
            ) : (
              <select
                id="daily-assigned-class-subject-select"
                value={activeSelectValue}
                onChange={(e) => {
                  setShowConverter(false);
                  setCombineDropdownMode(false);
                  setConfirmSaveOpen(false);
                  const [clsName, subId] = e.target.value.split("__");
                  setSelectedClass(clsName || "");
                  setSelectedSubjectId(subId || "");
                }}
                className="w-fit min-w-[230px] max-w-sm px-3.5 py-2 rounded-xl border-2 border-slate-950 bg-slate-950 text-amber-300 text-xs font-black shadow cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-600"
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

          {selectedClass && activeSubject && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (showConverter) {
                    setShowConverter(false);
                    setCombineDropdownMode(false);
                  } else {
                    openMarksConverter();
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black border-2 border-slate-950 shadow cursor-pointer"
              >
                {showConverter ? t.backToEntryBtn : t.converterBtn}
              </button>

              {!showConverter && (
                <button
                  type="button"
                  onClick={() => {
                    setShowConverter(false);
                    setCombineDropdownMode(false);
                    setConfirmSaveOpen(false);
                    setShowPrintSheetView((prev) => !prev);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-black border-2 border-slate-950 shadow cursor-pointer"
                >
                  {showPrintSheetView ? t.backToEntryBtn : t.viewPrintSheetBtn}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* DEDICATED MARKS CONVERTER SCREEN */}
      {showConverter && selectedClass && activeSubject ? (
        <div className="no-print bg-amber-100 rounded-3xl border-2 border-slate-950 p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black uppercase text-slate-950">
              {t.converterTitle} — ({selectedClass}) {activeSubject.name}
            </h3>
            {combineDropdownMode && selectedConverterColIds.length > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-950 text-amber-300 text-[11px] font-black font-mono">
                {selectedConverterColIds.length} {t.dailyColsLabel} •{" "}
                {t.converterCombinedSumLabel}: /{selectedCombinedMax}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                {t.converterPickColLabel}
              </label>
              <select
                value={
                  combineDropdownMode ? "__COMBINE__" : converterSourceColId
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__COMBINE__") {
                    setCombineDropdownMode(true);
                    setConverterSourceColId("");
                    setConverterOutput("");
                    applyCheckedColumns(selectedConverterColIds);
                    return;
                  }
                  setCombineDropdownMode(false);
                  handleSelectConverterColumn(val);
                }}
                className="w-full px-3 py-1.5 rounded-xl border-2 border-slate-900 bg-white text-xs font-black text-slate-950 cursor-pointer"
              >
                <option value="">{t.converterManualOption}</option>
                {columns.length > 1 && (
                  <option value="__COMBINE__">
                    {t.converterCombineOption}
                  </option>
                )}
                {columns.map((col, idx) => (
                  <option key={`conv-col-${col.id}`} value={col.id}>
                    COL {String.fromCharCode(65 + idx)} — {col.title} ({col.date} • /
                    {col.maxMarks})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                {t.converterFromMaxLabel}
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={converterFromMax}
                onChange={(e) => setConverterFromMax(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl border-2 border-slate-900 bg-white text-xs font-black"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                {t.converterToMaxLabel}
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={converterToMax}
                onChange={(e) => setConverterToMax(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl border-2 border-slate-900 bg-white text-xs font-black"
              />
            </div>
          </div>

          {combineDropdownMode && (
            <div className="bg-amber-50 rounded-2xl border-2 border-slate-900 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase text-slate-950">
                  {t.converterTickColsLabel}
                </span>
                {columns.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyCheckedColumns(columns.map((c) => c.id))
                      }
                      className="px-2 py-0.5 rounded-lg bg-slate-900 text-amber-300 text-[10px] font-black cursor-pointer"
                    >
                      {t.converterSelectAllBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCheckedColumns([])}
                      className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-950 border border-slate-700 text-[10px] font-black cursor-pointer"
                    >
                      {t.converterClearTicksBtn}
                    </button>
                  </div>
                )}
              </div>

              {columns.length === 0 ? (
                <p className="text-xs font-semibold text-slate-700">
                  {t.converterNoColsHint}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {columns.map((col, idx) => {
                    const colLetter = String.fromCharCode(65 + idx);
                    const isTicked = selectedConverterColIds.includes(col.id);
                    return (
                      <label
                        key={`tick-col-${col.id}`}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border-2 text-xs font-black cursor-pointer ${
                          isTicked
                            ? "bg-slate-950 text-amber-300 border-slate-950"
                            : "bg-white text-slate-950 border-slate-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isTicked}
                          onChange={() => toggleConverterColumnCheck(col.id)}
                          className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                        />
                        <span>
                          COL {colLetter} — {col.title} ({t.maxPrefix}
                          {col.maxMarks})
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                {t.converterSourceLabel}
              </label>
              <textarea
                rows={10}
                value={converterRawInput}
                onChange={(e) => setConverterRawInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-slate-900 bg-white text-xs font-mono font-bold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                {t.converterCopyOutBtn}
              </label>
              <textarea
                rows={10}
                readOnly
                value={converterOutput}
                className="w-full px-3 py-2 rounded-xl border-2 border-slate-900 bg-emerald-50 text-xs font-mono font-black text-slate-950 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunConverter}
              className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-black border-2 border-slate-950 cursor-pointer"
            >
              {t.converterConvertBtn}
            </button>
            <button
              type="button"
              onClick={handleCopyConverterOutput}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black border-2 border-slate-950 cursor-pointer"
            >
              {t.converterCopyOutBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setCombineDropdownMode(false);
                setConverterSourceColId("");
                setSelectedConverterColIds([]);
                setConverterRawInput("");
                setConverterOutput("");
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black border-2 border-slate-950 cursor-pointer"
            >
              {t.converterClearBtn}
            </button>
            {localNotice?.scope === "converter" && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-black">
                {localNotice.text}
              </span>
            )}
          </div>
        </div>
      ) : selectedClass && activeSubject && showPrintSheetView ? (
        /* PRINTABLE SHEET ONLY: SORTED 1ST -> LAST BY MARKS WITH RANK & COLORED GRADE */
        <div className="printable-marks-paper bg-white rounded-3xl border-2 border-slate-950 p-3 sm:p-5 shadow-sm space-y-3">
          <div className="no-print flex items-center justify-between gap-2 pb-2 border-b border-slate-300">
            <span className="text-xs font-black uppercase text-slate-800">
              ({selectedClass}) {activeSubject.name}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowConverter(false);
                setCombineDropdownMode(false);
                setPendingColAction(null);
                setConfirmSaveOpen(false);
                window.print();
              }}
              className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-amber-300 text-xs font-black cursor-pointer"
            >
              {t.printSheetBtn}
            </button>
          </div>

          <div className="text-center space-y-0.5">
            <h3 className="text-base font-black uppercase text-slate-950">
              {session.schoolName}
            </h3>
            <p className="text-xs font-bold text-slate-800 uppercase">
              ({selectedClass}) {activeSubject.name} • {activeTerm} •{" "}
              {academicYear}
            </p>
            <p className="text-[11px] font-semibold text-slate-600">
              {teacherName} • {alphabeticalStudents.length} {t.learnersLabel}
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-900 rounded-xl">
            <table
              className={`w-full border-collapse text-left ${
                isDenseColumns ? "text-[11px]" : "text-xs"
              }`}
            >
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th
                    className={`sticky left-0 z-20 bg-slate-900 border border-slate-700 text-center w-8 ${
                      isDenseColumns ? "p-1" : "p-1.5"
                    }`}
                  >
                    #
                  </th>
                  <th
                    className={`sticky left-8 z-20 bg-slate-900 border border-slate-700 w-[132px] min-w-[115px] max-w-[145px] ${
                      isDenseColumns ? "p-1" : "p-1.5"
                    }`}
                  >
                    {t.learnerHeader}
                  </th>
                  {columns.map((col) => (
                    <th
                      key={`print-${col.id}`}
                      className={`border border-slate-700 text-center ${
                        isDenseColumns ? "p-1 min-w-[66px]" : "p-1.5 min-w-[78px]"
                      }`}
                    >
                      <div className="truncate">{col.title}</div>
                      <div className="text-[9px] text-amber-300 font-mono">
                        {col.date} ({t.maxPrefix}
                        {col.maxMarks})
                      </div>
                    </th>
                  ))}
                  <th
                    className={`border border-slate-700 text-center ${
                      isDenseColumns ? "p-1 min-w-[58px]" : "p-1.5 min-w-[68px]"
                    }`}
                  >
                    {t.totalEarnedHeader}
                  </th>
                  <th
                    className={`border border-slate-700 text-center ${
                      isDenseColumns ? "p-1 min-w-[60px]" : "p-1.5 min-w-[70px]"
                    }`}
                  >
                    {t.avgPctHeader}
                  </th>
                  <th
                    className={`border border-slate-700 text-center ${
                      isDenseColumns ? "p-1 min-w-[50px]" : "p-1.5 min-w-[58px]"
                    }`}
                  >
                    {t.rankHeader}
                  </th>
                  <th
                    className={`border border-slate-700 text-center ${
                      isDenseColumns ? "p-1 min-w-[52px]" : "p-1.5 min-w-[60px]"
                    }`}
                  >
                    {t.gradeHeader}
                  </th>
                </tr>
              </thead>
              <tbody>
                {printableRankedStudents.map(
                  ({ student: stu, summary, rank }, idx) => {
                    const isTotalBelowAvg =
                      summary.hasAnyMark &&
                      summary.totalEarned < overallSheetSummary.totalAvgEarned;
                    const isRateBelowAvg =
                      summary.hasAnyMark &&
                      summary.avgPct < overallSheetSummary.classAvgPct;
                    const rowBg = idx % 2 === 0 ? "bg-white" : "bg-slate-50";

                    return (
                      <tr
                        key={`print-row-${stu.id}`}
                        className={`${rowBg} printable-row`}
                      >
                        <td
                          className={`sticky left-0 z-10 ${rowBg} border border-slate-400 text-center font-mono text-slate-700 ${
                            isDenseColumns ? "p-1" : "p-1.5"
                          }`}
                        >
                          {idx + 1}
                        </td>
                        <td
                          className={`sticky left-8 z-10 ${rowBg} border border-slate-400 font-semibold text-slate-950 whitespace-nowrap max-w-[145px] truncate ${
                            isDenseColumns ? "p-1" : "p-1.5"
                          }`}
                          title={stu.fullName}
                        >
                          {stu.fullName}
                        </td>
                        {columns.map((col) => {
                          const cell = scoresMap[stu.id]?.[col.id];
                          const display = cell?.absent
                            ? t.absLabel
                            : typeof cell?.value === "number"
                            ? String(cell.value)
                            : "-";
                          return (
                            <td
                              key={`print-cell-${stu.id}-${col.id}`}
                              className={`border border-slate-400 text-center font-mono font-bold text-slate-900 ${
                                isDenseColumns ? "p-1" : "p-1.5"
                              }`}
                            >
                              {display}
                            </td>
                          );
                        })}
                        <td
                          className={`border border-slate-400 text-center font-mono font-black ${
                            isDenseColumns ? "p-1" : "p-1.5"
                          } ${
                            isTotalBelowAvg ? "text-red-600" : "text-slate-950"
                          }`}
                        >
                          {summary.totalEarned}
                        </td>
                        <td
                          className={`border border-slate-400 text-center font-mono font-black ${
                            isDenseColumns ? "p-1" : "p-1.5"
                          } ${
                            isRateBelowAvg ? "text-red-600" : "text-slate-950"
                          }`}
                        >
                          {summary.avgPct}%
                        </td>
                        <td
                          className={`border border-slate-400 text-center font-mono font-black text-slate-950 ${
                            isDenseColumns ? "p-1" : "p-1.5"
                          }`}
                        >
                          {rank}
                        </td>
                        <td
                          className={`border border-slate-400 text-center font-black ${
                            isDenseColumns ? "p-1" : "p-1.5"
                          }`}
                        >
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-black ${summary.grade.badgeClass}`}
                          >
                            {summary.grade.letter}
                          </span>
                        </td>
                      </tr>
                    );
                  }
                )}
                {printableRankedStudents.length > 0 && columns.length > 0 && (
                  <tr className="bg-slate-200 font-black text-slate-950 text-[11px] last-page-summary-row printable-row">
                    <td
                      colSpan={2}
                      className="sticky left-0 z-10 bg-slate-200 p-1.5 border border-slate-500 uppercase"
                    >
                      {t.classAvgLabel} &amp; {t.passRateLabel}
                    </td>
                    {columns.map((col) => {
                      const st = columnStats[col.id];
                      return (
                        <td
                          key={`print-summary-${col.id}`}
                          className="p-1.5 border border-slate-500 text-center font-mono"
                        >
                          <div>
                            {st?.classAvg ?? 0}
                            {t.maxPrefix}
                            {col.maxMarks}
                          </div>
                          <div>{st?.ratePct ?? 0}%</div>
                        </td>
                      );
                    })}
                    <td className="p-1.5 border border-slate-500 text-center font-mono">
                      {overallSheetSummary.totalAvgEarned}
                    </td>
                    <td className="p-1.5 border border-slate-500 text-center font-mono">
                      {overallSheetSummary.classAvgPct}%
                    </td>
                    <td className="p-1.5 border border-slate-500 text-center font-mono">
                      -
                    </td>
                    <td className="p-1.5 border border-slate-500 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-black ${
                          resolveGradeFromPct(
                            overallSheetSummary.classAvgPct,
                            overallSheetSummary.classAvgPct > 0
                          ).badgeClass
                        }`}
                      >
                        {
                          resolveGradeFromPct(
                            overallSheetSummary.classAvgPct,
                            overallSheetSummary.classAvgPct > 0
                          ).letter
                        }
                      </span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* ADD COLUMN INPUT FORM */}
          {selectedClass && activeSubject && (
            <form
              onSubmit={handleAddDailyColumn}
              className="no-print bg-cyan-200/90 rounded-3xl border-2 border-slate-900 p-4 shadow-sm space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                    {t.assessmentDate}
                  </label>
                  <input
                    type="date"
                    value={newColDate}
                    onChange={(e) => {
                      setShowConverter(false);
                      setCombineDropdownMode(false);
                      setConfirmSaveOpen(false);
                      setNewColDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl border-2 border-slate-800 bg-sky-100 text-slate-950 text-xs font-black focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                    {t.assessmentName}
                  </label>
                  <input
                    type="text"
                    value={newColTitle}
                    onChange={(e) => {
                      setShowConverter(false);
                      setCombineDropdownMode(false);
                      setConfirmSaveOpen(false);
                      setNewColTitle(e.target.value);
                    }}
                    placeholder={t.assessmentPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border-2 border-slate-800 bg-sky-100 text-slate-950 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-900 mb-1">
                    {t.maxMark}
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={newColMax}
                    onChange={(e) => {
                      setShowConverter(false);
                      setCombineDropdownMode(false);
                      setConfirmSaveOpen(false);
                      setNewColMax(Number(e.target.value));
                    }}
                    className="w-full px-3 py-2 rounded-xl border-2 border-slate-800 bg-sky-100 text-slate-950 text-xs font-black focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white text-xs font-black uppercase tracking-wider border-2 border-slate-950 shadow cursor-pointer"
                >
                  {t.addColumnBtn}
                </button>
              </div>
              {localNotice?.scope === "form" && (
                <div className="inline-block px-2.5 py-1 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-black">
                  {localNotice.text}
                </div>
              )}
            </form>
          )}

          {/* MARKS REGISTRATION GRID: ALPHABETICAL ORDER, NO RANK/GRADE/AUTO-SORT */}
          {selectedClass && activeSubject && (
            <div className="no-print bg-sky-200/90 rounded-3xl border-2 border-slate-900 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black uppercase text-slate-950">
                  ({selectedClass}) {activeSubject.name} — {t.sheetHeadingPrefix} (
                  {columns.length} {t.dailyColsLabel} •{" "}
                  {alphabeticalStudents.length} {t.learnersLabel})
                </h3>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex flex-wrap items-center gap-2"
                >
                  {localNotice?.scope === "sheet" && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-black shadow">
                      {localNotice.text}
                    </span>
                  )}

                  {confirmSaveOpen ? (
                    <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-200 border-2 border-slate-950 text-slate-950 text-[11px] font-black shadow">
                      <span>{t.saveConfirmPrompt}</span>
                      <button
                        type="button"
                        onClick={handleSaveMarks}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-black cursor-pointer"
                      >
                        {t.saveConfirmYesBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSaveOpen(false)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black cursor-pointer"
                      >
                        {t.cancelBtn}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowConverter(false);
                        setCombineDropdownMode(false);
                        setPendingColAction(null);
                        setConfirmSaveOpen(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black border-2 border-slate-950 shadow cursor-pointer"
                    >
                      {t.saveMarksBtn}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleRetrieveMarks}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black border-2 border-slate-950 shadow cursor-pointer"
                  >
                    {t.retrieveMarksBtn}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border-2 border-slate-950 rounded-2xl bg-sky-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-950 text-white">
                      <th className="sticky left-0 z-20 bg-slate-950 px-1.5 py-2 border-r border-slate-700 font-black w-8 text-center">
                        #
                      </th>
                      <th className="sticky left-8 z-20 bg-slate-950 px-2 py-2 border-r-4 border-black font-black w-[132px] min-w-[115px] max-w-[145px] shadow-[3px_0_6px_rgba(0,0,0,0.45)]">
                        {t.learnerHeader}
                      </th>
                      {columns.map((col, idx) => {
                        const colLetter = String.fromCharCode(65 + idx);
                        const isEditing = editingColId === col.id;
                        const isConfirming =
                          pendingColAction?.colId === col.id;

                        return (
                          <th
                            key={col.id}
                            onClick={(e) => e.stopPropagation()}
                            className={`px-1.5 py-2 border-r border-slate-700 font-black text-center bg-slate-950 align-top ${
                              isDenseColumns ? "min-w-[138px]" : "min-w-[162px]"
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-1 text-left">
                                <input
                                  type="text"
                                  value={editColTitle}
                                  onChange={(e) =>
                                    setEditColTitle(e.target.value)
                                  }
                                  placeholder={t.assessmentName}
                                  className="w-full px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-500 text-[10px] font-bold"
                                />
                                <div className="flex items-center gap-1">
                                  <input
                                    type="date"
                                    value={editColDate}
                                    onChange={(e) =>
                                      setEditColDate(e.target.value)
                                    }
                                    className="w-1/2 px-1 py-0.5 rounded bg-slate-800 text-cyan-200 border border-slate-500 text-[9px] font-bold"
                                  />
                                  <input
                                    type="number"
                                    min={1}
                                    step="any"
                                    value={editColMax}
                                    onChange={(e) =>
                                      setEditColMax(e.target.value)
                                    }
                                    className="w-1/2 px-1 py-0.5 rounded bg-slate-800 text-emerald-300 border border-slate-500 text-[10px] font-mono font-bold"
                                  />
                                </div>
                                <div className="flex items-center justify-center gap-1 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => saveEditedColumn(col.id)}
                                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-black cursor-pointer"
                                  >
                                    {t.saveColEditBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingColId(null)}
                                    className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-[9px] font-black cursor-pointer"
                                  >
                                    {t.cancelBtn}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="text-[9px] font-mono text-cyan-300">
                                  COL {colLetter} • {col.date}
                                </div>
                                <div className="text-amber-300 truncate max-w-[148px] mx-auto">
                                  {col.title}
                                </div>
                                <div className="text-[10px] font-bold text-emerald-300 mb-1">
                                  {t.maxPrefix}
                                  {col.maxMarks}
                                </div>

                                <div className="flex items-center justify-center gap-1 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowConverter(false);
                                      setCombineDropdownMode(false);
                                      setConfirmSaveOpen(false);
                                      setPendingColAction({
                                        colId: col.id,
                                        action: "copy",
                                      });
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[9px] font-black cursor-pointer"
                                  >
                                    {t.copyBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowConverter(false);
                                      setCombineDropdownMode(false);
                                      setConfirmSaveOpen(false);
                                      setPendingColAction({
                                        colId: col.id,
                                        action: "clear",
                                      });
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-amber-400 hover:bg-amber-500 text-slate-950 text-[9px] font-black cursor-pointer"
                                  >
                                    {t.clearBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEditingColumn(col)}
                                    className="px-1.5 py-0.5 rounded bg-sky-500 hover:bg-sky-600 text-slate-950 text-[9px] font-black cursor-pointer"
                                  >
                                    {t.editColBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowConverter(false);
                                      setCombineDropdownMode(false);
                                      setConfirmSaveOpen(false);
                                      setPendingColAction({
                                        colId: col.id,
                                        action: "delete",
                                      });
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[9px] font-black cursor-pointer"
                                  >
                                    {t.deleteColBtn}
                                  </button>
                                </div>
                              </>
                            )}

                            {isConfirming && pendingColAction && (
                              <div className="mt-1.5 p-1.5 rounded-lg bg-amber-200 text-slate-950 border border-amber-500 text-[9px] font-black space-y-1">
                                <div>
                                  {getConfirmText(pendingColAction.action)}
                                </div>
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      confirmPendingColumnAction(col)
                                    }
                                    className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[9px] font-black cursor-pointer"
                                  >
                                    {t.okBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingColAction(null)}
                                    className="px-2 py-0.5 rounded bg-slate-800 text-white text-[9px] font-black cursor-pointer"
                                  >
                                    {t.cancelBtn}
                                  </button>
                                </div>
                              </div>
                            )}

                            {localNotice?.scope === `col-${col.id}` && (
                              <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-900 text-emerald-200 text-[9px] font-black">
                                {localNotice.text}
                              </div>
                            )}
                          </th>
                        );
                      })}
                      <th className="px-2 py-2 border-r border-slate-700 font-black text-center min-w-[74px] bg-indigo-950">
                        {t.totalEarnedHeader}
                      </th>
                      <th className="px-2 py-2 font-black text-center min-w-[74px] bg-teal-950">
                        {t.avgPctHeader}
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {alphabeticalStudents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4 + columns.length}
                          className="p-6 text-center text-slate-900 font-bold bg-sky-200"
                        >
                          {t.noLearnersInClass} {selectedClass}.
                        </td>
                      </tr>
                    ) : (
                      alphabeticalStudents.map((stu, sIdx) => {
                        const summary = getStudentRowSummary(stu.id);
                        const isTotalBelowAvg =
                          summary.hasAnyMark &&
                          summary.totalEarned <
                            overallSheetSummary.totalAvgEarned;
                        const isRateBelowAvg =
                          summary.hasAnyMark &&
                          summary.avgPct < overallSheetSummary.classAvgPct;
                        const stickyOpaqueBg =
                          sIdx % 2 === 0 ? "bg-[#bae6fd]" : "bg-[#7dd3fc]";
                        const rowOpaqueBg =
                          sIdx % 2 === 0 ? "bg-sky-200" : "bg-sky-300";

                        return (
                          <tr key={stu.id} className={rowOpaqueBg}>
                            <td
                              className={`sticky left-0 z-10 ${stickyOpaqueBg} px-1.5 py-1.5 border-b border-r border-sky-600 font-mono font-bold text-slate-800 text-center`}
                            >
                              {sIdx + 1}
                            </td>
                            <td
                              className={`sticky left-8 z-10 ${stickyOpaqueBg} px-2 py-1.5 border-b border-r-4 border-black font-semibold text-slate-950 whitespace-nowrap max-w-[145px] truncate shadow-[3px_0_6px_rgba(0,0,0,0.22)]`}
                              title={stu.fullName}
                            >
                              {stu.fullName}
                            </td>

                            {columns.map((col, cIdx) => {
                              const key = `${stu.id}__${col.id}`;
                              const cell = scoresMap[stu.id]?.[col.id] || {
                                value: null,
                                absent: false,
                              };
                              const cellAlertText = cellAlerts[key];
                              const isBelowHalf =
                                !cell.absent &&
                                typeof cell.value === "number" &&
                                cell.value < col.maxMarks / 2;

                              return (
                                <td
                                  key={col.id}
                                  className="relative p-1 border-b border-r border-sky-600 text-center"
                                >
                                  <div className="flex flex-col items-center gap-0.5">
                                    <div className="flex items-center justify-center gap-1">
                                      <input
                                        ref={(el) => {
                                          inputRefs.current[key] = el;
                                        }}
                                        type="text"
                                        inputMode="decimal"
                                        disabled={cell.absent}
                                        placeholder={`1-${col.maxMarks}`}
                                        value={
                                          cell.absent
                                            ? t.absLabel
                                            : draftsMap[key] ?? ""
                                        }
                                        onFocus={() => {
                                          setShowConverter(false);
                                          setCombineDropdownMode(false);
                                          setConfirmSaveOpen(false);
                                        }}
                                        onChange={(e) =>
                                          handleCellChange(
                                            stu.id,
                                            col,
                                            e.target.value
                                          )
                                        }
                                        onPaste={(e) =>
                                          handleCellPaste(e, sIdx, col)
                                        }
                                        onKeyDown={(e) =>
                                          handleKeyDown(e, sIdx, cIdx)
                                        }
                                        className={`w-14 px-1 py-1 rounded-lg border-2 text-center font-mono font-black text-xs focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                                          cellAlertText
                                            ? "bg-rose-200 border-rose-700 text-rose-950"
                                            : cell.absent
                                            ? "bg-amber-200 border-amber-600 text-amber-950"
                                            : isBelowHalf
                                            ? "bg-rose-100 border-rose-600 text-rose-800"
                                            : "bg-sky-100 border-sky-700 text-slate-950"
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        title={t.markAbsentTitle}
                                        onClick={() => {
                                          setShowConverter(false);
                                          setCombineDropdownMode(false);
                                          setConfirmSaveOpen(false);
                                          toggleAbsent(stu.id, col);
                                        }}
                                        className={`px-1.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                                          cell.absent
                                            ? "bg-amber-400 border-amber-700 text-slate-950"
                                            : "bg-sky-300 border-sky-700 text-slate-900 hover:bg-amber-200"
                                        }`}
                                      >
                                        {t.absLabel}
                                      </button>
                                    </div>

                                    {cellAlertText && (
                                      <div className="z-30 mt-0.5 px-2 py-0.5 rounded-md bg-rose-700 text-white text-[10px] font-black shadow-md whitespace-nowrap">
                                        {cellAlertText}
                                      </div>
                                    )}
                                  </div>
                                </td>
                              );
                            })}

                            <td
                              className={`px-2 py-1.5 border-b border-r border-sky-600 text-center font-mono font-black ${
                                isTotalBelowAvg
                                  ? "text-red-600 bg-red-100"
                                  : "text-slate-950 bg-indigo-100/80"
                              }`}
                            >
                              {summary.totalEarned}
                            </td>
                            <td
                              className={`px-2 py-1.5 border-b border-sky-600 text-center font-mono font-black ${
                                isRateBelowAvg
                                  ? "text-red-600 bg-red-100"
                                  : "text-teal-950 bg-teal-100/80"
                              }`}
                            >
                              {summary.avgPct}%
                            </td>
                          </tr>
                        );
                      })
                    )}
                    {alphabeticalStudents.length > 0 && columns.length > 0 && (
                      <tr className="bg-slate-950 text-white font-black text-[11px] last-page-summary-row">
                        <td
                          colSpan={2}
                          className="sticky left-0 z-20 bg-slate-950 px-2 py-2 border-r-4 border-black uppercase shadow-[3px_0_6px_rgba(0,0,0,0.45)]"
                        >
                          {t.classAvgLabel} &amp; {t.passRateLabel}
                        </td>
                        {columns.map((col) => {
                          const st = columnStats[col.id];
                          const missingList = st?.missingLearners ?? [];
                          const isExpanded = !!expandedMissingColIds[col.id];
                          return (
                            <td
                              key={`foot-${col.id}`}
                              className="px-1.5 py-2 border-r border-slate-700 text-center leading-tight bg-indigo-950 align-top"
                            >
                              <div className="text-amber-300 font-mono">
                                Avg: {st?.classAvg ?? 0}
                                {t.maxPrefix}
                                {col.maxMarks}
                              </div>
                              <div className="text-emerald-300 font-mono text-[10px]">
                                Rate: {st?.ratePct ?? 0}%
                              </div>
                              <div className="text-cyan-200 text-[9px]">
                                {t.completionLabel}: {st?.completionPct ?? 0}%
                              </div>
                              {missingList.length === 0 ? (
                                <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-900/90 text-emerald-200 border border-emerald-500/60 text-[9px] font-black">
                                  {t.allRegisteredLabel}
                                </div>
                              ) : (
                                <div className="mt-1 space-y-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedMissingColIds((prev) => ({
                                        ...prev,
                                        [col.id]: !prev[col.id],
                                      }));
                                    }}
                                    className="w-full px-1.5 py-0.5 rounded bg-rose-900/95 hover:bg-rose-800 text-rose-100 border border-rose-400 text-[9px] font-black cursor-pointer transition"
                                  >
                                    {missingList.length}{" "}
                                    {t.missingLearnersLabel}
                                  </button>
                                  {isExpanded && (
                                    <div className="px-1.5 py-1 rounded bg-slate-900 text-amber-200 border border-rose-400/70 text-[8px] font-bold leading-snug break-words text-left">
                                      {missingList
                                        .map((m) => m.fullName)
                                        .join(", ")}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-2 py-2 border-r border-slate-700 text-center font-mono bg-indigo-900 text-amber-200 leading-tight">
                          <div>{t.classAvgLabel}</div>
                          <div>{overallSheetSummary.totalAvgEarned}</div>
                        </td>
                        <td className="px-2 py-2 text-center font-mono bg-teal-900 text-emerald-200 leading-tight">
                          <div>{t.passRateLabel}</div>
                          <div className="text-xs">
                            {overallSheetSummary.classAvgPct}%
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <style jsx>{`
        @media print {
          @page {
            size: landscape;
            margin: 8mm;
          }
          :global(html),
          :global(body),
          :global(main),
          :global(div) {
            overflow: visible !important;
            height: auto !important;
            max-height: none !important;
          }
          :global(body *) {
            visibility: hidden;
          }
          :global(.printable-marks-paper),
          :global(.printable-marks-paper *) {
            visibility: visible;
          }
          :global(.printable-marks-paper) {
            position: static !important;
            width: 100% !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            padding: 4px !important;
            background: #ffffff !important;
          }
          :global(.printable-marks-paper tr.printable-row) {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          :global(.printable-marks-paper thead) {
            display: table-header-group;
          }
          :global(.no-print) {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}