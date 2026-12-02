export const NAV_PERMISSIONS = [
  { key: "overview", label: "Command Center", href: "/", group: "Clinical Operations" },
  { key: "patients", label: "Patients Registry", href: "/patients", group: "Clinical Operations" },
  { key: "vitals", label: "Vitals & Triage", href: "/vitals", group: "Clinical Operations" },
  { key: "consultations", label: "Consultations", href: "/consultations", group: "Clinical Operations" },
  { key: "labs", label: "Laboratory", href: "/labs", group: "Clinical Operations" },
  { key: "pharmacy", label: "Pharmacy", href: "/pharmacy", group: "Clinical Operations" },
  { key: "users", label: "Staff, Roles & OTPs", href: "/users", group: "System & Governance" },
  { key: "audit", label: "Audit & Records", href: "/audit", group: "System & Governance" },
  { key: "settings", label: "System & Policy", href: "/settings", group: "System & Governance" },
] as const;

export const TAB_PERMISSIONS = [
  { key: "tab:patient_vitals", label: "Patient Chart → Vitals Tab", module: "patients" },
  { key: "tab:patient_consultations", label: "Patient Chart → Consultations Tab", module: "patients" },
  { key: "tab:patient_labs", label: "Patient Chart → Labs Tab", module: "patients" },
  { key: "tab:patient_pharmacy", label: "Patient Chart → Prescriptions Tab", module: "patients" },
  { key: "tab:labs_queue", label: "Laboratory → Investigations Queue", module: "labs" },
  { key: "tab:labs_catalog", label: "Laboratory → Test Catalog Manager", module: "labs" },
  { key: "tab:users_staff", label: "Governance → Staff Directory Tab", module: "users" },
  { key: "tab:users_roles", label: "Governance → Role Access Matrix Tab", module: "users" },
  { key: "tab:users_otps", label: "Governance → OTP Monitor Tab", module: "users" },
  { key: "tab:audit_governance", label: "Audit → Governance Audit Tab", module: "audit" },
  { key: "tab:audit_clinical", label: "Audit → Clinical Records Tab", module: "audit" },
] as const;

export type NavPermissionKey = (typeof NAV_PERMISSIONS)[number]["key"];
export type TabPermissionKey = (typeof TAB_PERMISSIONS)[number]["key"];

export const ALL_NAV_KEYS: NavPermissionKey[] = NAV_PERMISSIONS.map((n) => n.key);
export const ALL_TAB_KEYS: TabPermissionKey[] = TAB_PERMISSIONS.map((t) => t.key);

export interface DefaultRoleDefinition {
  role: string;
  label: string;
  description: string;
  allowedNavs: NavPermissionKey[];
  allowedTabs: TabPermissionKey[];
}

export const DEFAULT_ROLE_DEFINITIONS: DefaultRoleDefinition[] = [
  {
    role: "admin",
    label: "Administrator",
    description: "Full operational and governance access across MediFlow.",
    allowedNavs: [...ALL_NAV_KEYS],
    allowedTabs: [...ALL_TAB_KEYS],
  },
  {
    role: "doctor",
    label: "Doctor / Clinician",
    description: "Full patient care, consultations, labs, and prescriptions.",
    allowedNavs: ["overview", "patients", "vitals", "consultations", "labs", "pharmacy", "audit"],
    allowedTabs: [
      "tab:patient_vitals",
      "tab:patient_consultations",
      "tab:patient_labs",
      "tab:patient_pharmacy",
      "tab:labs_queue",
      "tab:audit_clinical",
    ],
  },
  {
    role: "lab_scientist",
    label: "Lab Scientist",
    description: "Laboratory queue, results entry, catalog, and patient lab charts.",
    allowedNavs: ["overview", "patients", "labs"],
    allowedTabs: ["tab:patient_labs", "tab:labs_queue", "tab:labs_catalog"],
  },
  {
    role: "pharmacist",
    label: "Pharmacist",
    description: "Pharmacy dispensing queue and patient prescription history.",
    allowedNavs: ["overview", "patients", "pharmacy"],
    allowedTabs: ["tab:patient_pharmacy"],
  },
  {
    role: "nurse",
    label: "Nurse / Triage",
    description: "Patient registration, triage vitals, and clinical vitals monitoring.",
    allowedNavs: ["overview", "patients", "vitals"],
    allowedTabs: ["tab:patient_vitals"],
  },
];

export function getNavKeyForPath(pathname: string): NavPermissionKey | null {
  if (pathname === "/") return "overview";
  if (pathname === "/patients" || pathname.startsWith("/patients/")) return "patients";
  if (pathname === "/vitals" || pathname.startsWith("/vitals/")) return "vitals";
  if (pathname === "/consultations" || pathname.startsWith("/consultations/")) return "consultations";
  if (pathname === "/labs" || pathname.startsWith("/labs/")) return "labs";
  if (pathname === "/pharmacy" || pathname.startsWith("/pharmacy/")) return "pharmacy";
  if (pathname === "/users" || pathname.startsWith("/users/")) return "users";
  if (pathname === "/audit" || pathname.startsWith("/audit/")) return "audit";
  if (pathname === "/settings" || pathname.startsWith("/settings/")) return "settings";
  return null;
}

export function getFirstAllowedHref(allowedNavs: string[]): string {
  for (const nav of NAV_PERMISSIONS) {
    if (allowedNavs.includes(nav.key)) return nav.href;
  }
  return "/";
}
