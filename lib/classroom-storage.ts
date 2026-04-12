import type { ClassroomState, ScheduleRow } from "./classroom-types";
import { STORAGE_KEY } from "./classroom-types";

function defaultState(): ClassroomState {
  return {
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

export function loadClassroomState(): ClassroomState {
  if (typeof window === "undefined") return defaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<ClassroomState>;
    const base = defaultState();
    const students = Array.isArray(parsed.students) ? parsed.students : base.students;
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
    return { students, attendance, schedule, seating };
  } catch {
    return defaultState();
  }
}

export function saveClassroomState(state: ClassroomState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
