"use client";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  LevelKey,
  LEVEL_LABELS,
  StaffMember,
  TeacherSession,
  norm,
  parseLevelKey,
  splitList,
} from "@/components/teacher-dashboard/types";
import {
  cleanText,
  cleanCompact,
  isReservedAdminSlug,
  getAllSchoolStorageKeys,
  readMergedSchoolArray,
  readMergedSchoolValue,
} from "@/lib/schoolKeys";
import type { AccountantPermissions } from "@/components/owner-dashboard/accountant/AccountantAssignRoom";

export type PortalRoleKey = "owner" | "teacher" | "finance" | "library";

export interface PortalDefinition {
  key: PortalRoleKey;
  label: string;
  subtitle: string;
  badge: string;
  redirectPath: (schoolId: string) => string;
  cardGradient: string;
  buttonGradient: string;
}

interface SuperAdminTenantRecord {
  id: string;
  schoolName: string;
  tenantCode: string;
  aliases?: string[];
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  licenseStatus: "Trial" | "Paid" | "Frozen" | string;
}

interface RegisteredAccountantRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  roleTitle: string;
  password: string;
  status: "active" | "inactive";
  permissions?: AccountantPermissions;
}

type RawRecord = Record<string, unknown>;

interface TeacherAllocationRecord {
  teacherId?: string | number;
  teacherName?: string;
  classStream?: string;
  subjectName?: string;
  level?: string;
}

export const PORTAL_DEFINITIONS: PortalDefinition[] = [
  {
    key: "owner",
    label: "Owner / Admin",
    subtitle: "Director, headteacher & admin",
    badge: "Executive",
    redirectPath: (schoolId) => `/${schoolId}/owner`,
    cardGradient:
      "from-amber-400 via-orange-500 to-rose-500 text-slate-950 border-amber-200 shadow-amber-500/20",
    buttonGradient: "from-amber-400 to-orange-500 text-slate-950",
  },
  {
    key: "teacher",
    label: "Teacher Portal",
    subtitle: "Marks, daily sheets & reports",
    badge: "Academic",
    redirectPath: (schoolId) => `/${schoolId}/teacher`,
    cardGradient:
      "from-indigo-500 via-purple-600 to-fuchsia-600 text-white border-indigo-300 shadow-indigo-500/25",
    buttonGradient: "from-indigo-600 to-purple-700 text-white",
  },
  {
    key: "finance",
    label: "Finance / Bursar",
    subtitle: "Fees, billing & payroll",
    badge: "Accounts",
    redirectPath: (schoolId) => `/${schoolId}/finance`,
    cardGradient:
      "from-emerald-500 via-teal-600 to-cyan-700 text-white border-emerald-300 shadow-emerald-500/25",
    buttonGradient: "from-emerald-600 to-teal-700 text-white",
  },
  {
    key: "library",
    label: "Library Portal",
    subtitle: "Books, borrowing & clearance",
    badge: "Resources",
    redirectPath: (schoolId) => `/${schoolId}/library`,
    cardGradient:
      "from-sky-500 via-blue-600 to-indigo-700 text-white border-sky-300 shadow-sky-500/25",
    buttonGradient: "from-sky-600 to-blue-700 text-white",
  },
];

const GENERIC_AUTH_ERROR =
  "Invalid email or password. Please verify your credentials and try again.";
const PORTAL_REQUEST_EMAIL = "mupenziakilibertinn@gmail.com";

interface SchoolIdentity {
  schoolId: string;
  schoolName: string;
  logoUrl: string;
  motto: string;
  phone: string;
  email: string;
}

interface SchoolGrandLoginProps {
  schoolId: string;
  initialPortal?: PortalRoleKey;
}

function normalizePhoneDigits(raw?: string): string {
  return String(raw || "")
    .replace(/\D+/g, "")
    .trim();
}

function writeLocalSession(key: string, payload: Record<string, unknown>): void {
  if (typeof window === "undefined" || !key) return;
  try {
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    try {
      const lightweight = { ...payload };
      delete lightweight.photoUrl;
      delete lightweight.signatureUrl;
      localStorage.setItem(key, JSON.stringify(lightweight));
    } catch {
      // Ignore storage quota/privacy blocks on restricted mobile browsers
    }
  }
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" || typeof value === "number") {
    return splitList(String(value));
  }
  return [];
}

