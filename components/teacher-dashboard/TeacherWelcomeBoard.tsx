"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  TeacherNavSection,
  TeacherSession,
  formatTermLabel,
  norm,
  usePortalLanguage,
} from "./types";
import type { PortalLanguage } from "./types";

interface TeacherWelcomeBoardProps {
  session: TeacherSession;
  onNavigate: (section: TeacherNavSection) => void;
}

interface SparkParticle {
  id: number;
  left: string;
  size: number;
  duration: number;
  delay: number;
  color: string;
  symbol: string;
  drift: number;
}

const SPARK_SYMBOLS = ["✦", "✿", "❀", "✺", "❁", "✧", "✻", "✽"];
const SPARK_COLORS = [
  "#fde047",
  "#f9a8d4",
  "#7dd3fc",
  "#86efac",
  "#e9d5ff",
  "#fdba74",
  "#fef08a",
  "#a5f3fc",
];

const QUOTES_30: Record<PortalLanguage, string[]> = {
  en: [
    "Every lesson you prepare shapes a learner's confidence for tomorrow.",
    "Consistency in small daily steps builds remarkable student results.",
    "Patience, clarity, and care turn a classroom into a launchpad.",
    "A calm, encouraging teacher helps every child believe they can grow.",
    "Your dedication today becomes a student's lifelong strength.",
    "Small sparks of encouragement light up even the hardest topics.",
    "Teaching with heart leaves a mark far beyond the classroom walls.",
    "Every question answered with kindness builds a fearless thinker.",
    "Progress is built one focused lesson and one caring word at a time.",
    "You do not just teach subjects—you shape futures and character.",
    "Steady effort every single day turns potential into achievement.",
    "A welcoming smile at the door sets the tone for great learning.",
    "When learners feel respected and loved, curiosity blossoms naturally.",
    "Your preparation behind the scenes makes learning effortless in front.",
    "Even quiet students are watching your example and growing from it.",
    "High standards paired with warm support help every learner rise.",
    "A single clear explanation can unlock a student's whole week.",
    "Your patience on tough days is where true excellence is forged.",
    "Every notebook you check is a message that a child's effort matters.",
    "Joy in the classroom makes discipline feel natural and uplifting.",
    "You turn complex ideas into stepping stones anyone can climb.",
    "Celebrating small wins keeps young minds eager to try again.",
    "Your voice of encouragement often echoes louder than fear.",
    "Great teaching meets students where they are and guides them forward.",
    "A peaceful, purposeful room helps busy minds settle and focus.",
    "Every day is a fresh canvas to inspire hope and discovery.",
    "Your commitment to this school uplifts colleagues and learners alike.",
    "Courage grows in learners when a teacher stands firmly behind them.",
    "Simple, clear routines give children safety and room to shine.",
    "The care you invest today bears sweet fruit for years to come.",
  ],
  fr: [
    "Chaque leçon préparée renforce la confiance de vos élèves pour demain.",
    "La régularité au quotidien produit de solides réussites scolaires.",
    "La patience et la clarté font de votre classe un tremplin d'avenir.",
    "Un enseignant calme et bienveillant aide chaque élève à croire en lui.",
    "Votre dévouement d'aujourd'hui devient la force de demain.",
    "De petites paroles d'encouragement éclairent les notions difficiles.",
    "Enseigner avec cœur laisse une empreinte durable bien au-delà de l'école.",
    "Chaque question accueillie avec douceur forme un esprit curieux.",
    "Le progrès se construit pas à pas, leçon après leçon.",
    "Vous ne transmettez pas qu'un savoir : vous bâtissez l'avenir.",
    "L'effort constant chaque jour transforme le potentiel en réussite.",
    "Un accueil souriant ouvre la porte à un apprentissage serein.",
    "Quand un élève se sent aimé et respecté, il ose progresser.",
    "Votre préparation discrète rend la leçon claire et vivante.",
    "Même les élèves discrets apprennent de votre exemple chaque jour.",
    "L'exigence alliée à la bienveillance élève chacun vers le meilleur.",
    "Une explication limpide peut débloquer toute la semaine d'un élève.",
    "Votre patience dans les journées chargées forge l'excellence.",
    "Chaque cahier corrigé montre à l'élève que son travail compte.",
    "La joie en classe rend l'effort naturel et motivant.",
    "Vous rendez accessibles les idées les plus exigeantes.",
    "Saluer les petits progrès donne l'envie d'aller toujours plus loin.",
    "Votre encouragement aide les élèves à dépasser leurs doutes.",
    "Un bon enseignement accompagne chaque élève là où il en est.",
    "Une atmosphère paisible aide les esprits à se concentrer.",
    "Chaque jour est une nouvelle occasion d'éveiller la curiosité.",
    "Votre engagement fait rayonner toute la communauté scolaire.",
    "La confiance naît quand un élève sent qu'on croit en lui.",
    "Un cadre clair et rassurant permet à chacun de s'épanouir.",
    "L'attention que vous donnez aujourd'hui portera fruit longtemps.",
  ],
  rw: [
    "Buri somo utegura ribaka umusingi mwiza w'ejo hazaza h'umunyeshuri.",
    "Gukomeza gahoro gahoro buri munsi bitanga umusaruro ufatika.",
    "Kwihangana no gusobanura neza bituma ishuri riba urumuri.",
    "Umwarimu utuje kandi utera imbaraga afasha buri mwana kwiyizera.",
    "Ubwitange bwawe uyu munsi buba imbaraga z'ejo h'umunyeshuri.",
    "Amagambo meza yo gushyigikira acanira abanyeshuri mu masomo agoye.",
    "Kwigisha ubikunze bisiga urwibutso rwiza ruhoraho mu buzima bwabo.",
    "Buri kibazo usubiza neza gitoza umunyeshuri gutekereza atinya.",
    "Iterambere ryubakwa intambwe ku ntambwe, isomo ku rindi.",
    "Ntutanga ubumenyi gusa—ubaka ejo hazaza n'ubumuntu bw'umwana.",
    "Umwete wa buri munsi uhindura impano intsinzi ifatika.",
    "Kumwenyura no kwakira neza abana bitangiza umunsi w'amasomo neza.",
    "Iyo umwana yumva akunzwe kandi yubahwe, arushaho gukunda ishuri.",
    "Kwitegura neza mbere yo kwigisha bituma isomo ryoroha kumvikana.",
    "N'abanyeshuri bacecetse bigira ku ngero nziza ubaha buri munsi.",
    "Guharanira intsinzi hamwe n'impuhwe bifasha buri wese kuzamuka.",
    "Insiguro imwe yumvikana ishobora guhindura icyumweru cy'umunyeshuri.",
    "Kwihangana mu minsi iruhanyije ni ho hava ubuhanga buhamye.",
    "Buri kaye usuzuma kereka umwana ko umuhate we ufite agaciro.",
    "Umunezero mu ishuri utuma abana bigana ishyaka n'ubushake.",
    "Uhindura ibintu bigoye intambwe zoroshye buri mwana yatera.",
    "Gushima intambwe nto bitera abana akanyamuneza ko gukomeza.",
    "Ijambo ryo gushimira rirema icyizere kikarusha ubwoba imbaraga.",
    "Kwigisha neza ni ugufata umunyeshuri aho ari ukamugeza imbere.",
    "Umwuka utuje mu ishuri ufasha abana gutuza no gukurikira neza.",
    "Buri munsi ni amahirwe mashya yo gukuza inzozi n'ubwenge.",
    "Ubwitange bwawe bwubaka ishuri ryose n'abaririmo bose.",
    "Ubutwari bw'umwana bukura iyo abona ko umwarimu amuri inyuma.",
    "Gahunda nziza kandi ihamye iha abana umutekano wo kwigaragaza.",
    "Urukundo n'umwete utanga uyu munsi bizera imbuto nziza mu myaka iri imbere.",
  ],
  sw: [
    "Kila somo unaloandaa hujenga ujasiri wa mwanafunzi kwa kesho.",
    "Uthabiti wa kila siku huleta mafanikio makubwa darasani.",
    "Subira na uwazi huifanya darasa kuwa chemchemi ya maarifa.",
    "Mwalimu mtulivu na mwenye moyo wa kutia moyo humfanya mwanafunzi ajiamini.",
    "Bidii yako ya leo inakuwa nguvu ya kudumu kwa mwanafunzi.",
    "Maneno madogo ya kutia moyo huangaza hata mada ngumu.",
    "Kufundisha kwa upendo huacha alama njema maishani mwao.",
    "Kila swali unalojibu kwa upole hujenga fikra huru na imara.",
    "Maendeleo hujengwa hatua kwa hatua, somo baada ya somo.",
    "Hufundishi masomo pekee—unajenga tabia na kesho ya mwanafunzi.",
    "Juhudi za kila siku hubadilisha uwezo kuwa mafanikio halisi.",
    "Tabasamu na mapokezi mazuri hufungua moyo wa kujifunza.",
    "Mwanafunzi anapohisi kupendwa na kuheshimiwa, hujifunza kwa furaha.",
    "Maandalizi yako mazuri hufanya somo lieleweke kwa urahisi.",
    "Hata wanafunzi watulivu hujifunza kutokana na mfano wako mwema.",
    "Matarajio makubwa pamoja na upendo humwinua kila mwanafunzi.",
    "Maelezo moja wazi yanaweza kumfungulia mwanafunzi wiki nzima.",
    "Subira yako katika siku ngumu ndiyo msingi wa ubora wa kweli.",
    "Kila daftari unalokagua humwambia mwanafunzi kuwa bidii yake ina thamani.",
    "Furaha darasani hufanya kujifunza kuwe rahisi na kuchangamsha.",
    "Unageuza dhana ngumu kuwa ngazi rahisi za kupanda.",
    "Kushangilia hatua ndogo huwapa wanafunzi hamasa ya kujaribu zaidi.",
    "Neno lako la kutia moyo lina nguvu kuliko hofu ya kushindwa.",
    "Ufundishaji bora humchukua mwanafunzi alipo na kumpeleka mbele.",
    "Mazingira tulivu husaidia akili za wanafunzi kutulia na kuzingatia.",
    "Kila siku ni nafasi mpya ya kuamsha ndoto na ugunduzi.",
    "Kujitolea kwako huinua shule nzima na jamii inayokuzunguka.",
    "Ujasiri hukua pale mwanafunzi anapojua mwalimu yupo nyuma yake.",
    "Mpangilio mzuri na thabiti huwapa wanafunzi utulivu wa kung'ara.",
    "Malezi na bidii unayotoa leo yataleta matunda mema kwa miaka mingi.",
  ],
};

