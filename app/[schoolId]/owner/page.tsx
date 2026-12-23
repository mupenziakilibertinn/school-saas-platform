"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import OverviewRoom from "@/components/owner-dashboard/OverviewRoom";
import AccountantRoom from "@/components/owner-dashboard/AccountantRoom";
import LibraryRoom from "@/components/owner-dashboard/LibraryRoom";
import SchoolSettingsRoom from "@/components/owner-dashboard/SchoolSettingsRoom";
import StaffManagementRoom from "@/components/owner-dashboard/StaffManagementRoom";
import StudentRegistrationRoom from "@/components/owner-dashboard/StudentRegistrationRoom";
import TimetableRoom from "@/components/owner-dashboard/TimetableRoom";
import MarkAnalysisRoom from "@/components/owner-dashboard/MarkAnalysisRoom";
import PromotionRepeatRoom from "@/components/owner-dashboard/PromotionRepeatRoom";
import ReportCardRoom from "@/components/owner-dashboard/ReportCardRoom";

type OwnerTab =
  | "overview"
  | "accountant"
  | "library"
  | "staff"
  | "students"
  | "timetable"
  | "promotion"
  | "analysis"
  | "reports"
  | "settings";

interface TabItem {
  key: OwnerTab;
  label: string;
  activeTitle: string;
  icon: string;
  isSystemGroup?: boolean;
}

