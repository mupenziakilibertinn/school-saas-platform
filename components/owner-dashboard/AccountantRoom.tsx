"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import AccountantSettingsRoom, {
  buildDefaultRules,
  normalizeAccountingRules,
  type AccountingRulesConfig,
} from "./accountant/AccountantSettingsRoom";
import AccountantAssignRoom from "./accountant/AccountantAssignRoom";
import AccountantTransactionsRoom from "./accountant/AccountantTransactionsRoom";
import AccountantApprovalsRoom from "./accountant/AccountantApprovalsRoom";
import AccountantReportRoom from "./accountant/AccountantReportRoom";

interface AccountantRoomProps {
  schoolId: string;
}

type AccountantPartKey =
  | "settings"
  | "assigning"
  | "transactions"
  | "approvals"
  | "report";

type RoomStage = "welcome" | "focus";

function normalizeSchoolKey(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

function PartIcon({
  partKey,
  className = "w-4 h-4",
}: {
  partKey: AccountantPartKey;
  className?: string;
}) {
  switch (partKey) {
    case "settings":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06-.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l-.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case "assigning":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "transactions":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M7 7h11" />
          <path d="m15 4 3 3-3 3" />
          <path d="M17 17H6" />
          <path d="m9 14-3 3 3 3" />
        </svg>
      );
    case "approvals":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="m9 14 2 2 4-4" />
        </svg>
      );
    case "report":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M3 3v18h18" />
          <path d="m7 14 4-4 3 3 5-6" />
          <path d="M7 18v-2" />
          <path d="M12 18v-5" />
          <path d="M17 18v-8" />
        </svg>
      );
  }
}

interface PartOption {
  key: AccountantPartKey;
  step: string;
  title: string;
  desc: string;
  badgeClasses: string;
}

interface RoomCopy {
  hubBadge: string;
  langLabel: string;
  overviewBtn: string;
  dropdownHeader: string;
  welcomeHomeBtn: string;
  heroBadge: string;
  heroTitle: string;
  heroMessage: string;
  guideHeading: string;
  guideSteps: {
    step: string;
    title: string;
    detail: string;
    cardStyle: string;
  }[];
  smartTipTitle: string;
  smartTipBody: string;
  liveCurrency: string;
  liveApprovalLimit: string;
  editLimitBtn: string;
  saveLimitBtn: string;
  cancelBtn: string;
  limitSavedMsg: string;
  limitSaveErrorMsg: string;
  liveAuditMode: string;
  auditProtected: string;
  auditStandard: string;
  parts: PartOption[];
}