const WELCOME_COPY: Record<
  PortalLanguage,
  {
    greetingPrefix: string;
    appreciationMessage: string;
    roleFallback: string;
    todayLabel: string;
    classesCard: string;
    subjectsCard: string;
  }
> = {
  en: {
    greetingPrefix: "Welcome back,",
    appreciationMessage:
      "You are a very important, loved and valued person in this school. Keep up your hard work!",
    roleFallback: "Teacher",
    todayLabel: "Today",
    classesCard: "Assigned Classes",
    subjectsCard: "Assigned Subjects",
  },
  fr: {
    greetingPrefix: "Bon retour,",
    appreciationMessage:
      "Vous êtes une personne très importante, aimée et précieuse dans cette école. Continuez votre beau travail !",
    roleFallback: "Enseignant",
    todayLabel: "Aujourd'hui",
    classesCard: "Classes Assignées",
    subjectsCard: "Matières Assignées",
  },
  rw: {
    greetingPrefix: "Murakaza neza,",
    appreciationMessage:
      "Uri umuntu w'ingenzi cyane, ukunzwe kandi wubashywe muri iri shuri. Komeza umurimo mwiza ukora!",
    roleFallback: "Mwarimu",
    todayLabel: "Uyu munsi",
    classesCard: "Amashuri Wagenwe",
    subjectsCard: "Amasomo Wagenwe",
  },
  sw: {
    greetingPrefix: "Karibu tena,",
    appreciationMessage:
      "Wewe ni mtu muhimu sana, unayependwa na kuthaminiwa katika shule hii. Endelea na bidii yako nzuri!",
    roleFallback: "Mwalimu",
    todayLabel: "Leo",
    classesCard: "Madarasa Uliyopangiwa",
    subjectsCard: "Masomo Uliyopangiwa",
  },
};

