"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export type AccountantLang = "en" | "fr";
export type SchoolLevelKey = "nursery" | "primary" | "oLevel" | "aLevel";
export type FeeAudienceType = "all_students" | "new_learners" | "individual_opt_in";
export type ItemAssignmentMode = "mandatory" | "accountant_assigned";
export type BudgetVisibilityMode = "admin_only" | "permitted_accountants";

export interface AccountantPermissions {
  schoolFeesRegistration: boolean;
  incomeRegistration: boolean;
  expenseRegistration: boolean;
  budgetManagement: boolean;
  stockManagement: boolean;
  salaryManagement: boolean;
  financialReportsAccess: boolean;
  approvalPermissions: boolean;
  cashAndBankManagement: boolean;
}

export interface BudgetRulesConfig {
  visibilityMode: BudgetVisibilityMode;
  enforceCategoryLimits: boolean;
  overrunMode: "warn" | "block";
  requireOverrunApproval: boolean;
  allowBudgetTransfers: boolean;
  alertThresholdPercent: number;
}

export interface StockItemRecord {
  id: string;
  name: string;
  category?: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCost: number;
  updatedAt?: string;
}

export interface StockRulesConfig {
  trackStockLevels: boolean;
  preventNegativeStock: boolean;
  requireAdjustmentApproval: boolean;
  lowStockAlertsEnabled: boolean;
  autoDeductOnUniformOrSupplyIssue: boolean;
}

export interface IncomeSubItemPrice {
  id: string;
  applyMode: "level" | "class";
  levelKey: SchoolLevelKey;
  levelLabel: string;
  className: string;
  amount: number;
  assignmentMode?: ItemAssignmentMode;
  allowAccountantEditAmount?: boolean;
}

export interface IncomeSubItem {
  id: string;
  name: string;
  defaultAmount: number;
  assignmentMode?: ItemAssignmentMode;
  allowAccountantEditAmount?: boolean;
  classPrices: IncomeSubItemPrice[];
}

export interface StudentMaterialRequirement {
  id: string;
  name: string;
  quantityPerStudent: number;
  unit: string;
  amount: number;
  levelKey: SchoolLevelKey;
  levelLabel: string;
  classNames: string[];
  notes?: string;
}

export interface FeeRuleItem {
  id: string;
  applyMode?: "level" | "class";
  levelKey?: SchoolLevelKey;
  levelLabel?: string;
  className: string;
  term: string;
  academicYear?: string;
  incomeSourceId?: string;
  incomeSourceName: string;
  subItemId?: string;
  subItemName?: string;
  assignmentMode?: ItemAssignmentMode;
  audienceType?: FeeAudienceType;
  amount: number;
  allowAccountantEditAmount?: boolean;
  subItemsSnapshot?: {
    name: string;
    amount: number;
    assignmentMode?: ItemAssignmentMode;
    allowAccountantEdit?: boolean;
  }[];
  registrationFee?: number;
  tuitionFee?: number;
  otherFeeName?: string;
  otherFeeAmount?: number;
  deadline?: string;
  allowInstallments: boolean;
  maxInstallments: number | null;
}

export interface CategoryBudgetItem {
  id: string;
  name: string;
  type: "income" | "expense";
  budgetLimit: number;
  assignmentMode?: ItemAssignmentMode;
  allowAccountantEditAmount?: boolean;
  subItems?: IncomeSubItem[];
}

export interface AccountItem {
  id: string;
  name: string;
  accountType: "cash" | "bank" | "mobile_money" | "other";
  openingBalance: number;
}

export interface PeriodBillingData {
  categories: CategoryBudgetItem[];
  feeRules: FeeRuleItem[];
  stockItems?: StockItemRecord[];
  studentMaterials?: StudentMaterialRequirement[];
}

export interface AccountingRulesConfig {
  schoolId: string;
  accountingMode: "term_billing" | "cash_only";
  currencyCode: string;
  currencyLabel: string;
  academicYears: string[];
  currentAcademicYear: string;
  terms: string[];
  currentTerm: string;
  defaultFeeTarget: number;
  feeRules: FeeRuleItem[];
  categories: CategoryBudgetItem[];
  studentMaterials?: StudentMaterialRequirement[];
  periodDataByKey?: Record<string, PeriodBillingData>;
  accounts: AccountItem[];
  budgetRules: BudgetRulesConfig;
  stockRules: StockRulesConfig;
  stockItems: StockItemRecord[];
  defaultAccountantPermissions?: AccountantPermissions;
  expenseApprovalThreshold: number;
  preventPermanentDelete: boolean;
  allowVariableServiceFees: boolean;
  allowMultiChildDiscounts: boolean;
  multiChildMinChildren: number;
  defaultSiblingDiscountPercent: number;
  allowNewLearnerFees: boolean;
  allowStudentAddons: boolean;
  allowBoardingDaySplit?: boolean;
  allowScholarshipsExemptions?: boolean;
  updatedAt?: string;

  // Compatibility fields expected by AccountantTransactionsRoom & AccountantReportRoom
  termsList?: string[];
  incomeCategories?: string[];
  expenseCategories?: string[];
  defaultTermFee?: number;
  requireNoteOnAdjustment?: boolean;
  autoGenerateReceiptCode?: boolean;
  receiptPrefix?: string;
  flagDuplicateReferences?: boolean;
  flagLargeTransactions?: boolean;
  [key: string]: unknown;
}

interface SchoolLevelConfigItem {
  enabled: boolean;
  language?: string;
  midtermsCount?: string;
}

interface SchoolClassStreamItem {
  id: string;
  level: SchoolLevelKey;
  name: string;
}

interface LevelOption {
  key: SchoolLevelKey;
  title: string;
}

interface DeletePromptState {
  targetType:
    | "feeRule"
    | "income"
    | "account"
    | "subItem"
    | "studentMaterial";
  id: string;
  parentId?: string;
  title: string;
  description: string;
}

type PeriodActionPrompt =
  | {
      kind: "clearCurrentTerm";
      year: string;
      term: string;
      feeRulesCount: number;
      materialsCount: number;
      subItemsCount: number;
    }
  | {
      kind: "copyPreviousTerm";
      targetYear: string;
      targetTerm: string;
      sourceKey: string;
      sourceLabel: string;
      feeRulesCount: number;
      materialsCount: number;
      subItemsCount: number;
    };

type ResetTargetKind = "history" | "payments";

interface ResetWizardState {
  target: ResetTargetKind;
  academicYear: string;
  term: string;
  step: 1 | 2 | 3;
  phraseInput: string;
}

const DEFAULT_LEVEL_OPTIONS: LevelOption[] = [
  { key: "nursery", title: "Nursery" },
  { key: "primary", title: "Primary" },
  { key: "oLevel", title: "O-Level" },
  { key: "aLevel", title: "A-Level" },
];

const DEFAULT_SCHOOL_LEVELS: Record<SchoolLevelKey, SchoolLevelConfigItem> = {
  nursery: { enabled: true },
  primary: { enabled: true },
  oLevel: { enabled: false },
  aLevel: { enabled: false },
};

export const DEFAULT_BUDGET_RULES: BudgetRulesConfig = {
  visibilityMode: "permitted_accountants",
  enforceCategoryLimits: true,
  overrunMode: "warn",
  requireOverrunApproval: true,
  allowBudgetTransfers: false,
  alertThresholdPercent: 80,
};

export const DEFAULT_STOCK_RULES: StockRulesConfig = {
  trackStockLevels: true,
  preventNegativeStock: true,
  requireAdjustmentApproval: true,
  lowStockAlertsEnabled: true,
  autoDeductOnUniformOrSupplyIssue: false,
};

export const DEFAULT_ACCOUNTANT_PERMISSIONS: AccountantPermissions = {
  schoolFeesRegistration: true,
  incomeRegistration: true,
  expenseRegistration: false,
  budgetManagement: false,
  stockManagement: false,
  salaryManagement: false,
  financialReportsAccess: false,
  approvalPermissions: false,
  cashAndBankManagement: false,
};

function makePeriodKey(year: string, term: string): string {
  const y = String(year || "2026-2027").trim().toLowerCase();
  const t = String(term || "Term 1").trim().toLowerCase();
  return `${y}__${t}`;
}

function isValidLevelKey(raw: unknown): raw is SchoolLevelKey {
  return (
    raw === "nursery" ||
    raw === "primary" ||
    raw === "oLevel" ||
    raw === "aLevel"
  );
}

function normalizeAssignmentMode(raw: unknown): ItemAssignmentMode {
  return raw === "accountant_assigned" ? "accountant_assigned" : "mandatory";
}

function getLevelTitle(key: SchoolLevelKey): string {
  return DEFAULT_LEVEL_OPTIONS.find((item) => item.key === key)?.title || key;
}

