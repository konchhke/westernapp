export type AttendanceStatus = "present" | "late" | "absent";

/** Inclusive options for roster and reporting. */
export type StudentGender = "female" | "male" | "non_binary" | "prefer_not" | "unspecified";

export type Student = {
  id: string;
  name: string;
  gender: StudentGender;
  /** e.g. "Class Monitor", "Student" */
  role: string;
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
  /** Base label without section letter, e.g. "Class 5" */
  classGrade: string;
  /** Section letter appended to class grade for display, e.g. "D" → "Class 5D" */
  classSectionLetter: string;
  /** Homeroom / home room teacher name */
  homeRoomTeacher: string;
  students: Student[];
  attendance: Record<string, Record<string, AttendanceStatus>>;
  schedule: ScheduleRow[];
  seating: SeatingState;
};

export const STORAGE_KEY = "classroom-next-v1";

export const STUDENT_GENDER_LABELS: Record<StudentGender, string> = {
  female: "Female",
  male: "Male",
  non_binary: "Non-binary",
  prefer_not: "Prefer not to say",
  unspecified: "Not specified",
};

export const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
