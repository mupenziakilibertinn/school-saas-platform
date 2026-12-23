"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { AccountantRoomProps } from "@/app/[schoolId]/finance/page";

interface PaymentEditAuditEntry {
  previousAmount: number;
  newAmount: number;
  delta: number;
  effects: string;
  editedAt: string;
  editedBy?: string;
  editedById?: string;
  previousMethod?: string;
  newMethod?: string;
}

interface PaymentInstallment {
  id: string;
  paymentKey: string;
  amount: number;
  paidAt: string;
  dayKey: string;
  method?: string;
  channel?: "cash" | "in_hand";
  accountId?: string;
  reference?: string;
  recordedBy?: string;
  recordedById?: string;
  term?: string;
  academicYear?: string;
  itemLabel?: string;
  sourceId?: string;
  sourceName?: string;
  subItemId?: string;
  subItemName?: string;
  classStream?: string;
  isMaterial?: boolean;
  materialUnit?: string;
  quantityDelivered?: number;
  editAudit?: PaymentEditAuditEntry[];
}

interface StudentRecord {
  id: string;
  name: string;
  sdmsCode: string;
  classStream: string;
  gender: string;
  levelKey: string;
  levelTitle: string;
}

interface ClassStreamConfig {
  id?: string;
  level: string;
  name: string;
  order?: number;
}

interface SubItemPriceRule {
  applyMode?: "level" | "class";
  levelKey?: string;
  levelLabel?: string;
  className?: string;
  amount?: number;
}

interface SourceSubItem {
  id: string;
  name: string;
  defaultAmount: number;
  classPrices: SubItemPriceRule[];
}

interface MaterialRequirementRule {
  id: string;
  name: string;
  quantityPerStudent: number;
  unit: string;
  amount: number;
  levelKey: string;
  levelLabel: string;
  classNames: string[];
  notes?: string;
}

interface IncomeSourceEntry {
  id: string;
  name: string;
  type: "fee" | "income";
  assignmentMode: "mandatory" | "accountant_assigned";
  appliesToStudents: boolean;
  assignedClassKeys: string[];
  assignedLevelKeys: string[];
  allowAmountEdit: boolean;
  defaultAmount: number;
  levelAmounts: Record<string, number>;
  classAmounts: Record<string, number>;
  subItems: SourceSubItem[];
  scheduleLabel?: string;
  isOptionalByDefault: boolean;
  isMaterial?: boolean;
  quantityPerStudent?: number;
  unit?: string;
}

interface PaymentMethodOption {
  id: string;
  name: string;
  accountType: string;
}

interface DiscountRequestRecord {
  id: string;
  studentId: string;
  sourceId: string;
  sourceName: string;
  subItemId?: string;
  subItemName?: string;
  discountType: "amount" | "percent";
  discountValue: number;
  computedAmount: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requestedBy?: string;
  createdAt: string;
  term?: string;
  academicYear?: string;
}

interface StudentItemLine {
  key: string;
  sourceId: string;
  sourceName: string;
  subItemId?: string;
  subItemName?: string;
  label: string;
  grossExpected: number;
  discountApproved: number;
  discountPending: number;
  expected: number;
  paid: number;
  balance: number;
  paymentsCount: number;
  allowAmountEdit: boolean;
  assignmentMode: "mandatory" | "accountant_assigned";
  isMaterial: boolean;
  quantityExpected: number;
  quantityPaid: number;
  unit: string;
  unitAmount: number;
}

type EnrollmentMap = Record<string, Record<string, string[]>>;
type ClassAssignmentMap = Record<string, string[]>;

const STRICT_NON_STUDENT_KEYWORDS = [
  "grant",
  "grants",
  "donation",
  "donations",
  "donor",
  "donors",
  "sponsor",
  "sponsorship",
  "sponsorships",
  "rent",
  "rental",
  "rentals",
  "lease",
  "canteen lease",
  "hall rental",
  "farm",
  "harvest",
  "interest",
  "subsidy",
  "subsidies",
  "government",
  "ngo",
  "non-student",
  "non student",
  "other non-student",
];

const STUDENT_PAYABLE_KEYWORDS = [
  "school fees",
  "fee",
  "fees",
  "tuition",
  "registration",
  "report card",
  "report",
  "inyubako",
  "assurance",
  "insurance",
  "imyidagaduro",
  "kuzamura ubushobozi",
  "ubushobozi",
  "breakfast",
  "lunch",
  "feeding",
  "meal",
  "meals",
  "uniform",
  "uniforms",
  "shirt",
  "short",
  "transport",
  "exam",
  "examination",
  "boarding",
  "addon",
  "add-on",
];

function normalizeSchoolKey(raw: string): string {
  return String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
}

function normKey(v?: string): string {
  return String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function makePeriodKey(year: string, term: string): string {
  return `${String(year || "2026-2027").trim().toLowerCase()}__${String(
    term || "Term 1"
  )
    .trim()
    .toLowerCase()}`;
}

function toDayKey(isoOrDate?: string): string {
  if (!isoOrDate) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
  }
  const d = new Date(isoOrDate);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return String(isoOrDate).slice(0, 10);
}

function compareStudentAlphabetical(aName: string, bName: string): number {
  const cleanA = String(aName || "").trim();
  const cleanB = String(bName || "").trim();
  const matchA = cleanA.match(/^(\d+)[\s.)\-:]*(.*)$/);
  const matchB = cleanB.match(/^(\d+)[\s.)\-:]*(.*)$/);
  if (matchA && matchB) {
    const numA = Number(matchA[1]);
    const numB = Number(matchB[1]);
    if (numA !== numB) return numA - numB;
    return matchA[2].trim().localeCompare(matchB[2].trim(), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }
  return cleanA.localeCompare(cleanB, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function getClassChronologicalRank(classStream: string): [
  number,
  number,
  string
] {
  const raw = String(classStream || "").trim();
  const k = normKey(raw);
  const pMatch =
    k.match(/\bp\s*([1-6])\b/) ||
    k.match(/primary\s*([1-6])/) ||
    k.match(/primary\s*(one|two|three|four|five|six)/);
  if (pMatch) {
    const wordMap: Record<string, number> = {
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
    };
    const grade = wordMap[pMatch[1]] || Number(pMatch[1]) || 99;
    return [20, grade, raw];
  }
  const sMatch =
    k.match(/\bs\s*([1-6])\b/) ||
    k.match(/senior\s*([1-6])/) ||
    k.match(/secondary\s*([1-6])/);
  if (sMatch) {
    const grade = Number(sMatch[1]) || 99;
    return [30, grade, raw];
  }
  if (
    k.includes("baby") ||
    k.includes("nursery") ||
    k.includes("pre") ||
    k.includes("middle") ||
    k.includes("top")
  ) {
    const subRank = k.includes("baby")
      ? 1
      : k.includes("middle")
      ? 2
      : k.includes("top")
      ? 3
      : 4;
    return [10, subRank, raw];
  }
  return [50, 99, raw];
}

function compareClassChronological(a: string, b: string): number {
  const [tierA, gradeA, rawA] = getClassChronologicalRank(a);
  const [tierB, gradeB, rawB] = getClassChronologicalRank(b);
  if (tierA !== tierB) return tierA - tierB;
  if (gradeA !== gradeB) return gradeA - gradeB;
  return rawA.localeCompare(rawB, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function isNonStudentSourceName(name: string): boolean {
  const k = normKey(name);
  if (!k) return false;
  if (k === "other income" || k === "other non-student income") return true;
  return STRICT_NON_STUDENT_KEYWORDS.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(k);
  });
}

function isStudentPayableName(
  name: string,
  explicitStudentFlag?: boolean
): boolean {
  if (isNonStudentSourceName(name)) return false;
  if (explicitStudentFlag === true) return true;
  const k = normKey(name);
  if (!k) return false;
  return STUDENT_PAYABLE_KEYWORDS.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(k);
  });
}

function resolveLevelKeyAndTitle(
  rawLevel?: string,
  classStream?: string
): { levelKey: string; levelTitle: string; levelOrder: number } {
  const cleanRaw = String(rawLevel || "").trim();
  const k = normKey(cleanRaw);
  if (
    k === "nursery" ||
    k.includes("nursery") ||
    k.includes("baby") ||
    k.includes("pre")
  ) {
    return { levelKey: "nursery", levelTitle: "Nursery Level", levelOrder: 1 };
  }
  if (
    k === "primary" ||
    k.includes("primary") ||
    /^p\s*[1-6]/.test(normKey(classStream))
  ) {
    return { levelKey: "primary", levelTitle: "Primary Level", levelOrder: 2 };
  }
  if (
    k === "olevel" ||
    k === "o-level" ||
    k === "o_level" ||
    k.includes("o-level") ||
    k.includes("ordinary") ||
    /^s\s*[1-3]/.test(normKey(classStream))
  ) {
    return {
      levelKey: "oLevel",
      levelTitle: "Secondary (O-Level)",
      levelOrder: 3,
    };
  }
  if (
    k === "alevel" ||
    k === "a-level" ||
    k === "a_level" ||
    k.includes("a-level") ||
    k.includes("advanced") ||
    /^s\s*[4-6]/.test(normKey(classStream))
  ) {
    return {
      levelKey: "aLevel",
      levelTitle: "Secondary (A-Level)",
      levelOrder: 4,
    };
  }
  return {
    levelKey: cleanRaw ? normKey(cleanRaw) : "primary",
    levelTitle: cleanRaw || "Primary Level",
    levelOrder: 5,
  };
}

function parseStudentsFromDocs(
  docs: { id: string; data: Record<string, unknown> }[]
): StudentRecord[] {
  return docs
    .map(({ id, data }) => {
      const name = String(data.name || data.fullName || "").trim();
      const classStream = String(
        data.classStream || data.className || data.class || "Unassigned Class"
      ).trim();
      const { levelKey, levelTitle } = resolveLevelKeyAndTitle(
        String(data.level || ""),
        classStream
      );
      return {
        id,
        name,
        sdmsCode: String(data.sdmsCode || "").trim(),
        classStream,
        gender: String(data.gender || "Male"),
        levelKey,
        levelTitle,
      };
    })
    .filter((s) => Boolean(s.name));
}

function normalizeSubItemsList(rawSubItems: unknown): SourceSubItem[] {
  if (!Array.isArray(rawSubItems)) return [];
  return rawSubItems
    .map((item, idx) => {
      if (!item || typeof item !== "object") return null;
      const s = item as unknown as Record<string, unknown>;
      const name = String(s.name || s.title || "").trim();
      if (!name) return null;
      const classPrices: SubItemPriceRule[] = Array.isArray(s.classPrices)
        ? (s.classPrices as unknown as Record<string, unknown>[]).map((cp) => ({
            applyMode: cp.applyMode === "class" ? "class" : "level",
            levelKey: typeof cp.levelKey === "string" ? cp.levelKey : undefined,
            levelLabel:
              typeof cp.levelLabel === "string" ? cp.levelLabel : undefined,
            className:
              typeof cp.className === "string" ? cp.className.trim() : undefined,
            amount: Number(cp.amount ?? 0) || 0,
          }))
        : [];
      return {
        id: String(s.id || `sub_${idx}_${normKey(name)}`),
        name,
        defaultAmount:
          Number(s.defaultAmount ?? s.amount ?? s.feeAmount ?? 0) || 0,
        classPrices,
      };
    })
    .filter((x): x is SourceSubItem => Boolean(x));
}

function detectAssignmentMode(
  raw: Record<string, unknown>,
  name: string
): "mandatory" | "accountant_assigned" {
  const modeField = normKey(
    String(
      raw.assignmentType ||
        raw.itemType ||
        raw.assignMode ||
        raw.mode ||
        ""
    )
  );
  if (
    modeField.includes("accountant") ||
    modeField.includes("manual") ||
    modeField.includes("opt") ||
    modeField.includes("optional")
  ) {
    return "accountant_assigned";
  }
  if (modeField.includes("mandatory") || modeField.includes("required")) {
    return "mandatory";
  }
  const k = normKey(name);
  if (
    k.includes("registration") ||
    k.includes("breakfast") ||
    k.includes("transport") ||
    k.includes("uniform")
  ) {
    return "accountant_assigned";
  }
  return "mandatory";
}

function getSubItemAmountForStudent(
  subItem: SourceSubItem,
  student: StudentRecord,
  feeRules: Record<string, unknown>[]
): number {
  const studentClassUpper = student.classStream.trim().toUpperCase();
  const exactClassRule = (subItem.classPrices || []).find(
    (cp) =>
      String(cp.className || "").trim().toUpperCase() === studentClassUpper
  );
  if (exactClassRule && typeof exactClassRule.amount === "number") {
    return Math.max(0, exactClassRule.amount);
  }
  for (const r of feeRules) {
    const rClass = String(r.className || "").trim().toUpperCase();
    const rLevel = normKey(String(r.levelKey || r.levelLabel || ""));
    const matchesClass = rClass && rClass === studentClassUpper;
    const matchesLevel =
      !rClass &&
      rLevel &&
      (rLevel === normKey(student.levelKey) ||
        rLevel === normKey(student.levelTitle));
    if (matchesClass || matchesLevel) {
      if (Array.isArray(r.subItemsSnapshot)) {
        const snap = (
          r.subItemsSnapshot as unknown as Record<string, unknown>[]
        ).find((s) => normKey(String(s.name || "")) === normKey(subItem.name));
        if (snap && snap.amount !== undefined) {
          return Math.max(0, Number(snap.amount) || 0);
        }
      }
    }
  }
  const levelRule = (subItem.classPrices || []).find((cp) => {
    const cpLevel = normKey(String(cp.levelKey || cp.levelLabel || ""));
    return (
      cpLevel &&
      (cpLevel === normKey(student.levelKey) ||
        cpLevel === normKey(student.levelTitle))
    );
  });
  if (levelRule && typeof levelRule.amount === "number") {
    return Math.max(0, levelRule.amount);
  }
  return Math.max(0, Number(subItem.defaultAmount) || 0);
}

function getMaterialsForPeriod(
  rules: AccountantRoomProps["rules"],
  firestoreSettingsDocs: Record<string, unknown>[],
  academicYear: string,
  term: string
): MaterialRequirementRule[] {
  const periodKey = makePeriodKey(academicYear, term);
  const sources: Record<string, unknown>[] = [
    ...firestoreSettingsDocs,
    ...(rules && typeof rules === "object"
      ? [rules as unknown as Record<string, unknown>]
      : []),
  ];
  const byKey = new Map<string, MaterialRequirementRule>();
  const ingest = (rawArr: unknown) => {
    if (!Array.isArray(rawArr)) return;
    rawArr.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const m = item as Record<string, unknown>;
      const name = String(m.name || m.title || m.materialName || "").trim();
      if (!name) return;
      const qty = Math.max(
        1,
        Math.floor(
          Number(m.quantityPerStudent ?? m.quantity ?? m.qty ?? 1) || 1
        )
      );
      const amount = Math.max(
        0,
        Number(m.amount ?? m.unitAmount ?? m.price ?? 0) || 0
      );
      const unit = String(m.unit || "pcs").trim() || "pcs";
      const levelRaw = String(m.levelKey || m.levelLabel || "primary");
      const { levelKey, levelTitle } = resolveLevelKeyAndTitle(levelRaw);
      const classNames = Array.isArray(m.classNames)
        ? m.classNames
            .map((c) => String(c || "").trim().toUpperCase())
            .filter(Boolean)
        : [];
      const id = String(m.id || `mat_${idx}_${normKey(name)}`);
      const dedup = `${normKey(name)}__${levelKey}__${classNames
        .slice()
        .sort()
        .join(",")}`;
      byKey.set(dedup, {
        id,
        name,
        quantityPerStudent: qty,
        unit,
        amount,
        levelKey,
        levelLabel: String(m.levelLabel || levelTitle),
        classNames,
        notes: String(m.notes || ""),
      });
    });
  };
  sources.forEach((cfg) => {
    ingest(cfg.studentMaterials);
    ingest(cfg.materials);
    const pMap = (cfg.periodDataByKey || {}) as Record<
      string,
      Record<string, unknown>
    >;
    const pObj =
      pMap[periodKey] ||
      pMap[`${academicYear}__${term}`] ||
      pMap[`${academicYear}_${term}`] ||
      pMap[term];
    if (pObj) {
      ingest(pObj.studentMaterials);
      ingest(pObj.materials);
    }
  });
  return Array.from(byKey.values());
}