const ROOM_COPY: Record<"en" | "fr", RoomCopy> = {
  en: {
    hubBadge: "Accountant Hub",
    langLabel: "Language",
    overviewBtn: "Overview",
    dropdownHeader: "Select an Accountant Module (Full Screen)",
    welcomeHomeBtn: "Welcome",
    heroBadge: "Owner & Finance Command",
    heroTitle: "Welcome to Your School Accounting Command Center",
    heroMessage:
      "Manage your school's financial rules, register accountants with controlled permissions, log daily fees, income, expenses, salaries, and transfers, review approvals, and inspect reports—all in one place.",
    guideHeading: "Quick Guide to Getting Started",
    guideSteps: [
      {
        step: "01",
        title: "Rules & Setting",
        detail: "Set currency, academic years, terms, class fee structures, categories, accounts & budgets.",
        cardStyle: "from-sky-500/20 to-cyan-500/10 border-sky-400/40 text-sky-200",
      },
      {
        step: "02",
        title: "Assign Accountants",
        detail: "Register accountants, issue credentials, suspend/enable access & set permissions.",
        cardStyle: "from-amber-500/20 to-yellow-500/10 border-amber-400/40 text-amber-200",
      },
      {
        step: "03",
        title: "Transactions",
        detail: "Record fee payments, other income, expenses, salaries & account transfers with timestamps.",
        cardStyle: "from-emerald-500/20 to-teal-500/10 border-emerald-400/40 text-emerald-200",
      },
      {
        step: "04",
        title: "Approvals",
        detail: "Approve or reject threshold items and post reversals while keeping full audit history.",
        cardStyle: "from-violet-500/20 to-purple-500/10 border-violet-400/40 text-violet-200",
      },
      {
        step: "05",
        title: "View Reports",
        detail: "Track totals, collections, balances, filters & export CSV reports anytime.",
        cardStyle: "from-rose-500/20 to-pink-500/10 border-rose-400/40 text-rose-200",
      },
    ],
    smartTipTitle: "Smart Tip",
    smartTipBody:
      "Click Overview at the top to open the dropdown menu of all 5 parts. Selecting any part closes the welcome view and expands that module to full width.",
    liveCurrency: "Currency",
    liveApprovalLimit: "Approval Limit",
    editLimitBtn: "Edit",
    saveLimitBtn: "Save",
    cancelBtn: "Cancel",
    limitSavedMsg: "Approval limit updated and saved.",
    limitSaveErrorMsg: "Could not save approval limit.",
    liveAuditMode: "Audit Trail",
    auditProtected: "Protected",
    auditStandard: "Standard",
    parts: [
      {
        key: "settings",
        step: "1",
        title: "Rules & Setting",
        desc: "Currency, terms, class fees, categories, accounts & budgets",
        badgeClasses: "bg-sky-500/20 text-sky-200 border-sky-400/40",
      },
      {
        key: "assigning",
        step: "2",
        title: "Assign Accountants",
        desc: "Accountant logins, status & access permissions",
        badgeClasses: "bg-amber-500/20 text-amber-200 border-amber-400/40",
      },
      {
        key: "transactions",
        step: "3",
        title: "Transactions",
        desc: "Fees, other income, expenses, salaries & transfers",
        badgeClasses: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
      },
      {
        key: "approvals",
        step: "4",
        title: "Approvals",
        desc: "Threshold approvals, rejections & reversals",
        badgeClasses: "bg-violet-500/20 text-violet-200 border-violet-400/40",
      },
      {
        key: "report",
        step: "5",
        title: "View Reports",
        desc: "Balances, collections, filters & CSV export",
        badgeClasses: "bg-rose-500/20 text-rose-200 border-rose-400/40",
      },
    ],
  },
  fr: {
    hubBadge: "Espace Comptable",
    langLabel: "Langue",
    overviewBtn: "Aperçu",
    dropdownHeader: "Choisir un Module Comptable (Plein Écran)",
    welcomeHomeBtn: "Accueil",
    heroBadge: "Pilotage Finance & Comptabilité",
    heroTitle: "Bienvenue dans Votre Centre de Comptabilité Scolaire",
    heroMessage:
      "Définissez les règles financières de l'école, gérez les comptes des comptables et leurs droits, enregistrez frais, revenus, dépenses, salaires et transferts, validez les opérations et consultez les rapports.",
    guideHeading: "Guide Rapide de Démarrage",
    guideSteps: [
      {
        step: "01",
        title: "Règles & Paramètres",
        detail: "Configurez devise, années scolaires, trimestres, frais par classe, catégories, comptes et budgets.",
        cardStyle: "from-sky-500/20 to-cyan-500/10 border-sky-400/40 text-sky-200",
      },
      {
        step: "02",
        title: "Assigner Comptables",
        detail: "Ajoutez des comptables, gérez leurs identifiants, activez/suspendez l'accès et les droits.",
        cardStyle: "from-amber-500/20 to-yellow-500/10 border-amber-400/40 text-amber-200",
      },
      {
        step: "03",
        title: "Transactions",
        detail: "Saisissez paiements, autres revenus, dépenses, salaires et transferts avec horodatage.",
        cardStyle: "from-emerald-500/20 to-teal-500/10 border-emerald-400/40 text-emerald-200",
      },
      {
        step: "04",
        title: "Approbations",
        detail: "Approuvez ou rejetez les seuils et effectuez des annulations tout en gardant l'historique.",
        cardStyle: "from-violet-500/20 to-purple-500/10 border-violet-400/40 text-violet-200",
      },
      {
        step: "05",
        title: "Voir Rapports",
        detail: "Suivez totaux, recouvrements, soldes, filtres et exportez en CSV à tout moment.",
        cardStyle: "from-rose-500/20 to-pink-500/10 border-rose-400/40 text-rose-200",
      },
    ],
    smartTipTitle: "Conseil Pratique",
    smartTipBody:
      "Cliquez sur Aperçu en haut pour ouvrir le menu déroulant des 5 modules. Chaque choix affiche le module sélectionné en plein écran.",
    liveCurrency: "Devise",
    liveApprovalLimit: "Seuil d'Approbation",
    editLimitBtn: "Modifier",
    saveLimitBtn: "Enregistrer",
    cancelBtn: "Annuler",
    limitSavedMsg: "Seuil d'approbation mis à jour et enregistré.",
    limitSaveErrorMsg: "Impossible d'enregistrer le seuil d'approbation.",
    liveAuditMode: "Traçabilité",
    auditProtected: "Protégée",
    auditStandard: "Standard",
    parts: [
      {
        key: "settings",
        step: "1",
        title: "Règles & Paramètres",
        desc: "Devise, trimestres, frais, catégories, comptes et budgets",
        badgeClasses: "bg-sky-500/20 text-sky-200 border-sky-400/40",
      },
      {
        key: "assigning",
        step: "2",
        title: "Assigner Comptables",
        desc: "Connexions comptables, statut et permissions",
        badgeClasses: "bg-amber-500/20 text-amber-200 border-amber-400/40",
      },
      {
        key: "transactions",
        step: "3",
        title: "Transactions",
        desc: "Frais, autres revenus, dépenses, salaires et transferts",
        badgeClasses: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
      },
      {
        key: "approvals",
        step: "4",
        title: "Approbations",
        desc: "Approbations seuils, rejets et annulations",
        badgeClasses: "bg-violet-500/20 text-violet-200 border-violet-400/40",
      },
      {
        key: "report",
        step: "5",
        title: "Voir Rapports",
        desc: "Soldes, recouvrements, filtres et export CSV",
        badgeClasses: "bg-rose-500/20 text-rose-200 border-rose-400/40",
      },
    ],
  },
};

