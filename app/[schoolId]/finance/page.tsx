"use client";
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  AccountantPermissions,
  AccountantStaffMember,
  LiveLedgerSummaryInput,
} from "@/components/owner-dashboard/accountant/AccountantAssignRoom";
import type {
  AccountingRulesConfig,
  BudgetRulesConfig,
  StockRulesConfig,
} from "@/components/owner-dashboard/accountant/AccountantSettingsRoom";
import * as IncomeFeesModule from "@/components/accountant-portal/AccountantIncomeFeesRoom";
import * as ExpensesModule from "@/components/accountant-portal/AccountantExpensesRoom";
import * as BudgetModule from "@/components/accountant-portal/AccountantBudgetRoom";
import * as StockModule from "@/components/accountant-portal/AccountantStockRoom";
import * as AccountsModule from "@/components/accountant-portal/AccountantAccountsRoom";

type UiLang = "en" | "fr";
type WorkingSectionKey =
  | "school_fees"
  | "other_income"
  | "expenses"
  | "budgets"
  | "stock"
  | "accounts"
  | "my_transactions";

interface AccountingAccountItem {
  id: string;
  name: string;
  accountType?: string;
  openingBalance?: number;
}

interface SchoolSettingsDoc {
  schoolId?: string;
  schoolName?: string;
  name?: string;
  schoolMotto?: string;
  motto?: string;
  schoolSlogan?: string;
  slogan?: string;
  logoBase64?: string;
  logoUrl?: string;
  logoSrc?: string;
  logo?: string;
  academicYearsList?: string[];
  academicYears?: string[];
  academicYear?: string;
  currentAcademicYear?: string;
  activeTerm?: string;
  currentTerm?: string;
  currencyLabel?: string;
  currencyCode?: string;
}

interface EffectiveAccountantPermissions {
  schoolFees: boolean;
  otherIncome: boolean;
  expenses: boolean;
  budgets: boolean;
  stockInventory: boolean;
  financialAccounts: boolean;
  salaryManagement: boolean;
  financialReportsAccess: boolean;
  approvalPermissions: boolean;
}

interface LegacyOrNewPermissionsInput {
  schoolFees?: boolean;
  otherIncome?: boolean;
  expenses?: boolean;
  budgets?: boolean;
  stockInventory?: boolean;
  financialAccounts?: boolean;
  schoolFeesRegistration?: boolean;
  incomeRegistration?: boolean;
  expenseRegistration?: boolean;
  budgetManagement?: boolean;
  stockManagement?: boolean;
  salaryManagement?: boolean;
  financialReportsAccess?: boolean;
  approvalPermissions?: boolean;
  cashAndBankManagement?: boolean;
}

interface AccountingSettingsDoc {
  accountingMode?: "term_billing" | "cash_only" | string;
  currencyLabel?: string;
  currencyCode?: string;
  currentAcademicYear?: string;
  currentTerm?: string;
  terms?: string[];
  academicYears?: string[];
  accounts?: AccountingAccountItem[];
  categories?: AccountingRulesConfig["categories"];
  feeRules?: AccountingRulesConfig["feeRules"];
  periodDataByKey?: AccountingRulesConfig["periodDataByKey"];
  budgetRules?: Partial<BudgetRulesConfig>;
  stockRules?: Partial<StockRulesConfig>;
  stockItems?: AccountingRulesConfig["stockItems"];
  defaultAccountantPermissions?: Partial<LegacyOrNewPermissionsInput>;
  expenseApprovalThreshold?: number;
  preventPermanentDelete?: boolean;
  allowVariableServiceFees?: boolean;
  allowMultiChildDiscounts?: boolean;
  multiChildMinChildren?: number;
  defaultSiblingDiscountPercent?: number;
  allowNewLearnerFees?: boolean;
  allowStudentAddons?: boolean;
  allowBoardingDaySplit?: boolean;
  allowScholarshipsExemptions?: boolean;
  updatedAt?: string;
}

interface LedgerTxRecord {
  id: string;
  kind: "fee" | "income" | "expense" | "reversal";
  amount: number;
  description: string;
  accountantId?: string;
  accountantName?: string;
  accountantEmail?: string;
  accountantPhone?: string;
  status?: "approved" | "pending" | "rejected" | string;
  term?: string;
  academicYear?: string;
  createdAt: string;
  dateKey: string;
}

interface FinanceSessionData {
  schoolId?: string;
  schoolName?: string;
  portal?: string;
  staffId?: string;
  accountantId?: string;
  id?: string;
  uid?: string;
  staffName?: string;
  fullName?: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  roleTitle?: string;
  permissions?: Partial<LegacyOrNewPermissionsInput>;
  photoUrl?: string;
  idNumber?: string;
  loggedInAt?: string;
}

interface StaffOrEmployeeProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  photoUrl: string;
}

export interface AccountantRoomProps {
  schoolId: string;
  tenantKey: string;
  roomKey: WorkingSectionKey;
  mode: WorkingSectionKey;
  academicYear: string;
  term: string;
  currencyLabel: string;
  lang: UiLang;
  accountant: AccountantStaffMember | null;
  permissions: EffectiveAccountantPermissions;
  rules: AccountingSettingsDoc | null;
  budgetRules: BudgetRulesConfig;
  stockRules: StockRulesConfig;
  transactions: LedgerTxRecord[];
  onNotify: (msg: string, isError?: boolean) => void;
  onCloseRoom: () => void;
}

function normalizeAssignPermissions(
  raw?: Partial<LegacyOrNewPermissionsInput> | null
): AccountantPermissions {
  const p = (raw || {}) as Record<string, unknown>;
  return {
    schoolFees: Boolean(p.schoolFees ?? p.schoolFeesRegistration ?? true),
    otherIncome: Boolean(p.otherIncome ?? p.incomeRegistration ?? true),
    expenses: Boolean(p.expenses ?? p.expenseRegistration ?? false),
    budgets: Boolean(p.budgets ?? p.budgetManagement ?? false),
    stockInventory: Boolean(p.stockInventory ?? p.stockManagement ?? false),
    financialAccounts: Boolean(
      p.financialAccounts ?? p.cashAndBankManagement ?? false
    ),
  };
}

function buildEffectivePermissions(
  sessionPerms?: Partial<LegacyOrNewPermissionsInput> | null,
  docPerms?: Partial<LegacyOrNewPermissionsInput> | null,
  defaultPerms?: Partial<LegacyOrNewPermissionsInput> | null
): EffectiveAccountantPermissions {
  const s = (sessionPerms || {}) as Record<string, unknown>;
  const d = (docPerms || {}) as Record<string, unknown>;
  const def = (defaultPerms || {}) as Record<string, unknown>;

  return {
    schoolFees: Boolean(
      s.schoolFees ??
        s.schoolFeesRegistration ??
        d.schoolFees ??
        d.schoolFeesRegistration ??
        true
    ),
    otherIncome: Boolean(
      s.otherIncome ??
        s.incomeRegistration ??
        d.otherIncome ??
        d.incomeRegistration ??
        true
    ),
    expenses: Boolean(
      s.expenses ??
        s.expenseRegistration ??
        d.expenses ??
        d.expenseRegistration ??
        false
    ),
    budgets: Boolean(
      s.budgets ??
        s.budgetManagement ??
        d.budgets ??
        d.budgetManagement ??
        def.budgets ??
        def.budgetManagement ??
        false
    ),
    stockInventory: Boolean(
      s.stockInventory ??
        s.stockManagement ??
        d.stockInventory ??
        d.stockManagement ??
        def.stockInventory ??
        def.stockManagement ??
        false
    ),
    financialAccounts: Boolean(
      s.financialAccounts ??
        s.cashAndBankManagement ??
        d.financialAccounts ??
        d.cashAndBankManagement ??
        false
    ),
    salaryManagement: Boolean(
      s.salaryManagement ?? d.salaryManagement ?? def.salaryManagement ?? false
    ),
    financialReportsAccess: Boolean(
      s.financialReportsAccess ??
        d.financialReportsAccess ??
        def.financialReportsAccess ??
        false
    ),
    approvalPermissions: Boolean(
      s.approvalPermissions ??
        d.approvalPermissions ??
        def.approvalPermissions ??
        false
    ),
  };
}

