"use client";
import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { AccountantRoomProps } from "@/app/[schoolId]/finance/page";

type ExpenseStatus = "pending" | "approved" | "rejected";
type ExpenseChannel = "cash" | "in_hand";
type SpendMode = "direct" | "request";
type RequestKind = "expense" | "staff_advance";

interface PaymentMethodOption {
  id: string;
  name: string;
  accountType: string;
}

interface ExpenseRecord {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  payee: string;
  requesterName?: string;
  spendMode: SpendMode;
  requestKind: RequestKind;
  channel: ExpenseChannel;
  paymentMethod: string;
  paymentMethodId: string;
  reference: string;
  notes: string;
  status: ExpenseStatus;
  rejectionReason?: string;
  accountantId?: string;
  accountantName?: string;
  term: string;
  academicYear: string;
  dateKey: string;
  createdAt: string;
  updatedAt?: string;
}

interface BudgetLimitRule {
  categoryKey: string;
  categoryName: string;
  allocated: number;
}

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

const DEFAULT_EXPENSE_CATEGORIES = [
  "Utilities (Electricity & Water)",
  "Salaries & Wages",
  "Staff Advance / Pre-Pay Request",
  "Teaching & Learning Materials",
  "Kitchen & Feeding",
  "Maintenance & Repairs",
  "Transport & Fuel",
  "Office & Stationery",
  "Cleaning & Sanitation",
  "Other Expenses",
];

const DIRECT_ELIGIBLE_CATEGORIES = new Set([
  normKey("Utilities (Electricity & Water)"),
  normKey("Cleaning & Sanitation"),
  normKey("Office & Stationery"),
]);

