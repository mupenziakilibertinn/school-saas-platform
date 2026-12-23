"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { AccountantLang, AccountingRulesConfig } from "./AccountantSettingsRoom";

export type FinancialTxType =
  | "fee_payment"
  | "other_income"
  | "expense"
  | "salary"
  | "transfer";

export interface FinancialTxRecord {
  id: string;
  schoolId: string;
  txType: FinancialTxType;
  category: string;
  partyName: string;
  classOrRole: string;
  term: string;
  accountName: string;
  toAccountName: string;
  amount: number;
  paymentMethod: string;
  referenceCode: string;
  receiptNumber: string;
  note: string;
  approvalStatus: "approved" | "pending_approval" | "rejected" | "reversed";
  recordedBy: string;
  createdAt: string;
}

interface AccountantTransactionsRoomProps {
  tenantKey: string;
  rules: AccountingRulesConfig;
  lang?: AccountantLang | "rw";
  actorName?: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

const DEFAULT_TERMS = ["Term 1", "Term 2", "Term 3"];
const DEFAULT_INCOME_CATEGORIES = ["School Fees", "Other Income"];
const DEFAULT_EXPENSE_CATEGORIES = ["Salaries", "Supplies", "Utilities", "Other"];

export default function AccountantTransactionsRoom({
  tenantKey,
  rules,
  lang = "en",
  actorName = "School Admin / Accountant",
  onNotify,
}: AccountantTransactionsRoomProps) {
  const termsList = useMemo(
    () => (rules.termsList?.length ? rules.termsList : DEFAULT_TERMS),
    [rules.termsList]
  );
  const incomeCategories = useMemo(
    () =>
      rules.incomeCategories?.length
        ? rules.incomeCategories
        : DEFAULT_INCOME_CATEGORIES,
    [rules.incomeCategories]
  );
  const expenseCategories = useMemo(
    () =>
      rules.expenseCategories?.length
        ? rules.expenseCategories
        : DEFAULT_EXPENSE_CATEGORIES,
    [rules.expenseCategories]
  );
  const accountsList = useMemo(
    () => (Array.isArray(rules.accounts) ? rules.accounts : []),
    [rules.accounts]
  );
  const defaultTermFee = Number(rules.defaultTermFee ?? 0);
  const currencyLabel = rules.currencyLabel || "RWF";
  const expenseApprovalThreshold = Number(rules.expenseApprovalThreshold ?? 0);
  const receiptPrefix = rules.receiptPrefix || "RCP";

  const [transactions, setTransactions] = useState<FinancialTxRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [txType, setTxType] = useState<FinancialTxType>("fee_payment");
  const [partyName, setPartyName] = useState<string>("");
  const [classOrRole, setClassOrRole] = useState<string>("");
  const [term, setTerm] = useState<string>(termsList[0] || "Term 1");
  const [category, setCategory] = useState<string>(
    incomeCategories[0] || "School Fees"
  );
  const [accountName, setAccountName] = useState<string>(
    accountsList[0]?.name || "School Cash"
  );
  const [toAccountName, setToAccountName] = useState<string>(
    accountsList[1]?.name || "Bank Account"
  );
  const [amount, setAmount] = useState<string>(
    defaultTermFee > 0 ? String(defaultTermFee) : ""
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [referenceCode, setReferenceCode] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | FinancialTxType>("ALL");

  const t = useCallback(
    (en: string, fr: string, rw: string) => {
      const currentLang = lang as string;
      if (currentLang === "fr") return fr;
      if (currentLang === "rw") return rw;
      return en;
    },
    [lang]
  );

  useEffect(() => {
    if (txType === "expense") {
      setCategory((prev) =>
        expenseCategories.includes(prev) ? prev : expenseCategories[0] || "Other"
      );
    } else if (txType === "salary") {
      setCategory("Salaries");
    } else if (txType === "transfer") {
      setCategory("Account Transfer");
    } else {
      setCategory((prev) =>
        incomeCategories.includes(prev)
          ? prev
          : incomeCategories[0] || "School Fees"
      );
    }
  }, [txType, incomeCategories, expenseCategories]);

  useEffect(() => {
    setTerm((prev) =>
      termsList.includes(prev) ? prev : termsList[0] || "Term 1"
    );
    if (accountsList.length > 0) {
      setAccountName((prev) =>
        accountsList.some((a) => a.name === prev) ? prev : accountsList[0].name
      );
      setToAccountName((prev) =>
        accountsList.some((a) => a.name === prev)
          ? prev
          : accountsList[1]?.name || accountsList[0].name
      );
    }
  }, [termsList, accountsList]);

  const loadTransactions = useCallback(async () => {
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
        const typeRaw = String(raw.txType || "fee_payment");
        const parsedType: FinancialTxType =
          typeRaw === "other_income" ||
          typeRaw === "expense" ||
          typeRaw === "salary" ||
          typeRaw === "transfer"
            ? typeRaw
            : "fee_payment";
        return {
          id: d.id,
          schoolId: String(raw.schoolId || tenantKey),
          txType: parsedType,
          category: String(raw.category || ""),
          partyName: String(raw.partyName || ""),
          classOrRole: String(raw.classOrRole || ""),
          term: String(raw.term || termsList[0] || "Term 1"),
          accountName: String(raw.accountName || "School Cash"),
          toAccountName: String(raw.toAccountName || ""),
          amount: Math.max(0, Number(raw.amount || 0)),
          paymentMethod: String(raw.paymentMethod || "Cash"),
          referenceCode: String(raw.referenceCode || ""),
          receiptNumber: String(raw.receiptNumber || ""),
          note: String(raw.note || ""),
          approvalStatus,
          recordedBy: String(raw.recordedBy || actorName),
          createdAt: String(raw.createdAt || ""),
        };
      });
      list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      setTransactions(list);
    } catch (err) {
      console.error(err);
      onNotify(
        t(
          "Could not load transactions for this school.",
          "Impossible de charger les transactions.",
          "Ntibyakunze gukura ibikorwa by'imari."
        ),
        true
      );
    } finally {
      setLoading(false);
    }
  }, [tenantKey, termsList, actorName, onNotify, t]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  const handleRecordTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey) return;
    const numericAmount = Number(amount || 0);
    if (!numericAmount || numericAmount <= 0) {
      onNotify(
        t(
          "Enter an amount greater than 0.",
          "Entrez un montant supérieur à 0.",
          "Andika umubare w'amafaranga urenze 0."
        ),
        true
      );
      return;
    }
    if (txType !== "transfer" && !partyName.trim()) {
      onNotify(
        t(
          "Enter the learner, payer, supplier, or staff name.",
          "Entrez le nom de l'élève, du payeur, du fournisseur ou de l'employé.",
          "Andika izina ry'umunyeshuri, wishyura, utanga serivisi cyangwa umukozi."
        ),
        true
      );
      return;
    }
    if (txType === "transfer" && accountName === toAccountName) {
      onNotify(
        t(
          "Select two different accounts for a transfer.",
          "Sélectionnez deux comptes différents pour un transfert.",
          "Hitamo konti ebyiri zitandukanye mu guhererekanya amafaranga."
        ),
        true
      );
      return;
    }
    if (rules.requireNoteOnAdjustment && !note.trim()) {
      onNotify(
        t(
          "This school's rules require a note/description on entries.",
          "Les règles de cette école exigent une note sur chaque entrée.",
          "Amategeko y'iri shuri asaba ibisobanuro kuri buri cyinjizwa."
        ),
        true
      );
      return;
    }
    setSubmitting(true);
    const nowIso = new Date().toISOString();
    const receiptNumber = rules.autoGenerateReceiptCode
      ? `${receiptPrefix}-${Date.now().toString().slice(-6)}`
      : "";
    const requiresApproval =
      (txType === "expense" || txType === "salary") &&
      expenseApprovalThreshold > 0 &&
      numericAmount > expenseApprovalThreshold;
    const approvalStatus: FinancialTxRecord["approvalStatus"] = requiresApproval
      ? "pending_approval"
      : "approved";
    const flags: string[] = [];
    if (
      rules.flagDuplicateReferences &&
      referenceCode.trim() &&
      transactions.some(
        (item) =>
          item.referenceCode.trim().toLowerCase() ===
          referenceCode.trim().toLowerCase()
      )
    ) {
      flags.push("duplicate_reference");
    }
    if (
      rules.flagLargeTransactions &&
      expenseApprovalThreshold > 0 &&
      numericAmount > expenseApprovalThreshold
    ) {
      flags.push("above_threshold");
    }
    try {
      const docRef = await addDoc(collection(db, "financial_transactions"), {
        schoolId: tenantKey,
        txType,
        category:
          txType === "salary"
            ? "Salaries"
            : txType === "transfer"
            ? "Account Transfer"
            : category,
        partyName:
          txType === "transfer"
            ? `${accountName} → ${toAccountName}`
            : partyName.trim(),
        classOrRole: classOrRole.trim(),
        term,
        accountName,
        toAccountName: txType === "transfer" ? toAccountName : "",
        amount: numericAmount,
        paymentMethod,
        referenceCode: referenceCode.trim(),
        receiptNumber,
        note: note.trim(),
        approvalStatus,
        recordedBy: actorName,
        createdAt: nowIso,
      });
      await addDoc(collection(db, "audit_logs"), {
        schoolId: tenantKey,
        txId: docRef.id,
        action: `created_${txType}`,
        actorName,
        amount: numericAmount,
        approvalStatus,
        receiptNumber,
        flags,
        timestamp: nowIso,
      });
      setPartyName("");
      setClassOrRole("");
      setAmount(defaultTermFee > 0 ? String(defaultTermFee) : "");
      setReferenceCode("");
      setNote("");
      onNotify(
        requiresApproval
          ? t(
              `Transaction recorded and sent to Approvals (${receiptNumber || docRef.id.slice(-6)}).`,
              "Transaction enregistrée et envoyée en approbation.",
              "Igikorwa cyanditswe kandi cyoherejwe mu kwemezwa."
            )
          : t(
              `Transaction recorded (${receiptNumber || docRef.id.slice(-6)}).`,
              "Transaction enregistrée.",
              "Igikorwa cy'imari cyanditswe neza."
            )
      );
      await loadTransactions();
    } catch (err) {
      console.error(err);
      onNotify(
        t(
          "Failed to record transaction.",
          "Échec de l'enregistrement de la transaction.",
          "Ntibyakunze kwandika igikorwa."
        ),
        true
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visibleTx = useMemo(() => {
    if (typeFilter === "ALL") return transactions;
    return transactions.filter((item) => item.txType === typeFilter);
  }, [transactions, typeFilter]);

  const typeLabel = (itemType: FinancialTxType) => {
    if (itemType === "fee_payment")
      return t("Fee Payment", "Paiement Frais", "Ubwishyu bw'Ishuri");
    if (itemType === "other_income")
      return t("Other Income", "Autre Revenu", "Ikindi Kwinjira");
    if (itemType === "expense")
      return t("Expense", "Dépense", "Amakoresho");
    if (itemType === "salary")
      return t("Staff Salary", "Salaire", "Umushahara");
    return t("Transfer", "Transfert", "Ihererekanya");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wide text-slate-900">
            {t(
              "Transactions & Transfers Ledger",
              "Registre des Transactions & Transferts",
              "Igitabo cy'Ibikorwa by'Imari n'Ihererekanya"
            )}
          </h3>
          <p className="text-xs text-slate-500">
            {t(
              `Recorded by ${actorName} • Every entry is logged with timestamp & audit trail.`,
              `Enregistré par ${actorName} • Chaque action est horodatée et tracée.`,
              `Byanditswe na ${actorName} • Buri gikorwa kibikwa hamwe n'igihe nyacyo.`
            )}
          </p>
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "ALL" | FinancialTxType)}
          className="border-2 border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold bg-white"
        >
          <option value="ALL">
            {t("All Types", "Tous les Types", "Ubwoko Bwose")}
          </option>
          <option value="fee_payment">{typeLabel("fee_payment")}</option>
          <option value="other_income">{typeLabel("other_income")}</option>
          <option value="expense">{typeLabel("expense")}</option>
          <option value="salary">{typeLabel("salary")}</option>
          <option value="transfer">{typeLabel("transfer")}</option>
        </select>
      </div>

      {/* Record Transaction Form */}
      <form
        onSubmit={handleRecordTx}
        className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 bg-slate-50 p-4 rounded-xl border border-slate-200"
      >
        <select
          value={txType}
          onChange={(e) => setTxType(e.target.value as FinancialTxType)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white sm:col-span-2"
        >
          <option value="fee_payment">{typeLabel("fee_payment")}</option>
          <option value="other_income">{typeLabel("other_income")}</option>
          <option value="expense">{typeLabel("expense")}</option>
          <option value="salary">{typeLabel("salary")}</option>
          <option value="transfer">{typeLabel("transfer")}</option>
        </select>
        {txType !== "transfer" ? (
          <>
            <input
              type="text"
              required
              placeholder={t(
                "Learner / Payer / Staff / Supplier",
                "Élève / Payeur / Employé / Fournisseur",
                "Umunyeshuri / Wishyura / Umukozi"
              )}
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white sm:col-span-2"
            />
            <input
              type="text"
              placeholder={t("Class / Role", "Classe / Poste", "Ishuri / Umwanya")}
              value={classOrRole}
              onChange={(e) => setClassOrRole(e.target.value)}
              className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
            />
          </>
        ) : (
          <>
            <select
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
            >
              {accountsList.map((a) => (
                <option key={a.id} value={a.name}>
                  {t("From", "De", "Kuva")}: {a.name}
                </option>
              ))}
            </select>
            <select
              value={toAccountName}
              onChange={(e) => setToAccountName(e.target.value)}
              className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white sm:col-span-2"
            >
              {accountsList.map((a) => (
                <option key={a.id} value={a.name}>
                  {t("To", "Vers", "Kuri")}: {a.name}
                </option>
              ))}
            </select>
          </>
        )}
        <select
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
        >
          {termsList.map((tm) => (
            <option key={tm} value={tm}>
              {tm}
            </option>
          ))}
        </select>
        {txType !== "transfer" && (
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white sm:col-span-2"
          >
            {(txType === "expense" ? expenseCategories : incomeCategories).map(
              (cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              )
            )}
          </select>
        )}
        {txType !== "transfer" && (
          <select
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
          >
            {accountsList.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        <input
          type="number"
          min={1}
          required
          placeholder={`${t("Amount", "Montant", "Umubare")} (${currencyLabel})`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
        />
        <select
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
        >
          <option value="Cash">
            {t("Cash", "Espèces", "Amafaranga (Cash)")}
          </option>
          <option value="Bank Transfer">
            {t("Bank", "Banque", "Banki")}
          </option>
          <option value="Mobile Money">Mobile Money</option>
          <option value="Cheque">{t("Cheque", "Chèque", "Sheki")}</option>
        </select>
        <input
          type="text"
          placeholder={t("Ref / Tx ID", "Réf / ID", "Nomero ya Ref")}
          value={referenceCode}
          onChange={(e) => setReferenceCode(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
        />
        <div className="sm:col-span-6 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            placeholder={t(
              "Description / Note",
              "Description / Note",
              "Ibisobanuro"
            )}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="flex-1 border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white"
          />
          <button
            type="submit"
            disabled={submitting}
            className="bg-slate-900 hover:bg-slate-800 text-white font-black uppercase text-xs px-6 py-2 rounded-xl cursor-pointer"
          >
            {submitting
              ? t("Saving...", "Enregistrement...", "Birabikwa...")
              : t("Record Transaction", "Enregistrer", "Andika Igikorwa")}
          </button>
        </div>
      </form>

      {loading ? (
        <div className="py-8 text-center text-xs font-bold text-slate-500">
          {t("Loading transactions...", "Chargement...", "Birimo gushaka...")}
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-300 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 uppercase text-[10px] font-black text-slate-700 border-b">
              <tr>
                <th className="p-3">
                  {t("Receipt", "Reçu", "Inyemezabuguzi")}
                </th>
                <th className="p-3">{t("Type", "Type", "Ubwoko")}</th>
                <th className="p-3">
                  {t(
                    "Party / Account",
                    "Partie / Compte",
                    "Uwo Bireba / Konti"
                  )}
                </th>
                <th className="p-3">{t("Category", "Catégorie", "Icyiciro")}</th>
                <th className="p-3">{t("Amount", "Montant", "Umubare")}</th>
                <th className="p-3">{t("Status", "Statut", "Imiterere")}</th>
                <th className="p-3">
                  {t("By / Time", "Par / Heure", "Na / Igihe")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y font-semibold">
              {visibleTx.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="p-3 font-mono text-[11px] text-slate-600">
                    {item.receiptNumber || "—"}
                  </td>
                  <td className="p-3 font-black text-slate-900">
                    {typeLabel(item.txType)}
                  </td>
                  <td className="p-3">
                    <div className="font-bold text-slate-900">
                      {item.partyName || "—"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.accountName} • {item.paymentMethod}
                    </div>
                  </td>
                  <td className="p-3">{item.category}</td>
                  <td className="p-3 font-black">
                    {item.amount.toLocaleString()} {currencyLabel}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        item.approvalStatus === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.approvalStatus === "pending_approval"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {item.approvalStatus.replace("_", " ")}
                    </span>
                  </td>
                  <td className="p-3 text-[11px] text-slate-600">
                    <div className="font-bold text-slate-800">
                      {item.recordedBy}
                    </div>
                    <div>
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleString()
                        : "—"}
                    </div>
                  </td>
                </tr>
              ))}
              {visibleTx.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-400">
                    {t(
                      "No financial transactions recorded yet.",
                      "Aucune transaction enregistrée pour le moment.",
                      "Nta gikorwa cy'imari kirandikwa."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