const DEFAULT_TERMS = ["Term 1", "Term 2", "Term 3"];
const DEFAULT_ACADEMIC_YEARS = [
  "2025-2026",
  "2026-2027",
  "2027-2028",
  "2028-2029",
  "2029-2030",
];
const DEFAULT_BUDGET_RULES: BudgetRulesConfig = {
  visibilityMode: "permitted_accountants",
  enforceCategoryLimits: true,
  overrunMode: "warn",
  requireOverrunApproval: true,
  allowBudgetTransfers: false,
  alertThresholdPercent: 80,
};
const DEFAULT_STOCK_RULES: StockRulesConfig = {
  trackStockLevels: true,
  preventNegativeStock: true,
  requireAdjustmentApproval: true,
  lowStockAlertsEnabled: true,
  autoDeductOnUniformOrSupplyIssue: false,
};

const PAGE_COPY: Record<
  UiLang,
  {
    portalSubtitle: string;
    roomsMenuLabel: string;
    lockedNotice: string;
    budgetAdminOnlyNotice: string;
    sectionSchoolFees: string;
    sectionSchoolFeesDesc: string;
    sectionOtherIncome: string;
    sectionOtherIncomeDesc: string;
    sectionExpenses: string;
    sectionExpensesDesc: string;
    sectionBudgets: string;
    sectionBudgetsDesc: string;
    sectionStock: string;
    sectionStockDesc: string;
    sectionAccounts: string;
    sectionAccountsDesc: string;
    sectionMyTransactions: string;
    sectionMyTransactionsDesc: string;
    lockedTag: string;
    adminOnlyTag: string;
    activeSectionBanner: string;
    closeRoomBtn: string;
    workingAccountEyebrow: string;
    defaultCashAccountName: string;
    illustrativeNote: string;
    noCashPermissionNote: string;
    todaysCollections: string;
    transactionsToday: string;
    pendingSubmissions: string;
    approvedToday: string;
    periodLabel: string;
    termLabel: string;
    termSavedMsg: string;
    yearSavedMsg: string;
    languageLabel: string;
    recentFeedTitle: string;
    noRecentFeed: string;
    logoutBtn: string;
  }
> = {
  en: {
    portalSubtitle: "Accountant Workspace & Live Ledger Overview",
    roomsMenuLabel: "Rooms",
    lockedNotice: "Restricted by your accountant role permissions",
    budgetAdminOnlyNotice: "Budget viewing is currently set to Admin / School Owner only",
    sectionSchoolFees: "School Fees",
    sectionSchoolFeesDesc: "Term fees, learner balances & receipts",
    sectionOtherIncome: "Other Income",
    sectionOtherIncomeDesc: "Non-tuition receipts & sub-items",
    sectionExpenses: "Expenses",
    sectionExpensesDesc: "Budgeted expenditures & approvals",
    sectionBudgets: "Budgets",
    sectionBudgetsDesc: "Category budget limits & utilization",
    sectionStock: "Stock & Inventory",
    sectionStockDesc: "Stock items, balances & reorder levels",
    sectionAccounts: "Financial Accounts",
    sectionAccountsDesc: "Cash, bank & mobile money accounts",
    sectionMyTransactions: "My Transactions",
    sectionMyTransactionsDesc: "My recent entries, status & audit trail",
    lockedTag: "Locked",
    adminOnlyTag: "Admin Only",
    activeSectionBanner: "Active Room",
    closeRoomBtn: "Close Room",
    workingAccountEyebrow: "MY WORKING ACCOUNT",
    defaultCashAccountName: "School Cash Account",
    illustrativeNote: "Live & opening balance · Subject to permissions",
    noCashPermissionNote: "Cash & bank balance hidden by permission rules",
    todaysCollections: "Today's collections",
    transactionsToday: "Transactions today",
    pendingSubmissions: "Pending submissions",
    approvedToday: "Approved today",
    periodLabel: "Year",
    termLabel: "Term",
    termSavedMsg: "Term updated and saved.",
    yearSavedMsg: "Academic year updated and saved.",
    languageLabel: "Language",
    recentFeedTitle: "My Recent Ledger & Activity Log",
    noRecentFeed: "No ledger entries recorded for this term yet.",
    logoutBtn: "Sign Out",
  },
  fr: {
    portalSubtitle: "Espace Comptable & Aperçu Financier",
    roomsMenuLabel: "Salons",
    lockedNotice: "Restreint par les permissions de votre rôle",
    budgetAdminOnlyNotice: "La consultation du budget est réservée à l'Administrateur / Propriétaire",
    sectionSchoolFees: "Frais Scolaires",
    sectionSchoolFeesDesc: "Frais trimestriels, soldes & paiements",
    sectionOtherIncome: "Autres Revenus",
    sectionOtherIncomeDesc: "Recettes hors frais & sous-rubriques",
    sectionExpenses: "Dépenses",
    sectionExpensesDesc: "Dépenses budgétaires & validations",
    sectionBudgets: "Budgets",
    sectionBudgetsDesc: "Limites budgétaires & suivi",
    sectionStock: "Stock & Inventaire",
    sectionStockDesc: "Articles en stock, quantités & seuils",
    sectionAccounts: "Comptes Financiers",
    sectionAccountsDesc: "Caisses, banques & mobile money",
    sectionMyTransactions: "Mes Transactions",
    sectionMyTransactionsDesc: "Mes écritures récentes, statut & historique",
    lockedTag: "Bloqué",
    adminOnlyTag: "Admin Seul",
    activeSectionBanner: "Salle Active",
    closeRoomBtn: "Fermer",
    workingAccountEyebrow: "MON COMPTE DE TRAVAIL",
    defaultCashAccountName: "Caisse Principale de l'École",
    illustrativeNote: "Solde initial & mouvements · Selon permissions",
    noCashPermissionNote: "Solde caisse/banque masqué par les permissions",
    todaysCollections: "Encaissements du jour",
    transactionsToday: "Transactions aujourd'hui",
    pendingSubmissions: "En attente de validation",
    approvedToday: "Approuvées aujourd'hui",
    periodLabel: "Année",
    termLabel: "Trimestre",
    termSavedMsg: "Période mise à jour et enregistrée.",
    yearSavedMsg: "Année académique mise à jour et enregistrée.",
    languageLabel: "Langue",
    recentFeedTitle: "Mon Journal & Activités Récentes",
    noRecentFeed: "Aucune écriture enregistrée pour cette période.",
    logoutBtn: "Déconnexion",
  },
};

function resolveRoomComponent(
  mod: Record<string, unknown>,
  fallbackLabel: string
): React.ComponentType<AccountantRoomProps> {
  const candidate =
    mod.default ||
    Object.values(mod).find((val) => typeof val === "function");
  if (typeof candidate === "function") {
    return candidate as React.ComponentType<AccountantRoomProps>;
  }
  return function PlaceholderRoom({ roomKey }: AccountantRoomProps) {
    return (
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs sm:text-sm text-amber-950 font-semibold">
        {fallbackLabel} ({roomKey}) is ready to be populated in{" "}
        <code className="font-mono">components/accountant-portal/</code>.
      </div>
    );
  };
}

const IncomeFeesRoomComp = resolveRoomComponent(
  IncomeFeesModule as Record<string, unknown>,
  "Income & Fees Room"
);
const ExpensesRoomComp = resolveRoomComponent(
  ExpensesModule as Record<string, unknown>,
  "Expenses Room"
);
const BudgetRoomComp = resolveRoomComponent(
  BudgetModule as Record<string, unknown>,
  "Budget Room"
);
const StockRoomComp = resolveRoomComponent(
  StockModule as Record<string, unknown>,
  "Stock Room"
);
const AccountsRoomComp = resolveRoomComponent(
  AccountsModule as Record<string, unknown>,
  "Financial Accounts Room"
);