function buildIncomeSourcesAndFeeRules(
  rules: AccountantRoomProps["rules"],
  firestoreSettingsDocs: Record<string, unknown>[],
  academicYear: string,
  term: string
): {
  sources: IncomeSourceEntry[];
  feeRulesForPeriod: Record<string, unknown>[];
} {
  const results: IncomeSourceEntry[] = [];
  const seenByNameOrId = new Set<string>();
  const collectedFeeRules: Record<string, unknown>[] = [];
  const pushEntry = (entry: IncomeSourceEntry) => {
    const idKey = normKey(entry.id);
    const nameKey = normKey(entry.name);
    if (!nameKey || seenByNameOrId.has(idKey) || seenByNameOrId.has(nameKey)) {
      if (nameKey) {
        const existing = results.find((r) => normKey(r.name) === nameKey);
        if (existing) {
          if (entry.subItems.length > 0) {
            const mergedSubs = [...existing.subItems];
            entry.subItems.forEach((s) => {
              if (!mergedSubs.some((m) => normKey(m.name) === normKey(s.name))) {
                mergedSubs.push(s);
              }
            });
            existing.subItems = mergedSubs;
          }
          existing.assignedClassKeys = Array.from(
            new Set([...existing.assignedClassKeys, ...entry.assignedClassKeys])
          );
          existing.assignedLevelKeys = Array.from(
            new Set([...existing.assignedLevelKeys, ...entry.assignedLevelKeys])
          );
          if (entry.assignmentMode === "accountant_assigned") {
            existing.assignmentMode = "accountant_assigned";
          }
          if (entry.allowAmountEdit) {
            existing.allowAmountEdit = true;
          }
        }
      }
      return;
    }
    seenByNameOrId.add(idKey);
    seenByNameOrId.add(nameKey);
    results.push(entry);
  };
  const pushSourceFromRaw = (
    raw: Record<string, unknown>,
    prefix: string,
    idx: number,
    forcedStudentFlag?: boolean
  ) => {
    const name = String(raw.name || raw.title || raw.label || "").trim();
    if (!name) return;
    const rawKind = String(
      raw.kind || raw.type || raw.category || ""
    ).toLowerCase();
    if (rawKind === "expense" || rawKind === "expenditure") return;
    const appliesToStudents = isStudentPayableName(name, forcedStudentFlag);
    const subItems = normalizeSubItemsList(raw.subItems);
    const levelAmounts: Record<string, number> = {
      ...((raw.levelAmounts as Record<string, number>) || {}),
    };
    const classAmounts: Record<string, number> = {
      ...((raw.classAmounts as Record<string, number>) || {}),
    };
    const rawClasses = Array.isArray(raw.assignedClasses)
      ? raw.assignedClasses
      : Array.isArray(raw.classes)
      ? raw.classes
      : [];
    const assignedClassKeys = rawClasses
      .map((c) => normKey(String(c || "")))
      .filter(Boolean);
    const rawLevels = Array.isArray(raw.assignedLevels)
      ? raw.assignedLevels
      : raw.level
      ? [resolveLevelKeyAndTitle(String(raw.level)).levelKey]
      : [];
    const assignedLevelKeys = rawLevels
      .map((l) => normKey(String(l || "")))
      .filter(Boolean);
    if (subItems.length > 0) {
      const classTotals = new Map<string, number>();
      const levelTotals = new Map<string, number>();
      subItems.forEach((sub) => {
        sub.classPrices.forEach((cp) => {
          const amt = Math.max(0, Number(cp.amount) || 0);
          if (cp.className) {
            const cKey = cp.className.trim().toUpperCase();
            classTotals.set(cKey, (classTotals.get(cKey) || 0) + amt);
            assignedClassKeys.push(normKey(cp.className));
          }
          if (cp.levelKey) {
            const lKey = normKey(cp.levelKey);
            levelTotals.set(lKey, (levelTotals.get(lKey) || 0) + amt);
          }
        });
      });
      classTotals.forEach((val, key) => {
        if (!classAmounts[key]) classAmounts[key] = val;
      });
      levelTotals.forEach((val, key) => {
        if (!levelAmounts[key]) levelAmounts[key] = val;
      });
    }
    const assignmentMode = detectAssignmentMode(raw, name);
    const allowAmountEdit = Boolean(
      raw.allowAmountEdit ?? raw.allowAccountantEditAmount ?? false
    );
    const id = String(raw.id || `${prefix}-${idx}-${normKey(name)}`).trim();
    pushEntry({
      id: id || normKey(name),
      name,
      type: appliesToStudents ? "fee" : "income",
      assignmentMode,
      appliesToStudents,
      assignedClassKeys: Array.from(new Set(assignedClassKeys)),
      assignedLevelKeys: Array.from(new Set(assignedLevelKeys)),
      allowAmountEdit,
      defaultAmount:
        Number(raw.amount ?? raw.defaultAmount ?? raw.feeAmount ?? 0) || 0,
      levelAmounts,
      classAmounts,
      subItems,
      scheduleLabel: String(raw.schedule || raw.dueDate || term || ""),
      isOptionalByDefault:
        assignmentMode === "accountant_assigned" ||
        Boolean(
          raw.optional ??
            raw.optIn ??
            raw.isOptional ??
            (normKey(name).includes("breakfast") ||
              normKey(name).includes("lunch") ||
              normKey(name).includes("transport") ||
              normKey(name).includes("uniform") ||
              normKey(name).includes("registration"))
        ),
    });
  };
  const periodKey = makePeriodKey(academicYear, term);
  const allConfigObjects: Record<string, unknown>[] = [
    ...firestoreSettingsDocs,
  ];
  if (rules && typeof rules === "object") {
    allConfigObjects.push(rules as unknown as Record<string, unknown>);
  }
  allConfigObjects.forEach((cfg, cIdx) => {
    const pMap = (cfg.periodDataByKey || {}) as Record<string, unknown>;
    const pObj = (pMap[periodKey] ||
      pMap[`${academicYear}__${term}`] ||
      pMap[`${academicYear}_${term}`] ||
      pMap[term] ||
      {}) as Record<string, unknown>;
    if (Array.isArray(pObj.feeRules)) {
      (pObj.feeRules as unknown[]).forEach((fr) => {
        if (fr && typeof fr === "object") {
          collectedFeeRules.push(fr as Record<string, unknown>);
        }
      });
    }
    if (Array.isArray(pObj.categories)) {
      (pObj.categories as unknown[]).forEach((cat, idx) => {
        if (cat && typeof cat === "object") {
          pushSourceFromRaw(cat as Record<string, unknown>, `pcat-${cIdx}`, idx);
        }
      });
    }
    if (Array.isArray(cfg.categories)) {
      (cfg.categories as unknown[]).forEach((cat, idx) => {
        if (cat && typeof cat === "object") {
          pushSourceFromRaw(cat as Record<string, unknown>, `rcat-${cIdx}`, idx);
        }
      });
    }
    if (Array.isArray(cfg.feeRules)) {
      (cfg.feeRules as unknown[]).forEach((fr) => {
        if (fr && typeof fr === "object") {
          collectedFeeRules.push(fr as Record<string, unknown>);
        }
      });
    }
  });
  collectedFeeRules.forEach((fr) => {
    const rTerm = String(fr.term || "").trim();
    const rYear = String(fr.academicYear || "").trim();
    if (rTerm && normKey(rTerm) !== normKey(term)) return;
    if (rYear && normKey(rYear) !== normKey(academicYear)) return;
    const srcName = String(
      fr.incomeSourceName || fr.otherFeeName || "School Fees"
    ).trim();
    const srcId = String(fr.incomeSourceId || "").trim();
    const amt = Math.max(0, Number(fr.amount ?? 0) || 0);
    const clsName = String(fr.className || "").trim().toUpperCase();
    const lvlKey = normKey(String(fr.levelKey || fr.levelLabel || ""));
    const audience = String(fr.audienceType || "all_students");
    const matched = results.find(
      (s) =>
        (srcId && normKey(s.id) === normKey(srcId)) ||
        normKey(s.name) === normKey(srcName)
    );
    if (matched) {
      matched.appliesToStudents = true;
      matched.type = "fee";
      if (audience === "individual_opt_in") {
        matched.isOptionalByDefault = true;
        matched.assignmentMode = "accountant_assigned";
      }
      if (clsName) {
        matched.assignedClassKeys = Array.from(
          new Set([...matched.assignedClassKeys, normKey(clsName)])
        );
        if (amt > 0 && !matched.classAmounts[clsName]) {
          matched.classAmounts[clsName] = amt;
        }
      }
      if (lvlKey) {
        matched.assignedLevelKeys = Array.from(
          new Set([...matched.assignedLevelKeys, lvlKey])
        );
        if (amt > 0 && !matched.levelAmounts[lvlKey]) {
          matched.levelAmounts[lvlKey] = amt;
        }
      }
      if (amt > 0 && matched.defaultAmount === 0) {
        matched.defaultAmount = amt;
      }
    } else if (srcName && isStudentPayableName(srcName, true)) {
      pushEntry({
        id: srcId || `rule-src-${normKey(srcName)}`,
        name: srcName,
        type: "fee",
        assignmentMode:
          audience === "individual_opt_in"
            ? "accountant_assigned"
            : "mandatory",
        appliesToStudents: true,
        assignedClassKeys: clsName ? [normKey(clsName)] : [],
        assignedLevelKeys: lvlKey ? [lvlKey] : [],
        allowAmountEdit: false,
        defaultAmount: amt,
        levelAmounts: lvlKey && amt > 0 ? { [lvlKey]: amt } : {},
        classAmounts: clsName && amt > 0 ? { [clsName]: amt } : {},
        subItems: Array.isArray(fr.subItemsSnapshot)
          ? (fr.subItemsSnapshot as unknown as Record<string, unknown>[]).map(
              (snap, sIdx) => ({
                id: `snap-${sIdx}-${normKey(String(snap.name || ""))}`,
                name: String(snap.name || `Item ${sIdx + 1}`),
                defaultAmount: Number(snap.amount ?? 0) || 0,
                classPrices: clsName
                  ? [
                      {
                        applyMode: "class",
                        className: clsName,
                        amount: Number(snap.amount ?? 0) || 0,
                      },
                    ]
                  : [],
              })
            )
          : [],
        scheduleLabel: String(fr.deadline || term || ""),
        isOptionalByDefault: audience === "individual_opt_in",
      });
    }
  });
  if (!results.some((r) => r.appliesToStudents)) {
    pushEntry({
      id: "default-school-fees",
      name: "School Fees",
      type: "fee",
      assignmentMode: "mandatory",
      appliesToStudents: true,
      assignedClassKeys: [],
      assignedLevelKeys: [],
      allowAmountEdit: false,
      defaultAmount: 0,
      levelAmounts: {},
      classAmounts: {},
      subItems: [],
      scheduleLabel: term,
      isOptionalByDefault: false,
    });
  }
  if (!results.some((r) => !r.appliesToStudents)) {
    pushEntry({
      id: "default-other-non-student-income",
      name: "Other Non-Student Income",
      type: "income",
      assignmentMode: "accountant_assigned",
      appliesToStudents: false,
      assignedClassKeys: [],
      assignedLevelKeys: [],
      allowAmountEdit: false,
      defaultAmount: 0,
      levelAmounts: {},
      classAmounts: {},
      subItems: [],
      scheduleLabel: term,
      isOptionalByDefault: false,
    });
  }
  return { sources: results, feeRulesForPeriod: collectedFeeRules };
}

function getSourceAmountForStudent(
  source: IncomeSourceEntry,
  student: StudentRecord,
  feeRules: Record<string, unknown>[]
): number {
  if (source.subItems && source.subItems.length > 0) {
    return source.subItems.reduce(
      (sum, sub) => sum + getSubItemAmountForStudent(sub, student, feeRules),
      0
    );
  }
  const clsUpper = student.classStream.trim().toUpperCase();
  if (
    clsUpper &&
    source.classAmounts &&
    source.classAmounts[clsUpper] !== undefined
  ) {
    return Math.max(0, Number(source.classAmounts[clsUpper]) || 0);
  }
  const classMatch = Object.entries(source.classAmounts || {}).find(
    ([k]) => normKey(k) === normKey(student.classStream)
  );
  if (classMatch) {
    return Math.max(0, Number(classMatch[1]) || 0);
  }
  const matchingRule = feeRules.find((fr) => {
    const rSrcId = String(fr.incomeSourceId || "").trim();
    const rSrcName = normKey(
      String(fr.incomeSourceName || fr.otherFeeName || "")
    );
    const sameSource =
      (rSrcId && normKey(rSrcId) === normKey(source.id)) ||
      (rSrcName && rSrcName === normKey(source.name));
    if (!sameSource) return false;
    const rClass = String(fr.className || "").trim().toUpperCase();
    if (rClass && rClass === clsUpper) return true;
    const rLevel = normKey(String(fr.levelKey || fr.levelLabel || ""));
    if (
      rLevel &&
      (rLevel === normKey(student.levelKey) ||
        rLevel === normKey(student.levelTitle))
    ) {
      return true;
    }
    return false;
  });
  if (matchingRule && matchingRule.amount !== undefined) {
    return Math.max(0, Number(matchingRule.amount) || 0);
  }
  const levelMatch = Object.entries(source.levelAmounts || {}).find(
    ([k]) =>
      normKey(k) === normKey(student.levelKey) ||
      normKey(k) === normKey(student.levelTitle)
  );
  if (levelMatch) {
    return Math.max(0, Number(levelMatch[1]) || 0);
  }
  return Math.max(0, Number(source.defaultAmount) || 0);
}