function normalizeSchoolKey(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

function getLocalRulesBackupKey(tenantKey: string): string {
  return `school_accounting_rules_${normalizeSchoolKey(tenantKey) || "school"}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return value;
}

function cloneDeep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeStringList(rawList: unknown, activeItem?: string): string[] {
  const baseList: string[] = Array.isArray(rawList)
    ? rawList.map((t) => String(t || "").trim()).filter(Boolean)
    : typeof rawList === "string"
    ? rawList
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];
  const merged = [...baseList];
  if (activeItem && activeItem.trim()) {
    const cleanActive = activeItem.trim();
    if (!merged.some((t) => t.toLowerCase() === cleanActive.toLowerCase())) {
      merged.unshift(cleanActive);
    }
  }
  const seen = new Set<string>();
  return merged.filter((item) => {
    const k = item.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function normalizeTermsList(rawTerms: unknown, activeTerm?: string): string[] {
  const merged = normalizeStringList(rawTerms);
  const finalList =
    merged.length > 0 ? [...merged] : ["Term 1", "Term 2", "Term 3"];
  if (activeTerm && activeTerm.trim()) {
    const cleanActive = activeTerm.trim();
    if (
      !finalList.some((t) => t.toLowerCase() === cleanActive.toLowerCase())
    ) {
      finalList.push(cleanActive);
    }
  }
  const seen = new Set<string>();
  return finalList.filter((item) => {
    const k = item.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function extractAcademicYearsFromObject(obj: Record<string, unknown>): {
  years: string[];
  activeYear?: string;
} {
  const activeCandidate =
    typeof obj.currentAcademicYear === "string" && obj.currentAcademicYear.trim()
      ? obj.currentAcademicYear.trim()
      : typeof obj.academicYear === "string" && obj.academicYear.trim()
      ? obj.academicYear.trim()
      : typeof obj.activeAcademicYear === "string" &&
        obj.activeAcademicYear.trim()
      ? obj.activeAcademicYear.trim()
      : undefined;
  const listCandidate =
    obj.academicYears ??
    obj.schoolAcademicYears ??
    obj.academic_years ??
    obj.years ??
    obj.academicYearsText;
  const years = normalizeStringList(listCandidate, activeCandidate);
  return { years, activeYear: activeCandidate };
}

function docMatchesPeriod(
  raw: Record<string, unknown>,
  targetYear: string,
  targetTerm: string
): boolean {
  const yTarget = String(targetYear || "").trim().toLowerCase();
  const tTarget = String(targetTerm || "").trim().toLowerCase();
  const docYear = String(
    raw.academicYear ?? raw.academic_year ?? raw.year ?? ""
  )
    .trim()
    .toLowerCase();
  const docTerm = String(raw.term ?? raw.termName ?? raw.term_name ?? "")
    .trim()
    .toLowerCase();
  const docPeriodKey = String(raw.periodKey ?? "").trim().toLowerCase();
  const expectedKey = makePeriodKey(yTarget, tTarget);
  if (docPeriodKey) {
    return docPeriodKey === expectedKey;
  }
  if (docYear && docTerm) {
    return docYear === yTarget && docTerm === tTarget;
  }
  if (docYear && !docTerm) {
    return docYear === yTarget;
  }
  if (!docYear && docTerm) {
    return docTerm === tTarget;
  }
  return false;
}

function isPaymentTransactionDoc(raw: Record<string, unknown>): boolean {
  const kind = String(raw.kind ?? raw.type ?? raw.entryType ?? "")
    .trim()
    .toLowerCase();
  if (
    kind.includes("expense") ||
    kind.includes("reversal") ||
    kind.includes("discount")
  ) {
    return false;
  }
  return (
    kind.includes("payment") ||
    kind.includes("fee") ||
    kind.includes("income") ||
    Boolean(raw.studentId) ||
    Boolean(raw.learnerId) ||
    Boolean(raw.receiptNumber)
  );
}

async function deleteMatchingDocsInCollection(
  colRef: ReturnType<typeof collection>,
  predicate: (raw: Record<string, unknown>) => boolean,
  batchSize = 400
): Promise<number> {
  const snap = await getDocs(colRef);
  const targets = snap.docs.filter((d) =>
    predicate((d.data() || {}) as Record<string, unknown>)
  );
  let deleted = 0;
  for (let i = 0; i < targets.length; i += batchSize) {
    const chunk = targets.slice(i, i + batchSize);
    const batch = writeBatch(db);
    chunk.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

function normalizeSubItems(
  rawSubItems: unknown,
  parentAssignmentMode: ItemAssignmentMode = "mandatory"
): IncomeSubItem[] {
  if (!Array.isArray(rawSubItems)) return [];
  return rawSubItems
    .map((item, idx) => {
      const s = (item || {}) as Record<string, unknown>;
      const defaultEditable =
        s.allowAccountantEditAmount === undefined
          ? false
          : Boolean(s.allowAccountantEditAmount);
      const subAssignment: ItemAssignmentMode =
        s.assignmentMode === undefined
          ? parentAssignmentMode
          : normalizeAssignmentMode(s.assignmentMode);
      const classPrices: IncomeSubItemPrice[] = Array.isArray(s.classPrices)
        ? s.classPrices.map((cp, cpIdx) => {
            const p = (cp || {}) as Record<string, unknown>;
            const lvl: SchoolLevelKey = isValidLevelKey(p.levelKey)
              ? p.levelKey
              : "primary";
            return {
              id: String(p.id || `cp_${idx}_${cpIdx}`),
              applyMode: p.applyMode === "class" ? "class" : "level",
              levelKey: lvl,
              levelLabel:
                typeof p.levelLabel === "string" && p.levelLabel.trim()
                  ? p.levelLabel.trim()
                  : getLevelTitle(lvl),
              className: String(p.className || "").trim().toUpperCase(),
              amount: Math.max(0, Number(p.amount ?? 0) || 0),
              assignmentMode:
                p.assignmentMode === undefined
                  ? subAssignment
                  : normalizeAssignmentMode(p.assignmentMode),
              allowAccountantEditAmount:
                p.allowAccountantEditAmount === undefined
                  ? defaultEditable
                  : Boolean(p.allowAccountantEditAmount),
            };
          })
        : [];
      return {
        id: String(s.id || `sub_${idx}`),
        name: String(s.name || "").trim(),
        defaultAmount: Math.max(0, Number(s.defaultAmount ?? 0) || 0),
        assignmentMode: subAssignment,
        allowAccountantEditAmount: defaultEditable,
        classPrices,
      };
    })
    .filter((s) => Boolean(s.name));
}

function normalizeStudentMaterials(
  rawItems: unknown
): StudentMaterialRequirement[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map((item, idx) => {
      const m = (item || {}) as Record<string, unknown>;
      const lvl: SchoolLevelKey = isValidLevelKey(m.levelKey)
        ? m.levelKey
        : "primary";
      const classNames = Array.isArray(m.classNames)
        ? Array.from(
            new Set(
              m.classNames
                .map((c) => String(c || "").trim().toUpperCase())
                .filter(Boolean)
            )
          )
        : [];
      return {
        id: String(m.id || `mat_${idx}`),
        name: String(m.name || "").trim(),
        quantityPerStudent: Math.max(
          1,
          Math.floor(Number(m.quantityPerStudent ?? 1) || 1)
        ),
        unit: String(m.unit || "pcs").trim() || "pcs",
        amount: Math.max(0, Number(m.amount ?? 0) || 0),
        levelKey: lvl,
        levelLabel:
          typeof m.levelLabel === "string" && m.levelLabel.trim()
            ? m.levelLabel.trim()
            : getLevelTitle(lvl),
        classNames,
        notes: typeof m.notes === "string" ? m.notes.trim() : "",
      };
    })
    .filter((m) => Boolean(m.name));
}

function normalizeStockItems(rawItems: unknown): StockItemRecord[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map((item, idx) => {
      const s = (item || {}) as Record<string, unknown>;
      return {
        id: String(s.id || `stk_${idx}`),
        name: String(s.name || "").trim(),
        category: s.category ? String(s.category).trim() : "General Stock",
        unit: String(s.unit || "pcs").trim() || "pcs",
        quantity: Math.max(0, Number(s.quantity ?? 0) || 0),
        reorderLevel: Math.max(0, Number(s.reorderLevel ?? 0) || 0),
        unitCost: Math.max(0, Number(s.unitCost ?? 0) || 0),
        updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : undefined,
      };
    })
    .filter((s) => Boolean(s.name));
}
export function getSubItemPriceForScope(
  subItem: IncomeSubItem,
  levelKey: SchoolLevelKey,
  className?: string
): number {
  const cleanClass = String(className || "").trim().toUpperCase();
  if (cleanClass) {
    const exactClassPrice = subItem.classPrices.find(
      (cp) =>
        cp.applyMode === "class" &&
        cp.className.toUpperCase() === cleanClass
    );
    if (exactClassPrice) return Math.max(0, Number(exactClassPrice.amount) || 0);
  }
  const levelPrice = subItem.classPrices.find(
    (cp) => cp.applyMode === "level" && cp.levelKey === levelKey
  );
  if (levelPrice) return Math.max(0, Number(levelPrice.amount) || 0);
  if (cleanClass) {
    const anyClassInLevel = subItem.classPrices.find(
      (cp) =>
        cp.levelKey === levelKey && cp.className.toUpperCase() === cleanClass
    );
    if (anyClassInLevel) return Math.max(0, Number(anyClassInLevel.amount) || 0);
  }
  return Math.max(0, Number(subItem.defaultAmount) || 0);
}

export function getSubItemEditPermissionForScope(
  subItem: IncomeSubItem,
  levelKey: SchoolLevelKey,
  className?: string
): boolean {
  const cleanClass = String(className || "").trim().toUpperCase();
  if (cleanClass) {
    const exactClassPrice = subItem.classPrices.find(
      (cp) =>
        cp.applyMode === "class" &&
        cp.className.toUpperCase() === cleanClass
    );
    if (
      exactClassPrice &&
      exactClassPrice.allowAccountantEditAmount !== undefined
    ) {
      return Boolean(exactClassPrice.allowAccountantEditAmount);
    }
  }
  const levelPrice = subItem.classPrices.find(
    (cp) => cp.applyMode === "level" && cp.levelKey === levelKey
  );
  if (levelPrice && levelPrice.allowAccountantEditAmount !== undefined) {
    return Boolean(levelPrice.allowAccountantEditAmount);
  }
  return Boolean(subItem.allowAccountantEditAmount);
}

export function getSubItemAssignmentModeForScope(
  subItem: IncomeSubItem,
  levelKey: SchoolLevelKey,
  className?: string
): ItemAssignmentMode {
  const cleanClass = String(className || "").trim().toUpperCase();
  if (cleanClass) {
    const exactClassPrice = subItem.classPrices.find(
      (cp) =>
        cp.applyMode === "class" &&
        cp.className.toUpperCase() === cleanClass
    );
    if (exactClassPrice && exactClassPrice.assignmentMode !== undefined) {
      return normalizeAssignmentMode(exactClassPrice.assignmentMode);
    }
  }
  const levelPrice = subItem.classPrices.find(
    (cp) => cp.applyMode === "level" && cp.levelKey === levelKey
  );
  if (levelPrice && levelPrice.assignmentMode !== undefined) {
    return normalizeAssignmentMode(levelPrice.assignmentMode);
  }
  return normalizeAssignmentMode(subItem.assignmentMode);
}

export function calculateBundleTotalForScope(
  source: CategoryBudgetItem | undefined,
  levelKey: SchoolLevelKey,
  className?: string
): {
  total: number;
  breakdown: {
    name: string;
    amount: number;
    assignmentMode?: ItemAssignmentMode;
    allowAccountantEdit?: boolean;
  }[];
} {
  const subItems = source?.subItems || [];
  if (subItems.length === 0) {
    return { total: 0, breakdown: [] };
  }
  const breakdown = subItems.map((sub) => ({
    name: sub.name,
    amount: getSubItemPriceForScope(sub, levelKey, className),
    assignmentMode: getSubItemAssignmentModeForScope(sub, levelKey, className),
    allowAccountantEdit: getSubItemEditPermissionForScope(
      sub,
      levelKey,
      className
    ),
  }));
  const total = breakdown.reduce((sum, item) => sum + item.amount, 0);
  return { total, breakdown };
}

export function buildDefaultRules(schoolId: string): AccountingRulesConfig {
  const cleanId = normalizeSchoolKey(schoolId) || "school";
  const initialCategories: CategoryBudgetItem[] = [
    {
      id: "cat_fee",
      name: "School Fees",
      type: "income",
      budgetLimit: 0,
      assignmentMode: "mandatory",
      allowAccountantEditAmount: false,
      subItems: [],
    },
    {
      id: "cat_reg_inc",
      name: "Registration",
      type: "income",
      budgetLimit: 0,
      assignmentMode: "mandatory",
      allowAccountantEditAmount: false,
      subItems: [],
    },
    {
      id: "cat_meals_inc",
      name: "Breakfast",
      type: "income",
      budgetLimit: 0,
      assignmentMode: "accountant_assigned",
      allowAccountantEditAmount: false,
      subItems: [],
    },
    {
      id: "cat_trans_inc",
      name: "Transport",
      type: "income",
      budgetLimit: 0,
      assignmentMode: "accountant_assigned",
      allowAccountantEditAmount: true,
      subItems: [],
    },
    {
      id: "cat_uniform_inc",
      name: "Uniforms",
      type: "income",
      budgetLimit: 0,
      assignmentMode: "accountant_assigned",
      allowAccountantEditAmount: false,
      subItems: [],
    },
    {
      id: "cat_other_inc",
      name: "Other Income",
      type: "income",
      budgetLimit: 0,
      assignmentMode: "accountant_assigned",
      allowAccountantEditAmount: true,
      subItems: [],
    },
    { id: "cat_sal", name: "Staff Salaries", type: "expense", budgetLimit: 0 },
    { id: "cat_food", name: "Food & Kitchen", type: "expense", budgetLimit: 0 },
    {
      id: "cat_util",
      name: "Utilities & Maintenance",
      type: "expense",
      budgetLimit: 0,
    },
    {
      id: "cat_sup",
      name: "Supplies & Materials",
      type: "expense",
      budgetLimit: 0,
    },
  ];
  const initialStock: StockItemRecord[] = [
    {
      id: "stk_chalk",
      name: "Chalk Boxes",
      category: "Classroom Supplies",
      unit: "box",
      quantity: 0,
      reorderLevel: 10,
      unitCost: 0,
    },
    {
      id: "stk_paper",
      name: "A4 Printing Paper",
      category: "Office & Exams",
      unit: "ream",
      quantity: 0,
      reorderLevel: 5,
      unitCost: 0,
    },
  ];
  const defaultKey = makePeriodKey("2026-2027", "Term 1");
  const defaultAccounts: AccountItem[] = [
    {
      id: "acc_cash",
      name: "Cash Box",
      accountType: "cash",
      openingBalance: 0,
    },
    {
      id: "acc_bank",
      name: "School Bank Account",
      accountType: "bank",
      openingBalance: 0,
    },
    {
      id: "acc_momo",
      name: "Mobile Money",
      accountType: "mobile_money",
      openingBalance: 0,
    },
  ];
  return {
    schoolId: cleanId,
    accountingMode: "term_billing",
    currencyCode: "RWF",
    currencyLabel: "RWF",
    academicYears: ["2026-2027", "2027-2028"],
    currentAcademicYear: "2026-2027",
    terms: ["Term 1", "Term 2", "Term 3"],
    currentTerm: "Term 1",
    defaultFeeTarget: 0,
    feeRules: [],
    categories: initialCategories,
    studentMaterials: [],
    periodDataByKey: {
      [defaultKey]: {
        categories: cloneDeep(initialCategories),
        feeRules: [],
        stockItems: cloneDeep(initialStock),
        studentMaterials: [],
      },
    },
    accounts: defaultAccounts,
    budgetRules: { ...DEFAULT_BUDGET_RULES },
    stockRules: { ...DEFAULT_STOCK_RULES },
    stockItems: initialStock,
    defaultAccountantPermissions: { ...DEFAULT_ACCOUNTANT_PERMISSIONS },
    expenseApprovalThreshold: 500000,
    preventPermanentDelete: true,
    allowVariableServiceFees: true,
    allowMultiChildDiscounts: true,
    multiChildMinChildren: 2,
    defaultSiblingDiscountPercent: 10,
    allowNewLearnerFees: true,
    allowStudentAddons: true,
    allowBoardingDaySplit: true,
    allowScholarshipsExemptions: true,
    termsList: ["Term 1", "Term 2", "Term 3"],
    incomeCategories: initialCategories
      .filter((c) => c.type === "income")
      .map((c) => c.name),
    expenseCategories: initialCategories
      .filter((c) => c.type === "expense")
      .map((c) => c.name),
    defaultTermFee: 0,
    requireNoteOnAdjustment: false,
    autoGenerateReceiptCode: true,
    receiptPrefix: "RCP",
    flagDuplicateReferences: true,
    flagLargeTransactions: false,
  };
}

function normalizeCategoriesArray(rawCats: unknown): CategoryBudgetItem[] {
  if (!Array.isArray(rawCats)) return [];
  return rawCats.map((item, idx) => {
    const c = (item || {}) as Record<string, unknown>;
    const catType: CategoryBudgetItem["type"] =
      c.type === "expense" ? "expense" : "income";
    const catAssignment = normalizeAssignmentMode(c.assignmentMode);
    return {
      id: String(c.id || `cat_${idx}`),
      name: String(c.name || "").trim(),
      type: catType,
      budgetLimit: Number(c.budgetLimit ?? 0) || 0,
      assignmentMode: catType === "income" ? catAssignment : undefined,
      allowAccountantEditAmount:
        catType === "income"
          ? Boolean(c.allowAccountantEditAmount)
          : undefined,
      subItems:
        catType === "income"
          ? normalizeSubItems(c.subItems, catAssignment)
          : undefined,
    };
  });
}

function normalizeFeeRulesArray(
  rawRules: unknown,
  defaultTerm: string,
  defaultYear: string
): FeeRuleItem[] {
  if (!Array.isArray(rawRules)) return [];
  return rawRules.map((item, idx) => {
    const r = (item || {}) as Record<string, unknown>;
    const parsedLevel = isValidLevelKey(r.levelKey) ? r.levelKey : undefined;
    const legacySum =
      (Number(r.registrationFee ?? 0) || 0) +
      (Number(r.tuitionFee ?? 0) || 0) +
      (Number(r.otherFeeAmount ?? 0) || 0);
    const amount = r.amount !== undefined ? Number(r.amount) || 0 : legacySum;
    const sourceName = String(
      r.incomeSourceName || r.otherFeeName || "School Fees"
    ).trim();
    const audience: FeeAudienceType =
      r.audienceType === "new_learners" ||
      r.audienceType === "individual_opt_in"
        ? r.audienceType
        : "all_students";
    const assignmentMode: ItemAssignmentMode =
      r.assignmentMode === undefined
        ? audience === "individual_opt_in"
          ? "accountant_assigned"
          : "mandatory"
        : normalizeAssignmentMode(r.assignmentMode);
    return {
      id: String(r.id || `fee_${idx}`),
      applyMode: r.applyMode === "level" ? "level" : "class",
      levelKey: parsedLevel,
      levelLabel:
        typeof r.levelLabel === "string" && r.levelLabel.trim()
          ? r.levelLabel.trim()
          : parsedLevel
          ? getLevelTitle(parsedLevel)
          : undefined,
      className: String(r.className || "").trim(),
      term: String(r.term || defaultTerm || "Term 1").trim(),
      academicYear:
        typeof r.academicYear === "string" && r.academicYear.trim()
          ? r.academicYear.trim()
          : defaultYear,
      incomeSourceId:
        typeof r.incomeSourceId === "string" ? r.incomeSourceId : undefined,
      incomeSourceName: sourceName || "School Fees",
      subItemId: typeof r.subItemId === "string" ? r.subItemId : undefined,
      subItemName:
        typeof r.subItemName === "string" ? r.subItemName.trim() : undefined,
      assignmentMode,
      audienceType: audience,
      amount,
      allowAccountantEditAmount: Boolean(r.allowAccountantEditAmount),
      subItemsSnapshot: Array.isArray(r.subItemsSnapshot)
        ? r.subItemsSnapshot
            .map((s) => {
              const snap = (s || {}) as Record<string, unknown>;
              return {
                name: String(snap.name || "").trim(),
                amount: Number(snap.amount ?? 0) || 0,
                assignmentMode: normalizeAssignmentMode(snap.assignmentMode),
                allowAccountantEdit: Boolean(snap.allowAccountantEdit),
              };
            })
            .filter((s) => Boolean(s.name))
        : undefined,
      deadline: "",
      allowInstallments:
        r.allowInstallments === undefined ? true : Boolean(r.allowInstallments),
      maxInstallments: null,
    };
  });
}

export function normalizeAccountingRules(
  schoolId: string,
  raw: Record<string, unknown> | undefined
): AccountingRulesConfig {
  const base = buildDefaultRules(schoolId);
  if (!raw) return base;
  const currencyLabel =
    String(raw.currencyLabel || raw.currencyCode || base.currencyLabel).trim() ||
    "RWF";
  const activeYearFromRaw =
    typeof raw.currentAcademicYear === "string"
      ? raw.currentAcademicYear.trim()
      : typeof raw.academicYear === "string"
      ? raw.academicYear.trim()
      : undefined;
  const academicYears = normalizeStringList(
    raw.academicYears ?? raw.academicYearsText,
    activeYearFromRaw
  );
  const terms = normalizeTermsList(
    raw.terms ?? raw.termsText ?? raw.termsList,
    typeof raw.currentTerm === "string" ? raw.currentTerm : undefined
  );
  const currentAcademicYear =
    activeYearFromRaw || academicYears[0] || base.currentAcademicYear;
  const currentTerm =
    String(raw.currentTerm || terms[0] || "Term 1").trim() || "Term 1";
  const topCategories = Array.isArray(raw.categories)
    ? normalizeCategoriesArray(raw.categories)
    : base.categories;
  const topFeeRules = Array.isArray(raw.feeRules)
    ? normalizeFeeRulesArray(raw.feeRules, currentTerm, currentAcademicYear)
    : [];
  const topStockItems = Array.isArray(raw.stockItems)
    ? normalizeStockItems(raw.stockItems)
    : base.stockItems;
  const topMaterials = Array.isArray(raw.studentMaterials)
    ? normalizeStudentMaterials(raw.studentMaterials)
    : [];
  const periodDataByKey: Record<string, PeriodBillingData> = {};
  if (raw.periodDataByKey && typeof raw.periodDataByKey === "object") {
    Object.entries(raw.periodDataByKey as Record<string, unknown>).forEach(
      ([k, val]) => {
        if (val && typeof val === "object") {
          const entry = val as Record<string, unknown>;
          periodDataByKey[k] = {
            categories: Array.isArray(entry.categories)
              ? normalizeCategoriesArray(entry.categories)
              : cloneDeep(topCategories),
            feeRules: Array.isArray(entry.feeRules)
              ? normalizeFeeRulesArray(
                  entry.feeRules,
                  currentTerm,
                  currentAcademicYear
                )
              : [],
            stockItems: Array.isArray(entry.stockItems)
              ? normalizeStockItems(entry.stockItems)
              : cloneDeep(topStockItems),
            studentMaterials: Array.isArray(entry.studentMaterials)
              ? normalizeStudentMaterials(entry.studentMaterials)
              : cloneDeep(topMaterials),
          };
        }
      }
    );
  }
  const activeKey = makePeriodKey(currentAcademicYear, currentTerm);
  if (!periodDataByKey[activeKey]) {
    periodDataByKey[activeKey] = {
      categories: cloneDeep(topCategories),
      feeRules: cloneDeep(topFeeRules),
      stockItems: cloneDeep(topStockItems),
      studentMaterials: cloneDeep(topMaterials),
    };
  }
  const activePeriod = periodDataByKey[activeKey];
  const accounts: AccountItem[] = Array.isArray(raw.accounts)
    ? raw.accounts.map((item, idx) => {
        const a = (item || {}) as Record<string, unknown>;
        const rawType = String(a.accountType || "cash");
        const accountType: AccountItem["accountType"] =
          rawType === "bank" ||
          rawType === "mobile_money" ||
          rawType === "other"
            ? rawType
            : "cash";
        return {
          id: String(a.id || `acc_${idx}`),
          name: String(a.name || "").trim(),
          accountType,
          openingBalance: Number(a.openingBalance ?? 0) || 0,
        };
      })
    : base.accounts;
  const rawBudget = (raw.budgetRules || {}) as Record<string, unknown>;
  const visibilityMode: BudgetVisibilityMode =
    rawBudget.visibilityMode === "admin_only"
      ? "admin_only"
      : "permitted_accountants";
  const budgetRules: BudgetRulesConfig = {
    visibilityMode,
    enforceCategoryLimits:
      rawBudget.enforceCategoryLimits === undefined
        ? DEFAULT_BUDGET_RULES.enforceCategoryLimits
        : Boolean(rawBudget.enforceCategoryLimits),
    overrunMode: rawBudget.overrunMode === "block" ? "block" : "warn",
    requireOverrunApproval:
      rawBudget.requireOverrunApproval === undefined
        ? DEFAULT_BUDGET_RULES.requireOverrunApproval
        : Boolean(rawBudget.requireOverrunApproval),
    allowBudgetTransfers:
      rawBudget.allowBudgetTransfers === undefined
        ? DEFAULT_BUDGET_RULES.allowBudgetTransfers
        : Boolean(rawBudget.allowBudgetTransfers),
    alertThresholdPercent: Math.min(
      100,
      Math.max(
        1,
        Number(
          rawBudget.alertThresholdPercent ??
            DEFAULT_BUDGET_RULES.alertThresholdPercent
        ) || 80
      )
    ),
  };
  const rawStock = (raw.stockRules || {}) as Record<string, unknown>;
  const stockRules: StockRulesConfig = {
    trackStockLevels:
      rawStock.trackStockLevels === undefined
        ? DEFAULT_STOCK_RULES.trackStockLevels
        : Boolean(rawStock.trackStockLevels),
    preventNegativeStock:
      rawStock.preventNegativeStock === undefined
        ? DEFAULT_STOCK_RULES.preventNegativeStock
        : Boolean(rawStock.preventNegativeStock),
    requireAdjustmentApproval:
      rawStock.requireAdjustmentApproval === undefined
        ? DEFAULT_STOCK_RULES.requireAdjustmentApproval
        : Boolean(rawStock.requireAdjustmentApproval),
    lowStockAlertsEnabled:
      rawStock.lowStockAlertsEnabled === undefined
        ? DEFAULT_STOCK_RULES.lowStockAlertsEnabled
        : Boolean(rawStock.lowStockAlertsEnabled),
    autoDeductOnUniformOrSupplyIssue:
      rawStock.autoDeductOnUniformOrSupplyIssue === undefined
        ? DEFAULT_STOCK_RULES.autoDeductOnUniformOrSupplyIssue
        : Boolean(rawStock.autoDeductOnUniformOrSupplyIssue),
  };
  const rawPerms = (raw.defaultAccountantPermissions || {}) as Record<
    string,
    unknown
  >;
  const defaultAccountantPermissions: AccountantPermissions = {
    schoolFeesRegistration: Boolean(
      rawPerms.schoolFeesRegistration ??
        DEFAULT_ACCOUNTANT_PERMISSIONS.schoolFeesRegistration
    ),
    incomeRegistration: Boolean(
      rawPerms.incomeRegistration ??
        DEFAULT_ACCOUNTANT_PERMISSIONS.incomeRegistration
    ),
    expenseRegistration: Boolean(
      rawPerms.expenseRegistration ??
        DEFAULT_ACCOUNTANT_PERMISSIONS.expenseRegistration
    ),
    budgetManagement: Boolean(
      rawPerms.budgetManagement ?? DEFAULT_ACCOUNTANT_PERMISSIONS.budgetManagement
    ),
    stockManagement: Boolean(
      rawPerms.stockManagement ?? DEFAULT_ACCOUNTANT_PERMISSIONS.stockManagement
    ),
    salaryManagement: Boolean(
      rawPerms.salaryManagement ?? DEFAULT_ACCOUNTANT_PERMISSIONS.salaryManagement
    ),
    financialReportsAccess: Boolean(
      rawPerms.financialReportsAccess ??
        DEFAULT_ACCOUNTANT_PERMISSIONS.financialReportsAccess
    ),
    approvalPermissions: Boolean(
      rawPerms.approvalPermissions ??
        DEFAULT_ACCOUNTANT_PERMISSIONS.approvalPermissions
    ),
    cashAndBankManagement: Boolean(
      rawPerms.cashAndBankManagement ??
        DEFAULT_ACCOUNTANT_PERMISSIONS.cashAndBankManagement
    ),
  };
  const minChildrenRaw = Number(raw.multiChildMinChildren ?? 2);
  const discountPctRaw = Number(raw.defaultSiblingDiscountPercent ?? 10);
  const incomeCats = activePeriod.categories
    .filter((c) => c.type === "income")
    .map((c) => c.name);
  const expenseCats = activePeriod.categories
    .filter((c) => c.type === "expense")
    .map((c) => c.name);
  return {
    schoolId: base.schoolId,
    accountingMode:
      raw.accountingMode === "cash_only" ? "cash_only" : "term_billing",
    currencyCode: String(raw.currencyCode || currencyLabel).trim() || "RWF",
    currencyLabel,
    academicYears:
      academicYears.length > 0 ? academicYears : base.academicYears,
    currentAcademicYear,
    terms,
    currentTerm,
    defaultFeeTarget: Number(raw.defaultFeeTarget ?? 0) || 0,
    feeRules: activePeriod.feeRules,
    categories: activePeriod.categories,
    studentMaterials: activePeriod.studentMaterials || topMaterials,
    periodDataByKey,
    accounts,
    budgetRules,
    stockRules,
    stockItems: activePeriod.stockItems || topStockItems,
    defaultAccountantPermissions,
    expenseApprovalThreshold: Number(raw.expenseApprovalThreshold ?? 500000) || 0,
    preventPermanentDelete:
      raw.preventPermanentDelete === undefined
        ? true
        : Boolean(raw.preventPermanentDelete),
    allowVariableServiceFees:
      raw.allowVariableServiceFees === undefined
        ? true
        : Boolean(raw.allowVariableServiceFees),
    allowMultiChildDiscounts:
      raw.allowMultiChildDiscounts === undefined
        ? true
        : Boolean(raw.allowMultiChildDiscounts),
    multiChildMinChildren:
      Number.isFinite(minChildrenRaw) && minChildrenRaw >= 2
        ? Math.floor(minChildrenRaw)
        : 2,
    defaultSiblingDiscountPercent:
      Number.isFinite(discountPctRaw) &&
      discountPctRaw >= 0 &&
      discountPctRaw <= 100
        ? discountPctRaw
        : 10,
    allowNewLearnerFees:
      raw.allowNewLearnerFees === undefined
        ? true
        : Boolean(raw.allowNewLearnerFees),
    allowStudentAddons:
      raw.allowStudentAddons === undefined
        ? true
        : Boolean(raw.allowStudentAddons),
    allowBoardingDaySplit:
      raw.allowBoardingDaySplit === undefined
        ? true
        : Boolean(raw.allowBoardingDaySplit),
    allowScholarshipsExemptions:
      raw.allowScholarshipsExemptions === undefined
        ? true
        : Boolean(raw.allowScholarshipsExemptions),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    termsList: terms,
    incomeCategories:
      Array.isArray(raw.incomeCategories) && raw.incomeCategories.length > 0
        ? (raw.incomeCategories as string[])
        : incomeCats,
    expenseCategories:
      Array.isArray(raw.expenseCategories) && raw.expenseCategories.length > 0
        ? (raw.expenseCategories as string[])
        : expenseCats,
    defaultTermFee:
      typeof raw.defaultTermFee === "number"
        ? raw.defaultTermFee
        : Number(raw.defaultFeeTarget ?? 0) || 0,
    requireNoteOnAdjustment: Boolean(raw.requireNoteOnAdjustment),
    autoGenerateReceiptCode:
      raw.autoGenerateReceiptCode === undefined
        ? true
        : Boolean(raw.autoGenerateReceiptCode),
    receiptPrefix:
      typeof raw.receiptPrefix === "string" && raw.receiptPrefix.trim()
        ? raw.receiptPrefix.trim()
        : "RCP",
    flagDuplicateReferences:
      raw.flagDuplicateReferences === undefined
        ? true
        : Boolean(raw.flagDuplicateReferences),
    flagLargeTransactions: Boolean(raw.flagLargeTransactions),
  };
}
function syncActivePeriodIntoMap(
  prev: AccountingRulesConfig
): Record<string, PeriodBillingData> {
  const activeKey = makePeriodKey(prev.currentAcademicYear, prev.currentTerm);
  const existingMap = prev.periodDataByKey
    ? cloneDeep(prev.periodDataByKey)
    : {};
  existingMap[activeKey] = {
    categories: cloneDeep(prev.categories),
    feeRules: cloneDeep(prev.feeRules),
    stockItems: cloneDeep(prev.stockItems || []),
    studentMaterials: cloneDeep(prev.studentMaterials || []),
  };
  return existingMap;
}

interface AccountantSettingsRoomProps {
  tenantKey: string;
  rules: AccountingRulesConfig;
  lang: AccountantLang;
  onRulesSaved: (nextRules: AccountingRulesConfig) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export default function AccountantSettingsRoom({
  tenantKey,
  rules,
  lang,
  onRulesSaved,
  onNotify,
}: AccountantSettingsRoomProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const isDirtyRef = useRef<boolean>(false);

  const loadInitialRules = useCallback((): AccountingRulesConfig => {
    const propNormalized = normalizeAccountingRules(
      tenantKey,
      rules as unknown as Record<string, unknown>
    );
    if (typeof window !== "undefined") {
      try {
        const rawBackup = localStorage.getItem(getLocalRulesBackupKey(tenantKey));
        if (rawBackup) {
          const parsedBackup = JSON.parse(rawBackup) as Record<string, unknown>;
          const backupNormalized = normalizeAccountingRules(
            tenantKey,
            parsedBackup
          );
          const propTime = propNormalized.updatedAt
            ? Date.parse(propNormalized.updatedAt) || 0
            : 0;
          const backupTime = backupNormalized.updatedAt
            ? Date.parse(backupNormalized.updatedAt) || 0
            : 0;
          if (backupTime > propTime) {
            return backupNormalized;
          }
        }
      } catch {}
    }
    return propNormalized;
  }, [tenantKey, rules]);

  const [draft, setDraft] = useState<AccountingRulesConfig>(() =>
    loadInitialRules()
  );
  const [saving, setSaving] = useState<boolean>(false);
  const [deletePrompt, setDeletePrompt] = useState<DeletePromptState | null>(
    null
  );
  const [periodPrompt, setPeriodPrompt] = useState<PeriodActionPrompt | null>(
    null
  );
  const [resetWizard, setResetWizard] = useState<ResetWizardState | null>(null);
  const [resetting, setResetting] = useState<boolean>(false);
  const [copyFromKey, setCopyFromKey] = useState<string>("");
  const [schoolLevels, setSchoolLevels] = useState<
    Record<SchoolLevelKey, SchoolLevelConfigItem>
  >(DEFAULT_SCHOOL_LEVELS);
  const [schoolClasses, setSchoolClasses] = useState<SchoolClassStreamItem[]>(
    []
  );
  const [deletedClassSet, setDeletedClassSet] = useState<Set<string>>(
    () => new Set()
  );
  const [registerLevel, setRegisterLevel] = useState<SchoolLevelKey>("primary");
  const [selectedRegisterClasses, setSelectedRegisterClasses] = useState<string[]>(
    []
  );
  const [newSubLevel, setNewSubLevel] = useState<SchoolLevelKey>("primary");
  const [selectedNewSubClasses, setSelectedNewSubClasses] = useState<string[]>(
    []
  );
  const [assignSubLevel, setAssignSubLevel] = useState<SchoolLevelKey>("primary");
  const [selectedAssignSubClasses, setSelectedAssignSubClasses] = useState<
    string[]
  >([]);
  const [inspectLevel, setInspectLevel] = useState<SchoolLevelKey>("primary");
  const [inspectClassName, setInspectClassName] = useState<string>("");
  const [materialLevel, setMaterialLevel] = useState<SchoolLevelKey>("primary");
  const [selectedMaterialClasses, setSelectedMaterialClasses] = useState<
    string[]
  >([]);
  const [inspectMaterialLevel, setInspectMaterialLevel] =
    useState<SchoolLevelKey>("primary");
  const [inspectMaterialClassName, setInspectMaterialClassName] =
    useState<string>("");
  const [incomeName, setIncomeName] = useState<string>("");
  const [newSourceAssignmentMode, setNewSourceAssignmentMode] =
    useState<ItemAssignmentMode>("mandatory");
  const [newSourceAllowEdit, setNewSourceAllowEdit] = useState<boolean>(false);
  const [newSourceExactAmount, setNewSourceExactAmount] = useState<string>("");
  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [editingIncomeName, setEditingIncomeName] = useState<string>("");
  const [editingIncomeAssignmentMode, setEditingIncomeAssignmentMode] =
    useState<ItemAssignmentMode>("mandatory");
  const [editingIncomeAllowEdit, setEditingIncomeAllowEdit] =
    useState<boolean>(false);
  const [selectedSourceIdForSub, setSelectedSourceIdForSub] =
    useState<string>("");
  const [newSubItemName, setNewSubItemName] = useState<string>("");
  const [newSubItemAssignmentMode, setNewSubItemAssignmentMode] =
    useState<ItemAssignmentMode>("mandatory");
  const [newSubItemAllowEdit, setNewSubItemAllowEdit] =
    useState<boolean>(false);
  const [newSubItemAmount, setNewSubItemAmount] = useState<string>("");
  const [assignSubId, setAssignSubId] = useState<string>("");
  const [assignSubAmount, setAssignSubAmount] = useState<string>("");
  const [assignSubMode, setAssignSubMode] =
    useState<ItemAssignmentMode>("mandatory");
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRuleDraft, setEditingRuleDraft] = useState<{
    assignmentMode: ItemAssignmentMode;
    audienceType: FeeAudienceType;
    amount: string;
    allowAccountantEditAmount: boolean;
  } | null>(null);
  const [materialName, setMaterialName] = useState<string>("");
  const [materialQtyPerStudent, setMaterialQtyPerStudent] =
    useState<string>("1");
  const [materialUnit, setMaterialUnit] = useState<string>("pcs");
  const [materialAmount, setMaterialAmount] = useState<string>("");
  const [materialNotes, setMaterialNotes] = useState<string>("");
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(
    null
  );
  const [editingMaterialDraft, setEditingMaterialDraft] = useState<{
    name: string;
    quantityPerStudent: string;
    unit: string;
    amount: string;
    notes: string;
  } | null>(null);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editingAccountDraft, setEditingAccountDraft] = useState<{
    name: string;
    accountType: AccountItem["accountType"];
    openingBalance: string;
  } | null>(null);
  const [accName, setAccName] = useState<string>("");
  const [accType, setAccType] = useState<AccountItem["accountType"]>("cash");
  const [accOpening, setAccOpening] = useState<string>("0");

  const markDirtyAndSetDraft = useCallback(
    (updater: (prev: AccountingRulesConfig) => AccountingRulesConfig) => {
      isDirtyRef.current = true;
      setDraft((prev) => {
        const next = updater(prev);
        return {
          ...next,
          periodDataByKey: syncActivePeriodIntoMap(next),
        };
      });
    },
    []
  );

  const handleSelectPeriod = useCallback(
    (nextYearRaw?: string, nextTermRaw?: string) => {
      isDirtyRef.current = true;
      setDraft((prev) => {
        const nextYear = nextYearRaw ?? prev.currentAcademicYear;
        const nextTerm = nextTermRaw ?? prev.currentTerm;
        const savedMap = syncActivePeriodIntoMap(prev);
        const targetKey = makePeriodKey(nextYear, nextTerm);
        const existingPeriod = savedMap[targetKey];
        const baseDefaults = buildDefaultRules(tenantKey);
        const baseIncomeCategories = baseDefaults.categories.filter(
          (c) => c.type === "income"
        );
        const currentExpenses = prev.categories.filter(
          (c) => c.type === "expense"
        );
        const nextCategories = existingPeriod
          ? cloneDeep(existingPeriod.categories)
          : [
              ...cloneDeep(baseIncomeCategories),
              ...cloneDeep(currentExpenses),
            ];
        const nextFeeRules = existingPeriod
          ? cloneDeep(existingPeriod.feeRules)
          : [];
        const nextStockItems = existingPeriod?.stockItems
          ? cloneDeep(existingPeriod.stockItems)
          : cloneDeep(prev.stockItems || baseDefaults.stockItems);
        const nextMaterials = existingPeriod?.studentMaterials
          ? cloneDeep(existingPeriod.studentMaterials)
          : [];
        savedMap[targetKey] = {
          categories: cloneDeep(nextCategories),
          feeRules: cloneDeep(nextFeeRules),
          stockItems: cloneDeep(nextStockItems),
          studentMaterials: cloneDeep(nextMaterials),
        };
        return {
          ...prev,
          currentAcademicYear: nextYear,
          currentTerm: nextTerm,
          categories: nextCategories,
          feeRules: nextFeeRules,
          stockItems: nextStockItems,
          studentMaterials: nextMaterials,
          periodDataByKey: savedMap,
          incomeCategories: nextCategories
            .filter((c) => c.type === "income")
            .map((c) => c.name),
          expenseCategories: nextCategories
            .filter((c) => c.type === "expense")
            .map((c) => c.name),
        };
      });
    },
    [tenantKey]
  );

  const applySchoolAcademicYears = useCallback(
    (rawYears: unknown, rawActiveYear?: unknown) => {
      const activeYear =
        typeof rawActiveYear === "string" && rawActiveYear.trim()
          ? rawActiveYear.trim()
          : undefined;
      const incoming = normalizeStringList(rawYears, activeYear);
      if (incoming.length === 0 && !activeYear) return;
      setDraft((prev) => {
        const merged = normalizeStringList(
          [...incoming, ...prev.academicYears],
          activeYear || prev.currentAcademicYear
        );
        const nextCurrent =
          activeYear ||
          (merged.includes(prev.currentAcademicYear)
            ? prev.currentAcademicYear
            : merged[0] || "2026-2027");
        return {
          ...prev,
          academicYears: merged,
          currentAcademicYear: nextCurrent,
        };
      });
    },
    []
  );

  const loadSchoolStructureFromStorage = useCallback(() => {
    if (typeof window === "undefined" || !tenantKey) return;
    let deletedSet = new Set<string>();
    const rawDeleted = localStorage.getItem(`school_deleted_classes_${tenantKey}`);
    if (rawDeleted) {
      try {
        const parsed = JSON.parse(rawDeleted);
        if (Array.isArray(parsed)) {
          deletedSet = new Set(
            parsed
              .map((item) => String(item || "").trim().toLowerCase())
              .filter(Boolean)
          );
        }
      } catch {}
    }
    setDeletedClassSet(deletedSet);
    const mergedLevels: Record<SchoolLevelKey, SchoolLevelConfigItem> = {
      ...DEFAULT_SCHOOL_LEVELS,
    };
    const rawLevels = localStorage.getItem(`school_levels_v2_${tenantKey}`);
    if (rawLevels) {
      try {
        const parsedLevels = JSON.parse(rawLevels);
        (Object.keys(mergedLevels) as SchoolLevelKey[]).forEach((k) => {
          if (parsedLevels?.[k] && typeof parsedLevels[k].enabled === "boolean") {
            mergedLevels[k] = {
              ...mergedLevels[k],
              enabled: parsedLevels[k].enabled,
              language: parsedLevels[k].language,
              midtermsCount: parsedLevels[k].midtermsCount,
            };
          }
        });
      } catch {}
    }
    setSchoolLevels(mergedLevels);
    const rawClasses = localStorage.getItem(`school_classes_${tenantKey}`);
    if (rawClasses) {
      try {
        const parsedClasses = JSON.parse(rawClasses);
        if (Array.isArray(parsedClasses)) {
          const cleanClasses: SchoolClassStreamItem[] = parsedClasses
            .map((c, idx) => {
              const item = (c || {}) as Record<string, unknown>;
              const lvl: SchoolLevelKey = isValidLevelKey(item.level)
                ? item.level
                : "primary";
              const name = String(item.name || "").trim().toUpperCase();
              return {
                id: String(item.id || `cls_${idx}`),
                level: lvl,
                name,
              };
            })
            .filter(
              (c) => Boolean(c.name) && !deletedSet.has(c.name.toLowerCase())
            );
          setSchoolClasses(cleanClasses);
        }
      } catch {}
    }
    const savedActiveTerm = localStorage.getItem(`school_active_term_${tenantKey}`);
    if (savedActiveTerm && savedActiveTerm.trim()) {
      const cleanTerm = savedActiveTerm.trim();
      setDraft((prev) => {
        const nextTerms = normalizeTermsList(prev.terms, cleanTerm);
        return {
          ...prev,
          terms: nextTerms,
          termsList: nextTerms,
        };
      });
    }
    const collectedYears: string[] = [];
    let detectedActiveYear: string | undefined;
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      const lowerKey = k.toLowerCase();
      if (
        lowerKey.includes("academic") &&
        lowerKey.includes("year") &&
        (lowerKey.includes(tenantKey.toLowerCase()) ||
          !lowerKey.includes("school_"))
      ) {
        const val = localStorage.getItem(k);
        if (!val) continue;
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) {
            collectedYears.push(...normalizeStringList(parsed));
          } else if (parsed && typeof parsed === "object") {
            const extracted = extractAcademicYearsFromObject(
              parsed as Record<string, unknown>
            );
            collectedYears.push(...extracted.years);
            if (extracted.activeYear) detectedActiveYear = extracted.activeYear;
          } else if (typeof parsed === "string") {
            if (lowerKey.includes("years")) {
              collectedYears.push(...normalizeStringList(parsed));
            } else {
              detectedActiveYear = parsed.trim();
            }
          }
        } catch {
          if (lowerKey.includes("years")) {
            collectedYears.push(...normalizeStringList(val));
          } else if (val.trim()) {
            detectedActiveYear = val.trim();
          }
        }
      }
    }
    if (collectedYears.length > 0 || detectedActiveYear) {
      applySchoolAcademicYears(collectedYears, detectedActiveYear);
    }
  }, [tenantKey, applySchoolAcademicYears]);

  useEffect(() => {
    if (isDirtyRef.current) return;
    const resolved = loadInitialRules();
    setDraft(resolved);
  }, [loadInitialRules]);

  useEffect(() => {
    loadSchoolStructureFromStorage();
    if (typeof window === "undefined" || !tenantKey) return;
    const handleSettingsUpdated = () => {
      loadSchoolStructureFromStorage();
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key || e.key.endsWith(`_${tenantKey}`) || e.key.includes("year")) {
        loadSchoolStructureFromStorage();
      }
    };
    window.addEventListener("schoolSettingsUpdated", handleSettingsUpdated);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("schoolSettingsUpdated", handleSettingsUpdated);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [tenantKey, loadSchoolStructureFromStorage]);

  useEffect(() => {
    if (!tenantKey) return;
    const unsubSchoolDoc = onSnapshot(
      doc(db, "schools", tenantKey),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        if (Array.isArray(data.deletedClasses)) {
          const nextDeleted = new Set(
            data.deletedClasses
              .map((d) => String(d || "").trim().toLowerCase())
              .filter(Boolean)
          );
          setDeletedClassSet(nextDeleted);
        }
        if (data.levelsConfig && typeof data.levelsConfig === "object") {
          const rawLvls = data.levelsConfig as Record<string, unknown>;
          setSchoolLevels((prev) => {
            const next = { ...prev };
            (Object.keys(next) as SchoolLevelKey[]).forEach((k) => {
              const entry = rawLvls[k] as Record<string, unknown> | undefined;
              if (entry && typeof entry.enabled === "boolean") {
                next[k] = {
                  ...next[k],
                  enabled: entry.enabled,
                  language:
                    typeof entry.language === "string"
                      ? entry.language
                      : next[k].language,
                  midtermsCount:
                    typeof entry.midtermsCount === "string"
                      ? entry.midtermsCount
                      : next[k].midtermsCount,
                };
              }
            });
            return next;
          });
        }
        const schoolActiveTerm =
          typeof data.activeTerm === "string" ? data.activeTerm.trim() : "";
        if (schoolActiveTerm) {
          setDraft((prev) => {
            const nextTerms = normalizeTermsList(prev.terms, schoolActiveTerm);
            return {
              ...prev,
              terms: nextTerms,
              termsList: nextTerms,
            };
          });
        }
        const extractedYears = extractAcademicYearsFromObject(data);
        if (extractedYears.years.length > 0 || extractedYears.activeYear) {
          applySchoolAcademicYears(
            extractedYears.years,
            extractedYears.activeYear
          );
        }
      },
      () => {}
    );
    const unsubSchoolClasses = onSnapshot(
      collection(db, "schools", tenantKey, "classes"),
      (snap) => {
        if (snap.empty) return;
        const remoteClasses: SchoolClassStreamItem[] = snap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const lvl: SchoolLevelKey = isValidLevelKey(raw.level)
              ? raw.level
              : "primary";
            const name = String(raw.name || d.id).trim().toUpperCase();
            return {
              id: String(raw.id || d.id),
              level: lvl,
              name,
            };
          })
          .filter(
            (c) =>
              Boolean(c.name) && !deletedClassSet.has(c.name.toLowerCase())
          );
        setSchoolClasses(remoteClasses);
      },
      () => {}
    );
    return () => {
      unsubSchoolDoc();
      unsubSchoolClasses();
    };
  }, [tenantKey, deletedClassSet, applySchoolAcademicYears]);

  const activeLevels = useMemo<LevelOption[]>(() => {
    const enabled = DEFAULT_LEVEL_OPTIONS.filter(
      (opt) => schoolLevels[opt.key]?.enabled
    );
    return enabled.length > 0 ? enabled : [DEFAULT_LEVEL_OPTIONS[1]];
  }, [schoolLevels]);

  useEffect(() => {
    const fallback = activeLevels[0]?.key || "primary";
    if (!activeLevels.some((l) => l.key === registerLevel)) {
      setRegisterLevel(fallback);
    }
    if (!activeLevels.some((l) => l.key === newSubLevel)) {
      setNewSubLevel(fallback);
    }
    if (!activeLevels.some((l) => l.key === assignSubLevel)) {
      setAssignSubLevel(fallback);
    }
    if (!activeLevels.some((l) => l.key === inspectLevel)) {
      setInspectLevel(fallback);
    }
    if (!activeLevels.some((l) => l.key === materialLevel)) {
      setMaterialLevel(fallback);
    }
    if (!activeLevels.some((l) => l.key === inspectMaterialLevel)) {
      setInspectMaterialLevel(fallback);
    }
  }, [
    activeLevels,
    registerLevel,
    newSubLevel,
    assignSubLevel,
    inspectLevel,
    materialLevel,
    inspectMaterialLevel,
  ]);

  const getClassesForLevel = useCallback(
    (levelKey: SchoolLevelKey): SchoolClassStreamItem[] => {
      const filtered = schoolClasses.filter(
        (c) =>
          c.level === levelKey &&
          !deletedClassSet.has(c.name.trim().toLowerCase())
      );
      const seen = new Set<string>();
      return filtered.filter((c) => {
        const k = c.name.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    },
    [schoolClasses, deletedClassSet]
  );

  const registerLevelClasses = useMemo(
    () => getClassesForLevel(registerLevel),
    [getClassesForLevel, registerLevel]
  );
  const newSubLevelClasses = useMemo(
    () => getClassesForLevel(newSubLevel),
    [getClassesForLevel, newSubLevel]
  );
  const assignSubLevelClasses = useMemo(
    () => getClassesForLevel(assignSubLevel),
    [getClassesForLevel, assignSubLevel]
  );
  const inspectLevelClasses = useMemo(
    () => getClassesForLevel(inspectLevel),
    [getClassesForLevel, inspectLevel]
  );
  const materialLevelClasses = useMemo(
    () => getClassesForLevel(materialLevel),
    [getClassesForLevel, materialLevel]
  );
  const inspectMaterialLevelClasses = useMemo(
    () => getClassesForLevel(inspectMaterialLevel),
    [getClassesForLevel, inspectMaterialLevel]
  );

  useEffect(() => {
    setSelectedRegisterClasses([]);
  }, [registerLevel]);
  useEffect(() => {
    setSelectedNewSubClasses([]);
  }, [newSubLevel]);
  useEffect(() => {
    setSelectedAssignSubClasses([]);
  }, [assignSubLevel]);
  useEffect(() => {
    setSelectedMaterialClasses([]);
  }, [materialLevel]);

  useEffect(() => {
    if (
      inspectLevelClasses.length > 0 &&
      !inspectLevelClasses.some(
        (c) => c.name.toUpperCase() === inspectClassName.toUpperCase()
      )
    ) {
      setInspectClassName(inspectLevelClasses[0].name);
    } else if (inspectLevelClasses.length === 0) {
      setInspectClassName("");
    }
  }, [inspectLevelClasses, inspectClassName]);

  useEffect(() => {
    if (
      inspectMaterialLevelClasses.length > 0 &&
      !inspectMaterialLevelClasses.some(
        (c) => c.name.toUpperCase() === inspectMaterialClassName.toUpperCase()
      )
    ) {
      setInspectMaterialClassName(inspectMaterialLevelClasses[0].name);
    } else if (inspectMaterialLevelClasses.length === 0) {
      setInspectMaterialClassName("");
    }
  }, [inspectMaterialLevelClasses, inspectMaterialClassName]);

  const toggleClassInSelection = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    clsName: string
  ) => {
    const upper = clsName.toUpperCase();
    setList(
      list.includes(upper)
        ? list.filter((x) => x !== upper)
        : [...list, upper]
    );
  };

  const renderMultiClassPicker = (
    classesList: SchoolClassStreamItem[],
    selected: string[],
    setSelected: React.Dispatch<React.SetStateAction<string[]>>,
    levelKey: SchoolLevelKey
  ) => {
    if (classesList.length === 0) {
      return (
        <p className="text-[11px] text-slate-500 italic">
          No classes found in {getLevelTitle(levelKey)}.
        </p>
      );
    }
    const allNames = classesList.map((c) => c.name.toUpperCase());
    const allSelected =
      allNames.length > 0 && allNames.every((n) => selected.includes(n));
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">
            Select 1, 2, 3+ Classes in {getLevelTitle(levelKey)} (
            {selected.length === 0
              ? "None selected"
              : `${selected.length} selected`}
            )
          </span>
          <div className="flex items-center gap-2 text-[10px] font-black">
            <button
              type="button"
              onClick={() => setSelected(allSelected ? [] : allNames)}
              className="text-emerald-700 hover:underline cursor-pointer"
            >
              {allSelected ? "Clear All" : "Select All"}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {classesList.map((cls) => {
            const upper = cls.name.toUpperCase();
            const isChecked = selected.includes(upper);
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() =>
                  toggleClassInSelection(selected, setSelected, upper)
                }
                className={`px-2.5 py-1 rounded-md border text-[11px] font-bold transition cursor-pointer ${
                  isChecked
                    ? "bg-emerald-700 border-emerald-800 text-white"
                    : "bg-white border-slate-300 text-slate-800 hover:bg-slate-100"
                }`}
              >
                {isChecked ? "✓ " : ""}
                {cls.name}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const availableTerms = useMemo<string[]>(() => {
    return normalizeTermsList(draft.terms, draft.currentTerm);
  }, [draft.terms, draft.currentTerm]);

  const availableAcademicYears = useMemo<string[]>(() => {
    return normalizeStringList(draft.academicYears, draft.currentAcademicYear);
  }, [draft.academicYears, draft.currentAcademicYear]);

  const otherSavedPeriods = useMemo(() => {
    const currentKey = makePeriodKey(
      draft.currentAcademicYear,
      draft.currentTerm
    );
    const map = draft.periodDataByKey || {};
    const options: { key: string; label: string; rulesCount: number }[] = [];
    Object.entries(map).forEach(([k, data]) => {
      if (k === currentKey || !data) return;
      const hasCustomSubs = (data.categories || []).some(
        (c) => c.type === "income" && (c.subItems?.length || 0) > 0
      );
      const rulesCount = (data.feeRules || []).length;
      const materialsCount = (data.studentMaterials || []).length;
      if (!hasCustomSubs && rulesCount === 0 && materialsCount === 0) {
        return;
      }
      const [yrPart, tmPart] = k.split("__");
      const displayYr =
        availableAcademicYears.find((y) => y.toLowerCase() === yrPart) ||
        yrPart;
      const displayTm =
        availableTerms.find((t) => t.toLowerCase() === tmPart) || tmPart;
      options.push({
        key: k,
        label: `${displayYr} • ${displayTm}`,
        rulesCount,
      });
    });
    return options;
  }, [
    draft.periodDataByKey,
    draft.currentAcademicYear,
    draft.currentTerm,
    availableAcademicYears,
    availableTerms,
  ]);

  const previousTermCandidate = useMemo(() => {
    const idx = availableTerms.findIndex(
      (t) => t.toLowerCase() === draft.currentTerm.trim().toLowerCase()
    );
    if (idx > 0) {
      const prevTerm = availableTerms[idx - 1];
      const key = makePeriodKey(draft.currentAcademicYear, prevTerm);
      return {
        key,
        label: `${draft.currentAcademicYear} • ${prevTerm}`,
      };
    }
    if (otherSavedPeriods.length > 0) {
      return {
        key: otherSavedPeriods[0].key,
        label: otherSavedPeriods[0].label,
      };
    }
    return null;
  }, [
    availableTerms,
    draft.currentTerm,
    draft.currentAcademicYear,
    otherSavedPeriods,
  ]);

  useEffect(() => {
    if (otherSavedPeriods.length === 0) {
      setCopyFromKey("");
      return;
    }
    if (!otherSavedPeriods.some((o) => o.key === copyFromKey)) {
      setCopyFromKey(otherSavedPeriods[0].key);
    }
  }, [otherSavedPeriods, copyFromKey]);

  const incomeCategories = useMemo(
    () => draft.categories.filter((c) => c.type === "income"),
    [draft.categories]
  );
  const mandatoryIncomeCategories = useMemo(
    () =>
      incomeCategories.filter(
        (c) => normalizeAssignmentMode(c.assignmentMode) === "mandatory"
      ),
    [incomeCategories]
  );
  const accountantAssignedIncomeCategories = useMemo(
    () =>
      incomeCategories.filter(
        (c) => normalizeAssignmentMode(c.assignmentMode) === "accountant_assigned"
      ),
    [incomeCategories]
  );

  useEffect(() => {
    if (incomeCategories.length === 0) {
      setSelectedSourceIdForSub("");
      return;
    }
    if (
      !selectedSourceIdForSub ||
      !incomeCategories.some((i) => i.id === selectedSourceIdForSub)
    ) {
      setSelectedSourceIdForSub(incomeCategories[0].id);
    }
  }, [incomeCategories, selectedSourceIdForSub]);

  const activeIncomeSource = useMemo(
    () =>
      incomeCategories.find((i) => i.id === selectedSourceIdForSub) ||
      incomeCategories[0],
    [incomeCategories, selectedSourceIdForSub]
  );

  const subItemsForActiveSource = useMemo(
    () =>
      normalizeSubItems(
        activeIncomeSource?.subItems,
        normalizeAssignmentMode(activeIncomeSource?.assignmentMode)
      ),
    [activeIncomeSource]
  );

  useEffect(() => {
    if (subItemsForActiveSource.length === 0) {
      setAssignSubId("");
      return;
    }
    if (!subItemsForActiveSource.some((s) => s.id === assignSubId)) {
      setAssignSubId(subItemsForActiveSource[0].id);
    }
  }, [subItemsForActiveSource, assignSubId]);

  const chosenAssignSubItem = useMemo(
    () => subItemsForActiveSource.find((s) => s.id === assignSubId),
    [subItemsForActiveSource, assignSubId]
  );

  const handleSelectAssignSubItem = (nextSubId: string) => {
    setAssignSubId(nextSubId);
    const subObj = subItemsForActiveSource.find((s) => s.id === nextSubId);
    if (subObj) {
      const sampleClass =
        selectedAssignSubClasses[0] || assignSubLevelClasses[0]?.name;
      const preset = getSubItemPriceForScope(
        subObj,
        assignSubLevel,
        sampleClass
      );
      setAssignSubAmount(preset > 0 ? String(preset) : "");
      setAssignSubMode(
        getSubItemAssignmentModeForScope(subObj, assignSubLevel, sampleClass)
      );
    } else {
      setAssignSubAmount("");
    }
  };

  const upsertFeeRuleForClass = (
    rulesList: FeeRuleItem[],
    params: {
      clsNameUpper: string;
      levelKey: SchoolLevelKey;
      source: CategoryBudgetItem;
      subItem?: IncomeSubItem | null;
      amount: number;
      assignmentMode: ItemAssignmentMode;
      audienceType: FeeAudienceType;
      allowAccountantEditAmount: boolean;
      chosenTerm: string;
      chosenYear: string;
      stamp: number;
      idx: number;
    }
  ): FeeRuleItem[] => {
    const {
      clsNameUpper,
      levelKey,
      source,
      subItem,
      amount,
      assignmentMode,
      audienceType,
      allowAccountantEditAmount,
      chosenTerm,
      chosenYear,
      stamp,
      idx,
    } = params;
    const existingIdx = rulesList.findIndex((r) => {
      const sameClass = r.className.trim().toUpperCase() === clsNameUpper;
      const sameSource =
        (r.incomeSourceId && r.incomeSourceId === source.id) ||
        r.incomeSourceName.toLowerCase() === source.name.toLowerCase();
      if (!sameClass || !sameSource) return false;
      if (subItem) {
        return (
          r.subItemId === subItem.id ||
          (r.subItemName || "").toLowerCase() === subItem.name.toLowerCase()
        );
      }
      return !r.subItemId && !r.subItemName;
    });
    const record: FeeRuleItem = {
      id:
        existingIdx >= 0
          ? rulesList[existingIdx].id
          : `fee_${stamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      applyMode: "class",
      levelKey,
      levelLabel: getLevelTitle(levelKey),
      className: clsNameUpper,
      term: chosenTerm,
      academicYear: chosenYear,
      incomeSourceId: source.id,
      incomeSourceName: source.name,
      subItemId: subItem ? subItem.id : undefined,
      subItemName: subItem ? subItem.name : undefined,
      assignmentMode,
      audienceType,
      amount: Math.max(0, amount),
      allowAccountantEditAmount,
      deadline: "",
      allowInstallments: true,
      maxInstallments: null,
    };
    const next = [...rulesList];
    if (existingIdx >= 0) next[existingIdx] = record;
    else next.push(record);
    return next;
  };

  const openResetWizard = (target: ResetTargetKind) => {
    setResetWizard({
      target,
      academicYear:
        draft.currentAcademicYear || availableAcademicYears[0] || "2026-2027",
      term: draft.currentTerm || availableTerms[0] || "Term 1",
      step: 1,
      phraseInput: "",
    });
  };

  const executeScopedReset = async () => {
    if (!resetWizard) return;
    const cleanTenant = normalizeSchoolKey(tenantKey);
    if (!cleanTenant) {
      onNotify("Missing school identifier.", true);
      return;
    }
    const requiredPhrase =
      resetWizard.target === "history" ? "RESET HISTORY" : "RESET PAYMENTS";
    if (resetWizard.phraseInput.trim().toUpperCase() !== requiredPhrase) {
      onNotify(`Type ${requiredPhrase} to confirm.`, true);
      return;
    }
    const { target, academicYear, term } = resetWizard;
    setResetting(true);
    const runWithTimeout = async <T,>(
      promise: Promise<T>,
      ms = 20000
    ): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          promise,
          new Promise<T>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error("Firestore reset timed out.")),
              ms
            );
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };
    try {
      if (target === "history") {
        const historyCol = collection(
          db,
          "schools",
          cleanTenant,
          "financeHistory"
        );
        const deletedHistory = await runWithTimeout(
          deleteMatchingDocsInCollection(historyCol, (raw) =>
            docMatchesPeriod(raw, academicYear, term)
          )
        );
        onNotify(
          `Deleted ${deletedHistory} history record(s) for ${academicYear} • ${term}. Payments were NOT touched.`
        );
      } else {
        const paymentsCol = collection(
          db,
          "schools",
          cleanTenant,
          "feePayments"
        );
        const txCol = collection(
          db,
          "schools",
          cleanTenant,
          "financialTransactions"
        );
        let deletedPayments = 0;
        let deletedTx = 0;
        const errors: string[] = [];
        try {
          deletedPayments = await runWithTimeout(
            deleteMatchingDocsInCollection(paymentsCol, (raw) =>
              docMatchesPeriod(raw, academicYear, term)
            )
          );
        } catch (err: unknown) {
          console.error("feePayments reset error:", err);
          errors.push("feePayments");
        }
        try {
          deletedTx = await runWithTimeout(
            deleteMatchingDocsInCollection(
              txCol,
              (raw) =>
                docMatchesPeriod(raw, academicYear, term) &&
                isPaymentTransactionDoc(raw)
            )
          );
        } catch (err: unknown) {
          console.error("financialTransactions reset error:", err);
          errors.push("financialTransactions");
        }
        if (errors.length === 2) {
          throw new Error(
            "Permission denied or offline on feePayments and financialTransactions."
          );
        }
        onNotify(
          `Deleted ${deletedPayments} payment(s) and ${deletedTx} payment transaction(s) for ${academicYear} • ${term}.${
            errors.length > 0
              ? ` (Skipped ${errors.join(", ")} due to error)`
              : ""
          } History logs were NOT touched.`,
          errors.length > 0
        );
      }
      setResetWizard(null);
    } catch (err: unknown) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";
      const message =
        err instanceof Error
          ? err.message
          : "Check Firestore rules and try again.";
      console.error("Scoped reset failed:", err);
      onNotify(`Reset stopped (${code || "error"}): ${message}`, true);
    } finally {
      setResetting(false);
    }
  };

  const handleAddIncomeSource = () => {
    const cleanName = incomeName.trim();
    if (!cleanName) {
      onNotify("Please enter an item / income source name.", true);
      return;
    }
    const exactAmount =
      newSourceExactAmount.trim() === "" ? 0 : Number(newSourceExactAmount);
    if (!Number.isFinite(exactAmount) || exactAmount < 0) {
      onNotify("Please enter a valid exact amount (0 or more).", true);
      return;
    }
    const targetClasses =
      selectedRegisterClasses.length > 0
        ? registerLevelClasses.filter((c) =>
            selectedRegisterClasses.includes(c.name.toUpperCase())
          )
        : registerLevelClasses;
    const existingCat = draft.categories.find(
      (c) =>
        c.name.toLowerCase() === cleanName.toLowerCase() && c.type === "income"
    );
    const sourceId =
      existingCat?.id ||
      `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const sourceObj: CategoryBudgetItem = existingCat
      ? {
          ...existingCat,
          assignmentMode: newSourceAssignmentMode,
          allowAccountantEditAmount: newSourceAllowEdit,
        }
      : {
          id: sourceId,
          name: cleanName,
          type: "income",
          budgetLimit: exactAmount,
          assignmentMode: newSourceAssignmentMode,
          allowAccountantEditAmount: newSourceAllowEdit,
          subItems: [],
        };
    const chosenTerm = draft.currentTerm || availableTerms[0] || "Term 1";
    const chosenYear =
      draft.currentAcademicYear || availableAcademicYears[0] || "2026-2027";
    const stamp = Date.now();
    const audience: FeeAudienceType =
      newSourceAssignmentMode === "accountant_assigned"
        ? "individual_opt_in"
        : "all_students";
    markDirtyAndSetDraft((prev) => {
      const nextCats = existingCat
        ? prev.categories.map((c) => (c.id === existingCat.id ? sourceObj : c))
        : [...prev.categories, sourceObj];
      let nextRules = [...prev.feeRules];
      if (targetClasses.length > 0) {
        targetClasses.forEach((cls, idx) => {
          nextRules = upsertFeeRuleForClass(nextRules, {
            clsNameUpper: cls.name.toUpperCase(),
            levelKey: registerLevel,
            source: sourceObj,
            subItem: null,
            amount: exactAmount,
            assignmentMode: newSourceAssignmentMode,
            audienceType: audience,
            allowAccountantEditAmount: newSourceAllowEdit,
            chosenTerm,
            chosenYear,
            stamp,
            idx,
          });
        });
      }
      return {
        ...prev,
        categories: nextCats,
        feeRules: nextRules,
        incomeCategories: nextCats
          .filter((c) => c.type === "income")
          .map((c) => c.name),
      };
    });
    setInspectLevel(registerLevel);
    if (targetClasses[0]) {
      setInspectClassName(targetClasses[0].name);
    }
    setSelectedSourceIdForSub(sourceObj.id);
    setIncomeName("");
    setNewSourceExactAmount("");
    setNewSourceAllowEdit(false);
    onNotify(
      `Registered "${cleanName}" (${exactAmount.toLocaleString()} ${
        draft.currencyLabel || "RWF"
      }) for ${
        selectedRegisterClasses.length > 0
          ? selectedRegisterClasses.join(", ")
          : `all ${getLevelTitle(registerLevel)} classes`
      }.`
    );
  };

  const handleSaveEditedIncomeSource = (incId: string) => {
    const clean = editingIncomeName.trim();
    if (!clean) {
      onNotify("Name cannot be empty.", true);
      return;
    }
    const oldCat = draft.categories.find((c) => c.id === incId);
    markDirtyAndSetDraft((prev) => {
      const nextCats = prev.categories.map((c) =>
        c.id === incId
          ? {
              ...c,
              name: clean,
              assignmentMode: editingIncomeAssignmentMode,
              allowAccountantEditAmount: editingIncomeAllowEdit,
            }
          : c
      );
      return {
        ...prev,
        categories: nextCats,
        incomeCategories: nextCats
          .filter((c) => c.type === "income")
          .map((c) => c.name),
        feeRules: prev.feeRules.map((r) => {
          const matchesSource =
            r.incomeSourceId === incId ||
            (oldCat &&
              r.incomeSourceName.toLowerCase() === oldCat.name.toLowerCase());
          if (!matchesSource) return r;
          return {
            ...r,
            incomeSourceName: clean,
            assignmentMode: r.subItemId
              ? r.assignmentMode
              : editingIncomeAssignmentMode,
            allowAccountantEditAmount: r.subItemId
              ? r.allowAccountantEditAmount
              : editingIncomeAllowEdit,
          };
        }),
      };
    });
    setEditingIncomeId(null);
    setEditingIncomeName("");
    onNotify(`Updated "${clean}".`);
  };

  const handleRegisterAndAssignSubItem = () => {
    const targetSource = activeIncomeSource;
    if (!targetSource) {
      onNotify("Register or select a parent item first.", true);
      return;
    }
    const cleanSubName = newSubItemName.trim();
    if (!cleanSubName) {
      onNotify("Enter a sub-item name.", true);
      return;
    }
    const exactSubAmount =
      newSubItemAmount.trim() === "" ? 0 : Number(newSubItemAmount);
    if (!Number.isFinite(exactSubAmount) || exactSubAmount < 0) {
      onNotify("Enter a valid exact amount for the sub-item.", true);
      return;
    }
    const chosenTerm = draft.currentTerm || availableTerms[0] || "Term 1";
    const chosenYear =
      draft.currentAcademicYear || availableAcademicYears[0] || "2026-2027";
    const stamp = Date.now();
    const lvlLabel = getLevelTitle(newSubLevel);
    const targetClasses =
      selectedNewSubClasses.length > 0
        ? newSubLevelClasses.filter((c) =>
            selectedNewSubClasses.includes(c.name.toUpperCase())
          )
        : newSubLevelClasses;
    const existingSubs = normalizeSubItems(
      targetSource.subItems,
      normalizeAssignmentMode(targetSource.assignmentMode)
    );
    const foundExisting = existingSubs.find(
      (s) => s.name.toLowerCase() === cleanSubName.toLowerCase()
    );
    const subId =
      foundExisting?.id ||
      `sub_${stamp}_${Math.random().toString(36).slice(2, 6)}`;
    const newClassPrices: IncomeSubItemPrice[] =
      targetClasses.length > 0
        ? targetClasses.map((cls, i) => ({
            id: `cp_${stamp}_${i}_${Math.random().toString(36).slice(2, 5)}`,
            applyMode: "class",
            levelKey: newSubLevel,
            levelLabel: lvlLabel,
            className: cls.name.toUpperCase(),
            amount: exactSubAmount,
            assignmentMode: newSubItemAssignmentMode,
            allowAccountantEditAmount: newSubItemAllowEdit,
          }))
        : [
            {
              id: `cp_${stamp}_lvl`,
              applyMode: "level",
              levelKey: newSubLevel,
              levelLabel: lvlLabel,
              className: "",
              amount: exactSubAmount,
              assignmentMode: newSubItemAssignmentMode,
              allowAccountantEditAmount: newSubItemAllowEdit,
            },
          ];
    const updatedSubObj: IncomeSubItem = {
      id: subId,
      name: foundExisting?.name || cleanSubName,
      defaultAmount: exactSubAmount,
      assignmentMode: newSubItemAssignmentMode,
      allowAccountantEditAmount: newSubItemAllowEdit,
      classPrices: [
        ...(foundExisting?.classPrices || []).filter(
          (cp) =>
            !(
              cp.levelKey === newSubLevel &&
              (targetClasses.length === 0 ||
                targetClasses.some(
                  (c) => c.name.toUpperCase() === cp.className.toUpperCase()
                ))
            )
        ),
        ...newClassPrices,
      ],
    };
    const aud: FeeAudienceType =
      newSubItemAssignmentMode === "accountant_assigned"
        ? "individual_opt_in"
        : "all_students";
    markDirtyAndSetDraft((prev) => {
      const nextCats = prev.categories.map((cat) => {
        if (cat.id !== targetSource.id) return cat;
        const currSubs = normalizeSubItems(
          cat.subItems,
          normalizeAssignmentMode(cat.assignmentMode)
        );
        const nextSubs = foundExisting
          ? currSubs.map((s) => (s.id === subId ? updatedSubObj : s))
          : [...currSubs, updatedSubObj];
        return { ...cat, subItems: nextSubs };
      });
      let nextRules = [...prev.feeRules];
      if (targetClasses.length > 0) {
        targetClasses.forEach((cls, idx) => {
          nextRules = upsertFeeRuleForClass(nextRules, {
            clsNameUpper: cls.name.toUpperCase(),
            levelKey: newSubLevel,
            source: targetSource,
            subItem: updatedSubObj,
            amount: exactSubAmount,
            assignmentMode: newSubItemAssignmentMode,
            audienceType: aud,
            allowAccountantEditAmount: newSubItemAllowEdit,
            chosenTerm,
            chosenYear,
            stamp,
            idx,
          });
        });
      }
      return {
        ...prev,
        categories: nextCats,
        feeRules: nextRules,
      };
    });
    setInspectLevel(newSubLevel);
    if (targetClasses[0]) {
      setInspectClassName(targetClasses[0].name);
    }
    setAssignSubId(subId);
    setNewSubItemName("");
    setNewSubItemAmount("");
    setNewSubItemAllowEdit(false);
    onNotify(
      `Registered & assigned "${cleanSubName}" (${exactSubAmount.toLocaleString()} ${
        draft.currencyLabel || "RWF"
      }) to ${
        selectedNewSubClasses.length > 0
          ? selectedNewSubClasses.join(", ")
          : `all ${lvlLabel} classes`
      }.`
    );
  };

  const handleAssignExistingSubItem = () => {
    const targetSource = activeIncomeSource;
    if (!targetSource || !chosenAssignSubItem) {
      onNotify("Select an item and sub-item to assign.", true);
      return;
    }
    const amt = assignSubAmount.trim() === "" ? 0 : Number(assignSubAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      onNotify("Enter a valid amount (0 or more).", true);
      return;
    }
    const chosenTerm = draft.currentTerm || availableTerms[0] || "Term 1";
    const chosenYear =
      draft.currentAcademicYear || availableAcademicYears[0] || "2026-2027";
    const stamp = Date.now();
    const lvlLabel = getLevelTitle(assignSubLevel);
    const targetClasses =
      selectedAssignSubClasses.length > 0
        ? assignSubLevelClasses.filter((c) =>
            selectedAssignSubClasses.includes(c.name.toUpperCase())
          )
        : assignSubLevelClasses;
    const aud: FeeAudienceType =
      assignSubMode === "accountant_assigned"
        ? "individual_opt_in"
        : "all_students";
    markDirtyAndSetDraft((prev) => {
      const nextCats = prev.categories.map((cat) => {
        if (cat.id !== targetSource.id) return cat;
        const currSubs = normalizeSubItems(
          cat.subItems,
          normalizeAssignmentMode(cat.assignmentMode)
        );
        return {
          ...cat,
          subItems: currSubs.map((s) => {
            if (s.id !== chosenAssignSubItem.id) return s;
            const filteredPrices = s.classPrices.filter(
              (cp) =>
                !(
                  cp.levelKey === assignSubLevel &&
                  (targetClasses.length === 0 ||
                    targetClasses.some(
                      (c) => c.name.toUpperCase() === cp.className.toUpperCase()
                    ))
                )
            );
            const addedPrices: IncomeSubItemPrice[] =
              targetClasses.length > 0
                ? targetClasses.map((cls, i) => ({
                    id: `cp_${stamp}_${i}_${Math.random()
                      .toString(36)
                      .slice(2, 5)}`,
                    applyMode: "class",
                    levelKey: assignSubLevel,
                    levelLabel: lvlLabel,
                    className: cls.name.toUpperCase(),
                    amount: amt,
                    assignmentMode: assignSubMode,
                    allowAccountantEditAmount: Boolean(
                      s.allowAccountantEditAmount
                    ),
                  }))
                : [
                    {
                      id: `cp_${stamp}_lvl`,
                      applyMode: "level",
                      levelKey: assignSubLevel,
                      levelLabel: lvlLabel,
                      className: "",
                      amount: amt,
                      assignmentMode: assignSubMode,
                      allowAccountantEditAmount: Boolean(
                        s.allowAccountantEditAmount
                      ),
                    },
                  ];
            return {
              ...s,
              defaultAmount: amt,
              assignmentMode: assignSubMode,
              classPrices: [...filteredPrices, ...addedPrices],
            };
          }),
        };
      });
      let nextRules = [...prev.feeRules];
      if (targetClasses.length > 0) {
        targetClasses.forEach((cls, idx) => {
          nextRules = upsertFeeRuleForClass(nextRules, {
            clsNameUpper: cls.name.toUpperCase(),
            levelKey: assignSubLevel,
            source: targetSource,
            subItem: chosenAssignSubItem,
            amount: amt,
            assignmentMode: assignSubMode,
            audienceType: aud,
            allowAccountantEditAmount: Boolean(
              chosenAssignSubItem.allowAccountantEditAmount
            ),
            chosenTerm,
            chosenYear,
            stamp,
            idx,
          });
        });
      }
      return {
        ...prev,
        categories: nextCats,
        feeRules: nextRules,
      };
    });
    setInspectLevel(assignSubLevel);
    if (targetClasses[0]) {
      setInspectClassName(targetClasses[0].name);
    }
    onNotify(
      `Assigned "${chosenAssignSubItem.name}" (${amt.toLocaleString()} ${
        draft.currencyLabel || "RWF"
      }) to ${
        selectedAssignSubClasses.length > 0
          ? selectedAssignSubClasses.join(", ")
          : `all ${lvlLabel} classes`
      }.`
    );
  };

  const handleSaveEditedRule = (ruleId: string) => {
    if (!editingRuleDraft) return;
    const numeric = Number(editingRuleDraft.amount);
    if (!Number.isFinite(numeric) || numeric < 0) {
      onNotify("Amount cannot be negative.", true);
      return;
    }
    markDirtyAndSetDraft((prev) => ({
      ...prev,
      feeRules: prev.feeRules.map((r) =>
        r.id === ruleId
          ? {
              ...r,
              assignmentMode: editingRuleDraft.assignmentMode,
              audienceType: editingRuleDraft.audienceType,
              amount: numeric,
              allowAccountantEditAmount:
                editingRuleDraft.allowAccountantEditAmount,
            }
          : r
      ),
    }));
    setEditingRuleId(null);
    setEditingRuleDraft(null);
    onNotify("Updated class item & cost.");
  };

  const handleAddStudentMaterial = () => {
    const cleanName = materialName.trim();
    if (!cleanName) {
      onNotify("Please enter the material name.", true);
      return;
    }
    const amt = materialAmount.trim() === "" ? 0 : Number(materialAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      onNotify("Please enter a valid amount (0 or more).", true);
      return;
    }
    const qty = Math.max(1, Math.floor(Number(materialQtyPerStudent) || 1));
    const lvlLabel = getLevelTitle(materialLevel);
    const chosenClasses =
      selectedMaterialClasses.length > 0
        ? selectedMaterialClasses
        : materialLevelClasses.map((c) => c.name.toUpperCase());
    const newMat: StudentMaterialRequirement = {
      id: `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      quantityPerStudent: qty,
      unit: materialUnit.trim() || "pcs",
      amount: amt,
      levelKey: materialLevel,
      levelLabel: lvlLabel,
      classNames: chosenClasses,
      notes: materialNotes.trim(),
    };
    markDirtyAndSetDraft((prev) => ({
      ...prev,
      studentMaterials: [...(prev.studentMaterials || []), newMat],
    }));
    setInspectMaterialLevel(materialLevel);
    if (chosenClasses[0]) {
      setInspectMaterialClassName(chosenClasses[0]);
    }
    setMaterialName("");
    setMaterialQtyPerStudent("1");
    setMaterialAmount("");
    setMaterialNotes("");
    onNotify(
      `Added "${cleanName}" (${amt.toLocaleString()} ${
        draft.currencyLabel || "RWF"
      }) for ${
        selectedMaterialClasses.length > 0
          ? selectedMaterialClasses.join(", ")
          : `all ${lvlLabel} classes`
      }.`
    );
  };

  const handleSaveEditedMaterial = (matId: string) => {
    if (!editingMaterialDraft) return;
    const cleanName = editingMaterialDraft.name.trim();
    if (!cleanName) {
      onNotify("Material name cannot be empty.", true);
      return;
    }
    const amt =
      editingMaterialDraft.amount.trim() === ""
        ? 0
        : Number(editingMaterialDraft.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      onNotify("Amount cannot be negative.", true);
      return;
    }
    const qty = Math.max(
      1,
      Math.floor(Number(editingMaterialDraft.quantityPerStudent) || 1)
    );
    markDirtyAndSetDraft((prev) => ({
      ...prev,
      studentMaterials: (prev.studentMaterials || []).map((m) =>
        m.id === matId
          ? {
              ...m,
              name: cleanName,
              quantityPerStudent: qty,
              unit: editingMaterialDraft.unit.trim() || "pcs",
              amount: amt,
              notes: editingMaterialDraft.notes.trim(),
            }
          : m
      ),
    }));
    setEditingMaterialId(null);
    setEditingMaterialDraft(null);
    onNotify(`Updated material "${cleanName}".`);
  };

  const handleAddAccount = () => {
    const cleanName = accName.trim();
    if (!cleanName) {
      onNotify("Please enter an account name.", true);
      return;
    }
    const opening = Number(accOpening) || 0;
    const newAcc: AccountItem = {
      id: `acc_${Date.now()}`,
      name: cleanName,
      accountType: accType,
      openingBalance: opening,
    };
    markDirtyAndSetDraft((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
    }));
    setAccName("");
    setAccOpening("0");
    onNotify(`Added account "${cleanName}".`);
  };

  const handleSaveEditedAccount = (accId: string) => {
    if (!editingAccountDraft) return;
    const cleanName = editingAccountDraft.name.trim();
    if (!cleanName) {
      onNotify("Account name cannot be empty.", true);
      return;
    }
    const opening = Number(editingAccountDraft.openingBalance) || 0;
    markDirtyAndSetDraft((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accId
          ? {
              ...a,
              name: cleanName,
              accountType: editingAccountDraft.accountType,
              openingBalance: opening,
            }
          : a
      ),
    }));
    setEditingAccountId(null);
    setEditingAccountDraft(null);
    onNotify(`Updated account "${cleanName}".`);
  };

  const confirmDeleteAction = () => {
    if (!deletePrompt) return;
    const { targetType, id, parentId } = deletePrompt;
    if (targetType === "feeRule") {
      markDirtyAndSetDraft((prev) => ({
        ...prev,
        feeRules: prev.feeRules.filter((r) => r.id !== id),
      }));
      onNotify("Deleted assigned item from class.");
    } else if (targetType === "subItem" && parentId) {
      markDirtyAndSetDraft((prev) => ({
        ...prev,
        categories: prev.categories.map((cat) =>
          cat.id === parentId
            ? {
                ...cat,
                subItems: (cat.subItems || []).filter((s) => s.id !== id),
              }
            : cat
        ),
        feeRules: prev.feeRules.filter((r) => r.subItemId !== id),
      }));
      onNotify("Deleted sub-item.");
    } else if (targetType === "income") {
      const target = draft.categories.find((c) => c.id === id);
      markDirtyAndSetDraft((prev) => {
        const nextCats = prev.categories.filter((c) => c.id !== id);
        return {
          ...prev,
          categories: nextCats,
          incomeCategories: nextCats
            .filter((c) => c.type === "income")
            .map((c) => c.name),
          feeRules: prev.feeRules.filter(
            (r) =>
              !(
                r.incomeSourceId === id ||
                (target &&
                  r.incomeSourceName.toLowerCase() === target.name.toLowerCase())
              )
          ),
        };
      });
      onNotify("Deleted item.");
    } else if (targetType === "studentMaterial") {
      markDirtyAndSetDraft((prev) => ({
        ...prev,
        studentMaterials: (prev.studentMaterials || []).filter(
          (m) => m.id !== id
        ),
      }));
      onNotify("Deleted student material.");
    } else if (targetType === "account") {
      markDirtyAndSetDraft((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));
      onNotify("Deleted account.");
    }
    setDeletePrompt(null);
  };

  const openClearCurrentTermPrompt = () => {
    const subItemsCount = draft.categories.reduce(
      (sum, c) => sum + (c.type === "income" ? c.subItems?.length || 0 : 0),
      0
    );
    setPeriodPrompt({
      kind: "clearCurrentTerm",
      year: draft.currentAcademicYear,
      term: draft.currentTerm,
      feeRulesCount: draft.feeRules.length,
      materialsCount: (draft.studentMaterials || []).length,
      subItemsCount,
    });
  };

  const openCopyPreviousTermPrompt = () => {
    if (!previousTermCandidate) {
      onNotify("No previous term data found to copy.", true);
      return;
    }
    const sourcePeriod = draft.periodDataByKey?.[previousTermCandidate.key];
    const feeRulesCount = (sourcePeriod?.feeRules || []).length;
    const materialsCount = (sourcePeriod?.studentMaterials || []).length;
    const subItemsCount = (sourcePeriod?.categories || []).reduce(
      (sum, c) => sum + (c.type === "income" ? c.subItems?.length || 0 : 0),
      0
    );
    setPeriodPrompt({
      kind: "copyPreviousTerm",
      targetYear: draft.currentAcademicYear,
      targetTerm: draft.currentTerm,
      sourceKey: previousTermCandidate.key,
      sourceLabel: previousTermCandidate.label,
      feeRulesCount,
      materialsCount,
      subItemsCount,
    });
  };

  const confirmPeriodAction = () => {
    if (!periodPrompt) return;
    if (periodPrompt.kind === "clearCurrentTerm") {
      markDirtyAndSetDraft((prev) => ({
        ...prev,
        feeRules: [],
        studentMaterials: [],
        categories: prev.categories.map((c) =>
          c.type === "income" ? { ...c, subItems: [] } : c
        ),
      }));
      onNotify(
        `Cleared in draft for ${periodPrompt.year} • ${periodPrompt.term}. Click Save Settings to save permanently.`
      );
    } else if (periodPrompt.kind === "copyPreviousTerm") {
      const sourcePeriod = draft.periodDataByKey?.[periodPrompt.sourceKey];
      if (!sourcePeriod) {
        onNotify("Source term data is no longer available.", true);
        setPeriodPrompt(null);
        return;
      }
      markDirtyAndSetDraft((prev) => {
        const currentExpenses = prev.categories.filter(
          (c) => c.type === "expense"
        );
        const copiedIncomes = cloneDeep(
          (sourcePeriod.categories || []).filter((c) => c.type === "income")
        );
        const copiedRules = cloneDeep(sourcePeriod.feeRules || []).map(
          (r, idx) => ({
            ...r,
            id: `fee_${Date.now()}_${idx}_${Math.random()
              .toString(36)
              .slice(2, 5)}`,
            term: prev.currentTerm,
            academicYear: prev.currentAcademicYear,
            deadline: "",
          })
        );
        const copiedMaterials = cloneDeep(
          sourcePeriod.studentMaterials || []
        ).map((m, idx) => ({
          ...m,
          id: `mat_${Date.now()}_${idx}_${Math.random()
            .toString(36)
            .slice(2, 5)}`,
        }));
        return {
          ...prev,
          categories: [...copiedIncomes, ...cloneDeep(currentExpenses)],
          feeRules: copiedRules,
          studentMaterials: copiedMaterials,
          incomeCategories: copiedIncomes.map((c) => c.name),
        };
      });
      onNotify(
        `Copied in draft from ${periodPrompt.sourceLabel} into ${periodPrompt.targetYear} • ${periodPrompt.targetTerm}. Click Save Settings to save permanently.`
      );
    }
    setPeriodPrompt(null);
  };

  const executeSave = useCallback(async () => {
    const cleanKey = normalizeSchoolKey(tenantKey);
    if (!cleanKey) {
      onNotify("Missing school identifier.", true);
      return;
    }
    const parsedYears = normalizeStringList(
      draft.academicYears,
      draft.currentAcademicYear
    );
    const parsedTerms = normalizeTermsList(draft.terms, draft.currentTerm);
    const cleanCurrency =
      draft.currencyLabel.trim() || draft.currencyCode.trim() || "RWF";
    const activeYear =
      draft.currentAcademicYear.trim() || parsedYears[0] || "2026-2027";
    const activeTerm = parsedTerms.includes(draft.currentTerm)
      ? draft.currentTerm
      : parsedTerms[0] || "Term 1";
    const activePeriodKey = makePeriodKey(activeYear, activeTerm);

    const sanitizeRulesList = (list: FeeRuleItem[]): FeeRuleItem[] =>
      list.map((r) => {
        const cleaned: FeeRuleItem = {
          id: String(r.id || `fee_${Date.now()}`),
          applyMode: r.applyMode === "level" ? "level" : "class",
          className: String(r.className || "").trim(),
          term: String(r.term || activeTerm).trim(),
          academicYear: String(r.academicYear || activeYear).trim(),
          incomeSourceName: String(r.incomeSourceName || "School Fees").trim(),
          assignmentMode: normalizeAssignmentMode(r.assignmentMode),
          audienceType: r.audienceType || "all_students",
          amount: Math.max(0, Number(r.amount) || 0),
          allowAccountantEditAmount: Boolean(r.allowAccountantEditAmount),
          deadline: "",
          allowInstallments: Boolean(r.allowInstallments),
          maxInstallments: null,
        };
        if (r.levelKey) cleaned.levelKey = r.levelKey;
        if (r.levelLabel) cleaned.levelLabel = String(r.levelLabel).trim();
        if (r.incomeSourceId) cleaned.incomeSourceId = String(r.incomeSourceId);
        if (r.subItemId) cleaned.subItemId = String(r.subItemId);
        if (r.subItemName) cleaned.subItemName = String(r.subItemName).trim();
        if (Array.isArray(r.subItemsSnapshot) && r.subItemsSnapshot.length > 0) {
          cleaned.subItemsSnapshot = r.subItemsSnapshot.map((s) => ({
            name: String(s.name || "").trim(),
            amount: Math.max(0, Number(s.amount) || 0),
            assignmentMode: normalizeAssignmentMode(s.assignmentMode),
            allowAccountantEdit: Boolean(s.allowAccountantEdit),
          }));
        }
        return cleaned;
      });

    const sanitizeCatsList = (list: CategoryBudgetItem[]): CategoryBudgetItem[] =>
      list.map((c) => {
        const cleaned: CategoryBudgetItem = {
          id: String(c.id || `cat_${Date.now()}`),
          name: String(c.name || "").trim(),
          type: c.type === "expense" ? "expense" : "income",
          budgetLimit: Math.max(0, Number(c.budgetLimit) || 0),
        };
        if (cleaned.type === "income") {
          const catMode = normalizeAssignmentMode(c.assignmentMode);
          cleaned.assignmentMode = catMode;
          cleaned.allowAccountantEditAmount = Boolean(
            c.allowAccountantEditAmount
          );
          cleaned.subItems = normalizeSubItems(c.subItems, catMode).map(
            (s) => ({
              id: s.id,
              name: s.name,
              defaultAmount: Math.max(0, Number(s.defaultAmount) || 0),
              assignmentMode: normalizeAssignmentMode(s.assignmentMode),
              allowAccountantEditAmount: Boolean(s.allowAccountantEditAmount),
              classPrices: (s.classPrices || []).map((cp) => ({
                id: cp.id,
                applyMode: cp.applyMode === "class" ? "class" : "level",
                levelKey: cp.levelKey,
                levelLabel: cp.levelLabel || getLevelTitle(cp.levelKey),
                className: String(cp.className || "").trim().toUpperCase(),
                amount: Math.max(0, Number(cp.amount) || 0),
                assignmentMode: normalizeAssignmentMode(cp.assignmentMode),
                allowAccountantEditAmount: Boolean(
                  cp.allowAccountantEditAmount
                ),
              })),
            })
          );
        }
        return cleaned;
      });

    const sanitizeStockList = (list: StockItemRecord[]): StockItemRecord[] =>
      normalizeStockItems(list).map((s) => ({
        ...s,
        quantity: Math.max(0, Number(s.quantity) || 0),
        reorderLevel: Math.max(0, Number(s.reorderLevel) || 0),
        unitCost: Math.max(0, Number(s.unitCost) || 0),
        updatedAt: s.updatedAt || new Date().toISOString(),
      }));

    const sanitizeMaterialsList = (
      list: StudentMaterialRequirement[]
    ): StudentMaterialRequirement[] => normalizeStudentMaterials(list);

    const mergedPeriodMap: Record<string, PeriodBillingData> = {};
    const existingMap = draft.periodDataByKey || {};
    Object.entries(existingMap).forEach(([k, val]) => {
      if (val) {
        mergedPeriodMap[k] = {
          categories: sanitizeCatsList(val.categories || []),
          feeRules: sanitizeRulesList(val.feeRules || []),
          stockItems: sanitizeStockList(val.stockItems || []),
          studentMaterials: sanitizeMaterialsList(val.studentMaterials || []),
        };
      }
    });

    const currentSanitizedCats = sanitizeCatsList(draft.categories);
    const currentSanitizedRules = sanitizeRulesList(draft.feeRules);
    const currentSanitizedStock = sanitizeStockList(draft.stockItems || []);
    const currentSanitizedMaterials = sanitizeMaterialsList(
      draft.studentMaterials || []
    );

    mergedPeriodMap[activePeriodKey] = {
      categories: currentSanitizedCats,
      feeRules: currentSanitizedRules,
      stockItems: currentSanitizedStock,
      studentMaterials: currentSanitizedMaterials,
    };

    const sanitizedAccounts: AccountItem[] = draft.accounts.map((a) => ({
      id: String(a.id || `acc_${Date.now()}`),
      name: String(a.name || "").trim(),
      accountType: a.accountType || "cash",
      openingBalance: Number(a.openingBalance) || 0,
    }));

    const incomeCats = currentSanitizedCats
      .filter((c) => c.type === "income")
      .map((c) => c.name);
    const expenseCats = currentSanitizedCats
      .filter((c) => c.type === "expense")
      .map((c) => c.name);

    const normalizedToSave: AccountingRulesConfig = stripUndefinedDeep({
      ...draft,
      schoolId: cleanKey,
      accountingMode: "term_billing",
      currencyCode: cleanCurrency,
      currencyLabel: cleanCurrency,
      academicYears:
        parsedYears.length > 0 ? parsedYears : ["2026-2027", "2027-2028"],
      currentAcademicYear: activeYear,
      terms: parsedTerms,
      currentTerm: activeTerm,
      defaultFeeTarget: Number(draft.defaultFeeTarget) || 0,
      feeRules: currentSanitizedRules,
      categories: currentSanitizedCats,
      studentMaterials: currentSanitizedMaterials,
      stockItems: currentSanitizedStock,
      budgetRules: {
        ...DEFAULT_BUDGET_RULES,
        ...draft.budgetRules,
        visibilityMode:
          draft.budgetRules?.visibilityMode === "admin_only"
            ? "admin_only"
            : "permitted_accountants",
        alertThresholdPercent: Math.min(
          100,
          Math.max(
            1,
            Number(
              draft.budgetRules?.alertThresholdPercent ??
                DEFAULT_BUDGET_RULES.alertThresholdPercent
            ) || 80
          )
        ),
      },
      stockRules: {
        ...DEFAULT_STOCK_RULES,
        ...draft.stockRules,
      },
      defaultAccountantPermissions: {
        ...DEFAULT_ACCOUNTANT_PERMISSIONS,
        ...(draft.defaultAccountantPermissions || {}),
      },
      periodDataByKey: mergedPeriodMap,
      accounts: sanitizedAccounts,
      expenseApprovalThreshold: Number(draft.expenseApprovalThreshold) || 0,
      multiChildMinChildren: Math.max(
        2,
        Math.floor(Number(draft.multiChildMinChildren) || 2)
      ),
      defaultSiblingDiscountPercent: Math.min(
        100,
        Math.max(0, Number(draft.defaultSiblingDiscountPercent) || 0)
      ),
      termsList: parsedTerms,
      incomeCategories: incomeCats,
      expenseCategories: expenseCats,
      defaultTermFee:
        typeof draft.defaultTermFee === "number"
          ? draft.defaultTermFee
          : Number(draft.defaultFeeTarget) || 0,
      requireNoteOnAdjustment: Boolean(draft.requireNoteOnAdjustment),
      autoGenerateReceiptCode:
        draft.autoGenerateReceiptCode === undefined
          ? true
          : Boolean(draft.autoGenerateReceiptCode),
      receiptPrefix:
        typeof draft.receiptPrefix === "string" && draft.receiptPrefix.trim()
          ? draft.receiptPrefix.trim()
          : "RCP",
      flagDuplicateReferences:
        draft.flagDuplicateReferences === undefined
          ? true
          : Boolean(draft.flagDuplicateReferences),
      flagLargeTransactions: Boolean(draft.flagLargeTransactions),
      updatedAt: new Date().toISOString(),
    });

    setSaving(true);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(
          getLocalRulesBackupKey(cleanKey),
          JSON.stringify(normalizedToSave)
        );
      }
      const firestorePayload = stripUndefinedDeep({
        ...normalizedToSave,
        academicYearsText: normalizedToSave.academicYears.join(", "),
        termsText: normalizedToSave.terms.join(", "),
      });
      await setDoc(doc(db, "accounting_settings", cleanKey), firestorePayload, {
        merge: true,
      });
      isDirtyRef.current = false;
      onRulesSaved(normalizedToSave);
      setDraft(normalizedToSave);
      onNotify(`Saved settings for ${activeYear} • ${activeTerm}.`);
    } catch (err: unknown) {
      console.error("Failed saving accounting_settings:", err);
      isDirtyRef.current = false;
      onRulesSaved(normalizedToSave);
      setDraft(normalizedToSave);
      onNotify(
        "Saved locally; check Firestore permissions for cloud sync.",
        true
      );
    } finally {
      setSaving(false);
    }
  }, [tenantKey, draft, onRulesSaved, onNotify]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSave();
  };

  const handleCopyFromPeriod = () => {
    if (!copyFromKey || !draft.periodDataByKey?.[copyFromKey]) return;
    const sourcePeriod = draft.periodDataByKey[copyFromKey];
    const sourceOption = otherSavedPeriods.find((o) => o.key === copyFromKey);
    markDirtyAndSetDraft((prev) => {
      const currentExpenses = prev.categories.filter(
        (c) => c.type === "expense"
      );
      const copiedIncomes = cloneDeep(
        sourcePeriod.categories.filter((c) => c.type === "income")
      );
      const copiedRules = cloneDeep(sourcePeriod.feeRules || []).map(
        (r, idx) => ({
          ...r,
          id: `fee_${Date.now()}_${idx}`,
          term: prev.currentTerm,
          academicYear: prev.currentAcademicYear,
          deadline: "",
        })
      );
      const copiedStock = sourcePeriod.stockItems
        ? cloneDeep(sourcePeriod.stockItems)
        : prev.stockItems;
      const copiedMaterials = sourcePeriod.studentMaterials
        ? cloneDeep(sourcePeriod.studentMaterials)
        : prev.studentMaterials || [];
      return {
        ...prev,
        categories: [...copiedIncomes, ...cloneDeep(currentExpenses)],
        feeRules: copiedRules,
        stockItems: copiedStock,
        studentMaterials: copiedMaterials,
        incomeCategories: copiedIncomes.map((c) => c.name),
      };
    });
    onNotify(
      `Copied data from ${sourceOption?.label || copyFromKey}. Click Save to persist.`
    );
  };

  const activeLevelRulesByClass = useMemo(() => {
    const classNamesInLvl = inspectLevelClasses.map((c) => c.name.toUpperCase());
    const extraClassesFromRules = Array.from(
      new Set(
        draft.feeRules
          .filter((r) => {
            if (r.levelKey) return r.levelKey === inspectLevel;
            return classNamesInLvl.includes(r.className.trim().toUpperCase());
          })
          .map((r) => r.className.trim().toUpperCase())
          .filter(Boolean)
      )
    );
    const allClassNames = Array.from(
      new Set([...classNamesInLvl, ...extraClassesFromRules])
    );
    return allClassNames.map((clsName) => {
      const rulesForCls = draft.feeRules.filter(
        (r) => r.className.trim().toUpperCase() === clsName
      );
      const totalCost = rulesForCls.reduce(
        (sum, r) => sum + (Number(r.amount) || 0),
        0
      );
      return {
        className: clsName,
        rules: rulesForCls,
        totalCost,
      };
    });
  }, [inspectLevelClasses, draft.feeRules, inspectLevel]);

  const currentInspectedClassData = useMemo(() => {
    if (activeLevelRulesByClass.length === 0) return null;
    return (
      activeLevelRulesByClass.find(
        (c) => c.className.toUpperCase() === inspectClassName.toUpperCase()
      ) || activeLevelRulesByClass[0]
    );
  }, [activeLevelRulesByClass, inspectClassName]);

  const materialsForInspectedClass = useMemo(() => {
    const targetClsUpper = (
      inspectMaterialClassName ||
      inspectMaterialLevelClasses[0]?.name ||
      ""
    )
      .trim()
      .toUpperCase();
    return (draft.studentMaterials || []).filter((m) => {
      if (m.levelKey !== inspectMaterialLevel) return false;
      if (!targetClsUpper) return true;
      return (
        m.classNames.length === 0 ||
        m.classNames.some((cn) => cn.toUpperCase() === targetClsUpper)
      );
    });
  }, [
    draft.studentMaterials,
    inspectMaterialLevel,
    inspectMaterialClassName,
    inspectMaterialLevelClasses,
  ]);

  const totalMaterialsAmountForClass = useMemo(
    () =>
      materialsForInspectedClass.reduce(
        (sum, m) => sum + (Number(m.amount) || 0),
        0
      ),
    [materialsForInspectedClass]
  );

  const totalAccountsBalance = useMemo(
    () =>
      draft.accounts.reduce(
        (sum, acc) => sum + (Number(acc.openingBalance) || 0),
        0
      ),
    [draft.accounts]
  );

  const saveButtonLabel = saving
    ? lang === "fr"
      ? "Enregistrement..."
      : "Saving..."
    : lang === "fr"
    ? "Enregistrer"
    : "Save Settings";

  const inputClass =
    "w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-emerald-600";
  const labelClass =
    "block text-[10px] font-black uppercase tracking-wider text-slate-600 mb-1";
  const showCopySuggestion =
    draft.feeRules.length === 0 &&
    !incomeCategories.some((c) => (c.subItems?.length || 0) > 0) &&
    (draft.studentMaterials || []).length === 0 &&
    otherSavedPeriods.length > 0;

  return (
    <>
      {resetWizard && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-rose-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl rounded-2xl bg-rose-950 border-4 border-red-500 text-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-black uppercase tracking-wider">
                Step {resetWizard.step} of 3 • Danger Zone
              </span>
              <span className="text-xs font-bold text-rose-200">
                {resetWizard.academicYear} • {resetWizard.term}
              </span>
            </div>
            {resetWizard.step === 1 && (
              <div className="space-y-3">
                <h3 className="text-xl font-black text-red-200">
                  1. Are you sure you want to PERMANENTLY DELETE{" "}
                  {resetWizard.target === "history"
                    ? "ALL HISTORY LOGS"
                    : "ALL RECORDED PAYMENTS"}
                  ?
                </h3>
                <p className="text-sm text-rose-100 leading-relaxed">
                  This action targets{" "}
                  <strong>
                    {resetWizard.academicYear} • {resetWizard.term}
                  </strong>{" "}
                  only and cannot be undone.
                </p>
              </div>
            )}
            {resetWizard.step === 2 && (
              <div className="space-y-3">
                <h3 className="text-xl font-black text-red-200">
                  2. Do you understand how this affects the Accountant part?
                </h3>
                <p className="text-sm text-rose-100 leading-relaxed">
                  {resetWizard.target === "history"
                    ? "Day-by-day history and audit trails for this term will disappear immediately. Recorded payment balances are left untouched."
                    : "Student balances, collected totals, receipts, and financial reports for this term will drop back to zero. History logs are left untouched."}
                </p>
              </div>
            )}
            {resetWizard.step === 3 && (
              <div className="space-y-3">
                <h3 className="text-xl font-black text-red-200">
                  3. Final Lock — Type{" "}
                  <span className="underline">
                    {resetWizard.target === "history"
                      ? "RESET HISTORY"
                      : "RESET PAYMENTS"}
                  </span>{" "}
                  to execute
                </h3>
                <input
                  type="text"
                  value={resetWizard.phraseInput}
                  onChange={(e) =>
                    setResetWizard({
                      ...resetWizard,
                      phraseInput: e.target.value,
                    })
                  }
                  placeholder={
                    resetWizard.target === "history"
                      ? "RESET HISTORY"
                      : "RESET PAYMENTS"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white text-slate-950 font-black text-sm border-2 border-red-400 focus:outline-none"
                />
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetWizard(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-black uppercase cursor-pointer"
              >
                Cancel
              </button>
              {resetWizard.step > 1 && (
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() =>
                    setResetWizard({
                      ...resetWizard,
                      step: (resetWizard.step - 1) as 1 | 2 | 3,
                    })
                  }
                  className="px-4 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-xs font-black uppercase cursor-pointer"
                >
                  Back
                </button>
              )}
              {resetWizard.step < 3 ? (
                <button
                  type="button"
                  onClick={() =>
                    setResetWizard({
                      ...resetWizard,
                      step: (resetWizard.step + 1) as 1 | 2 | 3,
                    })
                  }
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase cursor-pointer"
                >
                  I Understand — Continue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    resetting ||
                    resetWizard.phraseInput.trim().toUpperCase() !==
                      (resetWizard.target === "history"
                        ? "RESET HISTORY"
                        : "RESET PAYMENTS")
                  }
                  onClick={() => void executeScopedReset()}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-black uppercase cursor-pointer"
                >
                  {resetting ? "Deleting..." : "Permanently Delete"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {periodPrompt && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 w-screen h-screen bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            className={`w-full max-w-2xl rounded-2xl bg-white border-4 shadow-2xl p-6 sm:p-8 space-y-6 ${
              periodPrompt.kind === "clearCurrentTerm"
                ? "border-rose-600"
                : "border-sky-600"
            }`}
          >
            <div className="space-y-2">
              <div
                className={`inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  periodPrompt.kind === "clearCurrentTerm"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-sky-100 text-sky-900"
                }`}
              >
                {periodPrompt.kind === "clearCurrentTerm"
                  ? "⚠️ CRITICAL WARNING — CLEAR ALL REGISTERED THINGS"
                  : "⚠️ CONFIRMATION — COPY FROM PREVIOUS TERM"}
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-950">
                {periodPrompt.kind === "clearCurrentTerm"
                  ? `Clear everything registered in ${periodPrompt.year} • ${periodPrompt.term}?`
                  : `Copy from ${periodPrompt.sourceLabel} into ${periodPrompt.targetYear} • ${periodPrompt.targetTerm}?`}
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed">
                {periodPrompt.kind === "clearCurrentTerm" ? (
                  <>
                    This will clear all class fee assignments, student
                    materials, and sub-items in your current draft for{" "}
                    <strong>
                      {periodPrompt.year} • {periodPrompt.term}
                    </strong>
                    . Nothing is saved to the server or browser storage until you
                    click <strong>Save Settings</strong>.
                  </>
                ) : (
                  <>
                    This will copy registered items, class assignments,
                    sub-items, and student materials from{" "}
                    <strong>{periodPrompt.sourceLabel}</strong> into{" "}
                    <strong>
                      {periodPrompt.targetYear} • {periodPrompt.targetTerm}
                    </strong>{" "}
                    in your current draft until you click{" "}
                    <strong>Save Settings</strong>.
                  </>
                )}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-100 border border-slate-300 p-4 text-center">
              <div>
                <div className="text-lg sm:text-2xl font-black text-slate-950">
                  {periodPrompt.feeRulesCount}
                </div>
                <div className="text-[11px] font-bold uppercase text-slate-600">
                  Class Rules
                </div>
              </div>
              <div>
                <div className="text-lg sm:text-2xl font-black text-slate-950">
                  {periodPrompt.subItemsCount}
                </div>
                <div className="text-[11px] font-bold uppercase text-slate-600">
                  Sub-Items
                </div>
              </div>
              <div>
                <div className="text-lg sm:text-2xl font-black text-slate-950">
                  {periodPrompt.materialsCount}
                </div>
                <div className="text-[11px] font-bold uppercase text-slate-600">
                  Materials
                </div>
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPeriodPrompt(null)}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-wider cursor-pointer"
              >
                No, Cancel (Keep Safe)
              </button>
              <button
                type="button"
                onClick={confirmPeriodAction}
                className={`w-full sm:w-auto px-6 py-3 rounded-xl text-white text-xs sm:text-sm font-black uppercase tracking-wider cursor-pointer ${
                  periodPrompt.kind === "clearCurrentTerm"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-sky-700 hover:bg-sky-800"
                }`}
              >
                {periodPrompt.kind === "clearCurrentTerm"
                  ? "Yes, Clear All Registered Things"
                  : "Yes, Copy To Current Term"}
              </button>
            </div>
          </div>
        </div>
      )}
      {deletePrompt && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border-2 border-rose-500 p-5 shadow-2xl space-y-4">
            <h4 className="text-sm sm:text-base font-black text-slate-900">
              {deletePrompt.title}
            </h4>
            <p className="text-xs sm:text-sm text-slate-700">
              {deletePrompt.description}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletePrompt(null)}
                className="px-4 py-2 rounded-lg bg-slate-200 text-slate-900 text-xs font-black cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAction}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-black cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      <form ref={formRef} onSubmit={handleSaveSettings} className="space-y-5">
        <div className="rounded-xl bg-white border-2 border-emerald-500 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 pb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 text-amber-400 shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </span>
              <div>
                <h3 className="text-sm font-black text-emerald-950">
                  1. Rules & Settings
                </h3>
                <p className="text-xs text-slate-600">
                  Currency, terms, class fees, categories & accounts
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-emerald-800 bg-emerald-50 border border-emerald-300 px-2.5 py-1 rounded-md">
                Accounts: {totalAccountsBalance.toLocaleString()}{" "}
                {draft.currencyLabel || "RWF"}
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void executeSave()}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                {saveButtonLabel}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Currency</label>
              <input
                type="text"
                value={draft.currencyLabel}
                onChange={(e) =>
                  markDirtyAndSetDraft((prev) => ({
                    ...prev,
                    currencyCode: e.target.value,
                    currencyLabel: e.target.value,
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Academic Year</label>
              <select
                value={draft.currentAcademicYear}
                onChange={(e) => handleSelectPeriod(e.target.value, undefined)}
                className={inputClass}
              >
                {availableAcademicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Term</label>
              <select
                value={draft.currentTerm}
                onChange={(e) => handleSelectPeriod(undefined, e.target.value)}
                className={inputClass}
              >
                {availableTerms.map((termItem) => (
                  <option key={termItem} value={termItem}>
                    {termItem}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-100">
            <span className="text-[11px] font-bold text-slate-700">
              Active Period:{" "}
              <strong className="text-slate-950">
                {draft.currentAcademicYear} • {draft.currentTerm}
              </strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openCopyPreviousTermPrompt}
                disabled={!previousTermCandidate}
                className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-40 text-white text-xs font-black cursor-pointer"
              >
                Copy From Previous Term
                {previousTermCandidate ? ` (${previousTermCandidate.label})` : ""}
              </button>
              <button
                type="button"
                onClick={openClearCurrentTermPrompt}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                Clear {draft.currentAcademicYear} • {draft.currentTerm} Items
              </button>
            </div>
          </div>
          {showCopySuggestion && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 border-2 border-amber-400 px-3 py-2 text-xs">
              <span className="font-bold text-amber-950">
                Copy saved setup from another period?
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={copyFromKey}
                  onChange={(e) => setCopyFromKey(e.target.value)}
                  className="px-2.5 py-1 rounded bg-white border border-amber-400 text-xs font-bold"
                >
                  {otherSavedPeriods.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCopyFromPeriod}
                  className="px-3 py-1 rounded bg-amber-700 text-white text-xs font-black cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="rounded-xl bg-white border-2 border-sky-500 p-4 space-y-4">
          <div className="border-b border-sky-200 pb-2">
            <h3 className="text-sm font-black text-sky-950">
              2. Items, Exact Amounts, Sub-Items & Class Assignments
            </h3>
            <p className="text-xs text-slate-600">
              Always choose the <strong>Active Level</strong> first, then pick
              1, 2, 3+ specific classes (or all classes) in that level.
            </p>
          </div>
          <div className="bg-teal-50/40 p-3 rounded-lg border-2 border-teal-500 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
              <div className="lg:col-span-2">
                <label className={labelClass}>Item Name</label>
                <input
                  type="text"
                  value={incomeName}
                  onChange={(e) => setIncomeName(e.target.value)}
                  placeholder="e.g. School Fees, Uniforms, Breakfast"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Active Level</label>
                <select
                  value={registerLevel}
                  onChange={(e) =>
                    setRegisterLevel(
                      isValidLevelKey(e.target.value)
                        ? e.target.value
                        : "primary"
                    )
                  }
                  className={inputClass}
                >
                  {activeLevels.map((lvl) => (
                    <option key={lvl.key} value={lvl.key}>
                      {lvl.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Type</label>
                <select
                  value={newSourceAssignmentMode}
                  onChange={(e) =>
                    setNewSourceAssignmentMode(
                      normalizeAssignmentMode(e.target.value)
                    )
                  }
                  className={inputClass}
                >
                  <option value="mandatory">Mandatory</option>
                  <option value="accountant_assigned">
                    Accountant-Assigned
                  </option>
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  Exact Amount ({draft.currencyLabel || "RWF"})
                </label>
                <input
                  type="number"
                  min="0"
                  value={newSourceExactAmount}
                  onChange={(e) => setNewSourceExactAmount(e.target.value)}
                  placeholder="Enter amount"
                  className={inputClass}
                />
              </div>
              <div>
                <button
                  type="button"
                  onClick={handleAddIncomeSource}
                  className="w-full px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase cursor-pointer"
                >
                  + Register
                </button>
              </div>
            </div>
            {renderMultiClassPicker(
              registerLevelClasses,
              selectedRegisterClasses,
              setSelectedRegisterClasses,
              registerLevel
            )}
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newSourceAllowEdit}
                onChange={(e) => setNewSourceAllowEdit(e.target.checked)}
                className="rounded accent-emerald-700"
              />
              <span>
                Allow accountant to edit amount when recording payment
              </span>
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="border-2 border-emerald-400 rounded-lg overflow-hidden bg-white">
              <div className="px-3 py-1.5 bg-emerald-100 border-b border-emerald-300 text-xs font-black text-emerald-950">
                Mandatory Items ({mandatoryIncomeCategories.length})
              </div>
              <div className="divide-y divide-emerald-100">
                {mandatoryIncomeCategories.map((inc) => {
                  const isEditing = editingIncomeId === inc.id;
                  const subCnt = inc.subItems?.length || 0;
                  return (
                    <div
                      key={inc.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={editingIncomeName}
                            onChange={(e) =>
                              setEditingIncomeName(e.target.value)
                            }
                            className="flex-1 min-w-[110px] px-2 py-1 rounded border border-emerald-500 text-xs font-bold"
                          />
                          <select
                            value={editingIncomeAssignmentMode}
                            onChange={(e) =>
                              setEditingIncomeAssignmentMode(
                                normalizeAssignmentMode(e.target.value)
                              )
                            }
                            className="px-1.5 py-1 rounded border border-slate-300 text-xs font-bold"
                          >
                            <option value="mandatory">Mandatory</option>
                            <option value="accountant_assigned">
                              Acct-Assigned
                            </option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleSaveEditedIncomeSource(inc.id)}
                            className="px-2 py-1 rounded bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIncomeId(null)}
                            className="px-2 py-1 rounded bg-slate-200 text-slate-800 font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedSourceIdForSub(inc.id)}
                            className="font-bold text-slate-900 text-left cursor-pointer"
                          >
                            {inc.name}{" "}
                            {subCnt > 0 && (
                              <span className="text-[10px] text-teal-700 font-extrabold">
                                ({subCnt} sub-items)
                              </span>
                            )}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIncomeId(inc.id);
                                setEditingIncomeName(inc.name);
                                setEditingIncomeAssignmentMode(
                                  normalizeAssignmentMode(inc.assignmentMode)
                                );
                                setEditingIncomeAllowEdit(
                                  Boolean(inc.allowAccountantEditAmount)
                                );
                              }}
                              className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeletePrompt({
                                  targetType: "income",
                                  id: inc.id,
                                  title: `Delete "${inc.name}"`,
                                  description: `Delete "${inc.name}" and its assignments?`,
                                })
                              }
                              className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold cursor-pointer"
                            >
                              Del
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="border-2 border-indigo-400 rounded-lg overflow-hidden bg-white">
              <div className="px-3 py-1.5 bg-indigo-100 border-b border-indigo-300 text-xs font-black text-indigo-950">
                Accountant-Assigned Items (
                {accountantAssignedIncomeCategories.length})
              </div>
              <div className="divide-y divide-indigo-100">
                {accountantAssignedIncomeCategories.map((inc) => {
                  const isEditing = editingIncomeId === inc.id;
                  const subCnt = inc.subItems?.length || 0;
                  return (
                    <div
                      key={inc.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={editingIncomeName}
                            onChange={(e) =>
                              setEditingIncomeName(e.target.value)
                            }
                            className="flex-1 min-w-[110px] px-2 py-1 rounded border border-indigo-500 text-xs font-bold"
                          />
                          <select
                            value={editingIncomeAssignmentMode}
                            onChange={(e) =>
                              setEditingIncomeAssignmentMode(
                                normalizeAssignmentMode(e.target.value)
                              )
                            }
                            className="px-1.5 py-1 rounded border border-slate-300 text-xs font-bold"
                          >
                            <option value="mandatory">Mandatory</option>
                            <option value="accountant_assigned">
                              Acct-Assigned
                            </option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleSaveEditedIncomeSource(inc.id)}
                            className="px-2 py-1 rounded bg-indigo-700 text-white font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIncomeId(null)}
                            className="px-2 py-1 rounded bg-slate-200 text-slate-800 font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedSourceIdForSub(inc.id)}
                            className="font-bold text-slate-900 text-left cursor-pointer"
                          >
                            {inc.name}{" "}
                            {subCnt > 0 && (
                              <span className="text-[10px] text-indigo-700 font-extrabold">
                                ({subCnt} sub-items)
                              </span>
                            )}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIncomeId(inc.id);
                                setEditingIncomeName(inc.name);
                                setEditingIncomeAssignmentMode(
                                  normalizeAssignmentMode(inc.assignmentMode)
                                );
                                setEditingIncomeAllowEdit(
                                  Boolean(inc.allowAccountantEditAmount)
                                );
                              }}
                              className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeletePrompt({
                                  targetType: "income",
                                  id: inc.id,
                                  title: `Delete "${inc.name}"`,
                                  description: `Delete "${inc.name}" and its assignments?`,
                                })
                              }
                              className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold cursor-pointer"
                            >
                              Del
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          {incomeCategories.length > 0 && (
            <div className="bg-indigo-50/30 p-3 rounded-lg border-2 border-indigo-500 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 pb-2">
                <span className="text-xs font-black text-indigo-950">
                  Sub-Items & Assignment
                </span>
                <div className="w-full sm:w-64">
                  <select
                    value={activeIncomeSource?.id || ""}
                    onChange={(e) => setSelectedSourceIdForSub(e.target.value)}
                    className={inputClass}
                  >
                    {incomeCategories.map((inc) => (
                      <option key={inc.id} value={inc.id}>
                        Parent Item: {inc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-2.5 border-b border-indigo-200 pb-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                  <div className="lg:col-span-2">
                    <label className={labelClass}>New Sub-Item Name</label>
                    <input
                      type="text"
                      value={newSubItemName}
                      onChange={(e) => setNewSubItemName(e.target.value)}
                      placeholder="e.g. Shirt, Short, Sport Wear"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Active Level</label>
                    <select
                      value={newSubLevel}
                      onChange={(e) =>
                        setNewSubLevel(
                          isValidLevelKey(e.target.value)
                            ? e.target.value
                            : "primary"
                        )
                      }
                      className={inputClass}
                    >
                      {activeLevels.map((lvl) => (
                        <option key={lvl.key} value={lvl.key}>
                          {lvl.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Assignment</label>
                    <select
                      value={newSubItemAssignmentMode}
                      onChange={(e) =>
                        setNewSubItemAssignmentMode(
                          normalizeAssignmentMode(e.target.value)
                        )
                      }
                      className={inputClass}
                    >
                      <option value="mandatory">Mandatory</option>
                      <option value="accountant_assigned">
                        Accountant-Assigned
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>
                      Exact Cost ({draft.currencyLabel || "RWF"})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newSubItemAmount}
                      onChange={(e) => setNewSubItemAmount(e.target.value)}
                      placeholder="Enter cost"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleRegisterAndAssignSubItem}
                      className="w-full px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-black uppercase cursor-pointer"
                    >
                      + Add & Assign
                    </button>
                  </div>
                </div>
                {renderMultiClassPicker(
                  newSubLevelClasses,
                  selectedNewSubClasses,
                  setSelectedNewSubClasses,
                  newSubLevel
                )}
              </div>
              {subItemsForActiveSource.length > 0 && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                    <div className="lg:col-span-2">
                      <label className={labelClass}>
                        Assign Registered Sub-Item From
                      </label>
                      <select
                        value={assignSubId}
                        onChange={(e) =>
                          handleSelectAssignSubItem(e.target.value)
                        }
                        className={inputClass}
                      >
                        {subItemsForActiveSource.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name} ({activeIncomeSource?.name})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Active Level</label>
                      <select
                        value={assignSubLevel}
                        onChange={(e) =>
                          setAssignSubLevel(
                            isValidLevelKey(e.target.value)
                              ? e.target.value
                              : "primary"
                          )
                        }
                        className={inputClass}
                      >
                        {activeLevels.map((lvl) => (
                          <option key={lvl.key} value={lvl.key}>
                            {lvl.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Mode</label>
                      <select
                        value={assignSubMode}
                        onChange={(e) =>
                          setAssignSubMode(
                            normalizeAssignmentMode(e.target.value)
                          )
                        }
                        className={inputClass}
                      >
                        <option value="mandatory">Mandatory</option>
                        <option value="accountant_assigned">
                          Accountant-Assigned
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>
                        Cost ({draft.currencyLabel || "RWF"})
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={assignSubAmount}
                        onChange={(e) => {
                          const cleaned = e.target.value.replace(/[^\d.]/g, "");
                          setAssignSubAmount(cleaned);
                        }}
                        placeholder="Enter cost"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={handleAssignExistingSubItem}
                        className="w-full px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black uppercase cursor-pointer"
                      >
                        Assign Sub-Item
                      </button>
                    </div>
                  </div>
                  {renderMultiClassPicker(
                    assignSubLevelClasses,
                    selectedAssignSubClasses,
                    setSelectedAssignSubClasses,
                    assignSubLevel
                  )}
                </div>
              )}
              {subItemsForActiveSource.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {subItemsForActiveSource.map((sub) => (
                    <span
                      key={sub.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border-2 border-indigo-300 text-xs font-bold text-slate-800"
                    >
                      <span>{sub.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDeletePrompt({
                            targetType: "subItem",
                            id: sub.id,
                            parentId: activeIncomeSource?.id,
                            title: `Delete Sub-Item "${sub.name}"`,
                            description: `Remove "${sub.name}" and its class assignments?`,
                          })
                        }
                        className="text-rose-700 font-black cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="border-2 border-purple-500 rounded-lg p-3 space-y-3 bg-purple-50/20">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-purple-950">
                  Class Assigned Items & Sub-Items
                </h4>
                <p className="text-[11px] text-slate-600">
                  Select an active level, then choose a class to view all
                  assigned items and sub-items with exact costs.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <div className="w-full sm:w-40">
                  <label className={labelClass}>Active Level</label>
                  <select
                    value={inspectLevel}
                    onChange={(e) =>
                      setInspectLevel(
                        isValidLevelKey(e.target.value)
                          ? e.target.value
                          : "primary"
                      )
                    }
                    className={inputClass}
                  >
                    {activeLevels.map((lvl) => (
                      <option key={lvl.key} value={lvl.key}>
                        {lvl.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-full sm:w-52">
                  <label className={labelClass}>Class</label>
                  <select
                    value={currentInspectedClassData?.className || ""}
                    onChange={(e) => setInspectClassName(e.target.value)}
                    className={inputClass}
                  >
                    {activeLevelRulesByClass.length === 0 ? (
                      <option value="">No classes</option>
                    ) : (
                      activeLevelRulesByClass.map((blk) => (
                        <option key={blk.className} value={blk.className}>
                          {blk.className} ({blk.rules.length} entries)
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>
            {!currentInspectedClassData ? (
              <p className="text-xs text-slate-500 italic">
                No classes or assigned items yet for{" "}
                {getLevelTitle(inspectLevel)}.
              </p>
            ) : (
              <div className="overflow-x-auto border-2 border-purple-300 rounded-lg bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-purple-100 text-purple-950 font-black uppercase">
                    <tr>
                      <th className="px-3 py-2">Item / Sub-Item</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-right">Exact Cost</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-100">
                    {currentInspectedClassData.rules.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-3 text-slate-500 italic"
                        >
                          No items assigned to{" "}
                          {currentInspectedClassData.className} yet.
                        </td>
                      </tr>
                    ) : (
                      currentInspectedClassData.rules.map((rule) => {
                        const isEditingRule =
                          editingRuleId === rule.id && Boolean(editingRuleDraft);
                        const label = rule.subItemName
                          ? `${rule.incomeSourceName} → ${rule.subItemName}`
                          : rule.incomeSourceName;
                        return (
                          <tr key={rule.id}>
                            <td className="px-3 py-2 font-bold text-slate-900">
                              {label}
                            </td>
                            <td className="px-3 py-2">
                              {isEditingRule && editingRuleDraft ? (
                                <select
                                  value={editingRuleDraft.assignmentMode}
                                  onChange={(e) =>
                                    setEditingRuleDraft({
                                      ...editingRuleDraft,
                                      assignmentMode: normalizeAssignmentMode(
                                        e.target.value
                                      ),
                                    })
                                  }
                                  className="px-2 py-1 rounded border border-slate-300 text-xs font-bold"
                                >
                                  <option value="mandatory">Mandatory</option>
                                  <option value="accountant_assigned">
                                    Accountant-Assigned
                                  </option>
                                </select>
                              ) : (
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    normalizeAssignmentMode(
                                      rule.assignmentMode
                                    ) === "mandatory"
                                      ? "bg-emerald-100 text-emerald-900"
                                      : "bg-indigo-100 text-indigo-900"
                                  }`}
                                >
                                  {normalizeAssignmentMode(
                                    rule.assignmentMode
                                  ) === "mandatory"
                                    ? "Mandatory"
                                    : "Accountant-Assigned"}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-emerald-800">
                              {isEditingRule && editingRuleDraft ? (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={editingRuleDraft.amount}
                                  onChange={(e) =>
                                    setEditingRuleDraft({
                                      ...editingRuleDraft,
                                      amount: e.target.value.replace(
                                        /[^\d.]/g,
                                        ""
                                      ),
                                    })
                                  }
                                  className="w-24 px-2 py-1 rounded border border-slate-400 text-xs font-mono text-right"
                                />
                              ) : (
                                <>
                                  {(rule.amount || 0).toLocaleString()}{" "}
                                  {draft.currencyLabel || "RWF"}
                                </>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                              {isEditingRule ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveEditedRule(rule.id)
                                    }
                                    className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRuleId(null);
                                      setEditingRuleDraft(null);
                                    }}
                                    className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRuleId(rule.id);
                                      setEditingRuleDraft({
                                        assignmentMode: normalizeAssignmentMode(
                                          rule.assignmentMode
                                        ),
                                        audienceType:
                                          rule.audienceType || "all_students",
                                        amount: String(rule.amount ?? 0),
                                        allowAccountantEditAmount: Boolean(
                                          rule.allowAccountantEditAmount
                                        ),
                                      });
                                    }}
                                    className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeletePrompt({
                                        targetType: "feeRule",
                                        id: rule.id,
                                        title: `Remove "${label}" from ${rule.className}`,
                                        description: `Remove this item from ${rule.className}?`,
                                      })
                                    }
                                    className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold cursor-pointer"
                                  >
                                    Del
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                    <tr className="bg-slate-900 text-white font-black">
                      <td className="px-3 py-2" colSpan={2}>
                        Total for {currentInspectedClassData.className}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-300">
                        {currentInspectedClassData.totalCost.toLocaleString()}{" "}
                        {draft.currencyLabel || "RWF"}
                      </td>
                      <td className="px-3 py-2" />
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="border-2 border-amber-500 rounded-lg p-3 space-y-3 bg-amber-50/25">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-950">
                  Student Materials — Class by Class
                </h4>
                <p className="text-[11px] text-slate-600">
                  Choose active level first, select 1, 2, 3+ classes, enter the
                  amount for each material item, or view a single class via
                  dropdown.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <div className="w-full sm:w-40">
                  <label className={labelClass}>View Level</label>
                  <select
                    value={inspectMaterialLevel}
                    onChange={(e) =>
                      setInspectMaterialLevel(
                        isValidLevelKey(e.target.value)
                          ? e.target.value
                          : "primary"
                      )
                    }
                    className={inputClass}
                  >
                    {activeLevels.map((lvl) => (
                      <option key={lvl.key} value={lvl.key}>
                        {lvl.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-full sm:w-48">
                  <label className={labelClass}>View Class</label>
                  <select
                    value={inspectMaterialClassName}
                    onChange={(e) =>
                      setInspectMaterialClassName(e.target.value)
                    }
                    className={inputClass}
                  >
                    {inspectMaterialLevelClasses.length === 0 ? (
                      <option value="">No classes</option>
                    ) : (
                      inspectMaterialLevelClasses.map((cls) => (
                        <option key={cls.id} value={cls.name}>
                          {cls.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border-2 border-amber-300 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end">
                <div className="lg:col-span-2">
                  <label className={labelClass}>Material Name</label>
                  <input
                    type="text"
                    value={materialName}
                    onChange={(e) => setMaterialName(e.target.value)}
                    placeholder="e.g. Ream of Paper, Broom"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Active Level</label>
                  <select
                    value={materialLevel}
                    onChange={(e) =>
                      setMaterialLevel(
                        isValidLevelKey(e.target.value)
                          ? e.target.value
                          : "primary"
                      )
                    }
                    className={inputClass}
                  >
                    {activeLevels.map((lvl) => (
                      <option key={lvl.key} value={lvl.key}>
                        {lvl.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Qty / Student</label>
                  <input
                    type="number"
                    min="1"
                    value={materialQtyPerStudent}
                    onChange={(e) => setMaterialQtyPerStudent(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Unit</label>
                  <input
                    type="text"
                    value={materialUnit}
                    onChange={(e) => setMaterialUnit(e.target.value)}
                    placeholder="pcs, ream"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Amount ({draft.currencyLabel || "RWF"})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={materialAmount}
                    onChange={(e) => setMaterialAmount(e.target.value)}
                    placeholder="Enter amount"
                    className={inputClass}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    onClick={handleAddStudentMaterial}
                    className="w-full px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-black uppercase cursor-pointer"
                  >
                    + Add Material
                  </button>
                </div>
              </div>
              {renderMultiClassPicker(
                materialLevelClasses,
                selectedMaterialClasses,
                setSelectedMaterialClasses,
                materialLevel
              )}
              <input
                type="text"
                value={materialNotes}
                onChange={(e) => setMaterialNotes(e.target.value)}
                placeholder="Optional note (e.g. First week of term)"
                className={inputClass}
              />
            </div>
            <div className="overflow-x-auto border-2 border-amber-300 rounded-lg bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-amber-100 text-amber-950 font-black uppercase">
                  <tr>
                    <th className="px-3 py-2">Class</th>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">Qty / Student</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2">Notes</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100">
                  {materialsForInspectedClass.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-3 text-slate-500 italic"
                      >
                        No materials assigned to{" "}
                        {inspectMaterialClassName ||
                          getLevelTitle(inspectMaterialLevel)}{" "}
                        yet.
                      </td>
                    </tr>
                  ) : (
                    materialsForInspectedClass.map((mat) => {
                      const isEditingMat =
                        editingMaterialId === mat.id &&
                        Boolean(editingMaterialDraft);
                      return (
                        <tr key={mat.id}>
                          <td className="px-3 py-2 font-black text-slate-900">
                            {inspectMaterialClassName ||
                              mat.classNames.join(", ") ||
                              mat.levelLabel}
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-900">
                            {isEditingMat && editingMaterialDraft ? (
                              <input
                                type="text"
                                value={editingMaterialDraft.name}
                                onChange={(e) =>
                                  setEditingMaterialDraft({
                                    ...editingMaterialDraft,
                                    name: e.target.value,
                                  })
                                }
                                className="w-32 px-2 py-1 rounded border border-slate-400 text-xs"
                              />
                            ) : (
                              mat.name
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono font-bold text-amber-900">
                            {isEditingMat && editingMaterialDraft ? (
                              <div className="inline-flex gap-1">
                                <input
                                  type="number"
                                  min="1"
                                  value={editingMaterialDraft.quantityPerStudent}
                                  onChange={(e) =>
                                    setEditingMaterialDraft({
                                      ...editingMaterialDraft,
                                      quantityPerStudent: e.target.value,
                                    })
                                  }
                                  className="w-14 px-1.5 py-1 rounded border border-slate-400 text-xs"
                                />
                                <input
                                  type="text"
                                  value={editingMaterialDraft.unit}
                                  onChange={(e) =>
                                    setEditingMaterialDraft({
                                      ...editingMaterialDraft,
                                      unit: e.target.value,
                                    })
                                  }
                                  className="w-16 px-1.5 py-1 rounded border border-slate-400 text-xs"
                                />
                              </div>
                            ) : (
                              `${mat.quantityPerStudent} ${mat.unit}`
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-emerald-800">
                            {isEditingMat && editingMaterialDraft ? (
                              <input
                                type="number"
                                min="0"
                                value={editingMaterialDraft.amount}
                                onChange={(e) =>
                                  setEditingMaterialDraft({
                                    ...editingMaterialDraft,
                                    amount: e.target.value,
                                  })
                                }
                                className="w-24 px-2 py-1 rounded border border-slate-400 text-xs font-mono text-right"
                              />
                            ) : (
                              <>
                                {(mat.amount || 0).toLocaleString()}{" "}
                                {draft.currencyLabel || "RWF"}
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {isEditingMat && editingMaterialDraft ? (
                              <input
                                type="text"
                                value={editingMaterialDraft.notes}
                                onChange={(e) =>
                                  setEditingMaterialDraft({
                                    ...editingMaterialDraft,
                                    notes: e.target.value,
                                  })
                                }
                                className="w-32 px-2 py-1 rounded border border-slate-400 text-xs"
                              />
                            ) : (
                              mat.notes || "—"
                            )}
                          </td>
                          <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                            {isEditingMat ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveEditedMaterial(mat.id)
                                  }
                                  className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMaterialId(null);
                                    setEditingMaterialDraft(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMaterialId(mat.id);
                                    setEditingMaterialDraft({
                                      name: mat.name,
                                      quantityPerStudent: String(
                                        mat.quantityPerStudent || 1
                                      ),
                                      unit: mat.unit || "pcs",
                                      amount: String(mat.amount ?? 0),
                                      notes: mat.notes || "",
                                    });
                                  }}
                                  className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeletePrompt({
                                      targetType: "studentMaterial",
                                      id: mat.id,
                                      title: `Delete Material "${mat.name}"`,
                                      description: `Remove "${mat.name}"?`,
                                    })
                                  }
                                  className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold cursor-pointer"
                                >
                                  Del
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                  {materialsForInspectedClass.length > 0 && (
                    <tr className="bg-amber-900 text-white font-black">
                      <td className="px-3 py-2" colSpan={3}>
                        Total Materials Amount for{" "}
                        {inspectMaterialClassName ||
                          getLevelTitle(inspectMaterialLevel)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-amber-200">
                        {totalMaterialsAmountForClass.toLocaleString()}{" "}
                        {draft.currencyLabel || "RWF"}
                      </td>
                      <td colSpan={2} className="px-3 py-2" />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="rounded-xl bg-white border-2 border-violet-500 p-4 space-y-3">
          <div className="border-b border-violet-200 pb-2">
            <h3 className="text-sm font-black text-violet-950">
              3. Financial Accounts & Opening Balances
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end bg-violet-50/30 p-3 rounded-lg border border-violet-300">
            <div>
              <label className={labelClass}>Account Name</label>
              <input
                type="text"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="e.g. Cash Box, Bank"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Type</label>
              <select
                value={accType}
                onChange={(e) =>
                  setAccType(e.target.value as AccountItem["accountType"])
                }
                className={inputClass}
              >
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Opening Balance</label>
              <input
                type="number"
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value)}
                className={inputClass}
              />
            </div>
            <button
              type="button"
              onClick={handleAddAccount}
              className="px-4 py-2 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-black uppercase cursor-pointer"
            >
              + Add Account
            </button>
          </div>
          {draft.accounts.length > 0 && (
            <div className="overflow-x-auto border-2 border-violet-300 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-violet-100 text-violet-950 font-black uppercase">
                  <tr>
                    <th className="px-3 py-2">Account</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Opening Balance</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100">
                  {draft.accounts.map((acc) => {
                    const isEditingAcc =
                      editingAccountId === acc.id &&
                      Boolean(editingAccountDraft);
                    return (
                      <tr key={acc.id}>
                        <td className="px-3 py-2 font-bold text-slate-900">
                          {isEditingAcc && editingAccountDraft ? (
                            <input
                              type="text"
                              value={editingAccountDraft.name}
                              onChange={(e) =>
                                setEditingAccountDraft({
                                  ...editingAccountDraft,
                                  name: e.target.value,
                                })
                              }
                              className="w-36 px-2 py-1 rounded border border-slate-400 text-xs"
                            />
                          ) : (
                            acc.name
                          )}
                        </td>
                        <td className="px-3 py-2 uppercase text-[11px] font-bold text-violet-700">
                          {isEditingAcc && editingAccountDraft ? (
                            <select
                              value={editingAccountDraft.accountType}
                              onChange={(e) =>
                                setEditingAccountDraft({
                                  ...editingAccountDraft,
                                  accountType: e.target
                                    .value as AccountItem["accountType"],
                                })
                              }
                              className="px-2 py-1 rounded border border-slate-400 text-xs"
                            >
                              <option value="cash">Cash</option>
                              <option value="bank">Bank</option>
                              <option value="mobile_money">Mobile Money</option>
                              <option value="other">Other</option>
                            </select>
                          ) : (
                            acc.accountType.replace("_", " ")
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold">
                          {isEditingAcc && editingAccountDraft ? (
                            <input
                              type="number"
                              value={editingAccountDraft.openingBalance}
                              onChange={(e) =>
                                setEditingAccountDraft({
                                  ...editingAccountDraft,
                                  openingBalance: e.target.value,
                                })
                              }
                              className="w-28 px-2 py-1 rounded border border-slate-400 text-xs font-mono text-right"
                            />
                          ) : (
                            <>
                              {(acc.openingBalance || 0).toLocaleString()}{" "}
                              {draft.currencyLabel || "RWF"}
                            </>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                          {isEditingAcc ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveEditedAccount(acc.id)
                                }
                                className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAccountId(null);
                                  setEditingAccountDraft(null);
                                }}
                                className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAccountId(acc.id);
                                  setEditingAccountDraft({
                                    name: acc.name,
                                    accountType: acc.accountType,
                                    openingBalance: String(
                                      acc.openingBalance ?? 0
                                    ),
                                  });
                                }}
                                className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-bold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeletePrompt({
                                    targetType: "account",
                                    id: acc.id,
                                    title: `Delete Account "${acc.name}"`,
                                    description: `Delete account "${acc.name}"?`,
                                  })
                                }
                                className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold cursor-pointer"
                              >
                                Del
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="rounded-xl bg-rose-950/95 border-2 border-red-500 p-4 space-y-3 text-white">
          <div className="border-b border-red-500/40 pb-2">
            <h3 className="text-sm font-black text-red-200 uppercase tracking-wider">
              4. Danger Zone — Reset History & Payments Separately
            </h3>
            <p className="text-xs text-rose-200">
              Scoped by Academic Year and Term from Accountant Settings. Each
              reset requires 3 sequential red confirmations.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-red-200 mb-1">
                Target Academic Year
              </label>
              <select
                value={resetWizard?.academicYear ?? draft.currentAcademicYear}
                onChange={(e) => handleSelectPeriod(e.target.value, undefined)}
                className="w-full px-3 py-2 rounded-lg bg-white text-slate-950 text-xs sm:text-sm font-bold border border-red-400"
              >
                {availableAcademicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-red-200 mb-1">
                Target Term
              </label>
              <select
                value={resetWizard?.term ?? draft.currentTerm}
                onChange={(e) => handleSelectPeriod(undefined, e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white text-slate-950 text-xs sm:text-sm font-bold border border-red-400"
              >
                {availableTerms.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => openResetWizard("history")}
              className="px-4 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 border border-red-300 text-white text-xs font-black uppercase cursor-pointer"
            >
              Reset History Only ({draft.currentAcademicYear} •{" "}
              {draft.currentTerm})
            </button>
            <button
              type="button"
              onClick={() => openResetWizard("payments")}
              className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 border border-red-200 text-white text-xs font-black uppercase cursor-pointer"
            >
              Reset Payments Only ({draft.currentAcademicYear} •{" "}
              {draft.currentTerm})
            </button>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-black uppercase tracking-wider cursor-pointer"
          >
            {saveButtonLabel}
          </button>
        </div>
      </form>
    </>
  );
}