const ALERT_DURATION_MS = 12000;

export default function AccountantRoom({ schoolId }: AccountantRoomProps) {
  const tenantKey = useMemo(() => normalizeSchoolKey(schoolId), [schoolId]);
  const [stage, setStage] = useState<RoomStage>("welcome");
  const [activePart, setActivePart] = useState<AccountantPartKey>("settings");
  const [overviewOpen, setOverviewOpen] = useState<boolean>(false);
  const [lang, setLang] = useState<"en" | "fr">("en");
  const [rules, setRules] = useState<AccountingRulesConfig>(() =>
    buildDefaultRules(tenantKey)
  );
  const [editingLimit, setEditingLimit] = useState<boolean>(false);
  const [limitDraft, setLimitDraft] = useState<string>("50000");
  const [savingLimit, setSavingLimit] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAlerts = useCallback(() => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    setStatusMessage("");
    setErrorMessage("");
  }, []);

  useEffect(() => {
    return () => {
      if (alertTimerRef.current) {
        clearTimeout(alertTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !tenantKey) return;
    const saved = localStorage.getItem(`accountant_lang_${tenantKey}`);
    if (saved === "en" || saved === "fr") {
      setLang(saved);
    } else {
      setLang("en");
    }
  }, [tenantKey]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOverviewOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleSelectLang = (nextLang: "en" | "fr") => {
    setLang(nextLang);
    if (typeof window !== "undefined" && tenantKey) {
      localStorage.setItem(`accountant_lang_${tenantKey}`, nextLang);
    }
  };

  const handleNotify = useCallback((msg: string, isError = false) => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    if (isError) {
      setErrorMessage(msg);
      setStatusMessage("");
    } else {
      setStatusMessage(msg);
      setErrorMessage("");
    }
    if (msg) {
      alertTimerRef.current = setTimeout(() => {
        setStatusMessage("");
        setErrorMessage("");
        alertTimerRef.current = null;
      }, ALERT_DURATION_MS);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function syncRules() {
      if (!tenantKey) return;
      try {
        const snap = await getDoc(doc(db, "accounting_settings", tenantKey));
        if (!active) return;
        if (snap.exists()) {
          setRules(
            normalizeAccountingRules(
              tenantKey,
              snap.data() as Record<string, unknown>
            )
          );
        } else {
          setRules(buildDefaultRules(tenantKey));
        }
      } catch (err) {
        console.error(err);
      }
    }
    syncRules();
    return () => {
      active = false;
    };
  }, [tenantKey]);

  const copy = ROOM_COPY[lang];
  const currentPart =
    copy.parts.find((item) => item.key === activePart) || copy.parts[0];

  const handleSaveApprovalLimit = async () => {
    const parsed = Number(limitDraft);
    const nextLimit = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    setSavingLimit(true);
    const updatedAt = new Date().toISOString();
    try {
      if (tenantKey) {
        await setDoc(
          doc(db, "accounting_settings", tenantKey),
          { expenseApprovalThreshold: nextLimit, updatedAt },
          { merge: true }
        );
      }
      setRules((prev) => ({
        ...prev,
        expenseApprovalThreshold: nextLimit,
        updatedAt,
      }));
      setEditingLimit(false);
      handleNotify(copy.limitSavedMsg, false);
    } catch (err) {
      console.error(err);
      handleNotify(copy.limitSaveErrorMsg, true);
    } finally {
      setSavingLimit(false);
    }
  };

  const selectPartFullScreen = (key: AccountantPartKey) => {
    clearAlerts();
    setActivePart(key);
    setStage("focus");
    setOverviewOpen(false);
  };

  return (
    <div className="space-y-4 text-slate-900 w-full">
      {/* Top Bar: Hub Badge + Language Dropdown + Single Overview Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#0b132b] via-[#132347] to-[#0b132b] text-white border border-amber-400/50 px-4 py-3 shadow-md relative z-30">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-amber-400/20 to-emerald-400/20 border border-amber-300/40 text-amber-200 text-xs font-black">
            <PartIcon partKey={activePart} className="w-4 h-4 text-amber-300" />
            <span>{copy.hubBadge}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#091024] border border-sky-400/40">
            <span className="text-xs" aria-hidden="true">
              🌐
            </span>
            <select
              aria-label={copy.langLabel}
              value={lang}
              onChange={(e) => handleSelectLang(e.target.value as "en" | "fr")}
              className="bg-transparent text-white text-xs font-black focus:outline-none cursor-pointer pr-1"
            >
              <option value="en" className="bg-[#0b132b] text-white">
                English
              </option>
              <option value="fr" className="bg-[#0b132b] text-white">
                Français
              </option>
            </select>
          </div>
          {stage === "focus" && (
            <button
              type="button"
              onClick={() => {
                clearAlerts();
                setOverviewOpen(false);
                setStage("welcome");
              }}
              className="px-3 py-1.5 rounded-xl bg-[#15254b] hover:bg-[#1e3468] border border-slate-600 text-xs font-extrabold text-slate-100 transition cursor-pointer"
            >
              {copy.welcomeHomeBtn}
            </button>
          )}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setOverviewOpen((prev) => !prev)}
              aria-expanded={overviewOpen}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-400 hover:brightness-105 text-slate-950 text-xs font-black shadow-md transition cursor-pointer"
            >
              <span>{copy.overviewBtn}</span>
              <span className="text-[10px]">{overviewOpen ? "▲" : "▼"}</span>
            </button>
            {overviewOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#0a1226] text-white border-2 border-amber-400/70 shadow-2xl p-2.5 space-y-1.5 z-50">
                <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300 border-b border-slate-800">
                  {copy.dropdownHeader}
                </div>
                {copy.parts.map((part) => {
                  const isCurrent = stage === "focus" && activePart === part.key;
                  return (
                    <button
                      key={part.key}
                      type="button"
                      onClick={() => selectPartFullScreen(part.key)}
                      className={`w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition cursor-pointer ${
                        isCurrent
                          ? "bg-amber-400 text-slate-950 font-black"
                          : "hover:bg-[#142344] text-white"
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                          isCurrent
                            ? "bg-slate-950/15 border-slate-950/25 text-slate-950"
                            : part.badgeClasses
                        }`}
                      >
                        <PartIcon partKey={part.key} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black">
                            {part.step}. {part.title}
                          </span>
                          <span
                            className={`text-[10px] font-mono ${
                              isCurrent ? "text-slate-900" : "text-amber-300"
                            }`}
                          >
                            #{part.step}
                          </span>
                        </div>
                        <p
                          className={`text-[11px] mt-0.5 leading-snug ${
                            isCurrent ? "text-slate-900/85" : "text-slate-300"
                          }`}
                        >
                          {part.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status / Error Alerts (Auto-dismiss after 12 seconds) */}
      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 text-xs font-extrabold shadow-xs">
          ✓ {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-400 text-rose-950 text-xs font-extrabold shadow-xs">
          ! {errorMessage}
        </div>
      )}

      {/* WELCOME VIEW */}
      {stage === "welcome" && (
        <div className="rounded-3xl bg-gradient-to-br from-[#0c1633] via-[#132a5c] to-[#1a3c7a] text-white border-2 border-amber-400/60 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-emerald-400/20 via-sky-400/20 to-amber-400/20 border border-sky-300/40 text-sky-200 text-[11px] font-black uppercase tracking-wider">
                <span>✨</span>
                <span>{copy.heroBadge}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-white via-amber-100 to-sky-200 bg-clip-text text-transparent">
                {copy.heroTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {copy.heroMessage}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5 shrink-0 lg:w-64">
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2.5">
                <div className="text-[10px] font-black uppercase text-emerald-300">
                  {copy.liveCurrency}
                </div>
                <div className="text-sm font-black text-white mt-0.5">
                  {rules.currencyLabel}
                </div>
              </div>
              <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-amber-300">
                    {copy.liveApprovalLimit}
                  </span>
                  {!editingLimit && (
                    <button
                      type="button"
                      onClick={() => {
                        setLimitDraft(String(rules.expenseApprovalThreshold));
                        setEditingLimit(true);
                      }}
                      className="px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black cursor-pointer transition"
                    >
                      {copy.editLimitBtn}
                    </button>
                  )}
                </div>
                {editingLimit ? (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={limitDraft}
                      onChange={(e) => setLimitDraft(e.target.value)}
                      aria-label={copy.liveApprovalLimit}
                      className="w-24 px-2 py-0.5 rounded bg-white text-slate-950 text-xs font-mono font-bold"
                    />
                    <button
                      type="button"
                      disabled={savingLimit}
                      onClick={handleSaveApprovalLimit}
                      className="px-2 py-0.5 rounded bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 text-[10px] font-black cursor-pointer"
                    >
                      {copy.saveLimitBtn}
                    </button>
                    <button
                      type="button"
                      disabled={savingLimit}
                      onClick={() => setEditingLimit(false)}
                      className="px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {copy.cancelBtn}
                    </button>
                  </div>
                ) : (
                  <div className="text-sm font-black text-white mt-0.5 tabular-nums">
                    {rules.expenseApprovalThreshold.toLocaleString()}{" "}
                    {rules.currencyLabel}
                  </div>
                )}
              </div>
              <div className="rounded-2xl bg-sky-500/15 border border-sky-400/40 px-4 py-2.5">
                <div className="text-[10px] font-black uppercase text-sky-300">
                  {copy.liveAuditMode}
                </div>
                <div className="text-sm font-black text-white mt-0.5">
                  {rules.preventPermanentDelete
                    ? copy.auditProtected
                    : copy.auditStandard}
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-3">
            <div className="text-xs font-black uppercase tracking-wider text-amber-300">
              {copy.guideHeading}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {copy.guideSteps.map((g, idx) => {
                const partKey = copy.parts[idx]?.key || "settings";
                return (
                  <button
                    key={g.step}
                    type="button"
                    onClick={() => selectPartFullScreen(partKey)}
                    className={`text-left rounded-2xl bg-gradient-to-br ${g.cardStyle} border p-4 hover:scale-[1.01] transition cursor-pointer flex flex-col justify-between gap-3`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-black">
                        <span className="inline-flex items-center gap-1.5">
                          <PartIcon partKey={partKey} className="w-4 h-4" />
                          <span>{g.title}</span>
                        </span>
                        <span className="font-mono opacity-80">#{g.step}</span>
                      </div>
                      <p className="text-[11px] text-slate-100/90 leading-relaxed">
                        {g.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-xs text-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span>
              <strong className="text-amber-300">{copy.smartTipTitle}:</strong>{" "}
              {copy.smartTipBody}
            </span>
          </div>
        </div>
      )}

      {/* FOCUS VIEW: Full-Width Selected Part */}
      {stage === "focus" && (
        <div className="w-full bg-white rounded-2xl border-2 border-slate-800 p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#0b132b] text-amber-300">
              <PartIcon partKey={activePart} className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                {currentPart.step}. {currentPart.title}
              </h2>
              <p className="text-xs text-slate-500">{currentPart.desc}</p>
            </div>
          </div>
          {activePart === "settings" && (
            <AccountantSettingsRoom
              tenantKey={tenantKey}
              rules={rules}
              lang={lang}
              onRulesSaved={setRules}
              onNotify={handleNotify}
            />
          )}
          {activePart === "assigning" && (
            <AccountantAssignRoom
              tenantKey={tenantKey}
              lang={lang}
              onNotify={handleNotify}
            />
          )}
          {activePart === "transactions" && (
            <AccountantTransactionsRoom
              tenantKey={tenantKey}
              rules={rules}
              lang={lang}
              onNotify={handleNotify}
            />
          )}
          {activePart === "approvals" && (
            <AccountantApprovalsRoom
              tenantKey={tenantKey}
              rules={rules}
              lang={lang}
              onNotify={handleNotify}
            />
          )}
          {activePart === "report" && (
            <AccountantReportRoom
              tenantKey={tenantKey}
              rules={rules}
              lang={lang}
              onNotify={handleNotify}
            />
          )}
        </div>
      )}
    </div>
  );
}
