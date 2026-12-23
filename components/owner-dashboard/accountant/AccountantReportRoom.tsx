"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

export type AccountantLang = "en" | "fr" | "rw";

export interface AccountingRulesConfig {
  currencyLabel?: string;
  defaultTermFee?: number;
  termsList?: string[];
  [key: string]: unknown;
}

interface AccountantReportRoomProps {
  tenantKey: string;
  rules?: AccountingRulesConfig;
  lang?: AccountantLang;
  onNotify: (msg: string, isError?: boolean) => void;
  academicYear?: string;
  term?: string;
}

type ActivityMode = "all_stream" | "sequence_a_b" | "by_accountant";

interface StudentRow {
  id: string;
  name: string;
  sdmsCode: string;
  classStream: string;
  levelKey: string;
  levelTitle: string;
  levelOrder: number;
  assignedOverride?: number;
}

interface AccountantMeta {
  key: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
}

interface ActivityRecord {
  id: string;
  source: string;
  kind:
    | "fee"
    | "income"
    | "expense"
    | "salary"
    | "transfer"
    | "reversal"
    | "discount"
    | "assignment"
    | "other";
  status: string;
  amount: number;
  method: string;
  itemLabel: string;
  studentId: string;
  studentName: string;
  classStream: string;
  term: string;
  academicYear: string;
  createdAt: string;
  accountantKey: string;
  accountantName: string;
  accountantEmail: string;
  accountantPhone: string;
}

