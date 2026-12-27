export const RESERVED_ADMIN_SLUGS = new Set([
  "superadmin",
  "super-admin",
  "master-admin",
  "masteradmin",
]);

const NON_SCHOOL_SEGMENTS = new Set([
  "login",
  "owner",
  "teacher",
  "finance",
  "library",
  "admin",
  "super-admin",
  "superadmin",
  "owner-dashboard",
  "teacher-dashboard",
]);

const DELETED_SCHOOL_KEYS_STORAGE = "super_admin_deleted_school_keys";

export function cleanText(val: unknown): string {
  return String(val ?? "").trim().toLowerCase();
}

export function cleanCompact(val: unknown): string {
  return cleanText(val).replace(/[\s_-]+/g, "");
}

export function isReservedAdminSlug(val: unknown): boolean {
  const raw = decodeURIComponent(String(val ?? ""))
    .trim()
    .toLowerCase();
  const compact = raw.replace(/[\s_-]+/g, "");
  return RESERVED_ADMIN_SLUGS.has(raw) || RESERVED_ADMIN_SLUGS.has(compact);
}

export function getTenantKeys(tenant: any): string[] {
  if (!tenant || typeof tenant !== "object") return [];
  const primaryCode = String(tenant.tenantCode || tenant.slug || "").trim();
  if (primaryCode) {
    return [primaryCode];
  }
  const raw = [tenant.id];
  return Array.from(
    new Set(raw.map((x) => String(x ?? "").trim()).filter(Boolean))
  );
}

function getActiveRegisteredSchools(): any[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("super_admin_schools");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getDeletedSchoolKeySet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_SCHOOL_KEYS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return new Set();
    // Active schools in super_admin_schools always override the deleted list
    const activeSchools = getActiveRegisteredSchools();
    const activeCompacts = new Set<string>(
      activeSchools.flatMap((t) =>
        [
          t?.tenantCode,
          t?.slug,
          t?.id,
          ...(Array.isArray(t?.aliases) ? t.aliases : []),
        ]
          .map((k) => cleanCompact(k))
          .filter(Boolean)
      )
    );
    return new Set(
      parsed
        .map((k) => cleanCompact(k))
        .filter((k) => Boolean(k) && !activeCompacts.has(k))
    );
  } catch {
    return new Set();
  }
}

export function isSchoolKeyPermanentlyDeleted(val: unknown): boolean {
  const compact = cleanCompact(decodeURIComponent(String(val ?? "")));
  if (!compact) return false;
  return getDeletedSchoolKeySet().has(compact);
}

export function recordDeletedSchoolKeys(keysToBlock: string[]): void {
  if (typeof window === "undefined") return;
  let existing: string[] = [];
  try {
    const raw = localStorage.getItem(DELETED_SCHOOL_KEYS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) existing = parsed.map((k) => cleanCompact(k));
  } catch {
    existing = [];
  }
  const nextSet = new Set(existing.filter(Boolean));
  for (const k of keysToBlock) {
    const compact = cleanCompact(k);
    if (compact) nextSet.add(compact);
  }
  localStorage.setItem(
    DELETED_SCHOOL_KEYS_STORAGE,
    JSON.stringify(Array.from(nextSet))
  );
}

export function clearDeletedSchoolKeys(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(DELETED_SCHOOL_KEYS_STORAGE);
}

export function findMatchedTenant(schoolParam: string): any | null {
  if (typeof window === "undefined") return null;
  const decoded = decodeURIComponent(String(schoolParam || ""));
  const targetCompact = cleanCompact(decoded);
  if (!targetCompact || isReservedAdminSlug(targetCompact)) return null;
  const list = getActiveRegisteredSchools();
  const match =
    list.find((t: any) => {
      const activeCode = String(t?.tenantCode || t?.slug || "").trim();
      return cleanCompact(activeCode) === targetCompact;
    }) || null;
  return match;
}

