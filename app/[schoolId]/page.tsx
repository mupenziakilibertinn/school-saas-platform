"use client";

import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import SchoolGrandLogin from "@/components/auth/SchoolGrandLogin";

function SchoolRootContent() {
  const params = useParams<{ schoolId: string }>();
  const schoolId = decodeURIComponent(params?.schoolId || "").trim();

  return <SchoolGrandLogin schoolId={schoolId} initialPortal="teacher" />;
}

export default function SchoolRootPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-amber-300 text-xs font-black uppercase tracking-widest">
          Loading School Portal...
        </div>
      }
    >
      <SchoolRootContent />
    </Suspense>
  );
}