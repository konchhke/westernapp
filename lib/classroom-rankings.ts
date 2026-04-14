import type { AttendanceStatus, ClassroomState, Student } from "./classroom-types";

export type RankedStudent = {
  student: Student;
  /** Competition-style rank (ties share the same number; next rank skips). */
  rank: number;
  present: number;
  late: number;
  absent: number;
  /** Days in range where this student had an explicit mark. */
  daysMarked: number;
  /** present×2 + late×1 (higher is better). */
  score: number;
};

function parseISODate(s: string): number {
  return new Date(`${s}T12:00:00`).getTime();
}

export function clampAttendanceDateRange(from: string, to: string): { from: string; to: string } {
  if (from > to) return { from: to, to: from };
  return { from, to };
}

/** Default window: last 30 calendar days through today. */
export function defaultRankingsDateRange(): { from: string; to: string } {
  const to = new Date();
  const fromDate = new Date(to);
  fromDate.setDate(fromDate.getDate() - 29);
  return { from: fromDate.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

function attendanceScore(present: number, late: number): number {
  return present * 2 + late;
}

/**
 * Ranks students by attendance over [rangeFrom, rangeTo] using stored marks only.
 * A day counts toward a student only if that date has a map entry for their id.
 */
export function buildAttendanceRankings(
  state: ClassroomState,
  rangeFrom: string,
  rangeTo: string,
): RankedStudent[] {
  const { from, to } = clampAttendanceDateRange(rangeFrom, rangeTo);
  const fromT = parseISODate(from);
  const toT = parseISODate(to);

  const counts: Record<string, { present: number; late: number; absent: number; daysMarked: number }> =
    {};
  for (const s of state.students) {
    counts[s.id] = { present: 0, late: 0, absent: 0, daysMarked: 0 };
  }

  const dates = Object.keys(state.attendance)
    .filter((d) => {
      const t = parseISODate(d);
      return t >= fromT && t <= toT;
    })
    .sort();

  for (const date of dates) {
    const dayMap = state.attendance[date];
    if (!dayMap || typeof dayMap !== "object") continue;
    for (const s of state.students) {
      const raw = dayMap[s.id] as AttendanceStatus | undefined;
      if (raw !== "present" && raw !== "late" && raw !== "absent") continue;
      const row = counts[s.id];
      row.daysMarked += 1;
      if (raw === "present") row.present += 1;
      else if (raw === "late") row.late += 1;
      else row.absent += 1;
    }
  }

  const rows: Omit<RankedStudent, "rank">[] = state.students.map((student) => {
    const c = counts[student.id];
    return {
      student,
      present: c.present,
      late: c.late,
      absent: c.absent,
      daysMarked: c.daysMarked,
      score: attendanceScore(c.present, c.late),
    };
  });

  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.present !== a.present) return b.present - a.present;
    if (a.late !== b.late) return a.late - b.late;
    if (a.absent !== b.absent) return a.absent - b.absent;
    return a.student.name.localeCompare(b.student.name, undefined, { sensitivity: "base" });
  });

  let currentRank = 1;
  return rows.map((r, i) => {
    if (i > 0) {
      const prev = rows[i - 1];
      const tied =
        prev.score === r.score &&
        prev.present === r.present &&
        prev.late === r.late &&
        prev.absent === r.absent;
      if (!tied) currentRank = i + 1;
    }
    return { ...r, rank: currentRank };
  });
}
