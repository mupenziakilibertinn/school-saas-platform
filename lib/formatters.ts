/**
 * Automatically formats student names to Rwandan standards:
 * SURNAME in ALL CAPS, followed by Firstname and Middlename in Title Case.
 * Example: "mupenzi akili bertin" -> "MUPENZI Akili Bertin"
 */
export function formatStudentName(rawName: string): string {
  if (!rawName || rawName.trim() === "") return "";

  const parts = rawName.trim().split(/\s+/);
  
  if (parts.length === 0) return "";

  // The first part is treated as the SURNAME (All uppercase)
  const surname = parts[0].toUpperCase();

  // The remaining parts are First and Middle names (First letter capitalized)
  const remainingNames = parts.slice(1).map(name => {
    return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
  });

  // Combine them back together with spaces
  return [surname, ...remainingNames].join(" ");
}