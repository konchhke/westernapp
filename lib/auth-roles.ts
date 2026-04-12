export type AppRole = "admin" | "teacher" | "class_mentor";

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrator",
  teacher: "Teacher",
  class_mentor: "Class mentor",
};

/** Who may change class-wide settings (grade, homeroom, etc.) */
export function canManageClassSettings(role: AppRole): boolean {
  return role === "admin" || role === "teacher";
}

export function canEditRoster(role: AppRole): boolean {
  return role === "admin" || role === "teacher";
}

export function canEditSchedule(role: AppRole): boolean {
  return role === "admin" || role === "teacher";
}

export function canEditSeating(role: AppRole): boolean {
  return role === "admin" || role === "teacher";
}