export function getAllSchoolStorageKeys(schoolParam: string): {
  canonicalKey: string;
  candidateKeys: string[];
  matchedTenant: any | null;
} {
  const cleanParam = decodeURIComponent(String(schoolParam || "")).trim();
  const matchedTenant = findMatchedTenant(cleanParam);
  if (!matchedTenant) {
    const fallbackSlug = cleanParam
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const fallbackKeys = Array.from(
      new Set(
        [fallbackSlug, cleanParam.toLowerCase()]
          .map((k) => String(k || "").trim())
          .filter((k) => Boolean(k) && !NON_SCHOOL_SEGMENTS.has(cleanText(k)))
      )
    );
    return {
      canonicalKey: fallbackSlug,
      candidateKeys: fallbackKeys,
      matchedTenant: null,
    };
  }
  const canonicalKey = String(
    matchedTenant.tenantCode || matchedTenant.slug || "school"
  ).trim();
  const candidateKeys = Array.from(
    new Set(
      [canonicalKey, canonicalKey.toLowerCase()]
        .map((k) => String(k || "").trim())
        .filter((k) => Boolean(k) && !NON_SCHOOL_SEGMENTS.has(cleanText(k)))
    )
  );
  return { canonicalKey, candidateKeys, matchedTenant };
}

export function readMergedSchoolArray<T = any>(
  schoolParam: string,
  prefixes: string[],
  dedupeKey: (item: T) => string
): T[] {
  if (typeof window === "undefined") return [];
  const { candidateKeys } = getAllSchoolStorageKeys(schoolParam);
  const map = new Map<string, T>();
  for (const prefix of prefixes) {
    for (const key of candidateKeys) {
      const raw = localStorage.getItem(`${prefix}_${key}`);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const uniqueId = dedupeKey(item) || JSON.stringify(item);
            if (!map.has(uniqueId)) {
              map.set(uniqueId, item);
            }
          }
        }
      } catch {
        // ignore invalid JSON
      }
    }
  }
  return Array.from(map.values());
}

export function readMergedSchoolValue(
  schoolParam: string,
  prefixes: string[]
): string {
  if (typeof window === "undefined") return "";
  const { candidateKeys } = getAllSchoolStorageKeys(schoolParam);
  for (const prefix of prefixes) {
    for (const key of candidateKeys) {
      const val = localStorage.getItem(`${prefix}_${key}`);
      if (val !== null && val !== "") return val;
    }
  }
  return "";
}

export function slugifySchoolName(name: string): string {
  const cleaned = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "school";
}

function countSchoolDataRichness(keys: string[]): number {
  let score = 0;
  for (const k of keys) {
    if (localStorage.getItem(`school_logo_base64_${k}`)) score += 5;
    if (localStorage.getItem(`school_motto_${k}`)) score += 3;
    if (
      localStorage.getItem(`school_loc1_${k}`) ||
      localStorage.getItem(`school_loc2_${k}`) ||
      localStorage.getItem(`school_loc3_${k}`)
    ) {
      score += 3;
    }
    if (localStorage.getItem(`school_name_${k}`)) score += 2;
    if (localStorage.getItem(`school_classes_${k}`)) score += 2;
    if (localStorage.getItem(`school_students_${k}`)) score += 2;
    if (
      localStorage.getItem(`school_teachers_${k}`) ||
      localStorage.getItem(`school_staff_directory_${k}`) ||
      localStorage.getItem(`school_staff_${k}`)
    ) {
      score += 2;
    }
  }
  return score;
}

