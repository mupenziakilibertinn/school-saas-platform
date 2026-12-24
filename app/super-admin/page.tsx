"use client";
import React, { useState, useEffect, useMemo } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  scanAndRestoreSchoolsFromStorage,
  recordDeletedSchoolKeys,
  getDeletedSchoolKeySet,
} from "@/lib/schoolKeys";

interface SchoolTenant {
  id: string;
  schoolName: string;
  tenantCode: string;
  aliases?: string[];
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  licenseStatus: "Trial" | "Paid" | "Frozen";
}

interface SuperAdminAuthConfig {
  email: string;
  password: string;
  updatedAt: string;
}

type SectionTab = "welcome" | "list" | "register" | "settings";
type ConfirmActionType =
  | "delete_school"
  | "toggle_freeze"
  | "toggle_license"
  | "save_school"
  | "save_settings";

interface PendingActionState {
  type: ConfirmActionType;
  title: string;
  dangerLevel: "high" | "medium" | "normal";
  targetLabel: string;
  requiredTypedPhrase?: string;
  checks: string[];
  school?: SchoolTenant;
}

interface QuickAlertState {
  action: "lock_session" | "restore_schools";
  title: string;
  message: string;
}

const SUPER_ADMIN_AUTH_KEY = "super_admin_auth_config";
const SUPER_ADMIN_SESSION_KEY = "super_admin_authenticated_session";
const SUPER_ADMIN_CUSTOM_PATH_KEY = "super_admin_custom_path";
const SUPER_ADMIN_AVATAR_KEY = "super_admin_profile_avatar";
const SUPER_ADMIN_AVATAR_RAW_KEY = "super_admin_profile_avatar_raw";
const SUPER_ADMIN_DISPLAY_NAME = "MUPENZI Akili Bertin";
const PRODUCTION_APP_ORIGIN = "https://school-saas-platform-alpha.vercel.app";

function getAppOrigin(originUrl?: string): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;
  if (PRODUCTION_APP_ORIGIN) return PRODUCTION_APP_ORIGIN;
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return originUrl || "http://localhost:3000";
}

function getSchoolPortalUrl(
  slug: string,
  suffix: "login" | "owner",
  originUrl?: string
): string {
  return `${getAppOrigin(originUrl)}/${slug}/${suffix}`;
}

function toNameSlug(name: string): string {
  const cleaned = String(name || "school")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "school";
}

function cleanCompact(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function normalizeLicenseStatus(status: unknown): "Trial" | "Paid" | "Frozen" {
  return status === "Trial" || status === "Paid" || status === "Frozen"
    ? status
    : "Trial";
}

function normalizeSchoolRecord(s: any, index = 0): SchoolTenant {
  const activeSlug = String(
    s?.tenantCode || s?.slug || toNameSlug(s?.schoolName || "school")
  ).trim();
  return {
    id: String(s?.id || activeSlug || `school_${index + 1}`),
    schoolName: String(s?.schoolName || "Unnamed School").trim(),
    tenantCode: activeSlug,
    aliases: [activeSlug],
    ownerEmail: String(s?.ownerEmail || "").trim(),
    ownerPhone: String(s?.ownerPhone || "").trim(),
    ownerPassword: String(s?.ownerPassword || ""),
    licenseStatus: normalizeLicenseStatus(s?.licenseStatus),
  };
}

function buildUniqueSchoolSlug(
  schoolName: string,
  existingSchools: SchoolTenant[],
  editingId: string | null
): string {
  const baseSlug = toNameSlug(schoolName);
  const usedSlugs = new Set(
    existingSchools
      .filter((s) => s.id !== editingId)
      .flatMap((s) => [
        toNameSlug(s.tenantCode || s.schoolName),
        ...(Array.isArray(s.aliases)
          ? s.aliases.map((a) => toNameSlug(a))
          : []),
      ])
      .filter(Boolean)
  );
  if (!usedSlugs.has(baseSlug)) {
    return baseSlug;
  }
  let index = 1;
  while (true) {
    const suffix = String(index).padStart(2, "0");
    const candidate = `${baseSlug}-${suffix}`;
    if (!usedSlugs.has(candidate)) {
      return candidate;
    }
    index += 1;
  }
}

function migrateSchoolStorageKeys(oldSlug: string, newSlug: string): void {
  if (typeof window === "undefined") return;
  const cleanOld = String(oldSlug || "").trim();
  const cleanNew = String(newSlug || "").trim();
  if (!cleanOld || !cleanNew || cleanOld === cleanNew) return;
  const oldSuffix = `_${cleanOld}`;
  const newSuffix = `_${cleanNew}`;
  const entriesToCopy: Array<[string, string]> = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (key.endsWith(oldSuffix)) {
      const prefix = key.slice(0, -oldSuffix.length);
      const targetKey = `${prefix}${newSuffix}`;
      const val = localStorage.getItem(key);
      if (val !== null && localStorage.getItem(targetKey) === null) {
        entriesToCopy.push([targetKey, val]);
      }
    }
  }
  for (const [targetKey, val] of entriesToCopy) {
    localStorage.setItem(targetKey, val);
  }
}