export default function AccountantExpensesRoom({
  tenantKey,
  academicYear,
  term,
  currencyLabel,
  lang,
  accountant,
  rules,
  onNotify,
}: AccountantRoomProps) {
  const isFr = lang === "fr";
  const cleanSchoolKey = normalizeSchoolKey(tenantKey);

  const [firestoreSettingsDocs, setFirestoreSettingsDocs] = useState<
    Record<string, unknown>[]
  >([]);
  const [rawExpenseDocs, setRawExpenseDocs] = useState<
    { id: string; data: Record<string, unknown> }[]
  >([]);
  const [rawTxDocs, setRawTxDocs] = useState<
    { id: string; data: Record<string, unknown> }[]
  >([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | ExpenseStatus>(
    "ALL"
  );
  const [selectedSpendMode, setSelectedSpendMode] = useState<"ALL" | SpendMode>(
    "ALL"
  );
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Form / Edit state
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(
    null
  );
  const [spendMode, setSpendMode] = useState<SpendMode>("direct");
  const [requestKind, setRequestKind] = useState<RequestKind>("expense");
  const [title, setTitle] = useState<string>("");
  const [categoryName, setCategoryName] = useState<string>(
    DEFAULT_EXPENSE_CATEGORIES[0]
  );
  const [amount, setAmount] = useState<string>("");
  const [payee, setPayee] = useState<string>("");
  const [requesterName, setRequesterName] = useState<string>("");
  const [channel, setChannel] = useState<ExpenseChannel>("cash");
  const [paymentMethodId, setPaymentMethodId] = useState<string>("");
  const [reference, setReference] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const approvalThreshold = useMemo(
    () => Math.max(0, Number(rules?.expenseApprovalThreshold || 0)),
    [rules]
  );

  // Settings / budget listeners
  useEffect(() => {
    if (!tenantKey) return;
    const upsertDoc = (
      docKey: string,
      snap: {
        exists: () => boolean;
        data: () => Record<string, unknown> | undefined;
      }
    ) => {
      setFirestoreSettingsDocs((prev) => {
        const filtered = prev.filter((item) => item.__docId !== docKey);
        if (snap.exists()) {
          return [...filtered, { __docId: docKey, ...(snap.data() || {}) }];
        }
        return filtered;
      });
    };

    const unsubRoot = cleanSchoolKey
      ? onSnapshot(
          doc(db, "accounting_settings", cleanSchoolKey),
          (snap) => upsertDoc("accounting_settings_root", snap),
          () => {}
        )
      : () => {};
    const unsubAccounting = onSnapshot(
      doc(db, "schools", tenantKey, "settings", "accounting"),
      (snap) => upsertDoc("accounting", snap),
      () => {}
    );
    const unsubFinance = onSnapshot(
      doc(db, "schools", tenantKey, "settings", "finance"),
      (snap) => upsertDoc("finance", snap),
      () => {}
    );

    return () => {
      unsubRoot();
      unsubAccounting();
      unsubFinance();
    };
  }, [tenantKey, cleanSchoolKey]);

  // Expenses & financialTransactions listeners
  useEffect(() => {
    if (!tenantKey) {
      setRawExpenseDocs([]);
      setRawTxDocs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubExpenses = onSnapshot(
      collection(db, "schools", tenantKey, "expenses"),
      (snap) => {
        setRawExpenseDocs(
          snap.docs.map((d) => ({
            id: d.id,
            data: (d.data() || {}) as Record<string, unknown>,
          }))
        );
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubTx = onSnapshot(
      collection(db, "schools", tenantKey, "financialTransactions"),
      (snap) => {
        setRawTxDocs(
          snap.docs.map((d) => ({
            id: d.id,
            data: (d.data() || {}) as Record<string, unknown>,
          }))
        );
      },
      () => {}
    );

    return () => {
      unsubExpenses();
      unsubTx();
    };
  }, [tenantKey]);

  // Payment methods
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

    const extract = (
      cfg: Record<string, unknown> | undefined | null,
      prefix: string
    ) => {
      if (!cfg || typeof cfg !== "object") return;
      const arrays = [
        cfg.paymentMethods,
        cfg.payment_methods,
        cfg.paymentAccounts,
        cfg.methods,
        cfg.accounts,
      ];
      arrays.forEach((arr, aIdx) => {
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

    extract(rules as unknown as Record<string, unknown>, "rules_cfg");
    firestoreSettingsDocs.forEach((d, idx) => extract(d, `fs_cfg_${idx}`));

    if (list.length === 0) {
      addMethod("pm_cash", "Cash", "cash");
      addMethod("pm_momo", "Mobile Money (MoMo)", "momo");
      addMethod("pm_bank", "Bank", "bank");
    }
    return list;
  }, [rules, firestoreSettingsDocs]);

  useEffect(() => {
    if (
      paymentMethods.length > 0 &&
      !paymentMethods.some((m) => m.id === paymentMethodId)
    ) {
      setPaymentMethodId(paymentMethods[0].id);
    }
  }, [paymentMethods, paymentMethodId]);

  // Categories & budget allocations
  const { categories, budgetLimitsByCat } = useMemo(() => {
    const catSet = new Map<string, string>();
    DEFAULT_EXPENSE_CATEGORIES.forEach((c) => catSet.set(normKey(c), c));
    const limits = new Map<string, BudgetLimitRule>();
    const periodKey = makePeriodKey(academicYear, term);
    const configs: Record<string, unknown>[] = [...firestoreSettingsDocs];
    if (rules && typeof rules === "object") {
      configs.push(rules as unknown as Record<string, unknown>);
    }
    configs.forEach((cfg) => {
      const expenseCats = cfg.expenseCategories;
      if (Array.isArray(expenseCats)) {
        (expenseCats as unknown[]).forEach((c) => {
          if (typeof c === "string" && c.trim()) {
            catSet.set(normKey(c), c.trim());
          } else if (c && typeof c === "object") {
            const obj = c as Record<string, unknown>;
            const name = String(obj.name || obj.title || "").trim();
            if (name) catSet.set(normKey(name), name);
          }
        });
      }
      const pMap = (cfg.periodDataByKey || {}) as Record<string, unknown>;
      const pObj = (pMap[periodKey] ||
        pMap[`${academicYear}__${term}`] ||
        pMap[term] ||
        {}) as Record<string, unknown>;
      const budgetItems = Array.isArray(pObj.budgets)
        ? pObj.budgets
        : Array.isArray(cfg.budgets)
        ? cfg.budgets
        : [];
      (budgetItems as unknown[]).forEach((b) => {
        if (!b || typeof b !== "object") return;
        const obj = b as Record<string, unknown>;
        const name = String(
          obj.categoryName || obj.name || obj.category || ""
        ).trim();
        if (!name) return;
        const key = normKey(name);
        catSet.set(key, name);
        const allocated = Math.max(
          0,
          Number(obj.allocatedAmount ?? obj.amount ?? obj.budget ?? 0) || 0
        );
        limits.set(key, {
          categoryKey: key,
          categoryName: name,
          allocated: Math.max(limits.get(key)?.allocated ?? 0, allocated),
        });
      });
    });
    return {
      categories: Array.from(catSet.values()),
      budgetLimitsByCat: limits,
    };
  }, [firestoreSettingsDocs, rules, academicYear, term]);

  // Deduplicated expenses
  const expenses = useMemo<ExpenseRecord[]>(() => {
    const map = new Map<string, ExpenseRecord>();
    const ingest = (id: string, data: Record<string, unknown>) => {
      const kind = String(data.kind || data.type || "").toLowerCase();
      if (kind && kind !== "expense" && kind !== "expenditure") return;
      const docYear = String(data.academicYear || "").trim();
      const docTerm = String(data.term || "").trim();
      if (docYear && normKey(docYear) !== normKey(academicYear)) return;
      if (docTerm && normKey(docTerm) !== normKey(term)) return;
      const amt = Number(data.amount ?? 0);
      if (!Number.isFinite(amt) || amt <= 0) return;

      const expenseId = String(data.expenseId || id).trim();
      const createdAt = String(
        data.createdAt || data.date || new Date().toISOString()
      );
      const statusRaw = String(data.status || "pending").toLowerCase();
      const status: ExpenseStatus =
        statusRaw === "approved" || statusRaw === "rejected"
          ? statusRaw
          : "pending";
      const channelVal: ExpenseChannel =
        data.paymentChannel === "in_hand" ? "in_hand" : "cash";
      const catName =
        String(data.categoryName || data.category || "Other Expenses").trim() ||
        "Other Expenses";
      const parsedMode: SpendMode =
        data.spendMode === "direct" || status === "approved"
          ? "direct"
          : "request";
      const parsedKind: RequestKind =
        data.requestKind === "staff_advance" ? "staff_advance" : "expense";

      const record: ExpenseRecord = {
        id: expenseId,
        title:
          String(data.title || data.description || catName).trim() || catName,
        categoryId: String(data.categoryId || normKey(catName)),
        categoryName: catName,
        amount: amt,
        payee: String(data.payee || data.vendor || "—").trim() || "—",
        requesterName: String(data.requesterName || ""),
        spendMode: parsedMode,
        requestKind: parsedKind,
        channel: channelVal,
        paymentMethod: String(data.paymentMethod || "Cash"),
        paymentMethodId: String(data.paymentMethodId || data.accountId || ""),
        reference: String(data.reference || data.receiptNo || ""),
        notes: String(data.notes || ""),
        status,
        rejectionReason: String(data.rejectionReason || ""),
        accountantId: String(data.accountantId || ""),
        accountantName: String(data.accountantName || ""),
        term: docTerm || term,
        academicYear: docYear || academicYear,
        dateKey: String(data.dateKey || toDayKey(createdAt)),
        createdAt,
        updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined,
      };
      const existing = map.get(expenseId);
      if (!existing || (record.updatedAt || "") >= (existing.updatedAt || "")) {
        map.set(expenseId, record);
      }
    };

    rawTxDocs.forEach(({ id, data }) => ingest(id, data));
    rawExpenseDocs.forEach(({ id, data }) => ingest(id, data));
    return Array.from(map.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [rawExpenseDocs, rawTxDocs, academicYear, term]);

  const filteredExpenses = useMemo(() => {
    const q = normKey(searchQuery);
    return expenses.filter((exp) => {
      if (
        selectedCategory !== "ALL" &&
        normKey(exp.categoryName) !== normKey(selectedCategory)
      ) {
        return false;
      }
      if (selectedStatus !== "ALL" && exp.status !== selectedStatus) {
        return false;
      }
      if (selectedSpendMode !== "ALL" && exp.spendMode !== selectedSpendMode) {
        return false;
      }
      if (q) {
        const hay =
          `${exp.title} ${exp.categoryName} ${exp.payee} ${exp.requesterName || ""} ${exp.reference} ${exp.paymentMethod}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, selectedCategory, selectedStatus, selectedSpendMode, searchQuery]);

  const summary = useMemo(() => {
    let directTotal = 0;
    let pendingRequestsTotal = 0;
    let approvedTotal = 0;
    const spentByCat = new Map<string, number>();

    expenses.forEach((e) => {
      if (e.status === "approved") {
        approvedTotal += e.amount;
        if (e.spendMode === "direct") directTotal += e.amount;
        const k = normKey(e.categoryName);
        spentByCat.set(k, (spentByCat.get(k) || 0) + e.amount);
      } else if (e.status === "pending") {
        pendingRequestsTotal += e.amount;
      }
    });

    const totalBudgetAllocated = Array.from(budgetLimitsByCat.values()).reduce(
      (sum, b) => sum + b.allocated,
      0
    );

    return {
      directTotal,
      approvedTotal,
      pendingRequestsTotal,
      totalBudgetAllocated,
      remainingBudget: Math.max(0, totalBudgetAllocated - approvedTotal),
      spentByCat,
    };
  }, [expenses, budgetLimitsByCat]);

  const handleCategoryChange = (nextCat: string) => {
    setCategoryName(nextCat);
    if (normKey(nextCat).includes("advance") || normKey(nextCat).includes("pre-pay")) {
      setRequestKind("staff_advance");
      setSpendMode("request");
    } else if (DIRECT_ELIGIBLE_CATEGORIES.has(normKey(nextCat))) {
      setRequestKind("expense");
      setSpendMode("direct");
    }
  };

  const resetForm = () => {
    setEditingExpense(null);
    setSpendMode("direct");
    setRequestKind("expense");
    setTitle("");
    setCategoryName(categories[0] || DEFAULT_EXPENSE_CATEGORIES[0]);
    setAmount("");
    setPayee("");
    setRequesterName("");
    setChannel("cash");
    setPaymentMethodId(paymentMethods[0]?.id || "");
    setReference("");
    setNotes("");
  };

  const startEdit = (exp: ExpenseRecord) => {
    if (exp.status === "approved") {
      onNotify(
        isFr
          ? "Les dépenses approuvées ne peuvent pas être modifiées directement."
          : "Approved expenses cannot be edited directly.",
        true
      );
      return;
    }
    setEditingExpense(exp);
    setSpendMode(exp.spendMode);
    setRequestKind(exp.requestKind);
    setTitle(exp.title);
    setCategoryName(exp.categoryName);
    setAmount(String(exp.amount));
    setPayee(exp.payee === "—" ? "" : exp.payee);
    setRequesterName(exp.requesterName || "");
    setChannel(exp.channel);
    const matchedMethod = paymentMethods.find(
      (m) =>
        (exp.paymentMethodId && m.id === exp.paymentMethodId) ||
        normKey(m.name) === normKey(exp.paymentMethod)
    );
    setPaymentMethodId(matchedMethod?.id || paymentMethods[0]?.id || "");
    setReference(exp.reference);
    setNotes(exp.notes);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey || submitting) return;
    const numericAmount = Number(amount);
    const cleanTitle = title.trim() || categoryName.trim();
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onNotify(
        isFr
          ? "Entrez un montant valide."
          : "Please enter a valid amount.",
        true
      );
      return;
    }

    const exceedsThreshold =
      approvalThreshold > 0 && numericAmount >= approvalThreshold;
    const effectiveMode: SpendMode =
      requestKind === "staff_advance" || exceedsThreshold
        ? "request"
        : spendMode;

    const chosenMethod =
      paymentMethods.find((m) => m.id === paymentMethodId) || paymentMethods[0];
    const methodLabel =
      channel === "in_hand"
        ? isFr
          ? "En main"
          : "In Hand"
        : chosenMethod?.name || "Cash";

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const expenseId =
        editingExpense?.id ||
        `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = editingExpense?.createdAt || nowIso;
      const dateKey = editingExpense?.dateKey || toDayKey(createdAt);

      const nextStatus: ExpenseStatus =
        effectiveMode === "direct" ? "approved" : "pending";

      const resolvedPayee =
        requestKind === "staff_advance"
          ? requesterName.trim() || payee.trim() || "Staff Member"
          : payee.trim();

      const payload = {
        expenseId,
        kind: "expense",
        spendMode: effectiveMode,
        requestKind,
        title: cleanTitle,
        description: resolvedPayee
          ? `${cleanTitle} — ${resolvedPayee}`
          : cleanTitle,
        categoryId: normKey(categoryName),
        categoryName: categoryName.trim(),
        amount: numericAmount,
        payee: resolvedPayee,
        requesterName: requesterName.trim(),
        paymentChannel: channel,
        paymentMethod: methodLabel,
        paymentMethodId: channel === "cash" ? chosenMethod?.id || "" : "",
        accountId: channel === "cash" ? chosenMethod?.id || "" : "",
        reference: reference.trim(),
        notes: notes.trim(),
        status: nextStatus,
        rejectionReason: "",
        accountantId: editingExpense?.accountantId || accountant?.id || "",
        accountantName:
          editingExpense?.accountantName || accountant?.fullName || "Accountant",
        term,
        academicYear,
        dateKey,
        createdAt,
        updatedAt: nowIso,
      };

      await setDoc(
        doc(db, "schools", tenantKey, "expenses", expenseId),
        payload,
        { merge: true }
      );
      await setDoc(
        doc(db, "schools", tenantKey, "financialTransactions", expenseId),
        payload,
        { merge: true }
      );

      // Route permission requests & teacher advances to Admin approval queue
      if (effectiveMode === "request") {
        const reqId = `apr_exp_${expenseId}`;
        await setDoc(
          doc(db, "schools", tenantKey, "financeApprovalRequests", reqId),
          {
            id: reqId,
            tenantKey,
            type:
              requestKind === "staff_advance"
                ? "staff_advance_request"
                : "expense_request",
            status: "pending",
            academicYear,
            term,
            requestedById: accountant?.id || "",
            requestedByName: accountant?.fullName || "Accountant",
            summary:
              requestKind === "staff_advance"
                ? `Staff advance request for ${resolvedPayee}: ${numericAmount.toLocaleString()} ${currencyLabel} (${cleanTitle})`
                : `Expense permission request: ${cleanTitle} (${numericAmount.toLocaleString()} ${currencyLabel})`,
            payload: {
              expenseId,
              requestKind,
              requesterName: requesterName.trim(),
              amount: numericAmount,
              categoryName: categoryName.trim(),
              paymentMethod: methodLabel,
            },
            createdAt: nowIso,
            serverTs: serverTimestamp(),
          },
          { merge: true }
        );
      }

      if (!editingExpense) {
        await setDoc(
          doc(
            db,
            "schools",
            tenantKey,
            "financeHistory",
            `exphist_${expenseId}_${Date.now()}`
          ),
          {
            academicYear,
            term,
            action:
              effectiveMode === "direct"
                ? "expense_direct_paid"
                : requestKind === "staff_advance"
                ? "staff_advance_requested"
                : "expense_approval_requested",
            itemLabel: cleanTitle,
            categoryName: categoryName.trim(),
            amount: numericAmount,
            accountName: methodLabel,
            details:
              effectiveMode === "direct"
                ? `Direct spend applied (${numericAmount.toLocaleString()} ${currencyLabel}) via ${methodLabel}.`
                : `Requested approval (${numericAmount.toLocaleString()} ${currencyLabel}) for ${resolvedPayee || cleanTitle}.`,
            createdAt: nowIso,
            serverTs: serverTimestamp(),
          }
        );
      }

      onNotify(
        effectiveMode === "direct"
          ? isFr
            ? "Dépense directe appliquée sans approbation."
            : "Direct spend applied immediately (no approval needed)."
          : requestKind === "staff_advance"
          ? isFr
            ? "Demande d'avance envoyée à l'admin."
            : "Staff advance request sent for admin approval."
          : isFr
          ? "Demande de dépense envoyée pour approbation."
          : "Expense request submitted for admin approval.",
        false
      );
      resetForm();
    } catch {
      onNotify(
        isFr
          ? "Impossible d'enregistrer."
          : "Could not save expense or request.",
        true
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (exp: ExpenseRecord) => {
    if (!tenantKey) return;
    if (exp.status === "approved") {
      onNotify(
        isFr
          ? "Impossible de supprimer une dépense approuvée."
          : "Approved expenses cannot be deleted.",
        true
      );
      return;
    }
    try {
      await deleteDoc(doc(db, "schools", tenantKey, "expenses", exp.id));
      await deleteDoc(
        doc(db, "schools", tenantKey, "financialTransactions", exp.id)
      );
      await deleteDoc(
        doc(db, "schools", tenantKey, "financeApprovalRequests", `apr_exp_${exp.id}`)
      ).catch(() => {});
      if (editingExpense?.id === exp.id) resetForm();
      onNotify(isFr ? "Supprimé." : "Deleted.", false);
    } catch {
      onNotify(
        isFr ? "Impossible de supprimer." : "Could not delete.",
        true
      );
    }
  };

  const statusBadge = (exp: ExpenseRecord) => {
    if (exp.status === "approved") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-200">
          {exp.spendMode === "direct"
            ? isFr
              ? "Direct (Payé)"
              : "Direct Paid"
            : isFr
            ? "Approuvé"
            : "Approved"}
        </span>
      );
    }
    if (exp.status === "rejected") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-900 border border-rose-200">
          {isFr ? "Rejeté" : "Rejected"}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-200">
        {exp.requestKind === "staff_advance"
          ? isFr
            ? "Avance En Attente"
            : "Advance Pending"
          : isFr
          ? "Demande En Attente"
          : "Request Pending"}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-rose-600 via-amber-600 to-slate-900 text-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-200">
            {isFr
              ? "Dépenses Directes & Demandes d'Approbation"
              : "Direct Spend & Approval Requests"}
          </div>
          <h3 className="text-base sm:text-lg font-black">
            {isFr ? "Journal des Dépenses" : "Accountant Expense Ledger"}{" "}
            <span className="text-xs font-semibold text-rose-100">
              · {academicYear} · {term}
            </span>
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {approvalThreshold > 0 && (
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25">
              {isFr ? "Seuil" : "Auto-gate"}: {approvalThreshold.toLocaleString()}{" "}
              {currencyLabel}
            </span>
          )}
          <span className="px-3 py-1 rounded-full bg-amber-300 text-slate-950 font-black">
            {currencyLabel}
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-white border border-emerald-200 p-4">
          <div className="text-[11px] font-bold text-emerald-900">
            {isFr ? "Dépenses Directes" : "Direct Spend (No Approval)"}
          </div>
          <div className="text-xl font-black text-emerald-950 tabular-nums mt-1">
            {summary.directTotal.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-amber-50 to-white border border-amber-200 p-4">
          <div className="text-[11px] font-bold text-amber-900">
            {isFr ? "Demandes En Attente" : "Pending Requests / Advances"}
          </div>
          <div className="text-xl font-black text-amber-950 tabular-nums mt-1">
            {summary.pendingRequestsTotal.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-indigo-50 to-white border border-indigo-200 p-4">
          <div className="text-[11px] font-bold text-indigo-900">
            {isFr ? "Total Approuvé" : "Total Approved"}
          </div>
          <div className="text-xl font-black text-indigo-950 tabular-nums mt-1">
            {summary.approvedTotal.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-slate-50 to-white border border-slate-200 p-4">
          <div className="text-[11px] font-bold text-slate-700">
            {isFr ? "Reste Budgétaire" : "Remaining Budget"}
          </div>
          <div className="text-xl font-black text-slate-950 tabular-nums mt-1">
            {summary.remainingBudget.toLocaleString()} {currencyLabel}
          </div>
        </div>
      </div>

      {/* Form + Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSaveExpense}
          className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-rose-50/70 via-white to-amber-50/50 border border-rose-200 p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-slate-900">
              {editingExpense
                ? isFr
                  ? "Modifier"
                  : "Edit Entry"
                : isFr
                ? "Nouvelle Écriture"
                : "New Expense / Request"}
            </h4>
            {editingExpense && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
            )}
          </div>

          {/* Direct vs Request Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setSpendMode("direct");
                setRequestKind("expense");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-black border transition cursor-pointer ${
                spendMode === "direct" && requestKind === "expense"
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-slate-700 border-slate-300"
              }`}
            >
              {isFr ? "Dépense Directe" : "Direct Spend"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSpendMode("request");
                if (requestKind === "expense") setRequestKind("expense");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-black border transition cursor-pointer ${
                spendMode === "request"
                  ? "bg-amber-500 text-slate-950 border-amber-500"
                  : "bg-white text-slate-700 border-slate-300"
              }`}
            >
              {isFr ? "Demander Permission" : "Request Approval"}
            </button>
          </div>

          {spendMode === "request" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRequestKind("expense")}
                className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  requestKind === "expense"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                {isFr ? "Achat / Service" : "Expense Permission"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRequestKind("staff_advance");
                  setCategoryName("Staff Advance / Pre-Pay Request");
                }}
                className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  requestKind === "staff_advance"
                    ? "bg-indigo-900 text-white border-indigo-900"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                {isFr ? "Avance Enseignant" : "Staff Advance (e.g. 200k)"}
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isFr ? "Catégorie" : "Category"}
            </label>
            <select
              value={categoryName}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
            >
              {categories.map((cat) => {
                const cap = budgetLimitsByCat.get(normKey(cat))?.allocated ?? 0;
                const spent = summary.spentByCat.get(normKey(cat)) ?? 0;
                return (
                  <option key={cat} value={cat}>
                    {cat}
                    {cap > 0
                      ? ` (${spent.toLocaleString()}/${cap.toLocaleString()} ${currencyLabel})`
                      : ""}
                  </option>
                );
              })}
            </select>
          </div>

          {requestKind === "staff_advance" && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Enseignant / Personnel" : "Teacher / Staff Name"}
              </label>
              <input
                type="text"
                required
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder={
                  isFr
                    ? "Ex. Tr. Jean (avance avant paie)"
                    : "e.g. Tr. Jean (advance before payday)"
                }
                className="w-full px-3 py-2 rounded-xl border border-indigo-300 text-xs text-slate-900 bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isFr ? "Intitulé / Motif" : "Title / Reason"}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                requestKind === "staff_advance"
                  ? isFr
                    ? "Avance sur salaire (urgence)"
                    : "Pre-pay salary advance (urgent problem)"
                  : isFr
                  ? "Ex. Achat Cash Power / électricité"
                  : "e.g. Cash Power electricity top-up"
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {`Amount (${currencyLabel})`}
              </label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Bénéficiaire" : "Payee / Vendor"}
              </label>
              <input
                type="text"
                value={payee}
                onChange={(e) => setPayee(e.target.value)}
                placeholder={isFr ? "Fournisseur..." : "Supplier / Staff..."}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Canal" : "Channel"}
              </label>
              <select
                value={channel}
                onChange={(e) =>
                  setChannel(
                    e.target.value === "in_hand" ? "in_hand" : "cash"
                  )
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
              >
                <option value="cash">
                  {isFr ? "Compte École" : "School Account"}
                </option>
                <option value="in_hand">
                  {isFr ? "En main" : "In Hand"}
                </option>
              </select>
            </div>
            {channel === "cash" ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr ? "Méthode" : "Payment Method"}
                </label>
                <select
                  value={paymentMethodId}
                  onChange={(e) => setPaymentMethodId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                >
                  {paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isFr ? "Référence" : "Reference #"}
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
                />
              </div>
            )}
          </div>

          {channel === "cash" && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFr ? "Référence / Reçu" : "Receipt / Reference #"}
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isFr ? "Notes" : "Notes"}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isFr ? "Détails..." : "Optional details..."}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white"
            />
          </div>

          {approvalThreshold > 0 && Number(amount) >= approvalThreshold && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] font-bold text-amber-950">
              {isFr
                ? "Montant supérieur ou égal au seuil : sera envoyé pour approbation admin."
                : `Amount meets/exceeds approval threshold (${approvalThreshold.toLocaleString()} ${currencyLabel}) — will route to Admin approval.`}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-xs font-black shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? isFr
                ? "Enregistrement..."
                : "Saving..."
              : spendMode === "direct" && requestKind === "expense"
              ? isFr
                ? "Appliquer Directement"
                : "Apply Direct Spend"
              : requestKind === "staff_advance"
              ? isFr
                ? "Envoyer Demande d'Avance"
                : "Submit Advance Request"
              : isFr
              ? "Envoyer Demande d'Approbation"
              : "Submit Permission Request"}
          </button>
        </form>

        {/* Ledger */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black text-slate-900">
              {isFr ? "Écritures & Demandes" : "Entries & Requests"} (
              {filteredExpenses.length})
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedSpendMode}
                onChange={(e) =>
                  setSelectedSpendMode(e.target.value as "ALL" | SpendMode)
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50"
              >
                <option value="ALL">{isFr ? "Tous types" : "All Modes"}</option>
                <option value="direct">{isFr ? "Direct" : "Direct"}</option>
                <option value="request">{isFr ? "Demandes" : "Requests"}</option>
              </select>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50"
              >
                <option value="ALL">
                  {isFr ? "Toutes catégories" : "All Categories"}
                </option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={selectedStatus}
                onChange={(e) =>
                  setSelectedStatus(e.target.value as "ALL" | ExpenseStatus)
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50"
              >
                <option value="ALL">
                  {isFr ? "Tous statuts" : "All Statuses"}
                </option>
                <option value="pending">{isFr ? "En attente" : "Pending"}</option>
                <option value="approved">{isFr ? "Approuvé" : "Approved"}</option>
                <option value="rejected">{isFr ? "Rejeté" : "Rejected"}</option>
              </select>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFr ? "Rechercher..." : "Search..."}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          {loading ? (
            <div className="text-xs text-slate-500 py-6">
              {isFr ? "Chargement..." : "Loading expenses..."}
            </div>
          ) : filteredExpenses.length === 0 ? (
            <div className="text-xs text-slate-500 italic py-6">
              {isFr
                ? "Aucune écriture pour cette période."
                : "No entries found for this period."}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">
                        {exp.title}
                      </span>
                      {statusBadge(exp)}
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-700">
                        {exp.categoryName}
                      </span>
                      <span>·</span>
                      <span>{exp.payee}</span>
                      <span>·</span>
                      <span>{exp.paymentMethod}</span>
                      <span>·</span>
                      <span>{new Date(exp.createdAt).toLocaleDateString()}</span>
                      {exp.reference ? <span>· Ref: {exp.reference}</span> : null}
                    </div>
                    {exp.status === "rejected" && exp.rejectionReason ? (
                      <div className="text-[11px] text-rose-700 font-semibold">
                        {isFr ? "Motif rejet:" : "Reason:"} {exp.rejectionReason}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="font-mono font-black text-rose-700 tabular-nums">
                      -{exp.amount.toLocaleString()} {currencyLabel}
                    </div>
                    {exp.status !== "approved" && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(exp)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] cursor-pointer"
                        >
                          {isFr ? "Modifier" : "Edit"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] cursor-pointer"
                        >
                          {isFr ? "Suppr." : "Delete"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