function normKey(v?: unknown): string {
  return String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normPhone(v?: unknown): string {
  return String(v || "").replace(/\D+/g, "").trim();
}

function resolveLevel(
  rawLevel?: string,
  classStream?: string
): {
  key: string;
  title: string;
  order: number;
} {
  const k = normKey(rawLevel);
  const c = normKey(classStream);
  if (
    k.includes("nursery") ||
    k.includes("baby") ||
    k.includes("pre") ||
    c.includes("baby") ||
    c.includes("nursery")
  ) {
    return { key: "nursery", title: "Nursery Level", order: 1 };
  }
  if (k.includes("primary") || /^p\s*[1-6]/.test(c)) {
    return { key: "primary", title: "Primary Level", order: 2 };
  }
  if (
    k.includes("o-level") ||
    k.includes("olevel") ||
    k.includes("ordinary") ||
    /^s\s*[1-3]/.test(c)
  ) {
    return { key: "oLevel", title: "Secondary (O-Level)", order: 3 };
  }
  if (
    k.includes("a-level") ||
    k.includes("alevel") ||
    k.includes("advanced") ||
    /^s\s*[4-6]/.test(c)
  ) {
    return { key: "aLevel", title: "Secondary (A-Level)", order: 4 };
  }
  return { key: k || "primary", title: rawLevel?.trim() || "Primary Level", order: 5 };
}

function compareClassChronological(a: string, b: string): number {
  const rank = (raw: string): [number, number, string] => {
    const k = normKey(raw);
    const p = k.match(/\bp\s*([1-6])\b/) || k.match(/primary\s*([1-6])/);
    if (p) return [20, Number(p[1]), raw];
    const s = k.match(/\bs\s*([1-6])\b/) || k.match(/senior\s*([1-6])/);
    if (s) return [30, Number(s[1]), raw];
    if (k.includes("baby")) return [10, 1, raw];
    if (k.includes("middle")) return [10, 2, raw];
    if (k.includes("top")) return [10, 3, raw];
    return [50, 99, raw];
  };
  const [tA, gA, rA] = rank(a);
  const [tB, gB, rB] = rank(b);
  if (tA !== tB) return tA - tB;
  if (gA !== gB) return gA - gB;
  return rA.localeCompare(rB, undefined, { numeric: true, sensitivity: "base" });
}

function normalizeKind(
  raw: unknown,
  fallback: ActivityRecord["kind"]
): ActivityRecord["kind"] {
  const k = normKey(raw);
  if (k.includes("disc")) return "discount";
  if (k.includes("assign") || k.includes("enroll")) return "assignment";
  if (k.includes("fee") || k.includes("tuition")) return "fee";
  if (k.includes("exp") || k.includes("outflow")) return "expense";
  if (k.includes("sal") || k.includes("payroll")) return "salary";
  if (k.includes("trans")) return "transfer";
  if (k.includes("rev") || k.includes("refund") || k.includes("cancel")) return "reversal";
  if (k.includes("inc") || k.includes("receipt")) return "income";
  return fallback;
}

function toIso(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  if (
    typeof raw === "object" &&
    raw !== null &&
    "toDate" in raw &&
    typeof (raw as { toDate: () => Date }).toDate === "function"
  ) {
    const d = (raw as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  const d = new Date(String(raw));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function buildAccountantKey(
  id?: unknown,
  email?: unknown,
  phone?: unknown,
  name?: unknown
): string {
  return normKey(email) || normPhone(phone) || normKey(id) || normKey(name) || "unassigned";
}

function extractAssignedAmountForStudent(
  student: StudentRow,
  settingsDocs: Record<string, unknown>[],
  rules: AccountingRulesConfig | undefined,
  academicYear: string,
  term: string
): number {
  if (typeof student.assignedOverride === "number") {
    return student.assignedOverride;
  }
  const periodKey = `${String(academicYear || "").trim().toLowerCase()}__${String(
    term || ""
  )
    .trim()
    .toLowerCase()}`;
  const configs: Record<string, unknown>[] = [
    ...settingsDocs,
    ...(rules && typeof rules === "object"
      ? [rules as unknown as Record<string, unknown>]
      : []),
  ];
  const clsUpper = student.classStream.trim().toUpperCase();
  const clsKey = normKey(student.classStream);
  const lvlKey = normKey(student.levelKey);
  let foundAmount: number | null = null;

  for (const cfg of configs) {
    const pMap = (cfg.periodDataByKey || {}) as Record<string, Record<string, unknown>>;
    const pObj = pMap[periodKey] || pMap[term] || {};
    const feeRules = [
      ...(Array.isArray(pObj.feeRules) ? pObj.feeRules : []),
      ...(Array.isArray(cfg.feeRules) ? cfg.feeRules : []),
    ] as Record<string, unknown>[];
    for (const fr of feeRules) {
      const rTerm = String(fr.term || "").trim();
      const rYear = String(fr.academicYear || "").trim();
      if (rTerm && normKey(rTerm) !== normKey(term)) continue;
      if (rYear && normKey(rYear) !== normKey(academicYear)) continue;
      const rClass = String(fr.className || "").trim().toUpperCase();
      const rLevel = normKey(String(fr.levelKey || fr.levelLabel || ""));
      const amt = Number(fr.amount ?? 0);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      if (rClass && rClass === clsUpper) {
        foundAmount = amt;
        break;
      }
      if (!rClass && rLevel && (rLevel === lvlKey || rLevel === normKey(student.levelTitle))) {
        foundAmount = amt;
      }
    }
    if (foundAmount !== null) break;

    const cats = [
      ...(Array.isArray(pObj.categories) ? pObj.categories : []),
      ...(Array.isArray(cfg.categories) ? cfg.categories : []),
    ] as Record<string, unknown>[];
    let catSum = 0;
    for (const cat of cats) {
      const kind = normKey(cat.kind || cat.type || "");
      if (kind === "expense" || kind === "expenditure") continue;
      const clsAmounts = (cat.classAmounts || {}) as Record<string, number>;
      const lvlAmounts = (cat.levelAmounts || {}) as Record<string, number>;
      if (clsAmounts[clsUpper] !== undefined) {
        catSum += Math.max(0, Number(clsAmounts[clsUpper]) || 0);
      } else {
        const clsMatch = Object.entries(clsAmounts).find(([k]) => normKey(k) === clsKey);
        if (clsMatch) {
          catSum += Math.max(0, Number(clsMatch[1]) || 0);
        } else {
          const lvlMatch = Object.entries(lvlAmounts).find(
            ([k]) => normKey(k) === lvlKey || normKey(k) === normKey(student.levelTitle)
          );
          if (lvlMatch) {
            catSum += Math.max(0, Number(lvlMatch[1]) || 0);
          } else {
            catSum += Math.max(0, Number(cat.defaultAmount ?? cat.amount ?? 0) || 0);
          }
        }
      }
    }
    if (catSum > 0) {
      foundAmount = catSum;
      break;
    }
  }
  if (foundAmount !== null) return foundAmount;
  return Math.max(0, Number(rules?.defaultTermFee ?? 0) || 0);
}

export default function AccountantReportRoom({
  tenantKey,
  rules,
  lang = "en",
  onNotify,
  academicYear = "2026-2027",
  term = "Term 2",
}: AccountantReportRoomProps) {
  const isFr = lang === "fr";
  const currencyLabel = rules?.currencyLabel || "RWF";

  const [activityMode, setActivityMode] = useState<ActivityMode>("sequence_a_b");
  const [selectedLevel, setSelectedLevel] = useState<string>("ALL");
  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [selectedAccountant, setSelectedAccountant] = useState<string>("ALL");
  const [selectedKind, setSelectedKind] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [materialsCount, setMaterialsCount] = useState<number>(0);
  const [settingsDocs, setSettingsDocs] = useState<Record<string, unknown>[]>([]);
  const [assignedAccountants, setAssignedAccountants] = useState<AccountantMeta[]>([]);
  const [docsBySource, setDocsBySource] = useState<
    Record<string, Array<{ id: string; data: Record<string, unknown> }>>
  >({
    financialTransactions: [],
    feePayments: [],
    expenses: [],
    financeHistory: [],
    discountRequests: [],
    ledger_records: [],
  });

  const tText = useCallback(
    (en: string, fr: string, rw: string) => {
      if (lang === "fr") return fr;
      if (lang === "rw") return rw;
      return en;
    },
    [lang]
  );

  // Settings docs (for assigned fees & materials count)
  useEffect(() => {
    if (!tenantKey) return;
    const cleanKey = tenantKey.trim().toLowerCase().replace(/\s+/g, "");
    const unsubs: Array<() => void> = [];
    const watchDoc = (tag: string, ref: ReturnType<typeof doc>) => {
      unsubs.push(
        onSnapshot(
          ref,
          (snap) => {
            setSettingsDocs((prev) => {
              const rest = prev.filter((d) => d.__tag !== tag);
              if (!snap.exists()) return rest;
              const data = (snap.data() || {}) as Record<string, unknown>;
              if (tag === "accounting") {
                const mats = Array.isArray(data.studentMaterials)
                  ? data.studentMaterials
                  : Array.isArray(data.materials)
                  ? data.materials
                  : [];
                setMaterialsCount(mats.length);
              }
              return [...rest, { __tag: tag, ...data }];
            });
          },
          () => {}
        )
      );
    };
    if (cleanKey) watchDoc("root_acct", doc(db, "accounting_settings", cleanKey));
    watchDoc("accounting", doc(db, "schools", tenantKey, "settings", "accounting"));
    watchDoc("finance", doc(db, "schools", tenantKey, "settings", "finance"));
    return () => unsubs.forEach((u) => u());
  }, [tenantKey]);

  // Students
  useEffect(() => {
    if (!tenantKey) return;
    return onSnapshot(
      collection(db, "schools", tenantKey, "students"),
      (snap) => {
        const list: StudentRow[] = snap.docs
          .map((d): StudentRow | null => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            const name = String(raw.name || raw.fullName || "").trim();
            if (!name) return null;
            const classStream = String(
              raw.classStream || raw.className || raw.class || "Unassigned"
            ).trim();
            const lvl = resolveLevel(String(raw.level || ""), classStream);
            const overrideRaw = raw.assignedFee ?? raw.expectedFee ?? raw.amountDue;
            const assignedOverride =
              overrideRaw !== undefined && Number.isFinite(Number(overrideRaw))
                ? Math.max(0, Number(overrideRaw))
                : undefined;
            return {
              id: d.id,
              name,
              sdmsCode: String(raw.sdmsCode || "").trim(),
              classStream,
              levelKey: lvl.key,
              levelTitle: lvl.title,
              levelOrder: lvl.order,
              assignedOverride,
            };
          })
          .filter((x): x is StudentRow => x !== null);
        setStudents(list);
      },
      () => {}
    );
  }, [tenantKey]);

  // Assigned accountants
  useEffect(() => {
    if (!tenantKey) return;
    return onSnapshot(
      collection(db, "schools", tenantKey, "accountants"),
      (snap) => {
        const list: AccountantMeta[] = snap.docs.map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const id = String(raw.id ?? d.id).trim();
          const name = String(raw.fullName ?? raw.name ?? raw.emailOrUsername ?? id).trim();
          const email = String(raw.emailOrUsername ?? raw.email ?? "").trim();
          const phone = String(raw.phone ?? raw.phoneNumber ?? "").trim();
          return {
            key: buildAccountantKey(id, email, phone, name),
            id,
            name: name || "Accountant",
            email,
            phone,
            role: String(raw.roleTitle ?? raw.role ?? "School Accountant").trim(),
            status: raw.status === "inactive" ? "inactive" : "active",
          };
        });
        setAssignedAccountants(list);
      },
      (err) => {
        console.error(err);
        onNotify(
          tText(
            "Could not load assigned accountants.",
            "Impossible de charger les comptables.",
            "Ntibyakunze gukura abacungamari."
          ),
          true
        );
      }
    );
  }, [tenantKey, onNotify, tText]);

  // Income, expenses, discounts, history & legacy ledger sources
  useEffect(() => {
    if (!tenantKey) return;
    const unsubs: Array<() => void> = [];
    const subcols = [
      "financialTransactions",
      "feePayments",
      "expenses",
      "financeHistory",
      "discountRequests",
    ];
    subcols.forEach((sub) => {
      unsubs.push(
        onSnapshot(
          collection(db, "schools", tenantKey, sub),
          (snap) => {
            setDocsBySource((prev) => ({
              ...prev,
              [sub]: snap.docs.map((d) => ({
                id: d.id,
                data: (d.data() || {}) as Record<string, unknown>,
              })),
            }));
          },
          () => {}
        )
      );
    });
    unsubs.push(
      onSnapshot(
        query(collection(db, "ledger_records"), where("schoolId", "==", tenantKey)),
        (snap) => {
          setDocsBySource((prev) => ({
            ...prev,
            ledger_records: snap.docs.map((d) => ({
              id: d.id,
              data: (d.data() || {}) as Record<string, unknown>,
            })),
          }));
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [tenantKey]);

  const accountantLookup = useMemo(() => {
    const map = new Map<string, AccountantMeta>();
    assignedAccountants.forEach((a) => {
      map.set(a.key, a);
      if (a.id) map.set(normKey(a.id), a);
      if (a.email) map.set(normKey(a.email), a);
      if (a.phone) map.set(normPhone(a.phone), a);
    });
    return map;
  }, [assignedAccountants]);

  const activities = useMemo<ActivityRecord[]>(() => {
    const seen = new Set<string>();
    const out: ActivityRecord[] = [];
    const sources: Array<[string, ActivityRecord["kind"]]> = [
      ["feePayments", "fee"],
      ["financialTransactions", "income"],
      ["expenses", "expense"],
      ["discountRequests", "discount"],
      ["financeHistory", "other"],
      ["ledger_records", "fee"],
    ];
    sources.forEach(([source, fallbackKind]) => {
      (docsBySource[source] || []).forEach(({ id, data }) => {
        const payId = String(data.paymentId || id).trim();
        const dedup =
          source === "feePayments" || source === "financialTransactions"
            ? `tx:${payId}`
            : `${source}:${id}`;
        if (seen.has(dedup)) return;
        seen.add(dedup);
        const amtRaw = Number(
          data.amount ?? data.computedAmount ?? data.amountPaid ?? data.paidAmount ?? 0
        );
        const amount = Number.isFinite(amtRaw) ? Math.max(0, amtRaw) : 0;
        const kind = normalizeKind(data.kind ?? data.type ?? data.action, fallbackKind);
        const status = normKey(data.status ?? data.approvalStatus ?? "approved") || "approved";
        const accId = String(
          data.accountantId ?? data.recordedById ?? data.requestedById ?? ""
        ).trim();
        const accEmail = String(
          data.accountantEmail ?? data.recordedByEmail ?? ""
        ).trim();
        const accPhone = String(
          data.accountantPhone ?? data.recordedByPhone ?? ""
        ).trim();
        const accNameRaw = String(
          data.accountantName ?? data.recordedByName ?? data.requestedBy ?? ""
        ).trim();
        const key = buildAccountantKey(accId, accEmail, accPhone, accNameRaw);
        const matched = accountantLookup.get(key);
        out.push({
          id: `${source}_${id}`,
          source,
          kind,
          status,
          amount,
          method:
            String(data.paymentMethod || data.method || data.accountName || "Cash").trim() ||
            "Cash",
          itemLabel: String(
            data.itemLabel ||
              data.incomeSourceName ||
              data.description ||
              data.reason ||
              data.note ||
              "Activity"
          ).trim(),
          studentId: String(data.studentId || "").trim(),
          studentName: String(data.studentName || "").trim(),
          classStream: String(data.classStream || data.className || "").trim(),
          term: String(data.term || term).trim() || term,
          academicYear: String(data.academicYear || academicYear).trim() || academicYear,
          createdAt: toIso(data.createdAt ?? data.paidAt ?? data.timestamp),
          accountantKey: matched?.key || key,
          accountantName:
            matched?.name || accNameRaw || accEmail || accPhone || "Unassigned / System",
          accountantEmail: matched?.email || accEmail,
          accountantPhone: matched?.phone || accPhone,
        });
      });
    });
    out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return out;
  }, [docsBySource, accountantLookup, academicYear, term]);

  // Dropdown options (Level & Class)
  const levelsList = useMemo(() => {
    const m = new Map<string, { key: string; title: string; order: number }>();
    students.forEach((s) => {
      if (!m.has(s.levelKey)) {
        m.set(s.levelKey, { key: s.levelKey, title: s.levelTitle, order: s.levelOrder });
      }
    });
    return Array.from(m.values()).sort((a, b) => a.order - b.order);
  }, [students]);

  const classesList = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (selectedLevel !== "ALL" && s.levelKey !== selectedLevel) return;
      set.add(s.classStream);
    });
    return Array.from(set).sort(compareClassChronological);
  }, [students, selectedLevel]);

  const filteredStudents = useMemo(() => {
    const q = normKey(searchQuery);
    return students.filter((s) => {
      if (selectedLevel !== "ALL" && s.levelKey !== selectedLevel) return false;
      if (selectedClass !== "ALL" && normKey(s.classStream) !== normKey(selectedClass)) return false;
      if (q) {
        const hay = normKey(`${s.name} ${s.sdmsCode} ${s.classStream} ${s.levelTitle}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, selectedLevel, selectedClass, searchQuery]);

  const filteredStudentIds = useMemo(
    () => new Set(filteredStudents.map((s) => s.id)),
    [filteredStudents]
  );

  // Money set as income (even when expenses are wired)
  const filteredActivities = useMemo(() => {
    const q = normKey(searchQuery);
    return activities.filter((act) => {
      if (selectedAccountant !== "ALL" && act.accountantKey !== selectedAccountant) return false;
      if (selectedKind !== "ALL" && act.kind !== selectedKind) return false;
      if (selectedClass !== "ALL") {
        const clsMatch = act.classStream && normKey(act.classStream) === normKey(selectedClass);
        const stuMatch = act.studentId && filteredStudentIds.has(act.studentId);
        if (!clsMatch && !stuMatch) return false;
      } else if (selectedLevel !== "ALL" && act.studentId) {
        if (!filteredStudentIds.has(act.studentId)) return false;
      }
      if (q) {
        const hay = normKey(
          `${act.accountantName} ${act.studentName} ${act.itemLabel} ${act.method} ${act.kind}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activities,
    selectedAccountant,
    selectedKind,
    selectedClass,
    selectedLevel,
    filteredStudentIds,
    searchQuery,
  ]);

  // 4 Summary Boxes (Assigned pulled from rules/settings + Paid from income/fee activities)
  const summaryStats = useMemo(() => {
    const totalAssigned = filteredStudents.reduce(
      (sum, st) =>
        sum + extractAssignedAmountForStudent(st, settingsDocs, rules, academicYear, term),
      0
    );
    const incomeActivities = filteredActivities.filter(
      (a) => a.status !== "rejected" && (a.kind === "fee" || a.kind === "income")
    );
    const totalPaid = incomeActivities.reduce((sum, a) => sum + a.amount, 0);
    const totalExpenses = filteredActivities
      .filter((a) => a.status !== "rejected" && (a.kind === "expense" || a.kind === "salary"))
      .reduce((sum, a) => sum + a.amount, 0);
    const totalBalance = Math.max(0, totalAssigned - totalPaid);
    const methodMap = new Map<string, { label: string; amount: number }>();
    const itemMap = new Map<string, { label: string; amount: number }>();
    incomeActivities.forEach((a) => {
      const mk = normKey(a.method);
      methodMap.set(mk, { label: a.method, amount: (methodMap.get(mk)?.amount || 0) + a.amount });
      const ik = normKey(a.itemLabel);
      itemMap.set(ik, { label: a.itemLabel, amount: (itemMap.get(ik)?.amount || 0) + a.amount });
    });
    return {
      learnersShown: filteredStudents.length,
      totalAssigned,
      totalPaid,
      totalBalance,
      totalExpenses,
      methodTotals: Array.from(methodMap.values()).sort((a, b) => b.amount - a.amount),
      itemTotals: Array.from(itemMap.values()).sort((a, b) => b.amount - a.amount),
    };
  }, [filteredStudents, settingsDocs, rules, academicYear, term, filteredActivities]);

  // Grouped in order: Accountant A -> Accountant B -> ...
  const groupedByAccountantSequence = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        role: string;
        incomeTotal: number;
        expenseTotal: number;
        items: ActivityRecord[];
      }
    >();
    assignedAccountants.forEach((acc) => {
      map.set(acc.key, {
        key: acc.key,
        name: acc.name,
        role: acc.role,
        incomeTotal: 0,
        expenseTotal: 0,
        items: [],
      });
    });
    filteredActivities.forEach((act) => {
      const cur = map.get(act.accountantKey) || {
        key: act.accountantKey,
        name: act.accountantName,
        role: "Accountant",
        incomeTotal: 0,
        expenseTotal: 0,
        items: [],
      };
      cur.items.push(act);
      if (act.status !== "rejected") {
        if (act.kind === "fee" || act.kind === "income") cur.incomeTotal += act.amount;
        if (act.kind === "expense" || act.kind === "salary" || act.kind === "reversal") {
          cur.expenseTotal += act.amount;
        }
      }
      map.set(act.accountantKey, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [assignedAccountants, filteredActivities]);

  const handleExportCsv = () => {
    const headers = [
      "Accountant",
      "Kind",
      "Status",
      "Learner / Item",
      "Class",
      "Method",
      `Amount (${currencyLabel})`,
      "Date",
    ];
    const rows = filteredActivities.map((a) => [
      a.accountantName,
      a.kind,
      a.status,
      a.studentName ? `${a.studentName} — ${a.itemLabel}` : a.itemLabel,
      a.classStream,
      a.method,
      String(a.amount),
      a.createdAt,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${tenantKey}-accountants-activities.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600 text-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-200">
            {isFr ? "Frais Scolaires, Matériels & Remises" : "School Fees, Materials & Discounts"}
          </div>
          <h3 className="text-base sm:text-lg font-black">
            {isFr
              ? "Rapport Combiné & Par Comptable"
              : "All Student Fee Items, Sub-Items & Materials"}{" "}
            <span className="text-xs font-semibold text-sky-100">
              · {academicYear} · {term}
            </span>
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-1.5 rounded-full bg-amber-300 hover:bg-amber-200 text-slate-950 font-black transition cursor-pointer"
          >
            {isFr ? "Exporter CSV" : "Export CSV"}
          </button>
          <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25">
            {isFr ? "Matériels" : "Materials"}: {materialsCount}
          </span>
          <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25">
            {isFr ? "Élèves" : "Students"}: {students.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-amber-300 text-slate-950 font-black">
            {currencyLabel}
          </span>
        </div>
      </div>

      {/* 4 Summary Boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
        <div className="rounded-xl bg-gradient-to-br from-sky-50 to-white border border-sky-200 p-4 flex flex-col justify-between">
          <div className="text-[11px] font-bold text-sky-800">
            {isFr ? "Élèves Affichés" : "Learners Shown"}
          </div>
          <div className="text-xl font-black text-sky-950 tabular-nums mt-1">
            {summaryStats.learnersShown}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-indigo-50 to-white border border-indigo-200 p-4 flex flex-col justify-between">
          <div className="text-[11px] font-bold text-indigo-800">
            {isFr ? "Total Assigné (Net)" : "Total Assigned (Net)"}
          </div>
          <div className="text-xl font-black text-indigo-950 tabular-nums mt-1">
            {summaryStats.totalAssigned.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-white border border-emerald-300 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-emerald-900">
              {isFr ? "Total Payé (Revenus)" : "Total Paid (Income)"}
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
            {summaryStats.totalPaid.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-amber-50 to-white border border-amber-200 p-4 flex flex-col justify-between">
          <div className="text-[11px] font-bold text-amber-900">
            {isFr ? "Solde Restant" : "Total Balance"}
          </div>
          <div className="text-xl font-black text-amber-950 tabular-nums mt-1">
            {summaryStats.totalBalance.toLocaleString()} {currencyLabel}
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
              onChange={(e) => {
                setSelectedLevel(e.target.value);
                setSelectedClass("ALL");
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-slate-50"
            >
              <option value="ALL">{isFr ? "Niveaux actifs" : "Active Levels"}</option>
              {levelsList.map((lvl) => (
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
              <option value="ALL">
                {isFr ? "Toutes les classes" : "All Classes (Ordered)"}
              </option>
              {classesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <select
            value={selectedAccountant}
            onChange={(e) => setSelectedAccountant(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-slate-50"
          >
            <option value="ALL">
              {isFr ? "Tous les comptables" : "All Accountants"}
            </option>
            {groupedByAccountantSequence.map((acc) => (
              <option key={acc.key} value={acc.key}>
                {acc.name} ({acc.items.length})
              </option>
            ))}
          </select>
          <select
            value={selectedKind}
            onChange={(e) => setSelectedKind(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-slate-50"
          >
            <option value="ALL">{isFr ? "Toutes actions" : "All Activities"}</option>
            <option value="fee">Fee</option>
            <option value="income">Income</option>
            <option value="discount">Discount</option>
            <option value="reversal">Reversal</option>
            <option value="transfer">Transfer</option>
            <option value="salary">Salary</option>
            <option value="expense">Expense</option>
          </select>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFr ? "Rechercher élève, SDMS..." : "Search learner name or SDMS Code..."
            }
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 min-w-[190px] flex-1 max-w-xs"
          />
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
          {(
            [
              ["sequence_a_b", isFr ? "Comptable A → B" : "Accountant A → B"],
              ["all_stream", isFr ? "Flux Combiné" : "Combined Feed"],
              ["by_accountant", isFr ? "Résumé Comptables" : "Accountants Summary"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setActivityMode(k)}
              className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                activityMode === k ? "bg-slate-900 text-white" : "text-slate-700"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* ALL ACTIVITIES BY ACCOUNTANT A -> B -> ... */}
      {activityMode === "sequence_a_b" && (
        <div className="space-y-4">
          {groupedByAccountantSequence.map((acc, idx) => (
            <div
              key={acc.key}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
            >
              <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                    #{idx + 1}
                  </span>
                  <span className="text-sm font-black">{acc.name}</span>
                  <span className="text-[11px] text-slate-300">· {acc.role}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono font-bold">
                  <span className="text-emerald-300">
                    Income: +{acc.incomeTotal.toLocaleString()} {currencyLabel}
                  </span>
                  <span className="text-rose-300">
                    Expenses: -{acc.expenseTotal.toLocaleString()} {currencyLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/15">
                    {acc.items.length} actions
                  </span>
                </div>
              </div>
              {acc.items.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 italic">
                  {isFr
                    ? "Aucune action enregistrée."
                    : "No activities recorded for this filter."}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {acc.items.map((act) => (
                    <div
                      key={act.id}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded uppercase text-[10px] font-black bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {act.kind}
                          </span>
                          <span className="font-bold text-slate-900 truncate">
                            {act.studentName
                              ? `${act.studentName} — ${act.itemLabel}`
                              : act.itemLabel}
                          </span>
                          {act.classStream && (
                            <span className="text-[11px] text-slate-500">
                              · {act.classStream}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {act.method} · {act.status} · {new Date(act.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <div
                        className={`font-mono font-black tabular-nums ${
                          act.kind === "expense" ||
                          act.kind === "salary" ||
                          act.kind === "reversal"
                            ? "text-rose-700"
                            : "text-emerald-700"
                        }`}
                      >
                        {act.kind === "expense" ||
                        act.kind === "salary" ||
                        act.kind === "reversal"
                          ? "-"
                          : "+"}
                        {act.amount.toLocaleString()} {currencyLabel}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ACCOUNTANTS SUMMARY CARDS */}
      {activityMode === "by_accountant" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {groupedByAccountantSequence.map((acc) => (
            <button
              key={acc.key}
              type="button"
              onClick={() => {
                setSelectedAccountant(selectedAccountant === acc.key ? "ALL" : acc.key);
                setActivityMode("all_stream");
              }}
              className="text-left rounded-2xl border border-slate-200 bg-white hover:border-indigo-400 p-4 transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-black text-sm text-slate-900 truncate">{acc.name}</div>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {acc.items.length} actions
                </span>
              </div>
              <div className="text-[11px] text-slate-500">{acc.role}</div>
              <div className="grid grid-cols-2 gap-2 mt-3 text-xs font-mono font-bold">
                <div className="text-emerald-700">
                  +{acc.incomeTotal.toLocaleString()} {currencyLabel}
                </div>
                <div className="text-rose-700 text-right">
                  -{acc.expenseTotal.toLocaleString()} {currencyLabel}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* COMBINED CHRONOLOGICAL FEED */}
      {activityMode === "all_stream" && (
        <div className="overflow-x-auto border border-slate-300 rounded-xl bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 uppercase text-[10px] font-black text-slate-700 border-b">
              <tr>
                <th className="p-3">{isFr ? "Comptable" : "Accountant"}</th>
                <th className="p-3">{isFr ? "Action" : "Action"}</th>
                <th className="p-3">{isFr ? "Détails" : "Item / Learner"}</th>
                <th className="p-3">{isFr ? "Méthode" : "Method"}</th>
                <th className="p-3 text-right">{isFr ? "Montant" : "Amount"}</th>
                <th className="p-3">{isFr ? "Date" : "Date"}</th>
              </tr>
            </thead>
            <tbody className="divide-y font-semibold">
              {filteredActivities.map((act) => (
                <tr key={act.id} className="hover:bg-slate-50">
                  <td className="p-3 font-black text-slate-900">{act.accountantName}</td>
                  <td className="p-3 uppercase text-[10px] font-black text-indigo-700">
                    {act.kind}
                  </td>
                  <td className="p-3 text-slate-800">
                    {act.studentName
                      ? `${act.studentName} — ${act.itemLabel}`
                      : act.itemLabel}
                  </td>
                  <td className="p-3 text-slate-600">{act.method}</td>
                  <td className="p-3 text-right font-mono font-black tabular-nums">
                    {act.kind === "expense" ||
                    act.kind === "salary" ||
                    act.kind === "reversal"
                      ? "-"
                      : "+"}
                    {act.amount.toLocaleString()} {currencyLabel}
                  </td>
                  <td className="p-3 text-slate-500">
                    {new Date(act.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
              {filteredActivities.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    {isFr
                      ? "Aucune activité trouvée."
                      : "No accountant activities match this filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Account Breakdown Modal */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-emerald-200 max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-[10px] font-black uppercase text-emerald-700">
                  {isFr ? "Résumé des Comptes" : "Account Breakdown"}
                </div>
                <h4 className="text-base font-black text-slate-900">
                  {summaryStats.totalPaid.toLocaleString()} {currencyLabel}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="text-xs font-bold text-slate-500 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-black uppercase text-slate-700">
                1. {isFr ? "Modes de Paiement" : "Payment Methods"}
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {summaryStats.methodTotals.map((m) => (
                  <div
                    key={m.label}
                    className="px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-900">{m.label}</span>
                    <span className="font-mono font-black text-emerald-800">
                      {m.amount.toLocaleString()} {currencyLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-black uppercase text-slate-700">
                2. {isFr ? "Collecté par Rubrique" : "Collected Per Item"}
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {summaryStats.itemTotals.map((it) => (
                  <div
                    key={it.label}
                    className="px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-900">{it.label}</span>
                    <span className="font-mono font-black text-indigo-900">
                      {it.amount.toLocaleString()} {currencyLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
