"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";

interface StaffMember {
  id: string;
  name: string;
  gender: "Male" | "Female";
  email: string;
  phone: string;
  password: string;
  role: string;
  assignedClassStream?: string;
  badgeExtraRole?: string;
  levels: LevelKey[];
  photoUrl?: string;
  signatureUrl?: string;
}

interface OtherEmployeeMember {
  id: string;
  fullName: string;
  gender: "Male" | "Female";
  phone: string;
  emailOrUsername: string;
  password: string;
  role: string;
  level: string;
  photoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface BadgeDisplayRules {
  showLogo: boolean;
  showMotto: boolean;
  showSlogan: boolean;
  showSchoolEmail: boolean;
  showLocation: boolean;
  showPhoto: boolean;
  showPosition: boolean;
  showLevel: boolean;
  showGender: boolean;
  showPhone: boolean;
  showStaffEmail: boolean;
  showStamp: boolean;
  showAcademicYear: boolean;
}

const DEFAULT_BADGE_RULES: BadgeDisplayRules = {
  showLogo: true,
  showMotto: true,
  showSlogan: true,
  showSchoolEmail: true,
  showLocation: true,
  showPhoto: true,
  showPosition: true,
  showLevel: true,
  showGender: true,
  showPhone: true,
  showStaffEmail: true,
  showStamp: true,
  showAcademicYear: true,
};

interface TeacherSubjectAllocation {
  id: string;
  teacherId: string;
  teacherName: string;
  level: LevelKey;
  classStream: string;
  subjectName: string;
}

interface ClassStreamConfig {
  id: string;
  level: LevelKey;
  name: string;
}

interface SubjectConfig {
  id: string;
  level: LevelKey;
  classStream: string;
  name: string;
}

interface LevelConfig {
  enabled: boolean;
  language: string;
  midtermsCount: "1" | "2" | "3";
}

const BADGE_EXECUTIVE_ROLES = [
  "None",
  "Director of Studies (DOS)",
  "Head Teacher (HT)",
  "Discipline Master",
  "Principal",
  "School Representative",
  "School Owner",
];

const DEFAULT_OTHER_ROLES = [
  "Accountant",
  "Bursar",
  "Gatekeeper",
  "Secretary",
  "Librarian",
  "Cleaner",
];

const LEVEL_METADATA: { key: LevelKey; title: string; badgeColor: string }[] = [
  { key: "nursery", title: "Nursery", badgeColor: "bg-pink-100 text-pink-900 border-pink-300" },
  { key: "primary", title: "Primary", badgeColor: "bg-indigo-100 text-indigo-900 border-indigo-300" },
  { key: "oLevel", title: "O-Level", badgeColor: "bg-amber-100 text-amber-900 border-amber-300" },
  { key: "aLevel", title: "A-Level", badgeColor: "bg-emerald-100 text-emerald-900 border-emerald-300" },
];

function formatTeacherName(raw: string): string {
  const parts = raw.trim().split(/\s+/);
  if (parts.length === 0) return "";
  const firstName = parts[0].toUpperCase();
  const rest = parts.slice(1).map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase());
  return [firstName, ...rest].join(" ");
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(trimmed);
}

function polishAndWhitenImage(file: File, callback: (processedBase64: string) => void) {
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        callback((event.target?.result as string) || "");
        return;
      }
      canvas.width = 400;
      canvas.height = 400;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const hRatio = canvas.width / img.width;
      const vRatio = canvas.height / img.height;
      const ratio = Math.max(hRatio, vRatio);
      const centerShiftX = (canvas.width - img.width * ratio) / 2;
      const centerShiftY = (canvas.height - img.height * ratio) / 2;
      ctx.drawImage(
        img,
        0,
        0,
        img.width,
        img.height,
        centerShiftX,
        centerShiftY,
        img.width * ratio,
        img.height * ratio
      );
      callback(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.src = event.target?.result as string;
  };
  reader.readAsDataURL(file);
}

function polishAndWhitenSignature(file: File, callback: (processedBase64: string) => void) {
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        callback((event.target?.result as string) || "");
        return;
      }
      canvas.width = 500;
      canvas.height = 200;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const pad = 16;
      const availW = canvas.width - pad * 2;
      const availH = canvas.height - pad * 2;
      const ratio = Math.min(availW / img.width, availH / img.height);
      const drawW = img.width * ratio;
      const drawH = img.height * ratio;
      const offsetX = (canvas.width - drawW) / 2;
      const offsetY = (canvas.height - drawH) / 2;
      ctx.drawImage(img, 0, 0, img.width, img.height, offsetX, offsetY, drawW, drawH);
      callback(canvas.toDataURL("image/png", 0.95));
    };
    img.src = event.target?.result as string;
  };
  reader.readAsDataURL(file);
}

function polishAndWhitenStamp(base64Input: string, callback: (processedBase64: string) => void) {
  if (!base64Input) {
    callback("");
    return;
  }
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      callback(base64Input);
      return;
    }
    canvas.width = 400;
    canvas.height = 400;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const hRatio = canvas.width / img.width;
    const vRatio = canvas.height / img.height;
    const ratio = Math.min(hRatio, vRatio) * 0.92;
    const centerShiftX = (canvas.width - img.width * ratio) / 2;
    const centerShiftY = (canvas.height - img.height * ratio) / 2;
    ctx.drawImage(
      img,
      0,
      0,
      img.width,
      img.height,
      centerShiftX,
      centerShiftY,
      img.width * ratio,
      img.height * ratio
    );
    callback(canvas.toDataURL("image/png", 0.95));
  };
  img.src = base64Input;
}

