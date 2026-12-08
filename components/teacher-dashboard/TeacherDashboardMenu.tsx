"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  TeacherSession,
  TeacherNavSection,
  formatTermLabel,
  norm,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherDashboardMenuProps {
  session: TeacherSession;
  activeSection: TeacherNavSection;
  onSelectSection: (section: TeacherNavSection) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const UI_COPY: Record<
  PortalLanguage,
  {
    menuBtn: string;
    closeBtn: string;
    navigationTitle: string;
    signOut: string;
    languageLabel: string;
    portalPill: string;
    welcomeNav: string;
    welcomeDesc: string;
    marksNav: string;
    marksDesc: string;
    timetableNav: string;
    timetableDesc: string;
    documentsNav: string;
    documentsDesc: string;
    reportsNav: string;
    reportsDesc: string;
  }
> = {
  en: {
    menuBtn: "Menu",
    closeBtn: "Close",
    navigationTitle: "Teacher Navigation",
    signOut: "Sign Out",
    languageLabel: "Language",
    portalPill: "Official Teacher Portal",
    welcomeNav: "Welcome Board",
    welcomeDesc: "Daily overview, motivation & quick launch",
    marksNav: "Registering Marks",
    marksDesc: "Term assessments, midterms, exams & daily sheet",
    timetableNav: "Timetable",
    timetableDesc: "Teaching schedule & class timetable",
    documentsNav: "My Documents",
    documentsDesc: "Protected official staff identity card",
    reportsNav: "Report Card",
    reportsDesc: "Class-teacher report cards (view only)",
  },
  fr: {
    menuBtn: "Menu",
    closeBtn: "Fermer",
    navigationTitle: "Navigation Enseignant",
    signOut: "Déconnexion",
    languageLabel: "Langue",
    portalPill: "Portail Officiel Enseignant",
    welcomeNav: "Tableau d'Accueil",
    welcomeDesc: "Aperçu du jour, motivation & accès rapide",
    marksNav: "Saisie des Notes",
    marksDesc: "Évaluations, interros, examens & cahier journalier",
    timetableNav: "Emploi du Temps",
    timetableDesc: "Horaire des cours & emploi de classe",
    documentsNav: "Mes Documents",
    documentsDesc: "Carte professionnelle protégée",
    reportsNav: "Bulletins Scolaires",
    reportsDesc: "Bulletins de classe (lecture seule)",
  },
  rw: {
    menuBtn: "Ibice",
    closeBtn: "Funga",
    navigationTitle: "Amahitamo y'Umwarimu",
    signOut: "Sohoka",
    languageLabel: "Ururimi",
    portalPill: "Urubuga Rwemewe rw'Abarimu",
    welcomeNav: "Ikaze",
    welcomeDesc: "Incamake y'umunsi, imbaraga & aho uhera",
    marksNav: "Kwandika Amanota",
    marksDesc: "Ibizamini by'igihembwe, ibyo hagati & ibya buri munsi",
    timetableNav: "Ingengabihe",
    timetableDesc: "Amasaha yo kwigisha & ingengabihe y'ishuri",
    documentsNav: "Inyandiko Zanjye",
    documentsDesc: "Ikarita y'akazi irinzwe",
    reportsNav: "Indangamanota",
    reportsDesc: "Indangamanota z'ishuri (gusoma gusa)",
  },
  sw: {
    menuBtn: "Menyu",
    closeBtn: "Funga",
    navigationTitle: "Urambuzi wa Mwalimu",
    signOut: "Ondoka",
    languageLabel: "Lugha",
    portalPill: "Tovuti Rasmi ya Walimu",
    welcomeNav: "Ubao wa Karibu",
    welcomeDesc: "Muhtasari wa siku, motisha & ufikiaji wa haraka",
    marksNav: "Kusajili Alama",
    marksDesc: "Mitihani ya muhula, katikati ya muhula & ya kila siku",
    timetableNav: "Ratiba ya Masomo",
    timetableDesc: "Ratiba ya kufundisha & darasa",
    documentsNav: "Nyaraka Zangu",
    documentsDesc: "Kitambulisho rasmi cha mtumishi",
    reportsNav: "Kadi za Matokeo",
    reportsDesc: "Matokeo ya darasa (kutazama tu)",
  },
};

const LANGUAGE_OPTIONS: { code: PortalLanguage; label: string; short: string }[] = [
  { code: "en", label: "English", short: "EN" },
  { code: "fr", label: "Français", short: "FR" },
  { code: "rw", label: "Kinyarwanda", short: "RW" },
  { code: "sw", label: "Kiswahili", short: "SW" },
];

function formatRoleWithClassStream(roleText: string, classStream?: string): string {
  const cleanRole = (roleText || "Teacher").trim();
  const cleanClass = (classStream || "").trim();
  const normalized = cleanRole.toLowerCase();

  const isClassTeacher =
    normalized.includes("class teacher") ||
    normalized.includes("titulaire") ||
    normalized.includes("umwarimu w'ishuri") ||
    normalized.includes("mwalimu wa darasa");

  if (!isClassTeacher || !cleanClass) {
    return cleanRole;
  }

  if (normalized.includes(cleanClass.toLowerCase())) {
    return cleanRole;
  }

  return `${cleanRole} • ${cleanClass}`;
}

export default function TeacherDashboardMenu({
  session,
  activeSection,
  onSelectSection,
  onLogout,
  children,
}: TeacherDashboardMenuProps) {
  const { schoolId, teacherId, teacherName } = session;

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [langMenuOpen, setLangMenuOpen] = useState<boolean>(false);
  const [lang, setLang] = useState<PortalLanguage>("en");
  const [schoolName, setSchoolName] = useState<string>(
    session.schoolName || "SCHOOL PORTAL"
  );
  const [schoolLogo, setSchoolLogo] = useState<string>("");
  const [activeTerm, setActiveTerm] = useState<string>("TERM 1");
  const [academicYear, setAcademicYear] = useState<string>("2026-2027");
  const [teacherPhoto, setTeacherPhoto] = useState<string>(
    session.photoUrl || ""
  );
  const [teacherRole, setTeacherRole] = useState<string>(() =>
    formatRoleWithClassStream(
      session.role || "Teacher",
      (session as any).assignedClassStream
    )
  );

  const langDropdownRef = useRef<HTMLDivElement | null>(null);

  const loadBrandingAndProfile = useCallback(() => {
    if (typeof window === "undefined" || !schoolId) return;

    const cleanId = norm(schoolId).replace(/\s+/g, "");
    const savedLang =
      localStorage.getItem(`portal_lang_${schoolId}`) ||
      localStorage.getItem(`portal_lang_${cleanId}`);
    if (
      savedLang === "en" ||
      savedLang === "fr" ||
      savedLang === "rw" ||
      savedLang === "sw"
    ) {
      setLang(savedLang);
    }

    setSchoolName(
      localStorage.getItem(`school_name_${schoolId}`) ||
        session.schoolName ||
        "SCHOOL PORTAL"
    );
    setSchoolLogo(
      localStorage.getItem(`school_logo_base64_${schoolId}`) ||
        localStorage.getItem(`school_logo_${schoolId}`) ||
        localStorage.getItem(`school_badge_${schoolId}`) ||
        ""
    );
    setActiveTerm(
      localStorage.getItem(`school_active_term_${schoolId}`) || "TERM 1"
    );
    setAcademicYear(
      localStorage.getItem(`school_academic_year_${schoolId}`) || "2026-2027"
    );

    let resolvedPhoto = session.photoUrl || "";
    let resolvedRole = session.role || "Teacher";
    let resolvedClassStream = String((session as any).assignedClassStream || "");

    const rawStaff =
      localStorage.getItem(`school_staff_directory_${schoolId}`) ||
      localStorage.getItem(`school_teachers_${schoolId}`) ||
      localStorage.getItem(`school_staff_${schoolId}`);

    if (rawStaff) {
      try {
        const parsed = JSON.parse(rawStaff);
        if (Array.isArray(parsed)) {
          const matched = parsed.find(
            (m: any) =>
              (teacherId && norm(String(m.id ?? "")) === norm(teacherId)) ||
              (teacherName &&
                norm(String(m.name ?? m.fullName ?? "")) === norm(teacherName))
          );
          if (matched) {
            resolvedPhoto =
              String(
                matched.photoUrl ??
                  matched.photoBase64 ??
                  matched.avatarUrl ??
                  matched.photo ??
                  ""
              ) || resolvedPhoto;
            resolvedRole = String(
              matched.role ?? matched.position ?? resolvedRole
            );
            resolvedClassStream = String(
              matched.assignedClassStream ?? resolvedClassStream ?? ""
            );
          }
        }
      } catch {}
    }

    setTeacherPhoto(resolvedPhoto);
    setTeacherRole(formatRoleWithClassStream(resolvedRole, resolvedClassStream));
  }, [schoolId, teacherId, teacherName, session]);

  useEffect(() => {
    loadBrandingAndProfile();
    const sync = () => loadBrandingAndProfile();
    window.addEventListener("storage", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
    };
  }, [loadBrandingAndProfile]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        langDropdownRef.current &&
        !langDropdownRef.current.contains(e.target as Node)
      ) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [langMenuOpen]);

  const handleLanguageChange = (nextLang: PortalLanguage) => {
    setLang(nextLang);
    setLangMenuOpen(false);
    if (typeof window !== "undefined" && schoolId) {
      const cleanId = norm(schoolId).replace(/\s+/g, "");
      localStorage.setItem(`portal_lang_${schoolId}`, nextLang);
      localStorage.setItem(`portal_lang_${cleanId}`, nextLang);
      window.dispatchEvent(
        new CustomEvent("portalLanguageChanged", {
          detail: { schoolId, lang: nextLang },
        })
      );
    }
  };

  const t = UI_COPY[lang];
  const currentLangObj =
    LANGUAGE_OPTIONS.find((opt) => opt.code === lang) || LANGUAGE_OPTIONS[0];

  const navItems: {
    key: TeacherNavSection;
    title: string;
    desc: string;
    badge: string;
  }[] = useMemo(
    () => [
      {
        key: "welcome",
        title: t.welcomeNav,
        desc: t.welcomeDesc,
        badge: "00",
      },
      {
        key: "marks",
        title: t.marksNav,
        desc: t.marksDesc,
        badge: "01",
      },
      {
        key: "timetable",
        title: t.timetableNav,
        desc: t.timetableDesc,
        badge: "02",
      },
      {
        key: "documents",
        title: t.documentsNav,
        desc: t.documentsDesc,
        badge: "03",
      },
      {
        key: "reports",
        title: t.reportsNav,
        desc: t.reportsDesc,
        badge: "04",
      },
    ],
    [t]
  );

  const activeNavMeta = useMemo(
    () => navItems.find((item) => item.key === activeSection) || navItems[0],
    [navItems, activeSection]
  );

  const handlePickSection = (section: TeacherNavSection) => {
    onSelectSection(section);
    setSidebarOpen(false);
  };

  const schoolInitials = schoolName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 3)
    .join("")
    .toUpperCase();

  const teacherInitials = teacherName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const translatedTerm = formatTermLabel(activeTerm, lang);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* COMPACT EXECUTIVE TOP HEADER */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-[#0f172a] via-[#1e1b4b] to-[#134e4a] text-white border-b border-amber-300/60 shadow-md">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-1.5 flex items-center justify-between gap-3">
          {/* Left Cluster: Compact Menu + Logo + School Info + Teacher Profile Together */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-expanded={sidebarOpen}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] uppercase tracking-wider shadow-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <span className="text-xs leading-none">
                {sidebarOpen ? "✕" : "☰"}
              </span>
              <span>{sidebarOpen ? t.closeBtn : t.menuBtn}</span>
            </button>

            {/* Compact School Logo */}
            <div className="w-9 h-9 rounded-xl bg-white border border-amber-300 shadow-xs overflow-hidden flex items-center justify-center shrink-0">
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt={schoolName}
                  className="w-full h-full object-contain p-0.5"
                />
              ) : (
                <span className="text-[11px] font-black text-slate-950 tracking-wider">
                  {schoolInitials || "SCH"}
                </span>
              )}
            </div>

            {/* Compact School Identity */}
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[9px] font-black uppercase tracking-widest text-amber-300">
                  {t.portalPill}
                </span>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-white/15 text-teal-100">
                  {translatedTerm} • {academicYear}
                </span>
              </div>
              <h1 className="text-xs sm:text-sm font-black uppercase tracking-tight text-white truncate max-w-[240px] sm:max-w-xs">
                {schoolName}
              </h1>
            </div>

            {/* Compact Teacher Name, Role & Profile Pic Beside School Info */}
            <div className="flex items-center gap-2 pl-0 sm:pl-3 sm:border-l border-white/20">
              <div className="w-8 h-8 rounded-full border border-amber-300 bg-teal-900 overflow-hidden flex items-center justify-center shrink-0">
                {teacherPhoto ? (
                  <img
                    src={teacherPhoto}
                    alt={teacherName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] font-black text-amber-300">
                    {teacherInitials || "TR"}
                  </span>
                )}
              </div>
              <div className="leading-tight min-w-0">
                <div className="text-xs font-black text-white truncate max-w-[180px]">
                  {teacherName}
                </div>
                <div className="text-[9px] font-extrabold text-amber-300 uppercase tracking-wide truncate max-w-[240px]">
                  {teacherRole}
                </div>
              </div>
            </div>
          </div>

          {/* Right Cluster: Compact Language Icon Switcher Popover */}
          <div ref={langDropdownRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              aria-expanded={langMenuOpen}
              aria-label={t.languageLabel}
              title={t.languageLabel}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-amber-300/50 text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5 text-amber-300"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                <path d="M2 12h20" />
              </svg>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                {currentLangObj.short}
              </span>
              <span className="text-[9px] text-slate-200">▾</span>
            </button>

            {langMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-[#0f172a] border border-amber-300/80 shadow-2xl p-1 z-40 space-y-0.5">
                <div className="px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-teal-200/80 border-b border-white/10">
                  {t.languageLabel}
                </div>
                {LANGUAGE_OPTIONS.map((opt) => {
                  const isSelected = lang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleLanguageChange(opt.code)}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                        isSelected
                          ? "bg-amber-400 text-slate-950 font-black"
                          : "text-slate-100 hover:bg-white/10"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`text-[10px] font-mono uppercase ${
                          isSelected ? "text-slate-900" : "text-amber-300"
                        }`}
                      >
                        {opt.short}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* SMART EXECUTIVE SLIDE-OUT SIDEBAR DRAWER */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs transition-opacity"
          />

          <aside className="relative z-10 w-80 max-w-[88vw] bg-gradient-to-b from-[#16213e] via-[#1b2a4a] to-[#0f3d3e] text-white h-full border-r-2 border-amber-300/80 shadow-2xl flex flex-col justify-between p-5 overflow-y-auto">
            <div className="space-y-4">
              {/* Top School Crest & Close */}
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-white/15">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white border-2 border-amber-300 overflow-hidden flex items-center justify-center shrink-0 shadow-xs">
                    {schoolLogo ? (
                      <img
                        src={schoolLogo}
                        alt={schoolName}
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : (
                      <span className="text-xs font-black text-slate-950">
                        {schoolInitials || "SCH"}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      {t.navigationTitle}
                    </div>
                    <div className="text-xs font-black text-white truncate">
                      {schoolName}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-black text-amber-300 transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Teacher Profile Card Inside Sidebar */}
              <div className="p-3 rounded-2xl bg-white/10 border border-white/15 flex items-center gap-3 shadow-xs">
                <div className="w-11 h-11 rounded-full border-2 border-amber-300 bg-gradient-to-br from-indigo-500 to-teal-500 overflow-hidden flex items-center justify-center shrink-0">
                  {teacherPhoto ? (
                    <img
                      src={teacherPhoto}
                      alt={teacherName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-black text-white">
                      {teacherInitials || "TR"}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">
                    {teacherName}
                  </div>
                  <div className="text-[10px] font-extrabold text-amber-300 uppercase tracking-wide truncate">
                    {teacherRole}
                  </div>
                </div>
              </div>

              {/* Navigation Items */}
              <nav className="space-y-2">
                {navItems.map((item) => {
                  const isCurrent = activeSection === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handlePickSection(item.key)}
                      className={`w-full p-3 rounded-2xl border text-left transition flex items-start gap-3 cursor-pointer ${
                        isCurrent
                          ? "bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-300 text-slate-950 border-amber-200 shadow-md"
                          : "bg-white/8 hover:bg-white/15 text-white border-white/12"
                      }`}
                    >
                      <span
                        className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-black shrink-0 mt-0.5 ${
                          isCurrent
                            ? "bg-[#0f172a] text-amber-300"
                            : "bg-teal-900/80 text-amber-300 border border-white/10"
                        }`}
                      >
                        {item.badge}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-black leading-snug">
                          {item.title}
                        </div>
                        <div
                          className={`text-[10px] mt-0.5 leading-snug ${
                            isCurrent
                              ? "text-slate-900/85 font-semibold"
                              : "text-slate-200/80"
                          }`}
                        >
                          {item.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Sidebar Footer Sign Out */}
            <div className="pt-4 mt-5 border-t border-white/15">
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white text-xs font-black uppercase tracking-wider shadow-sm transition cursor-pointer"
              >
                {t.signOut}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* EXPANDED ACTIVE WORKSPACE */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-5 py-2.5 space-y-2.5">
        {activeSection !== "welcome" && (
          <div className="bg-white rounded-xl border border-slate-300 px-3.5 py-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#16213e] text-amber-300 font-mono text-[10px] font-black">
                {activeNavMeta.badge}
              </span>
              <span className="text-[11px] font-black uppercase tracking-wide text-slate-900">
                {activeNavMeta.title}
              </span>
              <span className="hidden md:inline text-[11px] text-slate-500">
                — {activeNavMeta.desc}
              </span>
            </div>

            <div className="text-[10px] font-bold text-slate-600">
              {schoolName} • {translatedTerm}
            </div>
          </div>
        )}

        <div className="w-full">{children}</div>
      </main>
    </div>
  );
}