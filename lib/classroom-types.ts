export type AttendanceStatus = "present" | "late" | "absent";

export type Student = {
  id: string;
  name: string;
};

export type ScheduleRow = {
  id: string;
  dayOfWeek: number;
  start: string;
  end: string;
  subject: string;
  room: string;
};

export type SeatingState = {
  rows: number;
  cols: number;
  assignments: Record<string, string | null>;
};

export type ClassroomState = {
  students: Student[];
  attendance: Record<string, Record<string, AttendanceStatus>>;
  schedule: ScheduleRow[];
  seating: SeatingState;
};

export const STORAGE_KEY = "classroom-next-v1";

export const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
