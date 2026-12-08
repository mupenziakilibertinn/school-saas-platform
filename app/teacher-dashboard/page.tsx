"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PortalLanguage } from "../../components/teacher-dashboard/types";

const ENTRY_NOTICE_COPY: Record<
  PortalLanguage,
  {
    badge: string;
    title: string;
    descPrefix: string;
    descSuffix: string;
  }
> = {
  en: {
    badge: "Dedicated School Link Required",
    title: "Use Your School's Official Portal Link",
    descPrefix:
      "Each school has its own private login gateway. Open the official link provided by your school administration (for example:",
    descSuffix: ").",
  },
  fr: {
    badge: "Lien École Dédié Requis",
    title: "Utilisez le Lien Officiel de Votre École",
    descPrefix:
      "Chaque école possède son propre portail de connexion privé. Ouvrez le lien officiel fourni par l'administration de votre école (par exemple :",
    descSuffix: ").",
  },
  rw: {
    badge: "Urubuga Rwihariye rw'Ishuri Rurasabwa",
    title: "Koresha Urubuga Rwemewe rw'Ishuri Ryawe",
    descPrefix:
      "Buri shuri rifite aho abarimu binjirira bwite. Fungura urubuga rwemewe wahawe n'ubuyobozi bw'ishuri (urugero:",
    descSuffix: ").",
  },
  sw: {
    badge: "Kiungo Maalum cha Shule Kinahitajika",
    title: "Tumia Kiungo Rasmi cha Tovuti ya Shule Yako",
    descPrefix:
      "Kila shule ina njia yake binafsi ya kuingia. Fungua kiungo rasmi ulichopewa na uongozi wa shule yako (kwa mfano:",
    descSuffix: ").",
  },
};

function isPortalLanguage(val: unknown): val is PortalLanguage {
  return val === "en" || val === "fr" || val === "rw" || val === "sw";
}

export default function GenericTeacherEntryNotice() {
  const [lang, setLang] = useState<PortalLanguage>("en");

  const syncLanguage = useCallback(() => {
    if (typeof window === "undefined") return;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("portal_lang_")) {
        const val = localStorage.getItem(k);
        if (isPortalLanguage(val)) {
          setLang(val);
          return;
        }
      }
    }
  }, []);

  useEffect(() => {
    syncLanguage();
    window.addEventListener("storage", syncLanguage);
    window.addEventListener("portalLanguageChanged", syncLanguage);
    return () => {
      window.removeEventListener("storage", syncLanguage);
      window.removeEventListener("portalLanguageChanged", syncLanguage);
    };
  }, [syncLanguage]);

  const t = ENTRY_NOTICE_COPY[lang];

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border-2 border-amber-400/60 rounded-3xl p-7 text-center space-y-3 shadow-2xl">
        <div className="inline-block px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-black uppercase tracking-widest">
          {t.badge}
        </div>
        <h1 className="text-lg font-black">{t.title}</h1>
        <p className="text-xs text-slate-300 leading-relaxed">
          {t.descPrefix}{" "}
          <span className="font-mono text-amber-300">/your-school/login</span>
          {t.descSuffix}
        </p>
      </div>
    </div>
  );
}