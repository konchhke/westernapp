import type { ClassroomState, ScheduleRow, Student, StudentGender } from "./classroom-types";
import { STORAGE_KEY } from "./classroom-types";

const LEGACY_STORAGE_KEY = STORAGE_KEY;

/** Per signed-in user so data does not leak between accounts on the same browser. */
export function storageKeyForUser(userId: string | null | undefined): string {
  if (!userId) return LEGACY_STORAGE_KEY;
  return `${STORAGE_KEY}:${userId}`;
}

function normalizeGender(value: unknown): StudentGender {
  if (
    value === "female" ||
    value === "male" ||
    value === "non_binary" ||
    value === "prefer_not" ||
    value === "unspecified"
  ) {
    return value;
  }
  return "unspecified";
}

function migrateStudents(raw: unknown): Student[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (!item || typeof item !== "object") {
      return {
        id: crypto.randomUUID(),
        name: "Student",
        gender: "unspecified" satisfies StudentGender,
        role: "",
      };
    }
    const o = item as Record<string, unknown>;
    const id = typeof o.id === "string" && o.id.length > 0 ? o.id : crypto.randomUUID();
    const name = typeof o.name === "string" && o.name.trim() ? o.name.trim() : "Student";
    const gender = normalizeGender(o.gender);
    const role = typeof o.role === "string" ? o.role : "";
    return { id, name, gender, role };
  });
}

/** Empty template (no localStorage). Used before the client loads saved data. */
export function createInitialClassroomState(): ClassroomState {
  return {
    classGrade: "",
    classSectionLetter: "",
    homeRoomTeacher: "",
    students: [],
    attendance: {},
    schedule: [
      {
        id: crypto.randomUUID(),
        dayOfWeek: 1,
        start: "09:00",
        end: "10:00",
        subject: "",
        room: "",
      },
    ],
    seating: { rows: 4, cols: 6, assignments: {} },
  };
}

function defaultState(): ClassroomState {
  return createInitialClassroomState();
}

function clampGrid(n: number, fallback: number) {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(16, Math.max(1, Math.floor(n)));
}

function seatKey(row: number, col: number) {
  return `${row}-${col}`;
}

function normalizeSeating(seating: ClassroomState["seating"]): ClassroomState["seating"] {
  const rows = clampGrid(seating.rows, 4);
  const cols = clampGrid(seating.cols, 6);
  const assignments: Record<string, string | null> = {};
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = seatKey(r, c);
      assignments[k] = seating.assignments[k] ?? null;
    }
  }
  return { rows, cols, assignments };
}

export function loadClassroomState(userId?: string | null): ClassroomState {
  if (typeof window === "undefined") return defaultState();
  try {
    const key = storageKeyForUser(userId);
    let raw = window.localStorage.getItem(key);
    if (!raw && userId) {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        raw = legacy;
        window.localStorage.setItem(key, legacy);
      }
    }
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<ClassroomState>;
    const base = defaultState();
    const classGrade =
      typeof parsed.classGrade === "string" ? parsed.classGrade : base.classGrade;
    const classSectionLetter =
      typeof parsed.classSectionLetter === "string"
        ? parsed.classSectionLetter
        : base.classSectionLetter;
    const homeRoomTeacher =
      typeof parsed.homeRoomTeacher === "string" ? parsed.homeRoomTeacher : base.homeRoomTeacher;
    const students = migrateStudents(parsed.students);
    const attendance =
      parsed.attendance && typeof parsed.attendance === "object"
        ? (parsed.attendance as ClassroomState["attendance"])
        : {};
    let schedule: ScheduleRow[] = Array.isArray(parsed.schedule) ? parsed.schedule : base.schedule;
    if (schedule.length === 0) schedule = base.schedule;
    const seatingRaw =
      parsed.seating && typeof parsed.seating === "object"
        ? {
            rows: clampGrid(Number((parsed.seating as { rows?: unknown }).rows), base.seating.rows),
            cols: clampGrid(Number((parsed.seating as { cols?: unknown }).cols), base.seating.cols),
            assignments:
              (parsed.seating as { assignments?: unknown }).assignments &&
              typeof (parsed.seating as { assignments: unknown }).assignments === "object"
                ? ((parsed.seating as { assignments: Record<string, string | null> }).assignments)
                : {},
          }
        : base.seating;
    const seating = normalizeSeating(seatingRaw);
    return { classGrade, classSectionLetter, homeRoomTeacher, students, attendance, schedule, seating };
  } catch {
    return defaultState();
  }
}

export function saveClassroomState(state: ClassroomState, userId?: string | null) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKeyForUser(userId), JSON.stringify(state));
}