export default function AccountantIncomeFeesRoom({
  tenantKey,
  mode,
  academicYear,
  term,
  currencyLabel,
  lang,
  accountant,
  rules,
  onNotify,
}: AccountantRoomProps) {
  const isFr = lang === "fr";
  const isFeesMode = mode === "school_fees";
  const cleanSchoolKey = normalizeSchoolKey(tenantKey);
  const [idLabel, setIdLabel] = useState<string>("SDMS Code");
  const [configuredClasses, setConfiguredClasses] = useState<ClassStreamConfig[]>(
    []
  );
  const [activeLevelKeysFromReg, setActiveLevelKeysFromReg] = useState<
    string[]
  >([]);
  const [firestoreSettingsDocs, setFirestoreSettingsDocs] = useState<
    Record<string, unknown>[]
  >([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loadingStudents, setLoadingStudents] = useState<boolean>(true);
  const [rawPaymentDocs, setRawPaymentDocs] = useState<
    { id: string; data: Record<string, unknown> }[]
  >([]);
  const [rawIncomeDocs, setRawIncomeDocs] = useState<
    { id: string; data: Record<string, unknown> }[]
  >([]);
  const [enrollments, setEnrollments] = useState<EnrollmentMap>({});
  const [classAssignments, setClassAssignments] = useState<ClassAssignmentMap>(
    {}
  );
  const [discountRequests, setDiscountRequests] = useState<
    DiscountRequestRecord[]
  >([]);
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [assignTargetSource, setAssignTargetSource] =
    useState<IncomeSourceEntry | null>(null);
  const [assignScopeLevel, setAssignScopeLevel] = useState<string>("ALL");
  const [assignSelectedClass, setAssignSelectedClass] = useState<string>("ALL");
  const [draftAssignedClassKeys, setDraftAssignedClassKeys] = useState<string[]>(
    []
  );
  const [draftAssignedStudentIds, setDraftAssignedStudentIds] = useState<
    string[]
  >([]);
  const [assignStudentSearch, setAssignStudentSearch] = useState<string>("");
  const [savingAssignment, setSavingAssignment] = useState<boolean>(false);

  // ... (rest of state and effects identical to original)
  const [discountContext, setDiscountContext] = useState<{
    student: StudentRecord;
    sourceId: string;
    sourceName: string;
    subItemId?: string;
    subItemName?: string;
    itemLabel: string;
    grossExpected: number;
  } | null>(null);
  const [discountType, setDiscountType] = useState<"amount" | "percent">(
    "amount"
  );
  const [discountValue, setDiscountValue] = useState<string>("");
  const [discountReason, setDiscountReason] = useState<string>("");
  const [submittingDiscount, setSubmittingDiscount] = useState<boolean>(false);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(
    null
  );
  const [classSortModeByKey, setClassSortModeByKey] = useState<
    Record<string, "alpha" | "paid_ratio">
  >({});
  const [selectedSourceId, setSelectedSourceId] = useState<string>("ALL");
  const [selectedLevel, setSelectedLevel] = useState<string>("ALL");
  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [studentSearch, setStudentSearch] = useState<string>("");
  const [showOnlyOptedIn, setShowOnlyOptedIn] = useState<boolean>(false);
  const [payingContext, setPayingContext] = useState<{
    student: StudentRecord;
    itemKey: string;
    itemLabel: string;
    sourceId: string;
    sourceName: string;
    subItemId?: string;
    subItemName?: string;
    assignedAmount: number;
    alreadyPaid: number;
    maxAllowed: number;
    allowAmountEdit: boolean;
    isMaterial: boolean;
    quantityExpected: number;
    quantityPaid: number;
    unit: string;
    unitAmount: number;
    editingPayment?: PaymentInstallment;
  } | null>(null);
  const [payAmount, setPayAmount] = useState<string>("");
  const [payQuantity, setPayQuantity] = useState<string>("1");
  const [payAmountError, setPayAmountError] = useState<string>("");
  const [payChannel, setPayChannel] = useState<"cash" | "in_hand">("cash");
  const [payMethodId, setPayMethodId] = useState<string>("");
  const [payReference, setPayReference] = useState<string>("");
  const [submittingPayment, setSubmittingPayment] = useState<boolean>(false);
  const [historyStudent, setHistoryStudent] = useState<StudentRecord | null>(
    null
  );
  const [otherSourceTitle, setOtherSourceTitle] = useState<string>("");
  const [otherPayerOrDonor, setOtherPayerOrDonor] = useState<string>("");
  const [otherAmount, setOtherAmount] = useState<string>("");
  const [otherChannel, setOtherChannel] = useState<"cash" | "in_hand">("cash");
  const [otherMethodId, setOtherMethodId] = useState<string>("");
  const [otherNote, setOtherNote] = useState<string>("");
  const [submittingOtherIncome, setSubmittingOtherIncome] =
    useState<boolean>(false);

  useEffect(() => {
    if (!tenantKey) return;
    const unsubReg = onSnapshot(
      doc(db, "schools", tenantKey, "settings", "registration"),
      (snap) => {
        if (snap.exists()) {
          const data = (snap.data() || {}) as Record<string, unknown>;
          if (typeof data.idLabel === "string" && data.idLabel.trim()) {
            setIdLabel(data.idLabel.trim());
          }
          const collectedActiveLevels: string[] = [];
          const rawActiveLevels = data.activeLevels || data.levels;
          if (Array.isArray(rawActiveLevels)) {
            rawActiveLevels.forEach((item) => {
              if (typeof item === "string" && item.trim()) {
                collectedActiveLevels.push(
                  resolveLevelKeyAndTitle(item).levelKey
                );
              } else if (item && typeof item === "object") {
                const obj = item as Record<string, unknown>;
                const enabled =
                  obj.active === undefined && obj.enabled === undefined
                    ? true
                    : Boolean(obj.active ?? obj.enabled);
                if (enabled) {
                  const rawKey = String(
                    obj.key || obj.level || obj.id || obj.name || ""
                  );
                  if (rawKey) {
                    collectedActiveLevels.push(
                      resolveLevelKeyAndTitle(rawKey).levelKey
                    );
                  }
                }
              }
            });
          }
          if (Array.isArray(data.classes)) {
            const parsedClasses = (
              data.classes as unknown as Record<string, unknown>[]
            )
              .filter((c) => c && typeof c.name === "string")
              .map((c, idx) => ({
                id: String(c.id || ""),
                level: String(c.level || ""),
                name: String(c.name || ""),
                order: typeof c.order === "number" ? c.order : idx,
              }));
            setConfiguredClasses(parsedClasses);
            parsedClasses.forEach((c) => {
              const { levelKey } = resolveLevelKeyAndTitle(c.level, c.name);
              if (levelKey) collectedActiveLevels.push(levelKey);
            });
          }
          setActiveLevelKeysFromReg(Array.from(new Set(collectedActiveLevels)));
        }
      },
      () => {}
    );
    const unsubAcctSettingsRoot = cleanSchoolKey
      ? onSnapshot(
          doc(db, "accounting_settings", cleanSchoolKey),
          (snap) => {
            setFirestoreSettingsDocs((prev) => {
              const filtered = prev.filter(
                (item) => item.__docId !== "accounting_settings_root"
              );
              if (snap.exists()) {
                return [
                  ...filtered,
                  {
                    __docId: "accounting_settings_root",
                    ...((snap.data() || {}) as Record<string, unknown>),
                  },
                ];
              }
              return filtered;
            });
          },
          () => {}
        )
      : () => {};
    const unsubAccounting = onSnapshot(
      doc(db, "schools", tenantKey, "settings", "accounting"),
      (snap) => {
        setFirestoreSettingsDocs((prev) => {
          const filtered = prev.filter((item) => item.__docId !== "accounting");
          if (snap.exists()) {
            return [
              ...filtered,
              {
                __docId: "accounting",
                ...((snap.data() || {}) as Record<string, unknown>),
              },
            ];
          }
          return filtered;
        });
      },
      () => {}
    );
    const unsubFinance = onSnapshot(
      doc(db, "schools", tenantKey, "settings", "finance"),
      (snap) => {
        setFirestoreSettingsDocs((prev) => {
          const filtered = prev.filter((item) => item.__docId !== "finance");
          if (snap.exists()) {
            return [
              ...filtered,
              {
                __docId: "finance",
                ...((snap.data() || {}) as Record<string, unknown>),
              },
            ];
          }
          return filtered;
        });
      },
      () => {}
    );
    return () => {
      unsubReg();
      unsubAcctSettingsRoot();
      unsubAccounting();
      unsubFinance();
    };
  }, [tenantKey, cleanSchoolKey]);

  const paymentMethods = useMemo<PaymentMethodOption[]>(() => {
    const list: PaymentMethodOption[] = [];
    const seen = new Set<string>();
    const addMethod = (
      id: string,
      name: string,
      accountType?: string,
      enabled?: unknown
    ) => {
      if (enabled === false) return;
      const cleanName = String(name || "").trim();
      if (!cleanName) return;
      const key = normKey(cleanName);
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        id: String(id || key),
        name: cleanName,
        accountType: String(accountType || key),
      });
    };
    const extractFromConfigObj = (
      cfg: Record<string, unknown> | undefined | null,
      prefix: string
    ) => {
      if (!cfg || typeof cfg !== "object") return;
      const candidateArrays = [
        cfg.paymentMethods,
        cfg.payment_methods,
        cfg.paymentAccounts,
        cfg.methods,
        cfg.accounts,
      ];
      candidateArrays.forEach((arr, aIdx) => {
        if (!Array.isArray(arr)) return;
        (arr as unknown[]).forEach((item, idx) => {
          if (typeof item === "string") {
            addMethod(`${prefix}_${aIdx}_${idx}`, item);
          } else if (item && typeof item === "object") {
            const obj = item as Record<string, unknown>;
            const label = String(
              obj.name ||
                obj.label ||
                obj.methodName ||
                obj.title ||
                obj.method ||
                ""
            ).trim();
            addMethod(
              String(obj.id || obj.key || `${prefix}_${aIdx}_${idx}`),
              label,
              String(obj.accountType || obj.type || obj.kind || ""),
              obj.active ?? obj.enabled
            );
          }
        });
      });
    };
    extractFromConfigObj(
      rules as unknown as Record<string, unknown>,
      "rules_cfg"
    );
    firestoreSettingsDocs.forEach((docData, dIdx) => {
      extractFromConfigObj(docData, `fs_cfg_${dIdx}`);
    });
    if (list.length === 0) {
      addMethod("pm_cash", "Cash", "cash");
      addMethod("pm_momo", "Mobile Money (MoMo)", "momo");
      addMethod("pm_bank", "Bank", "bank");
    }
    return list;
  }, [rules, firestoreSettingsDocs]);

  useEffect(() => {
    if (paymentMethods.length === 0) return;
    if (!paymentMethods.some((m) => m.id === payMethodId)) {
      setPayMethodId(paymentMethods[0].id);
    }
    if (!paymentMethods.some((m) => m.id === otherMethodId)) {
      setOtherMethodId(paymentMethods[0].id);
    }
  }, [paymentMethods, payMethodId, otherMethodId]);

  useEffect(() => {
    if (!tenantKey) {
      setStudents([]);
      setLoadingStudents(false);
      return;
    }
    setLoadingStudents(true);
    const unsub = onSnapshot(
      collection(db, "schools", tenantKey, "students"),
      (snap) => {
        setStudents(
          parseStudentsFromDocs(
            snap.docs.map((d) => ({
              id: d.id,
              data: (d.data() || {}) as Record<string, unknown>,
            }))
          )
        );
        setLoadingStudents(false);
      },
      () => setLoadingStudents(false)
    );
    return () => unsub();
  }, [tenantKey]);

  useEffect(() => {
    if (!tenantKey) return;
    const unsubFees = onSnapshot(
      collection(db, "schools", tenantKey, "feePayments"),
      (snap) => {
        setRawPaymentDocs(
          snap.docs.map((d) => ({
            id: d.id,
            data: (d.data() || {}) as Record<string, unknown>,
          }))
        );
      },
      () => {}
    );
    const unsubTx = onSnapshot(
      collection(db, "schools", tenantKey, "financialTransactions"),
      (snap) => {
        setRawIncomeDocs(
          snap.docs.map((d) => ({
            id: d.id,
            data: (d.data() || {}) as Record<string, unknown>,
          }))
        );
      },
      () => {}
    );
    const unsubEnroll = onSnapshot(
      doc(
        db,
        "schools",
        tenantKey,
        "financeEnrollments",
        `${academicYear}__${term}`
      ),
      (snap) => {
        if (snap.exists()) {
          const data = (snap.data() || {}) as Record<string, unknown>;
          const mapObj = (data.enrollments || data) as EnrollmentMap;
          if (mapObj && typeof mapObj === "object") setEnrollments(mapObj);
          const clsAssignObj = data.classAssignments as
            | ClassAssignmentMap
            | undefined;
          if (clsAssignObj && typeof clsAssignObj === "object") {
            setClassAssignments(clsAssignObj);
          }
        }
      },
      () => {}
    );
    const unsubDiscounts = onSnapshot(
      collection(db, "schools", tenantKey, "discountRequests"),
      (snap) => {
        const list: DiscountRequestRecord[] = snap.docs
          .map((d) => {
            const data = (d.data() || {}) as Record<string, unknown>;
            return {
              id: d.id,
              studentId: String(data.studentId || ""),
              sourceId: String(data.sourceId || ""),
              sourceName: String(data.sourceName || ""),
              subItemId: String(data.subItemId || ""),
              subItemName: String(data.subItemName || ""),
              discountType:
                data.discountType === "percent" ? "percent" : "amount",
              discountValue: Number(data.discountValue ?? 0) || 0,
              computedAmount: Number(data.computedAmount ?? 0) || 0,
              reason: String(data.reason || ""),
              status:
                data.status === "approved" || data.status === "rejected"
                  ? data.status
                  : "pending",
              requestedBy: String(data.requestedBy || ""),
              createdAt: String(data.createdAt || ""),
              term: String(data.term || ""),
              academicYear: String(data.academicYear || ""),
            };
          })
          .filter((r) => {
            if (r.term && normKey(r.term) !== normKey(term)) return false;
            if (
              r.academicYear &&
              normKey(r.academicYear) !== normKey(academicYear)
            ) {
              return false;
            }
            return true;
          });
        setDiscountRequests(list);
      },
      () => {}
    );
    return () => {
      unsubFees();
      unsubTx();
      unsubEnroll();
      unsubDiscounts();
    };
  }, [tenantKey, academicYear, term]);

  const { sources: allSources, feeRulesForPeriod } = useMemo(
    () =>
      buildIncomeSourcesAndFeeRules(
        rules,
        firestoreSettingsDocs,
        academicYear,
        term
      ),
    [rules, firestoreSettingsDocs, academicYear, term]
  );

  const periodMaterials = useMemo(
    () =>
      getMaterialsForPeriod(rules, firestoreSettingsDocs, academicYear, term),
    [rules, firestoreSettingsDocs, academicYear, term]
  );

  const schoolFeesSources = useMemo(
    () => allSources.filter((s) => s.appliesToStudents),
    [allSources]
  );

  const accountantAssignedSources = useMemo(
    () =>
      schoolFeesSources.filter((s) => s.assignmentMode === "accountant_assigned"),
    [schoolFeesSources]
  );

  const nonStudentSources = useMemo(
    () => allSources.filter((s) => !s.appliesToStudents),
    [allSources]
  );

  const activeSourcesList = isFeesMode ? schoolFeesSources : nonStudentSources;

  useEffect(() => {
    if (isFeesMode) {
      if (
        selectedSourceId !== "ALL" &&
        !schoolFeesSources.some((s) => s.id === selectedSourceId)
      ) {
        setSelectedSourceId("ALL");
      }
    } else {
      if (nonStudentSources.length === 0) return;
      if (!nonStudentSources.some((s) => s.id === selectedSourceId)) {
        setSelectedSourceId(nonStudentSources[0].id);
        setOtherSourceTitle(nonStudentSources[0].name);
      }
    }
  }, [isFeesMode, schoolFeesSources, nonStudentSources, selectedSourceId]);

  const selectedSingleSource = useMemo(() => {
    if (selectedSourceId === "ALL") return null;
    return activeSourcesList.find((s) => s.id === selectedSourceId) || null;
  }, [activeSourcesList, selectedSourceId]);

  const autoAssignedClassesBySource = useMemo(() => {
    const result: Record<string, string[]> = {};
    const orderedDocs = [...rawPaymentDocs, ...rawIncomeDocs];
    schoolFeesSources.forEach((src) => {
      const explicitClasses = classAssignments[src.id];
      if (Array.isArray(explicitClasses) && explicitClasses.length > 0) {
        result[src.id] = explicitClasses;
        return;
      }
      const inferredKeys = new Set<string>();
      orderedDocs.forEach(({ data }) => {
        const kind = String(data.kind || data.type || "").toLowerCase();
        if (
          kind === "expense" ||
          kind === "expenditure" ||
          kind === "reversal"
        ) {
          return;
        }
        const docYear = String(data.academicYear || "").trim();
        const docTerm = String(data.term || "").trim();
        if (docYear && normKey(docYear) !== normKey(academicYear)) return;
        if (docTerm && normKey(docTerm) !== normKey(term)) return;
        const srcId = String(
          data.incomeSourceId || data.feeItemId || data.categoryId || ""
        ).trim();
        const srcName = String(
          data.incomeSourceName || data.feeItemName || data.categoryName || ""
        ).trim();
        const matchesSrc =
          (srcId && normKey(srcId) === normKey(src.id)) ||
          (srcName && normKey(srcName) === normKey(src.name));
        if (!matchesSrc) return;
        const hasAccount = Boolean(
          String(data.accountId || data.paymentMethodId || "").trim()
        );
        if (!hasAccount) {
          const cls = normKey(
            String(data.classStream || data.className || data.class || "")
          );
          if (cls) inferredKeys.add(cls);
        }
      });
      if (inferredKeys.size > 0) {
        result[src.id] = Array.from(inferredKeys);
      } else if (src.assignedClassKeys.length > 0) {
        result[src.id] = src.assignedClassKeys;
      } else if (selectedClass !== "ALL") {
        result[src.id] = [normKey(selectedClass)];
      } else {
        result[src.id] = [];
      }
    });
    return result;
  }, [
    schoolFeesSources,
    classAssignments,
    rawPaymentDocs,
    rawIncomeDocs,
    academicYear,
    term,
    selectedClass,
  ]);

  const isStudentAssignedToSource = useCallback(
    (source: IncomeSourceEntry, student: StudentRecord): boolean => {
      const classKey = normKey(student.classStream);
      const explicitClassList = classAssignments[source.id];
      const hasExplicitClasses =
        Array.isArray(explicitClassList) && explicitClassList.length > 0;
      const effectiveClasses = hasExplicitClasses
        ? explicitClassList
        : source.assignedClassKeys.length > 0
        ? source.assignedClassKeys
        : autoAssignedClassesBySource[source.id] || [];
      const classMatches =
        effectiveClasses.length === 0
          ? source.assignmentMode === "mandatory"
          : effectiveClasses.includes(classKey);
      const itemEnrollMap = enrollments[source.id];
      const hasStudentEnrollmentOverride =
        itemEnrollMap &&
        Object.prototype.hasOwnProperty.call(itemEnrollMap, classKey);
      if (source.assignmentMode === "accountant_assigned") {
        if (hasStudentEnrollmentOverride) {
          return itemEnrollMap[classKey].includes(student.id);
        }
        return false;
      }
      if (!classMatches) return false;
      if (hasStudentEnrollmentOverride) {
        return itemEnrollMap[classKey].includes(student.id);
      }
      return true;
    },
    [classAssignments, autoAssignedClassesBySource, enrollments]
  );

  const activeLevels = useMemo(() => {
    const map = new Map<
      string,
      { key: string; title: string; order: number }
    >();
    activeLevelKeysFromReg.forEach((lk) => {
      const resolved = resolveLevelKeyAndTitle(lk);
      if (!map.has(resolved.levelKey)) {
        map.set(resolved.levelKey, {
          key: resolved.levelKey,
          title: resolved.levelTitle,
          order: resolved.levelOrder,
        });
      }
    });
    configuredClasses.forEach((c) => {
      const resolved = resolveLevelKeyAndTitle(c.level, c.name);
      if (!map.has(resolved.levelKey)) {
        map.set(resolved.levelKey, {
          key: resolved.levelKey,
          title: resolved.levelTitle,
          order: resolved.levelOrder,
        });
      }
    });
    students.forEach((st) => {
      const resolved = resolveLevelKeyAndTitle(st.levelKey, st.classStream);
      if (!map.has(resolved.levelKey)) {
        map.set(resolved.levelKey, {
          key: resolved.levelKey,
          title: resolved.levelTitle,
          order: resolved.levelOrder,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.title.localeCompare(b.title);
    });
  }, [activeLevelKeysFromReg, configuredClasses, students]);

  useEffect(() => {
    if (
      selectedLevel !== "ALL" &&
      !activeLevels.some((l) => l.key === selectedLevel)
    ) {
      setSelectedLevel("ALL");
    }
  }, [activeLevels, selectedLevel]);

  const classesByLevel = useMemo(() => {
    const map = new Map<string, string[]>();
    configuredClasses.forEach((c) => {
      const { levelKey } = resolveLevelKeyAndTitle(c.level, c.name);
      const arr = map.get(levelKey) || [];
      if (!arr.some((existing) => normKey(existing) === normKey(c.name))) {
        arr.push(c.name);
      }
      map.set(levelKey, arr);
    });
    students.forEach((st) => {
      const arr = map.get(st.levelKey) || [];
      if (
        !arr.some((existing) => normKey(existing) === normKey(st.classStream))
      ) {
        arr.push(st.classStream);
      }
      map.set(st.levelKey, arr);
    });
    map.forEach((arr, key) => {
      map.set(key, [...arr].sort(compareClassChronological));
    });
    return map;
  }, [configuredClasses, students]);

  const allOrderedClasses = useMemo(() => {
    const all: string[] = [];
    classesByLevel.forEach((arr) => {
      arr.forEach((c) => {
        if (!all.some((ex) => normKey(ex) === normKey(c))) {
          all.push(c);
        }
      });
    });
    return all.sort(compareClassChronological);
  }, [classesByLevel]);

  const classesInFilter = useMemo(() => {
    if (selectedLevel === "ALL") {
      return ["ALL", ...allOrderedClasses];
    }
    return [
      "ALL",
      ...(classesByLevel.get(selectedLevel) || []).sort(
        compareClassChronological
      ),
    ];
  }, [selectedLevel, classesByLevel, allOrderedClasses]);

  useEffect(() => {
    if (selectedClass !== "ALL" && !classesInFilter.includes(selectedClass)) {
      setSelectedClass("ALL");
    }
  }, [classesInFilter, selectedClass]);

  const studentAllPaymentsMap = useMemo(() => {
    const map = new Map<string, PaymentInstallment[]>();
    const seenPaymentKeys = new Set<string>();
    const orderedDocs = [
      ...rawPaymentDocs.map((d) => ({ ...d, col: "feePayments" })),
      ...rawIncomeDocs.map((d) => ({ ...d, col: "financialTransactions" })),
    ];
    orderedDocs.forEach(({ id, data }) => {
      const kind = String(data.kind || data.type || "").toLowerCase();
      if (kind === "expense" || kind === "expenditure" || kind === "reversal") {
        return;
      }
      const docYear = String(data.academicYear || "").trim();
      const docTerm = String(data.term || "").trim();
      if (docYear && normKey(docYear) !== normKey(academicYear)) return;
      if (docTerm && normKey(docTerm) !== normKey(term)) return;
      const sid = String(
        data.studentId || data.learnerId || data.pupilId || ""
      ).trim();
      const sCode = normKey(String(data.sdmsCode || data.studentCode || ""));
      const sName = normKey(String(data.studentName || data.name || ""));
      const matchedStudent = students.find(
        (st) =>
          (sid && normKey(st.id) === normKey(sid)) ||
          (sCode && st.sdmsCode && normKey(st.sdmsCode) === sCode) ||
          (sName && normKey(st.name) === sName)
      );
      if (!matchedStudent) return;
      const amt = Number(
        data.amount ?? data.paidAmount ?? data.totalAmount ?? 0
      );
      const qtyDeliv = Number(data.quantityDelivered ?? 0) || 0;
      const isMat = Boolean(data.isMaterial);
      if ((!Number.isFinite(amt) || amt <= 0) && !(isMat && qtyDeliv > 0)) {
        return;
      }
      const paidAtStr = String(
        data.paidAt || data.createdAt || data.date || new Date().toISOString()
      );
      const srcId = String(
        data.incomeSourceId || data.feeItemId || data.categoryId || ""
      ).trim();
      const srcName = String(
        data.incomeSourceName || data.feeItemName || data.categoryName || ""
      ).trim();
      const subId = String(data.subItemId || "").trim();
      const subName = String(data.subItemName || "").trim();
      const explicitPaymentId = String(data.paymentId || id || "").trim();
      const dedupKey = explicitPaymentId
        ? `payid:${explicitPaymentId}`
        : `tx:${matchedStudent.id}|${amt}|${paidAtStr.slice(
            0,
            19
          )}|${normKey(srcName)}|${normKey(subName)}`;
      if (seenPaymentKeys.has(dedupKey)) return;
      seenPaymentKeys.add(dedupKey);
      const channel: "cash" | "in_hand" =
        data.paymentChannel === "in_hand" ? "in_hand" : "cash";
      const entry: PaymentInstallment = {
        id: explicitPaymentId || id,
        paymentKey: dedupKey,
        amount: Math.max(0, amt),
        paidAt: paidAtStr,
        dayKey: String(data.dateKey || toDayKey(paidAtStr)),
        method: String(data.paymentMethod || data.method || "Cash"),
        channel,
        accountId: String(data.accountId || data.paymentMethodId || ""),
        reference: String(data.reference || data.receiptNo || ""),
        recordedBy: String(data.accountantName || data.recordedByName || ""),
        recordedById: String(data.accountantId || data.recordedById || ""),
        term: docTerm || term,
        academicYear: docYear || academicYear,
        itemLabel: subName
          ? `${srcName ? `${srcName} — ` : ""}${subName}`
          : srcName || String(data.description || "School Fee Payment"),
        sourceId: srcId,
        sourceName: srcName,
        subItemId: subId,
        subItemName: subName,
        classStream: matchedStudent.classStream,
        isMaterial: isMat,
        materialUnit: String(data.materialUnit || ""),
        quantityDelivered: qtyDeliv,
        editAudit: Array.isArray(data.editAudit)
          ? (data.editAudit as PaymentEditAuditEntry[])
          : [],
      };
      const existing = map.get(matchedStudent.id) || [];
      existing.push(entry);
      existing.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
      map.set(matchedStudent.id, existing);
    });
    return map;
  }, [rawPaymentDocs, rawIncomeDocs, students, academicYear, term]);

  const canAccountantEditPayment = useCallback(
    (payment: PaymentInstallment): boolean => {
      if (!accountant) return false;
      const currentId = String(accountant.id || "").trim();
      const ownerId = String(payment.recordedById || "").trim();
      if (currentId && ownerId) {
        return normKey(currentId) === normKey(ownerId);
      }
      const currentName = normKey(accountant.fullName || "");
      const ownerName = normKey(payment.recordedBy || "");
      return Boolean(currentName && ownerName && currentName === ownerName);
    },
    [accountant]
  );

  const getDiscountTotalsForLine = useCallback(
    (
      studentId: string,
      sourceId: string,
      sourceName: string,
      subItemId: string | undefined,
      subItemName: string | undefined,
      grossExpected: number
    ): { approved: number; pending: number } => {
      const relevant = discountRequests.filter((dr) => {
        if (dr.studentId !== studentId || dr.status === "rejected") return false;
        const matchSrc =
          (dr.sourceId && normKey(dr.sourceId) === normKey(sourceId)) ||
          (dr.sourceName && normKey(dr.sourceName) === normKey(sourceName));
        if (!matchSrc) return false;
        if (subItemId || subItemName) {
          return (
            (dr.subItemId &&
              subItemId &&
              normKey(dr.subItemId) === normKey(subItemId)) ||
            (dr.subItemName &&
              subItemName &&
              normKey(dr.subItemName) === normKey(subItemName))
          );
        }
        return !dr.subItemName;
      });
      let approved = 0;
      let pending = 0;
      relevant.forEach((dr) => {
        const amt =
          dr.discountType === "percent"
            ? Math.round(
                (grossExpected * Math.min(100, dr.discountValue)) / 100
              )
            : Math.max(0, dr.computedAmount || dr.discountValue);
        if (dr.status === "approved") approved += amt;
        if (dr.status === "pending") pending += amt;
      });
      return {
        approved: Math.min(grossExpected, approved),
        pending: Math.min(grossExpected, pending),
      };
    },
    [discountRequests]
  );

  const getStudentItemLines = useCallback(
    (student: StudentRecord): StudentItemLine[] => {
      const targetSources = selectedSingleSource
        ? [selectedSingleSource]
        : schoolFeesSources;
      const payments = studentAllPaymentsMap.get(student.id) || [];
      const lines: StudentItemLine[] = [];
      targetSources.forEach((src) => {
        const assigned = isStudentAssignedToSource(src, student);
        if (src.subItems && src.subItems.length > 0) {
          src.subItems.forEach((sub) => {
            const grossExpected = assigned
              ? getSubItemAmountForStudent(sub, student, feeRulesForPeriod)
              : 0;
            const matchingPays = payments.filter((p) => {
              const matchSub =
                (p.subItemId && normKey(p.subItemId) === normKey(sub.id)) ||
                (p.subItemName &&
                  normKey(p.subItemName) === normKey(sub.name));
              const matchSrc =
                (p.sourceId && normKey(p.sourceId) === normKey(src.id)) ||
                (p.sourceName &&
                  normKey(p.sourceName) === normKey(src.name));
              return (
                matchSub ||
                (!p.subItemName && matchSrc && src.subItems.length === 1)
              );
            });
            const paid = matchingPays.reduce((s, p) => s + p.amount, 0);
            const disc = getDiscountTotalsForLine(
              student.id,
              src.id,
              src.name,
              sub.id,
              sub.name,
              grossExpected
            );
            const netExpected = Math.max(0, grossExpected - disc.approved);
            const lineKey = `${src.id}__${sub.id}`;
            if (assigned || paid > 0) {
              lines.push({
                key: lineKey,
                sourceId: src.id,
                sourceName: src.name,
                subItemId: sub.id,
                subItemName: sub.name,
                label: `${src.name} — ${sub.name}`,
                grossExpected,
                discountApproved: disc.approved,
                discountPending: disc.pending,
                expected: netExpected,
                paid,
                balance: Math.max(0, netExpected - paid),
                paymentsCount: matchingPays.length,
                allowAmountEdit: src.allowAmountEdit,
                assignmentMode: src.assignmentMode,
                isMaterial: false,
                quantityExpected: 0,
                quantityPaid: 0,
                unit: "",
                unitAmount: 0,
              });
            }
          });
        } else {
          const grossExpected = assigned
            ? getSourceAmountForStudent(src, student, feeRulesForPeriod)
            : 0;
          const matchingPays = payments.filter(
            (p) =>
              !p.isMaterial &&
              ((p.sourceId && normKey(p.sourceId) === normKey(src.id)) ||
                (p.sourceName && normKey(p.sourceName) === normKey(src.name)))
          );
          const paid = matchingPays.reduce((s, p) => s + p.amount, 0);
          const disc = getDiscountTotalsForLine(
            student.id,
            src.id,
            src.name,
            undefined,
            undefined,
            grossExpected
          );
          const netExpected = Math.max(0, grossExpected - disc.approved);
          const lineKey = `${src.id}__main`;
          if (assigned || paid > 0) {
            lines.push({
              key: lineKey,
              sourceId: src.id,
              sourceName: src.name,
              label: src.name,
              grossExpected,
              discountApproved: disc.approved,
              discountPending: disc.pending,
              expected: netExpected,
              paid,
              balance: Math.max(0, netExpected - paid),
              paymentsCount: matchingPays.length,
              allowAmountEdit: src.allowAmountEdit,
              assignmentMode: src.assignmentMode,
              isMaterial: false,
              quantityExpected: 0,
              quantityPaid: 0,
              unit: "",
              unitAmount: 0,
            });
          }
        }
      });
      if (!selectedSingleSource) {
        const clsUpper = student.classStream.trim().toUpperCase();
        periodMaterials.forEach((mat) => {
          const levelMatch =
            !mat.levelKey ||
            normKey(mat.levelKey) === normKey(student.levelKey) ||
            normKey(mat.levelLabel) === normKey(student.levelTitle);
          const classMatch =
            mat.classNames.length === 0 || mat.classNames.includes(clsUpper);
          if (!levelMatch || !classMatch) return;
          const qtyExpected = Math.max(1, mat.quantityPerStudent || 1);
          const grossExpected = Math.max(0, mat.amount || 0);
          const unitAmount =
            qtyExpected > 0 ? grossExpected / qtyExpected : grossExpected;
          const matchingPays = payments.filter(
            (p) =>
              p.isMaterial &&
              ((p.sourceId && normKey(p.sourceId) === normKey(mat.id)) ||
                normKey(p.sourceName || p.itemLabel || "") ===
                  normKey(mat.name))
          );
          const paid = matchingPays.reduce((sum, p) => {
            if (p.channel === "in_hand") {
              const deliveredQty =
                p.quantityDelivered && p.quantityDelivered > 0
                  ? p.quantityDelivered
                  : unitAmount > 0
                  ? p.amount / unitAmount
                  : 0;
              return sum + Math.max(p.amount, deliveredQty * unitAmount);
            }
            return sum + p.amount;
          }, 0);
          const qtyPaid = matchingPays.reduce((sum, p) => {
            if (p.quantityDelivered && p.quantityDelivered > 0) {
              return sum + p.quantityDelivered;
            }
            return unitAmount > 0 ? sum + p.amount / unitAmount : sum;
          }, 0);
          const disc = getDiscountTotalsForLine(
            student.id,
            mat.id,
            mat.name,
            undefined,
            undefined,
            grossExpected
          );
          const netExpected = Math.max(0, grossExpected - disc.approved);
          lines.push({
            key: `mat__${mat.id}`,
            sourceId: mat.id,
            sourceName: mat.name,
            label: mat.name,
            grossExpected,
            discountApproved: disc.approved,
            discountPending: disc.pending,
            expected: netExpected,
            paid: Math.min(netExpected, paid),
            balance: Math.max(0, netExpected - paid),
            paymentsCount: matchingPays.length,
            allowAmountEdit: false,
            assignmentMode: "mandatory",
            isMaterial: true,
            quantityExpected: qtyExpected,
            quantityPaid: Math.min(qtyExpected, qtyPaid),
            unit: mat.unit,
            unitAmount,
          });
        });
      }
      return lines;
    },
    [
      selectedSingleSource,
      schoolFeesSources,
      periodMaterials,
      studentAllPaymentsMap,
      isStudentAssignedToSource,
      feeRulesForPeriod,
      getDiscountTotalsForLine,
    ]
  );

  const studentTotalsById = useMemo(() => {
    const map = new Map<
      string,
      {
        lines: StudentItemLine[];
        assigned: number;
        paid: number;
        balance: number;
        paidRatio: number;
        txCount: number;
      }
    >();
    students.forEach((st) => {
      const lines = getStudentItemLines(st);
      const assigned = lines.reduce((s, l) => s + l.expected, 0);
      const paid = lines.reduce((s, l) => s + l.paid, 0);
      const balance = lines.reduce((s, l) => s + l.balance, 0);
      const paidRatio = assigned > 0 ? paid / assigned : paid > 0 ? 1 : 0;
      const pays = studentAllPaymentsMap.get(st.id) || [];
      map.set(st.id, {
        lines,
        assigned,
        paid,
        balance,
        paidRatio,
        txCount: pays.length,
      });
    });
    return map;
  }, [students, getStudentItemLines, studentAllPaymentsMap]);

  const filteredStudents = useMemo(() => {
    const q = normKey(studentSearch);
    return students.filter((st) => {
      if (selectedLevel !== "ALL" && st.levelKey !== selectedLevel) return false;
      if (
        selectedClass !== "ALL" &&
        normKey(st.classStream) !== normKey(selectedClass)
      ) {
        return false;
      }
      if (showOnlyOptedIn && selectedSingleSource) {
        if (!isStudentAssignedToSource(selectedSingleSource, st)) return false;
      }
      if (q) {
        const hay =
          `${st.name} ${st.classStream} ${st.levelTitle} ${st.sdmsCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    students,
    selectedLevel,
    selectedClass,
    showOnlyOptedIn,
    selectedSingleSource,
    isStudentAssignedToSource,
    studentSearch,
  ]);

  useEffect(() => {
    if (
      expandedStudentId &&
      !filteredStudents.some((s) => s.id === expandedStudentId)
    ) {
      setExpandedStudentId(null);
    }
  }, [expandedStudentId, filteredStudents]);

  const groupedStudentsByLevelAndClass = useMemo(() => {
    const levelOrderMap = new Map<string, number>();
    activeLevels.forEach((l) => levelOrderMap.set(l.key, l.order));
    const levelMap = new Map<
      string,
      { levelTitle: string; classMap: Map<string, StudentRecord[]> }
    >();
    filteredStudents.forEach((st) => {
      if (!levelMap.has(st.levelKey)) {
        levelMap.set(st.levelKey, {
          levelTitle: st.levelTitle,
          classMap: new Map<string, StudentRecord[]>(),
        });
      }
      const grp = levelMap.get(st.levelKey)!;
      if (!grp.classMap.has(st.classStream)) {
        grp.classMap.set(st.classStream, []);
      }
      grp.classMap.get(st.classStream)!.push(st);
    });
    const sortedLevelKeys = Array.from(levelMap.keys()).sort((a, b) => {
      const oa = levelOrderMap.get(a) ?? 99;
      const ob = levelOrderMap.get(b) ?? 99;
      if (oa !== ob) return oa - ob;
      return a.localeCompare(b);
    });
    return sortedLevelKeys.map((key) => {
      const grp = levelMap.get(key)!;
      const classes = Array.from(grp.classMap.entries())
        .sort(([a], [b]) => compareClassChronological(a, b))
        .map(([classStream, list]) => {
          const groupKey = `${key}__${normKey(classStream)}`;
          const sortMode = classSortModeByKey[groupKey] || "alpha";
          const sortedList = [...list].sort((a, b) => {
            if (sortMode === "paid_ratio") {
              const ta = studentTotalsById.get(a.id);
              const tb = studentTotalsById.get(b.id);
              const ratioA = ta?.paidRatio ?? 0;
              const ratioB = tb?.paidRatio ?? 0;
              if (ratioB !== ratioA) return ratioB - ratioA;
              const paidA = ta?.paid ?? 0;
              const paidB = tb?.paid ?? 0;
              if (paidB !== paidA) return paidB - paidA;
            }
            return compareStudentAlphabetical(a.name, b.name);
          });
          return {
            classStream,
            groupKey,
            sortMode,
            students: sortedList,
          };
        });
      return {
        levelKey: key,
        levelTitle: grp.levelTitle,
        classes,
      };
    });
  }, [
    filteredStudents,
    activeLevels,
    classSortModeByKey,
    studentTotalsById,
  ]);

  const studentSummaryStats = useMemo(() => {
    let totalExpected = 0;
    let totalCollected = 0;
    let totalInstallments = 0;
    const itemTotalsMap = new Map<string, { label: string; amount: number }>();
    const methodTotalsMap = new Map<string, { label: string; amount: number }>();
    paymentMethods.forEach((m) => {
      methodTotalsMap.set(normKey(m.name), { label: m.name, amount: 0 });
    });
    filteredStudents.forEach((st) => {
      const tot = studentTotalsById.get(st.id);
      totalExpected += tot?.assigned ?? 0;
      totalCollected += tot?.paid ?? 0;
      totalInstallments += tot?.txCount ?? 0;
      (tot?.lines || []).forEach((ln) => {
        const k = normKey(ln.sourceName || ln.label);
        const cur = itemTotalsMap.get(k) || {
          label: ln.sourceName || ln.label,
          amount: 0,
        };
        cur.amount += ln.paid;
        itemTotalsMap.set(k, cur);
      });
      const pays = studentAllPaymentsMap.get(st.id) || [];
      pays.forEach((p) => {
        const mLabel = String(p.method || "Cash").trim() || "Cash";
        const mk = normKey(mLabel);
        const cur = methodTotalsMap.get(mk) || { label: mLabel, amount: 0 };
        cur.amount += p.amount;
        methodTotalsMap.set(mk, cur);
      });
    });
    return {
      shownStudents: filteredStudents.length,
      totalExpected,
      totalCollected,
      totalBalance: Math.max(0, totalExpected - totalCollected),
      totalInstallments,
      itemTotals: Array.from(itemTotalsMap.values()).sort(
        (a, b) => b.amount - a.amount
      ),
      methodTotals: Array.from(methodTotalsMap.values()).sort(
        (a, b) => b.amount - a.amount
      ),
    };
  }, [
    filteredStudents,
    studentTotalsById,
    studentAllPaymentsMap,
    paymentMethods,
  ]);

  const openAssignItemModal = (
    source?: IncomeSourceEntry,
    preselectedClass?: string
  ) => {
    const assignablePool =
      accountantAssignedSources.length > 0
        ? accountantAssignedSources
        : schoolFeesSources;
    const chosenSource =
      source && assignablePool.some((s) => s.id === source.id)
        ? source
        : assignablePool[0] || null;
    if (!chosenSource) return;
    const classList = classAssignments[chosenSource.id]?.length
      ? classAssignments[chosenSource.id]
      : chosenSource.assignedClassKeys;
    const preselectedKey = preselectedClass ? normKey(preselectedClass) : "";
    const initialClasses = preselectedKey
      ? Array.from(new Set([...classList, preselectedKey]))
      : classList;
    const studentIds: string[] = [];
    students.forEach((st) => {
      const clsKey = normKey(st.classStream);
      const enrolled = enrollments[chosenSource.id]?.[clsKey];
      if (Array.isArray(enrolled) && enrolled.includes(st.id)) {
        studentIds.push(st.id);
      } else if (
        preselectedKey &&
        clsKey === preselectedKey &&
        chosenSource.assignmentMode === "accountant_assigned"
      ) {
        studentIds.push(st.id);
      } else if (
        chosenSource.assignmentMode === "mandatory" &&
        (initialClasses.length === 0 || initialClasses.includes(clsKey))
      ) {
        studentIds.push(st.id);
      }
    });
    const preselectedStudent = students.find(
      (s) => normKey(s.classStream) === preselectedKey
    );
    setAssignTargetSource(chosenSource);
    setAssignScopeLevel(preselectedStudent?.levelKey || "ALL");
    setAssignSelectedClass(preselectedClass || "ALL");
    setDraftAssignedClassKeys(initialClasses);
    setDraftAssignedStudentIds(Array.from(new Set(studentIds)));
    setAssignStudentSearch("");
    setAssignModalOpen(true);
  };

  const toggleDraftClass = (clsName: string) => {
    const clsKey = normKey(clsName);
    const isChecked = draftAssignedClassKeys.includes(clsKey);
    const classStudentIds = students
      .filter((s) => normKey(s.classStream) === clsKey)
      .map((s) => s.id);
    if (isChecked) {
      setDraftAssignedClassKeys((prev) => prev.filter((k) => k !== clsKey));
      setDraftAssignedStudentIds((prev) =>
        prev.filter((id) => !classStudentIds.includes(id))
      );
    } else {
      setDraftAssignedClassKeys((prev) =>
        Array.from(new Set([...prev, clsKey]))
      );
      setDraftAssignedStudentIds((prev) =>
        Array.from(new Set([...prev, ...classStudentIds]))
      );
    }
  };

  const handleSaveItemAssignment = async () => {
    if (!tenantKey || !assignTargetSource) return;
    setSavingAssignment(true);
    try {
      const nextClassAssignments: ClassAssignmentMap = {
        ...classAssignments,
        [assignTargetSource.id]: draftAssignedClassKeys,
      };
      const perClassStudentMap: Record<string, string[]> = {};
      allOrderedClasses.forEach((clsName) => {
        const clsKey = normKey(clsName);
        perClassStudentMap[clsKey] = students
          .filter(
            (s) =>
              normKey(s.classStream) === clsKey &&
              draftAssignedStudentIds.includes(s.id)
          )
          .map((s) => s.id);
      });
      const nextEnrollments: EnrollmentMap = {
        ...enrollments,
        [assignTargetSource.id]: perClassStudentMap,
      };
      setClassAssignments(nextClassAssignments);
      setEnrollments(nextEnrollments);
      await setDoc(
        doc(
          db,
          "schools",
          tenantKey,
          "financeEnrollments",
          `${academicYear}__${term}`
        ),
        {
          academicYear,
          term,
          classAssignments: nextClassAssignments,
          enrollments: nextEnrollments,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      onNotify(
        isFr
          ? `"${assignTargetSource.name}" assigné à ${draftAssignedClassKeys.length} classe(s) et ${draftAssignedStudentIds.length} élève(s).`
          : `Assigned "${assignTargetSource.name}" to ${draftAssignedClassKeys.length} class(es) and ${draftAssignedStudentIds.length} student(s).`,
        false
      );
      setAssignModalOpen(false);
    } catch {
      onNotify(
        isFr
          ? "Impossible d'enregistrer l'assignation."
          : "Could not save assignment.",
        true
      );
    } finally {
      setSavingAssignment(false);
    }
  };

  // Discount & payment handlers unchanged
  const openDiscountModal = (student: StudentRecord, line: StudentItemLine) => {
    setDiscountContext({
      student,
      sourceId: line.sourceId,
      sourceName: line.sourceName,
      subItemId: line.subItemId,
      subItemName: line.subItemName,
      itemLabel: line.label,
      grossExpected: line.grossExpected,
    });
    setDiscountType("amount");
    setDiscountValue("");
    setDiscountReason("");
  };

  const handleSubmitDiscountRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey || !discountContext || submittingDiscount) return;
    const rawVal = Number(discountValue);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      onNotify(
        isFr ? "Entrez une remise valide." : "Please enter a valid discount.",
        true
      );
      return;
    }
    const computedAmount =
      discountType === "percent"
        ? Math.min(
            discountContext.grossExpected,
            Math.round(
              (discountContext.grossExpected * Math.min(100, rawVal)) / 100
            )
          )
        : Math.min(discountContext.grossExpected, rawVal);
    setSubmittingDiscount(true);
    try {
      const reqId = `disc_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, "schools", tenantKey, "discountRequests", reqId),
        {
          id: reqId,
          studentId: discountContext.student.id,
          studentName: discountContext.student.name,
          classStream: discountContext.student.classStream,
          sourceId: discountContext.sourceId,
          sourceName: discountContext.sourceName,
          subItemId: discountContext.subItemId || "",
          subItemName: discountContext.subItemName || "",
          itemLabel: discountContext.itemLabel,
          grossExpected: discountContext.grossExpected,
          discountType,
          discountValue: rawVal,
          computedAmount,
          reason: discountReason.trim(),
          status: "pending",
          requestedBy: accountant?.fullName || "Accountant",
          requestedById: accountant?.id || "",
          term,
          academicYear,
          createdAt: nowIso,
        }
      );
      onNotify(
        isFr
          ? `Demande de remise (${computedAmount.toLocaleString()} ${currencyLabel}) envoyée pour ${discountContext.student.name}.`
          : `Discount request (${computedAmount.toLocaleString()} ${currencyLabel}) submitted for ${discountContext.student.name}.`,
        false
      );
      setDiscountContext(null);
    } catch {
      onNotify(
        isFr
          ? "Impossible d'envoyer la demande de remise."
          : "Could not submit discount request.",
        true
      );
    } finally {
      setSubmittingDiscount(false);
    }
  };

  const openPaymentForLine = (student: StudentRecord, line: StudentItemLine) => {
    const remainingAllowed = Math.max(0, line.expected - line.paid);
    const remainingQty = line.isMaterial
      ? Math.max(0, line.quantityExpected - line.quantityPaid)
      : 0;
    const defaultQty = remainingQty > 0 ? remainingQty : 1;
    const defaultMatMoney =
      line.isMaterial && line.unitAmount > 0
        ? Math.min(remainingAllowed, defaultQty * line.unitAmount)
        : remainingAllowed;
    setPayingContext({
      student,
      itemKey: line.key,
      itemLabel: line.label,
      sourceId: line.sourceId,
      sourceName: line.sourceName,
      subItemId: line.subItemId,
      subItemName: line.subItemName,
      assignedAmount: line.expected,
      alreadyPaid: line.paid,
      maxAllowed: remainingAllowed,
      allowAmountEdit: line.allowAmountEdit,
      isMaterial: line.isMaterial,
      quantityExpected: line.quantityExpected,
      quantityPaid: line.quantityPaid,
      unit: line.unit,
      unitAmount: line.unitAmount,
    });
    setPayQuantity(String(defaultQty));
    setPayAmount(
      line.isMaterial
        ? defaultMatMoney > 0
          ? String(defaultMatMoney)
          : ""
        : remainingAllowed > 0
        ? String(remainingAllowed)
        : ""
    );
    setPayAmountError("");
    setPayChannel("cash");
    setPayMethodId(paymentMethods[0]?.id || "");
    setPayReference("");
  };

  const openEditPaymentFromHistory = (
    student: StudentRecord,
    payment: PaymentInstallment
  ) => {
    if (!canAccountantEditPayment(payment)) {
      onNotify(
        isFr
          ? `Seul ${payment.recordedBy || "le comptable créateur"} peut modifier ce paiement.`
          : `Only ${payment.recordedBy || "the accountant who registered this payment"} can edit it.`,
        true
      );
      return;
    }
    const tot = studentTotalsById.get(student.id);
    const matchingLine = (tot?.lines || []).find(
      (ln) =>
        (payment.sourceId &&
          normKey(ln.sourceId) === normKey(payment.sourceId) &&
          (!payment.subItemId ||
            normKey(ln.subItemId || "") === normKey(payment.subItemId))) ||
        (payment.sourceName &&
          normKey(ln.sourceName) === normKey(payment.sourceName))
    );
    const assignedAmount = matchingLine?.expected ?? payment.amount;
    const totalPaidOnLine = matchingLine?.paid ?? payment.amount;
    const otherPaymentsTotal = Math.max(0, totalPaidOnLine - payment.amount);
    const maxAllowedForEdit = Math.max(
      payment.amount,
      assignedAmount - otherPaymentsTotal
    );
    const isInHand =
      payment.channel === "in_hand" ||
      normKey(payment.method).includes("in hand") ||
      normKey(payment.method).includes("in-hand");
    const matchedMethod = paymentMethods.find(
      (m) =>
        (payment.accountId && m.id === payment.accountId) ||
        (payment.method && normKey(m.name) === normKey(payment.method))
    );
    setPayingContext({
      student,
      itemKey: matchingLine?.key || `${payment.sourceId || "fee"}__edit`,
      itemLabel:
        payment.itemLabel || matchingLine?.label || "School Fee Payment",
      sourceId: payment.sourceId || matchingLine?.sourceId || "school-fees",
      sourceName: payment.sourceName || matchingLine?.sourceName || "School Fees",
      subItemId: payment.subItemId || matchingLine?.subItemId,
      subItemName: payment.subItemName || matchingLine?.subItemName,
      assignedAmount,
      alreadyPaid: totalPaidOnLine,
      maxAllowed: maxAllowedForEdit,
      allowAmountEdit: true,
      isMaterial: Boolean(payment.isMaterial ?? matchingLine?.isMaterial),
      quantityExpected: matchingLine?.quantityExpected || 0,
      quantityPaid: matchingLine?.quantityPaid || 0,
      unit: payment.materialUnit || matchingLine?.unit || "pcs",
      unitAmount: matchingLine?.unitAmount || 0,
      editingPayment: payment,
    });
    setPayQuantity(
      payment.quantityDelivered && payment.quantityDelivered > 0
        ? String(payment.quantityDelivered)
        : "1"
    );
    setPayAmount(String(payment.amount));
    setPayAmountError("");
    setPayChannel(isInHand ? "in_hand" : "cash");
    setPayMethodId(matchedMethod?.id || paymentMethods[0]?.id || "");
    setPayReference(payment.reference || "");
    setHistoryStudent(null);
  };

  const handlePayAmountChange = (rawVal: string) => {
    setPayAmount(rawVal);
    if (!payingContext) return;
    if (rawVal.trim() === "") {
      setPayAmountError("");
      return;
    }
    const num = Number(rawVal);
    if (Number.isFinite(num) && num > payingContext.maxAllowed) {
      setPayAmountError(
        isFr
          ? `Le montant ne peut pas dépasser le montant assigné restant (${payingContext.maxAllowed.toLocaleString()} ${currencyLabel}).`
          : `Cannot exceed assigned amount remaining (${payingContext.maxAllowed.toLocaleString()} ${currencyLabel}).`
      );
    } else {
      setPayAmountError("");
    }
    if (
      payingContext.isMaterial &&
      payingContext.unitAmount > 0 &&
      Number.isFinite(num)
    ) {
      const derivedQty = num / payingContext.unitAmount;
      setPayQuantity(String(Number(derivedQty.toFixed(2))));
    }
  };

  const handlePayChannelChange = (nextChannel: "cash" | "in_hand") => {
    setPayChannel(nextChannel);
    if (!payingContext?.isMaterial) return;
    const qty = Math.max(0, Number(payQuantity) || 0);
    if (payingContext.unitAmount > 0 && qty > 0) {
      const computed = Math.min(
        payingContext.maxAllowed,
        qty * payingContext.unitAmount
      );
      setPayAmount(String(computed));
      setPayAmountError("");
    }
  };

  const handlePayQuantityChange = (rawQty: string) => {
    setPayQuantity(rawQty);
    if (!payingContext?.isMaterial) return;
    const qty = Math.max(0, Number(rawQty) || 0);
    if (payingContext.unitAmount > 0) {
      const computed = Math.min(
        payingContext.maxAllowed,
        qty * payingContext.unitAmount
      );
      setPayAmount(String(computed));
      handlePayAmountChange(String(computed));
    }
  };

  const handleRecordStudentPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey || !payingContext || submittingPayment) return;
    if (
      payingContext.editingPayment &&
      !canAccountantEditPayment(payingContext.editingPayment)
    ) {
      onNotify(
        isFr
          ? "Modification refusée : vous n'avez pas enregistré ce paiement."
          : "Edit blocked: only the accountant who registered this payment can edit it.",
        true
      );
      return;
    }
    const {
      student,
      sourceId,
      sourceName,
      subItemId,
      subItemName,
      itemLabel,
      isMaterial,
      unit,
      unitAmount,
      editingPayment,
    } = payingContext;
    const effectiveChannel: "cash" | "in_hand" = isMaterial
      ? payChannel
      : "cash";
    const qtyDelivered = isMaterial
      ? Math.max(0, Number(payQuantity) || 0)
      : 0;
    const rawMoney = Number(payAmount);
    const numericAmount =
      isMaterial && effectiveChannel === "in_hand"
        ? unitAmount > 0 && qtyDelivered > 0
          ? Math.min(payingContext.maxAllowed, qtyDelivered * unitAmount)
          : Math.max(0, rawMoney || 0)
        : rawMoney;
    if (isMaterial && effectiveChannel === "in_hand") {
      if (qtyDelivered <= 0 && numericAmount <= 0) {
        setPayAmountError(
          isFr
            ? "Entrez la quantité remise en main propre."
            : "Enter the quantity delivered in hand."
        );
        return;
      }
    } else {
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        setPayAmountError(
          isFr ? "Entrez un montant valide." : "Please enter a valid amount."
        );
        return;
      }
    }
    if (!editingPayment && payingContext.maxAllowed <= 0) {
      setPayAmountError(
        isFr
          ? "Aucun solde restant à payer sur cet article."
          : "No remaining balance to pay on this item."
      );
      return;
    }
    if (numericAmount > payingContext.maxAllowed) {
      const msg = isFr
        ? `Montant refusé : maximum autorisé ${payingContext.maxAllowed.toLocaleString()} ${currencyLabel}.`
        : `Amount blocked: max allowed is ${payingContext.maxAllowed.toLocaleString()} ${currencyLabel}.`;
      setPayAmountError(msg);
      onNotify(msg, true);
      return;
    }
    const chosenMethodObj =
      paymentMethods.find((m) => m.id === payMethodId) || paymentMethods[0];
    const methodName =
      effectiveChannel === "in_hand"
        ? isFr
          ? "En main"
          : "In Hand"
        : chosenMethodObj?.name || "Cash";
    setSubmittingPayment(true);
    try {
      const isEdit = Boolean(editingPayment);
      const paymentId =
        editingPayment?.id ||
        `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const paidAtIso = editingPayment?.paidAt || new Date().toISOString();
      const dateKey = editingPayment?.dayKey || toDayKey(paidAtIso);
      const todayKey = toDayKey();
      const isNextDayEdit = isEdit && dateKey !== todayKey;
      const nowIso = new Date().toISOString();
      const existingAudit: PaymentEditAuditEntry[] = Array.isArray(
        editingPayment?.editAudit
      )
        ? [...editingPayment.editAudit]
        : [];
      let nextAudit = existingAudit;
      if (isNextDayEdit && editingPayment) {
        const delta = numericAmount - editingPayment.amount;
        const effectsParts: string[] = [];
        if (delta !== 0) {
          effectsParts.push(
            `Balance ${delta > 0 ? "decreased" : "increased"} by ${Math.abs(
              delta
            ).toLocaleString()} ${currencyLabel}`
          );
        }
        if ((editingPayment.method || "Cash") !== methodName) {
          effectsParts.push(
            `Method changed from ${editingPayment.method || "Cash"} to ${methodName}`
          );
        }
        if (!effectsParts.length) {
          effectsParts.push("Reference/details updated");
        }
        nextAudit = [
          ...existingAudit,
          {
            previousAmount: editingPayment.amount,
            newAmount: numericAmount,
            delta,
            effects: effectsParts.join("; "),
            editedAt: nowIso,
            editedBy: accountant?.fullName || "Accountant",
            editedById: accountant?.id || "",
            previousMethod: editingPayment.method || "Cash",
            newMethod: methodName,
          },
        ];
      }
      const finalQtyDelivered = isMaterial
        ? qtyDelivered > 0
          ? qtyDelivered
          : unitAmount > 0
          ? numericAmount / unitAmount
          : 0
        : 0;
      const description = `${student.name} (${student.classStream}) — ${itemLabel}`;
      const payload = {
        paymentId,
        kind: "fee",
        amount: numericAmount,
        studentId: student.id,
        sdmsCode: student.sdmsCode || "",
        studentName: student.name,
        classStream: student.classStream,
        level: student.levelKey,
        levelTitle: student.levelTitle,
        incomeSourceId: sourceId,
        incomeSourceName: sourceName,
        subItemId: subItemId || "",
        subItemName: subItemName || "",
        description,
        isMaterial,
        materialUnit: isMaterial ? unit : "",
        quantityDelivered: finalQtyDelivered,
        paymentChannel: effectiveChannel,
        paymentMethod: methodName,
        paymentMethodId:
          effectiveChannel === "cash" ? chosenMethodObj?.id || "" : "",
        accountId:
          effectiveChannel === "cash" ? chosenMethodObj?.id || "" : "",
        reference: payReference.trim(),
        accountantId: editingPayment?.recordedById || accountant?.id || "",
        accountantName:
          editingPayment?.recordedBy || accountant?.fullName || "Accountant",
        accountantEmail: accountant?.emailOrUsername || "",
        accountantPhone: accountant?.phone || "",
        status: "approved",
        term,
        academicYear,
        createdAt: paidAtIso,
        paidAt: paidAtIso,
        dateKey,
        editAudit: nextAudit,
        ...(isEdit
          ? {
              updatedAt: nowIso,
              updatedById: accountant?.id || "",
              updatedByName: accountant?.fullName || "Accountant",
            }
          : {}),
      };
      await setDoc(
        doc(db, "schools", tenantKey, "feePayments", paymentId),
        payload,
        { merge: true }
      );
      await setDoc(
        doc(db, "schools", tenantKey, "financialTransactions", paymentId),
        payload,
        { merge: true }
      );
      if (!isEdit || isNextDayEdit) {
        const latestAudit = nextAudit[nextAudit.length - 1];
        await setDoc(
          doc(
            db,
            "schools",
            tenantKey,
            "financeHistory",
            `payhist_${paymentId}_${Date.now()}`
          ),
          {
            academicYear,
            term,
            classStream: student.classStream,
            studentId: student.id,
            studentName: student.name,
            action: isNextDayEdit
              ? "payment_edited_next_day"
              : "payment_recorded",
            itemLabel,
            amount: numericAmount,
            accountName: methodName,
            ...(isNextDayEdit && latestAudit
              ? {
                  previousAmount: latestAudit.previousAmount,
                  newAmount: latestAudit.newAmount,
                  delta: latestAudit.delta,
                  effects: latestAudit.effects,
                  editedAt: latestAudit.editedAt,
                }
              : {}),
            details:
              isNextDayEdit && latestAudit
                ? `Next-day edit on ${paymentId}: ${latestAudit.previousAmount.toLocaleString()} -> ${latestAudit.newAmount.toLocaleString()} ${currencyLabel} (delta ${
                    latestAudit.delta >= 0 ? "+" : ""
                  }${latestAudit.delta.toLocaleString()}). ${latestAudit.effects}`
                : `Recorded ${numericAmount.toLocaleString()} ${currencyLabel} via ${methodName}${
                    isMaterial ? ` (${finalQtyDelivered} ${unit})` : ""
                  }.`,
            createdAt: nowIso,
            serverTs: serverTimestamp(),
          }
        );
      }
      onNotify(
        isEdit
          ? isFr
            ? `Paiement mis à jour (${numericAmount.toLocaleString()} ${currencyLabel} · ${methodName}) pour ${student.name}.`
            : `Updated payment to ${numericAmount.toLocaleString()} ${currencyLabel} via ${methodName} for ${student.name}.`
          : isFr
          ? `Paiement de ${numericAmount.toLocaleString()} ${currencyLabel} (${methodName}) enregistré pour ${student.name}.`
          : `Recorded ${numericAmount.toLocaleString()} ${currencyLabel} via ${methodName} for ${student.name}.`,
        false
      );
      setPayingContext(null);
      setPayAmount("");
      setPayQuantity("1");
      setPayAmountError("");
      setPayReference("");
    } catch {
      onNotify(
        isFr
          ? "Erreur lors de l'enregistrement du paiement."
          : "Failed to save student payment.",
        true
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleRecordNonStudentIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey || submittingOtherIncome) return;
    const numericAmount = Number(otherAmount);
    const title =
      otherSourceTitle.trim() ||
      selectedSingleSource?.name ||
      "Other Non-Student Income";
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onNotify(
        isFr ? "Entrez un montant valide." : "Please enter a valid income amount.",
        true
      );
      return;
    }
    const chosenMethodObj =
      paymentMethods.find((m) => m.id === otherMethodId) || paymentMethods[0];
    const methodName =
      otherChannel === "in_hand"
        ? isFr
          ? "En main"
          : "In Hand"
        : chosenMethodObj?.name || "Cash";
    setSubmittingOtherIncome(true);
    try {
      const nowIso = new Date().toISOString();
      const dateKey = toDayKey(nowIso);
      const txId = `inc_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const description = otherPayerOrDonor.trim()
        ? `${title} — ${otherPayerOrDonor.trim()}${
            otherNote.trim() ? ` (${otherNote.trim()})` : ""
          }`
        : `${title}${otherNote.trim() ? ` (${otherNote.trim()})` : ""}`;
      await setDoc(
        doc(db, "schools", tenantKey, "financialTransactions", txId),
        {
          kind: "income",
          appliesToStudents: false,
          amount: numericAmount,
          incomeSourceId:
            selectedSingleSource?.id || "other-non-student-income",
          incomeSourceName: title,
          sourceOrDonor: otherPayerOrDonor.trim(),
          paymentChannel: otherChannel,
          paymentMethod: methodName,
          paymentMethodId:
            otherChannel === "cash" ? chosenMethodObj?.id || "" : "",
          accountId: otherChannel === "cash" ? chosenMethodObj?.id || "" : "",
          note: otherNote.trim(),
          description,
          accountantId: accountant?.id || "",
          accountantName: accountant?.fullName || "Accountant",
          accountantEmail: accountant?.emailOrUsername || "",
          accountantPhone: accountant?.phone || "",
          status: "approved",
          term,
          academicYear,
          createdAt: nowIso,
          dateKey,
        }
      );
      onNotify(
        isFr
          ? `Revenu hors élève de ${numericAmount.toLocaleString()} ${currencyLabel} enregistré.`
          : `Recorded ${numericAmount.toLocaleString()} ${currencyLabel} non-student income.`,
        false
      );
      setOtherPayerOrDonor("");
      setOtherAmount("");
      setOtherNote("");
    } catch {
      onNotify(
        isFr
          ? "Impossible d'enregistrer ce revenu."
          : "Could not record non-student income.",
        true
      );
    } finally {
      setSubmittingOtherIncome(false);
    }
  };

  const nonStudentTransactions = useMemo(() => {
    const seen = new Set<string>();
    return rawIncomeDocs
      .map(({ id, data }) => ({
        id,
        title: String(
          data.description || data.incomeSourceName || data.title || "Income"
        ),
        sourceName: String(
          data.incomeSourceName || "Other Non-Student Income"
        ),
        donor: String(data.sourceOrDonor || "—"),
        amount: Number(data.amount ?? 0) || 0,
        method: String(data.paymentMethod || "—"),
        createdAt: String(data.createdAt || new Date().toISOString()),
        kind: String(data.kind || data.type || "income").toLowerCase(),
        appliesToStudents: Boolean(data.appliesToStudents),
        term: String(data.term || ""),
        academicYear: String(data.academicYear || ""),
      }))
      .filter((tx) => {
        if (seen.has(tx.id)) return false;
        seen.add(tx.id);
        if (
          tx.kind === "fee" ||
          tx.kind === "expense" ||
          tx.kind === "reversal" ||
          tx.appliesToStudents
        ) {
          return false;
        }
        if (isStudentPayableName(tx.sourceName)) return false;
        if (tx.term && normKey(tx.term) !== normKey(term)) return false;
        if (
          tx.academicYear &&
          normKey(tx.academicYear) !== normKey(academicYear)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [rawIncomeDocs, term, academicYear]);

  // Classes in the assignment modal filtered by selected level
  const assignableClassesForModal = useMemo(() => {
    if (assignScopeLevel === "ALL") return allOrderedClasses;
    return classesByLevel.get(assignScopeLevel) || [];
  }, [assignScopeLevel, allOrderedClasses, classesByLevel]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600 text-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-200">
            {isFeesMode
              ? isFr
                ? "Frais Scolaires, Matériels & Remises"
                : "School Fees, Materials & Discounts"
              : isFr
              ? "Autres Revenus (Hors Élèves Uniquement)"
              : "Other Income (Non-Student Receipts Only)"}
          </div>
          <h3 className="text-base sm:text-lg font-black">
            {isFeesMode
              ? selectedSingleSource?.name ||
                (isFr
                  ? "Toutes les Rubriques, Sous-Articles & Matériels"
                  : "All Student Fee Items, Sub-Items & Materials")
              : selectedSingleSource?.name || "Other Non-Student Income"}{" "}
            <span className="text-xs font-semibold text-sky-100">
              · {academicYear} · {term}
            </span>
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {isFeesMode && accountantAssignedSources.length > 0 && (
            <button
              type="button"
              onClick={() =>
                openAssignItemModal(
                  selectedSingleSource || accountantAssignedSources[0]
                )
              }
              className="px-3.5 py-1.5 rounded-full bg-amber-300 hover:bg-amber-200 text-slate-950 font-black transition cursor-pointer"
            >
              {isFr ? "Assigner Rubrique" : "Assign Items"}
            </button>
          )}
          <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25">
            {isFr ? "Matériels" : "Materials"}: {periodMaterials.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25">
            {isFr ? "Élèves" : "Students"}: {students.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-amber-300 text-slate-950 font-black">
            {currencyLabel}
          </span>
        </div>
      </div>

      {/* Non-student income source selector */}
      {!isFeesMode && (
        <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-white to-indigo-50 border border-sky-200 p-4 flex flex-wrap gap-2">
          {activeSourcesList.map((src) => {
            const isSelected = selectedSourceId === src.id;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setSelectedSourceId(src.id);
                  setOtherSourceTitle(src.name);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  isSelected
                    ? "border-emerald-700 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-slate-800"
                }`}
              >
                {src.name}
              </button>
            );
          })}
        </div>
      )}

      {/* SCHOOL FEES VIEW */}
      {isFeesMode && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
            <div className="rounded-xl bg-gradient-to-br from-sky-50 to-white border border-sky-200 p-4 flex flex-col justify-between">
              <div className="text-[11px] font-bold text-sky-800">
                {isFr ? "Élèves Affichés" : "Learners Shown"}
              </div>
              <div className="text-xl font-black text-sky-950 tabular-nums mt-1">
                {studentSummaryStats.shownStudents}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-indigo-50 to-white border border-indigo-200 p-4 flex flex-col justify-between">
              <div className="text-[11px] font-bold text-indigo-800">
                {isFr ? "Total Assigné (Net)" : "Total Assigned (Net)"}
              </div>
              <div className="text-xl font-black text-indigo-950 tabular-nums mt-1">
                {studentSummaryStats.totalExpected.toLocaleString()}{" "}
                {currencyLabel}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-white border border-emerald-300 p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-900">
                  {isFr ? "Total Payé" : "Total Paid"}
                </span>
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-black transition cursor-pointer"
                >
                  {isFr ? "Compte" : "Account"}
                </button>
              </div>
              <div className="text-xl font-black text-emerald-950 tabular-nums">
                {studentSummaryStats.totalCollected.toLocaleString()}{" "}
                {currencyLabel}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-50 to-white border border-amber-200 p-4 flex flex-col justify-between">
              <div className="text-[11px] font-bold text-amber-900">
                {isFr ? "Solde Restant" : "Total Balance"}
              </div>
              <div className="text-xl font-black text-amber-950 tabular-nums mt-1">
                {studentSummaryStats.totalBalance.toLocaleString()}{" "}
                {currencyLabel}
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-bold text-slate-700">
                  {isFr ? "Niveau:" : "Level:"}
                </label>
                <select
                  value={selectedLevel}
                  onChange={(e) => setSelectedLevel(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-slate-50"
                >
                  <option value="ALL">
                    {isFr ? "Niveaux actifs" : "Active Levels"}
                  </option>
                  {activeLevels.map((lvl) => (
                    <option key={lvl.key} value={lvl.key}>
                      {lvl.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-bold text-slate-700">
                  {isFr ? "Classe:" : "Class:"}
                </label>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-slate-50"
                >
                  {classesInFilter.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls === "ALL"
                        ? isFr
                          ? "Toutes les classes"
                          : "All Classes (Ordered)"
                        : cls}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder={
                  isFr
                    ? `Rechercher élève, ${idLabel}...`
                    : `Search learner name or ${idLabel}...`
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 min-w-[190px] flex-1 max-w-xs"
              />
            </div>
            {selectedSingleSource && (
              <label className="flex items-center gap-2 text-xs font-bold text-indigo-900 bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnlyOptedIn}
                  onChange={(e) => setShowOnlyOptedIn(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                <span>
                  {isFr
                    ? "Élèves assignés uniquement"
                    : "Assigned learners only"}
                </span>
              </label>
            )}
          </div>

          {loadingStudents ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 text-xs text-slate-500">
              {isFr
                ? "Chargement des élèves..."
                : "Loading students from Cloud Firestore..."}
            </div>
          ) : groupedStudentsByLevelAndClass.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 text-xs sm:text-sm text-slate-600">
              {isFr
                ? "Aucun élève trouvé pour ce filtre."
                : "No students found for this filter."}
            </div>
          ) : (
            groupedStudentsByLevelAndClass.map((lvlGroup) => (
              <div
                key={lvlGroup.levelKey}
                className="rounded-2xl bg-gradient-to-br from-indigo-50/70 via-white to-teal-50/50 border-2 border-indigo-200/80 p-4 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-indigo-100 pb-2">
                  <span className="px-3 py-1 rounded-full bg-indigo-900 text-white text-xs font-black tracking-wide">
                    {lvlGroup.levelTitle}
                  </span>
                  <span className="text-xs font-bold text-slate-600">
                    {lvlGroup.classes.length}{" "}
                    {isFr ? "classe(s)" : "class(es)"}
                  </span>
                </div>
                {lvlGroup.classes.map((clsGroup) => {
                  const isPaidRatioMode = clsGroup.sortMode === "paid_ratio";
                  const focusedStudent = expandedStudentId
                    ? clsGroup.students.find((s) => s.id === expandedStudentId)
                    : undefined;
                  const visibleClassStudents = focusedStudent
                    ? [focusedStudent]
                    : clsGroup.students;
                  return (
                    <div
                      key={clsGroup.groupKey}
                      className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-2xs"
                    >
                      <div className="px-4 py-2.5 bg-gradient-to-r from-slate-900 via-indigo-900 to-teal-800 text-white flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs sm:text-sm font-black">
                            {clsGroup.classStream}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold text-amber-200">
                            {focusedStudent
                              ? isFr
                                ? "Focus élève"
                                : "Focused learner"
                              : `${clsGroup.students.length} ${
                                  isFr ? "élève(s)" : "learner(s)"
                                }`}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setClassSortModeByKey((prev) => ({
                                ...prev,
                                [clsGroup.groupKey]:
                                  prev[clsGroup.groupKey] === "paid_ratio"
                                    ? "alpha"
                                    : "paid_ratio",
                              }))
                            }
                            className={`px-3 py-1 rounded-lg text-[11px] font-black transition cursor-pointer border ${
                              isPaidRatioMode
                                ? "bg-emerald-400 text-slate-950 border-emerald-300"
                                : "bg-white/15 hover:bg-white/25 text-white border-white/25"
                            }`}
                          >
                            {isPaidRatioMode
                              ? isFr
                                ? "Tri: % Payé/Assigné (→ A-Z)"
                                : "Sorted: Paid vs Assigned (→ A-Z)"
                              : isFr
                              ? "Tri: A-Z (→ Par Paiement)"
                              : "Sorted: A-Z (→ By Paid/Assigned)"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openAssignItemModal(
                                selectedSingleSource || undefined,
                                clsGroup.classStream
                              )
                            }
                            className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black transition cursor-pointer"
                          >
                            {isFr ? "Ajouter un article" : "Add Item"}
                          </button>
                        </div>
                      </div>
                      <div className="px-3.5 py-2 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-wider text-slate-700">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 shrink-0">#</span>
                          <span>{isFr ? "Élève" : "Learner"}</span>
                        </div>
                        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
                          <span className="w-24 sm:w-28 text-right">
                            {isFr ? "Assigné" : "Assigned"}
                          </span>
                          <span className="w-10 sm:w-12 text-center text-indigo-800">
                            {isFr ? "Vers." : "Tx"}
                          </span>
                          <span className="w-24 sm:w-28 text-right text-emerald-800">
                            {isFr ? "Payé" : "Paid"}
                          </span>
                          <span className="w-24 sm:w-28 text-right text-rose-800">
                            {isFr ? "Balance" : "Balance"}
                          </span>
                          <span className="w-14 text-right">
                            {isFr ? "Détails" : "Action"}
                          </span>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {visibleClassStudents.map((st, stIdx) => {
                          const isExpanded = expandedStudentId === st.id;
                          const tot = studentTotalsById.get(st.id);
                          const lines = tot?.lines || [];
                          const sumExpected = tot?.assigned ?? 0;
                          const sumPaid = tot?.paid ?? 0;
                          const sumBalance = tot?.balance ?? 0;
                          const txCount = tot?.txCount ?? 0;
                          return (
                            <div
                              key={st.id}
                              className={`transition ${
                                isExpanded ? "bg-sky-50/80" : "hover:bg-slate-50"
                              }`}
                            >
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() =>
                                  setExpandedStudentId((prev) =>
                                    prev === st.id ? null : st.id
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setExpandedStudentId((prev) =>
                                      prev === st.id ? null : st.id
                                    );
                                  }
                                }}
                                className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none ${
                                  isExpanded ? "bg-sky-100/60" : ""
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-[11px] font-mono font-bold text-slate-400 w-5 shrink-0">
                                    {stIdx + 1}.
                                  </span>
                                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                                    {st.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2.5 sm:gap-4 text-xs shrink-0">
                                  <span className="w-24 sm:w-28 text-right font-mono font-bold text-slate-800 tabular-nums">
                                    {sumExpected.toLocaleString()}{" "}
                                    {currencyLabel}
                                  </span>
                                  <span className="w-10 sm:w-12 text-center">
                                    <span className="inline-block px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/80 font-mono font-bold text-[11px] tabular-nums">
                                      {txCount}
                                    </span>
                                  </span>
                                  <span className="w-24 sm:w-28 text-right font-mono font-bold text-emerald-700 tabular-nums">
                                    {sumPaid.toLocaleString()} {currencyLabel}
                                  </span>
                                  <span
                                    className={`w-24 sm:w-28 text-right font-mono font-black tabular-nums ${
                                      sumBalance > 0
                                        ? "text-rose-700"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    {sumBalance.toLocaleString()} {currencyLabel}
                                  </span>
                                  <span className="w-14 text-right text-[11px] font-black text-sky-800">
                                    {isExpanded
                                      ? isFr
                                        ? "▲ Fermer"
                                        : "▲ Hide"
                                      : isFr
                                      ? "▼ Voir"
                                      : "▼ Open"}
                                  </span>
                                </div>
                              </div>
                              {isExpanded && (
                                <div className="px-3.5 sm:px-5 pb-4 pt-3 border-t border-b border-sky-200 bg-sky-50/90 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="flex flex-wrap items-center gap-2 text-sky-950">
                                      <span className="font-black">
                                        {st.name}
                                      </span>
                                      <span className="text-sky-700">
                                        · {st.classStream}
                                      </span>
                                      {st.sdmsCode && (
                                        <span className="font-mono text-[11px] bg-sky-100 text-sky-900 border border-sky-200 px-2 py-0.5 rounded">
                                          {idLabel}: {st.sdmsCode}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                      {txCount > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => setHistoryStudent(st)}
                                          className="px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-950 font-bold text-[11px] border border-sky-300 cursor-pointer"
                                        >
                                          {isFr
                                            ? "Historique Jour/Jour"
                                            : "Day-by-Day History"}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedStudentId(null)
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-sky-200/70 hover:bg-sky-200 text-sky-950 font-bold text-[11px] border border-sky-300 cursor-pointer"
                                      >
                                        {isFr
                                          ? "← Retour à la classe"
                                          : "← Back to Class"}
                                      </button>
                                    </div>
                                  </div>
                                  {lines.length === 0 ? (
                                    <div className="rounded-xl bg-sky-100/70 border border-sky-200 px-3 py-2 text-xs text-sky-900 italic">
                                      {isFr
                                        ? "Aucune rubrique assignée pour cet élève."
                                        : "No fee items assigned for this learner yet."}
                                    </div>
                                  ) : (
                                    <div className="overflow-x-auto rounded-xl border border-sky-200 bg-sky-50">
                                      <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                          <tr className="bg-sky-100/90 border-b border-sky-200 text-sky-950 font-extrabold">
                                            <th className="py-2 px-3">
                                              {isFr
                                                ? "Rubrique / Matériel"
                                                : "Fee Item / Material"}
                                            </th>
                                            <th className="py-2 px-3 text-center">
                                              {isFr ? "Qté Rest." : "Qty Left"}
                                            </th>
                                            <th className="py-2 px-3 text-right">
                                              {isFr ? "Assigné" : "Assigned"}
                                            </th>
                                            <th className="py-2 px-3 text-right">
                                              {isFr ? "Remise" : "Discount"}
                                            </th>
                                            <th className="py-2 px-3 text-right">
                                              {isFr ? "Payé" : "Paid"}
                                            </th>
                                            <th className="py-2 px-3 text-right">
                                              {isFr ? "Balance" : "Balance"}
                                            </th>
                                            <th className="py-2 px-3 text-right">
                                              {isFr ? "Actions" : "Actions"}
                                            </th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-sky-200/70 bg-sky-50/70">
                                          {lines.map((ln) => {
                                            const qtyRem = Math.max(
                                              0,
                                              ln.quantityExpected -
                                                ln.quantityPaid
                                            );
                                            return (
                                              <tr
                                                key={ln.key}
                                                className="hover:bg-sky-100/70 transition"
                                              >
                                                <td className="py-2 px-3 font-bold text-slate-900">
                                                  <div className="flex items-center gap-1.5">
                                                    <span>{ln.label}</span>
                                                    {ln.isMaterial && (
                                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                                                        {isFr
                                                          ? "Matériel"
                                                          : "Material"}
                                                      </span>
                                                    )}
                                                  </div>
                                                </td>
                                                <td className="py-2 px-3 text-center font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                                                  {ln.isMaterial
                                                    ? `${Number(
                                                        qtyRem.toFixed(2)
                                                      )} / ${
                                                        ln.quantityExpected
                                                      } ${ln.unit}`
                                                    : "—"}
                                                </td>
                                                <td className="py-2 px-3 text-right font-mono font-bold text-slate-800 tabular-nums">
                                                  {ln.expected.toLocaleString()}{" "}
                                                  {currencyLabel}
                                                </td>
                                                <td className="py-2 px-3 text-right font-mono text-[11px] tabular-nums">
                                                  {ln.discountApproved > 0 ? (
                                                    <span className="text-indigo-700 font-bold">
                                                      -
                                                      {ln.discountApproved.toLocaleString()}
                                                    </span>
                                                  ) : ln.discountPending > 0 ? (
                                                    <span className="text-amber-700 font-bold">
                                                      {ln.discountPending.toLocaleString()}{" "}
                                                      (pending)
                                                    </span>
                                                  ) : (
                                                    <span className="text-slate-400">
                                                      —
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                                                  {ln.paid.toLocaleString()}{" "}
                                                  {currencyLabel}
                                                </td>
                                                <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">
                                                  <span
                                                    className={
                                                      ln.balance > 0
                                                        ? "text-rose-700"
                                                        : "text-emerald-700"
                                                    }
                                                  >
                                                    {ln.balance.toLocaleString()}{" "}
                                                    {currencyLabel}
                                                  </span>
                                                </td>
                                                <td className="py-2 px-3 text-right space-x-1.5 whitespace-nowrap">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      openDiscountModal(st, ln)
                                                    }
                                                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-extrabold text-[11px] transition cursor-pointer"
                                                  >
                                                    {isFr
                                                      ? "Remise"
                                                      : "Discount"}
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      openPaymentForLine(st, ln)
                                                    }
                                                    className="px-3 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-[11px] shadow-2xs transition cursor-pointer"
                                                  >
                                                    {isFr ? "+ Payer" : "+ Pay"}
                                                  </button>
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}

      {/* OTHER INCOME VIEW */}
      {!isFeesMode && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleRecordNonStudentIncome}
            className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-teal-50 border border-emerald-200 p-4 sm:p-5 space-y-3.5"
          >
            <h4 className="text-sm font-black text-emerald-950">
              {isFr
                ? "Enregistrer un Revenu Hors Élève"
                : "Record Non-Student Income"}
            </h4>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Source / Intitulé" : "Income Source / Title"}
              </label>
              <input
                type="text"
                value={otherSourceTitle}
                onChange={(e) => setOtherSourceTitle(e.target.value)}
                placeholder={
                  selectedSingleSource?.name ||
                  "e.g. Grant, Donation, Hall Rental"
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr
                  ? "Donateur / Partenaire / Source Externe"
                  : "Donor / Partner / External Source"}
              </label>
              <input
                type="text"
                value={otherPayerOrDonor}
                onChange={(e) => setOtherPayerOrDonor(e.target.value)}
                placeholder={
                  isFr
                    ? "Organisation, locataire ou donateur"
                    : "Organization, tenant, or donor"
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr
                    ? `Montant (${currencyLabel})`
                    : `Amount (${currencyLabel})`}
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={otherAmount}
                  onChange={(e) => setOtherAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr ? "Type de Réception" : "Receipt Type"}
                </label>
                <select
                  value={otherChannel}
                  onChange={(e) =>
                    setOtherChannel(
                      e.target.value === "in_hand" ? "in_hand" : "cash"
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                >
                  <option value="cash">
                    {isFr ? "Cash (Compte école)" : "Cash (School Account)"}
                  </option>
                  <option value="in_hand">
                    {isFr ? "En main" : "In Hand"}
                  </option>
                </select>
              </div>
            </div>
            {otherChannel === "cash" && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr ? "Compte / Méthode École" : "School Payment Method"}
                </label>
                <select
                  value={otherMethodId}
                  onChange={(e) => setOtherMethodId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                >
                  {paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Note / Référence" : "Note / Reference"}
              </label>
              <input
                type="text"
                value={otherNote}
                onChange={(e) => setOtherNote(e.target.value)}
                placeholder={isFr ? "Détails..." : "Optional note..."}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={submittingOtherIncome}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              {submittingOtherIncome
                ? isFr
                  ? "Enregistrement..."
                  : "Saving..."
                : isFr
                ? "Enregistrer le Revenu"
                : "Save Non-Student Income"}
            </button>
          </form>
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900">
                {isFr
                  ? `Revenus Hors Élèves (${academicYear} · ${term})`
                  : `Non-Student Income Entries (${academicYear} · ${term})`}
              </h4>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black">
                {nonStudentTransactions.length}
              </span>
            </div>
            {nonStudentTransactions.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">
                {isFr
                  ? "Aucun revenu hors élève enregistré pour cette période."
                  : "No non-student income recorded for this period yet."}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {nonStudentTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{tx.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {tx.sourceName} · {tx.donor} · {tx.method} ·{" "}
                        {new Date(tx.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="font-mono font-black text-emerald-700 tabular-nums">
                      +{tx.amount.toLocaleString()} {currencyLabel}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACCOUNT BREAKDOWN MODAL */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 overscroll-contain flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-emerald-200 max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  {isFr ? "Résumé des Comptes" : "Account Breakdown"}
                </div>
                <h4 className="text-base font-black text-slate-900">
                  {studentSummaryStats.totalCollected.toLocaleString()}{" "}
                  {currencyLabel}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-700">
                {isFr
                  ? "1. Comptes / Modes de Paiement Autorisés"
                  : "1. School Payment Methods & Balances"}
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
                {studentSummaryStats.methodTotals.map((m) => (
                  <div
                    key={m.label}
                    className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-900">{m.label}</span>
                    <span className="font-mono font-black text-emerald-800 tabular-nums">
                      {m.amount.toLocaleString()} {currencyLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-700">
                {isFr
                  ? "2. Montant Collecté par Rubrique"
                  : "2. Money Collected Per Item"}
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
                {studentSummaryStats.itemTotals.map((it) => (
                  <div
                    key={it.label}
                    className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-900">{it.label}</span>
                    <span className="font-mono font-black text-indigo-900 tabular-nums">
                      {it.amount.toLocaleString()} {currencyLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL A: Assign Items (Enlarged + Level-Grouped Class Dropdowns) */}
      {assignModalOpen && assignTargetSource && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 overscroll-contain flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-indigo-200 max-w-4xl w-full h-[88vh] max-h-[90vh] p-5 space-y-3.5 shadow-2xl min-h-0 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  {isFr
                    ? "Rubriques Assignables par le Comptable"
                    : "Accountant-Assignable Items"}
                </div>
                <h4 className="text-base sm:text-lg font-black text-slate-900">
                  {assignTargetSource.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer px-2 py-1"
              >
                ✕
              </button>
            </div>

            {/* Item + Level + Class Dropdown Controls */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-indigo-50/80 border border-indigo-200/70 p-3 rounded-xl shrink-0">
              <div className="space-y-1">
                <label className="block text-[11px] font-black text-indigo-950">
                  {isFr ? "1. Article:" : "1. Select Item:"}
                </label>
                <select
                  value={assignTargetSource.id}
                  onChange={(e) => {
                    const pool =
                      accountantAssignedSources.length > 0
                        ? accountantAssignedSources
                        : schoolFeesSources;
                    const nextSrc = pool.find((s) => s.id === e.target.value);
                    if (nextSrc) {
                      setAssignTargetSource(nextSrc);
                      const clsList = classAssignments[nextSrc.id]?.length
                        ? classAssignments[nextSrc.id]
                        : nextSrc.assignedClassKeys;
                      setDraftAssignedClassKeys(clsList);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                >
                  {(accountantAssignedSources.length > 0
                    ? accountantAssignedSources
                    : schoolFeesSources
                  ).map((src) => (
                    <option key={src.id} value={src.id}>
                      {src.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-black text-indigo-950">
                  {isFr ? "2. Niveau:" : "2. Level:"}
                </label>
                <select
                  value={assignScopeLevel}
                  onChange={(e) => {
                    setAssignScopeLevel(e.target.value);
                    setAssignSelectedClass("ALL");
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                >
                  <option value="ALL">
                    {isFr ? "Tous les niveaux" : "All Levels"}
                  </option>
                  {activeLevels.map((lvl) => (
                    <option key={lvl.key} value={lvl.key}>
                      {lvl.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-black text-indigo-950">
                  {isFr
                    ? `3. Classe (${draftAssignedClassKeys.length} assignée(s)):`
                    : `3. Class (${draftAssignedClassKeys.length} assigned):`}
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={assignSelectedClass}
                    onChange={(e) => setAssignSelectedClass(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                  >
                    <option value="ALL">
                      {isFr
                        ? "Toutes les classes du niveau"
                        : "All Classes in Level"}
                    </option>
                    {assignScopeLevel === "ALL"
                      ? activeLevels.map((lvl) => {
                          const lvlClasses = classesByLevel.get(lvl.key) || [];
                          if (lvlClasses.length === 0) return null;
                          return (
                            <optgroup key={lvl.key} label={lvl.title}>
                              {lvlClasses.map((clsName) => {
                                const isAssigned =
                                  draftAssignedClassKeys.includes(
                                    normKey(clsName)
                                  );
                                return (
                                  <option key={clsName} value={clsName}>
                                    {isAssigned ? "✓ " : ""}
                                    {clsName}
                                  </option>
                                );
                              })}
                            </optgroup>
                          );
                        })
                      : assignableClassesForModal.map((clsName) => {
                          const isAssigned = draftAssignedClassKeys.includes(
                            normKey(clsName)
                          );
                          return (
                            <option key={clsName} value={clsName}>
                              {isAssigned ? "✓ " : ""}
                              {clsName}
                            </option>
                          );
                        })}
                  </select>
                  {assignSelectedClass !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => toggleDraftClass(assignSelectedClass)}
                      className={`px-2.5 py-2 rounded-xl text-[11px] font-black border shrink-0 cursor-pointer ${
                        draftAssignedClassKeys.includes(
                          normKey(assignSelectedClass)
                        )
                          ? "bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100"
                          : "bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-500"
                      }`}
                    >
                      {draftAssignedClassKeys.includes(
                        normKey(assignSelectedClass)
                      )
                        ? isFr
                          ? "Retirer"
                          : "Unassign"
                        : isFr
                        ? "Assigner"
                        : "Assign"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Students List (Enlarged) */}
            <div className="space-y-2 flex-1 min-h-0 flex flex-col">
              {(() => {
                const visibleStudents = students
                  .filter((s) => {
                    if (
                      assignScopeLevel !== "ALL" &&
                      s.levelKey !== assignScopeLevel
                    ) {
                      return false;
                    }
                    if (
                      assignSelectedClass !== "ALL" &&
                      normKey(s.classStream) !== normKey(assignSelectedClass)
                    ) {
                      return false;
                    }
                    if (!assignStudentSearch) return true;
                    const q = normKey(assignStudentSearch);
                    return `${s.name} ${s.classStream} ${s.sdmsCode}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .sort((a, b) => compareStudentAlphabetical(a.name, b.name));
                const allVisibleSelected =
                  visibleStudents.length > 0 &&
                  visibleStudents.every((s) =>
                    draftAssignedStudentIds.includes(s.id)
                  );
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <span className="text-xs font-bold text-slate-700">
                        {isFr
                          ? `Élèves assignés (${draftAssignedStudentIds.length}) · Affichés: ${visibleStudents.length}`
                          : `Assigned Students (${draftAssignedStudentIds.length}) · Showing: ${visibleStudents.length}`}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = visibleStudents.map((s) => s.id);
                            if (allVisibleSelected) {
                              setDraftAssignedStudentIds((prev) =>
                                prev.filter((id) => !visibleIds.includes(id))
                              );
                            } else {
                              setDraftAssignedStudentIds((prev) =>
                                Array.from(new Set([...prev, ...visibleIds]))
                              );
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 text-[11px] font-bold cursor-pointer"
                        >
                          {allVisibleSelected
                            ? isFr
                              ? "Tout décocher"
                              : "Untick All"
                            : isFr
                            ? "Sélectionner tous"
                            : "Select All"}
                        </button>
                        <input
                          type="text"
                          value={assignStudentSearch}
                          onChange={(e) => setAssignStudentSearch(e.target.value)}
                          placeholder={
                            isFr
                              ? "Filtrer élève ou code..."
                              : "Filter learner name or code..."
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs w-56"
                        />
                      </div>
                    </div>
                    <div className="min-h-[320px] sm:min-h-[380px] overflow-y-auto overscroll-contain divide-y divide-slate-100 border border-slate-200 rounded-xl flex-1 bg-slate-50/30">
                      {visibleStudents.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          {isFr
                            ? "Aucun élève ne correspond au niveau/classe sélectionnés."
                            : "No learners match the selected level, class, or search."}
                        </div>
                      ) : (
                        visibleStudents.map((st, idx) => {
                          const checked = draftAssignedStudentIds.includes(
                            st.id
                          );
                          return (
                            <label
                              key={st.id}
                              className={`flex items-center justify-between px-3.5 py-2.5 text-xs cursor-pointer transition ${
                                checked
                                  ? "bg-indigo-50/70 hover:bg-indigo-50"
                                  : "bg-white hover:bg-slate-50"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-[11px] font-mono text-slate-400 w-6 shrink-0">
                                  {idx + 1}.
                                </span>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setDraftAssignedStudentIds((prev) =>
                                        Array.from(new Set([...prev, st.id]))
                                      );
                                    } else {
                                      setDraftAssignedStudentIds((prev) =>
                                        prev.filter((id) => id !== st.id)
                                      );
                                    }
                                  }}
                                  className="rounded accent-indigo-600"
                                />
                                <span className="font-bold text-slate-900 truncate">
                                  {st.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                                  {st.levelTitle}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-600">
                                  {st.classStream}
                                </span>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={savingAssignment}
                onClick={handleSaveItemAssignment}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-60"
              >
                {savingAssignment
                  ? isFr
                    ? "Enregistrement..."
                    : "Saving..."
                  : isFr
                  ? "Enregistrer l'Assignation"
                  : "Save Assignment"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL B: Request Discount */}
      {discountContext && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 overscroll-contain flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDiscountRequest}
            className="bg-white rounded-2xl border border-amber-300 max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  {isFr ? "Demande de Remise" : "Discount Request"}
                </div>
                <h4 className="text-base font-black text-slate-900">
                  {discountContext.student.name} — {discountContext.itemLabel}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setDiscountContext(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs flex items-center justify-between">
              <span className="font-bold text-amber-950">
                {isFr ? "Montant brut:" : "Gross assigned:"}
              </span>
              <span className="font-mono font-black text-amber-950">
                {discountContext.grossExpected.toLocaleString()} {currencyLabel}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr ? "Type" : "Type"}
                </label>
                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(
                      e.target.value === "percent" ? "percent" : "amount"
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                >
                  <option value="amount">
                    {isFr
                      ? `Montant (${currencyLabel})`
                      : `Amount (${currencyLabel})`}
                  </option>
                  <option value="percent">
                    {isFr ? "Pourcentage (%)" : "Percentage (%)"}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr ? "Valeur" : "Value"}
                </label>
                <input
                  type="number"
                  min="1"
                  max={
                    discountType === "percent"
                      ? 100
                      : discountContext.grossExpected
                  }
                  step="any"
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Motif / Justification" : "Reason / Justification"}
              </label>
              <input
                type="text"
                required
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder={
                  isFr
                    ? "Ex. Bourse, frère/sœur, accord direction..."
                    : "e.g. Scholarship, sibling, director approval..."
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDiscountContext(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={submittingDiscount}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                {submittingDiscount
                  ? isFr
                    ? "Envoi..."
                    : "Submitting..."
                  : isFr
                  ? "Envoyer la Demande"
                  : "Submit Discount Request"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Record Payment / Edit Owner Payment */}
      {payingContext && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 overscroll-contain flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordStudentPayment}
            className="bg-white rounded-2xl border border-emerald-200 max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  {payingContext.editingPayment
                    ? isFr
                      ? "Modifier Paiement (Historique)"
                      : "Edit Payment (From History)"
                    : payingContext.itemLabel}{" "}
                  · {academicYear} · {term}
                </div>
                <h4 className="text-base font-black text-slate-900">
                  {payingContext.student.name} (
                  {payingContext.student.classStream})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPayingContext(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700">
                {isFr ? "Assigné:" : "Assigned:"}{" "}
                <strong className="font-mono text-slate-950">
                  {payingContext.assignedAmount.toLocaleString()} {currencyLabel}
                </strong>
              </span>
              <span className="font-bold text-emerald-800">
                {isFr ? "Déjà payé:" : "Paid:"}{" "}
                <strong className="font-mono">
                  {payingContext.alreadyPaid.toLocaleString()} {currencyLabel}
                </strong>
              </span>
              <span className="font-bold text-rose-800">
                {isFr ? "Max:" : "Max:"}{" "}
                <strong className="font-mono">
                  {payingContext.maxAllowed.toLocaleString()} {currencyLabel}
                </strong>
              </span>
              {payingContext.isMaterial && (
                <span className="w-full font-bold text-amber-900">
                  {isFr ? "Unit:" : "Unit price:"}{" "}
                  <strong className="font-mono">
                    {payingContext.unitAmount.toLocaleString()} {currencyLabel} /{" "}
                    {payingContext.unit}
                  </strong>{" "}
                  · {isFr ? "Restant:" : "Remaining:"}{" "}
                  <strong className="font-mono">
                    {Math.max(
                      0,
                      payingContext.quantityExpected - payingContext.quantityPaid
                    )}{" "}
                    / {payingContext.quantityExpected} {payingContext.unit}
                  </strong>
                </span>
              )}
            </div>
            {payingContext.isMaterial ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isFr ? "Option de Paiement" : "Payment Option"}
                    </label>
                    <select
                      value={payChannel}
                      onChange={(e) =>
                        handlePayChannelChange(
                          e.target.value === "in_hand" ? "in_hand" : "cash"
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                    >
                      <option value="cash">
                        {isFr
                          ? "Argent (Méthodes école)"
                          : "Money (School Methods)"}
                      </option>
                      <option value="in_hand">
                        {isFr ? "En main (Apporté)" : "In Hand (Brought)"}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isFr
                        ? `Pièces / Qté (${payingContext.unit})`
                        : `Pieces / Qty (${payingContext.unit})`}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={payQuantity}
                      onChange={(e) => handlePayQuantityChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>
                {payChannel === "cash" ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {isFr ? "Méthode École" : "School Payment Method"}
                      </label>
                      <select
                        value={payMethodId}
                        onChange={(e) => setPayMethodId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                      >
                        {paymentMethods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {isFr
                          ? `Montant (${currencyLabel})`
                          : `Amount (${currencyLabel})`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={payingContext.maxAllowed}
                        step="any"
                        required
                        value={payAmount}
                        onChange={(e) => handlePayAmountChange(e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-mono font-bold text-slate-900 ${
                          payAmountError
                            ? "border-rose-500 bg-rose-50/40"
                            : "border-slate-300"
                        }`}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 flex items-center justify-between">
                    <span className="font-bold">
                      {isFr
                        ? "Valeur déduite du solde:"
                        : "Value deducted from balance:"}
                    </span>
                    <span className="font-mono font-black">
                      {(
                        payingContext.unitAmount > 0
                          ? Math.min(
                              payingContext.maxAllowed,
                              (Number(payQuantity) || 0) *
                                payingContext.unitAmount
                            )
                          : Number(payAmount) || 0
                      ).toLocaleString()}{" "}
                      {currencyLabel}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isFr
                      ? `Montant Payé (${currencyLabel})`
                      : `Payment Amount (${currencyLabel})`}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={payingContext.maxAllowed}
                    step="any"
                    required
                    disabled={
                      !payingContext.editingPayment &&
                      payingContext.maxAllowed <= 0
                    }
                    value={payAmount}
                    onChange={(e) => handlePayAmountChange(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border text-sm font-mono font-bold text-slate-900 ${
                      payAmountError
                        ? "border-rose-500 bg-rose-50/40"
                        : "border-slate-300"
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isFr ? "Méthode École" : "School Payment Method"}
                  </label>
                  <select
                    value={payMethodId}
                    onChange={(e) => setPayMethodId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
                  >
                    {paymentMethods.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            {payAmountError && (
              <p className="text-[11px] font-bold text-rose-700">
                {payAmountError}
              </p>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Référence / Reçu" : "Receipt / Ref #"}
              </label>
              <input
                type="text"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPayingContext(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={
                  submittingPayment ||
                  (!payingContext.editingPayment &&
                    payingContext.maxAllowed <= 0) ||
                  Boolean(payAmountError)
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {submittingPayment
                  ? isFr
                    ? "Enregistrement..."
                    : "Saving..."
                  : payingContext.editingPayment
                  ? isFr
                    ? "Enregistrer la Modification"
                    : "Save Changes"
                  : isFr
                  ? "Confirmer le Paiement"
                  : "Confirm Payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: Day-by-Day Student Payment History */}
      {historyStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 overscroll-contain flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-indigo-200 max-w-xl w-full p-5 space-y-4 shadow-2xl max-h-[85vh] min-h-0 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 shrink-0">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  {isFr
                    ? "Historique Détaillé par Jour"
                    : "Day-by-Day Payment Breakdown"}
                </div>
                <h4 className="text-base font-black text-slate-900">
                  {historyStudent.name} ({historyStudent.classStream})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>
            {(() => {
              const items = studentAllPaymentsMap.get(historyStudent.id) || [];
              const sumPaid = items.reduce((acc, i) => acc + i.amount, 0);
              const dayGroupsMap = new Map<string, PaymentInstallment[]>();
              items.forEach((p) => {
                const list = dayGroupsMap.get(p.dayKey) || [];
                list.push(p);
                dayGroupsMap.set(p.dayKey, list);
              });
              const dayGroups = Array.from(dayGroupsMap.entries())
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([dayKey, dayItems]) => {
                  const dayTotal = dayItems.reduce((s, x) => s + x.amount, 0);
                  const itemSubtotals = new Map<
                    string,
                    { label: string; amount: number; count: number }
                  >();
                  dayItems.forEach((x) => {
                    const lbl = x.itemLabel || "School Fee Payment";
                    const cur = itemSubtotals.get(normKey(lbl)) || {
                      label: lbl,
                      amount: 0,
                      count: 0,
                    };
                    cur.amount += x.amount;
                    cur.count += 1;
                    itemSubtotals.set(normKey(lbl), cur);
                  });
                  return {
                    dayKey,
                    dayItems,
                    dayTotal,
                    itemSubtotals: Array.from(itemSubtotals.values()),
                  };
                });
              return (
                <>
                  <div className="rounded-xl bg-indigo-50 p-3 flex items-center justify-between text-xs shrink-0">
                    <span className="font-bold text-indigo-950">
                      {isFr ? "Total Paiements:" : "Total Payments:"}{" "}
                      <strong className="text-sm">{items.length}</strong> ·{" "}
                      {dayGroups.length} {isFr ? "jour(s)" : "day(s)"}
                    </span>
                    <span className="font-mono font-black text-emerald-800 text-sm tabular-nums">
                      {sumPaid.toLocaleString()} {currencyLabel}
                    </span>
                  </div>
                  {dayGroups.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-3">
                      {isFr
                        ? "Aucun versement enregistré."
                        : "No payments recorded yet."}
                    </p>
                  ) : (
                    <div className="min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-1 flex-1">
                      {dayGroups.map((dg) => (
                        <div
                          key={dg.dayKey}
                          className="rounded-xl border border-slate-200 overflow-hidden"
                        >
                          <div className="px-3.5 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs">
                            <span className="font-black">
                              {new Date(
                                `${dg.dayKey}T12:00:00`
                              ).toLocaleDateString(undefined, {
                                weekday: "short",
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })}
                            </span>
                            <span className="font-mono font-black text-emerald-300 tabular-nums">
                              {isFr ? "Total du jour:" : "Day Total:"}{" "}
                              {dg.dayTotal.toLocaleString()} {currencyLabel}
                            </span>
                          </div>
                          <div className="px-3.5 py-2 bg-emerald-50/60 border-b border-slate-200 flex flex-wrap gap-1.5">
                            {dg.itemSubtotals.map((sub) => (
                              <span
                                key={sub.label}
                                className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-slate-800"
                              >
                                {sub.label}:{" "}
                                <strong className="font-mono text-emerald-800">
                                  {sub.amount.toLocaleString()} {currencyLabel}
                                </strong>
                                {sub.count > 1 ? ` (${sub.count}x)` : ""}
                              </span>
                            ))}
                          </div>
                          <div className="divide-y divide-slate-100 bg-white">
                            {dg.dayItems.map((p, idx) => {
                              const accountantLabel =
                                p.recordedBy?.trim() ||
                                (isFr
                                  ? "Comptable non spécifié"
                                  : "Accountant not specified");
                              const allowEdit = canAccountantEditPayment(p);
                              const audits = p.editAudit || [];
                              return (
                                <div
                                  key={p.id}
                                  className="px-3.5 py-2 text-xs space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <div className="font-bold text-slate-900">
                                        #{dg.dayItems.length - idx} ·{" "}
                                        {p.itemLabel}
                                        {p.isMaterial &&
                                        p.quantityDelivered ? (
                                          <span className="ml-1.5 text-[11px] text-amber-800 font-extrabold">
                                            ({p.quantityDelivered}{" "}
                                            {p.materialUnit || "pcs"})
                                          </span>
                                        ) : null}
                                      </div>
                                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                                        <span>
                                          {new Date(p.paidAt).toLocaleTimeString(
                                            [],
                                            {
                                              hour: "2-digit",
                                              minute: "2-digit",
                                            }
                                          )}
                                        </span>
                                        <span>·</span>
                                        <span>{p.method || "Cash"}</span>
                                        <span>·</span>
                                        <span className="font-bold text-indigo-800">
                                          {isFr ? "Par:" : "By:"}{" "}
                                          {accountantLabel}
                                        </span>
                                        {p.reference ? (
                                          <span>· Ref: {p.reference}</span>
                                        ) : null}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2.5 shrink-0">
                                      <div className="font-mono font-black text-emerald-700 tabular-nums">
                                        +{p.amount.toLocaleString()}{" "}
                                        {currencyLabel}
                                      </div>
                                      {allowEdit && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openEditPaymentFromHistory(
                                              historyStudent,
                                              p
                                            )
                                          }
                                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-extrabold text-[11px] cursor-pointer"
                                        >
                                          {isFr ? "Modifier" : "Edit"}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {audits.length > 0 && (
                                    <div className="rounded-lg bg-amber-50/90 border border-amber-200 px-2.5 py-1.5 space-y-1 text-[10px] text-amber-950">
                                      {audits.map((a, aIdx) => (
                                        <div
                                          key={`${p.id}_audit_${aIdx}`}
                                          className="flex flex-wrap items-center justify-between gap-1"
                                        >
                                          <span className="font-bold">
                                            Edit #{aIdx + 1}:{" "}
                                            {a.previousAmount.toLocaleString()}{" "}
                                            → {a.newAmount.toLocaleString()}{" "}
                                            {currencyLabel} (
                                            {a.delta >= 0 ? "+" : ""}
                                            {a.delta.toLocaleString()}) ·{" "}
                                            {a.effects}
                                          </span>
                                          <span className="font-mono text-amber-800">
                                            {new Date(
                                              a.editedAt
                                            ).toLocaleString()}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}