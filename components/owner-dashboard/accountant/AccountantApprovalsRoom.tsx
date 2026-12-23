"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { AccountantLang, AccountingRulesConfig } from "./AccountantSettingsRoom";
import type { FinancialTxRecord } from "./AccountantTransactionsRoom";

interface AccountantApprovalsRoomProps {
  tenantKey: string;
  rules: AccountingRulesConfig;
  lang?: AccountantLang | "rw";
  actorName?: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

type ApprovalRequestType =
  | "expense_request"
  | "staff_advance_request"
  | "next_day_payment_edit"
  | "scoped_reset_history"
  | "scoped_reset_payments"
  | "period_clear"
  | "period_copy"
  | "accounting_settings_save"
  | "fee_assignment_change"
  | "non_student_income_high_value"
  | "material_in_hand_high_value"
  | "discount_revoke";

type SourceGroupKey =
  | "ALL"
  | "expenses_advances"
  | "discounts"
  | "payments_resets"
  | "settings_fees"
  | "legacy_tx";

type DecisionFilter = "ALL" | "approved" | "rejected" | "revoked" | "reversed";
type DiscountStatus = "pending" | "approved" | "rejected" | "revoked";

interface DiscountRequestItem {
  id: string;
  studentId: string;
  studentName?: string;
  classStream?: string;
  sourceId: string;
  sourceName: string;
  subItemId?: string;
  subItemName?: string;
  itemLabel?: string;
  grossExpected?: number;
  discountType: "amount" | "percent";
  discountValue: number;
  computedAmount: number;
  reason: string;
  status: DiscountStatus;
  requestedBy?: string;
  createdAt: string;
  term?: string;
  academicYear?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewReason?: string;
  revokedBy?: string;
  revokedAt?: string;
  revokeReason?: string;
}

interface FinanceApprovalRequestItem {
  id: string;
  type: ApprovalRequestType;
  status: "pending" | "approved" | "rejected";
  academicYear: string;
  term: string;
  requestedById?: string;
  requestedByName?: string;
  createdAt: string;
  summary: string;
  payload: Record<string, unknown>;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewReason?: string;
}

interface PendingQueueEntry {
  key: string;
  id: string;
  kind: "discount" | "request";
  sourceGroup: Exclude<SourceGroupKey, "ALL" | "legacy_tx">;
  sourceLabel: string;
  typeLabel: string;
  title: string;
  subtitle: string;
  detail: string;
  createdAt: string;
  discount?: DiscountRequestItem;
  request?: FinanceApprovalRequestItem;
}

interface DecisionHistoryRow {
  id: string;
  sourceGroup: Exclude<SourceGroupKey, "ALL">;
  sourceLabel: string;
  typeLabel: string;
  title: string;
  academicYear: string;
  term: string;
  amountLabel?: string;
  decision: "approved" | "rejected" | "revoked" | "reversed";
  reviewedBy: string;
  reviewedAt: string;
  reason: string;
}

function normalizeSchoolKey(raw: string): string {
  return String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
}

function normKey(v?: string): string {
  return String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function classifyRequestGroup(
  type: ApprovalRequestType
): Exclude<SourceGroupKey, "ALL" | "legacy_tx"> {
  if (type === "expense_request" || type === "staff_advance_request") {
    return "expenses_advances";
  }
  if (type === "discount_revoke") {
    return "discounts";
  }
  if (
    type === "next_day_payment_edit" ||
    type === "scoped_reset_history" ||
    type === "scoped_reset_payments" ||
    type === "period_clear" ||
    type === "period_copy"
  ) {
    return "payments_resets";
  }
  return "settings_fees";
}

export default function AccountantApprovalsRoom({
  tenantKey,
  rules,
  lang = "en",
  actorName = "School Owner",
  onNotify,
}: AccountantApprovalsRoomProps) {
  const [items, setItems] = useState<FinancialTxRecord[]>([]);
  const [discounts, setDiscounts] = useState<DiscountRequestItem[]>([]);
  const [requests, setRequests] = useState<FinanceApprovalRequestItem[]>([]);
  const [activeGroup, setActiveGroup] = useState<SourceGroupKey>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState<Record<string, string>>({});

  // Term decision history filters
  const [historyYear, setHistoryYear] = useState<string>("ALL");
  const [historyTerm, setHistoryTerm] = useState<string>("ALL");
  const [historyDecision, setHistoryDecision] = useState<DecisionFilter>("ALL");
  const [historySource, setHistorySource] = useState<SourceGroupKey>("ALL");
  const [historySearch, setHistorySearch] = useState<string>("");

  const cleanKey = normalizeSchoolKey(tenantKey);
  const currencyLabel = rules.currencyLabel || "RWF";
  const approvalThreshold = Number(rules.expenseApprovalThreshold ?? 0);

  const t = useCallback(
    (en: string, fr: string, rw: string) => {
      const currentLang = lang as string;
      if (currentLang === "fr") return fr;
      if (currentLang === "rw") return rw;
      return en;
    },
    [lang]
  );

  const groupMeta = useMemo(
    () => ({
      expenses_advances: {
        label: t(
          "Expenses & Staff Advances",
          "Dépenses & Avances Personnel",
          "Imikoreshereze & Ingurane z'Abakozi"
        ),
        badgeClass: "bg-rose-100 text-rose-900 border-rose-200",
        boxClass: "border-rose-200 bg-rose-50/40",
      },
      discounts: {
        label: t(
          "Discounts & Revocations",
          "Remises & Révocations",
          "Inyunganizi & Gukuraho"
        ),
        badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-200",
        boxClass: "border-indigo-200 bg-indigo-50/40",
      },
      payments_resets: {
        label: t(
          "Payments, Edits & Resets",
          "Paiements, Modifications & Réinit.",
          "Kwishyura, Guhindura & Gusubiza Inyuma"
        ),
        badgeClass: "bg-amber-100 text-amber-950 border-amber-200",
        boxClass: "border-amber-200 bg-amber-50/40",
      },
      settings_fees: {
        label: t(
          "Settings, Fees & Other Income",
          "Paramètres, Frais & Autres Revenus",
          "Igenamiterere, Amafaranga & Indi Nyungu"
        ),
        badgeClass: "bg-sky-100 text-sky-900 border-sky-200",
        boxClass: "border-sky-200 bg-sky-50/40",
      },
    }),
    [t]
  );

  const loadItems = useCallback(async () => {
    if (!tenantKey) return;
    setLoading(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, "financial_transactions"),
          where("schoolId", "==", tenantKey)
        )
      );
      const list: FinancialTxRecord[] = snap.docs.map((d) => {
        const raw = d.data();
        const statusRaw = String(raw.approvalStatus || "approved");
        const approvalStatus: FinancialTxRecord["approvalStatus"] =
          statusRaw === "pending_approval" ||
          statusRaw === "rejected" ||
          statusRaw === "reversed"
            ? statusRaw
            : "approved";
        return {
          id: d.id,
          schoolId: String(raw.schoolId || tenantKey),
          txType: (raw.txType as FinancialTxRecord["txType"]) || "expense",
          category: String(raw.category || ""),
          partyName: String(raw.partyName || ""),
          classOrRole: String(raw.classOrRole || ""),
          term: String(raw.term || ""),
          accountName: String(raw.accountName || ""),
          toAccountName: String(raw.toAccountName || ""),
          amount: Math.max(0, Number(raw.amount || 0)),
          paymentMethod: String(raw.paymentMethod || ""),
          referenceCode: String(raw.referenceCode || ""),
          receiptNumber: String(raw.receiptNumber || ""),
          note: String(raw.note || ""),
          approvalStatus,
          recordedBy: String(raw.recordedBy || ""),
          createdAt: String(raw.createdAt || ""),
        };
      });
      list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      setItems(list);
    } catch (err) {
      console.error(err);
      onNotify(
        t(
          "Could not load approvals queue.",
          "Impossible de charger la file d'approbation.",
          "Ntibyakunze gukura urutonde rw'ibyoherejwe kwemezwa."
        ),
        true
      );
    } finally {
      setLoading(false);
    }
  }, [tenantKey, onNotify, t]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  useEffect(() => {
    if (!tenantKey) return;
    const unsubDisc = onSnapshot(
      collection(db, "schools", tenantKey, "discountRequests"),
      (snap) => {
        setDiscounts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DiscountRequestItem, "id">),
          }))
        );
      }
    );
    const unsubReq = onSnapshot(
      collection(db, "schools", tenantKey, "financeApprovalRequests"),
      (snap) => {
        setRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FinanceApprovalRequestItem, "id">),
          }))
        );
      }
    );
    return () => {
      unsubDisc();
      unsubReq();
    };
  }, [tenantKey]);

  const pendingQueue = useMemo<PendingQueueEntry[]>(() => {
    const discQueue: PendingQueueEntry[] = discounts
      .filter((d) => d.status === "pending")
      .map((d) => ({
        key: `disc_${d.id}`,
        id: d.id,
        kind: "discount",
        sourceGroup: "discounts",
        sourceLabel: groupMeta.discounts.label,
        typeLabel: "Discount Request",
        title: `${d.studentName || d.studentId} — ${d.itemLabel || d.sourceName}`,
        subtitle: `${d.classStream || ""} · ${d.academicYear || ""} · ${
          d.term || ""
        } · ${t("By", "Par", "Byanditswe na")} ${d.requestedBy || "Accountant"}`,
        detail: `${Number(d.computedAmount || 0).toLocaleString()} ${currencyLabel} (${
          d.discountType === "percent" ? `${d.discountValue}%` : "Fixed"
        }) — ${d.reason || "—"}`,
        createdAt: d.createdAt || "",
        discount: d,
      }));

    const reqQueue: PendingQueueEntry[] = requests
      .filter((r) => r.status === "pending")
      .map((r) => {
        const grp = classifyRequestGroup(r.type);
        const p = r.payload || {};
        const detail =
          r.type === "expense_request" || r.type === "staff_advance_request"
            ? [
                p.requesterName ? `Staff: ${String(p.requesterName)}` : null,
                p.categoryName ? `Category: ${String(p.categoryName)}` : null,
                p.amount !== undefined
                  ? `Amount: ${Number(p.amount || 0).toLocaleString()} ${currencyLabel}`
                  : null,
                p.paymentMethod ? `Method: ${String(p.paymentMethod)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : JSON.stringify(p);
        return {
          key: `req_${r.id}`,
          id: r.id,
          kind: "request",
          sourceGroup: grp,
          sourceLabel: groupMeta[grp].label,
          typeLabel: r.type.replaceAll("_", " "),
          title: r.summary || r.type,
          subtitle: `${r.academicYear} · ${r.term} · ${t(
            "By",
            "Par",
            "Byanditswe na"
          )} ${r.requestedByName || "Accountant"}`,
          detail,
          createdAt: r.createdAt || "",
          request: r,
        };
      });

    return [...discQueue, ...reqQueue].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [discounts, requests, currencyLabel, groupMeta, t]);

  const groupedPending = useMemo(() => {
    const order: Exclude<SourceGroupKey, "ALL" | "legacy_tx">[] = [
      "expenses_advances",
      "discounts",
      "payments_resets",
      "settings_fees",
    ];
    return order
      .filter((grp) => activeGroup === "ALL" || activeGroup === grp)
      .map((grp) => ({
        group: grp,
        meta: groupMeta[grp],
        entries: pendingQueue.filter((e) => e.sourceGroup === grp),
      }));
  }, [pendingQueue, activeGroup, groupMeta]);

  const groupCounts = useMemo(() => {
    const counts: Record<Exclude<SourceGroupKey, "ALL" | "legacy_tx">, number> = {
      expenses_advances: 0,
      discounts: 0,
      payments_resets: 0,
      settings_fees: 0,
    };
    pendingQueue.forEach((e) => {
      counts[e.sourceGroup] += 1;
    });
    return counts;
  }, [pendingQueue]);

  const approvedDiscounts = useMemo(
    () =>
      discounts
        .filter((d) => d.status === "approved")
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")),
    [discounts]
  );

  const decisionHistory = useMemo<DecisionHistoryRow[]>(() => {
    const rows: DecisionHistoryRow[] = [];
    requests
      .filter((r) => r.status === "approved" || r.status === "rejected")
      .forEach((r) => {
        const grp = classifyRequestGroup(r.type);
        const amt = Number(r.payload?.amount || 0);
        rows.push({
          id: `req_hist_${r.id}`,
          sourceGroup: grp,
          sourceLabel: groupMeta[grp].label,
          typeLabel: r.type.replaceAll("_", " "),
          title: r.summary || r.type,
          academicYear: r.academicYear || "",
          term: r.term || "",
          amountLabel:
            amt > 0 ? `${amt.toLocaleString()} ${currencyLabel}` : undefined,
          decision: r.status as "approved" | "rejected",
          reviewedBy: r.reviewedBy || actorName,
          reviewedAt: r.reviewedAt || r.createdAt || "",
          reason: r.reviewReason || "—",
        });
      });

    discounts
      .filter((d) => d.status !== "pending")
      .forEach((d) => {
        const isRevoked = d.status === "revoked";
        rows.push({
          id: `disc_hist_${d.id}`,
          sourceGroup: "discounts",
          sourceLabel: groupMeta.discounts.label,
          typeLabel: isRevoked ? "Discount Revoked" : "Discount Request",
          title: `${d.studentName || d.studentId} — ${
            d.itemLabel || d.sourceName
          }`,
          academicYear: d.academicYear || "",
          term: d.term || "",
          amountLabel: `${Number(d.computedAmount || 0).toLocaleString()} ${currencyLabel}`,
          decision: d.status as "approved" | "rejected" | "revoked",
          reviewedBy: (isRevoked ? d.revokedBy : d.reviewedBy) || actorName,
          reviewedAt: (isRevoked ? d.revokedAt : d.reviewedAt) || d.createdAt || "",
          reason: (isRevoked ? d.revokeReason : d.reviewReason) || d.reason || "—",
        });
      });

    items
      .filter((tx) => tx.approvalStatus !== "pending_approval")
      .forEach((tx) => {
        rows.push({
          id: `tx_hist_${tx.id}`,
          sourceGroup: "legacy_tx",
          sourceLabel: "financial_transactions",
          typeLabel: tx.txType || "transaction",
          title: `${tx.partyName || "—"} · ${tx.category || "—"}`,
          academicYear: "",
          term: tx.term || "",
          amountLabel: `${Number(tx.amount || 0).toLocaleString()} ${currencyLabel}`,
          decision: tx.approvalStatus as "approved" | "rejected" | "reversed",
          reviewedBy: tx.recordedBy || "—",
          reviewedAt: tx.createdAt || "",
          reason: tx.note || "—",
        });
      });

    return rows.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt));
  }, [requests, discounts, items, groupMeta, currencyLabel, actorName]);

  const historyYearOptions = useMemo(() => {
    const set = new Set<string>();
    decisionHistory.forEach((r) => {
      if (r.academicYear.trim()) set.add(r.academicYear.trim());
    });
    return Array.from(set).sort().reverse();
  }, [decisionHistory]);

  const historyTermOptions = useMemo(() => {
    const set = new Set<string>();
    decisionHistory.forEach((r) => {
      if (r.term.trim()) set.add(r.term.trim());
    });
    return Array.from(set).sort();
  }, [decisionHistory]);

  const filteredDecisionHistory = useMemo(() => {
    const q = normKey(historySearch);
    return decisionHistory.filter((r) => {
      if (historyYear !== "ALL" && normKey(r.academicYear) !== normKey(historyYear))
        return false;
      if (historyTerm !== "ALL" && normKey(r.term) !== normKey(historyTerm))
        return false;
      if (historyDecision !== "ALL" && r.decision !== historyDecision)
        return false;
      if (historySource !== "ALL" && r.sourceGroup !== historySource)
        return false;
      if (q) {
        const hay = `${r.title} ${r.typeLabel} ${r.sourceLabel} ${r.reviewedBy} ${r.reason} ${r.term} ${r.academicYear}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    decisionHistory,
    historyYear,
    historyTerm,
    historyDecision,
    historySource,
    historySearch,
  ]);

  const deleteScopedDocs = async (
    colName: "feePayments" | "financialTransactions" | "financeHistory",
    academicYear: string,
    term: string
  ) => {
    const snap = await getDocs(
      query(
        collection(db, "schools", tenantKey, colName),
        where("academicYear", "==", academicYear),
        where("term", "==", term)
      )
    );
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  };

  const revokeDiscountRecord = async (
    d: DiscountRequestItem,
    reason: string,
    nowIso: string
  ) => {
    const batch = writeBatch(db);
    batch.set(
      doc(db, "schools", tenantKey, "discountRequests", d.id),
      {
        status: "revoked" satisfies DiscountStatus,
        revokedBy: actorName,
        revokedAt: nowIso,
        revokeReason: reason,
      },
      { merge: true }
    );
    batch.set(
      doc(
        db,
        "schools",
        tenantKey,
        "financeHistory",
        `disc_rev_${d.id}_${Date.now()}`
      ),
      {
        academicYear: d.academicYear || "",
        term: d.term || "",
        classStream: d.classStream || "",
        studentId: d.studentId,
        studentName: d.studentName || "",
        action: "discount_revoked",
        amount: d.computedAmount,
        details: `Revoked discount ${Number(d.computedAmount || 0).toLocaleString()} ${currencyLabel} on ${d.itemLabel || d.sourceName} (${reason})`,
        createdAt: nowIso,
        serverTs: serverTimestamp(),
      }
    );
    batch.set(doc(collection(db, "audit_logs")), {
      schoolId: tenantKey,
      requestId: d.id,
      action: "discount_revoked",
      actorName,
      amount: d.computedAmount,
      previousStatus: d.status,
      newStatus: "revoked",
      reason,
      timestamp: nowIso,
    });
    await batch.commit();
  };

  const handleRevokeApprovedDiscount = async (d: DiscountRequestItem) => {
    const key = `rev_${d.id}`;
    if (!tenantKey || busyId) return;
    const reason = (reasonDraft[key] || "").trim();
    if (!reason) {
      onNotify(
        t(
          "Enter a reason before revoking an approved discount.",
          "Entrez un motif avant de retirer la remise.",
          "Andika impamvu mbere yo gukuraho inyunganizi."
        ),
        true
      );
      return;
    }
    setBusyId(key);
    const nowIso = new Date().toISOString();
    try {
      await revokeDiscountRecord(d, reason, nowIso);
      setReasonDraft((prev) => ({ ...prev, [key]: "" }));
      onNotify(
        t(
          "Discount revoked. Student balance will update automatically.",
          "Remise retirée. Le solde de l'élève sera mis à jour.",
          "Inyunganizi yakuweho. Umwenda w'umunyeshuri urahinduka."
        )
      );
    } catch (err) {
      console.error(err);
      onNotify(
        t(
          "Could not revoke discount.",
          "Impossible de retirer la remise.",
          "Ntibyakunze gukuraho inyunganizi."
        ),
        true
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQueueDecision = async (
    entry: PendingQueueEntry,
    decision: "approved" | "rejected"
  ) => {
    if (!tenantKey || busyId) return;
    const reason = (reasonDraft[entry.key] || "").trim();
    if (decision === "rejected" && !reason) {
      onNotify(
        t(
          "Enter a reason before rejecting a request.",
          "Entrez un motif avant de rejeter.",
          "Andika impamvu mbere yo kwanga."
        ),
        true
      );
      return;
    }
    setBusyId(entry.key);
    const nowIso = new Date().toISOString();
    try {
      if (decision === "rejected") {
        const colName =
          entry.kind === "discount"
            ? "discountRequests"
            : "financeApprovalRequests";
        const batch = writeBatch(db);
        batch.set(
          doc(db, "schools", tenantKey, colName, entry.id),
          {
            status: "rejected",
            reviewedBy: actorName,
            reviewedAt: nowIso,
            reviewReason: reason,
          },
          { merge: true }
        );
        if (
          entry.kind === "request" &&
          entry.request &&
          (entry.request.type === "expense_request" ||
            entry.request.type === "staff_advance_request")
        ) {
          const expenseId = String(entry.request.payload?.expenseId || "");
          if (expenseId) {
            const rejectedPatch = {
              status: "rejected",
              approvalStatus: "rejected",
              rejectionReason: reason,
              reviewedBy: actorName,
              reviewedAt: nowIso,
              updatedAt: nowIso,
            };
            batch.set(
              doc(db, "schools", tenantKey, "expenses", expenseId),
              rejectedPatch,
              { merge: true }
            );
            batch.set(
              doc(db, "schools", tenantKey, "financialTransactions", expenseId),
              rejectedPatch,
              { merge: true }
            );
          }
        }
        batch.set(doc(collection(db, "audit_logs")), {
          schoolId: tenantKey,
          requestId: entry.id,
          action: `queue_${entry.kind}_rejected`,
          actorName,
          reason,
          timestamp: nowIso,
        });
        await batch.commit();
        setReasonDraft((prev) => ({ ...prev, [entry.key]: "" }));
        onNotify(t("Request rejected.", "Demande rejetée.", "Byanzwe."));
        return;
      }

      if (entry.kind === "discount" && entry.discount) {
        const d = entry.discount;
        const batch = writeBatch(db);
        batch.set(
          doc(db, "schools", tenantKey, "discountRequests", d.id),
          {
            status: "approved",
            reviewedBy: actorName,
            reviewedAt: nowIso,
            reviewReason: reason,
          },
          { merge: true }
        );
        batch.set(
          doc(
            db,
            "schools",
            tenantKey,
            "financeHistory",
            `disc_appr_${d.id}_${Date.now()}`
          ),
          {
            academicYear: d.academicYear || "",
            term: d.term || "",
            classStream: d.classStream || "",
            studentId: d.studentId,
            studentName: d.studentName || "",
            action: "discount_approved",
            amount: d.computedAmount,
            details: `Approved discount ${d.computedAmount.toLocaleString()} ${currencyLabel} on ${d.itemLabel || d.sourceName}`,
            createdAt: nowIso,
            serverTs: serverTimestamp(),
          }
        );
        batch.set(doc(collection(db, "audit_logs")), {
          schoolId: tenantKey,
          requestId: d.id,
          action: "discount_approved",
          actorName,
          amount: d.computedAmount,
          reason,
          timestamp: nowIso,
        });
        await batch.commit();
      } else if (entry.kind === "request" && entry.request) {
        const req = entry.request;
        const p = req.payload || {};
        if (req.type === "discount_revoke") {
          const discountId = String(p.discountId || "");
          const targetDiscount = discounts.find((d) => d.id === discountId);
          if (targetDiscount) {
            await revokeDiscountRecord(
              targetDiscount,
              reason || String(p.reason || "Revoked via admin approval"),
              nowIso
            );
          }
        }
        const batch = writeBatch(db);
        if (
          req.type === "expense_request" ||
          req.type === "staff_advance_request"
        ) {
          const expenseId = String(p.expenseId || "");
          if (expenseId) {
            const approvedPatch = {
              status: "approved",
              approvalStatus: "approved",
              rejectionReason: "",
              reviewedBy: actorName,
              reviewedAt: nowIso,
              updatedAt: nowIso,
            };
            batch.set(
              doc(db, "schools", tenantKey, "expenses", expenseId),
              approvedPatch,
              { merge: true }
            );
            batch.set(
              doc(db, "schools", tenantKey, "financialTransactions", expenseId),
              approvedPatch,
              { merge: true }
            );
          }
          batch.set(
            doc(
              db,
              "schools",
              tenantKey,
              "financeHistory",
              `req_appr_${req.id}_${Date.now()}`
            ),
            {
              academicYear: req.academicYear || "",
              term: req.term || "",
              action:
                req.type === "staff_advance_request"
                  ? "staff_advance_approved"
                  : "expense_request_approved",
              itemLabel: req.summary,
              amount: Number(p.amount || 0),
              accountName: String(p.paymentMethod || ""),
              details: `Approved by ${actorName}${reason ? ` (${reason})` : ""}`,
              createdAt: nowIso,
              serverTs: serverTimestamp(),
            }
          );
        } else if (req.type === "next_day_payment_edit") {
          const paymentId = String(p.paymentId || "");
          const nextPayload = (p.nextPayload || {}) as Record<string, unknown>;
          if (paymentId) {
            const approvedPayload = {
              ...nextPayload,
              status: "approved",
              reviewedBy: actorName,
              reviewedAt: nowIso,
              updatedAt: nowIso,
            };
            batch.set(
              doc(db, "schools", tenantKey, "feePayments", paymentId),
              approvedPayload,
              { merge: true }
            );
            batch.set(
              doc(db, "schools", tenantKey, "financialTransactions", paymentId),
              approvedPayload,
              { merge: true }
            );
          }
        } else if (req.type === "accounting_settings_save") {
          const settingsPayload = (p.firestorePayload || {}) as Record<
            string,
            unknown
          >;
          if (cleanKey) {
            batch.set(
              doc(db, "accounting_settings", cleanKey),
              { ...settingsPayload, updatedAt: nowIso },
              { merge: true }
            );
          }
        } else if (req.type === "fee_assignment_change") {
          batch.set(
            doc(
              db,
              "schools",
              tenantKey,
              "financeEnrollments",
              `${req.academicYear}__${req.term}`
            ),
            {
              academicYear: req.academicYear,
              term: req.term,
              classAssignments: p.classAssignments || {},
              enrollments: p.enrollments || {},
              updatedAt: nowIso,
            },
            { merge: true }
          );
        } else if (req.type === "non_student_income_high_value") {
          const txId = String(p.txId || `inc_${Date.now()}`);
          const txPayload = (p.payload || {}) as Record<string, unknown>;
          batch.set(
            doc(db, "schools", tenantKey, "financialTransactions", txId),
            {
              ...txPayload,
              status: "approved",
              reviewedBy: actorName,
              reviewedAt: nowIso,
            },
            { merge: true }
          );
        } else if (req.type === "scoped_reset_history") {
          await deleteScopedDocs("financeHistory", req.academicYear, req.term);
        } else if (req.type === "scoped_reset_payments") {
          await deleteScopedDocs("feePayments", req.academicYear, req.term);
          await deleteScopedDocs(
            "financialTransactions",
            req.academicYear,
            req.term
          );
        }

        batch.set(
          doc(db, "schools", tenantKey, "financeApprovalRequests", req.id),
          {
            status: "approved",
            reviewedBy: actorName,
            reviewedAt: nowIso,
            reviewReason: reason,
          },
          { merge: true }
        );
        batch.set(doc(collection(db, "audit_logs")), {
          schoolId: tenantKey,
          requestId: req.id,
          action: `queue_${req.type}_approved`,
          actorName,
          reason,
          timestamp: nowIso,
        });
        await batch.commit();
      }

      setReasonDraft((prev) => ({ ...prev, [entry.key]: "" }));
      onNotify(
        t(
          "Approved and applied to accountant records.",
          "Approuvé et appliqué aux registres comptables.",
          "Byemejwe kandi byashyizwe mu mibare y'umucungamutungo."
        )
      );
    } catch (err) {
      console.error(err);
      onNotify(
        t(
          "Could not apply approval.",
          "Impossible d'appliquer l'approbation.",
          "Ntibyakunze gushyira mu bikorwa icyemezo."
        ),
        true
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDecision = async (
    tx: FinancialTxRecord,
    decision: "approved" | "rejected" | "reversed"
  ) => {
    const reason = (reasonDraft[tx.id] || "").trim();
    if ((decision === "rejected" || decision === "reversed") && !reason) {
      onNotify(
        t(
          "Enter a reason before rejecting or reversing a transaction.",
          "Entrez un motif avant de rejeter ou d'annuler une transaction.",
          "Andika impamvu mbere yo kwanga cyangwa guhagarika igikorwa."
        ),
        true
      );
      return;
    }
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, "financial_transactions", tx.id), {
        approvalStatus: decision,
        reviewedBy: actorName,
        reviewedAt: nowIso,
        reviewReason: reason,
      });
      await addDoc(collection(db, "audit_logs"), {
        schoolId: tenantKey,
        txId: tx.id,
        action: `status_${decision}`,
        actorName,
        amount: tx.amount,
        previousStatus: tx.approvalStatus,
        newStatus: decision,
        reason,
        timestamp: nowIso,
      });
      setReasonDraft((prev) => ({ ...prev, [tx.id]: "" }));
      onNotify(
        t(
          `Transaction marked as ${decision.replace("_", " ")}.`,
          `Transaction marquée comme ${decision}.`,
          `Igikorwa cyashyizwe ku rwego rwa ${decision}.`
        )
      );
      await loadItems();
    } catch (err) {
      console.error(err);
      onNotify(
        t(
          "Could not update transaction status.",
          "Impossible de mettre à jour le statut.",
          "Ntibyakunze guhindura imiterere y'igikorwa."
        ),
        true
      );
    }
  };

  if (loading) {
    return (
      <div className="py-8 text-center text-xs font-bold text-slate-500">
        {t("Loading approvals...", "Chargement...", "Birimo gushaka...")}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-semibold">
        {t(
          `Approval threshold: ${approvalThreshold.toLocaleString()} ${currencyLabel}. Pending items are grouped by source, and all past approvals/rejections are archived below by term.`,
          `Seuil d'approbation : ${approvalThreshold.toLocaleString()} ${currencyLabel}. Les demandes sont regroupées par source, avec l'historique complet par trimestre.`,
          `Umubare wo kwemeza: ${approvalThreshold.toLocaleString()} ${currencyLabel}. Ibisabwa biri mu matsinda, n'amateka y'ibyemejwe/byanzwe ari munsi.`
        )}
      </div>

      {/* Source Group Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveGroup("ALL")}
          className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
            activeGroup === "ALL"
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-white text-slate-700 border-slate-300"
          }`}
        >
          {t("All Sources", "Toutes sources", "Byose")} ({pendingQueue.length})
        </button>
        {(
          [
            "expenses_advances",
            "discounts",
            "payments_resets",
            "settings_fees",
          ] as const
        ).map((grp) => (
          <button
            key={grp}
            type="button"
            onClick={() => setActiveGroup(grp)}
            className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
              activeGroup === grp
                ? "bg-indigo-900 text-white border-indigo-900"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            {groupMeta[grp].label} ({groupCounts[grp]})
          </button>
        ))}
      </div>

      {/* Grouped Pending Queues */}
      <div className="space-y-4">
        {groupedPending.map(({ group, meta, entries }) => (
          <div
            key={group}
            className={`rounded-xl border p-4 space-y-3 ${meta.boxClass}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                {meta.label} ({entries.length})
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${meta.badgeClass}`}
              >
                {group.replace("_", " ")}
              </span>
            </div>
            {entries.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                {t(
                  "No pending requests in this source.",
                  "Aucune demande en attente dans cette source.",
                  "Nta busabe butegereje muri iri tsinda."
                )}
              </p>
            ) : (
              <div className="space-y-2.5">
                {entries.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black uppercase mr-2">
                          {entry.typeLabel}
                        </span>
                        <span className="text-xs font-black text-slate-900">
                          {entry.title}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {entry.subtitle}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 break-all">
                      {entry.detail}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder={t("Reason...", "Motif...", "Impamvu...")}
                        value={reasonDraft[entry.key] || ""}
                        onChange={(e) =>
                          setReasonDraft((prev) => ({
                            ...prev,
                            [entry.key]: e.target.value,
                          }))
                        }
                        className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs flex-1 min-w-[180px]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === entry.key}
                          onClick={() =>
                            void handleQueueDecision(entry, "rejected")
                          }
                          className="bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black uppercase px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          {t("Reject", "Rejeter", "Anga")}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === entry.key}
                          onClick={() =>
                            void handleQueueDecision(entry, "approved")
                          }
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          {busyId === entry.key
                            ? t("Applying...", "Application...", "Birashyirwaho...")
                            : t("Approve & Apply", "Approuver", "Emeza")}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Approved Discounts (Soft-Revoke Section) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
          {t(
            `Approved Discounts — Revoke / Remove (${approvedDiscounts.length})`,
            `Remises Approuvées — Retirer (${approvedDiscounts.length})`,
            `Inyunganizi Zemejwe — Gukuraho (${approvedDiscounts.length})`
          )}
        </h4>
        {approvedDiscounts.length === 0 ? (
          <p className="text-xs text-slate-500 italic">
            {t(
              "No approved discounts.",
              "Aucune remise approuvée.",
              "Nta nyunganizi zemejwe."
            )}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {approvedDiscounts.map((d) => {
              const revKey = `rev_${d.id}`;
              return (
                <div
                  key={d.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-black text-slate-900">
                      {d.studentName || d.studentId} —{" "}
                      {d.itemLabel || d.sourceName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {Number(d.computedAmount || 0).toLocaleString()}{" "}
                      {currencyLabel} · {d.academicYear || ""}{" "}
                      {d.term || ""} · {d.reason || "—"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={t(
                        "Revoke reason...",
                        "Motif de retrait...",
                        "Impamvu yo gukuraho..."
                      )}
                      value={reasonDraft[revKey] || ""}
                      onChange={(e) =>
                        setReasonDraft((prev) => ({
                          ...prev,
                          [revKey]: e.target.value,
                        }))
                      }
                      className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs w-44"
                    />
                    <button
                      type="button"
                      disabled={busyId === revKey}
                      onClick={() => void handleRevokeApprovedDiscount(d)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black uppercase px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {busyId === revKey
                        ? t("Revoking...", "Retrait...", "Birasubikwa...")
                        : t("Revoke", "Retirer", "Kuraho")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Term History: All Approved, Rejected, Revoked & Reversed Decisions */}
      <div className="rounded-xl border border-slate-300 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
            {t(
              "Term Approvals & Rejections History",
              "Historique des Approbations & Rejets (Trimestre)",
              "Amateka y'Ibyemejwe n'Ibyanzwe (Igihembwe)"
            )}{" "}
            ({filteredDecisionHistory.length})
          </h4>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={historyYear}
              onChange={(e) => setHistoryYear(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-slate-50"
            >
              <option value="ALL">
                {t("All Years", "Toutes années", "Imyaka yose")}
              </option>
              {historyYearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={historyTerm}
              onChange={(e) => setHistoryTerm(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-slate-50"
            >
              <option value="ALL">
                {t("All Terms", "Tous trimestres", "Ibihembwe byose")}
              </option>
              {historyTermOptions.map((tr) => (
                <option key={tr} value={tr}>
                  {tr}
                </option>
              ))}
            </select>
            <select
              value={historyDecision}
              onChange={(e) => setHistoryDecision(e.target.value as DecisionFilter)}
              className="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-slate-50"
            >
              <option value="ALL">
                {t("All Decisions", "Toutes décisions", "Byose")}
              </option>
              <option value="approved">
                {t("Approved", "Approuvé", "Byemejwe")}
              </option>
              <option value="rejected">
                {t("Rejected", "Rejeté", "Byanzwe")}
              </option>
              <option value="revoked">
                {t("Revoked", "Retiré", "Byakuweho")}
              </option>
              <option value="reversed">
                {t("Reversed", "Annulé", "Byasubijwe inyuma")}
              </option>
            </select>
            <select
              value={historySource}
              onChange={(e) => setHistorySource(e.target.value as SourceGroupKey)}
              className="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold bg-slate-50"
            >
              <option value="ALL">
                {t("All Sources", "Toutes sources", "Inkomoko zose")}
              </option>
              <option value="expenses_advances">
                {groupMeta.expenses_advances.label}
              </option>
              <option value="discounts">{groupMeta.discounts.label}</option>
              <option value="payments_resets">
                {groupMeta.payments_resets.label}
              </option>
              <option value="settings_fees">
                {groupMeta.settings_fees.label}
              </option>
              <option value="legacy_tx">financial_transactions</option>
            </select>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder={t("Search history...", "Rechercher...", "Shakisha...")}
              className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs"
            />
          </div>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 uppercase text-[10px] font-black text-slate-700 border-b">
              <tr>
                <th className="p-2.5">{t("Decision", "Décision", "Icyemezo")}</th>
                <th className="p-2.5">
                  {t("Source / Type", "Source / Type", "Inkomoko")}
                </th>
                <th className="p-2.5">{t("Item", "Élément", "Icyo bireba")}</th>
                <th className="p-2.5">
                  {t("Term", "Trimestre", "Igihembwe")}
                </th>
                <th className="p-2.5">{t("Amount", "Montant", "Umubare")}</th>
                <th className="p-2.5">
                  {t("By / Date", "Par / Date", "Uwemeje")}
                </th>
                <th className="p-2.5">{t("Reason", "Motif", "Impamvu")}</th>
              </tr>
            </thead>
            <tbody className="divide-y font-semibold">
              {filteredDecisionHistory.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="p-2.5 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        row.decision === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : row.decision === "rejected"
                          ? "bg-rose-100 text-rose-800"
                          : row.decision === "revoked"
                          ? "bg-amber-100 text-amber-950"
                          : "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {row.decision}
                    </span>
                  </td>
                  <td className="p-2.5">
                    <div className="text-[11px] font-black text-slate-800">
                      {row.sourceLabel}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {row.typeLabel}
                    </div>
                  </td>
                  <td className="p-2.5 font-bold text-slate-900">
                    {row.title}
                  </td>
                  <td className="p-2.5 whitespace-nowrap text-[11px] text-slate-600">
                    {[row.academicYear, row.term].filter(Boolean).join(" · ") ||
                      "—"}
                  </td>
                  <td className="p-2.5 whitespace-nowrap font-mono">
                    {row.amountLabel || "—"}
                  </td>
                  <td className="p-2.5 text-[11px] text-slate-600">
                    <div className="font-bold text-slate-800">
                      {row.reviewedBy}
                    </div>
                    <div className="text-[10px]">
                      {row.reviewedAt
                        ? new Date(row.reviewedAt).toLocaleString()
                        : "—"}
                    </div>
                  </td>
                  <td className="p-2.5 text-[11px] text-slate-600">
                    {row.reason}
                  </td>
                </tr>
              ))}
              {filteredDecisionHistory.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-400">
                    {t(
                      "No past approvals or rejections match this filter.",
                      "Aucune décision passée ne correspond à ce filtre.",
                      "Nta cyemezo cyashize gihuye n'iri shungura."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legacy financial_transactions review table */}
      <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-100 border-b flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
            {t(
              "Source: Legacy financial_transactions Ledger",
              "Source : Registre financial_transactions",
              "Inkomoko: Urutonde rwa financial_transactions"
            )}{" "}
            ({items.length})
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 uppercase text-[10px] font-black text-slate-700 border-b">
              <tr>
                <th className="p-3">
                  {t("Receipt", "Reçu", "Inyemezabuguzi")}
                </th>
                <th className="p-3">
                  {t(
                    "Party / Category",
                    "Partie / Catégorie",
                    "Uwo Bireba / Icyiciro"
                  )}
                </th>
                <th className="p-3">{t("Amount", "Montant", "Umubare")}</th>
                <th className="p-3">
                  {t("Recorded By", "Par", "Byanditswe na")}
                </th>
                <th className="p-3">{t("Status", "Statut", "Imiterere")}</th>
                <th className="p-3">
                  {t("Reason / Note", "Motif / Note", "Impamvu")}
                </th>
                <th className="p-3 text-right">
                  {t("Actions", "Actions", "Ibikorwa")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y font-semibold">
              {items.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className="p-3 font-mono text-[11px] text-slate-600">
                    {tx.receiptNumber || "—"}
                  </td>
                  <td className="p-3">
                    <div className="font-black text-slate-900">
                      {tx.partyName || "—"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {tx.category}
                    </div>
                  </td>
                  <td className="p-3 font-black">
                    {tx.amount.toLocaleString()} {currencyLabel}
                  </td>
                  <td className="p-3 text-[11px]">{tx.recordedBy}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        tx.approvalStatus === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : tx.approvalStatus === "pending_approval"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {tx.approvalStatus.replace("_", " ")}
                    </span>
                  </td>
                  <td className="p-3">
                    <input
                      type="text"
                      placeholder={t("Reason...", "Motif...", "Impamvu...")}
                      value={reasonDraft[tx.id] || ""}
                      onChange={(e) =>
                        setReasonDraft((prev) => ({
                          ...prev,
                          [tx.id]: e.target.value,
                        }))
                      }
                      className="border border-slate-300 rounded-lg px-2 py-1 text-xs w-32"
                    />
                  </td>
                  <td className="p-3 text-right space-x-2 whitespace-nowrap">
                    {tx.approvalStatus !== "approved" && (
                      <button
                        type="button"
                        onClick={() => handleDecision(tx, "approved")}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-lg cursor-pointer"
                      >
                        {t("Approve", "Approuver", "Emeza")}
                      </button>
                    )}
                    {tx.approvalStatus === "pending_approval" && (
                      <button
                        type="button"
                        onClick={() => handleDecision(tx, "rejected")}
                        className="bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-lg cursor-pointer"
                      >
                        {t("Reject", "Rejeter", "Anga")}
                      </button>
                    )}
                    {tx.approvalStatus !== "reversed" && (
                      <button
                        type="button"
                        onClick={() => handleDecision(tx, "reversed")}
                        className="bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-lg cursor-pointer"
                      >
                        {t("Reverse", "Annuler", "Subiza Inyuma")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-400">
                    {t(
                      "No transactions available for review.",
                      "Aucune transaction à examiner.",
                      "Nta bikorwa bihari byo gusuzuma."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