export function scanAndRestoreSchoolsFromStorage(): {
  updatedTenants: any[];
  restoredCount: number;
} {
  if (typeof window === "undefined") {
    return { updatedTenants: [], restoredCount: 0 };
  }
  const deletedSet = getDeletedSchoolKeySet();
  const existingTenants = getActiveRegisteredSchools();
  const rawKeySet = new Set<string>();
  const prefixes = [
    "school_name_",
    "school_motto_",
    "school_loc1_",
    "school_classes_",
    "school_students_",
    "school_teachers_",
    "school_staff_directory_",
    "school_staff_",
  ];
  for (let i = 0; i < localStorage.length; i++) {
    const fullKey = localStorage.key(i);
    if (!fullKey) continue;
    for (const prefix of prefixes) {
      if (fullKey.startsWith(prefix)) {
        const suffix = fullKey.slice(prefix.length).trim();
        if (
          suffix &&
          !NON_SCHOOL_SEGMENTS.has(cleanText(suffix)) &&
          !deletedSet.has(cleanCompact(suffix))
        ) {
          rawKeySet.add(suffix);
        }
      }
    }
  }
  const groups = new Map<string, string[]>();
  for (const k of rawKeySet) {
    const compact = cleanCompact(k);
    if (!compact || deletedSet.has(compact)) continue;
    const list = groups.get(compact) || [];
    if (!list.includes(k)) list.push(k);
    groups.set(compact, list);
  }
  const nextTenants = existingTenants.map((t) => {
    const activeSlug = String(
      t?.tenantCode || t?.slug || slugifySchoolName(t?.schoolName || "school")
    ).trim();
    return {
      ...t,
      tenantCode: activeSlug,
      slug: activeSlug,
      aliases: [activeSlug],
    };
  });
  let restoredCount = 0;
  for (const [compactKey, keysInGroup] of groups.entries()) {
    if (deletedSet.has(compactKey)) continue;
    const existingMatch = nextTenants.find(
      (t) => cleanCompact(t.tenantCode || t.slug) === compactKey
    );
    let savedName = "";
    for (const k of keysInGroup) {
      const n = localStorage.getItem(`school_name_${k}`);
      if (n && n.trim()) {
        savedName = n.trim();
        break;
      }
    }
    if (existingMatch) {
      const activeSlug = String(
        existingMatch.tenantCode || existingMatch.slug
      ).trim();
      existingMatch.aliases = [activeSlug];
      if (savedName && !existingMatch.schoolName) {
        existingMatch.schoolName = savedName;
        restoredCount++;
      }
      continue;
    }
    const hasRealData = keysInGroup.some((k) =>
      Boolean(
        localStorage.getItem(`school_name_${k}`) ||
          localStorage.getItem(`school_classes_${k}`) ||
          localStorage.getItem(`school_students_${k}`) ||
          localStorage.getItem(`school_teachers_${k}`) ||
          localStorage.getItem(`school_staff_directory_${k}`) ||
          localStorage.getItem(`school_staff_${k}`)
      )
    );
    if (!hasRealData) continue;
    const sameNameIndex = nextTenants.findIndex(
      (t) =>
        cleanCompact(t.schoolName) &&
        cleanCompact(t.schoolName) === cleanCompact(savedName)
    );
    if (sameNameIndex !== -1) {
      const target = nextTenants[sameNameIndex];
      const currentScore = countSchoolDataRichness([target.tenantCode]);
      const incomingScore = countSchoolDataRichness(keysInGroup);
      const preferredSlug =
        incomingScore > currentScore
          ? slugifySchoolName(savedName || keysInGroup[0])
          : target.tenantCode || slugifySchoolName(savedName || keysInGroup[0]);
      nextTenants[sameNameIndex] = {
        ...target,
        schoolName: savedName || target.schoolName,
        tenantCode: preferredSlug,
        slug: preferredSlug,
        aliases: [preferredSlug],
      };
      restoredCount++;
      continue;
    }
    const usedSlugs = new Set<string>(
      nextTenants
        .map((t) => cleanText(t?.tenantCode || t?.slug || ""))
        .filter(Boolean)
    );
    const baseName = savedName || keysInGroup[0].toUpperCase();
    let slug = slugifySchoolName(baseName);
    if (usedSlugs.has(slug)) {
      let counter = 1;
      while (usedSlugs.has(`${slug}-${String(counter).padStart(2, "0")}`)) {
        counter++;
      }
      slug = `${slug}-${String(counter).padStart(2, "0")}`;
    }
    nextTenants.push({
      id: `restored_${compactKey}_${Date.now().toString().slice(-4)}`,
      schoolName: baseName,
      tenantCode: slug,
      slug,
      aliases: [slug],
      ownerEmail: "",
      ownerPhone: "",
      ownerPassword: "",
      licenseStatus: "Paid",
    });
    restoredCount++;
  }
  localStorage.setItem("super_admin_schools", JSON.stringify(nextTenants));
  return {
    updatedTenants: nextTenants,
    restoredCount,
  };
}