function normalizeSchoolKey(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}
function normalizeText(raw?: string): string {
  return String(raw || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}
function normalizePhoneDigits(raw?: string): string {
  return String(raw || "")
    .replace(/\D+/g, "")
    .trim();
}
function resolveLang(raw?: string): UiLang {
  const clean = String(raw || "en")
    .trim()
    .toLowerCase();
  if (clean === "fr" || clean.startsWith("fr")) return "fr";
  return "en";
}
function toLocalDateKey(isoOrDate?: string): string {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function normalizeTxKind(raw: unknown): LedgerTxRecord["kind"] {
  const k = String(raw || "").toLowerCase();
  if (k === "fee" || k === "school_fee" || k === "fees" || k === "tuition") {
    return "fee";
  }
  if (k === "expense" || k === "expenditure" || k === "outflow") {
    return "expense";
  }
  if (k === "reversal" || k === "correction" || k === "refund") {
    return "reversal";
  }
  return "income";
}
function parseTxDoc(
  docId: string,
  data: Record<string, unknown>
): LedgerTxRecord | null {
  const amount = Number(
    data.amount ?? data.totalAmount ?? data.paidAmount ?? data.value ?? 0
  );
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const createdAt = String(
    data.createdAt || data.timestamp || data.date || new Date().toISOString()
  );
  const dateKey = String(data.dateKey || toLocalDateKey(createdAt));
  const rawKind =
    data.kind ||
    data.type ||
    data.entryType ||
    data.categoryType ||
    "income";
  const description = String(
    data.description ||
      data.title ||
      data.reason ||
      data.studentName ||
      data.categoryName ||
      "Ledger entry"
  ).trim();
  const status = String(
    data.status || data.approvalStatus || "approved"
  ).toLowerCase();
  return {
    id: docId,
    kind: normalizeTxKind(rawKind),
    amount: safeAmount,
    description,
    accountantId:
      String(data.accountantId || data.recordedById || data.staffId || "").trim() ||
      undefined,
    accountantName:
      String(
        data.accountantName || data.recordedByName || data.staffName || ""
      ).trim() || undefined,
    accountantEmail:
      String(
        data.accountantEmail || data.recordedByEmail || data.email || ""
      ).trim() || undefined,
    accountantPhone:
      String(
        data.accountantPhone || data.recordedByPhone || data.phone || ""
      ).trim() || undefined,
    status,
    term: data.term ? String(data.term) : undefined,
    academicYear: data.academicYear ? String(data.academicYear) : undefined,
    createdAt,
    dateKey,
  };
}
function extractPhoto(obj?: Record<string, unknown> | null): string {
  if (!obj) return "";
  const candidate =
    obj.photoUrl ||
    obj.photoURL ||
    obj.photoBase64 ||
    obj.avatarUrl ||
    obj.image ||
    obj.profilePhoto ||
    "";
  return typeof candidate === "string" ? candidate.trim() : "";
}
function readFinanceSessionFromStorage(
  cleanSchoolKey: string
): FinanceSessionData | null {
  if (typeof window === "undefined") return null;
  const keys = cleanSchoolKey
    ? [`finance_session_${cleanSchoolKey}`, "finance_session"]
    : ["finance_session"];
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") continue;
      const rawObj =
        "user" in parsed && parsed.user && typeof parsed.user === "object"
          ? (parsed.user as Record<string, unknown>)
          : (parsed as Record<string, unknown>);
      const session = rawObj as FinanceSessionData;
      if (
        session.staffId ||
        session.accountantId ||
        session.id ||
        session.uid ||
        session.email ||
        session.phone ||
        session.staffName ||
        session.fullName ||
        session.name
      ) {
        return {
          ...session,
          photoUrl: extractPhoto(rawObj),
        };
      }
    } catch {
      // ignore malformed storage entry
    }
  }
  return null;
}