function mapRawStaffMember(raw: unknown, idx: number): StaffMember {
  const s: RawRecord =
    raw && typeof raw === "object" ? (raw as RawRecord) : {};
  const rawCls =
    s.assignedClassStream ??
    s.assignedClass ??
    s.classStream ??
    s.className ??
    "";
  const classStr = Array.isArray(rawCls) ? rawCls.join(", ") : String(rawCls);
  const rawLevels = Array.isArray(s.levels)
    ? s.levels
    : Array.isArray(s.assignedLevels)
    ? s.assignedLevels
    : splitList(String(s.assignedLevels ?? s.levels ?? ""));
  return {
    id: String(s.id ?? `staff_${idx}`),
    name: String(s.name ?? s.fullName ?? `Staff ${idx + 1}`),
    role: String(s.role ?? s.position ?? "Teacher"),
    email: String(s.email ?? ""),
    phone: String(s.phone ?? s.phoneNumber ?? ""),
    password: String(s.password ?? s.passcode ?? s.pin ?? ""),
    photoUrl: String(
      s.photoUrl ?? s.photoBase64 ?? s.avatarUrl ?? s.photo ?? ""
    ),
    signatureUrl: String(s.signatureUrl ?? s.signatureBase64 ?? ""),
    assignedClassStream: classStr,
    assignedClasses: Array.isArray(s.assignedClasses)
      ? s.assignedClasses.map(String)
      : splitList(classStr),
    assignedLevels: rawLevels.map(String),
    assignedSubjects: Array.isArray(s.assignedSubjects)
      ? s.assignedSubjects.map(String)
      : asStringArray(
          s.assignedSubjects ?? s.subjects ?? s.lesson ?? s.lessons ?? ""
        ),
    idNumber: String(s.idNumber ?? s.staffCode ?? s.code ?? `STF-${100 + idx}`),
  };
}

function mapRawAccountantRecord(
  raw: unknown,
  docId?: string
): RegisteredAccountantRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as RawRecord;
  const email = String(record.emailOrUsername || record.email || "").trim();
  const phone = String(record.phone || record.phoneNumber || "").trim();
  const fullName = String(
    record.fullName || record.name || email || "School Accountant"
  ).trim();
  if (!email && !phone) return null;
  return {
    id: String(record.id || docId || email || phone),
    fullName,
    email,
    phone,
    roleTitle: String(
      record.roleTitle || record.role || "School Accountant"
    ).trim(),
    password: String(record.accountantPassword ?? record.password ?? ""),
    status: record.status === "inactive" ? "inactive" : "active",
    permissions: record.permissions as AccountantPermissions | undefined,
  };
}