function buildSparkList(count: number, seedOffset: number): SparkParticle[] {
  return Array.from({ length: count }, (_, idx) => {
    const i = idx + seedOffset;
    return {
      id: i,
      left: `${((idx * 5.7 + (seedOffset % 7) * 3.1 + 2) % 94) + 3}%`,
      size: 11 + ((i * 3) % 4) * 2,
      duration: 6.5 + ((i * 2) % 5) * 1.4,
      delay: -(((i * 1.13) % 7.5) + 0.1),
      color: SPARK_COLORS[i % SPARK_COLORS.length],
      symbol: SPARK_SYMBOLS[i % SPARK_SYMBOLS.length],
      drift: (i % 2 === 0 ? 1 : -1) * (12 + ((i * 5) % 14)),
    };
  });
}

function buildDisplayRole(roleText: string, classStream?: string): string {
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

export default function TeacherWelcomeBoard({
  session,
}: TeacherWelcomeBoardProps) {
  const {
    schoolId,
    teacherId,
    teacherName,
    role,
    assignedClasses,
    assignedSubjects,
  } = session;
  const lang = usePortalLanguage(schoolId);
  const t = WELCOME_COPY[lang];
  const quotes = QUOTES_30[lang] || QUOTES_30.en;

  const [activeTerm, setActiveTerm] = useState("TERM 1");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [resolvedRole, setResolvedRole] = useState<string>(() =>
    buildDisplayRole(
      role || t.roleFallback,
      (session as any).assignedClassStream
    )
  );

  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;
    setActiveTerm(
      localStorage.getItem(`school_active_term_${schoolId}`) || "TERM 1"
    );
    setAcademicYear(
      localStorage.getItem(`school_academic_year_${schoolId}`) || "2026-2027"
    );

    let nextRole = role || t.roleFallback;
    let nextClassStream = String((session as any).assignedClassStream || "");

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
            nextRole = String(matched.role ?? matched.position ?? nextRole);
            nextClassStream = String(
              matched.assignedClassStream ?? nextClassStream ?? ""
            );
          }
        }
      } catch {}
    }

    setResolvedRole(buildDisplayRole(nextRole, nextClassStream));
  }, [schoolId, teacherId, teacherName, role, session, t.roleFallback]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setQuoteIdx((prev) => (prev + 1) % quotes.length);
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [quotes.length]);

  const safeQuoteIdx = quoteIdx % quotes.length;
  const boardParticles = useMemo(() => buildSparkList(18, 1), []);
  const bannerParticles = useMemo(() => buildSparkList(24, 101), []);

  const formattedDate = useMemo(() => {
    const localeMap: Record<PortalLanguage, string> = {
      en: "en-GB",
      fr: "fr-FR",
      rw: "rw-RW",
      sw: "sw-KE",
    };
    try {
      return new Intl.DateTimeFormat(localeMap[lang] || "en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date());
    } catch {
      return new Date().toDateString();
    }
  }, [lang]);

  const classesCount = assignedClasses?.length || 0;
  const subjectsCount = assignedSubjects?.length || 0;

  return (
    <div
      style={{
        backgroundSize: "220% 220%",
        animation: "boardBgShift 26s ease-in-out infinite",
      }}
      className="relative overflow-hidden flex flex-col justify-between gap-3 bg-gradient-to-br from-fuchsia-100 via-sky-100 to-amber-100 rounded-2xl border-2 border-slate-900 p-3.5 sm:p-5 shadow-md"
    >
      <style>{`
        @keyframes welcomeSparkRise {
          0% {
            transform: translate3d(0, 14px, 0) rotate(0deg) scale(0.6);
            opacity: 0;
          }
          18% {
            opacity: 0.9;
          }
          75% {
            opacity: 0.8;
          }
          100% {
            transform: translate3d(var(--spark-drift), -180px, 0) rotate(200deg) scale(1.05);
            opacity: 0;
          }
        }

        @keyframes calmingAuraShift {
          0% {
            background-position: 0% 50%;
            filter: hue-rotate(0deg) saturate(1.06);
          }
          33% {
            background-position: 50% 60%;
            filter: hue-rotate(24deg) saturate(1.1);
          }
          66% {
            background-position: 100% 45%;
            filter: hue-rotate(-20deg) saturate(1.08);
          }
          100% {
            background-position: 0% 50%;
            filter: hue-rotate(0deg) saturate(1.06);
          }
        }

        @keyframes boardBgShift {
          0% {
            background-position: 0% 50%;
            filter: hue-rotate(0deg);
          }
          50% {
            background-position: 100% 50%;
            filter: hue-rotate(15deg);
          }
          100% {
            background-position: 0% 50%;
            filter: hue-rotate(0deg);
          }
        }
      `}</style>

      {/* OUTER BOARD RISING FLOWERS LAYER */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
      >
        {boardParticles.map((p) => (
          <span
            key={p.id}
            style={
              {
                left: p.left,
                bottom: "-10px",
                fontSize: `${p.size}px`,
                color: p.color,
                animation: `welcomeSparkRise ${p.duration}s ease-in-out ${p.delay}s infinite`,
                ["--spark-drift" as string]: `${p.drift}px`,
                textShadow: "0 0 8px rgba(255,255,255,0.8)",
              } as React.CSSProperties
            }
            className="absolute select-none leading-none font-black"
          >
            {p.symbol}
          </span>
        ))}
      </div>

      {/* CALMING COLOR-SHIFTING HERO BANNER */}
      <div
        style={{
          backgroundImage:
            "linear-gradient(125deg, #2e1065, #4c1d95, #6d28d9, #0f766e, #7e22ce, #312e81)",
          backgroundSize: "300% 300%",
          animation: "calmingAuraShift 22s ease-in-out infinite",
        }}
        className="relative overflow-hidden z-20 text-white rounded-2xl p-4 sm:p-5 border border-amber-300/80 shadow-lg flex flex-col justify-between gap-2.5"
      >
        {/* FLOWERS INSIDE HERO BANNER */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-10"
        >
          {bannerParticles.map((p) => (
            <span
              key={p.id}
              style={
                {
                  left: p.left,
                  bottom: "-10px",
                  fontSize: `${p.size}px`,
                  color: p.color,
                  animation: `welcomeSparkRise ${p.duration}s ease-in-out ${p.delay}s infinite`,
                  ["--spark-drift" as string]: `${p.drift}px`,
                  textShadow: "0 0 10px rgba(255,255,255,0.6)",
                } as React.CSSProperties
              }
              className="absolute select-none leading-none font-black"
            >
              {p.symbol}
            </span>
          ))}
        </div>

        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 text-[10px] font-black">
          <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 uppercase tracking-wider">
            {session.schoolName} • {resolvedRole}
          </span>

          <span className="px-2.5 py-1 rounded-full bg-slate-950/35 border border-white/15 text-amber-200">
            {t.todayLabel}: {formattedDate}
          </span>
        </div>

        <div className="relative z-20 space-y-1">
          <p className="text-xs text-amber-200 font-bold">
            {t.greetingPrefix}
          </p>
          <h1 className="text-xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-white via-amber-200 to-teal-200 bg-clip-text text-transparent">
            {teacherName}
          </h1>
          <p className="text-xs sm:text-sm font-extrabold text-white/95 leading-snug max-w-3xl">
            {t.appreciationMessage}
          </p>
        </div>

        <div className="relative z-20 text-xs text-indigo-50 italic bg-slate-950/35 border border-white/10 border-l-4 border-l-amber-400 rounded-r-xl px-3.5 py-2 flex items-center justify-between gap-2">
          <span>&ldquo;{quotes[safeQuoteIdx]}&rdquo;</span>
          <button
            type="button"
            onClick={() => setQuoteIdx((prev) => (prev + 1) % quotes.length)}
            aria-label="Next motivation"
            className="text-xs not-italic font-black px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 shrink-0 transition cursor-pointer"
          >
            ↻
          </button>
        </div>
      </div>

      {/* TWO SUMMARY CARDS (COUNTS ONLY FOR CLASSES & SUBJECTS) */}
      <div className="relative z-20 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-gradient-to-br from-white via-indigo-50/80 to-indigo-100/90 rounded-2xl border-2 border-indigo-900 px-4 py-3 flex items-center justify-between shadow-xs">
          <span className="text-[11px] font-black uppercase tracking-wider text-indigo-800">
            {t.classesCard}
          </span>
          <span className="text-2xl sm:text-3xl font-black text-slate-950 shrink-0">
            {classesCount}
          </span>
        </div>

        <div className="bg-gradient-to-br from-white via-amber-50/80 to-rose-100/80 rounded-2xl border-2 border-rose-900 px-4 py-3 flex items-center justify-between shadow-xs">
          <span className="text-[11px] font-black uppercase tracking-wider text-rose-800">
            {t.subjectsCard}
          </span>
          <span className="text-2xl sm:text-3xl font-black text-slate-950 shrink-0">
            {subjectsCount}
          </span>
        </div>
      </div>

      {/* SINGLE TERM & ACADEMIC YEAR BADGE IN BLACK AT THE BOTTOM */}
      <div className="relative z-20 flex justify-end">
        <span className="px-3.5 py-1 rounded-xl bg-slate-950 text-amber-300 text-[11px] font-black tracking-wide">
          {formatTermLabel(activeTerm, lang)} • {academicYear}
        </span>
      </div>
    </div>
  );
}