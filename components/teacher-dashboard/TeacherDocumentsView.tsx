"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  StaffMember,
  TeacherSession,
  norm,
  splitList,
  usePortalLanguage,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherDocumentsViewProps {
  session: TeacherSession;
}

type LevelKey = "nursery" | "primary" | "oLevel" | "aLevel";

interface ClassStreamItem {
  id?: string;
  level: LevelKey | string;
  name: string;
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

interface LibraryBookItem {
  id: string;
  title: string;
  code?: string;
  author?: string;
  borrowedDate?: string;
  dueDate?: string;
  status?: string;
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

const BADGE_THEMES: Record<
  string,
  { header: string; accent: string; bgCard: string }
> = {
  emerald: {
    header:
      "bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-emerald-800",
  },
  navy: {
    header:
      "bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-blue-950",
  },
  indigo: {
    header:
      "bg-gradient-to-r from-indigo-950 via-indigo-900 to-purple-900 text-white",
    accent: "text-cyan-300",
    bgCard: "bg-white border-indigo-900",
  },
  crimson: {
    header:
      "bg-gradient-to-r from-rose-950 via-rose-900 to-red-900 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-rose-900",
  },
  slate: {
    header:
      "bg-gradient-to-r from-slate-900 via-slate-800 to-zinc-900 text-white",
    accent: "text-amber-400",
    bgCard: "bg-white border-slate-800",
  },
  amber: {
    header:
      "bg-gradient-to-r from-amber-950 via-amber-900 to-yellow-900 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-amber-800",
  },
  teal: {
    header:
      "bg-gradient-to-r from-teal-950 via-teal-900 to-cyan-900 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-teal-800",
  },
  purple: {
    header:
      "bg-gradient-to-r from-purple-950 via-purple-900 to-violet-900 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-purple-900",
  },
  cyan: {
    header:
      "bg-gradient-to-r from-cyan-950 via-sky-900 to-blue-900 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-cyan-800",
  },
  black: {
    header:
      "bg-gradient-to-r from-black via-zinc-900 to-neutral-900 text-white",
    accent: "text-amber-400",
    bgCard: "bg-white border-black",
  },
  royalGold: {
    header:
      "bg-gradient-to-r from-yellow-900 via-amber-800 to-yellow-950 text-white",
    accent: "text-yellow-300",
    bgCard: "bg-white border-yellow-800",
  },
  forestPine: {
    header:
      "bg-gradient-to-r from-green-950 via-emerald-900 to-green-900 text-white",
    accent: "text-emerald-300",
    bgCard: "bg-white border-green-900",
  },
  burgundy: {
    header:
      "bg-gradient-to-r from-red-950 via-rose-900 to-pink-950 text-white",
    accent: "text-rose-300",
    bgCard: "bg-white border-red-900",
  },
  sapphire: {
    header:
      "bg-gradient-to-r from-blue-900 via-sky-900 to-indigo-950 text-white",
    accent: "text-sky-300",
    bgCard: "bg-white border-blue-800",
  },
  roseGold: {
    header:
      "bg-gradient-to-r from-rose-900 via-pink-900 to-rose-950 text-white",
    accent: "text-pink-300",
    bgCard: "bg-white border-rose-800",
  },
  turquoise: {
    header:
      "bg-gradient-to-r from-teal-900 via-cyan-900 to-teal-950 text-white",
    accent: "text-cyan-200",
    bgCard: "bg-white border-teal-700",
  },
  amethyst: {
    header:
      "bg-gradient-to-r from-fuchsia-950 via-purple-900 to-indigo-950 text-white",
    accent: "text-fuchsia-300",
    bgCard: "bg-white border-purple-900",
  },
  copper: {
    header:
      "bg-gradient-to-r from-orange-950 via-amber-900 to-yellow-950 text-white",
    accent: "text-amber-200",
    bgCard: "bg-white border-orange-900",
  },
  steelBlue: {
    header:
      "bg-gradient-to-r from-slate-800 via-blue-900 to-slate-950 text-white",
    accent: "text-sky-300",
    bgCard: "bg-white border-slate-700",
  },
  sunsetBronze: {
    header:
      "bg-gradient-to-r from-amber-900 via-orange-950 to-red-950 text-white",
    accent: "text-amber-300",
    bgCard: "bg-white border-amber-900",
  },
};

const DOCS_COPY: Record<
  PortalLanguage,
  {
    idCardSectionTitle: string;
    signatureSectionTitle: string;
    librarySectionTitle: string;
    noSignatureFound: string;
    noLibraryBooksFound: string;
    bookCodeLabel: string;
    authorLabel: string;
    borrowedLabel: string;
    dueLabel: string;
  }
> = {
  en: {
    idCardSectionTitle: "My Staff ID Card",
    signatureSectionTitle: "My Signature",
    librarySectionTitle: "School Library Books",
    noSignatureFound:
      "No signature is currently registered on your staff profile.",
    noLibraryBooksFound:
      "No school library books are currently recorded for your account.",
    bookCodeLabel: "Book Code",
    authorLabel: "Author",
    borrowedLabel: "Issued",
    dueLabel: "Due",
  },
  fr: {
    idCardSectionTitle: "Ma Carte Professionnelle",
    signatureSectionTitle: "Ma Signature",
    librarySectionTitle: "Livres de la Bibliothèque",
    noSignatureFound:
      "Aucune signature n'est enregistrée sur votre profil enseignant.",
    noLibraryBooksFound:
      "Aucun livre de bibliothèque n'est enregistré pour votre compte.",
    bookCodeLabel: "Code Livre",
    authorLabel: "Auteur",
    borrowedLabel: "Prêté",
    dueLabel: "Retour",
  },
  rw: {
    idCardSectionTitle: "Ikarita Yanjye y'Umukozi",
    signatureSectionTitle: "Umukono Wanjye",
    librarySectionTitle: "Ibitabo by'Isomero by'Ishuri",
    noSignatureFound: "Nta mukono wanditse kuri konti yawe y'ubwarimu.",
    noLibraryBooksFound:
      "Nta bitabo by'isomero byanditse kuri konti yawe.",
    bookCodeLabel: "Kode y'Igitabo",
    authorLabel: "Umwanditsi",
    borrowedLabel: "Yatanzwe",
    dueLabel: "Igihe cyo Gusubiza",
  },
  sw: {
    idCardSectionTitle: "Kitambulisho Changu cha Mtumishi",
    signatureSectionTitle: "Sahihi Yangu",
    librarySectionTitle: "Vitabu vya Maktaba ya Shule",
    noSignatureFound:
      "Hakuna sahihi iliyosajiliwa kwenye wasifu wako wa ualimu.",
    noLibraryBooksFound:
      "Hakuna vitabu vya maktaba vilivyorekodiwa kwenye akaunti yako.",
    bookCodeLabel: "Msimbo wa Kitabu",
    authorLabel: "Mwandishi",
    borrowedLabel: "Imetolewa",
    dueLabel: "Mwisho",
  },
};

export default function TeacherDocumentsView({
  session,
}: TeacherDocumentsViewProps) {
  const { schoolId, teacherId, teacherName } = session;
  const lang = usePortalLanguage(schoolId);
  const t = DOCS_COPY[lang];

  const [schoolSettings, setSchoolSettings] = useState({
    name: session.schoolName || "New Generation School",
    motto: "",
    slogan: "",
    location: "",
    email: "",
    academicYear: "2026-2027",
    logoUrl: "",
    stampUrl: "",
  });
  const [badgeTheme, setBadgeTheme] = useState<string>("emerald");
  const [badgeRules, setBadgeRules] =
    useState<BadgeDisplayRules>(DEFAULT_BADGE_RULES);
  const [classStreams, setClassStreams] = useState<ClassStreamItem[]>([]);
  const [staffRecord, setStaffRecord] = useState<
    (StaffMember & { gender?: string; badgeExtraRole?: string }) | null
  >(null);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBookItem[]>([]);

  const getScopeVariants = useCallback(() => {
    const raw = String(schoolId || "").trim().toLowerCase();
    const compact = raw.replace(/-/g, "");
    const fromName = String(schoolSettings.name || session.schoolName || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const fromNameCompact = fromName.replace(/-/g, "");
    return Array.from(
      new Set([raw, compact, fromName, fromNameCompact].filter(Boolean))
    );
  }, [schoolId, schoolSettings.name, session.schoolName]);

  const loadTeacherDocuments = useCallback(() => {
    if (typeof window === "undefined" || !schoolId) return;
    const variants = getScopeVariants();

    const pickFirstStorage = (keys: string[]) => {
      for (const k of keys) {
        const val = localStorage.getItem(k);
        if (val !== null && val !== "") return val;
      }
      return "";
    };

    const sName =
      pickFirstStorage(variants.map((v) => `school_name_${v}`)) ||
      session.schoolName ||
      "New Generation School";
    const sMotto = pickFirstStorage(variants.map((v) => `school_motto_${v}`));
    const sSlogan = pickFirstStorage(variants.map((v) => `school_slogan_${v}`));
    const sEmail = pickFirstStorage(variants.map((v) => `school_email_${v}`));
    const loc1 = pickFirstStorage(variants.map((v) => `school_loc1_${v}`));
    const loc2 = pickFirstStorage(variants.map((v) => `school_loc2_${v}`));
    const loc3 = pickFirstStorage(variants.map((v) => `school_loc3_${v}`));
    const loc4 = pickFirstStorage(variants.map((v) => `school_loc4_${v}`));
    const fullLocation = [loc1, loc2, loc3, loc4].filter(Boolean).join(", ");
    const sLogo = pickFirstStorage(
      variants.map((v) => `school_logo_base64_${v}`)
    );
    const sStamp = pickFirstStorage(
      variants.map((v) => `school_stamp_base64_${v}`)
    );
    const sYear =
      pickFirstStorage(variants.map((v) => `school_academic_year_${v}`)) ||
      "2026-2027";

    setSchoolSettings({
      name: sName,
      motto: sMotto,
      slogan: sSlogan,
      location: fullLocation,
      email: sEmail,
      academicYear: sYear,
      logoUrl: sLogo,
      stampUrl: sStamp,
    });

    const savedTheme = pickFirstStorage(
      variants.map((v) => `school_badge_theme_${v}`)
    );
    if (savedTheme) setBadgeTheme(savedTheme);

    const savedRules = pickFirstStorage(
      variants.map((v) => `school_badge_visibility_${v}`)
    );
    if (savedRules) {
      try {
        setBadgeRules({ ...DEFAULT_BADGE_RULES, ...JSON.parse(savedRules) });
      } catch {}
    }

    const rawClasses = pickFirstStorage(
      variants.map((v) => `school_classes_${v}`)
    );
    if (rawClasses) {
      try {
        const parsedClasses = JSON.parse(rawClasses);
        if (Array.isArray(parsedClasses)) {
          setClassStreams(parsedClasses);
        }
      } catch {}
    }

    const rawStaff = pickFirstStorage([
      ...variants.map((v) => `school_staff_directory_${v}`),
      ...variants.map((v) => `school_teachers_${v}`),
      ...variants.map((v) => `school_staff_${v}`),
    ]);

    let matchedRecord:
      | (StaffMember & { gender?: string; badgeExtraRole?: string })
      | null = null;

    if (rawStaff) {
      try {
        const parsed = JSON.parse(rawStaff);
        if (Array.isArray(parsed)) {
          const matchedRaw = parsed.find(
            (m: Record<string, unknown>) =>
              (teacherId && norm(String(m.id ?? "")) === norm(teacherId)) ||
              (teacherName &&
                norm(String(m.name ?? m.fullName ?? "")) === norm(teacherName))
          );
          if (matchedRaw) {
            const rawCls =
              matchedRaw.assignedClassStream ??
              matchedRaw.assignedClass ??
              matchedRaw.classStream ??
              matchedRaw.className ??
              "";
            const classStr = Array.isArray(rawCls)
              ? rawCls.join(", ")
              : String(rawCls);

            const rawLevels = Array.isArray(matchedRaw.levels)
              ? matchedRaw.levels.map(String)
              : Array.isArray(matchedRaw.assignedLevels)
              ? matchedRaw.assignedLevels.map(String)
              : (session.assignedLevels || []).map(String);

            matchedRecord = {
              id: String(matchedRaw.id ?? teacherId),
              name: String(
                matchedRaw.name ?? matchedRaw.fullName ?? teacherName
              ),
              role: String(
                matchedRaw.role ?? matchedRaw.position ?? session.role
              ),
              gender: matchedRaw.gender ? String(matchedRaw.gender) : undefined,
              badgeExtraRole: matchedRaw.badgeExtraRole
                ? String(matchedRaw.badgeExtraRole)
                : undefined,
              email: String(matchedRaw.email ?? session.email ?? ""),
              phone: String(
                matchedRaw.phone ?? matchedRaw.phoneNumber ?? session.phone ?? ""
              ),
              photoUrl: String(
                matchedRaw.photoUrl ??
                  matchedRaw.photoBase64 ??
                  matchedRaw.avatarUrl ??
                  matchedRaw.photo ??
                  session.photoUrl ??
                  ""
              ),
              signatureUrl: String(
                matchedRaw.signatureUrl ??
                  matchedRaw.signatureBase64 ??
                  session.signatureUrl ??
                  ""
              ),
              assignedClassStream: classStr,
              assignedClasses: Array.isArray(matchedRaw.assignedClasses)
                ? matchedRaw.assignedClasses.map(String)
                : splitList(classStr || session.assignedClasses),
              assignedLevels: rawLevels,
              assignedSubjects: Array.isArray(matchedRaw.assignedSubjects)
                ? matchedRaw.assignedSubjects.map(String)
                : splitList(
                    matchedRaw.assignedSubjects ??
                      matchedRaw.subjects ??
                      session.assignedSubjects
                  ),
              idNumber: String(
                matchedRaw.idNumber ??
                  matchedRaw.staffCode ??
                  matchedRaw.code ??
                  session.idNumber ??
                  ""
              ),
            };
          }
        }
      } catch {}
    }

    if (!matchedRecord) {
      matchedRecord = {
        id: teacherId,
        name: teacherName,
        role: session.role,
        email: session.email,
        phone: session.phone,
        photoUrl: session.photoUrl,
        signatureUrl: session.signatureUrl,
        assignedClassStream: session.assignedClasses.join(", "),
        assignedClasses: session.assignedClasses,
        assignedLevels: (session.assignedLevels || []).map(String),
        assignedSubjects: session.assignedSubjects,
        idNumber: session.idNumber || "",
      };
    }

    setStaffRecord(matchedRecord);

    const rawBooks = pickFirstStorage([
      ...variants.map((v) => `school_teacher_library_books_${v}`),
      ...variants.map((v) => `school_library_loans_${v}`),
      ...variants.map((v) => `school_library_books_${v}`),
    ]);

    if (rawBooks) {
      try {
        const parsedBooks = JSON.parse(rawBooks);
        const list = Array.isArray(parsedBooks)
          ? parsedBooks
          : Array.isArray(parsedBooks?.books)
          ? parsedBooks.books
          : [];

        const filteredForTeacher = list.filter((b: Record<string, unknown>) => {
          if (!b) return false;
          const bTeacherId = String(
            b.teacherId ?? b.staffId ?? b.borrowerId ?? ""
          ).trim();
          const bTeacherName = String(
            b.teacherName ?? b.staffName ?? b.borrowerName ?? ""
          ).trim();
          if (bTeacherId && teacherId) {
            return norm(bTeacherId) === norm(teacherId);
          }
          if (bTeacherName && teacherName) {
            return norm(bTeacherName) === norm(teacherName);
          }
          return false;
        });

        const mappedBooks: LibraryBookItem[] = filteredForTeacher
          .map(
            (b: Record<string, unknown>, idx: number): LibraryBookItem => ({
              id: String(b.id ?? b.bookId ?? `book_${idx}`),
              title: String(b.title ?? b.bookTitle ?? b.name ?? "").trim(),
              code:
                b.code ?? b.bookCode ?? b.isbn
                  ? String(b.code ?? b.bookCode ?? b.isbn)
                  : undefined,
              author: b.author ? String(b.author) : undefined,
              borrowedDate:
                b.borrowedDate ?? b.issuedDate
                  ? String(b.borrowedDate ?? b.issuedDate)
                  : undefined,
              dueDate:
                b.dueDate ?? b.returnDate
                  ? String(b.dueDate ?? b.returnDate)
                  : undefined,
              status: b.status ? String(b.status) : undefined,
            })
          )
          .filter((b: LibraryBookItem) => Boolean(b.title));

        setLibraryBooks(mappedBooks);
      } catch {
        setLibraryBooks([]);
      }
    } else {
      setLibraryBooks([]);
    }
  }, [getScopeVariants, schoolId, session, teacherId, teacherName]);

  useEffect(() => {
    loadTeacherDocuments();
    const sync = () => loadTeacherDocuments();
    window.addEventListener("storage", sync);
    window.addEventListener("staffAssignmentsUpdated", sync);
    window.addEventListener("schoolSettingsUpdated", sync);
    window.addEventListener("libraryUpdated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("staffAssignmentsUpdated", sync);
      window.removeEventListener("schoolSettingsUpdated", sync);
      window.removeEventListener("libraryUpdated", sync);
    };
  }, [loadTeacherDocuments]);

  useEffect(() => {
    const onBeforePrint = (e: Event) => {
      e.preventDefault();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = e.key.toLowerCase();
      const blockedShortcut =
        e.key === "PrintScreen" ||
        ((e.metaKey || e.ctrlKey) &&
          e.shiftKey &&
          ["s", "i", "j", "c"].includes(keyLower)) ||
        ((e.metaKey || e.ctrlKey) && ["p", "s", "u"].includes(keyLower));
      if (blockedShortcut) {
        e.preventDefault();
      }
    };

    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const currentTheme = BADGE_THEMES[badgeTheme] || BADGE_THEMES.emerald;

  const memberName = staffRecord?.name || teacherName;
  const memberRole = staffRecord?.role || session.role || "";
  const displayRoleOnBadge =
    staffRecord?.badgeExtraRole && staffRecord.badgeExtraRole !== "None"
      ? staffRecord.badgeExtraRole
      : memberRole;

  const singleBadgeLevel = useMemo(() => {
    if (memberRole === "Class Teacher" && staffRecord?.assignedClassStream) {
      const matchedClass = classStreams.find(
        (c) => norm(c.name) === norm(staffRecord.assignedClassStream || "")
      );
      if (matchedClass) {
        return String(matchedClass.level).toUpperCase();
      }
    }
    if (staffRecord?.assignedLevels && staffRecord.assignedLevels.length > 0) {
      return String(staffRecord.assignedLevels[0]).toUpperCase();
    }
    return "";
  }, [memberRole, staffRecord, classStreams]);

  const lockSurfaceProps = {
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    onCopy: (e: React.ClipboardEvent) => e.preventDefault(),
    onCut: (e: React.ClipboardEvent) => e.preventDefault(),
  };

  return (
    <div className="space-y-6 pb-12">
      <style>{`@media print { body { display: none !important; } }`}</style>

      {/* 1. MY STAFF ID CARD */}
      <section className="bg-gradient-to-br from-indigo-50 via-sky-50 to-amber-50/70 rounded-3xl border-2 border-indigo-900/20 p-4 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-indigo-950 flex items-center gap-2">
          <span className="w-2.5 h-6 rounded-full bg-gradient-to-b from-indigo-600 to-amber-500 inline-block" />
          <span>1. {t.idCardSectionTitle}</span>
        </h2>

        <div className="flex justify-center">
          <div
            {...lockSurfaceProps}
            id={`horizontal-badge-${staffRecord?.id || teacherId}`}
            className={`w-full max-w-[500px] h-[310px] rounded-2xl shadow-2xl border-2 ${currentTheme.bgCard} overflow-hidden relative flex flex-col justify-between font-sans select-none my-2 text-slate-900`}
          >
            {badgeRules.showStamp && schoolSettings.stampUrl && (
              <div className="absolute right-0 top-[115px] bottom-[40px] w-[240px] flex items-center justify-end pointer-events-none z-20 overflow-hidden opacity-35 pr-1.5">
                <img
                  src={schoolSettings.stampUrl}
                  alt=""
                  draggable={false}
                  className="w-[210px] h-[210px] object-contain rounded-full border-2 border-blue-900/10 shadow-sm bg-white transform rotate-[-10deg] pointer-events-none"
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
                      draggable={false}
                      className="w-20 h-20 rounded-full object-cover bg-white p-0.5 border-3 border-white shadow-xl flex-shrink-0 pointer-events-none"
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
                  {badgeRules.showMotto && schoolSettings.motto && (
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
                  {badgeRules.showSchoolEmail && schoolSettings.email && (
                    <p className="text-[10px] font-mono text-amber-300 mt-0.5 truncate">
                      ✉️ {schoolSettings.email}
                    </p>
                  )}
                  {badgeRules.showLocation && schoolSettings.location && (
                    <p className="text-[10px] font-mono text-slate-100 mt-0.5 truncate">
                      📍 {schoolSettings.location}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 flex items-center space-x-5 relative z-10 bg-white/95">
              {badgeRules.showPhoto && (
                <div className="w-22 h-22 rounded-full border-4 border-slate-300 shadow-sm overflow-hidden bg-white flex-shrink-0 flex items-center justify-center">
                  {staffRecord?.photoUrl ? (
                    <img
                      src={staffRecord.photoUrl}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover bg-white pointer-events-none"
                    />
                  ) : (
                    <div className="font-black text-lg text-slate-400 bg-white">
                      {memberName.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 space-y-1.5 min-w-0">
                <div>
                  <h3 className="text-sm font-black text-slate-900 leading-tight truncate">
                    {memberName}
                  </h3>
                  <div className="w-full h-[2px] bg-emerald-700 mt-0.5" />
                </div>

                <div className="space-y-1 text-[11px] font-bold text-slate-800">
                  {badgeRules.showPosition && displayRoleOnBadge && (
                    <div className="flex items-center space-x-2 truncate">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[9px] flex-shrink-0">
                        👤
                      </span>
                      <span className="truncate">
                        Position :{" "}
                        <span className="font-extrabold text-emerald-950 uppercase">
                          {displayRoleOnBadge}
                        </span>
                      </span>
                    </div>
                  )}

                  {badgeRules.showLevel && singleBadgeLevel && (
                    <div className="flex items-center space-x-2 truncate">
                      <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center text-[9px] flex-shrink-0">
                        🏷️
                      </span>
                      <span className="truncate">
                        LEVEL :{" "}
                        <span className="font-extrabold text-indigo-950 uppercase">
                          {singleBadgeLevel}
                        </span>
                      </span>
                    </div>
                  )}

                  {badgeRules.showGender && staffRecord?.gender && (
                    <div className="flex items-center space-x-2 truncate">
                      <span className="w-4 h-4 rounded-full bg-pink-100 text-pink-800 flex items-center justify-center text-[9px] flex-shrink-0">
                        ⚧️
                      </span>
                      <span className="truncate">
                        Gender :{" "}
                        <span className="font-extrabold text-slate-900 uppercase">
                          {staffRecord.gender}
                        </span>
                      </span>
                    </div>
                  )}

                  {badgeRules.showPhone && staffRecord?.phone && (
                    <div className="flex items-center space-x-2 truncate">
                      <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center text-[9px] flex-shrink-0">
                        📞
                      </span>
                      <span className="font-mono text-[11px] truncate">
                        {staffRecord.phone}
                      </span>
                    </div>
                  )}

                  {badgeRules.showStaffEmail && staffRecord?.email && (
                    <div className="flex items-center space-x-2 truncate">
                      <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[9px] flex-shrink-0">
                        ✉️
                      </span>
                      <span className="font-mono text-[10px] text-slate-600 truncate">
                        {staffRecord.email}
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
                STAFF ID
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
        </div>
      </section>

      {/* 2. MY SIGNATURE */}
      <section className="bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50/70 rounded-3xl border-2 border-teal-900/20 p-4 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-teal-950 flex items-center gap-2">
          <span className="w-2.5 h-6 rounded-full bg-gradient-to-b from-emerald-600 to-teal-500 inline-block" />
          <span>2. {t.signatureSectionTitle}</span>
        </h2>

        <div
          {...lockSurfaceProps}
          className="select-none bg-white rounded-2xl border-2 border-teal-800/30 p-5 max-w-xl shadow-md flex items-center justify-center min-h-[120px]"
        >
          {staffRecord?.signatureUrl ? (
            <img
              src={staffRecord.signatureUrl}
              alt=""
              draggable={false}
              className="max-h-24 max-w-full object-contain pointer-events-none"
            />
          ) : (
            <p className="text-xs font-bold text-slate-500 text-center">
              {t.noSignatureFound}
            </p>
          )}
        </div>
      </section>

      {/* 3. SCHOOL LIBRARY BOOKS */}
      <section className="bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50/70 rounded-3xl border-2 border-amber-900/20 p-4 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-amber-950 flex items-center gap-2">
          <span className="w-2.5 h-6 rounded-full bg-gradient-to-b from-amber-500 to-rose-600 inline-block" />
          <span>3. {t.librarySectionTitle}</span>
        </h2>

        {libraryBooks.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-amber-800/25 p-6 text-center text-xs font-bold text-slate-600">
            {t.noLibraryBooksFound}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {libraryBooks.map((book) => (
              <div
                key={book.id}
                className="bg-white rounded-2xl border-2 border-amber-800/25 p-4 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-black text-slate-950">
                    {book.title}
                  </h3>
                  {book.status && (
                    <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-950 text-[10px] font-black uppercase shrink-0">
                      {book.status}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  {book.code && (
                    <div>
                      <span className="font-bold text-slate-500">
                        {t.bookCodeLabel}:{" "}
                      </span>
                      <span className="font-mono font-bold">{book.code}</span>
                    </div>
                  )}
                  {book.author && (
                    <div>
                      <span className="font-bold text-slate-500">
                        {t.authorLabel}:{" "}
                      </span>
                      <span className="font-semibold">{book.author}</span>
                    </div>
                  )}
                  {(book.borrowedDate || book.dueDate) && (
                    <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-bold text-slate-600">
                      {book.borrowedDate && (
                        <span>
                          {t.borrowedLabel}: {book.borrowedDate}
                        </span>
                      )}
                      {book.dueDate && (
                        <span>
                          {t.dueLabel}: {book.dueDate}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}