function SchoolFinanceWorkspaceContent() {
  const params = useParams<{ schoolId?: string }>();
  const router = useRouter();
  const rawSchoolParam = useMemo(() => {
    const p = params?.schoolId;
    if (Array.isArray(p)) return p[0] || "";
    return p ? decodeURIComponent(String(p)) : "";
  }, [params]);
  const cleanSchoolKey = useMemo(
    () => normalizeSchoolKey(rawSchoolParam),
    [rawSchoolParam]
  );
  const [lang, setLang] = useState<UiLang>("en");
  const [schoolDoc, setSchoolDoc] = useState<SchoolSettingsDoc | null>(null);
  const [localSchoolCache, setLocalSchoolCache] = useState<{
    name?: string;
    motto?: string;
    slogan?: string;
    logo?: string;
    yearsList?: string[];
    year?: string;
    term?: string;
  }>({});
  const [settings, setSettings] = useState<AccountingSettingsDoc | null>(null);
  const [allAccountants, setAllAccountants] = useState<AccountantStaffMember[]>(
    []
  );
  const [staffProfiles, setStaffProfiles] = useState<StaffOrEmployeeProfile[]>(
    []
  );
  const [financeSession, setFinanceSession] =
    useState<FinanceSessionData | null>(() =>
      typeof window === "undefined" ? null : readFinanceSessionFromStorage("")
    );
  const [roomsMenuOpen, setRoomsMenuOpen] = useState<boolean>(false);
  const [activeSection, setActiveSection] =
    useState<WorkingSectionKey | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{
    message: string;
    isError: boolean;
  } | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<string>("Term 1");
  const [selectedAcademicYear, setSelectedAcademicYear] =
    useState<string>("");
  const [savingTerm, setSavingTerm] = useState<boolean>(false);
  const [savingYear, setSavingYear] = useState<boolean>(false);
  const [ledgerRecords, setLedgerRecords] = useState<LedgerTxRecord[]>([]);
  const [feePayments, setFeePayments] = useState<LedgerTxRecord[]>([]);
  const [expenseItems, setExpenseItems] = useState<LedgerTxRecord[]>([]);
  const roomsMenuRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setBannerNotice({ message: msg, isError });
  }, []);

  useEffect(() => {
    if (!roomsMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        roomsMenuRef.current &&
        !roomsMenuRef.current.contains(e.target as Node)
      ) {
        setRoomsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [roomsMenuOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const qLang = sp.get("lang");
    if (qLang) {
      setLang(resolveLang(qLang));
      return;
    }
    const storedLang =
      localStorage.getItem("school_portal_lang") ||
      localStorage.getItem("preferred_lang");
    if (storedLang) {
      setLang(resolveLang(storedLang));
    }
  }, []);

  useEffect(() => {
    const found = readFinanceSessionFromStorage(cleanSchoolKey);
    if (found) {
      setFinanceSession(found);
    }
  }, [cleanSchoolKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !cleanSchoolKey) return;
    const readSchoolLocal = () => {
      let parsedYears: string[] | undefined;
      const rawYears = localStorage.getItem(
        `school_academic_years_list_${cleanSchoolKey}`
      );
      if (rawYears) {
        try {
          const arr = JSON.parse(rawYears);
          if (Array.isArray(arr)) {
            parsedYears = arr.map(String).filter((y) => y && y !== "ADD_NEW");
          }
        } catch {
          // ignore
        }
      }
      const savedYear =
        localStorage.getItem(`school_academic_year_${cleanSchoolKey}`) ||
        undefined;
      const savedTerm =
        localStorage.getItem(`school_active_term_${cleanSchoolKey}`) ||
        undefined;
      setLocalSchoolCache({
        name:
          localStorage.getItem(`school_name_${cleanSchoolKey}`) || undefined,
        motto:
          localStorage.getItem(`school_motto_${cleanSchoolKey}`) || undefined,
        slogan:
          localStorage.getItem(`school_slogan_${cleanSchoolKey}`) || undefined,
        logo:
          localStorage.getItem(`school_logo_base64_${cleanSchoolKey}`) ||
          undefined,
        yearsList: parsedYears,
        year: savedYear,
        term: savedTerm,
      });
      if (savedYear) setSelectedAcademicYear(savedYear);
      if (savedTerm) setSelectedTerm(savedTerm);
    };
    readSchoolLocal();
    window.addEventListener("schoolSettingsUpdated", readSchoolLocal);
    return () =>
      window.removeEventListener("schoolSettingsUpdated", readSchoolLocal);
  }, [cleanSchoolKey]);

  useEffect(() => {
    if (!cleanSchoolKey) {
      setSchoolDoc(null);
      return;
    }
    const schoolRef = doc(db, "schools", cleanSchoolKey);
    const unsub = onSnapshot(
      schoolRef,
      (snap) => {
        if (!snap.exists()) {
          setSchoolDoc(null);
          return;
        }
        const data = (snap.data() || {}) as SchoolSettingsDoc;
        setSchoolDoc(data);
        const activeYr = String(
          data.academicYear || data.currentAcademicYear || ""
        ).trim();
        if (activeYr) {
          setSelectedAcademicYear(activeYr);
        }
        const activeTr = String(
          data.activeTerm || data.currentTerm || ""
        ).trim();
        if (activeTr) {
          setSelectedTerm(activeTr);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [cleanSchoolKey]);

  useEffect(() => {
    if (!cleanSchoolKey) {
      setSettings(null);
      return;
    }
    const settingsRef = doc(db, "accounting_settings", cleanSchoolKey);
    const unsub = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as AccountingSettingsDoc;
          setSettings(data);
        } else {
          setSettings(null);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [cleanSchoolKey]);

  const fallbackSchoolName = useMemo(() => {
    if (!rawSchoolParam) return "School Finance";
    return rawSchoolParam
      .split("-")
      .filter(Boolean)
      .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }, [rawSchoolParam]);

  const schoolBranding = useMemo(() => {
    const name = String(
      schoolDoc?.schoolName ||
        schoolDoc?.name ||
        localSchoolCache.name ||
        fallbackSchoolName
    ).trim();
    const logoUrl = String(
      schoolDoc?.logoBase64 ||
        schoolDoc?.logoUrl ||
        schoolDoc?.logoSrc ||
        schoolDoc?.logo ||
        localSchoolCache.logo ||
        ""
    ).trim();
    const motto = String(
      schoolDoc?.schoolMotto ??
        schoolDoc?.motto ??
        localSchoolCache.motto ??
        ""
    ).trim();
    const slogan = String(
      schoolDoc?.schoolSlogan ??
        schoolDoc?.slogan ??
        localSchoolCache.slogan ??
        ""
    ).trim();
    return { name, logoUrl, motto, slogan };
  }, [schoolDoc, localSchoolCache, fallbackSchoolName]);

  const availableAcademicYears = useMemo(() => {
    const years = new Set<string>();
    const addItems = (list?: unknown) => {
      if (!Array.isArray(list)) return;
      list.forEach((item) => {
        const clean = String(item || "").trim();
        if (clean && clean !== "ADD_NEW") years.add(clean);
      });
    };
    addItems(schoolDoc?.academicYearsList);
    addItems(localSchoolCache.yearsList);
    addItems(schoolDoc?.academicYears);
    addItems(settings?.academicYears);
    const docYr = String(
      schoolDoc?.academicYear ||
        schoolDoc?.currentAcademicYear ||
        localSchoolCache.year ||
        settings?.currentAcademicYear ||
        ""
    ).trim();
    if (docYr) years.add(docYr);
    if (years.size === 0) {
      DEFAULT_ACADEMIC_YEARS.forEach((y) => years.add(y));
    }
    if (selectedAcademicYear.trim()) {
      years.add(selectedAcademicYear.trim());
    }
    return Array.from(years);
  }, [schoolDoc, localSchoolCache, settings, selectedAcademicYear]);

  const activeAcademicYear = useMemo(() => {
    if (selectedAcademicYear.trim()) return selectedAcademicYear.trim();
    const fromDoc = String(
      schoolDoc?.academicYear ||
        schoolDoc?.currentAcademicYear ||
        localSchoolCache.year ||
        settings?.currentAcademicYear ||
        ""
    ).trim();
    if (fromDoc) return fromDoc;
    return availableAcademicYears[0] || "2026-2027";
  }, [
    selectedAcademicYear,
    schoolDoc,
    localSchoolCache,
    settings,
    availableAcademicYears,
  ]);

  const availableTerms = useMemo(() => {
    const merged = new Set<string>(DEFAULT_TERMS);
    if (Array.isArray(settings?.terms)) {
      settings.terms.forEach((tr) => {
        const clean = String(tr || "").trim();
        if (clean) merged.add(clean);
      });
    }
    const activeTr = String(
      schoolDoc?.activeTerm ||
        schoolDoc?.currentTerm ||
        localSchoolCache.term ||
        settings?.currentTerm ||
        ""
    ).trim();
    if (activeTr) merged.add(activeTr);
    if (selectedTerm.trim()) merged.add(selectedTerm.trim());
    return Array.from(merged);
  }, [schoolDoc, localSchoolCache, settings, selectedTerm]);

  const persistAcademicYearChange = useCallback(
    async (nextYearRaw: string) => {
      const nextYear = nextYearRaw.trim();
      if (!nextYear) return;
      setSelectedAcademicYear(nextYear);
      if (typeof window !== "undefined" && cleanSchoolKey) {
        localStorage.setItem(
          `school_academic_year_${cleanSchoolKey}`,
          nextYear
        );
      }
      if (!cleanSchoolKey) return;
      setSavingYear(true);
      try {
        const nextYearsList = Array.from(
          new Set<string>([
            ...(schoolDoc?.academicYearsList || []),
            ...(localSchoolCache.yearsList || []),
            ...DEFAULT_ACADEMIC_YEARS,
            nextYear,
          ])
        ).filter((y) => y !== "ADD_NEW");
        await setDoc(
          doc(db, "schools", cleanSchoolKey),
          {
            academicYear: nextYear,
            academicYearsList: nextYearsList,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        await setDoc(
          doc(db, "accounting_settings", cleanSchoolKey),
          {
            currentAcademicYear: nextYear,
            academicYears: nextYearsList,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        notify(PAGE_COPY[lang].yearSavedMsg, false);
      } catch {
        notify("Could not save academic year to Firestore.", true);
      } finally {
        setSavingYear(false);
      }
    },
    [cleanSchoolKey, schoolDoc, localSchoolCache, lang, notify]
  );

  const persistTermChange = useCallback(
    async (nextTermRaw: string) => {
      const nextTerm = nextTermRaw.trim();
      if (!nextTerm) return;
      setSelectedTerm(nextTerm);
      if (typeof window !== "undefined" && cleanSchoolKey) {
        localStorage.setItem(`school_active_term_${cleanSchoolKey}`, nextTerm);
      }
      if (!cleanSchoolKey) return;
      setSavingTerm(true);
      try {
        await setDoc(
          doc(db, "schools", cleanSchoolKey),
          {
            activeTerm: nextTerm,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        await setDoc(
          doc(db, "accounting_settings", cleanSchoolKey),
          {
            currentTerm: nextTerm,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        notify(PAGE_COPY[lang].termSavedMsg, false);
      } catch {
        notify("Could not save term to Firestore.", true);
      } finally {
        setSavingTerm(false);
      }
    },
    [cleanSchoolKey, lang, notify]
  );

  useEffect(() => {
    if (!cleanSchoolKey) {
      setAllAccountants([]);
      return;
    }
    const accCol = collection(db, "schools", cleanSchoolKey, "accountants");
    const unsub = onSnapshot(
      accCol,
      (snap) => {
        const list: AccountantStaffMember[] = snap.docs.map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const perms = raw.permissions as
            | Partial<LegacyOrNewPermissionsInput>
            | undefined;
          const accLog = (raw.accountability || {}) as Record<string, unknown>;
          return {
            id: String(raw.id || d.id),
            staffSourceId: raw.staffSourceId
              ? String(raw.staffSourceId)
              : undefined,
            fullName: String(raw.fullName || raw.name || "").trim(),
            phone: String(raw.phone || raw.phoneNumber || "").trim(),
            emailOrUsername: String(
              raw.emailOrUsername || raw.email || ""
            ).trim(),
            roleTitle: String(
              raw.roleTitle || raw.role || "School Accountant"
            ).trim(),
            accountantPassword: String(
              raw.accountantPassword || raw.password || ""
            ),
            status: raw.status === "inactive" ? "inactive" : "active",
            permissions: normalizeAssignPermissions(perms),
            accountability: {
              transactionsHandled: Number(accLog.transactionsHandled ?? 0) || 0,
              dailyActivitiesCount:
                Number(accLog.dailyActivitiesCount ?? 0) || 0,
              totalMoneyRegistered:
                Number(accLog.totalMoneyRegistered ?? 0) || 0,
              expensesRegistered: Number(accLog.expensesRegistered ?? 0) || 0,
              correctionsAndReversals:
                Number(accLog.correctionsAndReversals ?? 0) || 0,
              lastLoginAt: String(
                accLog.lastLoginAt || new Date().toISOString()
              ),
              lastAccessIpOrDevice: String(
                accLog.lastAccessIpOrDevice || "Web Portal"
              ),
              recentActions: Array.isArray(accLog.recentActions)
                ? (accLog.recentActions as AccountantStaffMember["accountability"]["recentActions"])
                : [],
            },
            createdAt: String(raw.createdAt || new Date().toISOString()),
            updatedAt: String(raw.updatedAt || new Date().toISOString()),
          };
        });
        setAllAccountants(
          list.filter(
            (m) => Boolean(m.fullName || m.emailOrUsername || m.phone)
          )
        );
      },
      () => {}
    );
    return () => unsub();
  }, [cleanSchoolKey]);

  useEffect(() => {
    if (!cleanSchoolKey) {
      setStaffProfiles([]);
      return;
    }
    const byKey = new Map<string, StaffOrEmployeeProfile>();
    const syncProfiles = () => {
      setStaffProfiles(Array.from(byKey.values()));
    };
    const mergeCollection = (colName: string) =>
      onSnapshot(
        collection(db, "schools", cleanSchoolKey, colName),
        (snap) => {
          snap.docs.forEach((d) => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            const profile: StaffOrEmployeeProfile = {
              id: String(raw.id || d.id),
              fullName: String(raw.fullName || raw.name || "").trim(),
              email: String(raw.email || raw.emailOrUsername || "").trim(),
              phone: String(raw.phone || raw.phoneNumber || "").trim(),
              role: String(raw.role || raw.roleTitle || "").trim(),
              photoUrl: extractPhoto(raw),
            };
            const mapKey =
              normalizeText(profile.email) ||
              normalizePhoneDigits(profile.phone) ||
              normalizeText(profile.id);
            if (mapKey) {
              const existing = byKey.get(mapKey);
              byKey.set(mapKey, {
                ...existing,
                ...profile,
                photoUrl: profile.photoUrl || existing?.photoUrl || "",
              });
            }
          });
          syncProfiles();
        },
        () => {}
      );
    const unsubStaff = mergeCollection("staff");
    const unsubEmployees = mergeCollection("otherEmployees");
    return () => {
      unsubStaff();
      unsubEmployees();
    };
  }, [cleanSchoolKey]);

  useEffect(() => {
    if (!cleanSchoolKey) {
      setLedgerRecords([]);
      return;
    }
    const txCol = collection(
      db,
      "schools",
      cleanSchoolKey,
      "financialTransactions"
    );
    const unsub = onSnapshot(
      txCol,
      (snap) => {
        const parsed = snap.docs
          .map((d) =>
            parseTxDoc(d.id, (d.data() || {}) as Record<string, unknown>)
          )
          .filter((item): item is LedgerTxRecord => Boolean(item))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setLedgerRecords(parsed);
      },
      () => {}
    );
    return () => unsub();
  }, [cleanSchoolKey]);

  useEffect(() => {
    if (!cleanSchoolKey) {
      setFeePayments([]);
      setExpenseItems([]);
      return;
    }
    const feeCol = collection(db, "schools", cleanSchoolKey, "feePayments");
    const unsubFees = onSnapshot(
      feeCol,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            return parseTxDoc(d.id, { ...raw, kind: "fee" });
          })
          .filter((x): x is LedgerTxRecord => Boolean(x));
        setFeePayments(list);
      },
      () => {}
    );
    const expCol = collection(db, "schools", cleanSchoolKey, "expenses");
    const unsubExp = onSnapshot(
      expCol,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            return parseTxDoc(d.id, { ...raw, kind: "expense" });
          })
          .filter((x): x is LedgerTxRecord => Boolean(x));
        setExpenseItems(list);
      },
      () => {}
    );
    return () => {
      unsubFees();
      unsubExp();
    };
  }, [cleanSchoolKey]);

  const t = PAGE_COPY[lang];

  const currencyLabel = useMemo(() => {
    const fromSettings = (
      settings?.currencyLabel ||
      settings?.currencyCode ||
      schoolDoc?.currencyLabel ||
      schoolDoc?.currencyCode ||
      ""
    ).trim();
    return fromSettings || "RWF";
  }, [settings, schoolDoc]);

  const budgetRules: BudgetRulesConfig = useMemo(() => {
    const raw = settings?.budgetRules;
    return {
      visibilityMode:
        raw?.visibilityMode === "admin_only"
          ? "admin_only"
          : "permitted_accountants",
      enforceCategoryLimits:
        raw?.enforceCategoryLimits === undefined
          ? DEFAULT_BUDGET_RULES.enforceCategoryLimits
          : Boolean(raw.enforceCategoryLimits),
      overrunMode: raw?.overrunMode === "block" ? "block" : "warn",
      requireOverrunApproval:
        raw?.requireOverrunApproval === undefined
          ? DEFAULT_BUDGET_RULES.requireOverrunApproval
          : Boolean(raw.requireOverrunApproval),
      allowBudgetTransfers:
        raw?.allowBudgetTransfers === undefined
          ? DEFAULT_BUDGET_RULES.allowBudgetTransfers
          : Boolean(raw.allowBudgetTransfers),
      alertThresholdPercent: Math.min(
        100,
        Math.max(
          1,
          Number(
            raw?.alertThresholdPercent ??
              DEFAULT_BUDGET_RULES.alertThresholdPercent
          ) || 80
        )
      ),
    };
  }, [settings]);

  const stockRules: StockRulesConfig = useMemo(() => {
    const raw = settings?.stockRules;
    return {
      trackStockLevels:
        raw?.trackStockLevels === undefined
          ? DEFAULT_STOCK_RULES.trackStockLevels
          : Boolean(raw.trackStockLevels),
      preventNegativeStock:
        raw?.preventNegativeStock === undefined
          ? DEFAULT_STOCK_RULES.preventNegativeStock
          : Boolean(raw.preventNegativeStock),
      requireAdjustmentApproval:
        raw?.requireAdjustmentApproval === undefined
          ? DEFAULT_STOCK_RULES.requireAdjustmentApproval
          : Boolean(raw.requireAdjustmentApproval),
      lowStockAlertsEnabled:
        raw?.lowStockAlertsEnabled === undefined
          ? DEFAULT_STOCK_RULES.lowStockAlertsEnabled
          : Boolean(raw.lowStockAlertsEnabled),
      autoDeductOnUniformOrSupplyIssue:
        raw?.autoDeductOnUniformOrSupplyIssue === undefined
          ? DEFAULT_STOCK_RULES.autoDeductOnUniformOrSupplyIssue
          : Boolean(raw.autoDeductOnUniformOrSupplyIssue),
    };
  }, [settings]);

  const matchedAccountantDoc = useMemo(() => {
    if (!financeSession) return null;
    const sIds = new Set<string>(
      [
        financeSession.staffId,
        financeSession.accountantId,
        financeSession.id,
        financeSession.uid,
      ]
        .map((v) => normalizeText(v))
        .filter(Boolean)
    );
    const sEmail = normalizeText(financeSession.email || "");
    const sPhone = normalizePhoneDigits(financeSession.phone || "");
    return (
      allAccountants.find((acc) => {
        const accIds = [acc.id, acc.staffSourceId]
          .map((v) => normalizeText(v))
          .filter(Boolean);
        const accEmail = normalizeText(acc.emailOrUsername);
        const accPhone = normalizePhoneDigits(acc.phone);
        if (accIds.some((id) => sIds.has(id))) return true;
        if (sEmail && accEmail && accEmail === sEmail) return true;
        if (sPhone && accPhone && accPhone === sPhone) return true;
        return false;
      }) || null
    );
  }, [financeSession, allAccountants]);

  const effectivePermissions: EffectiveAccountantPermissions = useMemo(() => {
    if (!financeSession && !matchedAccountantDoc) {
      return {
        schoolFees: false,
        otherIncome: false,
        expenses: false,
        budgets: false,
        stockInventory: false,
        financialAccounts: false,
        salaryManagement: false,
        financialReportsAccess: false,
        approvalPermissions: false,
      };
    }
    return buildEffectivePermissions(
      financeSession?.permissions,
      matchedAccountantDoc?.permissions,
      settings?.defaultAccountantPermissions
    );
  }, [financeSession, matchedAccountantDoc, settings]);

  const loggedInAccountant = useMemo(() => {
    if (!financeSession) return null;
    const sessionName = String(
      financeSession.staffName ||
        financeSession.fullName ||
        financeSession.name ||
        ""
    ).trim();
    const assignPerms: AccountantPermissions = {
      schoolFees: effectivePermissions.schoolFees,
      otherIncome: effectivePermissions.otherIncome,
      expenses: effectivePermissions.expenses,
      budgets: effectivePermissions.budgets,
      stockInventory: effectivePermissions.stockInventory,
      financialAccounts: effectivePermissions.financialAccounts,
    };
    return {
      id: String(
        matchedAccountantDoc?.id ||
          financeSession.staffId ||
          financeSession.accountantId ||
          financeSession.id ||
          financeSession.email ||
          "accountant"
      ),
      staffSourceId: matchedAccountantDoc?.staffSourceId,
      fullName:
        matchedAccountantDoc?.fullName ||
        sessionName ||
        financeSession.email ||
        "Accountant",
      phone: matchedAccountantDoc?.phone || financeSession.phone || "",
      emailOrUsername:
        matchedAccountantDoc?.emailOrUsername || financeSession.email || "",
      roleTitle:
        matchedAccountantDoc?.roleTitle ||
        financeSession.roleTitle ||
        financeSession.role ||
        "School Accountant",
      accountantPassword: matchedAccountantDoc?.accountantPassword || "",
      status: matchedAccountantDoc?.status || "active",
      permissions: assignPerms,
      accountability: matchedAccountantDoc?.accountability || {
        transactionsHandled: 0,
        dailyActivitiesCount: 0,
        totalMoneyRegistered: 0,
        expensesRegistered: 0,
        correctionsAndReversals: 0,
        lastLoginAt: financeSession.loggedInAt || new Date().toISOString(),
        lastAccessIpOrDevice: "Web Portal",
        recentActions: [],
      },
      createdAt: matchedAccountantDoc?.createdAt || new Date().toISOString(),
      updatedAt: matchedAccountantDoc?.updatedAt || new Date().toISOString(),
    } as AccountantStaffMember;
  }, [financeSession, matchedAccountantDoc, effectivePermissions]);

  const loggedInAccountantPhotoUrl = useMemo(() => {
    if (!loggedInAccountant && !financeSession) return "";
    const candidateIds = new Set<string>(
      [
        loggedInAccountant?.id,
        loggedInAccountant?.staffSourceId,
        financeSession?.staffId,
        financeSession?.accountantId,
        financeSession?.id,
        financeSession?.uid,
      ]
        .map((v) => normalizeText(v))
        .filter(Boolean)
    );
    const candidateEmails = new Set<string>(
      [loggedInAccountant?.emailOrUsername, financeSession?.email]
        .map((v) => normalizeText(v))
        .filter(Boolean)
    );
    const candidatePhones = new Set<string>(
      [loggedInAccountant?.phone, financeSession?.phone]
        .map((v) => normalizePhoneDigits(v))
        .filter(Boolean)
    );
    const exactStaff = staffProfiles.find((p) => {
      const pid = normalizeText(p.id);
      const pem = normalizeText(p.email);
      const pph = normalizePhoneDigits(p.phone);
      if (pid && candidateIds.has(pid)) return true;
      if (pem && candidateEmails.has(pem)) return true;
      if (pph && candidatePhones.has(pph)) return true;
      return false;
    });
    if (exactStaff?.photoUrl) return exactStaff.photoUrl;
    if (financeSession?.photoUrl) return financeSession.photoUrl.trim();
    return "";
  }, [loggedInAccountant, financeSession, staffProfiles]);

  const accountantInitials = useMemo(() => {
    const label = loggedInAccountant?.fullName || financeSession?.email || "AC";
    return (
      label
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("") || "AC"
    );
  }, [loggedInAccountant, financeSession]);

  const handleSignOutAccountant = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(`finance_session_${cleanSchoolKey}`);
      localStorage.removeItem("finance_session");
      localStorage.removeItem(`active_accountant_session_${cleanSchoolKey}`);
      localStorage.removeItem(`logged_in_accountant_${cleanSchoolKey}`);
      sessionStorage.removeItem(`finance_session_${cleanSchoolKey}`);
      sessionStorage.removeItem("finance_session");
      sessionStorage.removeItem(`active_accountant_session_${cleanSchoolKey}`);
      sessionStorage.removeItem(`logged_in_accountant_${cleanSchoolKey}`);
    }
    setFinanceSession(null);
    setRoomsMenuOpen(false);
    setActiveSection(null);
    const loginPath = rawSchoolParam
      ? `/${encodeURIComponent(rawSchoolParam)}/login`
      : "/login";
    router.push(loginPath);
  };

  const canViewBudgetRoom =
    budgetRules.visibilityMode === "permitted_accountants" &&
    Boolean(effectivePermissions.budgets);

  const myTransactions = useMemo(() => {
    if (!loggedInAccountant) return [];
    const map = new Map<string, LedgerTxRecord>();
    [...ledgerRecords, ...feePayments, ...expenseItems].forEach((tx) => {
      if (!map.has(tx.id)) {
        map.set(tx.id, tx);
      }
    });
    const myIds = new Set<string>(
      [
        loggedInAccountant.id,
        loggedInAccountant.staffSourceId,
        financeSession?.staffId,
        financeSession?.accountantId,
      ]
        .map((v) => normalizeText(v))
        .filter(Boolean)
    );
    const myEmail = normalizeText(
      loggedInAccountant.emailOrUsername || financeSession?.email || ""
    );
    const myPhone = normalizePhoneDigits(
      loggedInAccountant.phone || financeSession?.phone || ""
    );
    const myName = normalizeText(loggedInAccountant.fullName || "");
    const activeTermNorm = normalizeText(selectedTerm);
    const activeYearNorm = normalizeText(activeAcademicYear);
    return Array.from(map.values()).filter((tx) => {
      const txId = normalizeText(tx.accountantId || "");
      const txEmail = normalizeText(tx.accountantEmail || "");
      const txPhone = normalizePhoneDigits(tx.accountantPhone || "");
      const txName = normalizeText(tx.accountantName || "");
      const belongsToMe =
        (txId && myIds.has(txId)) ||
        (myEmail && txEmail && txEmail === myEmail) ||
        (myPhone && txPhone && txPhone === myPhone) ||
        (myName && txName && txName === myName);
      if (!belongsToMe) return false;
      if (tx.term && normalizeText(tx.term) !== activeTermNorm) {
        return false;
      }
      if (
        tx.academicYear &&
        activeYearNorm &&
        normalizeText(tx.academicYear) !== activeYearNorm
      ) {
        return false;
      }
      return true;
    });
  }, [
    ledgerRecords,
    feePayments,
    expenseItems,
    loggedInAccountant,
    financeSession,
    selectedTerm,
    activeAcademicYear,
  ]);

  const todayKey = useMemo(() => toLocalDateKey(), []);
  const metrics = useMemo(() => {
    const todayTx = myTransactions.filter((tx) => tx.dateKey === todayKey);
    let todaysCollections = 0;
    let approvedToday = 0;
    let pendingSubmissions = 0;
    myTransactions.forEach((tx) => {
      if (tx.status === "pending") {
        pendingSubmissions += 1;
      }
    });
    todayTx.forEach((tx) => {
      if (
        (tx.kind === "fee" || tx.kind === "income") &&
        tx.status !== "rejected"
      ) {
        todaysCollections += tx.amount;
      }
      if (tx.status === "approved" || !tx.status) {
        approvedToday += 1;
      }
    });
    const openingCash = (settings?.accounts || []).reduce((sum, acc) => {
      const type = String(acc.accountType || "").toLowerCase();
      if (
        type.includes("cash") ||
        type.includes("bank") ||
        type.includes("mobile") ||
        !type
      ) {
        return sum + (Number(acc.openingBalance) || 0);
      }
      return sum;
    }, 0);
    const netLedgerFlow = myTransactions.reduce((sum, tx) => {
      if (tx.status === "rejected" || tx.status === "pending") return sum;
      if (tx.kind === "expense" || tx.kind === "reversal") {
        return sum - tx.amount;
      }
      return sum + tx.amount;
    }, 0);
    const workingAccountBalance = Math.max(0, openingCash + netLedgerFlow);
    return {
      workingAccountBalance,
      todaysCollections,
      transactionsToday: todayTx.length,
      pendingSubmissions,
      approvedToday,
    };
  }, [myTransactions, todayKey, settings]);

  const workingAccountTitle = useMemo(() => {
    const cashAcc = (settings?.accounts || []).find((a) =>
      String(a.accountType || "").toLowerCase().includes("cash")
    );
    return cashAcc?.name || t.defaultCashAccountName;
  }, [settings, t.defaultCashAccountName]);

  const _externalActivitiesForAssignRoom: LiveLedgerSummaryInput[] = useMemo(
    () =>
      myTransactions.slice(0, 20).map((tx) => ({
        accountantId: tx.accountantId,
        accountantName: tx.accountantName,
        kind: tx.kind,
        amount: tx.amount,
        description: tx.description,
        timestamp: tx.createdAt,
      })),
    [myTransactions]
  );

  const roomItems: {
    key: WorkingSectionKey;
    label: string;
    desc: string;
    allowed: boolean;
    badgeText?: string;
    noticeText?: string;
    cardStyle: string;
    iconStyle: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: "school_fees",
      label: t.sectionSchoolFees,
      desc: t.sectionSchoolFeesDesc,
      allowed: effectivePermissions.schoolFees,
      cardStyle:
        "bg-gradient-to-r from-sky-500/25 via-cyan-500/20 to-blue-500/25 border-sky-300/40 hover:border-sky-300 hover:from-sky-500/35 hover:to-blue-500/35",
      iconStyle: "bg-sky-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10L12 5 2 10l10 5 10-5z" />
          <path d="M6 12v5c3 2 9 2 12 0v-5" />
        </svg>
      ),
    },
    {
      key: "other_income",
      label: t.sectionOtherIncome,
      desc: t.sectionOtherIncomeDesc,
      allowed: effectivePermissions.otherIncome,
      cardStyle:
        "bg-gradient-to-r from-emerald-500/25 via-teal-500/20 to-green-500/25 border-emerald-300/40 hover:border-emerald-300 hover:from-emerald-500/35 hover:to-green-500/35",
      iconStyle: "bg-emerald-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 17l6-6 4 4 8-8" />
          <path d="M17 7h4v4" />
        </svg>
      ),
    },
    {
      key: "expenses",
      label: t.sectionExpenses,
      desc: t.sectionExpensesDesc,
      allowed:
        effectivePermissions.expenses ||
        effectivePermissions.approvalPermissions,
      cardStyle:
        "bg-gradient-to-r from-amber-500/25 via-orange-500/20 to-rose-500/25 border-amber-300/40 hover:border-amber-300 hover:from-amber-500/35 hover:to-rose-500/35",
      iconStyle: "bg-amber-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
          <path d="M9 8h6" />
          <path d="M9 12h6" />
        </svg>
      ),
    },
    {
      key: "budgets",
      label: t.sectionBudgets,
      desc: t.sectionBudgetsDesc,
      allowed: canViewBudgetRoom,
      badgeText:
        budgetRules.visibilityMode === "admin_only" ? t.adminOnlyTag : t.lockedTag,
      noticeText:
        budgetRules.visibilityMode === "admin_only"
          ? t.budgetAdminOnlyNotice
          : t.lockedNotice,
      cardStyle:
        "bg-gradient-to-r from-teal-500/25 via-emerald-500/20 to-cyan-500/25 border-teal-300/40 hover:border-teal-300 hover:from-teal-500/35 hover:to-cyan-500/35",
      iconStyle: "bg-teal-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      ),
    },
    {
      key: "stock",
      label: t.sectionStock,
      desc: t.sectionStockDesc,
      allowed:
        Boolean(effectivePermissions.stockInventory) &&
        stockRules.trackStockLevels,
      cardStyle:
        "bg-gradient-to-r from-cyan-500/25 via-sky-500/20 to-indigo-500/25 border-cyan-300/40 hover:border-cyan-300 hover:from-cyan-500/35 hover:to-indigo-500/35",
      iconStyle: "bg-cyan-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <path d="M3.27 6.96 12 12.01l8.73-5.05" />
          <path d="M12 22.08V12" />
        </svg>
      ),
    },
    {
      key: "accounts",
      label: t.sectionAccounts,
      desc: t.sectionAccountsDesc,
      allowed: Boolean(effectivePermissions.financialAccounts),
      cardStyle:
        "bg-gradient-to-r from-blue-500/25 via-indigo-500/20 to-violet-500/25 border-blue-300/40 hover:border-blue-300 hover:from-blue-500/35 hover:to-violet-500/35",
      iconStyle: "bg-blue-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20" />
        </svg>
      ),
    },
    {
      key: "my_transactions",
      label: t.sectionMyTransactions,
      desc: t.sectionMyTransactionsDesc,
      allowed:
        effectivePermissions.financialReportsAccess ||
        effectivePermissions.schoolFees ||
        effectivePermissions.otherIncome ||
        effectivePermissions.expenses,
      cardStyle:
        "bg-gradient-to-r from-fuchsia-500/25 via-purple-500/20 to-indigo-500/25 border-fuchsia-300/40 hover:border-fuchsia-300 hover:from-fuchsia-500/35 hover:to-indigo-500/35",
      iconStyle: "bg-fuchsia-400 text-slate-950 shadow-xs",
      icon: (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      ),
    },
  ];

  useEffect(() => {
    if (activeSection === "budgets" && !canViewBudgetRoom) {
      setActiveSection(null);
      notify(
        budgetRules.visibilityMode === "admin_only"
          ? t.budgetAdminOnlyNotice
          : t.lockedNotice,
        true
      );
    }
  }, [activeSection, canViewBudgetRoom, budgetRules.visibilityMode, t, notify]);

  const handleOpenRoom = (
    key: WorkingSectionKey,
    allowed: boolean,
    noticeText?: string
  ) => {
    setRoomsMenuOpen(false);
    if (!allowed) {
      notify(noticeText || t.lockedNotice, true);
      return;
    }
    setBannerNotice(null);
    setActiveSection(key);
  };

  const selectedRoomObj = useMemo(
    () => roomItems.find((item) => item.key === activeSection) || null,
    [roomItems, activeSection]
  );

  const roomSharedProps: AccountantRoomProps | null = useMemo(() => {
    if (!selectedRoomObj) return null;
    return {
      schoolId: rawSchoolParam || cleanSchoolKey,
      tenantKey: cleanSchoolKey,
      roomKey: selectedRoomObj.key,
      mode: selectedRoomObj.key,
      academicYear: activeAcademicYear,
      term: selectedTerm,
      currencyLabel,
      lang,
      accountant: loggedInAccountant,
      permissions: effectivePermissions,
      rules: settings,
      budgetRules,
      stockRules,
      transactions: myTransactions,
      onNotify: notify,
      onCloseRoom: () => setActiveSection(null),
    };
  }, [
    selectedRoomObj,
    rawSchoolParam,
    cleanSchoolKey,
    activeAcademicYear,
    selectedTerm,
    currencyLabel,
    lang,
    loggedInAccountant,
    effectivePermissions,
    settings,
    budgetRules,
    stockRules,
    myTransactions,
    notify,
  ]);

  const displayAccountantName = loggedInAccountant?.fullName || "";
  const displayAccountantRole = loggedInAccountant?.roleTitle || "";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-sky-50/40 to-indigo-50/50 text-slate-900">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-indigo-900 via-blue-800 to-teal-700 text-white border-b border-indigo-400/30 px-3 py-2 sm:px-5 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Left Corner: Rooms Menu + School Profile */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div ref={roomsMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setRoomsMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-sm transition cursor-pointer"
              >
                <svg
                  className="w-3.5 h-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M3 12h18" />
                  <path d="M3 18h18" />
                </svg>
                <span>{t.roomsMenuLabel}</span>
              </button>
              {roomsMenuOpen && (
                <div className="absolute left-0 mt-2 w-80 rounded-2xl bg-gradient-to-br from-indigo-950 via-blue-900 to-teal-900 text-white shadow-2xl border border-amber-300/40 p-3 z-50 space-y-2.5">
                  <div className="px-1 py-1 border-b border-white/15 flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                      {t.roomsMenuLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold text-sky-100">
                      {activeAcademicYear} · {selectedTerm}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-[70vh] overflow-y-auto pr-0.5">
                    {roomItems.map((room) => {
                      const isCurrent = activeSection === room.key;
                      return (
                        <button
                          key={room.key}
                          type="button"
                          onClick={() =>
                            handleOpenRoom(room.key, room.allowed, room.noticeText)
                          }
                          className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                            !room.allowed
                              ? "opacity-55 bg-slate-900/50 border-white/10"
                              : `${room.cardStyle} ${
                                  isCurrent ? "ring-2 ring-amber-300" : ""
                                }`
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                !room.allowed
                                  ? "bg-slate-700 text-slate-300"
                                  : room.iconStyle
                              }`}
                            >
                              {room.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {room.label}
                              </div>
                              <div className="text-[10px] text-sky-100/85 truncate">
                                {room.desc}
                              </div>
                            </div>
                          </div>
                          {!room.allowed ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/30 border border-rose-300/40 text-rose-200 text-[9px] font-bold shrink-0">
                              {room.badgeText || t.lockedTag}
                            </span>
                          ) : isCurrent ? (
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-300 shrink-0" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-2 border-t border-white/15">
                    <button
                      type="button"
                      onClick={handleSignOutAccountant}
                      className="w-full py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black tracking-wide shadow-md transition cursor-pointer"
                    >
                      {t.logoutBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
            {/* School Profile */}
            <div className="flex items-center gap-2.5 min-w-0">
              {schoolBranding.logoUrl ? (
                <img
                  src={schoolBranding.logoUrl}
                  alt={schoolBranding.name}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-contain bg-white p-1 border border-amber-300/80 shadow-sm shrink-0"
                />
              ) : (
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-300 text-indigo-950 font-black text-xs flex items-center justify-center border border-white/50 shrink-0">
                  {schoolBranding.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base font-black text-white tracking-tight truncate">
                    {schoolBranding.name}
                  </h1>
                </div>
                {(schoolBranding.motto || schoolBranding.slogan) && (
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-sky-100/95 truncate">
                    {schoolBranding.motto && (
                      <span className="italic font-semibold text-amber-200 truncate">
                        “{schoolBranding.motto}”
                      </span>
                    )}
                    {schoolBranding.motto && schoolBranding.slogan && (
                      <span className="opacity-60">•</span>
                    )}
                    {schoolBranding.slogan && (
                      <span className="font-medium text-sky-100 truncate">
                        {schoolBranding.slogan}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Middle Space: Matched Accountant Name & Profile Pic */}
          {loggedInAccountant && (
            <div className="flex items-center justify-center flex-1 min-w-[180px] px-2">
              <div className="flex items-center gap-2.5 px-3 py-1 rounded-xl bg-white text-slate-900 shadow-sm border border-amber-200">
                {loggedInAccountantPhotoUrl ? (
                  <img
                    src={loggedInAccountantPhotoUrl}
                    alt={displayAccountantName}
                    className="w-8 h-8 rounded-full object-cover border border-indigo-600 shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-700 to-teal-600 text-white text-[11px] font-black flex items-center justify-center border border-amber-300 shrink-0">
                    {accountantInitials}
                  </span>
                )}
                <div className="leading-tight min-w-0">
                  <div className="text-xs font-black text-slate-950 truncate max-w-[180px]">
                    {displayAccountantName}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-600 truncate">
                    {displayAccountantRole}
                  </div>
                </div>
              </div>
            </div>
          )}
          {/* Right Corner: Year, Term & Language Icon */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white/15 border border-white/20 shrink-0">
              <label
                htmlFor="accountant-year-select"
                className="text-[10px] font-bold text-amber-200 whitespace-nowrap"
              >
                {t.periodLabel}:
              </label>
              <select
                id="accountant-year-select"
                value={activeAcademicYear}
                onChange={(e) => persistAcademicYearChange(e.target.value)}
                disabled={savingYear}
                className="px-1 py-0.5 rounded bg-slate-950/80 border border-white/20 text-[11px] font-extrabold text-white focus:outline-none focus:border-amber-300 cursor-pointer"
              >
                {availableAcademicYears.map((yr) => (
                  <option
                    key={yr}
                    value={yr}
                    className="text-slate-900 bg-white"
                  >
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white/15 border border-white/20 shrink-0">
              <label
                htmlFor="accountant-term-select"
                className="text-[10px] font-bold text-sky-100 whitespace-nowrap"
              >
                {t.termLabel}:
              </label>
              <select
                id="accountant-term-select"
                value={selectedTerm}
                onChange={(e) => persistTermChange(e.target.value)}
                disabled={savingTerm}
                className="px-1 py-0.5 rounded bg-slate-950/80 border border-white/20 text-[11px] font-extrabold text-white focus:outline-none focus:border-amber-300 cursor-pointer"
              >
                {availableTerms.map((termItem) => (
                  <option
                    key={termItem}
                    value={termItem}
                    className="text-slate-900 bg-white"
                  >
                    {termItem}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-white/15 hover:bg-white/20 border border-white/25 transition shrink-0">
              <label htmlFor="finance-lang-select" className="sr-only">
                {t.languageLabel}
              </label>
              <svg
                className="w-3.5 h-3.5 text-amber-200 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M2 12h20" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <select
                id="finance-lang-select"
                aria-label={t.languageLabel}
                value={lang}
                onChange={(e) => {
                  const nextLang = resolveLang(e.target.value);
                  setLang(nextLang);
                  if (typeof window !== "undefined") {
                    localStorage.setItem("school_portal_lang", nextLang);
                  }
                }}
                className="bg-transparent text-[11px] font-extrabold text-white focus:outline-none cursor-pointer"
              >
                <option value="en" className="text-slate-900 bg-white">
                  EN
                </option>
                <option value="fr" className="text-slate-900 bg-white">
                  FR
                </option>
              </select>
            </div>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {bannerNotice && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between ${
              bannerNotice.isError
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-sky-50 border-sky-200 text-sky-900"
            }`}
          >
            <span>{bannerNotice.message}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-xs font-bold underline ml-4 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
        {selectedRoomObj && roomSharedProps && (
          <section className="rounded-2xl bg-white border-2 border-indigo-200 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                  {selectedRoomObj.icon}
                </span>
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                    {t.activeSectionBanner} · {activeAcademicYear} ·{" "}
                    {selectedTerm}
                  </div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900">
                    {selectedRoomObj.label}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection(null)}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {t.closeRoomBtn}
              </button>
            </div>
            {selectedRoomObj.key === "school_fees" && (
              <IncomeFeesRoomComp {...roomSharedProps} mode="school_fees" />
            )}
            {selectedRoomObj.key === "other_income" && (
              <IncomeFeesRoomComp {...roomSharedProps} mode="other_income" />
            )}
            {selectedRoomObj.key === "expenses" && (
              <ExpensesRoomComp {...roomSharedProps} mode="expenses" />
            )}
            {selectedRoomObj.key === "budgets" && canViewBudgetRoom && (
              <BudgetRoomComp {...roomSharedProps} mode="budgets" />
            )}
            {selectedRoomObj.key === "stock" && (
              <StockRoomComp {...roomSharedProps} mode="stock" />
            )}
            {selectedRoomObj.key === "accounts" && (
              <AccountsRoomComp {...roomSharedProps} mode="accounts" />
            )}
            {selectedRoomObj.key === "my_transactions" && (
              <div className="space-y-2">
                <p className="text-xs sm:text-sm text-slate-600">
                  {selectedRoomObj.desc}
                </p>
                {myTransactions.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">
                    {t.noRecentFeed}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {myTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {tx.description}
                          </div>
                          <div className="text-xs text-slate-500">
                            {tx.kind.toUpperCase()} •{" "}
                            {new Date(tx.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                          {tx.kind === "expense" || tx.kind === "reversal"
                            ? "-"
                            : "+"}
                          {tx.amount.toLocaleString()} {currencyLabel}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
        <section className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-br from-indigo-600 via-sky-600 to-emerald-600 text-white p-5 sm:p-6 shadow-sm space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
              {t.workingAccountEyebrow} · {activeAcademicYear} ·{" "}
              {selectedTerm}
            </div>
            <div className="text-base sm:text-lg font-bold text-white">
              {workingAccountTitle}
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white pt-1 tabular-nums">
              {effectivePermissions.financialAccounts
                ? `${metrics.workingAccountBalance.toLocaleString()} ${currencyLabel}`
                : `— ${currencyLabel}`}
            </div>
            <div className="text-xs text-sky-100/95 pt-0.5">
              {effectivePermissions.financialAccounts
                ? t.illustrativeNote
                : t.noCashPermissionNote}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-white border border-emerald-200 p-4 sm:p-5 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-900 font-semibold">
                <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                  </svg>
                </span>
                <span>{t.todaysCollections}</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-emerald-950 tabular-nums">
                {metrics.todaysCollections.toLocaleString()} {currencyLabel}
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-white border border-sky-200 p-4 sm:p-5 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-sky-900 font-semibold">
                <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
                    <path d="M9 8h6" />
                    <path d="M9 12h6" />
                  </svg>
                </span>
                <span>{t.transactionsToday}</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-sky-950 tabular-nums">
                {metrics.transactionsToday}
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-white border border-amber-200 p-4 sm:p-5 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-900 font-semibold">
                <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                </span>
                <span>{t.pendingSubmissions}</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-amber-950 tabular-nums">
                {metrics.pendingSubmissions}
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-white border border-violet-200 p-4 sm:p-5 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-violet-900 font-semibold">
                <span className="w-7 h-7 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8.5 12.5l2.5 2.5 4.5-5" />
                  </svg>
                </span>
                <span>{t.approvedToday}</span>
              </div>
              <div className="text-lg sm:text-xl font-black text-violet-950 tabular-nums">
                {metrics.approvedToday}
              </div>
            </div>
          </div>
        </section>
        <section className="bg-white rounded-2xl border border-indigo-100 p-5 sm:p-6 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {t.recentFeedTitle} ({activeAcademicYear} · {selectedTerm})
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs font-bold">
              {myTransactions.length}
            </span>
          </div>
          {myTransactions.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-2">
              {t.noRecentFeed}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs sm:text-sm">
              {myTransactions.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {tx.description}
                    </div>
                    <div className="text-xs text-slate-500">
                      {tx.kind.toUpperCase()} •{" "}
                      {new Date(tx.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                    {tx.kind === "expense" || tx.kind === "reversal"
                      ? "-"
                      : "+"}
                    {tx.amount.toLocaleString()} {currencyLabel}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function SchoolFinancePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-100" />}>
      <SchoolFinanceWorkspaceContent />
    </Suspense>
  );
}
