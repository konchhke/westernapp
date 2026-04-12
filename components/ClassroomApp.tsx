"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AttendanceStatus, ClassroomState, ScheduleRow, Student, StudentGender } from "@/lib/classroom-types";
import { DAYS, STUDENT_GENDER_LABELS } from "@/lib/classroom-types";
import { formatClassLabel } from "@/lib/classroom-display";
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
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-600 px-4 py-2 text-sm text-white shadow-lg"
      role="status"
    >
      {message}
    </div>
  );
}

export default function ClassroomApp() {
  /** null until client has read localStorage — avoids SSR/client mismatch on controlled fields */
  const [state, setState] = useState<ClassroomState | null>(null);
  const [tab, setTab] = useState<"attendance" | "schedule" | "seating">("attendance");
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
    setState(loadClassroomState());
  }, []);

  useEffect(() => {
    if (state === null) return;
    saveClassroomState(state);
  }, [state]);

  const attendanceMap = useMemo(() => {
    if (state === null) return {} as Record<string, AttendanceStatus>;
    if (!state.attendance[attendanceDate]) return {} as Record<string, AttendanceStatus>;
    return state.attendance[attendanceDate];
  }, [state, attendanceDate]);

  const classDisplayLabel = useMemo(() => {
    if (state === null) return "";
    return formatClassLabel(state.classGrade, state.classSectionLetter);
  }, [state]);

  const setAttendanceStatus = (studentId: string, status: AttendanceStatus) => {
    setState((prev) => {
      if (prev === null) return prev;
      const next = { ...prev, attendance: { ...prev.attendance } };
      if (!next.attendance[attendanceDate]) next.attendance[attendanceDate] = {};
      next.attendance[attendanceDate] = { ...next.attendance[attendanceDate], [studentId]: status };
      return next;
    });
  };

  const markAllPresent = () => {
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
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, role } : s)),
      };
    });
  };

  const removeStudent = (student: Student) => {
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
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        schedule: prev.schedule.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      };
    });
  };

  const addScheduleRow = () => {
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
    setState((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        schedule: prev.schedule.filter((r) => r.id !== id),
      };
    });
  };

  const applySeatGrid = () => {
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

  if (state === null) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-950 px-4 text-slate-400">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-slate-600 border-t-blue-500"
          aria-hidden
        />
        <p className="text-sm">Loading your class…</p>
      </div>
    );
  }

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`rounded-full border px-3 py-2 text-sm font-medium transition-colors ${
        tab === id
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-slate-600 bg-slate-800 text-slate-200 hover:border-slate-500"
      }`}
      aria-current={tab === id ? "page" : undefined}
    >
      {label}
    </button>
  );

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-700/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
              Classroom Companion
            </h1>
            <p className="text-xs text-slate-400">
              {classDisplayLabel ? (
                <>
                  <span className="font-medium text-slate-300">{classDisplayLabel}</span>
                  <span className="text-slate-500"> · </span>
                </>
              ) : null}
              {state.homeRoomTeacher.trim() ? (
                <>
                  <span className="text-slate-500">Homeroom: </span>
                  <span className="font-medium text-slate-300">{state.homeRoomTeacher.trim()}</span>
                  <span className="text-slate-500"> · </span>
                </>
              ) : null}
              Next.js PWA — data stays in this browser
            </p>
          </div>
          <nav className="flex flex-wrap gap-2" aria-label="Sections">
            {tabBtn("attendance", "Attendance")}
            {tabBtn("schedule", "Schedule")}
            {tabBtn("seating", "Seating")}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        {tab === "attendance" && (
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xl">
              <h2 className="text-base font-semibold text-white">Roll call</h2>
              <div className="mt-4 flex flex-wrap items-end gap-4">
                <label className="flex flex-col gap-1 text-xs text-slate-400">
                  Session date
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <button
                  type="button"
                  onClick={markAllPresent}
                  className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700"
                >
                  Mark all present
                </button>
              </div>
              {state.students.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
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
                        onClick={() => setAttendanceStatus(s.id, st)}
                        className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                          status === st
                            ? activeClass
                            : "border-slate-600 bg-slate-800 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {label}
                      </button>
                    );
                    return (
                      <li
                        key={s.id}
                        className="flex flex-col gap-3 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center"
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-white">{s.name}</span>
                            <span className="rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
                              {STUDENT_GENDER_LABELS[s.gender]}
                            </span>
                          </div>
                          {s.role.trim() ? (
                            <p className="text-sm text-slate-300">
                              <span className="text-slate-500">Role:</span> {s.role.trim()}
                            </p>
                          ) : null}
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-slate-300" htmlFor={`role-${s.id}`}>
                              Role (e.g. Class Monitor)
                            </label>
                            <input
                              id={`role-${s.id}`}
                              type="text"
                              value={s.role}
                              onChange={(e) => updateStudentRole(s.id, e.target.value)}
                              placeholder="e.g. Class Monitor"
                              className="w-full max-w-md rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-slate-300">Gender</span>
                            <select
                              value={s.gender}
                              onChange={(e) => updateStudentGender(s.id, e.target.value as StudentGender)}
                              className="w-full max-w-xs rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm sm:w-56"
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
                          {chip("present", "Present", "border-emerald-700 bg-emerald-900/40 text-emerald-200")}
                          {chip("late", "Late", "border-amber-700 bg-amber-900/40 text-amber-200")}
                          {chip("absent", "Absent", "border-red-700 bg-red-900/40 text-red-200")}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeStudent(s)}
                          className="rounded-lg border border-red-900/60 bg-red-950/40 px-2 py-1 text-xs text-red-200 hover:bg-red-900/50"
                        >
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xl">
              <h2 className="text-base font-semibold text-white">Class details</h2>
              <p className="mt-2 text-sm text-slate-400">
                Enter the grade and a section letter. They appear together in the header (e.g.{" "}
                <span className="text-slate-300">Class 5</span> + <span className="text-slate-300">D</span> →{" "}
                <span className="font-medium text-slate-200">Class 5D</span>).
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-4">
                <label className="flex min-w-[10rem] max-w-xs flex-1 flex-col gap-1 text-xs text-slate-400">
                  Class grade
                  <input
                    type="text"
                    value={state.classGrade}
                    onChange={(e) =>
                      setState((prev) => {
                        if (prev === null) return prev;
                        return { ...prev, classGrade: e.target.value };
                      })
                    }
                    placeholder='e.g. "Class 5"'
                    className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="flex w-20 flex-col gap-1 text-xs text-slate-400">
                  Section letter
                  <input
                    type="text"
                    inputMode="text"
                    maxLength={1}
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
                    className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-center text-sm uppercase text-white"
                  />
                </label>
              </div>
              {classDisplayLabel ? (
                <p className="mt-3 text-xs text-slate-500">
                  Shown as: <span className="font-medium text-slate-300">{classDisplayLabel}</span>
                </p>
              ) : null}
              <label className="mt-5 flex max-w-md flex-col gap-1 text-xs text-slate-400">
                Homeroom teacher
                <input
                  type="text"
                  value={state.homeRoomTeacher}
                  onChange={(e) =>
                    setState((prev) => {
                      if (prev === null) return prev;
                      return { ...prev, homeRoomTeacher: e.target.value };
                    })
                  }
                  placeholder="e.g. Ms. Chen"
                  autoComplete="name"
                  className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </label>
            </section>

            <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xl">
              <h2 className="text-base font-semibold text-white">Roster</h2>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="min-w-[12rem] flex-1 flex flex-col gap-1 text-xs text-slate-400">
                  New student name
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Jordan Lee"
                    autoComplete="name"
                    className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="flex min-w-[10rem] flex-col gap-1 text-xs text-slate-400">
                  Gender
                  <select
                    value={newGender}
                    onChange={(e) => setNewGender(e.target.value as StudentGender)}
                    className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                  >
                    {(Object.keys(STUDENT_GENDER_LABELS) as StudentGender[]).map((g) => (
                      <option key={g} value={g}>
                        {STUDENT_GENDER_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-[10rem] flex-1 flex flex-col gap-1 text-xs text-slate-400 sm:max-w-xs">
                  Role (optional)
                  <input
                    type="text"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    placeholder="e.g. Class Monitor"
                    className="rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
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
            </section>
          </div>
        )}

        {tab === "schedule" && (
          <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xl">
            <h2 className="text-base font-semibold text-white">Weekly schedule</h2>
            <p className="mt-2 text-sm text-slate-400">
              Edit your class blocks below. After you install the PWA, cached pages work offline.
            </p>
            <button
              type="button"
              onClick={addScheduleRow}
              className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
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
                    <tr key={row.id} className="border-t border-slate-700">
                      <td className="py-2 pr-2 align-middle">
                        <select
                          value={row.dayOfWeek}
                          onChange={(e) => updateScheduleRow(row.id, { dayOfWeek: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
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
                          onChange={(e) => updateScheduleRow(row.id, { start: e.target.value })}
                          className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
                        />
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="time"
                          value={row.end}
                          onChange={(e) => updateScheduleRow(row.id, { end: e.target.value })}
                          className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
                        />
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="text"
                          value={row.subject}
                          onChange={(e) => updateScheduleRow(row.id, { subject: e.target.value })}
                          placeholder="Subject"
                          className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
                        />
                      </td>
                      <td className="py-2 pr-2 align-middle">
                        <input
                          type="text"
                          value={row.room}
                          onChange={(e) => updateScheduleRow(row.id, { room: e.target.value })}
                          placeholder="Room"
                          className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-white"
                        />
                      </td>
                      <td className="py-2 align-middle">
                        <button
                          type="button"
                          onClick={() => deleteScheduleRow(row.id)}
                          className="rounded-lg border border-red-900/60 bg-red-950/40 px-2 py-1 text-xs text-red-200 hover:bg-red-900/50"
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

        {tab === "seating" && (
          <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xl">
            <h2 className="text-base font-semibold text-white">Seating chart</h2>
            <p className="mt-2 text-sm text-slate-400">
              Set rows and columns to match your room, then assign seats. Each student can only occupy one seat.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Rows
                <input
                  type="number"
                  min={1}
                  max={16}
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
                  className="w-24 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Columns
                <input
                  type="number"
                  min={1}
                  max={16}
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
                  className="w-24 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </label>
              <button
                type="button"
                onClick={applySeatGrid}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
              >
                Apply layout
              </button>
              <button
                type="button"
                onClick={clearSeatAssignments}
                className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm text-white hover:bg-slate-700"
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
                    className="flex min-h-[5.5rem] flex-col gap-1 rounded-lg border border-dashed border-slate-600 bg-slate-950/60 p-2"
                  >
                    <span className="text-[0.65rem] text-slate-500">
                      Row {r + 1} · Col {c + 1}
                    </span>
                    <select
                      aria-label={`Seat row ${r + 1} column ${c + 1}`}
                      value={current ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSeatAssignment(key, v === "" ? null : v);
                      }}
                      className="rounded-md border border-slate-600 bg-slate-900 px-1 py-1 text-xs text-white"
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