export default function StaffAssignmentsRoom() {
  const params = useParams();
  const schoolId = (
    decodeURIComponent(String(params?.schoolId || "ngs")).trim() || "ngs"
  ).toLowerCase();

  const [activeSubRoom, setActiveSubRoom] = useState<
    "directory" | "workloads" | "badges" | "employees"
  >("directory");

  const [enabledLevels, setEnabledLevels] = useState<Record<LevelKey, LevelConfig>>({
    nursery: { enabled: true, language: "English", midtermsCount: "1" },
    primary: { enabled: true, language: "Kinyarwanda", midtermsCount: "2" },
    oLevel: { enabled: false, language: "English", midtermsCount: "2" },
    aLevel: { enabled: false, language: "French", midtermsCount: "2" },
  });
  const [classStreams, setClassStreams] = useState<ClassStreamConfig[]>([]);
  const [subjects, setSubjects] = useState<SubjectConfig[]>([]);
  const [schoolSettings, setSchoolSettings] = useState({
    name: "New Generation School",
    motto: "Excellence and Integrity",
    slogan: "",
    location: "Kigali, Rwanda",
    phone1: "0788000000",
    email: "info@school.rw",
    academicYear: "2026-2027",
    logoUrl: "",
    stampUrl: "",
  });
  const [systemTheme, setSystemTheme] = useState<"light" | "dark" | "system">("light");
  const [globalViewMode, setGlobalViewMode] = useState<"small" | "medium" | "large">("medium");
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [allocations, setAllocations] = useState<TeacherSubjectAllocation[]>([]);

  // Sub-Room 4: Other Employees & Editable Custom School Roles state
  const [availableEmployeeRoles, setAvailableEmployeeRoles] = useState<string[]>(DEFAULT_OTHER_ROLES);
  const [newRoleInput, setNewRoleInput] = useState("");
  const [editingRoleOriginalName, setEditingRoleOriginalName] = useState<string | null>(null);
  const [editingRoleDraft, setEditingRoleDraft] = useState<string>("");
  const [deletingRoleName, setDeletingRoleName] = useState<string | null>(null);

  const [otherEmployees, setOtherEmployees] = useState<OtherEmployeeMember[]>([]);
  const [empFullName, setEmpFullName] = useState("");
  const [empGender, setEmpGender] = useState<"Male" | "Female">("Male");
  const [empPhone, setEmpPhone] = useState("07");
  const [empEmailOrUsername, setEmpEmailOrUsername] = useState("");
  const [empPassword, setEmpPassword] = useState("123456");
  const [empRole, setEmpRole] = useState(DEFAULT_OTHER_ROLES[0]);
  const [empLevel, setEmpLevel] = useState<string>("primary");
  const [empPhotoUrl, setEmpPhotoUrl] = useState("");

  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editEmployeeForm, setEditEmployeeForm] = useState<OtherEmployeeMember>({
    id: "",
    fullName: "",
    gender: "Male",
    phone: "",
    emailOrUsername: "",
    password: "",
    role: "",
    level: "primary",
    photoUrl: "",
  });
  const [deletingEmployee, setDeletingEmployee] = useState<OtherEmployeeMember | null>(null);

  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffGender, setNewStaffGender] = useState<"Male" | "Female">("Male");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("07");
  const [newStaffPassword, setNewStaffPassword] = useState("123456");
  const [newStaffRole, setNewStaffRole] = useState("Class Teacher");
  const [newStaffLevels, setNewStaffLevels] = useState<LevelKey[]>(["primary"]);
  const [newStaffClassStream, setNewStaffClassStream] = useState("");
  const [newStaffBadgeRole, setNewStaffBadgeRole] = useState("None");
  const [newStaffPhoto, setNewStaffPhoto] = useState("");
  const [newStaffSignature, setNewStaffSignature] = useState("");
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffForm, setEditStaffForm] = useState<StaffMember>({
    id: "",
    name: "",
    gender: "Male",
    email: "",
    phone: "",
    password: "",
    role: "Class Teacher",
    assignedClassStream: "",
    badgeExtraRole: "None",
    levels: ["primary"],
    photoUrl: "",
    signatureUrl: "",
  });

  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [selectedAllocLevel, setSelectedAllocLevel] = useState<LevelKey>("primary");
  const [selectedAllocClass, setSelectedAllocClass] = useState("");
  const [selectedAllocSubject, setSelectedAllocSubject] = useState("");
  const [badgeTheme, setBadgeTheme] = useState<string>("emerald");
  const [badgeRules, setBadgeRules] = useState<BadgeDisplayRules>(DEFAULT_BADGE_RULES);
  const [showColorPicker, setShowColorPicker] = useState<boolean>(false);
  const [badgeViewMode, setBadgeViewMode] = useState<"all" | "single">("all");
  const [focusedBadgeTeacherId, setFocusedBadgeTeacherId] = useState<string>("");
  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);
  const [deletingAllocation, setDeletingAllocation] = useState<TeacherSubjectAllocation | null>(
    null
  );
  const [successMessage, setSuccessMessage] = useState("");

  const persistStaffList = useCallback(
    async (nextStaff: StaffMember[], docToUpsert?: StaffMember) => {
      setStaffList(nextStaff);
      if (typeof window !== "undefined") {
        localStorage.setItem(`school_staff_directory_${schoolId}`, JSON.stringify(nextStaff));
        window.dispatchEvent(new Event("staffAssignmentsUpdated"));
      }
      try {
        if (docToUpsert) {
          await setDoc(doc(db, "schools", schoolId, "staff", docToUpsert.id), docToUpsert, {
            merge: true,
          });
        } else if (nextStaff.length > 0) {
          const batch = writeBatch(db);
          for (const member of nextStaff) {
            batch.set(doc(db, "schools", schoolId, "staff", member.id), member, { merge: true });
          }
          await batch.commit();
        }
      } catch {}
    },
    [schoolId]
  );

  const persistAllocationsList = useCallback(
    async (nextAllocations: TeacherSubjectAllocation[], docToUpsert?: TeacherSubjectAllocation) => {
      setAllocations(nextAllocations);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          `school_teacher_allocations_${schoolId}`,
          JSON.stringify(nextAllocations)
        );
        window.dispatchEvent(new Event("staffAssignmentsUpdated"));
      }
      try {
        if (docToUpsert) {
          await setDoc(
            doc(db, "schools", schoolId, "allocations", docToUpsert.id),
            docToUpsert,
            { merge: true }
          );
        } else if (nextAllocations.length > 0) {
          const batch = writeBatch(db);
          for (const item of nextAllocations) {
            batch.set(doc(db, "schools", schoolId, "allocations", item.id), item, {
              merge: true,
            });
          }
          await batch.commit();
        }
      } catch {}
    },
    [schoolId]
  );

  const persistEmployeeRoles = useCallback(
    async (nextRoles: string[]) => {
      setAvailableEmployeeRoles(nextRoles);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          `school_other_employee_roles_${schoolId}`,
          JSON.stringify(nextRoles)
        );
        window.dispatchEvent(new Event("staffAssignmentsUpdated"));
      }
      try {
        await setDoc(
          doc(db, "schools", schoolId, "settings", "otherEmployeeRoles"),
          { roles: nextRoles, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch {}
    },
    [schoolId]
  );

  const persistOtherEmployeesList = useCallback(
    async (nextEmployees: OtherEmployeeMember[], docToUpsert?: OtherEmployeeMember) => {
      setOtherEmployees(nextEmployees);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          `school_other_employees_${schoolId}`,
          JSON.stringify(nextEmployees)
        );
        window.dispatchEvent(new Event("staffAssignmentsUpdated"));
      }
      try {
        if (docToUpsert) {
          await setDoc(
            doc(db, "schools", schoolId, "otherEmployees", docToUpsert.id),
            docToUpsert,
            { merge: true }
          );
        } else if (nextEmployees.length > 0) {
          const batch = writeBatch(db);
          for (const emp of nextEmployees) {
            batch.set(doc(db, "schools", schoolId, "otherEmployees", emp.id), emp, {
              merge: true,
            });
          }
          await batch.commit();
        }
      } catch {}
    },
    [schoolId]
  );

  const syncBadgeSettings = useCallback(
    async (nextTheme: string, nextRules: BadgeDisplayRules) => {
      try {
        await setDoc(
          doc(db, "schools", schoolId, "settings", "staffBadges"),
          {
            badgeTheme: nextTheme,
            badgeRules: nextRules,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {}
    },
    [schoolId]
  );

  const loadTenantData = useCallback(() => {
    if (typeof window === "undefined") return;
    const savedLevels = localStorage.getItem(`school_levels_v2_${schoolId}`);
    const savedClasses = localStorage.getItem(`school_classes_${schoolId}`);
    const savedSubjects = localStorage.getItem(`school_subjects_${schoolId}`);
    const savedStaff = localStorage.getItem(`school_staff_directory_${schoolId}`);
    const savedAllocations = localStorage.getItem(`school_teacher_allocations_${schoolId}`);
    const savedRoles = localStorage.getItem(`school_other_employee_roles_${schoolId}`);
    const savedEmployees = localStorage.getItem(`school_other_employees_${schoolId}`);
    const savedTheme = localStorage.getItem(`school_system_theme_${schoolId}`);
    const savedViewMode = localStorage.getItem(`school_global_view_mode_${schoolId}`);
    const savedBadgeTheme = localStorage.getItem(`school_badge_theme_${schoolId}`);
    const savedBadgeRules = localStorage.getItem(`school_badge_visibility_${schoolId}`);
    if (savedTheme) setSystemTheme(savedTheme as any);
    if (savedViewMode) setGlobalViewMode(savedViewMode as any);
    if (savedBadgeTheme) setBadgeTheme(savedBadgeTheme);
    if (savedBadgeRules) {
      try {
        setBadgeRules({ ...DEFAULT_BADGE_RULES, ...JSON.parse(savedBadgeRules) });
      } catch (e) {}
    }
    if (savedLevels) {
      try {
        const parsedLvl = JSON.parse(savedLevels);
        setEnabledLevels(parsedLvl);
        const firstEnabled = LEVEL_METADATA.find((l) => parsedLvl[l.key]?.enabled);
        if (firstEnabled) {
          setNewStaffLevels([firstEnabled.key]);
          setSelectedAllocLevel(firstEnabled.key);
          setEmpLevel(firstEnabled.key);
        }
      } catch (e) {}
    }
    if (savedClasses) {
      try {
        const parsedClasses = JSON.parse(savedClasses);
        setClassStreams(parsedClasses);
        if (parsedClasses.length > 0) {
          setNewStaffClassStream(parsedClasses[0].name);
          setSelectedAllocClass(parsedClasses[0].name);
        }
      } catch (e) {}
    }
    if (savedSubjects) {
      try {
        const parsedSubs = JSON.parse(savedSubjects);
        setSubjects(parsedSubs);
        if (parsedSubs.length > 0) setSelectedAllocSubject(parsedSubs[0].name);
      } catch (e) {}
    }
    let parsedStaff: StaffMember[] = [];
    if (savedStaff) {
      try {
        parsedStaff = JSON.parse(savedStaff);
        setStaffList(parsedStaff);
      } catch (e) {}
    }
    if (savedAllocations) {
      try {
        setAllocations(JSON.parse(savedAllocations));
      } catch (e) {}
    }
    if (savedRoles) {
      try {
        const r = JSON.parse(savedRoles);
        if (Array.isArray(r) && r.length > 0) {
          setAvailableEmployeeRoles(r);
          setEmpRole((prev) => (r.includes(prev) ? prev : r[0]));
        }
      } catch (e) {}
    }
    let parsedEmployees: OtherEmployeeMember[] = [];
    if (savedEmployees) {
      try {
        const emp = JSON.parse(savedEmployees);
        if (Array.isArray(emp)) {
          parsedEmployees = emp.map((item: any) => ({
            id: String(item.id || ""),
            fullName: String(item.fullName || item.name || ""),
            gender: item.gender === "Female" ? "Female" : "Male",
            phone: String(item.phone || ""),
            emailOrUsername: String(item.emailOrUsername || item.email || ""),
            password: String(item.password || item.passwordOrInviteNote || "123456"),
            role: String(item.role || "Employee"),
            level: String(item.level || item.departmentOrNotes || "primary"),
            photoUrl: item.photoUrl ? String(item.photoUrl) : "",
            createdAt: item.createdAt ? String(item.createdAt) : "",
            updatedAt: item.updatedAt ? String(item.updatedAt) : "",
          }));
          setOtherEmployees(parsedEmployees);
        }
      } catch (e) {}
    }
    setFocusedBadgeTeacherId((prev) => {
      if (prev) return prev;
      if (parsedStaff.length > 0) return parsedStaff[0].id;
      if (parsedEmployees.length > 0) return `emp_${parsedEmployees[0].id}`;
      return "";
    });
    const sName = localStorage.getItem(`school_name_${schoolId}`) || "New Generation School";
    const sMotto =
      localStorage.getItem(`school_motto_${schoolId}`) || "Excellence and Integrity in Education";
    const sSlogan = localStorage.getItem(`school_slogan_${schoolId}`) || "";
    const sYear = localStorage.getItem(`school_academic_year_${schoolId}`) || "2026-2027";
    const sPhone1 = localStorage.getItem(`school_phone1_${schoolId}`) || "+250 788 000 000";
    const sEmail = localStorage.getItem(`school_email_${schoolId}`) || `${schoolId}@school.rw`;
    const loc1 = localStorage.getItem(`school_loc1_${schoolId}`) || "";
    const loc2 = localStorage.getItem(`school_loc2_${schoolId}`) || "";
    const loc3 = localStorage.getItem(`school_loc3_${schoolId}`) || "";
    const loc4 = localStorage.getItem(`school_loc4_${schoolId}`) || "";
    const fullLocation = [loc1, loc2, loc3, loc4].filter(Boolean).join(", ") || "Rwanda";
    const sLogo = localStorage.getItem(`school_logo_base64_${schoolId}`) || "";
    const rawStamp = localStorage.getItem(`school_stamp_base64_${schoolId}`) || "";
    if (rawStamp) {
      polishAndWhitenStamp(rawStamp, (polishedStamp) => {
        setSchoolSettings({
          name: sName,
          motto: sMotto,
          slogan: sSlogan,
          location: fullLocation,
          phone1: sPhone1,
          email: sEmail,
          academicYear: sYear,
          logoUrl: sLogo,
          stampUrl: polishedStamp,
        });
      });
    } else {
      setSchoolSettings({
        name: sName,
        motto: sMotto,
        slogan: sSlogan,
        location: fullLocation,
        phone1: sPhone1,
        email: sEmail,
        academicYear: sYear,
        logoUrl: sLogo,
        stampUrl: "",
      });
    }
  }, [schoolId]);

  useEffect(() => {
    loadTenantData();
    const handleUpdate = () => {
      loadTenantData();
    };
    window.addEventListener("schoolSettingsUpdated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    window.addEventListener("focus", handleUpdate);

    getDoc(doc(db, "schools", schoolId, "settings", "staffBadges"))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.badgeTheme === "string") {
          setBadgeTheme(data.badgeTheme);
          localStorage.setItem(`school_badge_theme_${schoolId}`, data.badgeTheme);
        }
        if (data.badgeRules && typeof data.badgeRules === "object") {
          const mergedRules = { ...DEFAULT_BADGE_RULES, ...data.badgeRules };
          setBadgeRules(mergedRules);
          localStorage.setItem(`school_badge_visibility_${schoolId}`, JSON.stringify(mergedRules));
        }
      })
      .catch(() => {});

    getDoc(doc(db, "schools", schoolId, "settings", "otherEmployeeRoles"))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (Array.isArray(data.roles) && data.roles.length > 0) {
          setAvailableEmployeeRoles(data.roles);
          setEmpRole((prev) => (data.roles.includes(prev) ? prev : data.roles[0]));
          localStorage.setItem(
            `school_other_employee_roles_${schoolId}`,
            JSON.stringify(data.roles)
          );
        }
      })
      .catch(() => {});

    const unsubStaff = onSnapshot(
      collection(db, "schools", schoolId, "staff"),
      (snap) => {
        if (snap.empty) return;
        const remoteStaff: StaffMember[] = snap.docs.map((d) => {
          const raw = d.data() as any;
          return {
            id: String(raw.id || d.id),
            name: String(raw.name || ""),
            gender: raw.gender === "Female" ? "Female" : "Male",
            email: String(raw.email || ""),
            phone: String(raw.phone || ""),
            password: String(raw.password || "123456"),
            role: String(raw.role || "Class Teacher"),
            assignedClassStream: raw.assignedClassStream ? String(raw.assignedClassStream) : undefined,
            badgeExtraRole: raw.badgeExtraRole ? String(raw.badgeExtraRole) : "None",
            levels: Array.isArray(raw.levels) && raw.levels.length > 0 ? raw.levels : ["primary"],
            photoUrl: raw.photoUrl ? String(raw.photoUrl) : "",
            signatureUrl: raw.signatureUrl ? String(raw.signatureUrl) : "",
          };
        });
        setStaffList(remoteStaff);
        setFocusedBadgeTeacherId((prev) => prev || remoteStaff[0]?.id || "");
        localStorage.setItem(`school_staff_directory_${schoolId}`, JSON.stringify(remoteStaff));
      },
      () => {}
    );

    const unsubAlloc = onSnapshot(
      collection(db, "schools", schoolId, "allocations"),
      (snap) => {
        if (snap.empty) return;
        const remoteAlloc: TeacherSubjectAllocation[] = snap.docs.map((d) => {
          const raw = d.data() as any;
          const lvlKey: LevelKey =
            raw.level === "nursery" ||
            raw.level === "primary" ||
            raw.level === "oLevel" ||
            raw.level === "aLevel"
              ? raw.level
              : "primary";
          return {
            id: String(raw.id || d.id),
            teacherId: String(raw.teacherId || ""),
            teacherName: String(raw.teacherName || ""),
            level: lvlKey,
            classStream: String(raw.classStream || ""),
            subjectName: String(raw.subjectName || ""),
          };
        });
        setAllocations(remoteAlloc);
        localStorage.setItem(`school_teacher_allocations_${schoolId}`, JSON.stringify(remoteAlloc));
      },
      () => {}
    );

    const unsubEmployees = onSnapshot(
      collection(db, "schools", schoolId, "otherEmployees"),
      (snap) => {
        if (snap.empty) return;
        const remoteEmps: OtherEmployeeMember[] = snap.docs.map((d) => {
          const raw = d.data() as any;
          return {
            id: String(raw.id || d.id),
            fullName: String(raw.fullName || raw.name || ""),
            gender: raw.gender === "Female" ? "Female" : "Male",
            phone: String(raw.phone || ""),
            emailOrUsername: String(raw.emailOrUsername || raw.email || ""),
            password: String(raw.password || raw.passwordOrInviteNote || "123456"),
            role: String(raw.role || "Employee"),
            level: String(raw.level || raw.departmentOrNotes || "primary"),
            photoUrl: raw.photoUrl ? String(raw.photoUrl) : "",
            createdAt: raw.createdAt ? String(raw.createdAt) : "",
            updatedAt: raw.updatedAt ? String(raw.updatedAt) : "",
          };
        });
        setOtherEmployees(remoteEmps);
        localStorage.setItem(`school_other_employees_${schoolId}`, JSON.stringify(remoteEmps));
      },
      () => {}
    );

    return () => {
      window.removeEventListener("schoolSettingsUpdated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      window.removeEventListener("focus", handleUpdate);
      unsubStaff();
      unsubAlloc();
      unsubEmployees();
    };
  }, [loadTenantData, schoolId]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      if (systemTheme === "dark") {
        root.classList.add("dark");
      } else if (systemTheme === "light") {
        root.classList.remove("dark");
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        if (prefersDark) root.classList.add("dark");
        else root.classList.remove("dark");
      }
      root.classList.remove("text-xs", "text-sm", "text-base");
      if (globalViewMode === "small") root.style.fontSize = "13px";
      else if (globalViewMode === "large") root.style.fontSize = "17px";
      else root.style.fontSize = "15px";
    }
  }, [systemTheme, globalViewMode]);

  const activeLevelsList = LEVEL_METADATA.filter((lvl) => enabledLevels[lvl.key]?.enabled);
  const availableClassesForNewStaff = classStreams.filter((c) => newStaffLevels.includes(c.level));

  useEffect(() => {
    if (activeLevelsList.length > 0) {
      const validKeys = [...activeLevelsList.map((l) => l.key), "all"];
      if (!validKeys.includes(empLevel)) {
        setEmpLevel(activeLevelsList[0].key);
      }
    }
  }, [activeLevelsList, empLevel]);

  useEffect(() => {
    if (availableClassesForNewStaff.length > 0) {
      if (!availableClassesForNewStaff.some((c) => c.name === newStaffClassStream)) {
        setNewStaffClassStream(availableClassesForNewStaff[0].name);
      }
    } else {
      setNewStaffClassStream("");
    }
  }, [newStaffLevels, classStreams, newStaffClassStream]);

  useEffect(() => {
    const classesForLevel = classStreams.filter((c) => c.level === selectedAllocLevel);
    if (classesForLevel.length > 0) {
      if (!classesForLevel.some((c) => c.name === selectedAllocClass)) {
        setSelectedAllocClass(classesForLevel[0].name);
      }
    } else {
      setSelectedAllocClass("");
    }
  }, [selectedAllocLevel, classStreams, selectedAllocClass]);

  const subjectsForAllocClass = subjects.filter(
    (s) => s.level === selectedAllocLevel && s.classStream === selectedAllocClass
  );
  const teachersForSelectedLevel = staffList.filter(
    (t) => t.levels && t.levels.includes(selectedAllocLevel)
  );

  const getLevelDisplayTitle = (lvlVal: string) => {
    if (!lvlVal) return "PRIMARY";
    if (lvlVal === "all") return "ALL LEVELS";
    const found = LEVEL_METADATA.find((m) => m.key === lvlVal);
    return found ? found.title.toUpperCase() : lvlVal.toUpperCase();
  };

  // Unified list for ID cards: Teachers + Other Employees
  const allBadgeCards = [
    ...staffList.map((st) => {
      const displayRoleOnBadge =
        st.badgeExtraRole && st.badgeExtraRole !== "None" ? st.badgeExtraRole : st.role;
      let singleBadgeLevel = "PRIMARY";
      if (st.role === "Class Teacher" && st.assignedClassStream) {
        const matchedClass = classStreams.find((c) => c.name === st.assignedClassStream);
        if (matchedClass) {
          singleBadgeLevel = matchedClass.level.toUpperCase();
        } else if (st.levels && st.levels.length > 0) {
          singleBadgeLevel = st.levels[0].toUpperCase();
        }
      } else if (st.levels && st.levels.length > 0) {
        singleBadgeLevel = st.levels[0].toUpperCase();
      }
      return {
        id: st.id,
        name: st.name,
        gender: st.gender,
        phone: st.phone,
        email: st.email,
        roleLabel: displayRoleOnBadge,
        levelLabel: singleBadgeLevel,
        photoUrl: st.photoUrl || "",
        categoryBadge: "STAFF",
      };
    }),
    ...otherEmployees.map((emp) => ({
      id: `emp_${emp.id}`,
      name: emp.fullName,
      gender: emp.gender,
      phone: emp.phone,
      email: emp.emailOrUsername,
      roleLabel: emp.role,
      levelLabel: getLevelDisplayTitle(emp.level),
      photoUrl: emp.photoUrl || "",
      categoryBadge: emp.role.toUpperCase(),
    })),
  ];

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (file) {
      polishAndWhitenImage(file, (polishedBase64) => {
        if (isEdit) {
          setEditStaffForm((prev) => ({ ...prev, photoUrl: polishedBase64 }));
        } else {
          setNewStaffPhoto(polishedBase64);
        }
      });
    }
  };

  const handleEmployeePhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    isEdit = false
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      polishAndWhitenImage(file, (polishedBase64) => {
        if (isEdit) {
          setEditEmployeeForm((prev) => ({ ...prev, photoUrl: polishedBase64 }));
        } else {
          setEmpPhotoUrl(polishedBase64);
        }
      });
    }
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (file) {
      polishAndWhitenSignature(file, (polishedBase64) => {
        if (isEdit) {
          setEditStaffForm((prev) => ({ ...prev, signatureUrl: polishedBase64 }));
        } else {
          setNewStaffSignature(polishedBase64);
        }
      });
    }
  };

  const handleSelectTheme = (themeKey: string) => {
    setBadgeTheme(themeKey);
    setShowColorPicker(false);
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_badge_theme_${schoolId}`, themeKey);
    }
    syncBadgeSettings(themeKey, badgeRules);
    setSuccessMessage("Badge color theme successfully saved!");
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const toggleBadgeRule = (key: keyof BadgeDisplayRules) => {
    setBadgeRules((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (typeof window !== "undefined") {
        localStorage.setItem(`school_badge_visibility_${schoolId}`, JSON.stringify(next));
      }
      syncBadgeSettings(badgeTheme, next);
      return next;
    });
  };

  const handleToggleNewStaffLevel = (lvlKey: LevelKey) => {
    if (newStaffLevels.includes(lvlKey)) {
      if (newStaffLevels.length > 1) {
        setNewStaffLevels(newStaffLevels.filter((l) => l !== lvlKey));
      }
    } else {
      setNewStaffLevels([...newStaffLevels, lvlKey]);
    }
  };

  const handleToggleEditStaffLevel = (lvlKey: LevelKey) => {
    const current = editStaffForm.levels || [];
    if (current.includes(lvlKey)) {
      if (current.length > 1) {
        setEditStaffForm({ ...editStaffForm, levels: current.filter((l) => l !== lvlKey) });
      }
    } else {
      setEditStaffForm({ ...editStaffForm, levels: [...current, lvlKey] });
    }
  };

  const handleRegisterStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim()) {
      alert("Please enter the staff member's name.");
      return;
    }
    const phoneTrimmed = newStaffPhone.trim();
    if (!phoneTrimmed.startsWith("07")) {
      alert("Phone number must start with 07...");
      return;
    }
    const emailToUse = newStaffEmail.trim();
    if (emailToUse && !isValidEmail(emailToUse)) {
      alert("Please enter a valid email address.");
      return;
    }
    let finalLevels = newStaffLevels;
    if (newStaffRole === "Class Teacher" && newStaffClassStream) {
      const matchedStream = classStreams.find((c) => c.name === newStaffClassStream);
      if (matchedStream && !finalLevels.includes(matchedStream.level)) {
        finalLevels = [...finalLevels, matchedStream.level];
      }
    }
    const formattedName = formatTeacherName(newStaffName);
    const newStaff: StaffMember = {
      id: Date.now().toString(),
      name: formattedName,
      gender: newStaffGender,
      email: emailToUse || `${formattedName.toLowerCase().replace(/\s+/g, ".")}@school.rw`,
      phone: phoneTrimmed,
      password: newStaffPassword.trim() || "123456",
      role: newStaffRole,
      assignedClassStream: newStaffRole === "Class Teacher" ? newStaffClassStream : undefined,
      badgeExtraRole: newStaffBadgeRole,
      levels: finalLevels,
      photoUrl: newStaffPhoto,
      signatureUrl: newStaffSignature,
    };
    const updated = [...staffList, newStaff];
    await persistStaffList(updated, newStaff);
    if (staffList.length === 0 && otherEmployees.length === 0) {
      setFocusedBadgeTeacherId(newStaff.id);
    }
    setNewStaffName("");
    setNewStaffEmail("");
    setNewStaffPhone("07");
    setNewStaffPassword("123456");
    setNewStaffPhoto("");
    setNewStaffSignature("");
    setSuccessMessage(`Successfully registered ${newStaff.name}!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleStartEditStaff = (st: StaffMember) => {
    setEditingStaffId(st.id);
    setEditStaffForm({
      ...st,
      gender: st.gender || "Male",
      role: st.role || "Class Teacher",
      assignedClassStream: st.assignedClassStream || "",
      badgeExtraRole: st.badgeExtraRole || "None",
      levels: st.levels && st.levels.length > 0 ? st.levels : ["primary"],
      photoUrl: st.photoUrl || "",
      signatureUrl: st.signatureUrl || "",
    });
  };

  const handleSaveEditStaff = async (id: string) => {
    if (!editStaffForm.name.trim()) {
      alert("Staff name cannot be empty.");
      return;
    }
    let finalLevels = editStaffForm.levels;
    if (editStaffForm.role === "Class Teacher" && editStaffForm.assignedClassStream) {
      const matchedStream = classStreams.find((c) => c.name === editStaffForm.assignedClassStream);
      if (matchedStream && !finalLevels.includes(matchedStream.level)) {
        finalLevels = [...finalLevels, matchedStream.level];
      }
    }
    const formattedName = formatTeacherName(editStaffForm.name);
    const updatedForm: StaffMember = {
      ...editStaffForm,
      name: formattedName,
      assignedClassStream:
        editStaffForm.role === "Class Teacher" ? editStaffForm.assignedClassStream : undefined,
      badgeExtraRole: editStaffForm.badgeExtraRole || "None",
      levels: finalLevels,
    };
    const updated = staffList.map((s) => (s.id === id ? updatedForm : s));
    await persistStaffList(updated, updatedForm);
    setEditingStaffId(null);
    setSuccessMessage(`Successfully updated ${formattedName}!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  // Sub-Room 4 Handlers: Editable Custom Roles & Other Employees
  const handleAddCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoleInput.trim();
    if (!trimmed) {
      alert("Please type a role name (for example: Gatekeeper, Accountant, Cook).");
      return;
    }
    const exists = availableEmployeeRoles.some(
      (r) => r.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      alert(`Role "${trimmed}" already exists in the school roles list.`);
      return;
    }
    const nextRoles = [...availableEmployeeRoles, trimmed];
    await persistEmployeeRoles(nextRoles);
    setEmpRole(trimmed);
    setNewRoleInput("");
    setSuccessMessage(`Added role "${trimmed}"!`);
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const handleSaveEditedRole = async () => {
    if (!editingRoleOriginalName) return;
    const oldName = editingRoleOriginalName;
    const trimmedNew = editingRoleDraft.trim();

    if (!trimmedNew) {
      alert("Role name cannot be empty.");
      return;
    }

    const duplicate = availableEmployeeRoles.some(
      (r) => r.toLowerCase() === trimmedNew.toLowerCase() && r !== oldName
    );
    if (duplicate) {
      alert(`Role "${trimmedNew}" already exists.`);
      return;
    }

    const nextRoles = availableEmployeeRoles.map((r) => (r === oldName ? trimmedNew : r));
    await persistEmployeeRoles(nextRoles);

    if (empRole === oldName) {
      setEmpRole(trimmedNew);
    }
    if (editEmployeeForm.role === oldName) {
      setEditEmployeeForm((prev) => ({ ...prev, role: trimmedNew }));
    }

    const hasAffectedEmployees = otherEmployees.some((emp) => emp.role === oldName);
    if (hasAffectedEmployees) {
      const updatedEmployees = otherEmployees.map((emp) =>
        emp.role === oldName
          ? { ...emp, role: trimmedNew, updatedAt: new Date().toISOString() }
          : emp
      );
      await persistOtherEmployeesList(updatedEmployees);
    }

    setEditingRoleOriginalName(null);
    setEditingRoleDraft("");
    setSuccessMessage(`Updated role "${oldName}" to "${trimmedNew}"!`);
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const confirmDeleteRole = async () => {
    if (!deletingRoleName) return;
    const roleToRemove = deletingRoleName;
    const nextRoles = availableEmployeeRoles.filter((r) => r !== roleToRemove);
    await persistEmployeeRoles(nextRoles);
    if (empRole === roleToRemove) {
      setEmpRole(nextRoles[0] || "Employee");
    }
    setDeletingRoleName(null);
    setSuccessMessage(`Removed role "${roleToRemove}" from available roles.`);
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const handleRegisterOtherEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empFullName.trim()) {
      alert("Please enter the employee's full name.");
      return;
    }
    const phoneTrimmed = empPhone.trim();
    if (!phoneTrimmed) {
      alert("Please enter the employee's phone number.");
      return;
    }
    const loginTrimmed = empEmailOrUsername.trim();
    if (!loginTrimmed) {
      alert("Please enter an email or username.");
      return;
    }
    const chosenRole = empRole.trim() || availableEmployeeRoles[0] || "Employee";
    const chosenLevel = empLevel || activeLevelsList[0]?.key || "primary";
    const nowIso = new Date().toISOString();
    const formattedName = formatTeacherName(empFullName);
    const created: OtherEmployeeMember = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      fullName: formattedName,
      gender: empGender,
      phone: phoneTrimmed,
      emailOrUsername: loginTrimmed,
      password: empPassword.trim() || "123456",
      role: chosenRole,
      level: chosenLevel,
      photoUrl: empPhotoUrl,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextList = [...otherEmployees, created];
    await persistOtherEmployeesList(nextList, created);
    setFocusedBadgeTeacherId((prev) => prev || `emp_${created.id}`);
    setEmpFullName("");
    setEmpPhone("07");
    setEmpEmailOrUsername("");
    setEmpPassword("123456");
    setEmpPhotoUrl("");
    setSuccessMessage(`Successfully registered ${created.fullName} (${created.role})!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleStartEditEmployee = (emp: OtherEmployeeMember) => {
    setEditingEmployeeId(emp.id);
    setEditEmployeeForm({
      ...emp,
      gender: emp.gender || "Male",
      password: emp.password || "123456",
      level: emp.level || activeLevelsList[0]?.key || "primary",
      photoUrl: emp.photoUrl || "",
    });
  };

  const handleSaveEditEmployee = async (id: string) => {
    if (!editEmployeeForm.fullName.trim()) {
      alert("Employee full name cannot be empty.");
      return;
    }
    if (!editEmployeeForm.role.trim()) {
      alert("Employee role cannot be empty.");
      return;
    }
    const nowIso = new Date().toISOString();
    const formattedName = formatTeacherName(editEmployeeForm.fullName);
    const updatedEmp: OtherEmployeeMember = {
      ...editEmployeeForm,
      fullName: formattedName,
      role: editEmployeeForm.role.trim(),
      level: editEmployeeForm.level || activeLevelsList[0]?.key || "primary",
      password: editEmployeeForm.password.trim() || "123456",
      updatedAt: nowIso,
    };
    const nextList = otherEmployees.map((item) => (item.id === id ? updatedEmp : item));
    await persistOtherEmployeesList(nextList, updatedEmp);
    setEditingEmployeeId(null);
    setSuccessMessage(`Successfully updated ${updatedEmp.fullName}!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const confirmDeleteEmployee = async () => {
    if (!deletingEmployee) return;
    const target = deletingEmployee;
    const nextList = otherEmployees.filter((item) => item.id !== target.id);
    setOtherEmployees(nextList);
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_other_employees_${schoolId}`, JSON.stringify(nextList));
      window.dispatchEvent(new Event("staffAssignmentsUpdated"));
    }
    try {
      await deleteDoc(doc(db, "schools", schoolId, "otherEmployees", target.id));
    } catch {}
    setDeletingEmployee(null);
    setSuccessMessage(`Removed ${target.fullName} from Other Employees.`);
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const handleAssignSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacherId || !selectedAllocClass || !selectedAllocSubject) {
      alert("Please select teacher, class stream, and subject.");
      return;
    }
    const teacherObj = staffList.find((s) => s.id === selectedTeacherId);
    if (!teacherObj) return;
    const exists = allocations.some(
      (a) =>
        a.teacherId === teacherObj.id &&
        a.classStream === selectedAllocClass &&
        a.subjectName === selectedAllocSubject
    );
    if (exists) {
      alert(
        `${teacherObj.name} is already assigned to teach ${selectedAllocSubject} in ${selectedAllocClass}.`
      );
      return;
    }
    const newAlloc: TeacherSubjectAllocation = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      teacherId: teacherObj.id,
      teacherName: teacherObj.name,
      level: selectedAllocLevel,
      classStream: selectedAllocClass,
      subjectName: selectedAllocSubject,
    };
    const updated = [...allocations, newAlloc];
    await persistAllocationsList(updated, newAlloc);
    if (!teacherObj.levels.includes(selectedAllocLevel)) {
      const updatedTeacher: StaffMember = {
        ...teacherObj,
        levels: [...teacherObj.levels, selectedAllocLevel],
      };
      const updatedStaff = staffList.map((st) =>
        st.id === teacherObj.id ? updatedTeacher : st
      );
      await persistStaffList(updatedStaff, updatedTeacher);
    }
    setSuccessMessage(`Successfully assigned ${teacherObj.name}!`);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const confirmDeleteStaff = async () => {
    if (!deletingStaff) return;
    const removedMember = deletingStaff;
    const updatedStaff = staffList.filter((s) => s.id !== removedMember.id);
    const removedAllocs = allocations.filter((a) => a.teacherId === removedMember.id);
    const updatedAllocations = allocations.filter((a) => a.teacherId !== removedMember.id);
    setStaffList(updatedStaff);
    setAllocations(updatedAllocations);
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_staff_directory_${schoolId}`, JSON.stringify(updatedStaff));
      localStorage.setItem(
        `school_teacher_allocations_${schoolId}`,
        JSON.stringify(updatedAllocations)
      );
      window.dispatchEvent(new Event("staffAssignmentsUpdated"));
    }
    try {
      await deleteDoc(doc(db, "schools", schoolId, "staff", removedMember.id));
      for (const ra of removedAllocs) {
        await deleteDoc(doc(db, "schools", schoolId, "allocations", ra.id));
      }
    } catch {}
    setDeletingStaff(null);
  };

  const confirmDeleteAllocation = async () => {
    if (!deletingAllocation) return;
    const targetId = deletingAllocation.id;
    const updated = allocations.filter((a) => a.id !== targetId);
    setAllocations(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_teacher_allocations_${schoolId}`, JSON.stringify(updated));
      window.dispatchEvent(new Event("staffAssignmentsUpdated"));
    }
    try {
      await deleteDoc(doc(db, "schools", schoolId, "allocations", targetId));
    } catch {}
    setDeletingAllocation(null);
  };

  const handleSaveAll = async () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(`school_staff_directory_${schoolId}`, JSON.stringify(staffList));
      localStorage.setItem(`school_teacher_allocations_${schoolId}`, JSON.stringify(allocations));
      localStorage.setItem(`school_other_employees_${schoolId}`, JSON.stringify(otherEmployees));
      localStorage.setItem(
        `school_other_employee_roles_${schoolId}`,
        JSON.stringify(availableEmployeeRoles)
      );
      localStorage.setItem(`school_badge_visibility_${schoolId}`, JSON.stringify(badgeRules));
      window.dispatchEvent(new Event("staffAssignmentsUpdated"));
    }
    try {
      await syncBadgeSettings(badgeTheme, badgeRules);
      await setDoc(
        doc(db, "schools", schoolId, "settings", "otherEmployeeRoles"),
        { roles: availableEmployeeRoles, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      const batch = writeBatch(db);
      for (const member of staffList) {
        batch.set(doc(db, "schools", schoolId, "staff", member.id), member, { merge: true });
      }
      for (const item of allocations) {
        batch.set(doc(db, "schools", schoolId, "allocations", item.id), item, { merge: true });
      }
      for (const emp of otherEmployees) {
        batch.set(doc(db, "schools", schoolId, "otherEmployees", emp.id), emp, { merge: true });
      }
      await batch.commit();
    } catch {}
    setSuccessMessage("All changes successfully saved!");
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handlePrintAllBadges = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const cardsHtml = allBadgeCards
      .map((card) => {
        const el = document.getElementById(`horizontal-badge-${card.id}`);
        return el ? `<div style="margin: 20px; page-break-inside: avoid;">${el.outerHTML}</div>` : "";
      })
      .join("");
    printWindow.document.write(`
      <html>
        <head>
          <title>Staff ID Cards - ${schoolSettings.name}</title>
          <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
          <style>
            @media print {
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; margin: 0; padding: 20px; display: flex; flex-wrap: wrap; justify-content: center; gap: 20px; }
            }
            body { font-family: sans-serif; background: #f8fafc; padding: 20px; display: flex; flex-wrap: wrap; justify-content: center; gap: 20px; }
          </style>
        </head>
        <body>
          ${cardsHtml}
          <script>
            window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 300); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintSingleBadge = (memberId: string) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const cardElement = document.getElementById(`horizontal-badge-${memberId}`);
    if (!cardElement) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Staff ID Badge - ${schoolSettings.name}</title>
          <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
          <style>
            @media print {
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; }
            }
          </style>
        </head>
        <body class="p-4 flex justify-center items-center bg-slate-50">
          ${cardElement.outerHTML}
          <script>
            window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 300); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const badgeThemes: Record<string, { header: string; accent: string; bgCard: string }> = {
    emerald: {
      header: "bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-emerald-800",
    },
    navy: {
      header: "bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-blue-950",
    },
    indigo: {
      header: "bg-gradient-to-r from-indigo-950 via-indigo-900 to-purple-900 text-white",
      accent: "text-cyan-300",
      bgCard: "bg-white border-indigo-900",
    },
    crimson: {
      header: "bg-gradient-to-r from-rose-950 via-rose-900 to-red-900 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-rose-900",
    },
    slate: {
      header: "bg-gradient-to-r from-slate-900 via-slate-800 to-zinc-900 text-white",
      accent: "text-amber-400",
      bgCard: "bg-white border-slate-800",
    },
    amber: {
      header: "bg-gradient-to-r from-amber-950 via-amber-900 to-yellow-900 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-amber-800",
    },
    teal: {
      header: "bg-gradient-to-r from-teal-950 via-teal-900 to-cyan-900 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-teal-800",
    },
    purple: {
      header: "bg-gradient-to-r from-purple-950 via-purple-900 to-violet-900 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-purple-900",
    },
    cyan: {
      header: "bg-gradient-to-r from-cyan-950 via-sky-900 to-blue-900 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-cyan-800",
    },
    black: {
      header: "bg-gradient-to-r from-black via-zinc-900 to-neutral-900 text-white",
      accent: "text-amber-400",
      bgCard: "bg-white border-black",
    },
    royalGold: {
      header: "bg-gradient-to-r from-yellow-900 via-amber-800 to-yellow-950 text-white",
      accent: "text-yellow-300",
      bgCard: "bg-white border-yellow-800",
    },
    forestPine: {
      header: "bg-gradient-to-r from-green-950 via-emerald-900 to-green-900 text-white",
      accent: "text-emerald-300",
      bgCard: "bg-white border-green-900",
    },
    burgundy: {
      header: "bg-gradient-to-r from-red-950 via-rose-900 to-pink-950 text-white",
      accent: "text-rose-300",
      bgCard: "bg-white border-red-900",
    },
    sapphire: {
      header: "bg-gradient-to-r from-blue-900 via-sky-900 to-indigo-950 text-white",
      accent: "text-sky-300",
      bgCard: "bg-white border-blue-800",
    },
    roseGold: {
      header: "bg-gradient-to-r from-rose-900 via-pink-900 to-rose-950 text-white",
      accent: "text-pink-300",
      bgCard: "bg-white border-rose-800",
    },
    turquoise: {
      header: "bg-gradient-to-r from-teal-900 via-cyan-900 to-teal-950 text-white",
      accent: "text-cyan-200",
      bgCard: "bg-white border-teal-700",
    },
    amethyst: {
      header: "bg-gradient-to-r from-fuchsia-950 via-purple-900 to-indigo-950 text-white",
      accent: "text-fuchsia-300",
      bgCard: "bg-white border-purple-900",
    },
    copper: {
      header: "bg-gradient-to-r from-orange-950 via-amber-900 to-yellow-950 text-white",
      accent: "text-amber-200",
      bgCard: "bg-white border-orange-900",
    },
    steelBlue: {
      header: "bg-gradient-to-r from-slate-800 via-blue-900 to-slate-950 text-white",
      accent: "text-sky-300",
      bgCard: "bg-white border-slate-700",
    },
    sunsetBronze: {
      header: "bg-gradient-to-r from-amber-900 via-orange-950 to-red-950 text-white",
      accent: "text-amber-300",
      bgCard: "bg-white border-amber-900",
    },
  };
  const currentTheme = badgeThemes[badgeTheme] || badgeThemes["emerald"];

  return (
    <div
      className={`w-full max-w-7xl mx-auto px-2 sm:px-4 space-y-6 animate-fadeIn pb-16 overflow-x-hidden transition-colors duration-300 ${
        systemTheme === "dark" ? "bg-slate-950 text-slate-100" : "text-slate-900"
      }`}
    >
      {deletingStaff && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-red-50 border-4 border-red-600 p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4 text-slate-900">
            <div className="flex items-center space-x-3 text-red-700">
              <span className="text-2xl">⚠️</span>
              <h3 className="text-sm font-black uppercase tracking-wide">Remove Staff Member</h3>
            </div>
            <p className="text-xs font-bold text-slate-800">
              Remove <span className="underline text-red-700">{deletingStaff.name}</span>? This
              revokes all subject allocations.
            </p>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
                className="flex-1 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteStaff}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl cursor-pointer"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingAllocation && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-red-50 border-4 border-red-600 p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4 text-slate-900">
            <div className="flex items-center space-x-3 text-red-700">
              <span className="text-2xl">⚠️</span>
              <h3 className="text-sm font-black uppercase tracking-wide">
                Revoke Subject Assignment
              </h3>
            </div>
            <p className="text-xs font-bold text-slate-800">
              Remove {deletingAllocation.teacherName} from {deletingAllocation.subjectName} in{" "}
              {deletingAllocation.classStream}?
            </p>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingAllocation(null)}
                className="flex-1 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAllocation}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl cursor-pointer"
              >
                Yes, Revoke
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE ALERT FOR OTHER EMPLOYEE */}
      {deletingEmployee && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-red-50 border-4 border-red-600 p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4 text-slate-900">
            <div className="flex items-center space-x-3 text-red-700">
              <span className="text-2xl">⚠️</span>
              <h3 className="text-sm font-black uppercase tracking-wide">
                Delete Employee Record
              </h3>
            </div>
            <p className="text-xs font-bold text-slate-800 leading-relaxed">
              You are about to permanently delete{" "}
              <span className="underline text-red-700">{deletingEmployee.fullName}</span> (Role:{" "}
              <span className="text-red-700">{deletingEmployee.role}</span>). Their profile,
              password, and printable ID card entry will be removed.
            </p>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingEmployee(null)}
                className="flex-1 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteEmployee}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl cursor-pointer"
              >
                Yes, Delete Employee
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE ALERT FOR CUSTOM ROLE */}
      {deletingRoleName && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-red-50 border-4 border-red-600 p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4 text-slate-900">
            <div className="flex items-center space-x-3 text-red-700">
              <span className="text-2xl">⚠️</span>
              <h3 className="text-sm font-black uppercase tracking-wide">Remove School Role</h3>
            </div>
            <p className="text-xs font-bold text-slate-800 leading-relaxed">
              You are about to remove the role{" "}
              <span className="underline text-red-700">{deletingRoleName}</span> from the
              available roles list. Existing employees already assigned this role will keep their
              current role label.
            </p>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingRoleName(null)}
                className="flex-1 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteRole}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl cursor-pointer"
              >
                Yes, Delete Role
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-gradient-to-r from-blue-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-6 rounded-2xl border-2 border-blue-400 shadow-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-amber-300 font-extrabold text-[10px] uppercase tracking-widest bg-amber-500/20 px-2.5 py-1 rounded border border-amber-500/40">
            👨‍🏫 Staff Console ({schoolSettings.name})
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-white mt-2">
            Staff Directory &amp; Workloads
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Manage teachers, class assignments, signatures, other employees, and horizontal ID
            badges.
          </p>
        </div>
        <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
          {successMessage && (
            <div className="p-2.5 bg-emerald-100 border border-emerald-500 text-emerald-900 text-xs rounded-xl font-bold shadow-sm">
              {successMessage}
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveAll}
            className="w-full sm:w-auto px-5 py-3 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs rounded-xl shadow-lg transition uppercase tracking-wider border border-amber-300 cursor-pointer"
          >
            💾 Save All
          </button>
        </div>
      </div>

      {/* 4 SUB-ROOMS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveSubRoom("directory")}
          className={`p-4 rounded-2xl border-2 text-left font-black transition flex items-center space-x-3 cursor-pointer shadow-sm ${
            activeSubRoom === "directory"
              ? "bg-blue-950 text-white border-blue-900 shadow-md"
              : systemTheme === "dark"
              ? "bg-slate-900 text-slate-200 border-slate-700"
              : "bg-white text-slate-800 border-blue-300 hover:bg-blue-50/50"
          }`}
        >
          <span className="text-xl p-2.5 bg-blue-500/20 rounded-xl border border-blue-400/30">
            👥
          </span>
          <div>
            <span className="text-[9px] uppercase tracking-widest opacity-80 block">
              Sub-Room 1
            </span>
            <span className="text-xs sm:text-sm font-black">Staff Directory</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubRoom("workloads")}
          className={`p-4 rounded-2xl border-2 text-left font-black transition flex items-center space-x-3 cursor-pointer shadow-sm ${
            activeSubRoom === "workloads"
              ? "bg-blue-950 text-white border-blue-900 shadow-md"
              : systemTheme === "dark"
              ? "bg-slate-900 text-slate-200 border-slate-700"
              : "bg-white text-slate-800 border-blue-300 hover:bg-blue-50/50"
          }`}
        >
          <span className="text-xl p-2.5 bg-indigo-500/20 rounded-xl border border-indigo-400/30">
            📚
          </span>
          <div>
            <span className="text-[9px] uppercase tracking-widest opacity-80 block">
              Sub-Room 2
            </span>
            <span className="text-xs sm:text-sm font-black">Teacher Workloads</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubRoom("badges")}
          className={`p-4 rounded-2xl border-2 text-left font-black transition flex items-center space-x-3 cursor-pointer shadow-sm ${
            activeSubRoom === "badges"
              ? "bg-blue-950 text-white border-blue-900 shadow-md"
              : systemTheme === "dark"
              ? "bg-slate-900 text-slate-200 border-slate-700"
              : "bg-white text-slate-800 border-blue-300 hover:bg-blue-50/50"
          }`}
        >
          <span className="text-xl p-2.5 bg-amber-500/20 rounded-xl border border-amber-400/30">
            🪪
          </span>
          <div>
            <span className="text-[9px] uppercase tracking-widest opacity-80 block">
              Sub-Room 3
            </span>
            <span className="text-xs sm:text-sm font-black">Printable ID Cards</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubRoom("employees")}
          className={`p-4 rounded-2xl border-2 text-left font-black transition flex items-center space-x-3 cursor-pointer shadow-sm ${
            activeSubRoom === "employees"
              ? "bg-blue-950 text-white border-blue-900 shadow-md"
              : systemTheme === "dark"
              ? "bg-slate-900 text-slate-200 border-slate-700"
              : "bg-white text-slate-800 border-blue-300 hover:bg-blue-50/50"
          }`}
        >
          <span className="text-xl p-2.5 bg-emerald-500/20 rounded-xl border border-emerald-400/30">
            🧑‍💼
          </span>
          <div>
            <span className="text-[9px] uppercase tracking-widest opacity-80 block">
              Sub-Room 4
            </span>
            <span className="text-xs sm:text-sm font-black">Other Employees</span>
          </div>
        </button>
      </div>

      {/* SUB-ROOM 1: STAFF DIRECTORY */}
      {activeSubRoom === "directory" && (
        <div
          className={`p-4 sm:p-6 rounded-2xl border-2 shadow-xl space-y-6 animate-fadeIn ${
            systemTheme === "dark"
              ? "bg-slate-900 border-slate-700"
              : "bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white border-blue-900"
          }`}
        >
          <h3
            className={`text-sm font-black flex items-center space-x-2 ${
              systemTheme === "dark" ? "text-white" : "text-slate-900"
            }`}
          >
            <span>📝</span>
            <span>Register New Teacher (Tick Levels, Class, Photo &amp; Signature)</span>
          </h3>
          <form
            onSubmit={handleRegisterStaff}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            className={`p-4 sm:p-6 rounded-2xl border-2 shadow-sm space-y-4 ${
              systemTheme === "dark"
                ? "bg-slate-950 border-slate-700 text-white"
                : "bg-white border-blue-400"
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">Gender *</label>
                <select
                  value={newStaffGender}
                  onChange={(e) => setNewStaffGender(e.target.value as "Male" | "Female")}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Phone Number (07...) *
                </label>
                <input
                  type="text"
                  placeholder="07..."
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-mono ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">Password *</label>
                <input
                  type="text"
                  placeholder="123456"
                  value={newStaffPassword}
                  onChange={(e) => setNewStaffPassword(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-mono font-bold ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-1 items-end">
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-mono ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Teacher Role *
                </label>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                >
                  <option value="Class Teacher">Class Teacher</option>
                  <option value="Subject Teacher">Subject Teacher</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Tick Level(s) Allowed in School Setting (Choose One or More) *
                </label>
                <div
                  className={`flex flex-wrap gap-2 p-2.5 border-2 rounded-xl ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700"
                      : "bg-indigo-50/50 border-indigo-300"
                  }`}
                >
                  {activeLevelsList.length === 0 ? (
                    <span className="text-xs text-red-600 font-bold">
                      No levels enabled in School Settings.
                    </span>
                  ) : (
                    activeLevelsList.map((lvl) => {
                      const isTicked = newStaffLevels.includes(lvl.key);
                      return (
                        <button
                          key={lvl.key}
                          type="button"
                          onClick={() => handleToggleNewStaffLevel(lvl.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition cursor-pointer border flex items-center space-x-1.5 ${
                            isTicked
                              ? "bg-blue-900 text-amber-300 border-blue-950 shadow-sm"
                              : systemTheme === "dark"
                              ? "bg-slate-950 text-slate-300 border-slate-700"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] border ${
                              isTicked
                                ? "bg-amber-400 text-slate-950 border-amber-500 font-bold"
                                : "bg-white border-slate-400"
                            }`}
                          >
                            {isTicked ? "✓" : ""}
                          </span>
                          <span>{lvl.title}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
              {newStaffRole === "Class Teacher" && (
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Class Stream (Filtered by Ticked Level) *
                  </label>
                  <select
                    value={newStaffClassStream}
                    onChange={(e) => setNewStaffClassStream(e.target.value)}
                    required
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-indigo-50/50 border-indigo-400 text-slate-900"
                    }`}
                  >
                    {availableClassesForNewStaff.length === 0 ? (
                      <option value="">No classes available for ticked levels</option>
                    ) : (
                      availableClassesForNewStaff.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name} ({c.level.toUpperCase()})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Staff Photo
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e, false)}
                  className="w-full text-xs text-slate-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-[11px] file:font-bold file:bg-blue-900 file:text-white hover:file:bg-blue-800 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Teacher Signature (For Report Cards)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSignatureUpload(e, false)}
                    className="w-full text-xs text-slate-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-[11px] file:font-bold file:bg-emerald-700 file:text-white hover:file:bg-emerald-800 cursor-pointer"
                  />
                  {newStaffSignature && (
                    <div className="flex items-center gap-1 shrink-0 bg-white border border-slate-300 rounded-lg p-1">
                      <img
                        src={newStaffSignature}
                        alt="Signature preview"
                        className="h-7 w-14 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setNewStaffSignature("")}
                        className="text-[10px] font-bold text-red-600 px-1 cursor-pointer"
                        title="Remove signature"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Badge Executive Role (Optional)
                </label>
                <select
                  value={newStaffBadgeRole}
                  onChange={(e) => setNewStaffBadgeRole(e.target.value)}
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-amber-50/50 border-amber-300 text-slate-900"
                  }`}
                >
                  {BADGE_EXECUTIVE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="w-full sm:w-auto px-6 py-3 bg-blue-900 hover:bg-blue-800 text-amber-300 font-black text-xs rounded-xl shadow-md transition border-2 border-blue-700 cursor-pointer uppercase tracking-wider"
              >
                + Register Staff Member
              </button>
            </div>
          </form>

          <div className="space-y-4">
            <h4
              className={`text-xs font-black uppercase tracking-wide ${
                systemTheme === "dark" ? "text-slate-200" : "text-blue-950"
              }`}
            >
              Registered Staff Directory ({staffList.length})
            </h4>
            {staffList.length === 0 ? (
              <div
                className={`p-8 rounded-2xl border-2 border-dashed text-center font-medium text-xs ${
                  systemTheme === "dark"
                    ? "bg-slate-950 border-slate-700 text-slate-400"
                    : "bg-white border-blue-300 text-slate-400"
                }`}
              >
                No staff members registered yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {staffList.map((st) => {
                  const isEditing = editingStaffId === st.id;
                  const classesForEdit = classStreams.filter((c) =>
                    editStaffForm.levels?.includes(c.level)
                  );
                  return (
                    <div
                      key={st.id}
                      className={`rounded-2xl border-2 p-4 sm:p-5 shadow-sm space-y-3 relative ${
                        systemTheme === "dark"
                          ? "bg-slate-950 border-slate-700 text-white"
                          : "bg-white border-blue-900"
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-3 text-xs">
                          <div>
                            <label className="block font-bold text-[10px] mb-1">
                              Teacher Profile Photo:
                            </label>
                            <div className="flex items-center gap-2.5">
                              {editStaffForm.photoUrl ? (
                                <img
                                  src={editStaffForm.photoUrl}
                                  alt="Teacher profile"
                                  className="w-11 h-11 rounded-full object-cover border-2 border-blue-900 shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-blue-900 text-amber-300 flex items-center justify-center font-bold text-xs shrink-0">
                                  {editStaffForm.name.substring(0, 2).toUpperCase() || "ST"}
                                </div>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handlePhotoUpload(e, true)}
                                className="w-full text-[11px] text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[10px] file:font-bold file:bg-blue-900 file:text-white cursor-pointer"
                              />
                              {editStaffForm.photoUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditStaffForm({ ...editStaffForm, photoUrl: "" })
                                  }
                                  className="px-2 py-1 bg-red-100 text-red-700 rounded text-[10px] font-bold cursor-pointer shrink-0"
                                >
                                  Remove Photo
                                </button>
                              )}
                            </div>
                          </div>

                          <div>
                            <label className="block font-bold text-[10px]">Name:</label>
                            <input
                              type="text"
                              value={editStaffForm.name}
                              onChange={(e) =>
                                setEditStaffForm({ ...editStaffForm, name: e.target.value })
                              }
                              className={`w-full px-2.5 py-1.5 border rounded font-black ${
                                systemTheme === "dark"
                                  ? "bg-slate-900 border-slate-700 text-white"
                                  : "border-blue-400"
                              }`}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-[10px]">Gender:</label>
                              <select
                                value={editStaffForm.gender}
                                onChange={(e) =>
                                  setEditStaffForm({
                                    ...editStaffForm,
                                    gender: e.target.value as "Male" | "Female",
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-bold ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              >
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-bold text-[10px]">Role:</label>
                              <select
                                value={editStaffForm.role}
                                onChange={(e) =>
                                  setEditStaffForm({ ...editStaffForm, role: e.target.value })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-bold ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              >
                                <option value="Class Teacher">Class Teacher</option>
                                <option value="Subject Teacher">Subject Teacher</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block font-bold text-[10px]">
                              Badge Executive Role (Optional):
                            </label>
                            <select
                              value={editStaffForm.badgeExtraRole || "None"}
                              onChange={(e) =>
                                setEditStaffForm({
                                  ...editStaffForm,
                                  badgeExtraRole: e.target.value,
                                })
                              }
                              className={`w-full px-2.5 py-1.5 border rounded font-bold cursor-pointer ${
                                systemTheme === "dark"
                                  ? "bg-slate-900 border-slate-700 text-white"
                                  : "border-amber-400 bg-amber-50/50 text-slate-900"
                              }`}
                            >
                              {BADGE_EXECUTIVE_ROLES.map((role) => (
                                <option key={role} value={role}>
                                  {role}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-bold text-[10px]">Tick Level(s):</label>
                            <div
                              className={`flex flex-wrap gap-1 p-1.5 border rounded ${
                                systemTheme === "dark"
                                  ? "bg-slate-900 border-slate-700"
                                  : "border-blue-300 bg-blue-50/30"
                              }`}
                            >
                              {activeLevelsList.map((lvl) => {
                                const isTicked = editStaffForm.levels?.includes(lvl.key);
                                return (
                                  <button
                                    key={lvl.key}
                                    type="button"
                                    onClick={() => handleToggleEditStaffLevel(lvl.key)}
                                    className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center space-x-1 ${
                                      isTicked
                                        ? "bg-blue-900 text-amber-300 border-blue-950"
                                        : "bg-white text-slate-700 border-slate-300"
                                    }`}
                                  >
                                    <span>{isTicked ? "✓" : "○"}</span>
                                    <span>{lvl.title}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          {editStaffForm.role === "Class Teacher" && (
                            <div>
                              <label className="block font-bold text-[10px]">
                                Class Stream (Filtered by Ticked Levels):
                              </label>
                              <select
                                value={editStaffForm.assignedClassStream || ""}
                                onChange={(e) =>
                                  setEditStaffForm({
                                    ...editStaffForm,
                                    assignedClassStream: e.target.value,
                                  })
                                }
                                className={`w-full px-2.5 py-1.5 border rounded font-bold ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-indigo-400 bg-indigo-50"
                                }`}
                              >
                                {classesForEdit.map((c) => (
                                  <option key={c.id} value={c.name}>
                                    {c.name} ({c.level.toUpperCase()})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-[10px]">Phone:</label>
                              <input
                                type="text"
                                value={editStaffForm.phone}
                                onChange={(e) =>
                                  setEditStaffForm({ ...editStaffForm, phone: e.target.value })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-mono ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-[10px]">Password:</label>
                              <input
                                type="text"
                                value={editStaffForm.password}
                                onChange={(e) =>
                                  setEditStaffForm({ ...editStaffForm, password: e.target.value })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-mono font-bold ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block font-bold text-[10px]">Email:</label>
                            <input
                              type="email"
                              value={editStaffForm.email}
                              onChange={(e) =>
                                setEditStaffForm({ ...editStaffForm, email: e.target.value })
                              }
                              className={`w-full px-2.5 py-1.5 border rounded font-mono ${
                                systemTheme === "dark"
                                  ? "bg-slate-900 border-slate-700 text-white"
                                  : "border-blue-400"
                              }`}
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-[10px] mb-1">
                              Teacher Signature:
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleSignatureUpload(e, true)}
                                className="w-full text-[11px] text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[10px] file:font-bold file:bg-emerald-700 file:text-white cursor-pointer"
                              />
                              {editStaffForm.signatureUrl && (
                                <img
                                  src={editStaffForm.signatureUrl}
                                  alt="Signature"
                                  className="h-7 w-14 object-contain bg-white border border-slate-300 rounded p-0.5 shrink-0"
                                />
                              )}
                            </div>
                          </div>
                          <div className="flex justify-end space-x-2 pt-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEditStaff(st.id)}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingStaffId(null)}
                              className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              {st.photoUrl ? (
                                <img
                                  src={st.photoUrl}
                                  alt=""
                                  className="w-11 h-11 rounded-full object-cover border-2 border-blue-900 shadow-xs flex-shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-blue-900 text-amber-300 flex items-center justify-center font-bold text-xs flex-shrink-0">
                                  {st.name.substring(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <h5
                                  className={`text-sm font-black ${
                                    systemTheme === "dark" ? "text-white" : "text-slate-900"
                                  }`}
                                >
                                  {st.name}
                                </h5>
                                <div className="text-[10px] font-bold text-slate-400 flex items-center space-x-2">
                                  <span>Gender: {st.gender}</span>
                                  <span>•</span>
                                  <span className="font-mono">{st.phone}</span>
                                </div>
                                <div className="text-[10px] font-mono text-slate-400">
                                  {st.email}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() => handleStartEditStaff(st)}
                                className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg font-bold text-[10px] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingStaff(st)}
                                className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-900 border border-red-300 rounded-lg font-bold text-[10px] cursor-pointer"
                              >
                                Del
                              </button>
                            </div>
                          </div>
                          <div
                            className={`p-2.5 rounded-xl border flex flex-wrap justify-between items-center gap-2 text-xs ${
                              systemTheme === "dark"
                                ? "bg-slate-900 border-slate-700"
                                : "bg-blue-50/50 border-blue-200"
                            }`}
                          >
                            <div>
                              <span className="text-[9px] font-black uppercase block opacity-80">
                                Role &amp; Placement:
                              </span>
                              <span className="font-black text-indigo-400">{st.role}</span>
                              {st.assignedClassStream && (
                                <span className="opacity-80 ml-1">({st.assignedClassStream})</span>
                              )}
                              {st.badgeExtraRole && st.badgeExtraRole !== "None" && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 text-[9px] font-black">
                                  Badge: {st.badgeExtraRole}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {st.signatureUrl ? (
                                <img
                                  src={st.signatureUrl}
                                  alt={`${st.name} signature`}
                                  className="h-7 w-16 object-contain bg-white border border-slate-300 rounded px-1"
                                />
                              ) : (
                                <span className="text-[9px] italic text-slate-400">
                                  No signature
                                </span>
                              )}
                              <div>
                                <span className="text-[9px] font-black uppercase block opacity-80">
                                  Ticked Levels:
                                </span>
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                  {st.levels?.map((lvl) => {
                                    const meta = LEVEL_METADATA.find((m) => m.key === lvl);
                                    return (
                                      <span
                                        key={lvl}
                                        className={`px-2 py-0.5 rounded text-[9px] font-black uppercase border ${
                                          meta?.badgeColor || "bg-indigo-100 text-indigo-900"
                                        }`}
                                      >
                                        {meta?.title || lvl}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ROOM 2: TEACHER WORKLOADS */}
      {activeSubRoom === "workloads" && (
        <div
          className={`p-4 sm:p-6 rounded-2xl border-2 shadow-xl space-y-6 animate-fadeIn ${
            systemTheme === "dark"
              ? "bg-slate-900 border-slate-700"
              : "bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white border-blue-900"
          }`}
        >
          <div>
            <h3
              className={`text-sm font-black flex items-center space-x-2 ${
                systemTheme === "dark" ? "text-white" : "text-slate-900"
              }`}
            >
              <span>📚</span>
              <span>Teacher Workloads &amp; Subject Allocations</span>
            </h3>
            <p className="text-xs opacity-75 mt-0.5">
              Select a level to view and assign subjects to teachers who teach in that level.
            </p>
          </div>
          <div
            className={`p-4 sm:p-6 rounded-2xl border-2 shadow-sm space-y-4 ${
              systemTheme === "dark"
                ? "bg-slate-950 border-slate-700 text-white"
                : "bg-white border-blue-400"
            }`}
          >
            <h4 className="text-xs font-black uppercase">1. Choose Level &amp; Assign Subject:</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {activeLevelsList.map((lvl) => {
                const isSelected = selectedAllocLevel === lvl.key;
                return (
                  <button
                    key={lvl.key}
                    type="button"
                    onClick={() => setSelectedAllocLevel(lvl.key)}
                    className={`p-3 rounded-xl border-2 text-left font-bold transition flex flex-col space-y-1 cursor-pointer shadow-2xs ${
                      isSelected
                        ? "bg-blue-950 text-white border-blue-900 shadow"
                        : systemTheme === "dark"
                        ? "bg-slate-900 text-slate-300 border-slate-700"
                        : "bg-white text-slate-800 border-blue-300 hover:bg-blue-50"
                    }`}
                  >
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border w-fit ${lvl.badgeColor}`}
                    >
                      {lvl.title}
                    </span>
                  </button>
                );
              })}
            </div>
            <form
              onSubmit={handleAssignSubject}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end pt-2 border-t border-blue-200"
            >
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Select Teacher ({LEVEL_METADATA.find((l) => l.key === selectedAllocLevel)?.title}) *
                </label>
                <select
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                >
                  <option value="">-- Choose Teacher --</option>
                  {teachersForSelectedLevel.length === 0 ? (
                    <option value="" disabled>
                      No teachers assigned to this level
                    </option>
                  ) : (
                    teachersForSelectedLevel.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.role})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">
                  Class Stream *
                </label>
                <select
                  value={selectedAllocClass}
                  onChange={(e) => setSelectedAllocClass(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                >
                  {classStreams.filter((c) => c.level === selectedAllocLevel).length === 0 ? (
                    <option value="">No classes in level</option>
                  ) : (
                    classStreams
                      .filter((c) => c.level === selectedAllocLevel)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase mb-1">Subject *</label>
                <select
                  value={selectedAllocSubject}
                  onChange={(e) => setSelectedAllocSubject(e.target.value)}
                  required
                  className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-blue-50/30 border-blue-300 text-slate-900"
                  }`}
                >
                  {subjectsForAllocClass.length === 0 ? (
                    <option value="">No subjects registered</option>
                  ) : (
                    subjectsForAllocClass.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-amber-300 font-black text-xs rounded-xl shadow transition border border-blue-700 cursor-pointer uppercase tracking-wider"
                >
                  + Assign Workload
                </button>
              </div>
            </form>
          </div>
          <div className="space-y-4 pt-2">
            <h4
              className={`text-xs font-black uppercase tracking-wide ${
                systemTheme === "dark" ? "text-slate-200" : "text-blue-950"
              }`}
            >
              Teacher Workload Breakdown ({teachersForSelectedLevel.length} Teachers in{" "}
              {LEVEL_METADATA.find((l) => l.key === selectedAllocLevel)?.title})
            </h4>
            {teachersForSelectedLevel.length === 0 ? (
              <div
                className={`p-8 rounded-2xl border-2 border-dashed text-center font-medium text-xs ${
                  systemTheme === "dark"
                    ? "bg-slate-950 border-slate-700 text-slate-400"
                    : "bg-white border-blue-300 text-slate-400"
                }`}
              >
                No teachers have been registered for this level yet. Tick this level during teacher
                registration.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teachersForSelectedLevel.map((teacher) => {
                  const teacherAllocations = allocations.filter(
                    (a) => a.teacherId === teacher.id && a.level === selectedAllocLevel
                  );
                  return (
                    <div
                      key={teacher.id}
                      className={`rounded-2xl border-2 p-4 sm:p-5 shadow-sm space-y-3 relative ${
                        systemTheme === "dark"
                          ? "bg-slate-950 border-slate-700 text-white"
                          : "bg-white border-blue-900"
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        {teacher.photoUrl ? (
                          <img
                            src={teacher.photoUrl}
                            alt=""
                            className="w-11 h-11 rounded-full object-cover border-2 border-blue-900 shadow-xs"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-blue-900 text-amber-300 flex items-center justify-center font-black text-xs border border-blue-950">
                            {teacher.name.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h5
                            className={`text-sm font-black ${
                              systemTheme === "dark" ? "text-white" : "text-slate-900"
                            }`}
                          >
                            {teacher.name}
                          </h5>
                          <p className="text-[10px] font-mono text-slate-400">
                            {teacher.phone} | {teacher.email}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`p-3 rounded-xl border space-y-2 ${
                          systemTheme === "dark"
                            ? "bg-slate-900 border-slate-700"
                            : "bg-blue-50/50 border-blue-200"
                        }`}
                      >
                        <div className="flex justify-between items-center text-[10px]">
                          <span className="font-black uppercase opacity-80">Ticked Levels:</span>
                          <div className="flex gap-1">
                            {teacher.levels?.map((l) => (
                              <span
                                key={l}
                                className="bg-indigo-100 text-indigo-900 px-1.5 py-0.5 rounded font-black uppercase"
                              >
                                {l}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span className="text-[10px] font-black uppercase block pt-1 opacity-80">
                          Subjects &amp; Classes (
                          {LEVEL_METADATA.find((l) => l.key === selectedAllocLevel)?.title}):
                        </span>
                        {teacherAllocations.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">
                            No subjects assigned for this level yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {teacherAllocations.map((alloc) => {
                              const levelTitle =
                                LEVEL_METADATA.find((l) => l.key === alloc.level)?.title ||
                                alloc.level;
                              return (
                                <div
                                  key={alloc.id}
                                  className={`flex justify-between items-center p-2 rounded-lg border text-xs shadow-2xs ${
                                    systemTheme === "dark"
                                      ? "bg-slate-950 border-slate-700"
                                      : "bg-white border-blue-200"
                                  }`}
                                >
                                  <div>
                                    <span className="font-black text-indigo-400">
                                      {alloc.subjectName}
                                    </span>
                                    <span className="opacity-75 text-[10px] ml-1.5">
                                      ({levelTitle} - {alloc.classStream})
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingAllocation(alloc)}
                                    className="text-red-600 hover:text-red-800 font-bold text-[10px] bg-red-50 px-2 py-0.5 rounded border border-red-200 cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ROOM 3: PRINTABLE ID CARDS (EQUAL SQUARE PHOTO FRAME) */}
      {activeSubRoom === "badges" && (
        <div
          className={`p-4 sm:p-6 rounded-2xl border-2 shadow-xl space-y-6 animate-fadeIn ${
            systemTheme === "dark"
              ? "bg-slate-900 border-slate-700"
              : "bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white border-blue-900"
          }`}
        >
          <div
            className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 rounded-2xl border-2 shadow-sm ${
              systemTheme === "dark"
                ? "bg-slate-950 border-slate-700 text-white"
                : "bg-white border-blue-300"
            }`}
          >
            <div className="flex items-center space-x-2 bg-slate-100 p-1 rounded-xl border border-slate-300">
              <button
                type="button"
                onClick={() => setBadgeViewMode("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                  badgeViewMode === "all"
                    ? "bg-blue-900 text-white shadow"
                    : "text-slate-700 hover:bg-slate-200"
                }`}
              >
                👥 View All Cards Grid ({allBadgeCards.length})
              </button>
              <button
                type="button"
                onClick={() => setBadgeViewMode("single")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                  badgeViewMode === "single"
                    ? "bg-blue-900 text-white shadow"
                    : "text-slate-700 hover:bg-slate-200"
                }`}
              >
                🔍 Single Card Focus View
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowColorPicker(!showColorPicker)}
                  className={`px-3.5 py-2.5 font-black text-xs rounded-xl shadow border flex items-center space-x-2 cursor-pointer transition ${
                    systemTheme === "dark"
                      ? "bg-slate-900 border-slate-700 text-white"
                      : "bg-white border-blue-300 text-blue-950"
                  }`}
                >
                  <span className="text-sm">🎨</span>
                  <span>Color Theme ({badgeTheme.toUpperCase()})</span>
                  <span className="text-[10px]">▼</span>
                </button>
                {showColorPicker && (
                  <div className="absolute right-0 mt-2 w-72 max-h-80 overflow-y-auto bg-white border-2 border-blue-900 rounded-2xl shadow-2xl p-4 z-50 space-y-2 text-slate-900">
                    <div className="flex justify-between items-center border-b border-slate-200 pb-2 sticky top-0 bg-white">
                      <h4 className="text-xs font-black uppercase text-blue-950">
                        Select Theme (20 Options)
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowColorPicker(false)}
                        className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { key: "emerald", label: "Emerald", colorClass: "bg-emerald-700" },
                        { key: "navy", label: "Navy", colorClass: "bg-blue-900" },
                        { key: "indigo", label: "Indigo", colorClass: "bg-indigo-800" },
                        { key: "crimson", label: "Crimson", colorClass: "bg-rose-800" },
                        { key: "slate", label: "Slate", colorClass: "bg-slate-800" },
                        { key: "amber", label: "Amber", colorClass: "bg-amber-700" },
                        { key: "teal", label: "Teal", colorClass: "bg-teal-700" },
                        { key: "purple", label: "Purple", colorClass: "bg-purple-800" },
                        { key: "cyan", label: "Cyan", colorClass: "bg-cyan-600" },
                        { key: "black", label: "Black", colorClass: "bg-black" },
                        { key: "royalGold", label: "Royal Gold", colorClass: "bg-yellow-800" },
                        { key: "forestPine", label: "Forest Pine", colorClass: "bg-green-900" },
                        { key: "burgundy", label: "Burgundy", colorClass: "bg-red-950" },
                        { key: "sapphire", label: "Sapphire", colorClass: "bg-blue-700" },
                        { key: "roseGold", label: "Rose Gold", colorClass: "bg-rose-700" },
                        { key: "turquoise", label: "Turquoise", colorClass: "bg-teal-600" },
                        { key: "amethyst", label: "Amethyst", colorClass: "bg-fuchsia-900" },
                        { key: "copper", label: "Copper", colorClass: "bg-amber-900" },
                        { key: "steelBlue", label: "Steel Blue", colorClass: "bg-slate-700" },
                        {
                          key: "sunsetBronze",
                          label: "Sunset Bronze",
                          colorClass: "bg-orange-900",
                        },
                      ].map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => handleSelectTheme(t.key)}
                          className={`px-2.5 py-1.5 rounded-lg text-left text-[11px] font-bold transition flex items-center space-x-2 cursor-pointer border ${
                            badgeTheme === t.key
                              ? "bg-blue-950 text-white border-blue-900"
                              : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-blue-50"
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full border ${t.colorClass}`} />
                          <span className="truncate">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handlePrintAllBadges}
                className="px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-black text-xs rounded-xl shadow transition uppercase tracking-wider border border-blue-400 cursor-pointer"
              >
                🖨️ Print All ID Cards
              </button>
            </div>
          </div>
          <div
            className={`p-4 rounded-2xl border-2 shadow-sm space-y-2.5 ${
              systemTheme === "dark"
                ? "bg-slate-950 border-slate-700 text-white"
                : "bg-white border-blue-300"
            }`}
          >
            <div className="text-[10px] font-black uppercase tracking-wider opacity-80">
              Allow / Disallow Items Displayed on Printable Staff ID Cards:
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {(
                [
                  { key: "showStamp", label: "Stamp" },
                  { key: "showPhone", label: "Staff Phone" },
                  { key: "showStaffEmail", label: "Staff Email" },
                  { key: "showPhoto", label: "Staff Photo" },
                  { key: "showPosition", label: "Position / Role" },
                  { key: "showLevel", label: "Level" },
                  { key: "showGender", label: "Gender" },
                  { key: "showLogo", label: "School Logo" },
                  { key: "showMotto", label: "School Motto" },
                  { key: "showSlogan", label: "School Slogan" },
                  { key: "showSchoolEmail", label: "School Email" },
                  { key: "showLocation", label: "School Location" },
                  { key: "showAcademicYear", label: "Academic Year" },
                ] as { key: keyof BadgeDisplayRules; label: string }[]
              ).map((item) => {
                const allowed = badgeRules[item.key];
                return (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer select-none ${
                      allowed
                        ? systemTheme === "dark"
                          ? "bg-slate-900 border-blue-500 text-white"
                          : "bg-blue-50/70 border-blue-300 text-slate-900"
                        : systemTheme === "dark"
                        ? "bg-slate-900/50 border-slate-800 text-slate-400"
                        : "bg-slate-50 border-slate-200 text-slate-500"
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={allowed}
                      onChange={() => toggleBadgeRule(item.key)}
                      className="w-3.5 h-3.5 accent-blue-700 cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {badgeViewMode === "single" && (
            <div
              className={`p-6 rounded-2xl border-2 shadow-sm space-y-6 flex flex-col items-center ${
                systemTheme === "dark"
                  ? "bg-slate-950 border-slate-700 text-white"
                  : "bg-white border-blue-400"
              }`}
            >
              <div
                className={`w-full max-w-md flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl border ${
                  systemTheme === "dark"
                    ? "bg-slate-900 border-slate-700"
                    : "bg-blue-50 border-blue-200"
                }`}
              >
                <label className="text-xs font-black uppercase">Select Staff Member:</label>
                <select
                  value={focusedBadgeTeacherId}
                  onChange={(e) => setFocusedBadgeTeacherId(e.target.value)}
                  className={`px-3 py-2 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-white"
                      : "bg-white border-blue-400 text-slate-900"
                  }`}
                >
                  {allBadgeCards.map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.name} ({card.roleLabel})
                    </option>
                  ))}
                </select>
              </div>
              {allBadgeCards.length === 0 ? (
                <div className="text-xs text-slate-400 font-bold">No staff registered yet.</div>
              ) : (
                (() => {
                  const member =
                    allBadgeCards.find((s) => s.id === focusedBadgeTeacherId) || allBadgeCards[0];
                  if (!member) return null;
                  return (
                    <div className="flex flex-col items-center space-y-5">
                      <div
                        id={`horizontal-badge-${member.id}`}
                        className={`w-full max-w-[500px] h-[310px] rounded-2xl shadow-2xl border-2 ${currentTheme.bgCard} overflow-hidden relative flex flex-col justify-between font-sans select-none my-2 text-slate-900`}
                      >
                        {badgeRules.showStamp && schoolSettings.stampUrl && (
                          <div className="absolute right-0 top-[115px] bottom-[40px] w-[240px] flex items-center justify-end pointer-events-none z-20 overflow-hidden opacity-35 pr-1.5">
                            <img
                              src={schoolSettings.stampUrl}
                              alt="Stamp Seal"
                              className="w-[210px] h-[210px] object-contain rounded-full border-2 border-blue-900/10 shadow-sm bg-white transform rotate-[-10deg]"
                            />
                          </div>
                        )}
                        <div
                          className={`relative w-full h-[115px] ${currentTheme.header} px-5 pt-4 pb-2 flex justify-between items-start overflow-hidden`}
                        >
                          <div className="absolute -bottom-8 right-0 w-64 h-14 bg-amber-400 rounded-full opacity-90 transform rotate-[-6deg]" />
                          <div className="flex items-center space-x-4 relative z-10 w-full">
                            {badgeRules.showLogo &&
                              (schoolSettings.logoUrl ? (
                                <img
                                  src={schoolSettings.logoUrl}
                                  alt=""
                                  className="w-20 h-20 rounded-full object-cover bg-white p-0.5 border-3 border-white shadow-xl flex-shrink-0"
                                />
                              ) : (
                                <div className="w-20 h-20 rounded-full bg-white text-blue-950 font-black text-sm flex items-center justify-center shadow-xl flex-shrink-0">
                                  LOGO
                                </div>
                              ))}
                            <div className="min-w-0 flex-1">
                              <h4 className="text-base sm:text-lg font-black tracking-wider uppercase text-white truncate drop-shadow">
                                {schoolSettings.name}
                              </h4>
                              {badgeRules.showMotto && (
                                <p
                                  className={`text-[9px] sm:text-[10px] font-extrabold ${currentTheme.accent} tracking-wide uppercase mt-0.5 leading-snug break-words line-clamp-2`}
                                >
                                  {schoolSettings.motto}
                                </p>
                              )}
                              {badgeRules.showSlogan && schoolSettings.slogan && (
                                <p className="text-[9px] font-semibold text-amber-200 italic tracking-wide truncate">
                                  &ldquo;{schoolSettings.slogan}&rdquo;
                                </p>
                              )}
                              {badgeRules.showSchoolEmail && (
                                <p className="text-[10px] font-mono text-amber-300 mt-0.5 truncate">
                                  ✉️ {schoolSettings.email}
                                </p>
                              )}
                              {badgeRules.showLocation && (
                                <p className="text-[10px] font-mono text-slate-100 mt-0.5 truncate">
                                  📍 {schoolSettings.location}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="px-5 py-3 flex items-center space-x-5 relative z-10 bg-white/95">
                          {badgeRules.showPhoto && (
                            <div className="w-24 h-24 aspect-square p-1 bg-white border-2 border-slate-300 shadow-sm overflow-hidden flex-shrink-0 flex items-center justify-center">
                              {member.photoUrl ? (
                                <img
                                  src={member.photoUrl}
                                  alt=""
                                  className="w-full h-full aspect-square object-cover bg-white"
                                />
                              ) : (
                                <div className="w-full h-full aspect-square bg-slate-50 flex items-center justify-center font-black text-lg text-slate-400">
                                  {member.name.substring(0, 2).toUpperCase()}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="flex-1 space-y-1.5 min-w-0">
                            <div>
                              <h3 className="text-sm font-black text-slate-900 leading-tight truncate">
                                {member.name}
                              </h3>
                              <div className="w-full h-[2px] bg-emerald-700 mt-0.5" />
                            </div>
                            <div className="space-y-1 text-[11px] font-bold text-slate-800">
                              {badgeRules.showPosition && (
                                <div className="flex items-center space-x-2 truncate">
                                  <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[9px] flex-shrink-0">
                                    👤
                                  </span>
                                  <span className="truncate">
                                    Position :{" "}
                                    <span className="font-extrabold text-emerald-950 uppercase">
                                      {member.roleLabel}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {badgeRules.showLevel && (
                                <div className="flex items-center space-x-2 truncate">
                                  <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center text-[9px] flex-shrink-0">
                                    🏷️
                                  </span>
                                  <span className="truncate">
                                    LEVEL :{" "}
                                    <span className="font-extrabold text-indigo-950 uppercase">
                                      {member.levelLabel}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {badgeRules.showGender && (
                                <div className="flex items-center space-x-2 truncate">
                                  <span className="w-4 h-4 rounded-full bg-pink-100 text-pink-800 flex items-center justify-center text-[9px] flex-shrink-0">
                                    ⚧️
                                  </span>
                                  <span className="truncate">
                                    Gender :{" "}
                                    <span className="font-extrabold text-slate-900 uppercase">
                                      {member.gender}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {badgeRules.showPhone && (
                                <div className="flex items-center space-x-2 truncate">
                                  <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center text-[9px] flex-shrink-0">
                                    📞
                                  </span>
                                  <span className="font-mono text-[11px] truncate">
                                    {member.phone}
                                  </span>
                                </div>
                              )}
                              {badgeRules.showStaffEmail && (
                                <div className="flex items-center space-x-2 truncate">
                                  <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[9px] flex-shrink-0">
                                    ✉️
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-600 truncate">
                                    {member.email}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`w-full h-[40px] ${currentTheme.header} px-5 flex items-center justify-between relative z-10`}
                        >
                          <div className="px-3 py-1 bg-amber-400 text-slate-950 font-black text-[9px] uppercase rounded tracking-wider shadow">
                            {member.categoryBadge || "STAFF ID"}
                          </div>
                          {badgeRules.showAcademicYear && (
                            <div
                              className={`text-[9px] font-mono ${currentTheme.accent} uppercase tracking-wider text-right`}
                            >
                              ACADEMIC YEAR: {schoolSettings.academicYear || "2026-2027"}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrintSingleBadge(member.id)}
                        className="px-6 py-3 bg-blue-900 hover:bg-blue-800 text-white font-black text-xs rounded-xl shadow transition cursor-pointer border border-blue-700 inline-flex items-center space-x-2 uppercase tracking-wider"
                      >
                        <span>🖨️ Print ID Card for {member.name.split(" ")[0]}</span>
                      </button>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {badgeViewMode === "all" && (
            <div>
              {allBadgeCards.length === 0 ? (
                <div
                  className={`p-8 rounded-2xl border-2 border-dashed text-center font-bold text-xs ${
                    systemTheme === "dark"
                      ? "bg-slate-950 border-slate-700 text-slate-400"
                      : "bg-white border-blue-300 text-slate-400"
                  }`}
                >
                  No staff members found. Please register staff in Sub-Room 1 or Sub-Room 4 first.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
                  {allBadgeCards.map((member) => (
                    <div key={member.id} className="flex flex-col items-center space-y-2.5">
                      <div
                        id={`horizontal-badge-${member.id}`}
                        className={`w-full max-w-[440px] h-[275px] rounded-2xl shadow-xl border-2 ${currentTheme.bgCard} overflow-hidden relative flex flex-col justify-between font-sans select-none text-slate-900`}
                      >
                        {badgeRules.showStamp && schoolSettings.stampUrl && (
                          <div className="absolute right-0 top-[100px] bottom-[36px] w-[210px] flex items-center justify-end pointer-events-none z-20 overflow-hidden opacity-35 pr-1">
                            <img
                              src={schoolSettings.stampUrl}
                              alt="Stamp Seal"
                              className="w-[185px] h-[185px] object-contain rounded-full border border-blue-900/10 shadow-sm bg-white transform rotate-[-10deg]"
                            />
                          </div>
                        )}
                        <div
                          className={`relative w-full h-[100px] ${currentTheme.header} px-4 pt-3 pb-2 flex justify-between items-start overflow-hidden`}
                        >
                          <div className="absolute -bottom-6 right-0 w-52 h-12 bg-amber-400 rounded-full opacity-90 transform rotate-[-6deg]" />
                          <div className="flex items-center space-x-3.5 relative z-10 w-full">
                            {badgeRules.showLogo &&
                              (schoolSettings.logoUrl ? (
                                <img
                                  src={schoolSettings.logoUrl}
                                  alt=""
                                  className="w-16 h-16 rounded-full object-cover bg-white p-0.5 border-2 border-white shadow-xl flex-shrink-0"
                                />
                              ) : (
                                <div className="w-16 h-16 rounded-full bg-white text-blue-950 font-black text-xs flex items-center justify-center shadow-xl flex-shrink-0">
                                  LOGO
                                </div>
                              ))}
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm sm:text-base font-black tracking-wider uppercase text-white truncate drop-shadow">
                                {schoolSettings.name}
                              </h4>
                              {badgeRules.showMotto && (
                                <p
                                  className={`text-[8.5px] sm:text-[9.5px] font-extrabold ${currentTheme.accent} tracking-wide uppercase mt-0.5 leading-snug break-words line-clamp-2`}
                                >
                                  {schoolSettings.motto}
                                </p>
                              )}
                              {badgeRules.showSlogan && schoolSettings.slogan && (
                                <p className="text-[8px] font-semibold text-amber-200 italic tracking-wide truncate">
                                  &ldquo;{schoolSettings.slogan}&rdquo;
                                </p>
                              )}
                              {badgeRules.showSchoolEmail && (
                                <p className="text-[9px] font-mono text-amber-300 mt-0.5 truncate">
                                  ✉️ {schoolSettings.email}
                                </p>
                              )}
                              {badgeRules.showLocation && (
                                <p className="text-[9px] font-mono text-slate-100 mt-0.5 truncate">
                                  📍 {schoolSettings.location}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="px-4 py-2 flex items-center space-x-4 relative z-10 bg-white/95">
                          {badgeRules.showPhoto && (
                            <div className="w-20 h-20 aspect-square p-1 bg-white border-2 border-slate-300 shadow-sm overflow-hidden flex-shrink-0 flex items-center justify-center">
                              {member.photoUrl ? (
                                <img
                                  src={member.photoUrl}
                                  alt=""
                                  className="w-full h-full aspect-square object-cover bg-white"
                                />
                              ) : (
                                <div className="w-full h-full aspect-square bg-slate-50 flex items-center justify-center font-black text-sm text-slate-400">
                                  {member.name.substring(0, 2).toUpperCase()}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="flex-1 space-y-1 min-w-0">
                            <div>
                              <h3 className="text-xs font-black text-slate-900 leading-tight truncate">
                                {member.name}
                              </h3>
                              <div className="w-full h-[2px] bg-emerald-700 mt-0.5" />
                            </div>
                            <div className="space-y-0.5 text-[9px] font-bold text-slate-800">
                              {badgeRules.showPosition && (
                                <div className="flex items-center space-x-1 truncate">
                                  <span className="w-3 h-3 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[7px] flex-shrink-0">
                                    👤
                                  </span>
                                  <span className="truncate">
                                    Position :{" "}
                                    <span className="font-extrabold text-emerald-950 uppercase">
                                      {member.roleLabel}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {badgeRules.showLevel && (
                                <div className="flex items-center space-x-1 truncate">
                                  <span className="w-3 h-3 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center text-[7px] flex-shrink-0">
                                    🏷️
                                  </span>
                                  <span className="truncate">
                                    LEVEL :{" "}
                                    <span className="font-extrabold text-indigo-950 uppercase">
                                      {member.levelLabel}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {badgeRules.showGender && (
                                <div className="flex items-center space-x-1 truncate">
                                  <span className="w-3 h-3 rounded-full bg-pink-100 text-pink-800 flex items-center justify-center text-[7px] flex-shrink-0">
                                    ⚧️
                                  </span>
                                  <span className="truncate">
                                    Gender :{" "}
                                    <span className="font-extrabold text-slate-900 uppercase">
                                      {member.gender}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {badgeRules.showPhone && (
                                <div className="flex items-center space-x-1 truncate">
                                  <span className="w-3 h-3 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center text-[7px] flex-shrink-0">
                                    📞
                                  </span>
                                  <span className="font-mono text-[9px] truncate">
                                    {member.phone}
                                  </span>
                                </div>
                              )}
                              {badgeRules.showStaffEmail && (
                                <div className="flex items-center space-x-1 truncate">
                                  <span className="w-3 h-3 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[7px] flex-shrink-0">
                                    ✉️
                                  </span>
                                  <span className="font-mono text-[8px] text-slate-600 truncate">
                                    {member.email}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`w-full h-[36px] ${currentTheme.header} px-4 flex items-center justify-between relative z-10`}
                        >
                          <div className="px-2 py-0.5 bg-amber-400 text-slate-950 font-black text-[8px] uppercase rounded tracking-wider shadow">
                            {member.categoryBadge || "STAFF ID"}
                          </div>
                          {badgeRules.showAcademicYear && (
                            <div
                              className={`text-[8px] font-mono ${currentTheme.accent} uppercase tracking-wider text-right`}
                            >
                              ACADEMIC YEAR: {schoolSettings.academicYear || "2026-2027"}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrintSingleBadge(member.id)}
                        className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer border border-slate-700 inline-flex items-center space-x-1"
                      >
                        <span>🖨️ Print ID Card ({member.name.split(" ")[0]})</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-ROOM 4: OTHER EMPLOYEES & EDITABLE CUSTOM SCHOOL ROLES */}
      {activeSubRoom === "employees" && (
        <div
          className={`p-4 sm:p-6 rounded-2xl border-2 shadow-xl space-y-6 animate-fadeIn ${
            systemTheme === "dark"
              ? "bg-slate-900 border-slate-700"
              : "bg-gradient-to-br from-emerald-50/70 via-blue-50/40 to-white border-blue-900"
          }`}
        >
          {/* CUSTOM ROLES MANAGER (EDITABLE & DELETABLE) */}
          <div
            className={`p-4 sm:p-6 rounded-2xl border-2 shadow-sm space-y-4 ${
              systemTheme === "dark"
                ? "bg-slate-950 border-slate-700 text-white"
                : "bg-white border-emerald-400"
            }`}
          >
            <div>
              <h3 className="text-sm font-black flex items-center space-x-2">
                <span>🏷️</span>
                <span>Available School Roles (Type, Edit, or Remove Any Role)</span>
              </h3>
              <p className="text-xs opacity-75 mt-0.5">
                Every school has different workers. Register roles like Gatekeeper, Accountant,
                Secretary, or Cook—and edit or delete them anytime.
              </p>
            </div>

            <form
              onSubmit={handleAddCustomRole}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddCustomRole(e as unknown as React.FormEvent);
                }
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={newRoleInput}
                onChange={(e) => setNewRoleInput(e.target.value)}
                placeholder="Type a role e.g. Gatekeeper, Accountant, Cook..."
                className={`flex-1 px-3.5 py-2.5 border-2 rounded-xl text-xs font-bold ${
                  systemTheme === "dark"
                    ? "bg-slate-900 border-slate-700 text-white"
                    : "bg-emerald-50/30 border-emerald-300 text-slate-900"
                }`}
              />
              <button
                type="submit"
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs rounded-xl shadow transition uppercase tracking-wider cursor-pointer"
              >
                + Register Role
              </button>
            </form>

            <div className="flex flex-wrap gap-2 pt-1">
              {availableEmployeeRoles.map((roleItem) => {
                const isEditingThisRole = editingRoleOriginalName === roleItem;
                if (isEditingThisRole) {
                  return (
                    <div
                      key={roleItem}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold ${
                        systemTheme === "dark"
                          ? "bg-slate-900 border-emerald-500 text-white"
                          : "bg-emerald-50 border-emerald-500 text-slate-900"
                      }`}
                    >
                      <input
                        type="text"
                        value={editingRoleDraft}
                        onChange={(e) => setEditingRoleDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleSaveEditedRole();
                          } else if (e.key === "Escape") {
                            setEditingRoleOriginalName(null);
                            setEditingRoleDraft("");
                          }
                        }}
                        className="px-2 py-0.5 border border-emerald-400 rounded text-xs font-bold bg-white text-slate-900 w-36"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveEditedRole()}
                        className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-black cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoleOriginalName(null);
                          setEditingRoleDraft("");
                        }}
                        className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  );
                }

                return (
                  <span
                    key={roleItem}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-black ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-emerald-300"
                        : "bg-emerald-50 border-emerald-300 text-emerald-950"
                    }`}
                  >
                    <span>{roleItem}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoleOriginalName(roleItem);
                        setEditingRoleDraft(roleItem);
                      }}
                      title={`Edit role ${roleItem}`}
                      className="text-amber-700 hover:text-amber-900 dark:text-amber-300 font-black text-[10px] underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingRoleName(roleItem)}
                      title={`Delete role ${roleItem}`}
                      className="text-red-600 hover:text-red-800 font-black text-[11px] cursor-pointer"
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          {/* REGISTER OTHER EMPLOYEE FORM */}
          <div
            className={`p-4 sm:p-6 rounded-2xl border-2 shadow-sm space-y-4 ${
              systemTheme === "dark"
                ? "bg-slate-950 border-slate-700 text-white"
                : "bg-white border-blue-400"
            }`}
          >
            <h3 className="text-sm font-black flex items-center space-x-2">
              <span>🧑‍💼</span>
              <span>Register School Employee (Contact, Password, Role, Level &amp; Photo)</span>
            </h3>

            <form
              onSubmit={handleRegisterOtherEmployee}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={empFullName}
                    onChange={(e) => setEmpFullName(e.target.value)}
                    required
                    placeholder="e.g. Jean Bosco"
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-blue-50/30 border-blue-300 text-slate-900"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Gender *
                  </label>
                  <select
                    value={empGender}
                    onChange={(e) => setEmpGender(e.target.value as "Male" | "Female")}
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-blue-50/30 border-blue-300 text-slate-900"
                    }`}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    required
                    placeholder="07..."
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-mono ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-blue-50/30 border-blue-300 text-slate-900"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Email or Username *
                  </label>
                  <input
                    type="text"
                    value={empEmailOrUsername}
                    onChange={(e) => setEmpEmailOrUsername(e.target.value)}
                    required
                    placeholder="bosco@school.rw or bosco"
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-mono ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-blue-50/30 border-blue-300 text-slate-900"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Role *
                  </label>
                  <select
                    value={empRole}
                    onChange={(e) => setEmpRole(e.target.value)}
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-emerald-50/40 border-emerald-300 text-slate-900"
                    }`}
                  >
                    {availableEmployeeRoles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Level (From School Settings) *
                  </label>
                  <select
                    value={empLevel}
                    onChange={(e) => setEmpLevel(e.target.value)}
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-bold cursor-pointer ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-indigo-50/40 border-indigo-300 text-slate-900"
                    }`}
                  >
                    {activeLevelsList.map((lvl) => (
                      <option key={lvl.key} value={lvl.key}>
                        {lvl.title}
                      </option>
                    ))}
                    <option value="all">All Levels</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase mb-1">
                    Password *
                  </label>
                  <input
                    type="text"
                    value={empPassword}
                    onChange={(e) => setEmpPassword(e.target.value)}
                    required
                    placeholder="123456"
                    className={`w-full px-3 py-2.5 border-2 rounded-xl text-xs font-mono font-bold ${
                      systemTheme === "dark"
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-blue-50/30 border-blue-300 text-slate-900"
                    }`}
                  />
                </div>

                <div className="flex items-end gap-2.5">
                  <div className="flex-1">
                    <label className="block text-[10px] font-extrabold uppercase mb-1">
                      Profile Photo
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleEmployeePhotoUpload(e, false)}
                      className="w-full text-xs text-slate-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-[11px] file:font-bold file:bg-blue-900 file:text-white hover:file:bg-blue-800 cursor-pointer"
                    />
                  </div>
                  {empPhotoUrl && (
                    <img
                      src={empPhotoUrl}
                      alt="Employee preview"
                      className="w-10 h-10 rounded-full object-cover border-2 border-blue-900 shrink-0"
                    />
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-3 bg-blue-900 hover:bg-blue-800 text-amber-300 font-black text-xs rounded-xl shadow-md transition border-2 border-blue-700 cursor-pointer uppercase tracking-wider"
                >
                  + Register Employee
                </button>
              </div>
            </form>
          </div>

          {/* REGISTERED OTHER EMPLOYEES LIST (EVERY FIELD EDITABLE + DELETE WITH ALERT) */}
          <div className="space-y-4">
            <h4
              className={`text-xs font-black uppercase tracking-wide ${
                systemTheme === "dark" ? "text-slate-200" : "text-blue-950"
              }`}
            >
              Registered Other Employees ({otherEmployees.length})
            </h4>

            {otherEmployees.length === 0 ? (
              <div
                className={`p-8 rounded-2xl border-2 border-dashed text-center font-medium text-xs ${
                  systemTheme === "dark"
                    ? "bg-slate-950 border-slate-700 text-slate-400"
                    : "bg-white border-blue-300 text-slate-400"
                }`}
              >
                No other employees registered yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {otherEmployees.map((emp) => {
                  const isEditingEmp = editingEmployeeId === emp.id;
                  const roleDropdownOptions = Array.from(
                    new Set([
                      ...availableEmployeeRoles,
                      ...(editEmployeeForm.role ? [editEmployeeForm.role] : []),
                    ])
                  );
                  return (
                    <div
                      key={emp.id}
                      className={`rounded-2xl border-2 p-4 sm:p-5 shadow-sm space-y-3 ${
                        systemTheme === "dark"
                          ? "bg-slate-950 border-slate-700 text-white"
                          : "bg-white border-blue-900"
                      }`}
                    >
                      {isEditingEmp ? (
                        <div className="space-y-2.5 text-xs">
                          <div className="flex items-center gap-3">
                            {editEmployeeForm.photoUrl ? (
                              <img
                                src={editEmployeeForm.photoUrl}
                                alt=""
                                className="w-12 h-12 rounded-full object-cover border-2 border-blue-900 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-blue-900 text-amber-300 flex items-center justify-center font-black text-xs shrink-0">
                                {editEmployeeForm.fullName.substring(0, 2).toUpperCase() || "EM"}
                              </div>
                            )}
                            <div className="flex-1">
                              <label className="block font-bold text-[10px] mb-1">
                                Change Profile Photo:
                              </label>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleEmployeePhotoUpload(e, true)}
                                className="w-full text-[11px] text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[10px] file:font-bold file:bg-blue-900 file:text-white cursor-pointer"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-bold text-[10px]">Full Name:</label>
                            <input
                              type="text"
                              value={editEmployeeForm.fullName}
                              onChange={(e) =>
                                setEditEmployeeForm({
                                  ...editEmployeeForm,
                                  fullName: e.target.value,
                                })
                              }
                              className={`w-full px-2.5 py-1.5 border rounded font-black ${
                                systemTheme === "dark"
                                  ? "bg-slate-900 border-slate-700 text-white"
                                  : "border-blue-400"
                              }`}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-[10px]">Gender:</label>
                              <select
                                value={editEmployeeForm.gender}
                                onChange={(e) =>
                                  setEditEmployeeForm({
                                    ...editEmployeeForm,
                                    gender: e.target.value as "Male" | "Female",
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-bold cursor-pointer ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              >
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-bold text-[10px]">Role:</label>
                              <select
                                value={editEmployeeForm.role}
                                onChange={(e) =>
                                  setEditEmployeeForm({
                                    ...editEmployeeForm,
                                    role: e.target.value,
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-bold cursor-pointer ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400 bg-white text-slate-900"
                                }`}
                              >
                                {roleDropdownOptions.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-[10px]">Phone:</label>
                              <input
                                type="text"
                                value={editEmployeeForm.phone}
                                onChange={(e) =>
                                  setEditEmployeeForm({
                                    ...editEmployeeForm,
                                    phone: e.target.value,
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-mono ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-[10px]">
                                Email / Username:
                              </label>
                              <input
                                type="text"
                                value={editEmployeeForm.emailOrUsername}
                                onChange={(e) =>
                                  setEditEmployeeForm({
                                    ...editEmployeeForm,
                                    emailOrUsername: e.target.value,
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-mono ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-[10px]">
                                Level (From School Settings):
                              </label>
                              <select
                                value={editEmployeeForm.level}
                                onChange={(e) =>
                                  setEditEmployeeForm({
                                    ...editEmployeeForm,
                                    level: e.target.value,
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-bold cursor-pointer ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400 bg-white text-slate-900"
                                }`}
                              >
                                {activeLevelsList.map((lvl) => (
                                  <option key={lvl.key} value={lvl.key}>
                                    {lvl.title}
                                  </option>
                                ))}
                                <option value="all">All Levels</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-bold text-[10px]">Password:</label>
                              <input
                                type="text"
                                value={editEmployeeForm.password}
                                onChange={(e) =>
                                  setEditEmployeeForm({
                                    ...editEmployeeForm,
                                    password: e.target.value,
                                  })
                                }
                                className={`w-full px-2 py-1.5 border rounded font-mono font-bold ${
                                  systemTheme === "dark"
                                    ? "bg-slate-900 border-slate-700 text-white"
                                    : "border-blue-400"
                                }`}
                              />
                            </div>
                          </div>

                          <div className="flex justify-end space-x-2 pt-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEditEmployee(emp.id)}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEmployeeId(null)}
                              className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center space-x-3 min-w-0">
                              {emp.photoUrl ? (
                                <img
                                  src={emp.photoUrl}
                                  alt=""
                                  className="w-11 h-11 rounded-full object-cover border-2 border-blue-900 shadow-xs flex-shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-emerald-800 text-amber-300 flex items-center justify-center font-bold text-xs flex-shrink-0">
                                  {emp.fullName.substring(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <h5
                                  className={`text-sm font-black truncate ${
                                    systemTheme === "dark" ? "text-white" : "text-slate-900"
                                  }`}
                                >
                                  {emp.fullName}
                                </h5>
                                <div className="text-[10px] font-bold text-slate-400 flex flex-wrap items-center gap-1.5">
                                  <span>{emp.gender}</span>
                                  <span>•</span>
                                  <span className="font-mono">{emp.phone}</span>
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 truncate">
                                  {emp.emailOrUsername}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center space-x-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEditEmployee(emp)}
                                className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg font-bold text-[10px] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingEmployee(emp)}
                                className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-900 border border-red-300 rounded-lg font-bold text-[10px] cursor-pointer"
                              >
                                Del
                              </button>
                            </div>
                          </div>

                          <div
                            className={`p-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                              systemTheme === "dark"
                                ? "bg-slate-900 border-slate-700"
                                : "bg-emerald-50/50 border-emerald-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-black text-emerald-700 dark:text-emerald-300">
                                Role: {emp.role}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 text-[9px] font-black uppercase">
                                Level: {getLevelDisplayTitle(emp.level)}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono opacity-80">
                              Pass: {emp.password || "••••••"}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
