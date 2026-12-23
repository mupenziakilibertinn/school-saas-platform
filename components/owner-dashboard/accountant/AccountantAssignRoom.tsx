"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
export type AccountantStatus = "active" | "inactive";
export type SupportedLang = "en" | "fr" | "rw";
/**
 * 6 toggleable portal room permissions.
 * "My Transactions" is intentionally excluded: every accountant always sees
 * the transactions they recorded.
 */
export interface AccountantPermissions {
  schoolFees: boolean;
  otherIncome: boolean;
  expenses: boolean;
  budgets: boolean;
  stockInventory: boolean;
  financialAccounts: boolean;
}
export type AccountantPermissionKey = keyof AccountantPermissions;
export const ACCOUNTANT_PERMISSION_KEYS: AccountantPermissionKey[] = [
  "schoolFees",
  "otherIncome",
  "expenses",
  "budgets",
  "stockInventory",
  "financialAccounts",
];
export interface AccountantAccountabilityLog {
  transactionsHandled: number;
  dailyActivitiesCount: number;
  totalMoneyRegistered: number;
  expensesRegistered: number;
  correctionsAndReversals: number;
  lastLoginAt: string;
  lastAccessIpOrDevice?: string;
  recentActions: {
    id: string;
    timestamp: string;
    action: string;
    amount?: number;
    kind: "fee" | "income" | "expense" | "reversal" | "login";
  }[];
}
type RecentActionItem = AccountantAccountabilityLog["recentActions"][number];
type RecentActionKind = RecentActionItem["kind"];
function normalizeActionKind(raw: unknown): RecentActionKind {
  const k = String(raw || "login");
  if (k === "fee" || k === "income" || k === "expense" || k === "reversal") {
    return k;
  }
  return "login";
}
function toRecentActions(
  actions?: AccountantAccountabilityLog["recentActions"],
  prepend?: {
    id: string;
    timestamp: string;
    action: string;
    amount?: number;
    kind: RecentActionKind;
  }
): RecentActionItem[] {
  const base: RecentActionItem[] = Array.isArray(actions)
    ? actions.map((item) => ({
        id: item.id,
        timestamp: item.timestamp,
        action: item.action,
        amount: item.amount,
        kind: normalizeActionKind(item.kind),
      }))
    : [];
  const next = prepend ? [prepend, ...base] : base;
  return next.slice(0, 15);
}
export interface AccountantStaffMember {
  id: string;
  staffSourceId?: string;
  fullName: string;
  phone: string;
  emailOrUsername: string;
  roleTitle?: string;
  accountantPassword: string;
  status: AccountantStatus;
  permissions: AccountantPermissions;
  permissionsUpdatedAt?: string;
  accountability: AccountantAccountabilityLog;
  createdAt: string;
  updatedAt: string;
}
export interface StaffMemberRecord {
  id: string;
  fullName: string;
  phone?: string;
  emailOrUsername?: string;
  roleTitle?: string;
  password?: string;
  deleted?: boolean;
  isDeleted?: boolean;
  status?: string;
}
export interface LiveLedgerSummaryInput {
  accountantId?: string;
  accountantName?: string;
  kind: "fee" | "income" | "expense" | "reversal";
  amount: number;
  description: string;
  timestamp: string;
}
interface AccountantAssignRoomProps {
  tenantKey: string;
  currencyLabel?: string;
  lang?: SupportedLang | string;
  staffRoom4Members?: StaffMemberRecord[];
  allStaffMembers?: StaffMemberRecord[];
  externalActivities?: LiveLedgerSummaryInput[];
  onNotify: (msg: string, isError?: boolean) => void;
}
const STAFF_SUBCOLLECTIONS = [
  "otherEmployees",
  "staff",
  "employees",
  "workers",
  "teachers",
  "adminStaff",
];
function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}
function resolveLang(raw?: string): SupportedLang {
  const clean = String(raw || "en").trim().toLowerCase();
  if (clean === "fr" || clean.startsWith("fr")) return "fr";
  if (
    clean === "rw" ||
    clean === "kin" ||
    clean.startsWith("rw") ||
    clean.startsWith("kin")
  ) {
    return "rw";
  }
  return "en";
}
function normalizeComparableName(raw: string): string {
  return String(raw || "").trim().replace(/\s+/g, " ").toLowerCase();
}
function isBlockedExactName(rawName: string): boolean {
  return normalizeComparableName(rawName) === "jean bosco";
}
function normalizeSchoolKey(raw: string): string {
  return String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
}
function getBackupStorageKey(tenantKey: string): string {
  return `school_accountants_${normalizeSchoolKey(tenantKey) || "school"}`;
}
function defaultPermissions(): AccountantPermissions {
  return {
    schoolFees: true,
    otherIncome: true,
    expenses: false,
    budgets: false,
    stockInventory: false,
    financialAccounts: false,
  };
}
function fullPermissions(): AccountantPermissions {
  return {
    schoolFees: true,
    otherIncome: true,
    expenses: true,
    budgets: true,
    stockInventory: true,
    financialAccounts: true,
  };
}
function normalizePermissions(raw: unknown): AccountantPermissions {
  const p = (raw && typeof raw === "object"
    ? raw
    : {}) as Record<string, unknown>;
  return {
    schoolFees: Boolean(p.schoolFees ?? p.schoolFeesRegistration ?? true),
    otherIncome: Boolean(p.otherIncome ?? p.incomeRegistration ?? true),
    expenses: Boolean(p.expenses ?? p.expenseRegistration ?? false),
    budgets: Boolean(p.budgets ?? false),
    stockInventory: Boolean(p.stockInventory ?? false),
    financialAccounts: Boolean(
      p.financialAccounts ?? p.cashAndBankManagement ?? false
    ),
  };
}
interface UiCopyEntry {
  defaultRole: string;
  defaultDevice: string;
  assignTitle: string;
  selectPlaceholder: string;
  selectStaff: string;
  roleTitle: string;
  rolePlaceholder: string;
  accPass: string;
  accPassPlaceholder: string;
  assignBtn: string;
  saveAssignBtn: string;
  hideAssignBtn: string;
  showBtn: string;
  hideBtn: string;
  staffCountSuffix: string;
  accountantsCountSuffix: string;
  quickRoleTags: string;
  rolePrefix: string;
  alreadyAssigned: string;
  readyToAssign: string;
  initPermsTitle: string;
  myTxAlwaysOnNote: string;
  presetFeesIncome: string;
  presetExpensesCash: string;
  presetGrantAll: string;
  mgmtTitle: string;
  mgmtSub: string;
  searchPlaceholder: string;
  allRoles: string;
  allStatuses: string;
  activeOnly: string;
  inactiveOnly: string;
  noAccountantsMatch: string;
  colAccountant: string;
  colPhone: string;
  colLogin: string;
  colPassword: string;
  colStatus: string;
  colActions: string;
  statusActive: string;
  statusInactive: string;
  editInfoBtn: string;
  saveBtn: string;
  cancelBtn: string;
  deactivateBtn: string;
  activateBtn: string;
  changePasswordBtn: string;
  removeAccessBtn: string;
  permTitle: string;
  permSub: string;
  unlockedBadge: string;
  lockedBadge: string;
  editRolePermsBtn: string;
  saveRolePermsBtn: string;
  noAccountantForPerms: string;
  selectedAccountantLabel: string;
  roleTitleLabel: string;
  accPassRoleOnlyLabel: string;
  rolePresetsLabel: string;
  permPresetsLabel: string;
  fullAccessBtn: string;
  noActivityEvents: string;
  removeModalTitle: string;
  removeModalBodyPrefix: string;
  removeModalBodyMiddle: string;
  removeModalConfirm: string;
  resetModalTitle: string;
  resetModalBodyPrefix: string;
  resetModalBodySuffix: string;
  newAccPassLabel: string;
  newAccPassPlaceholder: string;
  savePasswordBtn: string;
  rolePresets: string[];
  defaultActionAssigned: string;
  actionAccountActivated: string;
  actionAccountDeactivated: string;
  actionPasswordUpdated: string;
  actionRolePassPermsUpdated: string;
  actionRolePermsUpdated: string;
  actionPermsUpdated: string;
  actionSyncedFromStaff: string;
  notifySelectWorkerFirst: string;
  notifyAlreadyAssigned: string;
  notifyAssignMinPass: string;
  notifyAssignedPrefix: string;
  notifyAssignedMiddle: string;
  notifyNameLoginRequired: string;
  notifyUpdatedProfilePrefix: string;
  notifyStatusPrefix: string;
  notifyResetMinPass: string;
  notifyResetSuccessPrefix: string;
  notifyRemovedPrefix: string;
  notifySaveRoleMinPass: string;
  notifySavedRolePermsPrefix: string;
  notifySyncFailed: string;
  permissions: Record<AccountantPermissionKey, { label: string; desc: string }>;
}
const UI_COPY: Record<SupportedLang, UiCopyEntry> = {
  en: {
    defaultRole: "School Accountant",
    defaultDevice: "Web Portal",
    assignTitle: "1. Assign Accountant",
    selectPlaceholder: "-- Select Staff Worker --",
    selectStaff: "Registered Staff Worker",
    roleTitle: "Role / Accountant Title",
    rolePlaceholder: "e.g. Fees Accountant or Bursar",
    accPass: "Accountant Password",
    accPassPlaceholder: "Accountant password",
    assignBtn: "+ ASSIGN ACCOUNTANT",
    saveAssignBtn: "Save & Hide",
    hideAssignBtn: "Hide",
    showBtn: "Show",
    hideBtn: "Hide",
    staffCountSuffix: "Staff",
    accountantsCountSuffix: "Accountants",
    quickRoleTags: "Quick Role Tags:",
    rolePrefix: "Role:",
    alreadyAssigned: "Already assigned as Accountant",
    readyToAssign: "Ready to Assign",
    initPermsTitle: "Initial Room Permissions (6 Rooms)",
    myTxAlwaysOnNote:
      "My Transactions is always enabled for every accountant (no permission needed).",
    presetFeesIncome: "Fees & Income",
    presetExpensesCash: "Expenses & Accounts",
    presetGrantAll: "Grant All (6)",
    mgmtTitle: "2. Accountant Management",
    mgmtSub:
      "Name, phone & login sync from Staff; Accountant Role & Password stay independent.",
    searchPlaceholder: "Search name, role, phone, login...",
    allRoles: "All Roles",
    allStatuses: "All Statuses",
    activeOnly: "Active Only",
    inactiveOnly: "Deactivated",
    noAccountantsMatch:
      'No accountants match the current filter. Click "+ ASSIGN ACCOUNTANT" above to assign one.',
    colAccountant: "Accountant & Role",
    colPhone: "Phone",
    colLogin: "Email / Username",
    colPassword: "Password",
    colStatus: "Status",
    colActions: "Actions",
    statusActive: "Active",
    statusInactive: "Inactive",
    editInfoBtn: "Edit Info",
    saveBtn: "Save",
    cancelBtn: "Cancel",
    deactivateBtn: "Deactivate",
    activateBtn: "Activate",
    changePasswordBtn: "Change Password",
    removeAccessBtn: "Remove Access",
    permTitle: "3. Role, Permissions & Accountant Password",
    permSub:
      "Changes save to Firestore and update the accountant portal automatically without re-login.",
    unlockedBadge: "Editing Unlocked",
    lockedBadge: "Locked (Safe)",
    editRolePermsBtn: "Edit Role & Permissions",
    saveRolePermsBtn: "Save Role & Permissions",
    noAccountantForPerms:
      "Assign an accountant above to view permissions and accountant password.",
    selectedAccountantLabel: "Selected Accountant",
    roleTitleLabel: "Role Title",
    accPassRoleOnlyLabel: "Accountant Password (Accountant Role Only)",
    rolePresetsLabel: "Role Presets:",
    permPresetsLabel: "Permission Presets:",
    fullAccessBtn: "Full Access (6)",
    noActivityEvents: "No activity events recorded yet.",
    removeModalTitle: "Remove Accountant Assignment",
    removeModalBodyPrefix: "Remove",
    removeModalBodyMiddle: "from this school's accounting department?",
    removeModalConfirm: "Remove Access",
    resetModalTitle: "Change Accountant Password",
    resetModalBodyPrefix:
      "This updates only the password used in the Accountant role for",
    resetModalBodySuffix: ".",
    newAccPassLabel: "New Accountant Password",
    newAccPassPlaceholder: "Enter new accountant password",
    savePasswordBtn: "Save Password",
    rolePresets: [
      "School Accountant",
      "Fees & Income Accountant",
      "Expenses & Cash Accountant",
      "Assistant Accountant",
    ],
    defaultActionAssigned: "Assigned as Accountant from Staff",
    actionAccountActivated: "Account activated",
    actionAccountDeactivated: "Account deactivated",
    actionPasswordUpdated: "Accountant password updated by administrator",
    actionRolePassPermsUpdated:
      "Updated accountant role, 6 permissions & accountant password",
    actionRolePermsUpdated: "Updated accountant role & 6 permissions",
    actionPermsUpdated: "Updated accountant 6 permissions",
    actionSyncedFromStaff: "Synced name/phone/login from Staff",
    notifySelectWorkerFirst: "Please select a worker from the dropdown first.",
    notifyAlreadyAssigned: "is already assigned as an accountant.",
    notifyAssignMinPass:
      "Please enter or confirm an accountant password (at least 4 characters).",
    notifyAssignedPrefix: "Assigned",
    notifyAssignedMiddle: "as",
    notifyNameLoginRequired: "Full name and email/username are required.",
    notifyUpdatedProfilePrefix: "Updated profile & role for",
    notifyStatusPrefix: "'s account is now",
    notifyResetMinPass:
      "Please enter a new accountant password of at least 4 characters.",
    notifyResetSuccessPrefix: "Updated accountant password for",
    notifyRemovedPrefix: "Removed accountant assignment for",
    notifySaveRoleMinPass: "Accountant password must be at least 4 characters.",
    notifySavedRolePermsPrefix:
      "Saved role, 6 permissions, and accountant password for",
    notifySyncFailed: "Saved locally, but Firestore sync failed.",
    permissions: {
      schoolFees: {
        label: "School Fees",
        desc: "Term fees, learner balances & receipts",
      },
      otherIncome: {
        label: "Other Income",
        desc: "Non-tuition receipts & sub-items",
      },
      expenses: {
        label: "Expenses",
        desc: "Budgeted expenditures & approvals",
      },
      budgets: {
        label: "Budgets",
        desc: "Category budget limits & utilization",
      },
      stockInventory: {
        label: "Stock & Inventory",
        desc: "Stock items, balances & reorder tracking",
      },
      financialAccounts: {
        label: "Financial Accounts",
        desc: "Cash, bank & mobile money accounts",
      },
    },
  },
  fr: {
    defaultRole: "Comptable Principal",
    defaultDevice: "Portail Web",
    assignTitle: "1. Assigner un Comptable",
    selectPlaceholder: "-- Choisir un travailleur --",
    selectStaff: "Travailleur Enregistré",
    roleTitle: "Rôle / Poste Comptable",
    rolePlaceholder: "ex. Comptable Frais ou Économe",
    accPass: "Mot de Passe Comptable",
    accPassPlaceholder: "Mot de passe comptable",
    assignBtn: "+ ASSIGNER COMPTABLE",
    saveAssignBtn: "Enregistrer & Masquer",
    hideAssignBtn: "Masquer",
    showBtn: "Afficher",
    hideBtn: "Masquer",
    staffCountSuffix: "Personnel",
    accountantsCountSuffix: "Comptables",
    quickRoleTags: "Rôles Rapides :",
    rolePrefix: "Rôle :",
    alreadyAssigned: "Déjà assigné comme Comptable",
    readyToAssign: "Prêt à Assigner",
    initPermsTitle: "Permissions Initiales (6 Salles)",
    myTxAlwaysOnNote:
      "Mes Transactions est toujours actif pour chaque comptable (aucune permission requise).",
    presetFeesIncome: "Frais & Revenus",
    presetExpensesCash: "Dépenses & Comptes",
    presetGrantAll: "Tout Autoriser (6)",
    mgmtTitle: "2. Gestion des Comptables",
    mgmtSub:
      "Nom, téléphone et identifiant se mettent à jour depuis le Personnel ; le rôle et le mot de passe restent indépendants.",
    searchPlaceholder: "Rechercher nom, rôle, téléphone, identifiant...",
    allRoles: "Tous les Rôles",
    allStatuses: "Tous les Statuts",
    activeOnly: "Actifs Uniquement",
    inactiveOnly: "Désactivés",
    noAccountantsMatch:
      'Aucun comptable ne correspond au filtre actuel. Cliquez sur "+ ASSIGNER COMPTABLE" ci-dessus.',
    colAccountant: "Comptable & Rôle",
    colPhone: "Téléphone",
    colLogin: "E-mail / Identifiant",
    colPassword: "Mot de Passe",
    colStatus: "Statut",
    colActions: "Actions",
    statusActive: "Actif",
    statusInactive: "Inactif",
    editInfoBtn: "Modifier Infos",
    saveBtn: "Enregistrer",
    cancelBtn: "Annuler",
    deactivateBtn: "Désactiver",
    activateBtn: "Activer",
    changePasswordBtn: "Changer Mot de Passe",
    removeAccessBtn: "Retirer Accès",
    permTitle: "3. Rôle, Permissions & Mot de Passe Comptable",
    permSub:
      "Enregistré dans Firestore et appliqué automatiquement au portail comptable sans reconnexion.",
    unlockedBadge: "Modification Déverrouillée",
    lockedBadge: "Verrouillé (Sécurisé)",
    editRolePermsBtn: "Modifier Rôle & Permissions",
    saveRolePermsBtn: "Enregistrer Rôle & Permissions",
    noAccountantForPerms:
      "Assignez un comptable ci-dessus pour consulter les permissions.",
    selectedAccountantLabel: "Comptable Sélectionné",
    roleTitleLabel: "Titre du Rôle",
    accPassRoleOnlyLabel: "Mot de Passe Comptable (Rôle Comptable Uniquement)",
    rolePresetsLabel: "Rôles Prédéfinis :",
    permPresetsLabel: "Modèles de Permissions :",
    fullAccessBtn: "Accès Complet (6)",
    noActivityEvents: "Aucun événement enregistré pour l'instant.",
    removeModalTitle: "Retirer l'Assignation Comptable",
    removeModalBodyPrefix: "Retirer",
    removeModalBodyMiddle: "du service comptable de cette école ?",
    removeModalConfirm: "Retirer l'Accès",
    resetModalTitle: "Changer le Mot de Passe Comptable",
    resetModalBodyPrefix:
      "Ceci met à jour uniquement le mot de passe du rôle Comptable pour",
    resetModalBodySuffix: ".",
    newAccPassLabel: "Nouveau Mot de Passe Comptable",
    newAccPassPlaceholder: "Saisir le nouveau mot de passe comptable",
    savePasswordBtn: "Enregistrer Mot de Passe",
    rolePresets: [
      "Comptable Principal",
      "Comptable Frais & Revenus",
      "Comptable Dépenses & Caisse",
      "Comptable Assistant",
    ],
    defaultActionAssigned: "Assigné comme Comptable depuis le Personnel",
    actionAccountActivated: "Compte activé",
    actionAccountDeactivated: "Compte désactivé",
    actionPasswordUpdated:
      "Mot de passe comptable mis à jour par l'administrateur",
    actionRolePassPermsUpdated:
      "Rôle comptable, 6 permissions et mot de passe mis à jour",
    actionRolePermsUpdated: "Rôle comptable et 6 permissions mis à jour",
    actionPermsUpdated: "6 permissions comptables mises à jour",
    actionSyncedFromStaff: "Synchronisation nom/téléphone/identifiant depuis le Personnel",
    notifySelectWorkerFirst:
      "Veuillez d'abord sélectionner un travailleur dans la liste.",
    notifyAlreadyAssigned: "est déjà assigné comme comptable.",
    notifyAssignMinPass:
      "Veuillez saisir ou confirmer un mot de passe comptable (au moins 4 caractères).",
    notifyAssignedPrefix: "Assignation de",
    notifyAssignedMiddle: "au poste",
    notifyNameLoginRequired: "Le nom complet et l'e-mail/identifiant sont requis.",
    notifyUpdatedProfilePrefix: "Profil et rôle mis à jour pour",
    notifyStatusPrefix: "— statut actuel :",
    notifyResetMinPass:
      "Veuillez saisir un nouveau mot de passe comptable d'au moins 4 caractères.",
    notifyResetSuccessPrefix: "Mot de passe comptable mis à jour pour",
    notifyRemovedPrefix: "Assignation comptable retirée pour",
    notifySaveRoleMinPass:
      "Le mot de passe comptable doit contenir au moins 4 caractères.",
    notifySavedRolePermsPrefix:
      "Rôle, 6 permissions et mot de passe comptable enregistrés pour",
    notifySyncFailed: "Enregistré localement, mais échec de synchro Firestore.",
    permissions: {
      schoolFees: {
        label: "Frais Scolaires",
        desc: "Frais trimestriels, soldes et reçus",
      },
      otherIncome: {
        label: "Autres Revenus",
        desc: "Recettes hors scolarité et sous-articles",
      },
      expenses: {
        label: "Dépenses",
        desc: "Dépenses budgétisées et approbations",
      },
      budgets: {
        label: "Budgets",
        desc: "Limites budgétaires et utilisation",
      },
      stockInventory: {
        label: "Stock & Inventaire",
        desc: "Articles, soldes et réapprovisionnement",
      },
      financialAccounts: {
        label: "Comptes Financiers",
        desc: "Espèces, banque et mobile money",
      },
    },
  },
  rw: {
    defaultRole: "Umucungamari w'Ikigo",
    defaultDevice: "Urubuga",
    assignTitle: "1. Guha Umukozi Inshingano z'Ubucungamari",
    selectPlaceholder: "-- Hitamo umukozi --",
    selectStaff: "Umukozi Wanditse",
    roleTitle: "Umwanya / Izina ry'Ubucungamari",
    rolePlaceholder: "urugero: Umucungamari w'Amafaranga y'Ishuri",
    accPass: "Ijambo Banga ry'Ubucungamari",
    accPassPlaceholder: "Ijambo banga ry'ubucungamari",
    assignBtn: "+ TANGA INSHINGANO Z'UBUCUNGAMARI",
    saveAssignBtn: "Bika & Hisha",
    hideAssignBtn: "Hisha",
    showBtn: "Erekana",
    hideBtn: "Hisha",
    staffCountSuffix: "Abakozi",
    accountantsCountSuffix: "Abacungamari",
    quickRoleTags: "Imyanya Yihuse:",
    rolePrefix: "Umwanya:",
    alreadyAssigned: "Asanzwe afite inshingano z'Ubucungamari",
    readyToAssign: "Yiteguye Guhabwa Inshingano",
    initPermsTitle: "Uburenganzira bw'Ibanze (Inzu 6)",
    myTxAlwaysOnNote:
      "Ibyo Nakoze (My Transactions) bihora bifunguye kuri buri mucungamari.",
    presetFeesIncome: "Amafaranga & Injyingo",
    presetExpensesCash: "Amafaranga Asohoka & Konti",
    presetGrantAll: "Ha Byose (6)",
    mgmtTitle: "2. Imicungire y'Abacungamari",
    mgmtSub:
      "Izina, telefoni na konti bihinduka mu bakozi bigahita bihinduka hano; umwanya n'ijambo banga ntibihinduka.",
    searchPlaceholder: "Shakisha izina, umwanya, telefoni, konti...",
    allRoles: "Imyanya Yose",
    allStatuses: "Imiterere Yose",
    activeOnly: "Abakora Gusa",
    inactiveOnly: "Abahagaritswe",
    noAccountantsMatch:
      'Nta mucungamari uhuye n\'ibyahiswemo. Kanda "+ TANGA INSHINGANO Z\'UBUCUNGAMARI" hejuru.',
    colAccountant: "Umucungamari & Umwanya",
    colPhone: "Telefoni",
    colLogin: "Imeli / Izina ry'Kwinjira",
    colPassword: "Ijambo Banga",
    colStatus: "Imiterere",
    colActions: "Ibikorwa",
    statusActive: "Arakora",
    statusInactive: "Ntibikora",
    editInfoBtn: "Hindura Amakuru",
    saveBtn: "Bika",
    cancelBtn: "Hagarika",
    deactivateBtn: "Hagarika Konti",
    activateBtn: "Kora Konti",
    changePasswordBtn: "Hindura Ijambo Banga",
    removeAccessBtn: "Kura Uburenganzira",
    permTitle: "3. Umwanya, Uburenganzira & Ijambo Banga ry'Ubucungamari",
    permSub:
      "Bibikwa muri Firestore bigahita bihinduka ku rubuga rw'umucungamari ako kanya.",
    unlockedBadge: "Guhindura Birafunguye",
    lockedBadge: "Birafunze (Birinzwe)",
    editRolePermsBtn: "Hindura Umwanya n'Uburenganzira",
    saveRolePermsBtn: "Bika Umwanya n'Uburenganzira",
    noAccountantForPerms:
      "Tanga inshingano z'ubucungamari hejuru kugira ngo ubone uburenganzira.",
    selectedAccountantLabel: "Umucungamari Wahiswemo",
    roleTitleLabel: "Izina ry'Umwanya",
    accPassRoleOnlyLabel: "Ijambo Banga ry'Ubucungamari (Ry'Ubucungamari Gusa)",
    rolePresetsLabel: "Imyanya Iteganyijwe:",
    permPresetsLabel: "Ingero z'Uburenganzira:",
    fullAccessBtn: "Uburenganzira Bwose (6)",
    noActivityEvents: "Nta bikorwa birandikwa kugeza ubu.",
    removeModalTitle: "Kura Inshingano z'Ubucungamari",
    removeModalBodyPrefix: "Kura",
    removeModalBodyMiddle: "mu ishami ry'ubucungamari ry'iki kigo?",
    removeModalConfirm: "Kura Uburenganzira",
    resetModalTitle: "Hindura Ijambo Banga ry'Ubucungamari",
    resetModalBodyPrefix:
      "Ibi bihindura gusa ijambo banga rikoreshwa mu mwanya w'Ubucungamari rya",
    resetModalBodySuffix: ".",
    newAccPassLabel: "Ijambo Banga Rishya ry'Ubucungamari",
    newAccPassPlaceholder: "Andika ijambo banga rishya ry'ubucungamari",
    savePasswordBtn: "Bika Ijambo Banga",
    rolePresets: [
      "Umucungamari w'Ikigo",
      "Umucungamari w'Amafaranga y'Ishuri & Injyingo",
      "Umucungamari w'Imikoreshereze & Cash",
      "Umucungamari Wungirije",
    ],
    defaultActionAssigned: "Yahawe inshingano z'Ubucungamari avuye mu bakozi",
    actionAccountActivated: "Konti yarakoreshejwe",
    actionAccountDeactivated: "Konti yarahagaritswe",
    actionPasswordUpdated:
      "Ijambo banga ry'ubucungamari ryahinduwe n'umuyobozi",
    actionRolePassPermsUpdated:
      "Umwanya, uburenganzira 6 n'ijambo banga byarahinduwe",
    actionRolePermsUpdated: "Umwanya n'uburenganzira 6 byarahinduwe",
    actionPermsUpdated: "Uburenganzira 6 bwarahinduwe",
    actionSyncedFromStaff: "Amakuru (izina/telefoni/konti) yavuguruwe mu bakozi",
    notifySelectWorkerFirst: "Banze uhitemo umukozi mu rutonde.",
    notifyAlreadyAssigned: "asanzwe afite inshingano z'ubucungamari.",
    notifyAssignMinPass:
      "Andika canke wemeze ijambo banga ry'ubucungamari (nibura inyuguti 4).",
    notifyAssignedPrefix: "Yahawe",
    notifyAssignedMiddle: "ku mwanya wa",
    notifyNameLoginRequired:
      "Amazina yombi n'imeli canke izina ry'kwinjira birakenewe.",
    notifyUpdatedProfilePrefix: "Amakuru n'umwanya byahinduwe kuri",
    notifyStatusPrefix: "— imiterere ya konti ni",
    notifyResetMinPass:
      "Andika ijambo banga rishya ry'ubucungamari rifite nibura inyuguti 4.",
    notifyResetSuccessPrefix: "Ijambo banga ry'ubucungamari ryahinduwe kuri",
    notifyRemovedPrefix: "Inshingano z'ubucungamari zakuwe kuri",
    notifySaveRoleMinPass:
      "Ijambo banga ry'ubucungamari rigomba kuba rifite nibura inyuguti 4.",
    notifySavedRolePermsPrefix:
      "Umwanya, uburenganzira 6 n'ijambo banga byabitswe kuri",
    notifySyncFailed: "Byabitswe mu bubiko bw'imbere, ariko Firestore yanze.",
    permissions: {
      schoolFees: {
        label: "Amafaranga y'Ishuri",
        desc: "Amafaranga y'igihembwe, ibirarane n'inyemezabuguzi",
      },
      otherIncome: {
        label: "Izindi Njyingo",
        desc: "Amafaranga atari ay'ishuri n'uduce twayo",
      },
      expenses: {
        label: "Amafaranga Asohoka",
        desc: "Imikoreshereze iri mu ngengo y'imari n'iyemezwa",
      },
      budgets: {
        label: "Ingengo y'Imari",
        desc: "Imbibi z'ingengo y'imari n'ikoreshwa ryayo",
      },
      stockInventory: {
        label: "Ububiko & Ibikoresho",
        desc: "Ibiri mu bubiko, ibisigaye n'ibitumizwa",
      },
      financialAccounts: {
        label: "Konti z'Imari",
        desc: "Cash, banki na mobile money",
      },
    },
  },
};
function emptyAccountability(
  nowIso: string,
  defaultAction: string,
  defaultDevice: string
): AccountantAccountabilityLog {
  return {
    transactionsHandled: 0,
    dailyActivitiesCount: 0,
    totalMoneyRegistered: 0,
    expensesRegistered: 0,
    correctionsAndReversals: 0,
    lastLoginAt: nowIso,
    lastAccessIpOrDevice: defaultDevice,
    recentActions: [
      {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        action: defaultAction,
        kind: "login",
      },
    ],
  };
}
function normalizeStaffRecord(
  raw: Record<string, unknown>,
  sourcePrefix: string,
  docId?: string
): StaffMemberRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const isDeleted =
    Boolean(raw.deleted) ||
    Boolean(raw.isDeleted) ||
    Boolean(raw.removed) ||
    String(raw.status || "").toLowerCase() === "deleted" ||
    String(raw.status || "").toLowerCase() === "removed";
  if (isDeleted) return null;
  const fullName = String(
    raw.fullName ||
      raw.name ||
      raw.staffName ||
      raw.workerName ||
      raw.employeeName ||
      ""
  ).trim();
  if (isBlockedExactName(fullName)) return null;
  const emailOrUsername = String(
    raw.emailOrUsername || raw.email || raw.username || raw.login || ""
  ).trim();
  const phone = String(raw.phone || raw.phoneNumber || raw.tel || "").trim();
  const roleTitle = String(
    raw.roleTitle ||
      raw.role ||
      raw.position ||
      raw.jobTitle ||
      raw.department ||
      ""
  ).trim();
  const password = String(
    raw.password ||
      raw.accountantPassword ||
      raw.initialPassword ||
      raw.passcode ||
      ""
  );
  if (!fullName && !emailOrUsername) return null;
  const rawId = String(raw.id || docId || "").trim();
  const id = rawId
    ? `${sourcePrefix}:${rawId}`
    : `${sourcePrefix}:${fullName.toLowerCase()}`;
  return {
    id,
    fullName: fullName || emailOrUsername,
    phone,
    emailOrUsername,
    roleTitle,
    password,
    status: String(raw.status || "active"),
  };
}
function normalizeMember(
  raw: Record<string, unknown>,
  fallbackId: string,
  fallbackRole: string,
  fallbackDevice: string,
  fallbackAction: string
): AccountantStaffMember | null {
  const fullName = String(raw.fullName || "").trim();
  if (isBlockedExactName(fullName)) return null;
  const nowIso = new Date().toISOString();
  const accRaw = (raw.accountability || {}) as Record<string, unknown>;
  const permissions = normalizePermissions(raw.permissions);
  const recentActions = Array.isArray(accRaw.recentActions)
    ? accRaw.recentActions
        .map((item, idx) => {
          const a = (item || {}) as Record<string, unknown>;
          const kind = normalizeActionKind(a.kind);
          return {
            id: String(a.id || `act_${idx}`),
            timestamp: String(a.timestamp || nowIso),
            action: String(a.action || fallbackAction),
            amount:
              a.amount !== undefined && a.amount !== null
                ? Number(a.amount) || 0
                : 0,
            kind,
          };
        })
        .slice(0, 15)
    : [];
  return {
    id: String(raw.id || fallbackId),
    staffSourceId: raw.staffSourceId ? String(raw.staffSourceId) : "",
    fullName,
    phone: String(raw.phone || "").trim(),
    emailOrUsername: String(raw.emailOrUsername || "").trim(),
    roleTitle: String(raw.roleTitle || fallbackRole).trim(),
    accountantPassword: String(raw.accountantPassword || raw.password || ""),
    status: raw.status === "inactive" ? "inactive" : "active",
    permissions,
    permissionsUpdatedAt:
      typeof raw.permissionsUpdatedAt === "string"
        ? raw.permissionsUpdatedAt
        : nowIso,
    accountability: {
      transactionsHandled: Number(accRaw.transactionsHandled ?? 0) || 0,
      dailyActivitiesCount: Number(accRaw.dailyActivitiesCount ?? 0) || 0,
      totalMoneyRegistered: Number(accRaw.totalMoneyRegistered ?? 0) || 0,
      expensesRegistered: Number(accRaw.expensesRegistered ?? 0) || 0,
      correctionsAndReversals: Number(accRaw.correctionsAndReversals ?? 0) || 0,
      lastLoginAt: String(accRaw.lastLoginAt || nowIso),
      lastAccessIpOrDevice: String(
        accRaw.lastAccessIpOrDevice || fallbackDevice
      ),
      recentActions,
    },
    createdAt: String(raw.createdAt || nowIso),
    updatedAt: String(raw.updatedAt || nowIso),
  };
}
export default function AccountantAssignRoom({
  tenantKey,
  lang = "en",
  staffRoom4Members = [],
  allStaffMembers = [],
  externalActivities = [],
  onNotify,
}: AccountantAssignRoomProps) {
  const activeLang = resolveLang(lang);
  const t = UI_COPY[activeLang];
  const cleanTenant = useMemo(() => normalizeSchoolKey(tenantKey), [tenantKey]);
  const [accountants, setAccountants] = useState<AccountantStaffMember[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(getBackupStorageKey(tenantKey));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item, idx) =>
          normalizeMember(
            (item || {}) as Record<string, unknown>,
            `acc_${idx}`,
            t.defaultRole,
            t.defaultDevice,
            t.noActivityEvents
          )
        )
        .filter((m): m is AccountantStaffMember =>
          Boolean(m && (m.fullName || m.emailOrUsername))
        );
    } catch {
      return [];
    }
  });
  const staffBySourceRef = useRef<Record<string, StaffMemberRecord[]>>({});
  const prevStaffSigRef = useRef<string>("");
  const syncedStaffSigRef = useRef<Record<string, string>>({});
  const [allStaff, setAllStaff] = useState<StaffMemberRecord[]>([]);
  const rebuildVerifiedStaffList = useCallback(() => {
    const orderedSources = [
      "prop:allStaffMembers",
      "prop:staffRoom4Members",
      "ls:staff",
      "ls:otherEmployees",
      ...STAFF_SUBCOLLECTIONS.map((s) => `fs:${s}`),
    ];
    const combined: StaffMemberRecord[] = [];
    const seenKeys = new Set<string>();
    for (const src of orderedSources) {
      const records = staffBySourceRef.current[src] || [];
      for (const rec of records) {
        if (isBlockedExactName(rec.fullName)) continue;
        const nameKey = normalizeComparableName(rec.fullName);
        const loginKey = (rec.emailOrUsername || "").trim().toLowerCase();
        const dedupeKey = loginKey || nameKey;
        if (!dedupeKey || seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);
        combined.push(rec);
      }
    }
    const nextSig = JSON.stringify(
      combined.map((c) => [
        c.id,
        c.fullName,
        c.emailOrUsername,
        c.phone,
        c.roleTitle,
      ])
    );
    if (nextSig !== prevStaffSigRef.current) {
      prevStaffSigRef.current = nextSig;
      setAllStaff(combined);
    }
  }, []);
  const syncStaffFromLocalStorage = useCallback(() => {
    if (typeof window === "undefined" || !cleanTenant) return;
    const rawStaff = localStorage.getItem(
      `school_staff_directory_${cleanTenant}`
    );
    if (rawStaff !== null) {
      try {
        const parsed = JSON.parse(rawStaff);
        staffBySourceRef.current["ls:staff"] = Array.isArray(parsed)
          ? parsed
              .map((m, idx) =>
                normalizeStaffRecord(
                  (m || {}) as Record<string, unknown>,
                  "ls:staff",
                  String(m?.id || idx)
                )
              )
              .filter((m): m is StaffMemberRecord => Boolean(m))
          : [];
      } catch {
        staffBySourceRef.current["ls:staff"] = [];
      }
    } else {
      delete staffBySourceRef.current["ls:staff"];
    }
    const rawEmps = localStorage.getItem(
      `school_other_employees_${cleanTenant}`
    );
    if (rawEmps !== null) {
      try {
        const parsed = JSON.parse(rawEmps);
        staffBySourceRef.current["ls:otherEmployees"] = Array.isArray(parsed)
          ? parsed
              .map((m, idx) =>
                normalizeStaffRecord(
                  (m || {}) as Record<string, unknown>,
                  "ls:otherEmployees",
                  String(m?.id || idx)
                )
              )
              .filter((m): m is StaffMemberRecord => Boolean(m))
          : [];
      } catch {
        staffBySourceRef.current["ls:otherEmployees"] = [];
      }
    } else {
      delete staffBySourceRef.current["ls:otherEmployees"];
    }
    rebuildVerifiedStaffList();
  }, [cleanTenant, rebuildVerifiedStaffList]);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const [roleTitle, setRoleTitle] = useState("");
  const [accountantPassword, setAccountantPassword] = useState("");
  const [showAssignPassword, setShowAssignPassword] = useState(false);
  const [newPermissions, setNewPermissions] =
    useState<AccountantPermissions>(() => defaultPermissions());
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AccountantStatus>(
    "all"
  );
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [selectedAccountantId, setSelectedAccountantId] = useState<string>("");
  const [visibleRowPasswords, setVisibleRowPasswords] = useState<
    Record<string, boolean>
  >({});
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    fullName: string;
    phone: string;
    emailOrUsername: string;
    roleTitle: string;
  } | null>(null);
  const [isEditingRoleAndPerms, setIsEditingRoleAndPerms] = useState(false);
  const [permDraftRoleTitle, setPermDraftRoleTitle] = useState("");
  const [permDraftPermissions, setPermDraftPermissions] =
    useState<AccountantPermissions>(() => defaultPermissions());
  const [permDraftPassword, setPermDraftPassword] = useState("");
  const [showPermPassword, setShowPermPassword] = useState(false);
  const [removeTarget, setRemoveTarget] =
    useState<AccountantStaffMember | null>(null);
  const [resetTarget, setResetTarget] = useState<AccountantStaffMember | null>(
    null
  );
  const [resetTempPassword, setResetTempPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const persistLocal = useCallback(
    (list: AccountantStaffMember[]) => {
      if (typeof window === "undefined") return;
      try {
        localStorage.setItem(
          getBackupStorageKey(cleanTenant),
          JSON.stringify(list)
        );
      } catch {}
    },
    [cleanTenant]
  );
  const saveMemberToCloudAndLocal = useCallback(
    async (member: AccountantStaffMember, nextList: AccountantStaffMember[]) => {
      persistLocal(nextList);
      if (!cleanTenant) return;
      try {
        const payload = sanitizeForFirestore({
          ...member,
          staffSourceId: member.staffSourceId || "",
          permissionsUpdatedAt:
            member.permissionsUpdatedAt || new Date().toISOString(),
          accountantEmailLower: member.emailOrUsername.trim().toLowerCase(),
        });
        await setDoc(
          doc(db, "schools", cleanTenant, "accountants", member.id),
          payload,
          { merge: true }
        );
      } catch (err) {
        console.error("Failed syncing accountant member:", err);
        onNotify(t.notifySyncFailed, true);
      }
    },
    [cleanTenant, persistLocal, onNotify, t.notifySyncFailed]
  );
  useEffect(() => {
    staffBySourceRef.current["prop:allStaffMembers"] = (allStaffMembers || [])
      .map((m, idx) =>
        normalizeStaffRecord(
          m as unknown as Record<string, unknown>,
          "prop:allStaffMembers",
          m?.id || String(idx)
        )
      )
      .filter((m): m is StaffMemberRecord => Boolean(m));
    rebuildVerifiedStaffList();
  }, [allStaffMembers, rebuildVerifiedStaffList]);
  useEffect(() => {
    staffBySourceRef.current["prop:staffRoom4Members"] = (
      staffRoom4Members || []
    )
      .map((m, idx) =>
        normalizeStaffRecord(
          m as unknown as Record<string, unknown>,
          "prop:staffRoom4Members",
          m?.id || String(idx)
        )
      )
      .filter((m): m is StaffMemberRecord => Boolean(m));
    rebuildVerifiedStaffList();
  }, [staffRoom4Members, rebuildVerifiedStaffList]);
  useEffect(() => {
    syncStaffFromLocalStorage();
    const onStorageSync = () => syncStaffFromLocalStorage();
    window.addEventListener("storage", onStorageSync);
    window.addEventListener("staffAssignmentsUpdated", onStorageSync);
    return () => {
      window.removeEventListener("storage", onStorageSync);
      window.removeEventListener("staffAssignmentsUpdated", onStorageSync);
    };
  }, [syncStaffFromLocalStorage]);
  useEffect(() => {
    if (!cleanTenant) {
      STAFF_SUBCOLLECTIONS.forEach((subCol) => {
        delete staffBySourceRef.current[`fs:${subCol}`];
      });
      rebuildVerifiedStaffList();
      return;
    }
    const unsubs = STAFF_SUBCOLLECTIONS.map((subCol) => {
      const sourceKey = `fs:${subCol}`;
      return onSnapshot(
        collection(db, "schools", cleanTenant, subCol),
        (snap) => {
          staffBySourceRef.current[sourceKey] = snap.docs
            .map((d) =>
              normalizeStaffRecord(
                (d.data() || {}) as Record<string, unknown>,
                sourceKey,
                d.id
              )
            )
            .filter((m): m is StaffMemberRecord => Boolean(m));
          rebuildVerifiedStaffList();
        },
        () => {}
      );
    });
    return () => unsubs.forEach((u) => u());
  }, [cleanTenant, rebuildVerifiedStaffList]);
  useEffect(() => {
    if (!cleanTenant) return;
    const unsub = onSnapshot(
      collection(db, "schools", cleanTenant, "accountants"),
      (snap) => {
        const remoteList = snap.docs
          .map((d) =>
            normalizeMember(
              (d.data() || {}) as Record<string, unknown>,
              d.id,
              t.defaultRole,
              t.defaultDevice,
              t.noActivityEvents
            )
          )
          .filter((m): m is AccountantStaffMember =>
            Boolean(m && (m.fullName || m.emailOrUsername))
          );
        setAccountants((prev) => {
          const filteredPrev = prev.filter(
            (pm) => !isBlockedExactName(pm.fullName)
          );
          if (snap.empty) {
            persistLocal([]);
            return [];
          }
          const byId = new Map<string, AccountantStaffMember>();
          remoteList.forEach((rm) => byId.set(rm.id, rm));
          filteredPrev.forEach((pm) => {
            if (!byId.has(pm.id)) {
              const createdMs = Date.parse(pm.createdAt || "") || 0;
              if (Date.now() - createdMs < 10000) {
                byId.set(pm.id, pm);
              }
            } else {
              const existing = byId.get(pm.id)!;
              const exTime = Date.parse(existing.updatedAt || "") || 0;
              const rmTime = Date.parse(pm.updatedAt || "") || 0;
              byId.set(pm.id, exTime > rmTime ? existing : pm);
            }
          });
          const merged = Array.from(byId.values());
          persistLocal(merged);
          return merged;
        });
      },
      () => {}
    );
    return () => unsub();
  }, [cleanTenant, persistLocal, t.defaultDevice, t.defaultRole, t.noActivityEvents]);
  // Dynamically propagate Staff edits (fullName, phone, emailOrUsername) to assigned
  // accountants while NEVER overwriting roleTitle, accountantPassword, or permissions.
  useEffect(() => {
    if (allStaff.length === 0 || accountants.length === 0) return;
    const staffById = new Map<string, StaffMemberRecord>();
    const staffByEmail = new Map<string, StaffMemberRecord>();
    for (const s of allStaff) {
      staffById.set(s.id, s);
      if (s.emailOrUsername) {
        staffByEmail.set(s.emailOrUsername.trim().toLowerCase(), s);
      }
    }
    const nowIso = new Date().toISOString();
    const changedMembers: AccountantStaffMember[] = [];
    let anyChanged = false;
    const nextList = accountants.map((acc) => {
      const matched =
        (acc.staffSourceId && staffById.get(acc.staffSourceId)) ||
        (acc.emailOrUsername &&
          staffByEmail.get(acc.emailOrUsername.trim().toLowerCase())) ||
        null;
      if (!matched) return acc;
      const nextName = (matched.fullName || acc.fullName).trim();
      const nextPhone = (matched.phone ?? acc.phone).trim();
      const nextEmail = (
        matched.emailOrUsername || acc.emailOrUsername
      ).trim();
      const profileChanged =
        nextName !== acc.fullName ||
        nextPhone !== acc.phone ||
        nextEmail.toLowerCase() !== acc.emailOrUsername.toLowerCase();
      if (!profileChanged) return acc;
      const staffSig = `${acc.id}|${nextName}|${nextPhone}|${nextEmail.toLowerCase()}`;
      if (syncedStaffSigRef.current[acc.id] === staffSig) return acc;
      syncedStaffSigRef.current[acc.id] = staffSig;
      anyChanged = true;
      const updated: AccountantStaffMember = {
        ...acc,
        staffSourceId: acc.staffSourceId || matched.id,
        fullName: nextName,
        phone: nextPhone,
        emailOrUsername: nextEmail,
        updatedAt: nowIso,
        accountability: {
          ...acc.accountability,
          recentActions: toRecentActions(acc.accountability.recentActions, {
            id: `sync_${Date.now()}_${acc.id.slice(-4)}`,
            timestamp: nowIso,
            action: t.actionSyncedFromStaff,
            kind: "login",
          }),
        },
      };
      changedMembers.push(updated);
      return updated;
    });
    if (!anyChanged) return;
    setAccountants(nextList);
    persistLocal(nextList);
    if (cleanTenant) {
      changedMembers.forEach((member) => {
        const payload = sanitizeForFirestore({
          ...member,
          accountantEmailLower: member.emailOrUsername.trim().toLowerCase(),
        });
        setDoc(
          doc(db, "schools", cleanTenant, "accountants", member.id),
          payload,
          { merge: true }
        ).catch((err) => {
          console.error("Failed syncing staff update to accountant:", err);
        });
      });
    }
  }, [allStaff, accountants, cleanTenant, persistLocal, t.actionSyncedFromStaff]);
  useEffect(() => {
    if (!selectedStaffId) return;
    const stillExists = allStaff.some(
      (s) => s.id === selectedStaffId && !isBlockedExactName(s.fullName)
    );
    if (!stillExists) {
      setSelectedStaffId("");
      setRoleTitle("");
      setAccountantPassword("");
    }
  }, [allStaff, selectedStaffId]);
  const selectedStaffMember = useMemo(
    () =>
      allStaff.find(
        (s) => s.id === selectedStaffId && !isBlockedExactName(s.fullName)
      ) || null,
    [allStaff, selectedStaffId]
  );
  const handleSelectStaff = (staffId: string) => {
    setSelectedStaffId(staffId);
    if (!staffId) {
      setAccountantPassword("");
      return;
    }
    const chosen = allStaff.find(
      (s) => s.id === staffId && !isBlockedExactName(s.fullName)
    );
    if (chosen) {
      setRoleTitle((prev) => prev.trim() || t.defaultRole);
      setAccountantPassword(chosen.password || "");
    }
  };
  const isAlreadyAssigned = useCallback(
    (staff: StaffMemberRecord) =>
      accountants.some(
        (acc) =>
          (acc.staffSourceId && acc.staffSourceId === staff.id) ||
          (staff.emailOrUsername &&
            acc.emailOrUsername.toLowerCase() ===
              staff.emailOrUsername.toLowerCase()) ||
          normalizeComparableName(acc.fullName) ===
            normalizeComparableName(staff.fullName)
      ),
    [accountants]
  );
  const visibleAccountants = useMemo(
    () => accountants.filter((acc) => !isBlockedExactName(acc.fullName)),
    [accountants]
  );
  const enrichedAccountants = useMemo(() => {
    if (!externalActivities || externalActivities.length === 0) {
      return visibleAccountants;
    }
    return visibleAccountants.map((acc) => {
      const matching = externalActivities.filter(
        (act) =>
          (act.accountantId && act.accountantId === acc.id) ||
          (act.accountantName &&
            normalizeComparableName(act.accountantName) ===
              normalizeComparableName(acc.fullName))
      );
      if (matching.length === 0) return acc;
      let extraTx = 0;
      let extraIncome = 0;
      let extraExpense = 0;
      let extraReversals = 0;
      const extraActions = matching.map((m, idx) => {
        extraTx += 1;
        if (m.kind === "expense") {
          extraExpense += Math.max(0, Number(m.amount) || 0);
        } else if (m.kind === "reversal") {
          extraReversals += 1;
        } else {
          extraIncome += Math.max(0, Number(m.amount) || 0);
        }
        return {
          id: `ext_${acc.id}_${idx}`,
          timestamp: m.timestamp,
          action: m.description,
          amount: Number(m.amount) || 0,
          kind: normalizeActionKind(m.kind),
        };
      });
      return {
        ...acc,
        accountability: {
          ...acc.accountability,
          transactionsHandled:
            acc.accountability.transactionsHandled + extraTx,
          dailyActivitiesCount:
            acc.accountability.dailyActivitiesCount + extraTx,
          totalMoneyRegistered:
            acc.accountability.totalMoneyRegistered + extraIncome,
          expensesRegistered:
            acc.accountability.expensesRegistered + extraExpense,
          correctionsAndReversals:
            acc.accountability.correctionsAndReversals + extraReversals,
          recentActions: [
            ...extraActions,
            ...toRecentActions(acc.accountability.recentActions),
          ].slice(0, 15),
        },
      };
    });
  }, [visibleAccountants, externalActivities]);
  const distinctRoles = useMemo(() => {
    const set = new Set<string>();
    enrichedAccountants.forEach((a) => {
      const r = (a.roleTitle || t.defaultRole).trim();
      if (r) set.add(r);
    });
    return Array.from(set);
  }, [enrichedAccountants, t.defaultRole]);
  useEffect(() => {
    if (enrichedAccountants.length === 0) {
      setSelectedAccountantId("");
      setIsEditingRoleAndPerms(false);
      return;
    }
    if (!enrichedAccountants.some((a) => a.id === selectedAccountantId)) {
      setSelectedAccountantId(enrichedAccountants[0].id);
      setIsEditingRoleAndPerms(false);
    }
  }, [enrichedAccountants, selectedAccountantId]);
  const filteredAccountants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedAccountants.filter((acc) => {
      if (statusFilter !== "all" && acc.status !== statusFilter) return false;
      const accRole = (acc.roleTitle || t.defaultRole).trim();
      if (roleFilter !== "all" && accRole !== roleFilter) return false;
      if (!q) return true;
      return (
        acc.fullName.toLowerCase().includes(q) ||
        acc.phone.toLowerCase().includes(q) ||
        acc.emailOrUsername.toLowerCase().includes(q) ||
        accRole.toLowerCase().includes(q)
      );
    });
  }, [enrichedAccountants, searchQuery, statusFilter, roleFilter, t.defaultRole]);
  const activeAccountant = useMemo(
    () =>
      enrichedAccountants.find((a) => a.id === selectedAccountantId) ||
      enrichedAccountants[0] ||
      null,
    [enrichedAccountants, selectedAccountantId]
  );
  useEffect(() => {
    if (!activeAccountant || isEditingRoleAndPerms) return;
    setPermDraftRoleTitle(activeAccountant.roleTitle || t.defaultRole);
    setPermDraftPermissions(normalizePermissions(activeAccountant.permissions));
    setPermDraftPassword(activeAccountant.accountantPassword || "");
  }, [activeAccountant, isEditingRoleAndPerms, t.defaultRole]);
  const handleAssignAccountant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffMember || isBlockedExactName(selectedStaffMember.fullName)) {
      onNotify(t.notifySelectWorkerFirst, true);
      return;
    }
    if (isAlreadyAssigned(selectedStaffMember)) {
      onNotify(
        `${selectedStaffMember.fullName} ${t.notifyAlreadyAssigned}`,
        true
      );
      return;
    }
    const finalPassword =
      accountantPassword.trim() || (selectedStaffMember.password || "").trim();
    if (finalPassword.length < 4) {
      onNotify(t.notifyAssignMinPass, true);
      return;
    }
    const finalRoleTitle = (roleTitle.trim() || t.defaultRole).trim();
    const nowIso = new Date().toISOString();
    const assignedMember: AccountantStaffMember = {
      id: `acc_${selectedStaffMember.id}_${Date.now().toString(36)}`,
      staffSourceId: selectedStaffMember.id,
      fullName: selectedStaffMember.fullName.trim(),
      phone: (selectedStaffMember.phone || "").trim(),
      emailOrUsername: (
        selectedStaffMember.emailOrUsername ||
        selectedStaffMember.fullName.toLowerCase().replace(/\s+/g, ".")
      ).trim(),
      roleTitle: finalRoleTitle,
      accountantPassword: finalPassword,
      status: "active",
      permissions: normalizePermissions(newPermissions),
      permissionsUpdatedAt: nowIso,
      accountability: emptyAccountability(
        nowIso,
        t.defaultActionAssigned,
        t.defaultDevice
      ),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextList = [...visibleAccountants, assignedMember];
    setAccountants(nextList);
    setSelectedAccountantId(assignedMember.id);
    setIsEditingRoleAndPerms(false);
    await saveMemberToCloudAndLocal(assignedMember, nextList);
    setSelectedStaffId("");
    setRoleTitle("");
    setAccountantPassword("");
    setNewPermissions(defaultPermissions());
    setShowAssignPassword(false);
    setIsAssignOpen(false);
    onNotify(
      `${t.notifyAssignedPrefix} ${assignedMember.fullName} ${t.notifyAssignedMiddle} "${finalRoleTitle}".`
    );
  };
  const startEditMember = (member: AccountantStaffMember) => {
    setEditingMemberId(member.id);
    setEditDraft({
      fullName: member.fullName,
      phone: member.phone,
      emailOrUsername: member.emailOrUsername,
      roleTitle: member.roleTitle || t.defaultRole,
    });
  };
  const handleSaveMemberEdit = async (memberId: string) => {
    if (!editDraft) return;
    if (!editDraft.fullName.trim() || !editDraft.emailOrUsername.trim()) {
      onNotify(t.notifyNameLoginRequired, true);
      return;
    }
    const nowIso = new Date().toISOString();
    let updatedItem: AccountantStaffMember | null = null;
    const nextList = visibleAccountants.map((a) => {
      if (a.id !== memberId) return a;
      updatedItem = {
        ...a,
        fullName: editDraft.fullName.trim(),
        phone: editDraft.phone.trim(),
        emailOrUsername: editDraft.emailOrUsername.trim(),
        roleTitle: editDraft.roleTitle.trim() || t.defaultRole,
        updatedAt: nowIso,
      };
      return updatedItem;
    });
    setAccountants(nextList);
    setEditingMemberId(null);
    setEditDraft(null);
    if (updatedItem) {
      await saveMemberToCloudAndLocal(updatedItem, nextList);
      onNotify(
        `${t.notifyUpdatedProfilePrefix} ${
          (updatedItem as AccountantStaffMember).fullName
        }.`
      );
    }
  };
  const handleToggleStatus = async (member: AccountantStaffMember) => {
    const nextStatus: AccountantStatus =
      member.status === "active" ? "inactive" : "active";
    const nowIso = new Date().toISOString();
    const updated: AccountantStaffMember = {
      ...member,
      status: nextStatus,
      updatedAt: nowIso,
      accountability: {
        ...member.accountability,
        recentActions: toRecentActions(member.accountability.recentActions, {
          id: `act_${Date.now()}`,
          timestamp: nowIso,
          action:
            nextStatus === "active"
              ? t.actionAccountActivated
              : t.actionAccountDeactivated,
          kind: "login",
        }),
      },
    };
    const nextList = visibleAccountants.map((a) =>
      a.id === member.id ? updated : a
    );
    setAccountants(nextList);
    await saveMemberToCloudAndLocal(updated, nextList);
    const statusLabel =
      nextStatus === "active" ? t.statusActive : t.statusInactive;
    onNotify(`${member.fullName}${t.notifyStatusPrefix} ${statusLabel}.`);
  };
  const handleConfirmResetAccess = async () => {
    if (!resetTarget) return;
    const trimmedPass = resetTempPassword.trim();
    if (trimmedPass.length < 4) {
      onNotify(t.notifyResetMinPass, true);
      return;
    }
    const nowIso = new Date().toISOString();
    const updated: AccountantStaffMember = {
      ...resetTarget,
      accountantPassword: trimmedPass,
      updatedAt: nowIso,
      accountability: {
        ...resetTarget.accountability,
        recentActions: toRecentActions(resetTarget.accountability.recentActions, {
          id: `act_${Date.now()}`,
          timestamp: nowIso,
          action: t.actionPasswordUpdated,
          kind: "login",
        }),
      },
    };
    const nextList = visibleAccountants.map((a) =>
      a.id === resetTarget.id ? updated : a
    );
    setAccountants(nextList);
    await saveMemberToCloudAndLocal(updated, nextList);
    onNotify(`${t.notifyResetSuccessPrefix} ${resetTarget.fullName}.`);
    setResetTarget(null);
    setResetTempPassword("");
    setShowResetPassword(false);
  };
  const handleConfirmRemoveAccess = async () => {
    if (!removeTarget) return;
    const targetId = removeTarget.id;
    const targetName = removeTarget.fullName;
    const nextList = visibleAccountants.filter((a) => a.id !== targetId);
    setAccountants(nextList);
    persistLocal(nextList);
    setRemoveTarget(null);
    if (cleanTenant) {
      try {
        await deleteDoc(
          doc(db, "schools", cleanTenant, "accountants", targetId)
        );
      } catch (err) {
        console.error("Failed deleting accountant doc:", err);
        onNotify(t.notifySyncFailed, true);
      }
    }
    onNotify(`${t.notifyRemovedPrefix} ${targetName}.`);
  };
  const beginEditRoleAndPerms = (member: AccountantStaffMember) => {
    setPermDraftRoleTitle(member.roleTitle || t.defaultRole);
    setPermDraftPermissions(normalizePermissions(member.permissions));
    setPermDraftPassword(member.accountantPassword || "");
    setShowPermPassword(false);
    setIsEditingRoleAndPerms(true);
  };
  const cancelEditRoleAndPerms = () => {
    if (activeAccountant) {
      setPermDraftRoleTitle(activeAccountant.roleTitle || t.defaultRole);
      setPermDraftPermissions(
        normalizePermissions(activeAccountant.permissions)
      );
      setPermDraftPassword(activeAccountant.accountantPassword || "");
    }
    setShowPermPassword(false);
    setIsEditingRoleAndPerms(false);
  };
  const saveRoleAndPerms = async () => {
    if (!activeAccountant) return;
    const nextRole = permDraftRoleTitle.trim() || t.defaultRole;
    const nextPass = permDraftPassword.trim();
    if (nextPass.length < 4) {
      onNotify(t.notifySaveRoleMinPass, true);
      return;
    }
    const nowIso = new Date().toISOString();
    const normalizedDraftPerms = normalizePermissions(permDraftPermissions);
    const passwordChanged =
      nextPass !== (activeAccountant.accountantPassword || "");
    const roleChanged =
      nextRole !== (activeAccountant.roleTitle || t.defaultRole);
    const updated: AccountantStaffMember = {
      ...activeAccountant,
      roleTitle: nextRole,
      accountantPassword: nextPass,
      permissions: normalizedDraftPerms,
      permissionsUpdatedAt: nowIso,
      updatedAt: nowIso,
      accountability: {
        ...activeAccountant.accountability,
        recentActions: toRecentActions(
          activeAccountant.accountability.recentActions,
          {
            id: `act_${Date.now()}`,
            timestamp: nowIso,
            action: passwordChanged
              ? t.actionRolePassPermsUpdated
              : roleChanged
              ? t.actionRolePermsUpdated
              : t.actionPermsUpdated,
            kind: "login",
          }
        ),
      },
    };
    const nextList = visibleAccountants.map((a) =>
      a.id === activeAccountant.id ? updated : a
    );
    setAccountants(nextList);
    setIsEditingRoleAndPerms(false);
    setShowPermPassword(false);
    await saveMemberToCloudAndLocal(updated, nextList);
    onNotify(`${t.notifySavedRolePermsPrefix} ${updated.fullName}.`);
  };
  const inputClass =
    "w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-500 transition";
  const labelClass =
    "block text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1.5";
  const displayedPermissions = isEditingRoleAndPerms
    ? permDraftPermissions
    : normalizePermissions(activeAccountant?.permissions);
  const displayedRoleTitle = isEditingRoleAndPerms
    ? permDraftRoleTitle
    : activeAccountant?.roleTitle || t.defaultRole;
  const displayedPassword = isEditingRoleAndPerms
    ? permDraftPassword
    : activeAccountant?.accountantPassword || "";
  return (
    <div className="space-y-6">
      {/* REMOVE ACCESS CONFIRMATION MODAL */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border-2 border-rose-500 p-5 shadow-2xl space-y-4">
            <h4 className="text-sm sm:text-base font-black text-slate-900">
              {t.removeModalTitle} — {removeTarget.fullName}
            </h4>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {t.removeModalBodyPrefix} <strong>{removeTarget.fullName}</strong>{" "}
              ({removeTarget.roleTitle || t.defaultRole} •{" "}
              {removeTarget.emailOrUsername}) {t.removeModalBodyMiddle}
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-black cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveAccess}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                {t.removeModalConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* CHANGE ACCOUNTANT PASSWORD MODAL */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border-2 border-sky-500 p-5 shadow-2xl space-y-4">
            <h4 className="text-sm sm:text-base font-black text-slate-900">
              {t.resetModalTitle} — {resetTarget.fullName}
            </h4>
            <p className="text-xs text-slate-600">
              {t.resetModalBodyPrefix} <strong>{resetTarget.fullName}</strong>
              {t.resetModalBodySuffix}
            </p>
            <div>
              <label className={labelClass}>{t.newAccPassLabel}</label>
              <div className="relative flex items-center">
                <input
                  type={showResetPassword ? "text" : "password"}
                  value={resetTempPassword}
                  onChange={(e) => setResetTempPassword(e.target.value)}
                  placeholder={t.newAccPassPlaceholder}
                  className={`${inputClass} pr-16`}
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((prev) => !prev)}
                  className="absolute right-2.5 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-800 cursor-pointer"
                >
                  {showResetPassword ? t.hideBtn : t.showBtn}
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setResetTempPassword("");
                  setShowResetPassword(false);
                }}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-black cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmResetAccess}
                className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-black cursor-pointer"
              >
                {t.savePasswordBtn}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 1. COMPACT ASSIGN ACCOUNTANT BAR */}
      <form
        onSubmit={handleAssignAccountant}
        className="rounded-2xl bg-sky-50/70 border-2 border-sky-200 px-4 py-3 sm:px-5 sm:py-3.5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              {t.assignTitle}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-sky-300 text-sky-900 text-[11px] font-bold">
              {allStaff.length} {t.staffCountSuffix}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-300 text-sky-950 text-[11px] font-black">
              {visibleAccountants.length} {t.accountantsCountSuffix}
            </span>
          </div>
          {!isAssignOpen ? (
            <button
              type="button"
              onClick={() => {
                setSelectedStaffId("");
                setRoleTitle("");
                setAccountantPassword("");
                setIsAssignOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-black uppercase tracking-wide shadow-sm transition cursor-pointer"
            >
              {t.assignBtn}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedStaffId("");
                  setRoleTitle("");
                  setAccountantPassword("");
                  setShowAssignPassword(false);
                  setIsAssignOpen(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-black cursor-pointer"
              >
                {t.hideAssignBtn}
              </button>
              <button
                type="submit"
                disabled={
                  !selectedStaffMember || isAlreadyAssigned(selectedStaffMember)
                }
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-xs font-black uppercase tracking-wide shadow-sm transition cursor-pointer"
              >
                {t.saveAssignBtn}
              </button>
            </div>
          )}
        </div>
        {isAssignOpen && (
          <div className="pt-3 border-t border-sky-200/80 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className={labelClass}>{t.selectStaff}</label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => handleSelectStaff(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{t.selectPlaceholder}</option>
                  {allStaff.map((staff) => (
                    <option key={staff.id} value={staff.id}>
                      {staff.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t.roleTitle}</label>
                <input
                  type="text"
                  list="accountant-role-presets"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder={t.rolePlaceholder}
                  className={inputClass}
                />
                <datalist id="accountant-role-presets">
                  {t.rolePresets.map((preset) => (
                    <option key={preset} value={preset} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className={labelClass}>{t.accPass}</label>
                <div className="relative flex items-center">
                  <input
                    type={showAssignPassword ? "text" : "password"}
                    value={accountantPassword}
                    onChange={(e) => setAccountantPassword(e.target.value)}
                    placeholder={t.accPassPlaceholder}
                    className={`${inputClass} pr-16`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAssignPassword((prev) => !prev)}
                    className="absolute right-2.5 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-800 cursor-pointer"
                  >
                    {showAssignPassword ? t.hideBtn : t.showBtn}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 mr-1">
                {t.quickRoleTags}
              </span>
              {t.rolePresets.map((preset) => {
                const activeRole =
                  roleTitle.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRoleTitle(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      activeRole
                        ? "bg-sky-700 text-white border-sky-700"
                        : "bg-white hover:bg-sky-100 text-sky-950 border-sky-200"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            {selectedStaffMember && (
              <div className="rounded-xl bg-white/90 border border-sky-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-black text-slate-900">
                    {selectedStaffMember.fullName}
                  </span>
                  <span className="text-slate-500 ml-2">
                    {t.rolePrefix}{" "}
                    <strong className="text-sky-900">
                      {roleTitle.trim() || t.defaultRole}
                    </strong>
                  </span>
                </div>
                {isAlreadyAssigned(selectedStaffMember) ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px]">
                    {t.alreadyAssigned}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                    {t.readyToAssign}
                  </span>
                )}
              </div>
            )}
            <div className="rounded-xl bg-white border border-sky-200 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                    {t.initPermsTitle}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {t.myTxAlwaysOnNote}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewPermissions(defaultPermissions())}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    {t.presetFeesIncome}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewPermissions({
                        schoolFees: false,
                        otherIncome: false,
                        expenses: true,
                        budgets: true,
                        stockInventory: true,
                        financialAccounts: true,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-bold cursor-pointer"
                  >
                    {t.presetExpensesCash}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPermissions(fullPermissions())}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-950 text-[11px] font-bold cursor-pointer"
                  >
                    {t.presetGrantAll}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {ACCOUNTANT_PERMISSION_KEYS.map((permKey) => (
                  <label
                    key={permKey}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={newPermissions[permKey]}
                      onChange={() =>
                        setNewPermissions((prev) => ({
                          ...prev,
                          [permKey]: !prev[permKey],
                        }))
                      }
                      className="w-4 h-4 accent-sky-700 rounded cursor-pointer"
                    />
                    <span>{t.permissions[permKey].label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </form>
      {/* 2. ACCOUNTANT MANAGEMENT (Role under Name, Password in own column) */}
      <div className="rounded-2xl bg-emerald-50/70 border-2 border-emerald-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200/80 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              {t.mgmtTitle}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">{t.mgmtSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-xs font-semibold text-slate-900"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-xs font-bold text-slate-900"
            >
              <option value="all">{t.allRoles}</option>
              {distinctRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value === "active" || e.target.value === "inactive"
                    ? e.target.value
                    : "all"
                )
              }
              className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-xs font-bold text-slate-900"
            >
              <option value="all">{t.allStatuses}</option>
              <option value="active">{t.activeOnly}</option>
              <option value="inactive">{t.inactiveOnly}</option>
            </select>
          </div>
        </div>
        {filteredAccountants.length === 0 ? (
          <p className="text-xs text-slate-500 italic">{t.noAccountantsMatch}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-emerald-200 bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-emerald-100/80 text-slate-900 font-black uppercase">
                <tr>
                  <th className="px-3 py-2.5">{t.colAccountant}</th>
                  <th className="px-3 py-2.5">{t.colPhone}</th>
                  <th className="px-3 py-2.5">{t.colLogin}</th>
                  <th className="px-3 py-2.5">{t.colPassword}</th>
                  <th className="px-3 py-2.5">{t.colStatus}</th>
                  <th className="px-3 py-2.5 text-right">{t.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredAccountants.map((acc) => {
                  const isEditing =
                    editingMemberId === acc.id && Boolean(editDraft);
                  const isSelected = selectedAccountantId === acc.id;
                  const rowPassVisible = Boolean(visibleRowPasswords[acc.id]);
                  return (
                    <tr
                      key={acc.id}
                      onClick={() => {
                        if (isEditingRoleAndPerms) {
                          setIsEditingRoleAndPerms(false);
                          setShowPermPassword(false);
                        }
                        setSelectedAccountantId(acc.id);
                      }}
                      className={`cursor-pointer transition ${
                        isSelected ? "bg-emerald-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <td
                        className="px-3 py-2.5 align-top"
                        onClick={(e) => isEditing && e.stopPropagation()}
                      >
                        {isEditing && editDraft ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editDraft.fullName}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  fullName: e.target.value,
                                })
                              }
                              className="w-full px-2.5 py-1 rounded bg-white border border-emerald-400 text-xs font-bold"
                            />
                            <input
                              type="text"
                              list="accountant-role-presets"
                              value={editDraft.roleTitle}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  roleTitle: e.target.value,
                                })
                              }
                              className="w-full px-2.5 py-1 rounded bg-white border border-sky-300 text-[11px] font-bold"
                            />
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="font-black text-slate-900">
                              {acc.fullName}
                            </div>
                            <span className="inline-flex px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-950 font-bold text-[10px]">
                              {acc.roleTitle || t.defaultRole}
                            </span>
                          </div>
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 font-mono text-slate-800 align-top"
                        onClick={(e) => isEditing && e.stopPropagation()}
                      >
                        {isEditing && editDraft ? (
                          <input
                            type="text"
                            value={editDraft.phone}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                phone: e.target.value,
                              })
                            }
                            className="w-32 px-2 py-1 rounded bg-white border border-slate-300 text-xs"
                          />
                        ) : (
                          acc.phone || "—"
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 font-semibold text-slate-800 align-top"
                        onClick={(e) => isEditing && e.stopPropagation()}
                      >
                        {isEditing && editDraft ? (
                          <input
                            type="text"
                            value={editDraft.emailOrUsername}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                emailOrUsername: e.target.value,
                              })
                            }
                            className="w-40 px-2 py-1 rounded bg-white border border-slate-300 text-xs"
                          />
                        ) : (
                          acc.emailOrUsername
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">
                            {rowPassVisible
                              ? acc.accountantPassword || "—"
                              : acc.accountantPassword
                              ? "•".repeat(
                                  Math.min(acc.accountantPassword.length, 8)
                                )
                              : "—"}
                          </span>
                          {acc.accountantPassword ? (
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleRowPasswords((prev) => ({
                                  ...prev,
                                  [acc.id]: !prev[acc.id],
                                }))
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                            >
                              {rowPassVisible ? t.hideBtn : t.showBtn}
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                            acc.status === "active"
                              ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                              : "bg-amber-100 text-amber-900 border border-amber-300"
                          }`}
                        >
                          {acc.status === "active"
                            ? t.statusActive
                            : t.statusInactive}
                        </span>
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap space-x-1 align-top"
                        onClick={(e) => isEditing && e.stopPropagation()}
                      >
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveMemberEdit(acc.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              {t.saveBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemberId(null);
                                setEditDraft(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-bold text-[11px] cursor-pointer"
                            >
                              {t.cancelBtn}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditMember(acc)}
                              className="px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 font-bold text-[11px] cursor-pointer"
                            >
                              {t.editInfoBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(acc)}
                              className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-[11px] cursor-pointer"
                            >
                              {acc.status === "active"
                                ? t.deactivateBtn
                                : t.activateBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(acc);
                                setResetTempPassword(acc.accountantPassword || "");
                                setShowResetPassword(false);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-950 font-bold text-[11px] cursor-pointer"
                            >
                              {t.changePasswordBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRemoveTarget(acc)}
                              className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[11px] cursor-pointer"
                            >
                              {t.removeAccessBtn}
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
      {/* 3. ROLE, 6 PERMISSIONS & ACCOUNTANT PASSWORD */}
      <div className="rounded-2xl bg-indigo-50/70 border-2 border-indigo-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-200/80 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                {t.permTitle}
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  isEditingRoleAndPerms
                    ? "bg-amber-100 border border-amber-300 text-amber-950"
                    : "bg-indigo-100 border border-indigo-300 text-indigo-950"
                }`}
              >
                {isEditingRoleAndPerms ? t.unlockedBadge : t.lockedBadge}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {t.permSub} · {t.myTxAlwaysOnNote}
            </p>
          </div>
          {activeAccountant && (
            <div className="flex flex-wrap items-center gap-2">
              {!isEditingRoleAndPerms ? (
                <button
                  type="button"
                  onClick={() => beginEditRoleAndPerms(activeAccountant)}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black cursor-pointer"
                >
                  {t.editRolePermsBtn}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={cancelEditRoleAndPerms}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-black cursor-pointer"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="button"
                    onClick={saveRoleAndPerms}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                  >
                    {t.saveRolePermsBtn}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {!activeAccountant ? (
          <p className="text-xs text-slate-500 italic">
            {t.noAccountantForPerms}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className={labelClass}>{t.selectedAccountantLabel}</label>
                <select
                  value={activeAccountant.id}
                  disabled={isEditingRoleAndPerms}
                  onChange={(e) => setSelectedAccountantId(e.target.value)}
                  className={inputClass}
                >
                  {enrichedAccountants.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t.roleTitleLabel}</label>
                {isEditingRoleAndPerms ? (
                  <input
                    type="text"
                    list="accountant-role-presets"
                    value={permDraftRoleTitle}
                    onChange={(e) => setPermDraftRoleTitle(e.target.value)}
                    className={inputClass}
                  />
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-white/80 border border-indigo-200 text-xs sm:text-sm font-bold text-slate-900">
                    {displayedRoleTitle}
                  </div>
                )}
              </div>
              <div>
                <label className={labelClass}>{t.accPassRoleOnlyLabel}</label>
                {isEditingRoleAndPerms ? (
                  <div className="relative flex items-center">
                    <input
                      type={showPermPassword ? "text" : "password"}
                      value={permDraftPassword}
                      onChange={(e) => setPermDraftPassword(e.target.value)}
                      placeholder={t.accPassPlaceholder}
                      className={`${inputClass} pr-16`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPermPassword((prev) => !prev)}
                      className="absolute right-2.5 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-800 cursor-pointer"
                    >
                      {showPermPassword ? t.hideBtn : t.showBtn}
                    </button>
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-white/80 border border-indigo-200 text-xs sm:text-sm font-mono font-bold text-slate-900 flex items-center justify-between">
                    <span>
                      {showPermPassword
                        ? displayedPassword || "—"
                        : displayedPassword
                        ? "•".repeat(Math.min(displayedPassword.length, 10))
                        : "—"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPermPassword((prev) => !prev)}
                      className="ml-2 px-2 py-0.5 rounded bg-indigo-100 hover:bg-indigo-200 text-[11px] font-sans font-bold text-indigo-950 cursor-pointer"
                    >
                      {showPermPassword ? t.hideBtn : t.showBtn}
                    </button>
                  </div>
                )}
              </div>
            </div>
            {isEditingRoleAndPerms && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 mr-1">
                  {t.rolePresetsLabel}
                </span>
                {t.rolePresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPermDraftRoleTitle(preset)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-950 text-[11px] font-bold cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 ml-3 mr-1">
                  {t.permPresetsLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setPermDraftPermissions(defaultPermissions())}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-950 text-[11px] font-bold cursor-pointer"
                >
                  {t.presetFeesIncome}
                </button>
                <button
                  type="button"
                  onClick={() => setPermDraftPermissions(fullPermissions())}
                  className="px-2.5 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 border border-indigo-300 text-indigo-950 text-[11px] font-bold cursor-pointer"
                >
                  {t.fullAccessBtn}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {ACCOUNTANT_PERMISSION_KEYS.map((permKey) => {
                const enabled = displayedPermissions[permKey];
                return (
                  <label
                    key={permKey}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border transition ${
                      isEditingRoleAndPerms ? "cursor-pointer" : "cursor-default"
                    } ${
                      enabled
                        ? "bg-white border-indigo-400 shadow-xs"
                        : "bg-white/70 border-slate-200 opacity-80"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={!isEditingRoleAndPerms}
                      onChange={() => {
                        if (!isEditingRoleAndPerms) return;
                        setPermDraftPermissions((prev) => ({
                          ...prev,
                          [permKey]: !prev[permKey],
                        }));
                      }}
                      className="mt-0.5 w-4 h-4 accent-indigo-700 rounded shrink-0"
                    />
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        {t.permissions[permKey].label}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {t.permissions[permKey].desc}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