export default function SchoolGrandLogin({
  schoolId,
  initialPortal = "teacher",
}: SchoolGrandLoginProps) {
  const router = useRouter();
  const requestedCode = useMemo(
    () => decodeURIComponent(schoolId || "").trim(),
    [schoolId]
  );
  const isSuperAdminSlug = isReservedAdminSlug(requestedCode);
  const [isCheckingRegistry, setIsCheckingRegistry] = useState<boolean>(
    !isSuperAdminSlug
  );
  const [isRegisteredSchool, setIsRegisteredSchool] = useState<boolean>(false);
  const [matchedTenant, setMatchedTenant] =
    useState<SuperAdminTenantRecord | null>(null);
  const [canonicalSchoolId, setCanonicalSchoolId] = useState<string>(() =>
    cleanText(requestedCode).replace(/\s+/g, "")
  );
  const [roleStepOpen, setRoleStepOpen] = useState<boolean>(false);
  const [selectedPortal, setSelectedPortal] = useState<PortalRoleKey | null>(
    null
  );
  const [identity, setIdentity] = useState<SchoolIdentity>({
    schoolId: canonicalSchoolId,
    schoolName: requestedCode.toUpperCase(),
    logoUrl: "",
    motto: "",
    phone: "",
    email: "",
  });
  const [schoolStaff, setSchoolStaff] = useState<StaffMember[]>([]);
  const [registeredAccountants, setRegisteredAccountants] = useState<
    RegisteredAccountantRecord[]
  >([]);
  const [financeStep, setFinanceStep] = useState<"email" | "verify">("email");
  const [verifiedAccountant, setVerifiedAccountant] =
    useState<RegisteredAccountantRecord | null>(null);
  const [financePhoneInput, setFinancePhoneInput] = useState<string>("");
  const [emailInput, setEmailInput] = useState<string>("");
  const [passcode, setPasscode] = useState<string>("");
  const [showPasscode, setShowPasscode] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const resetFinanceTwoStep = useCallback(() => {
    setFinanceStep("email");
    setVerifiedAccountant(null);
    setFinancePhoneInput("");
    setPasscode("");
    setShowPasscode(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setSelectedPortal(null);
      setEmailInput("");
      resetFinanceTwoStep();
      setErrorMsg("");
    });
    return () => {
      cancelled = true;
    };
  }, [initialPortal, resetFinanceTwoStep]);

  useEffect(() => {
    if (typeof window === "undefined" || isSuperAdminSlug) return;
    let cancelled = false;
    async function loadSchoolRegistry() {
      const { canonicalKey, matchedTenant: localTenant } =
        getAllSchoolStorageKeys(requestedCode);
      let foundTenant: SuperAdminTenantRecord | null = localTenant || null;
      const slugCandidate = cleanText(
        foundTenant?.tenantCode || canonicalKey || requestedCode
      ).replace(/\s+/g, "");
      if (slugCandidate) {
        try {
          const schoolSnap = await getDoc(doc(db, "schools", slugCandidate));
          if (schoolSnap.exists()) {
            const data = schoolSnap.data();
            foundTenant = {
              id: String(data?.id || schoolSnap.id),
              schoolName: String(
                data?.schoolName || foundTenant?.schoolName || slugCandidate
              ),
              tenantCode: String(data?.tenantCode || schoolSnap.id),
              aliases: Array.isArray(data?.aliases)
                ? data.aliases
                : [schoolSnap.id],
              ownerEmail: String(
                data?.ownerEmail || foundTenant?.ownerEmail || ""
              ),
              ownerPhone: String(
                data?.ownerPhone || foundTenant?.ownerPhone || ""
              ),
              ownerPassword: String(
                data?.ownerPassword || foundTenant?.ownerPassword || ""
              ),
              licenseStatus: String(
                data?.licenseStatus || foundTenant?.licenseStatus || "Trial"
              ),
            };
          }
        } catch {
          // Use local tenant fallback if Firestore read is unavailable
        }
      }
      if (cancelled) return;
      if (!foundTenant) {
        setMatchedTenant(null);
        setIsRegisteredSchool(false);
        setIsCheckingRegistry(false);
        return;
      }
      setMatchedTenant(foundTenant);
      setIsRegisteredSchool(true);
      const activeSlug = cleanText(
        foundTenant.tenantCode || canonicalKey || requestedCode
      ).replace(/\s+/g, "");
      setCanonicalSchoolId(activeSlug);
      setIdentity({
        schoolId: activeSlug,
        schoolName:
          foundTenant.schoolName ||
          readMergedSchoolValue(requestedCode, ["school_name"]) ||
          foundTenant.tenantCode.toUpperCase(),
        logoUrl: readMergedSchoolValue(requestedCode, [
          "school_logo_base64",
          "school_logo",
          "school_badge",
        ]),
        motto: readMergedSchoolValue(requestedCode, ["school_motto"]),
        phone:
          foundTenant.ownerPhone ||
          readMergedSchoolValue(requestedCode, [
            "school_phone",
            "school_phone1",
          ]) ||
          "",
        email:
          foundTenant.ownerEmail ||
          readMergedSchoolValue(requestedCode, ["school_email"]) ||
          "",
      });
      const mergedRawStaff = readMergedSchoolArray<RawRecord>(
        requestedCode,
        ["school_staff_directory", "school_teachers", "school_staff"],
        (item) =>
          cleanText(
            String(
              item?.email ||
                item?.idNumber ||
                item?.code ||
                item?.id ||
                item?.name ||
                ""
            )
          ) || JSON.stringify(item)
      );
      let mappedStaff: StaffMember[] =
        mergedRawStaff.length > 0 ? mergedRawStaff.map(mapRawStaffMember) : [];
      const accMap = new Map<string, RegisteredAccountantRecord>();
      const localAccKeys = [
        `school_accountants_${activeSlug}`,
        `school_accountants_${cleanText(requestedCode).replace(/\s+/g, "")}`,
      ];
      for (const storageKey of localAccKeys) {
        if (!storageKey) continue;
        try {
          const rawAcc = localStorage.getItem(storageKey);
          if (!rawAcc) continue;
          const parsedAcc: unknown = JSON.parse(rawAcc);
          if (Array.isArray(parsedAcc)) {
            parsedAcc.forEach((item) => {
              const mapped = mapRawAccountantRecord(item);
              if (mapped) {
                const k = cleanText(mapped.email || mapped.id);
                if (k) accMap.set(k, mapped);
              }
            });
          }
        } catch {
          // ignore malformed local accountant cache
        }
      }
      if (activeSlug) {
        try {
          const staffSnap = await getDocs(
            collection(db, "schools", activeSlug, "staff")
          );
          if (!staffSnap.empty && !cancelled) {
            const byKey = new Map<string, StaffMember>();
            for (const m of mappedStaff) {
              const k = cleanText(m.email || m.idNumber || m.id || m.name);
              if (k) byKey.set(k, m);
            }
            staffSnap.docs.forEach((d, idx) => {
              const remoteMember = mapRawStaffMember(
                { id: d.id, ...d.data() },
                idx
              );
              const k = cleanText(
                remoteMember.email ||
                  remoteMember.idNumber ||
                  remoteMember.id ||
                  remoteMember.name
              );
              if (k) byKey.set(k, remoteMember);
            });
            mappedStaff = Array.from(byKey.values());
          }
        } catch {
          // Keep local staff list
        }
        try {
          const accSnap = await getDocs(
            collection(db, "schools", activeSlug, "accountants")
          );
          if (!cancelled) {
            accSnap.docs.forEach((d) => {
              const mapped = mapRawAccountantRecord(d.data(), d.id);
              if (mapped) {
                const k = cleanText(mapped.email || mapped.id);
                if (k) accMap.set(k, mapped);
              }
            });
          }
        } catch {
          // Keep local accountants list
        }
      }
      if (!cancelled) {
        setSchoolStaff(mappedStaff);
        setRegisteredAccountants(Array.from(accMap.values()));
        setIsCheckingRegistry(false);
      }
    }
    loadSchoolRegistry();
    return () => {
      cancelled = true;
    };
  }, [requestedCode, isSuperAdminSlug]);

  const currentPortalDef = useMemo(
    () =>
      PORTAL_DEFINITIONS.find((p) => p.key === selectedPortal) ||
      PORTAL_DEFINITIONS[0],
    [selectedPortal]
  );

  const handleOpenRoles = () => {
    setErrorMsg("");
    if (matchedTenant?.licenseStatus === "Frozen") {
      setErrorMsg(
        `${identity.schoolName} is currently frozen. Please contact school administration.`
      );
      return;
    }
    setSelectedPortal(null);
    resetFinanceTwoStep();
    setRoleStepOpen(true);
  };

  const handleChoosePortal = (roleKey: PortalRoleKey) => {
    setErrorMsg("");
    setEmailInput("");
    resetFinanceTwoStep();
    setSelectedPortal(roleKey);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (isSuperAdminSlug || !selectedPortal) return;
    if (!isRegisteredSchool || !matchedTenant || !canonicalSchoolId) {
      setErrorMsg("This school is not registered in the system.");
      return;
    }
    if (matchedTenant.licenseStatus === "Frozen") {
      setErrorMsg(
        `${identity.schoolName} is currently frozen. Please contact school administration.`
      );
      return;
    }
    if (selectedPortal === "finance") {
      const typedEmail = cleanText(emailInput);
      if (financeStep === "email") {
        if (!typedEmail) {
          setErrorMsg("Please check your email well and enter a valid email.");
          return;
        }
        const foundAccountant = registeredAccountants.find(
          (acc) => cleanText(acc.email) === typedEmail
        );
        if (!foundAccountant) {
          setErrorMsg(
            "This email is not registered as an accountant. Please contact the admin."
          );
          return;
        }
        if (foundAccountant.status === "inactive") {
          setErrorMsg(
            "This accountant account is deactivated. Please contact the admin."
          );
          return;
        }
        setVerifiedAccountant(foundAccountant);
        setFinancePhoneInput("");
        setPasscode("");
        setFinanceStep("verify");
        return;
      }
      if (
        !verifiedAccountant ||
        cleanText(verifiedAccountant.email) !== typedEmail
      ) {
        setFinanceStep("email");
        setVerifiedAccountant(null);
        setErrorMsg("Please check your email well and try again.");
        return;
      }
      const freshAccountant =
        registeredAccountants.find(
          (acc) => cleanText(acc.email) === typedEmail
        ) || verifiedAccountant;
      if (freshAccountant.status === "inactive") {
        setErrorMsg(
          "This accountant account is deactivated. Please contact the admin."
        );
        return;
      }
      const enteredPhone = normalizePhoneDigits(financePhoneInput);
      const registeredPhone = normalizePhoneDigits(freshAccountant.phone);
      const registeredPassword = String(freshAccountant.password || "");
      if (
        !enteredPhone ||
        !registeredPhone ||
        enteredPhone !== registeredPhone ||
        !passcode ||
        passcode !== registeredPassword
      ) {
        setErrorMsg(
          "Please check your password or phone number. Both must match your registered accountant details."
        );
        return;
      }
      setIsSubmitting(true);
      try {
        const financeSession = {
          schoolId: canonicalSchoolId,
          schoolName: identity.schoolName,
          portal: "finance" as const,
          staffId: freshAccountant.id,
          accountantId: freshAccountant.id,
          staffName: freshAccountant.fullName,
          email: freshAccountant.email,
          phone: freshAccountant.phone,
          role: freshAccountant.roleTitle || "School Accountant",
          roleTitle: freshAccountant.roleTitle || "School Accountant",
          permissions: freshAccountant.permissions,
          photoUrl: "",
          idNumber: "",
          loggedInAt: new Date().toISOString(),
        };
        writeLocalSession(
          `finance_session_${canonicalSchoolId}`,
          financeSession
        );
        router.push(currentPortalDef.redirectPath(canonicalSchoolId));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const rawEmail = emailInput.trim();
    const typedEmail = cleanText(rawEmail);
    const typedCompact = cleanCompact(rawEmail);
    if (!typedEmail || !passcode.trim()) {
      setErrorMsg(GENERIC_AUTH_ERROR);
      return;
    }
    setIsSubmitting(true);
    let firebaseAuthSucceeded = false;
    let firebaseAuthErrorCode = "";
    try {
      if (rawEmail.includes("@")) {
        try {
          await signInWithEmailAndPassword(auth, rawEmail, passcode);
          firebaseAuthSucceeded = true;
        } catch (authErr: unknown) {
          firebaseAuthSucceeded = false;
          firebaseAuthErrorCode =
            typeof authErr === "object" && authErr !== null && "code" in authErr
              ? String((authErr as { code?: unknown }).code || "")
              : "";
        }
      }

      if (selectedPortal === "owner") {
        const tenantEmail = cleanText(matchedTenant.ownerEmail);
        const tenantPhoneCompact = cleanCompact(matchedTenant.ownerPhone);
        const tenantName = cleanText(matchedTenant.schoolName);
        const tenantCodeCompact = cleanCompact(matchedTenant.tenantCode);
        const storedOwnerPin =
          readMergedSchoolValue(requestedCode, [
            "school_owner_pin",
            "school_admin_password",
          ]) || "";
        const adminStaffMatch = schoolStaff.find(
          (m) =>
            /owner|director|admin|head/i.test(m.role || "") &&
            (cleanText(m.email) === typedEmail ||
              cleanText(m.name) === typedEmail ||
              cleanText(m.idNumber) === typedEmail ||
              (typedCompact && cleanCompact(m.phone) === typedCompact))
        );
        const matchesSuperAdminOwner =
          (tenantEmail && typedEmail === tenantEmail) ||
          (tenantPhoneCompact && typedCompact === tenantPhoneCompact) ||
          (tenantName && typedEmail === tenantName) ||
          (tenantCodeCompact && typedCompact === tenantCodeCompact) ||
          typedEmail === "admin" ||
          typedEmail === "owner" ||
          typedEmail === "director";
        const expectedPass = String(
          matchedTenant.ownerPassword ||
            adminStaffMatch?.password ||
            storedOwnerPin ||
            ""
        ).trim();
        const localCredentialValid =
          Boolean(adminStaffMatch || matchesSuperAdminOwner) &&
          (!expectedPass || passcode.trim() === expectedPass);
        if (!firebaseAuthSucceeded && !localCredentialValid) {
          setErrorMsg(
            firebaseAuthErrorCode
              ? `${GENERIC_AUTH_ERROR} (${firebaseAuthErrorCode})`
              : GENERIC_AUTH_ERROR
          );
          return;
        }
        const ownerSession = {
          schoolId: canonicalSchoolId,
          tenantCode: matchedTenant.tenantCode,
          schoolName: identity.schoolName,
          userId: adminStaffMatch?.id || `owner_${matchedTenant.id}`,
          name:
            adminStaffMatch?.name ||
            matchedTenant.ownerEmail ||
            "School Director",
          role: adminStaffMatch?.role || "School Owner / Admin",
          email: adminStaffMatch?.email || matchedTenant.ownerEmail,
          phone: matchedTenant.ownerPhone || identity.phone,
          licenseStatus: matchedTenant.licenseStatus,
          loggedInAt: new Date().toISOString(),
        };
        writeLocalSession(`owner_session_${canonicalSchoolId}`, ownerSession);
        router.push(currentPortalDef.redirectPath(canonicalSchoolId));
        return;
      }

      if (selectedPortal === "teacher") {
        const matchedTeacher = schoolStaff.find(
          (m) => cleanText(m.email) === typedEmail
        );
        const registeredPassword = String(
          matchedTeacher?.password || ""
        ).trim();
        const localTeacherValid =
          Boolean(matchedTeacher) &&
          Boolean(registeredPassword) &&
          passcode.trim() === registeredPassword;
        if (!firebaseAuthSucceeded && !localTeacherValid) {
          if (!matchedTeacher && !firebaseAuthErrorCode) {
            setErrorMsg(
              `${GENERIC_AUTH_ERROR} (No teacher record loaded for "${canonicalSchoolId}"—check Firestore staff sync.)`
            );
          } else if (firebaseAuthErrorCode) {
            setErrorMsg(`${GENERIC_AUTH_ERROR} (${firebaseAuthErrorCode})`);
          } else {
            setErrorMsg(GENERIC_AUTH_ERROR);
          }
          return;
        }
        const resolvedLevelSet = new Set<LevelKey>();
        for (const rawLvl of matchedTeacher?.assignedLevels || []) {
          const parsed = parseLevelKey(rawLvl);
          if (parsed) resolvedLevelSet.add(parsed);
        }
        for (const cls of matchedTeacher?.assignedClasses || []) {
          const parsed = parseLevelKey(cls);
          if (parsed) resolvedLevelSet.add(parsed);
        }
        const mergedClasses = new Set<string>(
          matchedTeacher?.assignedClasses || []
        );
        const mergedSubjects = new Set<string>(
          matchedTeacher?.assignedSubjects || []
        );
        try {
          const rawAlloc = readMergedSchoolValue(requestedCode, [
            "school_teacher_allocations",
          ]);
          if (rawAlloc) {
            const parsedAlloc: unknown = JSON.parse(rawAlloc);
            if (Array.isArray(parsedAlloc)) {
              (parsedAlloc as TeacherAllocationRecord[])
                .filter(
                  (a) =>
                    (matchedTeacher &&
                      String(a.teacherId) === String(matchedTeacher.id)) ||
                    (matchedTeacher?.name &&
                      norm(String(a.teacherName || "")) ===
                        norm(matchedTeacher.name))
                )
                .forEach((a) => {
                  if (a.classStream) mergedClasses.add(String(a.classStream));
                  if (a.subjectName) mergedSubjects.add(String(a.subjectName));
                  const allocLvl = parseLevelKey(String(a.level || ""));
                  if (allocLvl) resolvedLevelSet.add(allocLvl);
                });
            }
          }
        } catch {
          // ignore malformed allocation cache
        }
        if (resolvedLevelSet.size === 0) {
          try {
            const rawLvls = readMergedSchoolValue(requestedCode, [
              "school_levels_v2",
            ]);
            if (rawLvls) {
              const parsedLvls = JSON.parse(rawLvls) as Record<
                string,
                { enabled?: boolean }
              >;
              (Object.keys(LEVEL_LABELS) as LevelKey[]).forEach((k) => {
                if (parsedLvls?.[k]?.enabled) resolvedLevelSet.add(k);
              });
            }
          } catch {
            // ignore malformed levels cache
          }
        }
        const teacherSession: TeacherSession = {
          schoolId: canonicalSchoolId,
          schoolName: identity.schoolName,
          teacherId: matchedTeacher?.id || `teacher_${typedEmail}`,
          teacherName: matchedTeacher?.name || rawEmail.split("@")[0] || "Teacher",
          role: matchedTeacher?.role || "Teacher",
          email: matchedTeacher?.email || rawEmail,
          phone: matchedTeacher?.phone || "",
          photoUrl: matchedTeacher?.photoUrl || "",
          signatureUrl: matchedTeacher?.signatureUrl || "",
          idNumber: matchedTeacher?.idNumber || "",
          assignedClasses: Array.from(mergedClasses),
          assignedLevels: Array.from(resolvedLevelSet),
          assignedSubjects: Array.from(mergedSubjects),
          loggedInAt: new Date().toISOString(),
        };
        const sessionPayload = teacherSession as unknown as Record<
          string,
          unknown
        >;
        writeLocalSession(
          `teacher_session_${canonicalSchoolId}`,
          sessionPayload
        );
        const routeSlugKey = norm(requestedCode).replace(/\s+/g, "");
        if (routeSlugKey && routeSlugKey !== canonicalSchoolId) {
          writeLocalSession(`teacher_session_${routeSlugKey}`, sessionPayload);
        }
        router.push(currentPortalDef.redirectPath(canonicalSchoolId));
        return;
      }

      const matchedStaff = schoolStaff.find(
        (m) => cleanText(m.email) === typedEmail
      );
      const expectedPass = String(matchedStaff?.password || "").trim();
      const localStaffValid =
        Boolean(matchedStaff) &&
        Boolean(expectedPass) &&
        passcode.trim() === expectedPass;
      if (!firebaseAuthSucceeded && !localStaffValid) {
        setErrorMsg(
          firebaseAuthErrorCode
            ? `${GENERIC_AUTH_ERROR} (${firebaseAuthErrorCode})`
            : GENERIC_AUTH_ERROR
        );
        return;
      }
      const deptSession = {
        schoolId: canonicalSchoolId,
        schoolName: identity.schoolName,
        portal: selectedPortal,
        staffId: matchedStaff?.id || `${selectedPortal}_${typedEmail}`,
        staffName: matchedStaff?.name || rawEmail.split("@")[0] || "Staff Member",
        email: matchedStaff?.email || rawEmail,
        role: matchedStaff?.role || currentPortalDef.label,
        photoUrl: matchedStaff?.photoUrl || "",
        idNumber: matchedStaff?.idNumber || "",
        loggedInAt: new Date().toISOString(),
      };
      writeLocalSession(
        `${selectedPortal}_session_${canonicalSchoolId}`,
        deptSession
      );
      router.push(currentPortalDef.redirectPath(canonicalSchoolId));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuperAdminSlug) {
    return null;
  }

  const shellBackgroundClass =
    "bg-slate-950 min-h-dvh text-white flex items-center justify-center p-2.5 sm:p-4";
  const boxSurfaceClass = "bg-[#0b1533]";

  const renderStyles = () => (
    <style>{`
      @keyframes borderOrbit {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      .moving-border-ring::before {
        content: "";
        position: absolute;
        inset: -120%;
        background: conic-gradient(
          from 0deg,
          transparent 0deg 60deg,
          #38bdf8 75deg 115deg,
          #a855f7 130deg 170deg,
          #ec4899 185deg 225deg,
          #10b981 240deg 280deg,
          #f59e0b 295deg 335deg,
          transparent 350deg 360deg
        );
        animation: borderOrbit 4.5s linear infinite;
        z-index: 0;
      }
    `}</style>
  );

  const renderFramedBox = (
    maxWidthClass: string,
    innerPaddingClass: string,
    children: React.ReactNode
  ) => (
    <div
      className={`moving-border-ring relative w-full ${maxWidthClass} rounded-3xl p-[4px] overflow-hidden shadow-2xl`}
    >
      <div
        className={`relative z-10 w-full h-full rounded-[20px] ${boxSurfaceClass} border-2 border-amber-300 ${innerPaddingClass}`}
      >
        {children}
      </div>
    </div>
  );

  if (isCheckingRegistry) {
    return (
      <div
        className={`${shellBackgroundClass} text-amber-300 text-xs font-black uppercase tracking-widest`}
      >
        {renderStyles()}
        Verifying School Portal...
      </div>
    );
  }

  if (!isRegisteredSchool || !matchedTenant) {
    return (
      <div className={shellBackgroundClass}>
        {renderStyles()}
        {renderFramedBox(
          "max-w-md",
          "p-5 space-y-2.5 text-center",
          <>
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-black uppercase tracking-widest">
              Portal Unavailable
            </div>
            <h1 className="text-lg font-black text-blue-400">
              School Portal Not Found
            </h1>
            <p className="text-xs text-slate-200 leading-snug">
              No active school matches{" "}
              <span className="font-mono font-bold text-amber-300">
                {requestedCode || "(empty)"}
              </span>
              .
            </p>
            <p className="text-xs text-slate-300 leading-relaxed pt-0.5">
              If you need a school portal, mail{" "}
              <a
                href={`mailto:${PORTAL_REQUEST_EMAIL}`}
                className="font-bold text-amber-300 underline hover:text-amber-200"
              >
                {PORTAL_REQUEST_EMAIL}
              </a>
              .
            </p>
          </>
        )}
      </div>
    );
  }

  const schoolInitials = identity.schoolName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 3)
    .join("")
    .toUpperCase();

  const renderSchoolHeader = (compact = false, showWelcome = false) => (
    <div className="flex flex-col items-center text-center space-y-1">
      <div
        className={
          compact
            ? "w-18 h-18 sm:w-20 sm:h-20 rounded-2xl bg-white p-1.5 border-2 border-amber-300 shadow-lg flex items-center justify-center overflow-hidden"
            : "w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white p-1 border-2 border-amber-300 shadow-md flex items-center justify-center overflow-hidden"
        }
      >
        {identity.logoUrl ? (
          <img
            src={identity.logoUrl}
            alt={identity.schoolName}
            className="w-full h-full object-contain"
          />
        ) : (
          <span
            className={
              compact
                ? "text-xl font-black text-indigo-950 tracking-wider"
                : "text-sm font-black text-indigo-950 tracking-wider"
            }
          >
            {schoolInitials || "SCH"}
          </span>
        )}
      </div>
      {showWelcome ? (
        <div className="space-y-0.5 pt-0.5">
          <p className="text-xs sm:text-sm font-extrabold text-amber-200 tracking-wide">
            Welcome to{" "}
            <span className="font-black text-amber-200">
              {identity.schoolName}
            </span>
            &apos;s Portal
          </p>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-blue-400 leading-tight">
            {identity.schoolName}
          </h1>
        </div>
      ) : (
        <h1 className="text-base sm:text-lg font-black uppercase tracking-tight text-blue-400 leading-tight">
          {identity.schoolName}
        </h1>
      )}
      {identity.motto && (
        <p className="text-[11px] font-bold italic text-amber-300 leading-tight line-clamp-2 px-2">
          &ldquo;{identity.motto}&rdquo;
        </p>
      )}
    </div>
  );

  if (!roleStepOpen) {
    return (
      <div className={shellBackgroundClass}>
        {renderStyles()}
        {renderFramedBox(
          "max-w-sm sm:max-w-md",
          "px-6 py-4 sm:py-5 space-y-3.5",
          <>
            {renderSchoolHeader(true, true)}
            {errorMsg && (
              <div className="p-2 rounded-xl bg-rose-950/85 border border-rose-400/60 text-rose-200 text-[11px] font-bold text-center">
                {errorMsg}
              </div>
            )}
            <button
              type="button"
              onClick={handleOpenRoles}
              className="w-full py-2.5 px-5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-widest shadow-lg transition transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              Login
            </button>
          </>
        )}
      </div>
    );
  }

  if (!selectedPortal) {
    return (
      <div className={shellBackgroundClass}>
        {renderStyles()}
        {renderFramedBox(
          "max-w-lg sm:max-w-xl",
          "px-4 py-3.5 sm:px-6 sm:py-4 space-y-2",
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-block text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-black/30 text-amber-200 border border-amber-300/40">
                Log in as
              </span>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setRoleStepOpen(false);
                }}
                className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] font-black uppercase tracking-wider text-white transition cursor-pointer"
              >
                ← Back
              </button>
            </div>
            {renderSchoolHeader(false, false)}
            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              {PORTAL_DEFINITIONS.map((portal) => (
                <button
                  key={portal.key}
                  type="button"
                  onClick={() => handleChoosePortal(portal.key)}
                  className={`p-2.5 sm:p-3 rounded-2xl bg-gradient-to-br ${portal.cardGradient} border-2 text-left shadow-lg transition transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs sm:text-sm font-black leading-tight">
                      {portal.label}
                    </span>
                    <span className="hidden sm:inline-block text-[9px] px-1.5 py-0.5 rounded-full font-black uppercase bg-black/20 text-current shrink-0">
                      {portal.badge}
                    </span>
                  </div>
                  <p className="text-[10px] mt-0.5 opacity-90 leading-snug font-medium line-clamp-1">
                    {portal.subtitle}
                  </p>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  const isFinanceTwoStep = selectedPortal === "finance";

  return (
    <div className={shellBackgroundClass}>
      {renderStyles()}
      {renderFramedBox(
        "max-w-sm sm:max-w-md",
        "px-5 py-3.5 sm:px-6 sm:py-4 space-y-2.5",
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-black/30 text-amber-200 border border-amber-300/40">
              {currentPortalDef.label}
            </span>
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                if (isFinanceTwoStep && financeStep === "verify") {
                  resetFinanceTwoStep();
                } else {
                  setSelectedPortal(null);
                  resetFinanceTwoStep();
                }
              }}
              className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-[10px] font-black uppercase tracking-wider text-white transition cursor-pointer"
            >
              {isFinanceTwoStep && financeStep === "verify"
                ? "← Email"
                : "← Roles"}
            </button>
          </div>
          {renderSchoolHeader(false, false)}
          {errorMsg && (
            <div className="p-2 rounded-xl bg-rose-950/90 border border-rose-400/60 text-rose-200 text-[11px] font-bold">
              {errorMsg}
            </div>
          )}
          <form onSubmit={handleSignIn} className="space-y-2">
            {isFinanceTwoStep ? (
              financeStep === "email" ? (
                <>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (errorMsg) setErrorMsg("");
                      }}
                      placeholder="Enter your registered email"
                      required
                      className="w-full px-3.5 py-2 rounded-xl border border-white/25 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none text-xs font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r ${currentPortalDef.buttonGradient} text-xs font-black uppercase tracking-wider shadow-lg hover:opacity-95 transition cursor-pointer`}
                  >
                    Continue
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={financePhoneInput}
                      onChange={(e) => {
                        setFinancePhoneInput(e.target.value);
                        if (errorMsg) setErrorMsg("");
                      }}
                      placeholder="0788888888"
                      required
                      className="w-full px-3.5 py-2 rounded-xl border border-white/25 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none text-xs font-bold"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPasscode((prev) => !prev)}
                        className="text-[10px] font-black text-amber-300 hover:underline cursor-pointer"
                      >
                        {showPasscode ? "Hide" : "Show"}
                      </button>
                    </div>
                    <input
                      type={showPasscode ? "text" : "password"}
                      value={passcode}
                      onChange={(e) => {
                        setPasscode(e.target.value);
                        if (errorMsg) setErrorMsg("");
                      }}
                      placeholder="Enter your password"
                      required
                      className="w-full px-3.5 py-2 rounded-xl border border-white/25 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none text-xs font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r ${currentPortalDef.buttonGradient} text-xs font-black uppercase tracking-wider shadow-lg hover:opacity-95 transition cursor-pointer`}
                  >
                    {isSubmitting ? "Verifying Access..." : "Login"}
                  </button>
                </>
              )
            ) : (
              <>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                    placeholder="Enter your email"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-white/25 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none text-xs font-bold"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-200">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPasscode((prev) => !prev)}
                      className="text-[10px] font-black text-amber-300 hover:underline cursor-pointer"
                    >
                      {showPasscode ? "Hide" : "Show"}
                    </button>
                  </div>
                  <input
                    type={showPasscode ? "text" : "password"}
                    value={passcode}
                    onChange={(e) => {
                      setPasscode(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                    placeholder="Enter your password"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-white/25 bg-slate-950/80 text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none text-xs font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r ${currentPortalDef.buttonGradient} text-xs font-black uppercase tracking-wider shadow-lg hover:opacity-95 transition cursor-pointer`}
                >
                  {isSubmitting ? "Verifying Access..." : "Login"}
                </button>
              </>
            )}
          </form>
        </>
      )}
    </div>
  );
}