function beautifyAndBrightenImage(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !dataUrl) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      let width = img.width || 400;
      let height = img.height || 400;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.filter = "brightness(1.14) contrast(1.08) saturate(1.16)";
      ctx.drawImage(img, 0, 0, width, height);
      ctx.filter = "none";
      const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.28,
        width * 0.05,
        width * 0.5,
        height * 0.4,
        width * 0.72
      );
      glow.addColorStop(0, "rgba(255, 250, 225, 0.16)");
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export default function SuperAdminDashboard() {
  const [mounted, setMounted] = useState(false);
  const [authConfig, setAuthConfig] = useState<SuperAdminAuthConfig | null>(
    null
  );
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [setupEmail, setSetupEmail] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [confirmSetupPassword, setConfirmSetupPassword] = useState("");
  const [setupError, setSetupError] = useState("");
  const [activeTab, setActiveTab] = useState<SectionTab>("welcome");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [schools, setSchools] = useState<SchoolTenant[]>([]);
  const [lastSavedSchool, setLastSavedSchool] = useState<SchoolTenant | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [settingsEmail, setSettingsEmail] = useState("");
  const [settingsPassword, setSettingsPassword] = useState("");
  const [showSettingsPassword, setShowSettingsPassword] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState("");
  const [portalAccessKey, setPortalAccessKey] = useState("master-access");
  const [originUrl, setOriginUrl] = useState("");
  const [pathnameUrl, setPathnameUrl] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [licenseStatus, setLicenseStatus] = useState<"Trial" | "Paid">("Trial");
  const [formNotice, setFormNotice] = useState("");
  const [quickAlert, setQuickAlert] = useState<QuickAlertState | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingActionState | null>(
    null
  );
  const [checkedItems, setCheckedItems] = useState<boolean[]>([]);
  const [typedConfirmInput, setTypedConfirmInput] = useState("");
  const [confirmStepNumber, setConfirmStepNumber] = useState<1 | 2>(1);

  useEffect(() => {
    setMounted(true);
    if (typeof window === "undefined") return;
    setOriginUrl(window.location.origin);
    setPathnameUrl(window.location.pathname || "/super-admin");
    const savedKey = localStorage.getItem(SUPER_ADMIN_CUSTOM_PATH_KEY);
    if (savedKey) {
      setPortalAccessKey(savedKey);
    }
    const savedAvatar = localStorage.getItem(SUPER_ADMIN_AVATAR_KEY);
    if (savedAvatar) {
      setProfileAvatarUrl(savedAvatar);
    }
    let parsedAuth: SuperAdminAuthConfig | null = null;
    try {
      const rawAuth = localStorage.getItem(SUPER_ADMIN_AUTH_KEY);
      if (rawAuth) {
        const candidate = JSON.parse(rawAuth);
        if (candidate?.email && candidate?.password) {
          parsedAuth = {
            email: String(candidate.email),
            password: String(candidate.password),
            updatedAt: String(candidate.updatedAt || new Date().toISOString()),
          };
        }
      }
    } catch {
      parsedAuth = null;
    }
    setAuthConfig(parsedAuth);
    if (parsedAuth) {
      setSettingsEmail(parsedAuth.email);
      setSettingsPassword(parsedAuth.password);
    }
    const sessionActive =
      sessionStorage.getItem(SUPER_ADMIN_SESSION_KEY) === "true";
    if (!parsedAuth) {
      setIsAuthenticated(true);
      setNeedsInitialSetup(true);
      setActiveTab("welcome");
      sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, "true");
    } else if (sessionActive) {
      setIsAuthenticated(true);
      setNeedsInitialSetup(false);
      setActiveTab("welcome");
    }
    getDoc(doc(db, "config", "superAdmin"))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data?.email) {
            const loadedCfg: SuperAdminAuthConfig = {
              email: String(data.email),
              password: String(data.password || parsedAuth?.password || ""),
              updatedAt: String(data.updatedAt || new Date().toISOString()),
            };
            setAuthConfig(loadedCfg);
            setSettingsEmail(loadedCfg.email);
            if (loadedCfg.password) setSettingsPassword(loadedCfg.password);
            localStorage.setItem(
              SUPER_ADMIN_AUTH_KEY,
              JSON.stringify(loadedCfg)
            );
          }
          if (typeof data?.portalAccessKey === "string" && data.portalAccessKey) {
            setPortalAccessKey(data.portalAccessKey);
            localStorage.setItem(
              SUPER_ADMIN_CUSTOM_PATH_KEY,
              data.portalAccessKey
            );
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setIsAuthenticated(true);
        if (typeof window !== "undefined") {
          sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, "true");
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!mounted || typeof window === "undefined") return;
    const deletedSet = getDeletedSchoolKeySet();
    let localInitial: SchoolTenant[] = [];
    const saved = localStorage.getItem("super_admin_schools");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        localInitial = (Array.isArray(parsed) ? parsed : [])
          .filter((s: any) => {
            const keys = [
              s?.id,
              s?.tenantCode,
              s?.slug,
              ...(Array.isArray(s?.aliases) ? s.aliases : []),
            ];
            return !keys.some((k) => deletedSet.has(cleanCompact(k)));
          })
          .map((s: any, idx: number) => normalizeSchoolRecord(s, idx));
      } catch {
        localInitial = [];
      }
    } else {
      localInitial = [
        {
          id: "1",
          schoolName: "New Generation School",
          tenantCode: "new-generation-school",
          aliases: ["new-generation-school"],
          ownerEmail: "mupenzakilibertin@gmail.com",
          ownerPhone: "+250785379994",
          ownerPassword: "MasterPassword123!",
          licenseStatus: "Paid",
        },
      ];
      localStorage.setItem("super_admin_schools", JSON.stringify(localInitial));
    }
    setSchools(localInitial);
    const schoolsCol = collection(db, "schools");
    const unsubscribe = onSnapshot(
      schoolsCol,
      (snapshot) => {
        if (snapshot.empty) {
          if (localInitial.length > 0) {
            const batch = writeBatch(db);
            for (const school of localInitial) {
              const docId = school.tenantCode || school.id;
              batch.set(doc(db, "schools", docId), {
                ...school,
                id: docId,
                updatedAt: new Date().toISOString(),
              });
            }
            batch.commit().catch(() => {});
          }
          return;
        }
        const currentDeletedSet = getDeletedSchoolKeySet();
        const remoteSchools: SchoolTenant[] = snapshot.docs
          .map((d, idx) => normalizeSchoolRecord({ id: d.id, ...d.data() }, idx))
          .filter((s) => {
            const keys = [
              s.id,
              s.tenantCode,
              ...(Array.isArray(s.aliases) ? s.aliases : []),
            ];
            return !keys.some((k) => currentDeletedSet.has(cleanCompact(k)));
          });
        setSchools(remoteSchools);
        localStorage.setItem(
          "super_admin_schools",
          JSON.stringify(remoteSchools)
        );
      },
      () => {}
    );
    return () => unsubscribe();
  }, [mounted]);

  const generatedPortalLink = useMemo(() => {
    const base = `${getAppOrigin(originUrl)}${pathnameUrl || "/super-admin"}`;
    const cleanKey = portalAccessKey.trim();
    if (!cleanKey) return base;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}portal=${encodeURIComponent(cleanKey)}`;
  }, [originUrl, pathnameUrl, portalAccessKey]);

  const handleProfilePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const original = typeof reader.result === "string" ? reader.result : "";
      if (!original) return;
      if (typeof window !== "undefined") {
        localStorage.setItem(SUPER_ADMIN_AVATAR_RAW_KEY, original);
      }
      const polished = await beautifyAndBrightenImage(original);
      setProfileAvatarUrl(polished);
      if (typeof window !== "undefined") {
        localStorage.setItem(SUPER_ADMIN_AVATAR_KEY, polished);
      }
    };
    reader.readAsDataURL(file);
  };

  const openConfirmationModal = (action: PendingActionState) => {
    setPendingAction(action);
    setCheckedItems(action.checks.map(() => false));
    setTypedConfirmInput("");
    setConfirmStepNumber(1);
  };

  const closeConfirmationModal = () => {
    setPendingAction(null);
    setCheckedItems([]);
    setTypedConfirmInput("");
    setConfirmStepNumber(1);
  };

  const allCheckboxChecksPassed = useMemo(() => {
    if (!pendingAction) return false;
    return (
      pendingAction.checks.length > 0 &&
      checkedItems.length === pendingAction.checks.length &&
      checkedItems.every(Boolean)
    );
  }, [pendingAction, checkedItems]);

  const typedPhraseMatches = useMemo(() => {
    if (!pendingAction?.requiredTypedPhrase) return true;
    return (
      typedConfirmInput.trim().toLowerCase() ===
      pendingAction.requiredTypedPhrase.trim().toLowerCase()
    );
  }, [pendingAction, typedConfirmInput]);

  const totalConfirmationChecksCount = useMemo(() => {
    if (!pendingAction) return 0;
    return (
      pendingAction.checks.length +
      (pendingAction.requiredTypedPhrase ? 1 : 0) +
      (pendingAction.dangerLevel !== "normal" ? 1 : 0)
    );
  }, [pendingAction]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    if (!authConfig) {
      setIsAuthenticated(true);
      setNeedsInitialSetup(true);
      setActiveTab("welcome");
      if (typeof window !== "undefined") {
        sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, "true");
      }
      if (loginEmail.trim()) {
        setSetupEmail(loginEmail.trim());
      }
      return;
    }
    const emailTrimmed = loginEmail.trim();
    const emailMatches =
      emailTrimmed.toLowerCase() === authConfig.email.trim().toLowerCase();
    const passwordMatches = loginPassword === authConfig.password;
    setIsSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, emailTrimmed, loginPassword);
      setIsAuthenticated(true);
      setNeedsInitialSetup(false);
      setActiveTab("welcome");
      if (typeof window !== "undefined") {
        sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, "true");
      }
      setLoginPassword("");
    } catch {
      if (emailMatches && passwordMatches) {
        setIsAuthenticated(true);
        setNeedsInitialSetup(false);
        setActiveTab("welcome");
        if (typeof window !== "undefined") {
          sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, "true");
        }
        setLoginPassword("");
      } else {
        setAuthError("Invalid Super Admin email or password.");
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSaveInitialCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError("");
    const cleanEmail = setupEmail.trim();
    if (!cleanEmail || !setupPassword.trim()) {
      setSetupError("Please enter both an email and a password to save.");
      return;
    }
    if (setupPassword.length < 4) {
      setSetupError("Please choose a password with at least 4 characters.");
      return;
    }
    if (setupPassword !== confirmSetupPassword) {
      setSetupError("Passwords do not match.");
      return;
    }
    const nextConfig: SuperAdminAuthConfig = {
      email: cleanEmail,
      password: setupPassword,
      updatedAt: new Date().toISOString(),
    };
    try {
      if (setupPassword.length >= 6) {
        await createUserWithEmailAndPassword(auth, cleanEmail, setupPassword);
      }
    } catch {}
    try {
      await setDoc(
        doc(db, "config", "superAdmin"),
        {
          email: cleanEmail,
          updatedAt: nextConfig.updatedAt,
          role: "super_admin",
        },
        { merge: true }
      );
    } catch {}
    setAuthConfig(nextConfig);
    setSettingsEmail(cleanEmail);
    setSettingsPassword(setupPassword);
    setNeedsInitialSetup(false);
    setActiveTab("welcome");
    setConfirmSetupPassword("");
    if (typeof window !== "undefined") {
      localStorage.setItem(SUPER_ADMIN_AUTH_KEY, JSON.stringify(nextConfig));
    }
  };

  const executeQuickAlert = async () => {
    if (!quickAlert) return;
    if (quickAlert.action === "restore_schools") {
      const result = scanAndRestoreSchoolsFromStorage();
      const currentById = new Map(schools.map((s) => [s.id, s]));
      const normalized: SchoolTenant[] = (result.updatedTenants || []).map(
        (s: any, idx: number) => {
          const existing = currentById.get(s.id);
          const activeSlug = String(
            existing?.tenantCode ||
              s.tenantCode ||
              toNameSlug(s.schoolName || "school")
          ).trim();
          return {
            ...normalizeSchoolRecord(s, idx),
            id: existing?.id || activeSlug,
            tenantCode: activeSlug,
            aliases: [activeSlug],
            ownerEmail: existing?.ownerEmail ?? s.ownerEmail ?? "",
            ownerPhone: existing?.ownerPhone ?? s.ownerPhone ?? "",
            ownerPassword: existing?.ownerPassword ?? s.ownerPassword ?? "",
            licenseStatus: normalizeLicenseStatus(
              existing?.licenseStatus ?? s.licenseStatus
            ),
          };
        }
      );
      setSchools(normalized);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          "super_admin_schools",
          JSON.stringify(normalized)
        );
      }
      try {
        const batch = writeBatch(db);
        for (const school of normalized) {
          const docId = school.tenantCode || school.id;
          batch.set(
            doc(db, "schools", docId),
            { ...school, id: docId, updatedAt: new Date().toISOString() },
            { merge: true }
          );
        }
        await batch.commit();
      } catch {}
    }
    if (quickAlert.action === "lock_session") {
      try {
        await signOut(auth);
      } catch {}
      if (typeof window !== "undefined") {
        sessionStorage.removeItem(SUPER_ADMIN_SESSION_KEY);
      }
      setIsAuthenticated(false);
      setLoginPassword("");
      setAuthError("");
      setSidebarOpen(false);
    }
    setQuickAlert(null);
  };

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    if (pendingAction.type === "delete_school" && pendingAction.school) {
      const target = pendingAction.school;
      const keysToBlock = [
        target.id,
        target.tenantCode,
        ...(Array.isArray(target.aliases) ? target.aliases : []),
      ].filter(Boolean);
      recordDeletedSchoolKeys(keysToBlock);
      if (typeof window !== "undefined") {
        const blockedCompacts = new Set(keysToBlock.map((k) => cleanCompact(k)));
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const fullKey = localStorage.key(i);
          if (
            !fullKey ||
            fullKey === "super_admin_schools" ||
            fullKey === "super_admin_deleted_school_keys" ||
            fullKey === SUPER_ADMIN_AUTH_KEY ||
            fullKey === SUPER_ADMIN_CUSTOM_PATH_KEY ||
            fullKey === SUPER_ADMIN_AVATAR_KEY ||
            fullKey === SUPER_ADMIN_AVATAR_RAW_KEY
          ) {
            continue;
          }
          const suffixPart = cleanCompact(fullKey.split("_").pop() || "");
          if (suffixPart && blockedCompacts.has(suffixPart)) {
            keysToRemove.push(fullKey);
          }
        }
        for (const k of keysToRemove) {
          localStorage.removeItem(k);
        }
      }
      const updated = schools.filter((s) => s.id !== target.id);
      setSchools(updated);
      if (lastSavedSchool?.id === target.id) {
        setLastSavedSchool(null);
      }
      if (typeof window !== "undefined") {
        localStorage.setItem("super_admin_schools", JSON.stringify(updated));
      }
      try {
        const docId = target.tenantCode || target.id;
        await deleteDoc(doc(db, "schools", docId));
        if (target.id && target.id !== docId) {
          await deleteDoc(doc(db, "schools", target.id));
        }
        await setDoc(
          doc(db, "config", "deletedSchoolSlugs"),
          {
            deletedSlugs: Array.from(getDeletedSchoolKeySet()),
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {}
    }

    if (pendingAction.type === "toggle_freeze" && pendingAction.school) {
      const targetId = pendingAction.school.id;
      let changedSchool: SchoolTenant | null = null;
      const updated: SchoolTenant[] = schools.map((s) => {
        if (s.id === targetId) {
          const nextStatus: "Trial" | "Paid" | "Frozen" =
            s.licenseStatus === "Frozen" ? "Paid" : "Frozen";
          changedSchool = { ...s, licenseStatus: nextStatus };
          return changedSchool;
        }
        return s;
      });
      setSchools(updated);
      if (typeof window !== "undefined") {
        localStorage.setItem("super_admin_schools", JSON.stringify(updated));
      }
      if (changedSchool) {
        const docId =
          (changedSchool as SchoolTenant).tenantCode ||
          (changedSchool as SchoolTenant).id;
        setDoc(
          doc(db, "schools", docId),
          {
            licenseStatus: (changedSchool as SchoolTenant).licenseStatus,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ).catch(() => {});
      }
    }

    if (pendingAction.type === "toggle_license" && pendingAction.school) {
      const targetId = pendingAction.school.id;
      let changedSchool: SchoolTenant | null = null;
      const updated: SchoolTenant[] = schools.map((s) => {
        if (s.id === targetId) {
          const nextStatus: "Trial" | "Paid" | "Frozen" =
            s.licenseStatus === "Trial" ? "Paid" : "Trial";
          changedSchool = { ...s, licenseStatus: nextStatus };
          return changedSchool;
        }
        return s;
      });
      setSchools(updated);
      if (typeof window !== "undefined") {
        localStorage.setItem("super_admin_schools", JSON.stringify(updated));
      }
      if (changedSchool) {
        const docId =
          (changedSchool as SchoolTenant).tenantCode ||
          (changedSchool as SchoolTenant).id;
        setDoc(
          doc(db, "schools", docId),
          {
            licenseStatus: (changedSchool as SchoolTenant).licenseStatus,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ).catch(() => {});
      }
    }

    if (pendingAction.type === "save_school") {
      const trimmedName = schoolName.trim();
      const trimmedEmail = ownerEmail.trim();
      const trimmedPhone = ownerPhone.trim();
      const generatedSlug = buildUniqueSchoolSlug(
        trimmedName,
        schools,
        editingId
      );
      const loginUrl = getSchoolPortalUrl(generatedSlug, "login", originUrl);
      const ownerUrl = getSchoolPortalUrl(generatedSlug, "owner", originUrl);

      if (editingId) {
        const targetBeforeEdit = schools.find((s) => s.id === editingId);
        if (targetBeforeEdit?.tenantCode) {
          migrateSchoolStorageKeys(targetBeforeEdit.tenantCode, generatedSlug);
        }
        if (typeof window !== "undefined") {
          localStorage.setItem(`school_name_${generatedSlug}`, trimmedName);
          localStorage.setItem(`school_email_${generatedSlug}`, trimmedEmail);
          localStorage.setItem(`school_phone_${generatedSlug}`, trimmedPhone);
        }
        const updatedTenant: SchoolTenant = {
          id: generatedSlug,
          schoolName: trimmedName,
          tenantCode: generatedSlug,
          aliases: [generatedSlug],
          ownerEmail: trimmedEmail,
          ownerPhone: trimmedPhone,
          ownerPassword,
          licenseStatus: normalizeLicenseStatus(licenseStatus),
        };
        const updated: SchoolTenant[] = schools.map((s) =>
          s.id === editingId ? updatedTenant : s
        );
        setSchools(updated);
        setLastSavedSchool(updatedTenant);
        if (typeof window !== "undefined") {
          localStorage.setItem("super_admin_schools", JSON.stringify(updated));
        }
        try {
          if (
            targetBeforeEdit?.tenantCode &&
            targetBeforeEdit.tenantCode !== generatedSlug
          ) {
            await deleteDoc(doc(db, "schools", targetBeforeEdit.tenantCode));
          }
          await setDoc(
            doc(db, "schools", generatedSlug),
            {
              ...updatedTenant,
              loginUrl,
              ownerUrl,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch {}
        setEditingId(null);
      } else {
        const newTenant: SchoolTenant = {
          id: generatedSlug,
          schoolName: trimmedName,
          tenantCode: generatedSlug,
          aliases: [generatedSlug],
          ownerEmail: trimmedEmail,
          ownerPhone: trimmedPhone,
          ownerPassword,
          licenseStatus,
        };
        if (typeof window !== "undefined") {
          localStorage.setItem(`school_name_${generatedSlug}`, trimmedName);
          localStorage.setItem(`school_email_${generatedSlug}`, trimmedEmail);
          localStorage.setItem(`school_phone_${generatedSlug}`, trimmedPhone);
        }
        const updated = [...schools, newTenant];
        setSchools(updated);
        setLastSavedSchool(newTenant);
        if (typeof window !== "undefined") {
          localStorage.setItem("super_admin_schools", JSON.stringify(updated));
        }
        try {
          await setDoc(
            doc(db, "schools", generatedSlug),
            {
              ...newTenant,
              loginUrl,
              ownerUrl,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch {}
      }
      setSchoolName("");
      setOwnerEmail("");
      setOwnerPhone("");
      setOwnerPassword("");
      setLicenseStatus("Trial");
      setActiveTab("list");
    }

    if (pendingAction.type === "save_settings") {
      const cleanEmail = settingsEmail.trim();
      const cleanKey = portalAccessKey.trim() || "master-access";
      const nextConfig: SuperAdminAuthConfig = {
        email: cleanEmail,
        password: settingsPassword,
        updatedAt: new Date().toISOString(),
      };
      setAuthConfig(nextConfig);
      if (typeof window !== "undefined") {
        localStorage.setItem(SUPER_ADMIN_AUTH_KEY, JSON.stringify(nextConfig));
        localStorage.setItem(SUPER_ADMIN_CUSTOM_PATH_KEY, cleanKey);
      }
      try {
        await setDoc(
          doc(db, "config", "superAdmin"),
          {
            email: cleanEmail,
            portalAccessKey: cleanKey,
            updatedAt: nextConfig.updatedAt,
            role: "super_admin",
          },
          { merge: true }
        );
      } catch {}
      setSettingsNotice(
        "Super Admin credentials and deployment link updated successfully."
      );
    }
    closeConfirmationModal();
  };

  const requestDeleteSchool = (school: SchoolTenant) => {
    openConfirmationModal({
      type: "delete_school",
      title: "Permanent School Deletion Warning",
      dangerLevel: "high",
      targetLabel: `${school.schoolName} (${getSchoolPortalUrl(
        school.tenantCode,
        "login",
        originUrl
      )})`,
      requiredTypedPhrase: school.tenantCode,
      school,
      checks: [
        `Check 1: I want to permanently delete "${school.schoolName}".`,
        "Check 2: I understand all stored school records and owner credentials will be erased.",
        "Check 3: I understand this school slug will be recorded as deleted and blocked from auto-restore.",
      ],
    });
  };

  const requestToggleFreeze = (school: SchoolTenant) => {
    const nextState = school.licenseStatus === "Frozen" ? "Unfreeze" : "Freeze";
    openConfirmationModal({
      type: "toggle_freeze",
      title: `Confirm ${nextState} Action`,
      dangerLevel: "medium",
      targetLabel: school.schoolName,
      requiredTypedPhrase: nextState.toUpperCase(),
      school,
      checks: [
        `Check 1: I verified the target school is "${school.schoolName}".`,
        `Check 2: I want to change status from "${school.licenseStatus}" to "${
          school.licenseStatus === "Frozen" ? "Paid" : "Frozen"
        }".`,
        "Check 3: I understand how this status affects school portal access.",
      ],
    });
  };

  const requestToggleLicense = (school: SchoolTenant) => {
    const nextTier = school.licenseStatus === "Paid" ? "Trial" : "Paid";
    openConfirmationModal({
      type: "toggle_license",
      title: `Switch License to ${nextTier}`,
      dangerLevel: "normal",
      targetLabel: school.schoolName,
      requiredTypedPhrase: nextTier.toUpperCase(),
      school,
      checks: [
        `Check 1: I confirmed the school "${school.schoolName}".`,
        `Check 2: I want to update the license tier to "${nextTier}".`,
        "Check 3: I verified billing/approval details before changing the license.",
      ],
    });
  };

  const handleSubmitSchoolForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotice("");
    const trimmedName = schoolName.trim();
    const trimmedEmail = ownerEmail.trim();
    const trimmedPhone = ownerPhone.trim();
    if (!trimmedName || !trimmedEmail || !trimmedPhone || !ownerPassword) {
      setFormNotice(
        "Please fill in School Name, Owner Email, Phone, and Password."
      );
      return;
    }
    const slugPreview = buildUniqueSchoolSlug(trimmedName, schools, editingId);
    const previewLoginUrl = getSchoolPortalUrl(slugPreview, "login", originUrl);
    openConfirmationModal({
      type: "save_school",
      title: editingId
        ? "Confirm School Tenant Update"
        : "Confirm New School Registration",
      dangerLevel: "normal",
      targetLabel: `${trimmedName} (${previewLoginUrl})`,
      requiredTypedPhrase: "CONFIRM",
      checks: [
        `Check 1: School name "${trimmedName}" and link "${previewLoginUrl}" are accurate.`,
        `Check 2: Owner email "${trimmedEmail}" and phone "${trimmedPhone}" are verified.`,
        `Check 3: License status "${licenseStatus}" and owner password are set as intended.`,
      ],
    });
  };

  const handleSubmitSettingsForm = (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsNotice("");
    if (!settingsEmail.trim() || !settingsPassword.trim()) {
      setSettingsNotice("Super Admin email and password are required.");
      return;
    }
    openConfirmationModal({
      type: "save_settings",
      title: "Confirm Super Admin Credentials & Link Update",
      dangerLevel: "medium",
      targetLabel: settingsEmail.trim(),
      requiredTypedPhrase: "UPDATE",
      checks: [
        `Check 1: New Super Admin email "${settingsEmail.trim()}" is spelled correctly.`,
        "Check 2: I have noted the updated password for future Super Admin sign-ins.",
        "Check 3: I reviewed the generated deployment link for bookmarking/saving.",
      ],
    });
  };

  const requestRestoreSchools = () => {
    setQuickAlert({
      action: "restore_schools",
      title: "Restore Browser Schools?",
      message: "Scan browser storage and restore available schools?",
    });
  };

  const requestLockSession = () => {
    setQuickAlert({
      action: "lock_session",
      title: "Lock Super Admin Session?",
      message: "Lock the Super Admin session now?",
    });
  };

  const openNewSchoolForm = () => {
    setEditingId(null);
    setSchoolName("");
    setOwnerEmail("");
    setOwnerPhone("");
    setOwnerPassword("");
    setLicenseStatus("Trial");
    setFormNotice("");
    setActiveTab("register");
    setSidebarOpen(false);
  };

  const handleEdit = (school: SchoolTenant) => {
    setEditingId(school.id);
    setSchoolName(school.schoolName);
    setOwnerEmail(school.ownerEmail);
    setOwnerPhone(school.ownerPhone);
    setOwnerPassword(school.ownerPassword);
    setLicenseStatus(
      school.licenseStatus === "Frozen" ? "Trial" : school.licenseStatus
    );
    setFormNotice("");
    setActiveTab("register");
    setSidebarOpen(false);
  };

  const copyTextWithFeedback = (text: string, keyId: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(keyId);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCopyPath = (school: SchoolTenant, suffix: "login" | "owner") => {
    const slug = school.tenantCode || toNameSlug(school.schoolName);
    const fullUrl = getSchoolPortalUrl(slug, suffix, originUrl);
    copyTextWithFeedback(fullUrl, `${school.id}-${suffix}`);
  };

  if (!mounted) return null;

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-slate-900/95 border border-amber-300/35 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              Super Admin Portal
            </span>
            <h1 className="text-2xl font-black text-white">
              Super Admin Sign In
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {authConfig
                ? "Enter your saved Super Admin email and password to open the Welcome Dashboard."
                : "First-time access: sign in now and you will be prompted to save your permanent Super Admin email and password."}
            </p>
          </div>
          {authError && (
            <div className="p-3 rounded-xl bg-rose-950/85 border border-rose-400/40 text-rose-200 text-xs font-bold">
              {authError}
            </div>
          )}
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                Super Admin Email
              </label>
              <input
                type="email"
                required={Boolean(authConfig)}
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  if (authError) setAuthError("");
                }}
                placeholder={
                  authConfig
                    ? "Enter your Super Admin email"
                    : "Optional on first entry (saved next)"
                }
                className="w-full px-4 py-3 rounded-xl bg-slate-950/90 border border-indigo-400/30 text-sm text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  className="text-[11px] font-bold text-emerald-300 hover:underline cursor-pointer"
                >
                  {showLoginPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                type={showLoginPassword ? "text" : "password"}
                required={Boolean(authConfig)}
                value={loginPassword}
                onChange={(e) => {
                  setLoginPassword(e.target.value);
                  if (authError) setAuthError("");
                }}
                placeholder={
                  authConfig
                    ? "Enter your Super Admin password"
                    : "Optional on first entry"
                }
                className="w-full px-4 py-3 rounded-xl bg-slate-950/90 border border-indigo-400/30 text-sm text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-black text-xs uppercase tracking-widest shadow-lg transition cursor-pointer"
            >
              {isSigningIn
                ? "Signing In..."
                : authConfig
                ? "Enter Super Admin"
                : "Continue & Set Credentials"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const paidCount = schools.filter((s) => s.licenseStatus === "Paid").length;
  const trialCount = schools.filter((s) => s.licenseStatus === "Trial").length;
  const frozenCount = schools.filter(
    (s) => s.licenseStatus === "Frozen"
  ).length;
  const filteredSchools = schools.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.schoolName.toLowerCase().includes(q) ||
      s.tenantCode.toLowerCase().includes(q) ||
      s.ownerEmail.toLowerCase().includes(q) ||
      s.ownerPhone.toLowerCase().includes(q)
    );
  });
  const isFinalConfirmReady =
    allCheckboxChecksPassed &&
    typedPhraseMatches &&
    (confirmStepNumber === 2 || pendingAction?.dangerLevel === "normal");

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-950 text-slate-100 pb-20">
      {needsInitialSetup && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-slate-900 border-2 border-amber-300/70 p-6 sm:p-7 shadow-2xl space-y-5 my-auto">
            <div className="space-y-1">
              <span className="inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-400/20 text-amber-300 border border-amber-300/40">
                First-Time Credential Setup
              </span>
              <h2 className="text-xl font-black text-white">
                Save Your Super Admin Email &amp; Password
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                You are in. Save the email and password you will use every time
                you enter the Super Admin page from now on (unless updated in
                Settings).
              </p>
            </div>
            {setupError && (
              <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-400/50 text-rose-200 text-xs font-bold">
                {setupError}
              </div>
            )}
            <form onSubmit={handleSaveInitialCredentials} className="space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                  Super Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="your-admin@email.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-indigo-400/30 text-sm text-emerald-200 focus:border-amber-300 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Create password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-indigo-400/30 text-sm text-white focus:border-amber-300 focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmSetupPassword}
                  onChange={(e) => setConfirmSetupPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-indigo-400/30 text-sm text-white focus:border-amber-300 focus:outline-none font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 hover:from-emerald-300 hover:to-amber-200 text-slate-950 font-black text-xs uppercase tracking-widest shadow-lg transition cursor-pointer"
              >
                Save Credentials &amp; Open Welcome Dashboard
              </button>
            </form>
          </div>
        </div>
      )}

      {quickAlert && (
        <div
          onClick={() => setQuickAlert(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-slate-900 border-2 border-emerald-400/70 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" />
              <h3 className="text-base font-black text-white">
                {quickAlert.title}
              </h3>
            </div>
            <p className="text-xs text-slate-300">{quickAlert.message}</p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQuickAlert(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                No
              </button>
              <button
                type="button"
                onClick={executeQuickAlert}
                className="px-5 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black uppercase tracking-wider shadow-[0_0_16px_rgba(52,211,153,0.45)] cursor-pointer"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAction && (
        <div
          onClick={closeConfirmationModal}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm overflow-y-auto flex items-start sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl bg-slate-900 border-2 border-amber-300/60 p-5 sm:p-7 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div>
                <span
                  className={`inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                    pendingAction.dangerLevel === "high"
                      ? "bg-rose-500/20 text-rose-300 border border-rose-400/40"
                      : pendingAction.dangerLevel === "medium"
                      ? "bg-amber-400/20 text-amber-300 border border-amber-300/40"
                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                  }`}
                >
                  {totalConfirmationChecksCount} Confirmation Checks Required
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white mt-1.5">
                  {pendingAction.title}
                </h3>
                <p className="text-xs font-mono text-amber-300 mt-0.5 break-all">
                  Target: {pendingAction.targetLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={closeConfirmationModal}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-extrabold text-slate-100 shrink-0 cursor-pointer"
              >
                ← Cancel
              </button>
            </div>
            <div className="space-y-2.5">
              {pendingAction.checks.map((label, idx) => (
                <label
                  key={label}
                  className="flex items-start gap-3 p-3 rounded-2xl bg-slate-950/85 border border-slate-800 hover:border-amber-300/40 text-xs text-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checkedItems[idx])}
                    onChange={(e) => {
                      const next = [...checkedItems];
                      next[idx] = e.target.checked;
                      setCheckedItems(next);
                    }}
                    className="mt-0.5 h-4 w-4 accent-amber-400 cursor-pointer shrink-0"
                  />
                  <span className="leading-snug font-medium">{label}</span>
                </label>
              ))}
            </div>
            {pendingAction.requiredTypedPhrase && (
              <div className="rounded-2xl bg-slate-950/85 border border-indigo-400/30 p-3.5 space-y-1.5">
                <label className="block text-xs font-extrabold text-amber-200">
                  Type{" "}
                  <span className="font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                    {pendingAction.requiredTypedPhrase}
                  </span>{" "}
                  to confirm:
                </label>
                <input
                  type="text"
                  value={typedConfirmInput}
                  onChange={(e) => setTypedConfirmInput(e.target.value)}
                  placeholder={pendingAction.requiredTypedPhrase}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:border-amber-300 focus:outline-none"
                />
              </div>
            )}
            {pendingAction.dangerLevel !== "normal" && (
              <div className="rounded-2xl bg-amber-950/35 border border-amber-400/35 p-3.5 flex items-center justify-between gap-3">
                <div className="text-xs text-amber-100 font-semibold">
                  Final safety arm: enable final execution switch
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmStepNumber((prev) => (prev === 2 ? 1 : 2))
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black shrink-0 transition cursor-pointer ${
                    confirmStepNumber === 2
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-slate-800 text-amber-200 border border-amber-400/40"
                  }`}
                >
                  {confirmStepNumber === 2 ? "Armed ✓" : "Arm Final Step"}
                </button>
              </div>
            )}
            <div className="text-[11px] font-bold flex flex-wrap gap-3 pt-1">
              <span
                className={
                  allCheckboxChecksPassed
                    ? "text-emerald-300"
                    : "text-amber-300"
                }
              >
                Checks: {checkedItems.filter(Boolean).length}/
                {pendingAction.checks.length}
                {allCheckboxChecksPassed ? " ✓" : ""}
              </span>
              {pendingAction.requiredTypedPhrase && (
                <span
                  className={
                    typedPhraseMatches ? "text-emerald-300" : "text-amber-300"
                  }
                >
                  Phrase:{" "}
                  {typedPhraseMatches
                    ? "Matched ✓"
                    : `Type ${pendingAction.requiredTypedPhrase}`}
                </span>
              )}
              {pendingAction.dangerLevel !== "normal" && (
                <span
                  className={
                    confirmStepNumber === 2
                      ? "text-emerald-300"
                      : "text-amber-300"
                  }
                >
                  Safety Arm:{" "}
                  {confirmStepNumber === 2 ? "Armed ✓" : "Click Arm Final Step"}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={closeConfirmationModal}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-100 cursor-pointer"
              >
                Cancel &amp; Go Back
              </button>
              <button
                type="button"
                disabled={!isFinalConfirmReady}
                onClick={executeConfirmedAction}
                className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition ${
                  !isFinalConfirmReady
                    ? "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                    : pendingAction.dangerLevel === "high"
                    ? "bg-rose-600 hover:bg-rose-500 text-white shadow-lg cursor-pointer"
                    : "bg-gradient-to-r from-emerald-400 to-amber-300 hover:from-emerald-300 hover:to-amber-200 text-slate-950 shadow-lg cursor-pointer"
                }`}
              >
                Confirm &amp; Execute
              </button>
            </div>
          </div>
        </div>
      )}

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex">
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full overflow-y-auto bg-slate-900 border-r border-amber-300/30 p-5 flex flex-col justify-between shadow-2xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                    Navigation Menu
                  </span>
                  <h2 className="text-lg font-black text-white">
                    Super Admin Sidebar
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Close ✕
                </button>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("welcome");
                    setSidebarOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-xs font-black transition cursor-pointer ${
                    activeTab === "welcome"
                      ? "bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md"
                      : "bg-slate-950/70 text-slate-200 hover:bg-slate-800 border border-slate-800"
                  }`}
                >
                  Welcome Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("list");
                    setSidebarOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-xs font-black flex items-center justify-between transition cursor-pointer ${
                    activeTab === "list"
                      ? "bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-md"
                      : "bg-slate-950/70 text-slate-200 hover:bg-slate-800 border border-slate-800"
                  }`}
                >
                  <span>Registered Schools</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-black/20">
                    {schools.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openNewSchoolForm}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-xs font-black transition cursor-pointer ${
                    activeTab === "register"
                      ? "bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-md"
                      : "bg-slate-950/70 text-amber-300 hover:bg-slate-800 border border-amber-400/30"
                  }`}
                >
                  + Add New School
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("settings");
                    setSidebarOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-xs font-black transition cursor-pointer ${
                    activeTab === "settings"
                      ? "bg-gradient-to-r from-amber-300 to-emerald-400 text-slate-950 shadow-md"
                      : "bg-slate-950/70 text-slate-200 hover:bg-slate-800 border border-slate-800"
                  }`}
                >
                  Settings &amp; Portal Link
                </button>
              </div>
            </div>
            <div className="space-y-2.5 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={requestRestoreSchools}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-emerald-400/30 text-xs font-extrabold text-emerald-300 transition cursor-pointer"
              >
                Restore Browser Schools
              </button>
              <button
                type="button"
                onClick={requestLockSession}
                className="w-full px-4 py-2.5 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 border border-rose-400/35 text-xs font-extrabold text-rose-200 transition cursor-pointer"
              >
                Lock Super Admin Session
              </button>
            </div>
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-md border-b border-indigo-400/25 px-5 sm:px-8 py-1.5 shadow-xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-1.5 transition cursor-pointer"
            >
              <span>☰</span>
              <span>Menu</span>
            </button>
            <div>
              <span className="text-[9px] font-black uppercase tracking-widest text-emerald-300 block leading-none">
                Super Admin Console
              </span>
              <h1 className="text-base sm:text-lg font-black text-white leading-tight">
                {activeTab === "welcome" && "Welcome Dashboard"}
                {activeTab === "list" && "Registered Schools"}
                {activeTab === "register" &&
                  (editingId ? "Edit School Tenant" : "Add New School")}
                {activeTab === "settings" && "Settings & Portal Link"}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs sm:text-sm font-black text-white">
              {SUPER_ADMIN_DISPLAY_NAME}
            </span>
            <label
              title={SUPER_ADMIN_DISPLAY_NAME}
              className="relative -mb-9 sm:-mb-11 w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-amber-300 via-yellow-200 to-emerald-300 p-[2.5px] overflow-hidden cursor-pointer shrink-0 opacity-100 shadow-[0_0_24px_rgba(251,191,36,0.35)] hover:scale-[1.02] transition"
            >
              <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center overflow-hidden">
                {profileAvatarUrl ? (
                  <img
                    src={profileAvatarUrl}
                    alt={SUPER_ADMIN_DISPLAY_NAME}
                    className="w-full h-full object-cover brightness-105 contrast-105"
                  />
                ) : (
                  <span className="text-2xl font-black text-amber-300">
                    MAB
                  </span>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleProfilePhotoChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 pt-6 space-y-6">
        {activeTab === "welcome" && (
          <section className="space-y-6">
            <div className="rounded-3xl bg-gradient-to-r from-indigo-900/90 via-slate-900/95 to-teal-900/90 border border-amber-300/35 p-6 sm:p-8 shadow-2xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest bg-emerald-400/20 text-emerald-300 border border-emerald-300/35">
                  Welcome Back, {SUPER_ADMIN_DISPLAY_NAME}
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Welcome to Your Super Admin Command Center
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Open <strong className="text-amber-300">Menu</strong> anytime
                  to switch between Registered Schools, Add New School, and
                  Settings &amp; Portal Link. Every major change uses multi-step
                  confirmation so nothing happens by accident.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("list")}
                  className="px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-indigo-400/30 text-xs font-black text-white transition cursor-pointer"
                >
                  View Schools ({schools.length})
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-3xl bg-slate-900/90 border border-indigo-400/25 p-5 shadow-lg">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Total Schools
                </p>
                <p className="text-3xl font-black text-amber-300 mt-1">
                  {schools.length}
                </p>
              </div>
              <div className="rounded-3xl bg-slate-900/90 border border-emerald-400/25 p-5 shadow-lg">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Paid Licenses
                </p>
                <p className="text-3xl font-black text-emerald-300 mt-1">
                  {paidCount}
                </p>
              </div>
              <div className="rounded-3xl bg-slate-900/90 border border-sky-400/25 p-5 shadow-lg">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Trial Licenses
                </p>
                <p className="text-3xl font-black text-sky-300 mt-1">
                  {trialCount}
                </p>
              </div>
              <div className="rounded-3xl bg-slate-900/90 border border-rose-400/25 p-5 shadow-lg">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Frozen Schools
                </p>
                <p className="text-3xl font-black text-rose-300 mt-1">
                  {frozenCount}
                </p>
              </div>
            </div>
          </section>
        )}

        {activeTab === "list" && (
          <section className="space-y-5">
            {lastSavedSchool && (
              <div className="rounded-2xl bg-emerald-950/75 border border-emerald-400/45 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-black text-emerald-300">
                    Active Portal Link Ready: {lastSavedSchool.schoolName}
                  </p>
                  <p className="font-mono text-white break-all">
                    {getSchoolPortalUrl(
                      lastSavedSchool.tenantCode,
                      "login",
                      originUrl
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      copyTextWithFeedback(
                        getSchoolPortalUrl(
                          lastSavedSchool.tenantCode,
                          "login",
                          originUrl
                        ),
                        `saved-${lastSavedSchool.id}`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black cursor-pointer"
                  >
                    {copiedKey === `saved-${lastSavedSchool.id}`
                      ? "Copied ✓"
                      : "Copy Full Link"}
                  </button>
                  <a
                    href={getSchoolPortalUrl(
                      lastSavedSchool.tenantCode,
                      "login",
                      originUrl
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold"
                  >
                    Open Login
                  </a>
                </div>
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-900/90 p-4 sm:px-6 rounded-2xl border border-indigo-400/25">
              <div>
                <h2 className="text-lg font-black text-white">
                  Registered Schools ({filteredSchools.length})
                </h2>
                <p className="text-xs text-slate-400">
                  View each school in card form with direct links, owner login
                  details, and guarded actions.
                </p>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search school, slug, or owner email..."
                className="w-full sm:w-72 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
            </div>
            {filteredSchools.length === 0 ? (
              <div className="rounded-3xl bg-slate-900/90 border border-indigo-400/25 p-10 text-center space-y-3">
                <p className="text-sm font-bold text-slate-300">
                  No schools match your search.
                </p>
                <button
                  type="button"
                  onClick={openNewSchoolForm}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  + Add New School
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredSchools.map((school) => {
                  const slug =
                    school.tenantCode || toNameSlug(school.schoolName);
                  const fullLoginUrl = getSchoolPortalUrl(
                    slug,
                    "login",
                    originUrl
                  );
                  const fullOwnerUrl = getSchoolPortalUrl(
                    slug,
                    "owner",
                    originUrl
                  );
                  return (
                    <article
                      key={school.id}
                      className="rounded-3xl bg-slate-900/90 border border-indigo-400/25 hover:border-amber-300/50 p-5 flex flex-col justify-between gap-5 shadow-xl transition"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-lg font-black text-white leading-snug">
                              {school.schoolName}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                              Slug:{" "}
                              <span className="text-amber-300">{slug}</span>
                            </p>
                          </div>
                          {school.licenseStatus === "Frozen" && (
                            <span className="px-3 py-1 rounded-full text-[11px] font-black bg-rose-500/15 text-rose-300 border border-rose-500/35 shrink-0">
                              Frozen
                            </span>
                          )}
                          {school.licenseStatus === "Paid" && (
                            <span className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shrink-0">
                              Paid
                            </span>
                          )}
                          {school.licenseStatus === "Trial" && (
                            <span className="px-3 py-1 rounded-full text-[11px] font-black bg-sky-500/15 text-sky-300 border border-sky-500/35 shrink-0">
                              Trial
                            </span>
                          )}
                        </div>
                        <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3 space-y-2 text-xs font-mono">
                          <div className="flex items-center justify-between gap-2">
                            <a
                              href={fullLoginUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-300 hover:underline truncate font-semibold"
                            >
                              {fullLoginUrl}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyPath(school, "login")}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-sans font-bold text-slate-100 shrink-0 cursor-pointer"
                            >
                              {copiedKey === `${school.id}-login`
                                ? "Copied"
                                : "Copy Login"}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <a
                              href={fullOwnerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-amber-300 hover:underline truncate font-semibold"
                            >
                              {fullOwnerUrl}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyPath(school, "owner")}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-sans font-bold text-slate-100 shrink-0 cursor-pointer"
                            >
                              {copiedKey === `${school.id}-owner`
                                ? "Copied"
                                : "Copy Owner"}
                            </button>
                          </div>
                        </div>
                        <div className="rounded-2xl bg-slate-950/75 border border-slate-800/90 p-3 space-y-1 text-xs">
                          <p className="text-slate-400">
                            Owner Email:{" "}
                            <span className="font-mono font-bold text-emerald-300">
                              {school.ownerEmail}
                            </span>
                          </p>
                          <p className="text-slate-400">
                            Password:{" "}
                            <span className="font-mono font-bold text-white">
                              {school.ownerPassword}
                            </span>
                          </p>
                          <p className="text-slate-400">
                            Phone:{" "}
                            <span className="font-mono text-slate-200">
                              {school.ownerPhone}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => requestToggleLicense(school)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black transition cursor-pointer"
                        >
                          {school.licenseStatus === "Paid"
                            ? "Set Trial"
                            : "Set Paid"}
                        </button>
                        <button
                          type="button"
                          onClick={() => requestToggleFreeze(school)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer ${
                            school.licenseStatus === "Frozen"
                              ? "bg-emerald-400 hover:bg-emerald-300 text-slate-950"
                              : "bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
                          }`}
                        >
                          {school.licenseStatus === "Frozen"
                            ? "Unfreeze"
                            : "Freeze"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(school)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-black transition cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteSchool(school)}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black transition ml-auto cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === "register" && (
          <section className="max-w-3xl mx-auto rounded-3xl bg-slate-900/90 border border-indigo-400/25 p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="border-b border-slate-800 pb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                  School Provisioning
                </span>
                <h2 className="text-xl font-black text-white">
                  {editingId ? "Edit School Tenant" : "Add New School"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setActiveTab("list");
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Back to Schools
              </button>
            </div>
            {formNotice && (
              <div className="p-3 rounded-xl bg-rose-950/85 border border-rose-400/40 text-rose-200 text-xs font-bold">
                {formNotice}
              </div>
            )}
            <form onSubmit={handleSubmitSchoolForm} className="space-y-4">
              <div className="rounded-2xl bg-slate-950/85 border border-slate-800 p-4 space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200">
                  School Name *
                </label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="e.g. New Generation School"
                  className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                />
                {schoolName.trim() && (
                  <p className="text-xs font-mono text-emerald-300 pt-1 break-all">
                    Generated Link:{" "}
                    {getSchoolPortalUrl(
                      buildUniqueSchoolSlug(schoolName, schools, editingId),
                      "login",
                      originUrl
                    )}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl bg-slate-950/85 border border-slate-800 p-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                    Owner Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@school.rw"
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-emerald-300 font-semibold placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                    Owner Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+250 78..."
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl bg-slate-950/85 border border-slate-800 p-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                    Owner Login Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Set owner password"
                      className="w-full px-4 py-3 pr-20 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-2.5 px-2.5 py-1.5 rounded-lg bg-slate-800 text-[11px] font-bold text-slate-200 cursor-pointer"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                    License Status *
                  </label>
                  <select
                    value={licenseStatus}
                    onChange={(e) =>
                      setLicenseStatus(e.target.value as "Trial" | "Paid")
                    }
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white focus:border-amber-300 focus:outline-none cursor-pointer"
                  >
                    <option value="Trial">Trial</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-7 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-black text-xs uppercase tracking-widest shadow-lg transition cursor-pointer"
                >
                  {editingId
                    ? "Review & Save School Changes"
                    : "Review & Save New School"}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeTab === "settings" && (
          <section className="max-w-3xl mx-auto rounded-3xl bg-slate-900/90 border border-indigo-400/25 p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="border-b border-slate-800 pb-4">
              <span className="text-[11px] font-black uppercase tracking-widest text-emerald-300">
                Super Admin Security &amp; Portal Link
              </span>
              <h2 className="text-xl font-black text-white">
                Credentials &amp; Saved Deployment Link
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Change the email and password used to enter the Super Admin
                portal, and copy a link you can save for after deployment.
              </p>
            </div>
            {settingsNotice && (
              <div className="p-3 rounded-xl bg-emerald-950/85 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                {settingsNotice}
              </div>
            )}
            <form onSubmit={handleSubmitSettingsForm} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl bg-slate-950/85 border border-slate-800 p-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                    Super Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={settingsEmail}
                    onChange={(e) => setSettingsEmail(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-emerald-200 focus:border-amber-300 focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-200">
                      Super Admin Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowSettingsPassword((prev) => !prev)}
                      className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                    >
                      {showSettingsPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  <input
                    type={showSettingsPassword ? "text" : "password"}
                    required
                    value={settingsPassword}
                    onChange={(e) => setSettingsPassword(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono focus:border-amber-300 focus:outline-none"
                  />
                </div>
              </div>
              <div className="rounded-2xl bg-slate-950/85 border border-amber-300/35 p-4 space-y-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-1">
                    Portal Link Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={portalAccessKey}
                    onChange={(e) => setPortalAccessKey(e.target.value)}
                    placeholder="master-access"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:border-amber-300 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold text-slate-400">
                    Generated Link to Save / Bookmark After Deployment:
                  </span>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-xs font-mono text-amber-300 break-all select-all">
                      {generatedPortalLink}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyTextWithFeedback(generatedPortalLink, "settings-link")
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shrink-0 cursor-pointer"
                    >
                      {copiedKey === "settings-link"
                        ? "Copied Link ✓"
                        : "Copy Link"}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-7 py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 hover:from-emerald-300 hover:to-amber-200 text-slate-950 font-black text-xs uppercase tracking-widest shadow-lg transition cursor-pointer"
                >
                  Review &amp; Save Settings
                </button>
              </div>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
