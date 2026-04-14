"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import type { AttendanceStatus, ClassroomState, ScheduleRow, Student, StudentGender } from "@/lib/classroom-types";
import { DAYS, STUDENT_GENDER_LABELS } from "@/lib/classroom-types";
import {
  canEditRoster,
  canEditSchedule,
  canEditSeating,
  canManageClassSettings,
  ROLE_LABELS,
  type AppRole,
} from "@/lib/auth-roles";
import { formatClassLabel } from "@/lib/classroom-display";
import {
  buildAttendanceRankings,
  defaultRankingsDateRange,
} from "@/lib/classroom-rankings";
import { createInitialClassroomState, loadClassroomState, saveClassroomState } from "@/lib/classroom-storage";

function uid() {
  return crypto.randomUUID();
}

function seatKey(row: number, col: number) {
  return `${row}-${col}`;
}

function ToastBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-800 px-4 py-2 text-sm text-white shadow-lg"
      role="status"
    >
      {message}
    </div>
  );
}

export default function ClassroomApp() {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;
  const role = (session?.user?.role ?? "class_mentor") as AppRole;

  /** null until client has read localStorage — avoids SSR/client mismatch on controlled fields */
  const [state, setState] = useState<ClassroomState | null>(null);
  const [tab, setTab] = useState<"attendance" | "schedule" | "seating" | "rankings">("attendance");
  const [rankingsRange, setRankingsRange] = useState(() => defaultRankingsDateRange());
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newName, setNewName] = useState("");
  const [newGender, setNewGender] = useState<StudentGender>("unspecified");
  const [newRole, setNewRole] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    setState(loadClassroomState(userId));
  }, [status, userId]);

  useEffect(() => {
    if (state === null || !userId) return;
    saveClassroomState(state, userId);
  }, [state, userId]);

  const attendanceMap = useMemo(() => {
    if (state === null) return {} as Record<string, AttendanceStatus>;
    if (!state.attendance[attendanceDate]) return {} as Record<string, AttendanceStatus>;
    return state.attendance[attendanceDate];
  }, [state, attendanceDate]);

  const attendanceRankings = useMemo(() => {
    if (state === null) return [];
    return buildAttendanceRankings(state, rankingsRange.from, rankingsRange.to);
  }, [state, rankingsRange.from, rankingsRange.to]);

  const classDisplayLabel = useMemo(() => {
    if (state === null) return "";
    return formatClassLabel(state.classGrade, state.classSectionLetter);
  }, [state]);

  const canClassSettings = canManageClassSettings(role);
  const canRoster = canEditRoster(role);
  const canSchedule = canEditSchedule(role);
  const canSeating = canEditSeating(role);
  const isMentor = role === "class_mentor";

  const setAttendanceStatus = (studentId: string, status: AttendanceStatus) => {
    if (isMentor) return;
    setState((prev) => {
      if (prev === null) return prev;
      const next = { ...prev, attendance: { ...prev.attendance } };
      if (!next.attendance[attendanceDate]) next.attendance[attendanceDate] = {};
      next.attendance[attendanceDate] = { ...next.attendance[attendanceDate], [studentId]: status };
      return next;
    });
  };

  const markAllPresent = () => {
    if (isMentor) {
      showToast("Attendance is view-only for class mentors");
      return;
    }
    setState((prev) => {
      if (prev === null) return prev;
      const map = { ...(prev.attendance[attendanceDate] ?? {}) };
      prev.students.forEach((s) => {
        map[s.id] = "present";
      });
      return {
        ...prev,
        attendance: { ...prev.attendance, [attendanceDate]: map },
      };
    });
    showToast("Everyone marked present");
  };

  const addStudent = () => {
    if (!canRoster) {
      showToast("Only teachers and admins can edit the roster");
      return;
    }
    const name = newName.trim();
    if (!name) {
      showToast("Enter a name first");
      return;
    }
    setState((prev) => {
      const base = prev ?? createInitialClassroomState();
      return {
        ...base,
        students: [...base.students, { id: uid(), name, gender: newGender, role: newRole.trim() }],
      };
    });
    setNewName("");
    setNewRole("");
    showToast("Student added");
  };

  const updateStudentGender = (studentId: string, gender: StudentGender) => {
    if (!canRoster) return;
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, gender } : s)),
      };
    });
    showToast(`Gender: ${STUDENT_GENDER_LABELS[gender]}`);
  };

  const updateStudentRole = (studentId: string, role: string) => {
    if (!canRoster) return;
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, role } : s)),
      };
    });
  };

  const removeStudent = (student: Student) => {
    if (!canRoster) return;
    if (!window.confirm(`Remove ${student.name} from the roster?`)) return;
    setState((prev) => {
      if (prev === null) return prev;
      const attendance = { ...prev.attendance };
      Object.keys(attendance).forEach((d) => {
        const dayMap = { ...attendance[d] };
        delete dayMap[student.id];
        attendance[d] = dayMap;
      });
      const assignments = { ...prev.seating.assignments };
      Object.keys(assignments).forEach((k) => {
        if (assignments[k] === student.id) assignments[k] = null;
      });
      return {
        ...prev,
        students: prev.students.filter((s) => s.id !== student.id),
        attendance,
        seating: { ...prev.seating, assignments },
      };
    });
    showToast("Student removed");
  };

  const updateScheduleRow = (id: string, patch: Partial<ScheduleRow>) => {
    if (!canSchedule) return;
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        schedule: prev.schedule.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      };
    });
  };

  const addScheduleRow = () => {
    if (!canSchedule) return;
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
      schedule: [
        ...prev.schedule,
        {
          id: uid(),
          dayOfWeek: 1,
          start: "09:00",
          end: "10:00",
          subject: "",
          room: "",
        },
      ],
      };
    });
  };

  const deleteScheduleRow = (id: string) => {
    if (!canSchedule) return;
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        schedule: prev.schedule.filter((r) => r.id !== id),
      };
    });
  };

  const applySeatGrid = () => {
    if (!canSeating) return;
    setState((prev) => {
      if (prev === null) return prev;
      const rows = Math.min(16, Math.max(1, prev.seating.rows));
      const cols = Math.min(16, Math.max(1, prev.seating.cols));
      const nextAssign: Record<string, string | null> = {};
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const k = seatKey(r, c);
          nextAssign[k] = prev.seating.assignments[k] ?? null;
        }
      }
      return { ...prev, seating: { rows, cols, assignments: nextAssign } };
    });
    showToast("Layout updated");
  };

  const clearSeatAssignments = () => {
    if (!canSeating) return;
    if (!window.confirm("Clear all seat assignments?")) return;
    setState((prev) => {
      if (prev === null) return prev;
      const assignments = { ...prev.seating.assignments };
      Object.keys(assignments).forEach((k) => {
        assignments[k] = null;
      });
      return { ...prev, seating: { ...prev.seating, assignments } };
    });
    showToast("Seats cleared");
  };

  const setSeatAssignment = (key: string, studentId: string | null) => {
    if (!canSeating) return;
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        seating: {
          ...prev.seating,
          assignments: { ...prev.seating.assignments, [key]: studentId },
        },
      };
    });
  };

  const takenElsewhere = (studentId: string, exceptKey: string) => {
    if (state === null) return false;
    return Object.entries(state.seating.assignments).some(([k, v]) => v === studentId && k !== exceptKey);
  };

  const seatOptionLabel = (s: Student) => {
    const bits: string[] = [];
    if (s.gender !== "unspecified") bits.push(STUDENT_GENDER_LABELS[s.gender]);
    const r = s.role.trim();
    if (r) bits.push(`Role: ${r}`);
    return bits.length ? `${s.name} (${bits.join(" · ")})` : s.name;
  };

  if (status === "loading" || (status === "authenticated" && state === null)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-100 px-4 text-slate-600">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600"
          aria-hidden
        />
        <p className="text-sm">Loading your class…</p>
      </div>
    );
  }

  if (state === null) {
    return null;
  }

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`rounded-full border px-3 py-2 text-sm font-medium transition-colors ${
        tab === id
          ? "border-blue-600 bg-blue-600 text-white shadow-sm"
          : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"
      }`}
      aria-current={tab === id ? "page" : undefined}
    >
      {label}
    </button>
  );

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">School Desk</h1>
            <p className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">{ROLE_LABELS[role]}</span>
              {session?.user?.email ? (
                <>
                  <span className="text-slate-400"> · </span>
                  <span>{session.user.email}</span>
                </>
              ) : null}
              <span className="text-slate-400"> · </span>
              {classDisplayLabel ? (
                <>
                  <span className="font-medium text-slate-800">{classDisplayLabel}</span>
                  <span className="text-slate-400"> · </span>
                </>
              ) : null}
              {state.homeRoomTeacher.trim() ? (
                <>
                  <span className="text-slate-500">Homeroom: </span>
                  <span className="font-medium text-slate-800">{state.homeRoomTeacher.trim()}</span>
                  <span className="text-slate-400"> · </span>
                </>
              ) : null}
              Class management (saved in this browser for your account)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <nav className="flex flex-wrap gap-2" aria-label="Sections">
              {tabBtn("attendance", "Attendance")}
              {tabBtn("schedule", "Schedule")}
              {tabBtn("seating", "Seating")}
              {tabBtn("rankings", "Rankings")}
            </nav>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {tab === "attendance" && (
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-md">
              <h2 className="text-base font-semibold text-slate-900">Roll call</h2>
              {isMentor ? (
                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  You are signed in as a <strong>class mentor</strong>. You can review the roster and attendance;
                  only teachers and admins can change marks or roster details.
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap items-end gap-4">
                <label className="flex flex-col gap-1 text-xs text-slate-600">
                  Session date
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <button
                  type="button"
                  onClick={markAllPresent}
                  disabled={isMentor}
                  className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Mark all present
                </button>
              </div>
              {state.students.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">
                  Add students in the roster below to start taking attendance.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {state.students.map((s) => {
                    const status = attendanceMap[s.id] ?? "present";
                    const chip = (st: AttendanceStatus, label: string, activeClass: string) => (
                      <button
                        key={st}
                        type="button"
                        disabled={isMentor}
                        onClick={() => setAttendanceStatus(s.id, st)}
                        className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                          status === st
                            ? activeClass
                            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {label}
                      </button>
                    );
                    return (
                      <li
                        key={s.id}
                        className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center"
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-900">{s.name}</span>
                            <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-700">
                              {STUDENT_GENDER_LABELS[s.gender]}
                            </span>
                          </div>
                          {s.role.trim() ? (
                            <p className="text-sm text-slate-700">
                              <span className="text-slate-500">Role:</span> {s.role.trim()}
                            </p>
                          ) : null}
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-slate-700" htmlFor={`role-${s.id}`}>
                              Role (e.g. Class Monitor)
                            </label>
                            <input
                              id={`role-${s.id}`}
                              type="text"
                              value={s.role}
                              onChange={(e) => updateStudentRole(s.id, e.target.value)}
                              placeholder="e.g. Class Monitor"
                              readOnly={!canRoster}
                              className="w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 read-only:bg-slate-50"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-slate-700">Gender</span>
                            <select
                              value={s.gender}
                              disabled={!canRoster}
                              onChange={(e) => updateStudentGender(s.id, e.target.value as StudentGender)}
                              className="w-full max-w-xs rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm disabled:cursor-not-allowed disabled:bg-slate-100 sm:w-56"
                              aria-label={`Gender for ${s.name}`}
                            >
                              {(Object.keys(STUDENT_GENDER_LABELS) as StudentGender[]).map((g) => (
                                <option key={g} value={g}>
                                  {STUDENT_GENDER_LABELS[g]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1" role="group" aria-label={`Attendance for ${s.name}`}>
                          {chip("present", "Present", "border-emerald-500 bg-emerald-50 text-emerald-900")}
                          {chip("late", "Late", "border-amber-500 bg-amber-50 text-amber-900")}
                          {chip("absent", "Absent", "border-red-400 bg-red-50 text-red-900")}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeStudent(s)}
                          disabled={!canRoster}
                          className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-md">
              <h2 className="text-base font-semibold text-slate-900">Class details</h2>
              {!canClassSettings ? (
                <p className="mt-2 text-sm text-slate-600">
                  Class details can only be edited by teachers and administrators.
                </p>
              ) : null}
              <p className="mt-2 text-sm text-slate-600">
                Enter the grade and a section letter. They appear together in the header (e.g.{" "}
                <span className="text-slate-800">Class 5</span> + <span className="text-slate-800">D</span> →{" "}
                <span className="font-medium text-slate-900">Class 5D</span>).
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-4">
                <label className="flex min-w-[10rem] max-w-xs flex-1 flex-col gap-1 text-xs text-slate-600">
                  Class grade
                  <input
                    type="text"
                    value={state.classGrade}
                    readOnly={!canClassSettings}
                    onChange={(e) =>
                      setState((prev) => {
                        if (prev === null) return prev;
                        return { ...prev, classGrade: e.target.value };
                      })
                    }
                    placeholder='e.g. "Class 5"'
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 read-only:bg-slate-50"
                  />
                </label>
                <label className="flex w-20 flex-col gap-1 text-xs text-slate-600">
                  Section letter
                  <input
                    type="text"
                    inputMode="text"
                    maxLength={1}
                    readOnly={!canClassSettings}
                    value={state.classSectionLetter}
                    onChange={(e) => {
                      const letter = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z]/g, "")
                        .slice(0, 1);
                      setState((prev) => {
                        if (prev === null) return prev;
                        return { ...prev, classSectionLetter: letter };
                      });
                    }}
                    placeholder="D"
                    aria-label="Section letter appended to class grade"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm uppercase text-slate-900 read-only:bg-slate-50"
                  />
                </label>
              </div>
              {classDisplayLabel ? (
                <p className="mt-3 text-xs text-slate-500">
                  Shown as: <span className="font-medium text-slate-800">{classDisplayLabel}</span>
                </p>
              ) : null}
              <label className="mt-5 flex max-w-md flex-col gap-1 text-xs text-slate-600">
                Homeroom teacher
                <input
                  type="text"
                  readOnly={!canClassSettings}
                  value={state.homeRoomTeacher}
                  onChange={(e) =>
                    setState((prev) => {
                      if (prev === null) return prev;
                      return { ...prev, homeRoomTeacher: e.target.value };
                    })
                  }
                  placeholder="e.g. Ms. Chen"
                  autoComplete="name"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 read-only:bg-slate-50"
                />
              </label>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-md">
              <h2 className="text-base font-semibold text-slate-900">Roster</h2>
              {!canRoster ? (
                <ul className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {state.students.length === 0 ? (
                    <li className="px-3 py-3 text-sm text-slate-600">No students on the roster yet.</li>
                  ) : (
                    state.students.map((s) => (
                      <li key={s.id} className="px-3 py-2 text-sm text-slate-800">
                        <span className="font-medium">{s.name}</span>
                        {s.role.trim() ? (
                          <span className="text-slate-600"> — Role: {s.role.trim()}</span>
                        ) : null}
                        <span className="text-slate-500"> · {STUDENT_GENDER_LABELS[s.gender]}</span>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
              {canRoster ? (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="min-w-[12rem] flex-1 flex flex-col gap-1 text-xs text-slate-600">
                  New student name
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Jordan Lee"
                    autoComplete="name"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="flex min-w-[10rem] flex-col gap-1 text-xs text-slate-600">
                  Gender
                  <select
                    value={newGender}
                    onChange={(e) => setNewGender(e.target.value as StudentGender)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {(Object.keys(STUDENT_GENDER_LABELS) as StudentGender[]).map((g) => (
                      <option key={g} value={g}>
                        {STUDENT_GENDER_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-[10rem] flex-1 flex flex-col gap-1 text-xs text-slate-600 sm:max-w-xs">
                  Role (optional)
                  <input
                    type="text"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    placeholder="e.g. Class Monitor"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <button
                  type="button"
                  onClick={addStudent}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
                >
                  Add to roster
                </button>
              </div>
              ) : null}
            </section>
          </div>
        )}

        {tab === "schedule" && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-md">
            <h2 className="text-base font-semibold text-slate-900">Weekly schedule</h2>
            {!canSchedule ? (
              <p className="mt-2 text-sm text-slate-600">
                Schedule is view-only for class mentors. Teachers and admins can edit blocks.
              </p>
            ) : (
            <p className="mt-2 text-sm text-slate-600">
              Edit your class blocks below. After you install the PWA, cached pages work offline.
            </p>
            )}
            <button
              type="button"
              onClick={addScheduleRow}
              disabled={!canSchedule}
              className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add class block
            </button>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="pb-2 pr-2">Day</th>
                    <th className="pb-2 pr-2">Start</th>
                    <th className="pb-2 pr-2">End</th>
                    <th className="pb-2 pr-2">Subject</th>
                    <th className="pb-2 pr-2">Room</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {state.schedule.map((row) => (
                    <tr key={row.id} className="border-t border-slate-200">
                      <td className="py-2 pr-2 align-middle">
                        <select
                          value={row.dayOfWeek}
                          disabled={!canSchedule}
                          onChange={(e) => updateScheduleRow(row.id, { dayOfWeek: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900 disabled:bg-slate-100"
                        >
                          {DAYS.map((d, i) => (
                            <option key={d} value={i}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="time"
                          value={row.start}
                          readOnly={!canSchedule}
                          onChange={(e) => updateScheduleRow(row.id, { start: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900 read-only:bg-slate-50"
                        />
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="time"
                          value={row.end}
                          readOnly={!canSchedule}
                          onChange={(e) => updateScheduleRow(row.id, { end: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900 read-only:bg-slate-50"
                        />
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="text"
                          value={row.subject}
                          readOnly={!canSchedule}
                          onChange={(e) => updateScheduleRow(row.id, { subject: e.target.value })}
                          placeholder="Subject"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900 read-only:bg-slate-50"
                        />
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="text"
                          value={row.room}
                          readOnly={!canSchedule}
                          onChange={(e) => updateScheduleRow(row.id, { room: e.target.value })}
                          placeholder="Room"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-900 read-only:bg-slate-50"
                        />
                      </td>
                      <td className="py-2 align-middle">
                        <button
                          type="button"
                          onClick={() => deleteScheduleRow(row.id)}
                          disabled={!canSchedule}
                          className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800 hover:bg-red-100 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "rankings" && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-md">
            <h2 className="text-base font-semibold text-slate-900">Attendance rankings</h2>
            <p className="mt-2 text-sm text-slate-600">
              Students are ranked by a simple score over the dates you pick: each{" "}
              <span className="font-medium text-slate-800">present</span> day counts as 2 points, each{" "}
              <span className="font-medium text-slate-800">late</span> day as 1. Only days with an explicit mark
              for that student in this range are included.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1 text-xs text-slate-600">
                From
                <input
                  type="date"
                  value={rankingsRange.from}
                  onChange={(e) =>
                    setRankingsRange((prev) => ({ ...prev, from: e.target.value }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-600">
                To
                <input
                  type="date"
                  value={rankingsRange.to}
                  onChange={(e) =>
                    setRankingsRange((prev) => ({ ...prev, to: e.target.value }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <button
                type="button"
                onClick={() => setRankingsRange(defaultRankingsDateRange())}
                className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-200"
              >
                Last 30 days
              </button>
            </div>
            {state.students.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">Add students to the roster to see rankings.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="pb-2 pr-3">Rank</th>
                      <th className="pb-2 pr-3">Student</th>
                      <th className="pb-2 pr-3 text-right">Score</th>
                      <th className="pb-2 pr-3 text-right">Present</th>
                      <th className="pb-2 pr-3 text-right">Late</th>
                      <th className="pb-2 pr-3 text-right">Absent</th>
                      <th className="pb-2 text-right">Days marked</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceRankings.map((row) => (
                      <tr key={row.student.id} className="border-t border-slate-200">
                        <td className="py-2 pr-3 align-middle font-semibold text-slate-900">{row.rank}</td>
                        <td className="py-2 pr-3 align-middle">
                          <span className="font-medium text-slate-900">{row.student.name}</span>
                          {row.student.role.trim() ? (
                            <span className="text-slate-500"> · {row.student.role.trim()}</span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3 align-middle text-right tabular-nums text-slate-800">
                          {row.score}
                        </td>
                        <td className="py-2 pr-3 align-middle text-right tabular-nums text-emerald-800">
                          {row.present}
                        </td>
                        <td className="py-2 pr-3 align-middle text-right tabular-nums text-amber-800">
                          {row.late}
                        </td>
                        <td className="py-2 pr-3 align-middle text-right tabular-nums text-red-800">
                          {row.absent}
                        </td>
                        <td className="py-2 align-middle text-right tabular-nums text-slate-600">
                          {row.daysMarked}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === "seating" && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-md">
            <h2 className="text-base font-semibold text-slate-900">Seating chart</h2>
            {!canSeating ? (
              <p className="mt-2 text-sm text-slate-600">
                Seating is view-only for class mentors. Teachers and admins can change the layout and
                assignments.
              </p>
            ) : (
            <p className="mt-2 text-sm text-slate-600">
              Set rows and columns to match your room, then assign seats. Each student can only occupy one seat.
            </p>
            )}
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1 text-xs text-slate-600">
                Rows
                <input
                  type="number"
                  min={1}
                  max={16}
                  readOnly={!canSeating}
                  value={state.seating.rows}
                  onChange={(e) =>
                    setState((prev) => {
                      if (prev === null) return prev;
                      return {
                        ...prev,
                        seating: { ...prev.seating, rows: Number(e.target.value) || 1 },
                      };
                    })
                  }
                  className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 read-only:bg-slate-50"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-600">
                Columns
                <input
                  type="number"
                  min={1}
                  max={16}
                  readOnly={!canSeating}
                  value={state.seating.cols}
                  onChange={(e) =>
                    setState((prev) => {
                      if (prev === null) return prev;
                      return {
                        ...prev,
                        seating: { ...prev.seating, cols: Number(e.target.value) || 1 },
                      };
                    })
                  }
                  className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 read-only:bg-slate-50"
                />
              </label>
              <button
                type="button"
                onClick={applySeatGrid}
                disabled={!canSeating}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                Apply layout
              </button>
              <button
                type="button"
                onClick={clearSeatAssignments}
                disabled={!canSeating}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                Clear assignments
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-500">Front of room ↑</p>
            <div
              className="mt-4 grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${state.seating.cols}, minmax(7rem, 1fr))`,
              }}
            >
              {Array.from({ length: state.seating.rows * state.seating.cols }, (_, i) => {
                const r = Math.floor(i / state.seating.cols);
                const c = i % state.seating.cols;
                const key = seatKey(r, c);
                const current = state.seating.assignments[key] ?? null;
                return (
                  <div
                    key={key}
                    className="flex min-h-[5.5rem] flex-col gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2"
                  >
                    <span className="text-[0.65rem] text-slate-500">
                      Row {r + 1} · Col {c + 1}
                    </span>
                    <select
                      aria-label={`Seat row ${r + 1} column ${c + 1}`}
                      value={current ?? ""}
                      disabled={!canSeating}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSeatAssignment(key, v === "" ? null : v);
                      }}
                      className="rounded-md border border-slate-300 bg-white px-1 py-1 text-xs text-slate-900"
                    >
                      <option value="">Empty</option>
                      {state.students.map((s) => {
                        const disabled = takenElsewhere(s.id, key) && current !== s.id;
                        return (
                          <option key={s.id} value={s.id} disabled={disabled}>
                            {seatOptionLabel(s)}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <ToastBanner message={toast} />
    </>
  );
}