function cleanCompact(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function getTenantKeys(tenant: any): string[] {
  if (!tenant || typeof tenant !== "object") return [];
  const rawList = [
    tenant.tenantCode,
    tenant.slug,
    tenant.id,
    ...(Array.isArray(tenant.aliases) ? tenant.aliases : []),
  ];
  return Array.from(
    new Set(rawList.map((item) => String(item ?? "").trim()).filter(Boolean))
  );
}

function OwnerDashboardContent() {
  const params = useParams<{ schoolId: string }>();
  const router = useRouter();

  const rawSchoolId = decodeURIComponent(params?.schoolId || "").trim();
  const cleanId = useMemo(
    () => rawSchoolId.toLowerCase().replace(/\s+/g, ""),
    [rawSchoolId]
  );

  // Always opens directly on the welcome/overview page with the rooms hidden
  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");
  const [isRoomsMenuOpen, setIsRoomsMenuOpen] = useState<boolean>(false);
  const [authorized, setAuthorized] = useState<boolean>(false);
  const [firebaseSignedIn, setFirebaseSignedIn] = useState<boolean>(false);
  const [schoolName, setSchoolName] = useState<string>("");
  const [schoolLogo, setSchoolLogo] = useState<string>("");
  const [displayCode, setDisplayCode] = useState<string>(
    rawSchoolId.toLowerCase() || ""
  );

  const roomsDrawerRef = useRef<HTMLElement | null>(null);
  const roomsToggleBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseSignedIn(Boolean(user));
    });
    return () => unsubscribe();
  }, []);

  // Close the rooms menu when clicking anywhere outside the drawer (on large screens or open room)
  useEffect(() => {
    if (!isRoomsMenuOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const clickedInsideDrawer = roomsDrawerRef.current?.contains(target);
      const clickedToggleButton = roomsToggleBtnRef.current?.contains(target);
      if (!clickedInsideDrawer && !clickedToggleButton) {
        setIsRoomsMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isRoomsMenuOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;

    async function verifyAndLoadSchool() {
      const targetCompact = cleanCompact(rawSchoolId);
      let matchedTenant: any = null;

      const rawTenants = localStorage.getItem("super_admin_schools");
      if (rawTenants && targetCompact) {
        try {
          const list = JSON.parse(rawTenants);
          if (Array.isArray(list)) {
            matchedTenant =
              list.find((t: any) =>
                getTenantKeys(t).some((k) => cleanCompact(k) === targetCompact)
              ) || null;
          }
        } catch {
          matchedTenant = null;
        }
      }

      if (!matchedTenant && targetCompact) {
        try {
          const directSlug = cleanId || rawSchoolId.toLowerCase();
          if (directSlug) {
            const directSnap = await getDoc(doc(db, "schools", directSlug));
            if (directSnap.exists()) {
              matchedTenant = { id: directSnap.id, ...directSnap.data() };
            }
          }
          if (!matchedTenant) {
            const allSchoolsSnap = await getDocs(collection(db, "schools"));
            for (const d of allSchoolsSnap.docs) {
              const candidate = { id: d.id, ...d.data() };
              if (
                getTenantKeys(candidate).some(
                  (k) => cleanCompact(k) === targetCompact
                )
              ) {
                matchedTenant = candidate;
                break;
              }
            }
          }
        } catch {
          // Keep null if Firestore is unreachable
        }
      }

      if (cancelled) return;

      if (!matchedTenant) {
        router.replace(`/${rawSchoolId}/login`);
        return;
      }

      const tenantKeys = getTenantKeys(matchedTenant);
      const canonicalSlug = String(
        matchedTenant.tenantCode || cleanId || rawSchoolId
      )
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "");

      const candidateKeys = Array.from(
        new Set(
          [
            ...tenantKeys,
            ...tenantKeys.map((k) => k.toLowerCase()),
            canonicalSlug,
            cleanId,
            rawSchoolId,
          ]
            .map((k) => k.trim())
            .filter(Boolean)
        )
      );

      const rawSession = candidateKeys
        .map((k) => localStorage.getItem(`owner_session_${k}`))
        .find((val) => Boolean(val));

      if (!rawSession && !firebaseSignedIn) {
        router.replace(`/${canonicalSlug}/login`);
        return;
      }

      const readSchoolKey = (prefix: string): string => {
        for (const k of candidateKeys) {
          const val = localStorage.getItem(`${prefix}_${k}`);
          if (val !== null && val !== "") return val;
        }
        return "";
      };

      const storedName =
        matchedTenant.schoolName ||
        matchedTenant.name ||
        readSchoolKey("school_name") ||
        canonicalSlug.toUpperCase();

      const storedLogo =
        matchedTenant.logoUrl ||
        readSchoolKey("school_logo_base64") ||
        readSchoolKey("school_logo") ||
        readSchoolKey("school_badge") ||
        "";

      setSchoolName(storedName);
      setSchoolLogo(storedLogo);
      setDisplayCode(String(matchedTenant.tenantCode || canonicalSlug));
      setActiveTab("overview");
      setIsRoomsMenuOpen(false);
      setAuthorized(true);
    }

    verifyAndLoadSchool();

    return () => {
      cancelled = true;
    };
  }, [cleanId, firebaseSignedIn, rawSchoolId, router]);

  if (!authorized) return null;

  const operationalRooms: TabItem[] = [
    {
      key: "overview",
      label: "Dashboard Overview",
      activeTitle: "EXECUTIVE WELCOME & OVERVIEW",
      icon: "🏠",
    },
    {
      key: "accountant",
      label: "Accountant & Billing",
      activeTitle: "ACCOUNTANT, FEES & FINANCE",
      icon: "💳",
    },
    {
      key: "library",
      label: "Library & Catalog",
      activeTitle: "SCHOOL LIBRARY & BOOK LOANS",
      icon: "📚",
    },
    {
      key: "staff",
      label: "Staff & Teacher Assignment",
      activeTitle: "STAFF & TEACHER ASSIGNMENT",
      icon: "👨‍🏫",
    },
    {
      key: "students",
      label: "Student Registration",
      activeTitle: "STUDENT REGISTRATION & DIRECTORY",
      icon: "🎓",
    },
    {
      key: "timetable",
      label: "Timetable & Schedules",
      activeTitle: "TIMETABLE & SCHEDULES",
      icon: "🗓️",
    },
    {
      key: "promotion",
      label: "Promotion & Repetitions",
      activeTitle: "PROMOTION & REPETITIONS",
      icon: "🔄",
    },
    {
      key: "analysis",
      label: "Mark Analysis",
      activeTitle: "MARK ANALYSIS & PERFORMANCE",
      icon: "📈",
    },
    {
      key: "reports",
      label: "Report Cards",
      activeTitle: "REPORT CARDS & PRINTING",
      icon: "📄",
    },
  ];

  const settingsRoom: TabItem = {
    key: "settings",
    label: "School Settings",
    activeTitle: "SCHOOL SETTINGS & IDENTITY",
    icon: "⚙️",
    isSystemGroup: true,
  };

  const allRooms = [...operationalRooms, settingsRoom];
  const currentTab = allRooms.find((t) => t.key === activeTab) || operationalRooms[0];

  const handleSelectRoom = (key: OwnerTab) => {
    setActiveTab(key);
    setIsRoomsMenuOpen(false);
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch {}
    if (typeof window !== "undefined") {
      localStorage.removeItem(`owner_session_${cleanId}`);
      localStorage.removeItem(`owner_session_${rawSchoolId}`);
      localStorage.removeItem(`owner_session_${displayCode}`);
    }
    router.push(`/${rawSchoolId}/login`);
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-b from-[#94a3b8] to-[#cbd5e1] text-slate-900">
      {/* ROOMS PANEL: SHOWN AFTER CLICKING "ROOMS MENU", AND HIDDEN ON ROOM SELECTION OR OUTSIDE CLICK */}
      {isRoomsMenuOpen && (
        <aside
          ref={roomsDrawerRef}
          className="w-64 shrink-0 bg-[#0b132b] text-white flex flex-col justify-between p-4 border-r border-slate-800 h-screen sticky top-0 z-40 shadow-2xl"
        >
          <div className="flex flex-col min-h-0 flex-1 space-y-3">
            <div className="px-1 pt-1 border-b border-slate-800 pb-3 shrink-0 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight text-white truncate">
                  {schoolName}
                </div>
                <div className="text-xs font-mono font-bold text-amber-400 mt-1 truncate">
                  Link: /{displayCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRoomsMenuOpen(false)}
                className="text-xs font-bold text-slate-400 hover:text-white px-1.5 py-0.5 cursor-pointer"
                aria-label="Hide rooms menu"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
              {/* Operational Rooms */}
              <div className="space-y-1.5">
                <div className="px-2 text-[10px] font-black uppercase tracking-wider text-sky-300/80">
                  School Rooms
                </div>
                {operationalRooms.map((room) => {
                  const isActive = activeTab === room.key;
                  return (
                    <button
                      key={room.key}
                      type="button"
                      onClick={() => handleSelectRoom(room.key)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-extrabold text-left transition cursor-pointer ${
                        isActive
                          ? "bg-amber-500 text-slate-950 shadow-md"
                          : "bg-[#14213d] hover:bg-[#1d2f54] text-slate-100"
                      }`}
                    >
                      <span className="text-sm shrink-0">{room.icon}</span>
                      <span className="truncate">{room.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Isolated System / Configuration Group */}
              <div className="pt-3 mt-2 border-t border-slate-700/90 space-y-1.5">
                <div className="px-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-300/80">
                  <span>System Control</span>
                  <span>🔒</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectRoom(settingsRoom.key)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold text-left border transition cursor-pointer ${
                    activeTab === settingsRoom.key
                      ? "bg-amber-500 text-slate-950 border-amber-300 shadow-md"
                      : "bg-slate-900/90 hover:bg-slate-800 text-slate-300 border-slate-700/80"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="text-sm shrink-0">{settingsRoom.icon}</span>
                    <span className="truncate">{settingsRoom.label}</span>
                  </span>
                  <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-800 text-amber-300/90 shrink-0">
                    Config
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full px-3.5 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </aside>
      )}

      {/* MAIN WORKSPACE WITH BALANCED MEDIUM SLATE BACKGROUND */}
      <main className="flex-1 min-w-0 bg-gradient-to-b from-[#94a3b8] to-[#cbd5e1]">
        {/* STICKY TOP BAR: STAYS VISIBLE ON SCROLL */}
        <header className="sticky top-0 z-30 bg-[#0b132b] text-white border-b-2 border-amber-400/70 shadow-lg px-4 sm:px-6 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                ref={roomsToggleBtnRef}
                type="button"
                onClick={() => setIsRoomsMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 text-xs font-black uppercase tracking-wider shadow-md hover:brightness-105 transition cursor-pointer border border-amber-300"
              >
                <span>👑</span>
                <span>{isRoomsMenuOpen ? "Hide Rooms" : "Rooms Menu"}</span>
              </button>

              <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                ACTIVE ROOM:
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#14213d] border border-amber-400/50 text-amber-200 text-[11px] font-black uppercase tracking-wide whitespace-nowrap">
                {currentTab.activeTitle}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14213d] border border-slate-700 text-white text-xs font-bold shadow-2xs whitespace-nowrap">
                <span>🏛️</span>
                <span>{schoolName}</span>
              </span>

              {schoolLogo && (
                <div className="w-10 h-10 rounded-lg bg-white border border-amber-300/80 shadow-sm flex items-center justify-center p-1 shrink-0">
                  <img
                    src={schoolLogo}
                    alt={`${schoolName} logo`}
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto p-4 sm:p-6">
          <section>
            {activeTab === "overview" && <OverviewRoom />}
            {activeTab === "accountant" && <AccountantRoom schoolId={displayCode || cleanId} />}
            {activeTab === "library" && <LibraryRoom schoolId={displayCode || cleanId} />}
            {activeTab === "staff" && <StaffManagementRoom />}
            {activeTab === "students" && <StudentRegistrationRoom />}
            {activeTab === "timetable" && <TimetableRoom />}
            {activeTab === "promotion" && <PromotionRepeatRoom />}
            {activeTab === "analysis" && <MarkAnalysisRoom />}
            {activeTab === "reports" && <ReportCardRoom />}
            {activeTab === "settings" && <SchoolSettingsRoom />}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function SchoolOwnerDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#94a3b8]" />}>
      <OwnerDashboardContent />
    </Suspense>
  );
}