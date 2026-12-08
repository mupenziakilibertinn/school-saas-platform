import React, { Suspense } from "react";
import SchoolGrandLogin, {
  PortalRoleKey,
} from "@/components/auth/SchoolGrandLogin";

interface SchoolLoginPageProps {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ role?: string }>;
}

const VALID_ROLES: PortalRoleKey[] = ["owner", "teacher", "finance", "library"];

async function ResolvedSchoolLogin({
  params,
  searchParams,
}: SchoolLoginPageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;

  const schoolId = decodeURIComponent(resolvedParams?.schoolId || "");
  const rawRole = (resolvedSearchParams?.role || "teacher") as PortalRoleKey;
  const initialPortal: PortalRoleKey = VALID_ROLES.includes(rawRole)
    ? rawRole
    : "teacher";

  return <SchoolGrandLogin schoolId={schoolId} initialPortal={initialPortal} />;
}

export default function SchoolLoginPage({
  params,
  searchParams,
}: SchoolLoginPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-amber-300 text-xs font-black uppercase tracking-widest">
          Loading School Portal...
        </div>
      }
    >
      <ResolvedSchoolLogin params={params} searchParams={searchParams} />
    </Suspense>
  );
}