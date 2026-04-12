const STORAGE_KEY = "classroom-pwa-state";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** @typedef {{ id: string; name: string }} Student */
/** @typedef {{ id: string; dayOfWeek: number; start: string; end: string; subject: string; room: string }} ScheduleRow */
/** @typedef {{ rows: number; cols: number; assignments: Record<string, string | null> }} Seating */

/**
 * @returns {{
 *   students: Student[];
 *   attendance: Record<string, Record<string, string>>;
 *   schedule: ScheduleRow[];
 *   seating: Seating;
 * }}
 */
function defaultState() {
  return {
    students: [],
    attendance: {},
    schedule: [],
    seating: { rows: 4, cols: 6, assignments: {} },
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState();
    return {
      students: Array.isArray(parsed.students) ? parsed.students : base.students,
      attendance: parsed.attendance && typeof parsed.attendance === "object" ? parsed.attendance : {},
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : [],
      seating:
        parsed.seating && typeof parsed.seating === "object"
          ? {
              rows: Math.min(16, Math.max(1, Number(parsed.seating.rows) || base.seating.rows)),
              cols: Math.min(16, Math.max(1, Number(parsed.seating.cols) || base.seating.cols)),
              assignments:
                parsed.seating.assignments && typeof parsed.seating.assignments === "object"
                  ? parsed.seating.assignments
                  : {},
            }
          : base.seating,
    };
  } catch {
    return defaultState();
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  return crypto.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function $(sel, root = document) {
  return root.querySelector(sel);
}

function toast(message) {
  const area = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  area.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.3s";
    setTimeout(() => el.remove(), 350);
  }, 2200);
}

function setPanel(name) {
  const panels = {
    attendance: $("#panel-attendance"),
    schedule: $("#panel-schedule"),
    seating: $("#panel-seating"),
  };
  document.querySelectorAll(".nav button").forEach((btn) => {
    const active = btn.dataset.nav === name;
    btn.setAttribute("aria-current", active ? "page" : "false");
  });
  Object.entries(panels).forEach(([key, el]) => {
    const on = key === name;
    el.classList.toggle("is-active", on);
    el.hidden = !on;
  });
}

function studentById(id) {
  return state.students.find((s) => s.id === id);
}

function attendanceForDate(dateStr) {
  if (!state.attendance[dateStr]) state.attendance[dateStr] = {};
  return state.attendance[dateStr];
}

function renderAttendance() {
  const dateInput = /** @type {HTMLInputElement} */ ($("#attendance-date"));
  const list = $("#attendance-list");
  const empty = $("#attendance-empty");
  if (!dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }
  const dateStr = dateInput.value;
  const map = attendanceForDate(dateStr);

  list.innerHTML = "";
  empty.hidden = state.students.length > 0;

  state.students.forEach((s) => {
    const status = map[s.id] || "present";
    const li = document.createElement("li");
    li.className = "student-row";
    li.innerHTML = `
      <strong>${escapeHtml(s.name)}</strong>
      <div class="status-group" role="group" aria-label="Attendance for ${escapeHtml(s.name)}">
        <button type="button" data-status="present">Present</button>
        <button type="button" data-status="late">Late</button>
        <button type="button" data-status="absent">Absent</button>
      </div>
      <button type="button" class="btn btn--ghost btn--danger" data-action="remove-student">Remove</button>
    `;
    li.dataset.studentId = s.id;

    li.querySelectorAll(".status-group button").forEach((btn) => {
      const b = /** @type {HTMLButtonElement} */ (btn);
      if (b.dataset.status === status) b.classList.add("is-on");
      b.addEventListener("click", () => {
        map[s.id] = /** @type {"present"|"late"|"absent"} */ (b.dataset.status);
        saveState();
        renderAttendance();
      });
    });

    li.querySelector("[data-action='remove-student']")?.addEventListener("click", () => {
      if (!confirm(`Remove ${s.name} from the roster?`)) return;
      state.students = state.students.filter((x) => x.id !== s.id);
      Object.keys(state.attendance).forEach((d) => {
        delete state.attendance[d][s.id];
      });
      const { assignments } = state.seating;
      Object.keys(assignments).forEach((key) => {
        if (assignments[key] === s.id) assignments[key] = null;
      });
      saveState();
      renderAttendance();
      renderSeating();
      toast("Student removed");
    });

    list.appendChild(li);
  });
}

function escapeHtml(str) {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderSchedule() {
  const tbody = $("#schedule-body");
  tbody.innerHTML = "";

  const ensureRows = () => {
    if (state.schedule.length === 0) {
      state.schedule.push({
        id: uid(),
        dayOfWeek: 1,
        start: "09:00",
        end: "10:00",
        subject: "",
        room: "",
      });
      saveState();
    }
  };
  ensureRows();

  state.schedule.forEach((row, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>
        <select data-field="dayOfWeek" aria-label="Day for row ${index + 1}">
          ${DAYS.map(
            (d, i) =>
              `<option value="${i}" ${row.dayOfWeek === i ? "selected" : ""}>${d}</option>`
          ).join("")}
        </select>
      </td>
      <td><input type="time" data-field="start" value="${row.start}" /></td>
      <td><input type="time" data-field="end" value="${row.end}" /></td>
      <td><input type="text" data-field="subject" value="${escapeHtml(row.subject)}" placeholder="Subject" /></td>
      <td><input type="text" data-field="room" value="${escapeHtml(row.room)}" placeholder="Room" /></td>
      <td><button type="button" class="btn btn--ghost btn--danger" data-action="delete-schedule">Delete</button></td>
    `;

    const syncFromRow = () => {
      const r = state.schedule.find((x) => x.id === row.id);
      if (!r) return;
      const daySel = /** @type {HTMLSelectElement} */ (tr.querySelector('[data-field="dayOfWeek"]'));
      const start = /** @type {HTMLInputElement} */ (tr.querySelector('[data-field="start"]'));
      const end = /** @type {HTMLInputElement} */ (tr.querySelector('[data-field="end"]'));
      const subject = /** @type {HTMLInputElement} */ (tr.querySelector('[data-field="subject"]'));
      const room = /** @type {HTMLInputElement} */ (tr.querySelector('[data-field="room"]'));
      r.dayOfWeek = Number(daySel.value);
      r.start = start.value;
      r.end = end.value;
      r.subject = subject.value.trim();
      r.room = room.value.trim();
      saveState();
    };

    tr.querySelectorAll("select, input").forEach((el) => {
      el.addEventListener("change", syncFromRow);
      el.addEventListener("blur", syncFromRow);
    });

    tr.querySelector("[data-action='delete-schedule']")?.addEventListener("click", () => {
      state.schedule = state.schedule.filter((x) => x.id !== row.id);
      saveState();
      renderSchedule();
    });

    tbody.appendChild(tr);
  });
}

function seatKey(r, c) {
  return `${r}-${c}`;
}

function renderSeating() {
  const grid = $("#seat-grid");
  const rowsInput = /** @type {HTMLInputElement} */ ($("#seat-rows"));
  const colsInput = /** @type {HTMLInputElement} */ ($("#seat-cols"));
  rowsInput.value = String(state.seating.rows);
  colsInput.value = String(state.seating.cols);

  const { rows, cols, assignments } = state.seating;
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(120px, 1fr))`;

  grid.innerHTML = "";

  /**
   * @param {string} studentId
   * @param {string} exceptKey
   */
  const takenElsewhere = (studentId, exceptKey) =>
    Object.entries(assignments).some(([k, v]) => v === studentId && k !== exceptKey);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = seatKey(r, c);
      if (!(key in assignments)) assignments[key] = null;
      const cell = document.createElement("div");
      cell.className = "seat";
      cell.role = "listitem";
      cell.innerHTML = `<small>Row ${r + 1} · Col ${c + 1}</small>`;

      const select = document.createElement("select");
      select.setAttribute("aria-label", `Seat row ${r + 1} column ${c + 1}`);

      const optEmpty = document.createElement("option");
      optEmpty.value = "";
      optEmpty.textContent = "Empty";
      select.appendChild(optEmpty);

      const current = assignments[key];
      state.students.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.name;
        if (current === s.id) opt.selected = true;
        else if (takenElsewhere(s.id, key)) opt.disabled = true;
        select.appendChild(opt);
      });

      select.addEventListener("change", () => {
        const val = select.value || null;
        assignments[key] = val;
        saveState();
        renderSeating();
      });

      cell.appendChild(select);
      grid.appendChild(cell);
    }
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* ignore */
    });
  });
}

function wireNav() {
  document.querySelectorAll(".nav button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = /** @type {HTMLButtonElement} */ (btn).dataset.nav;
      if (!name) return;
      setPanel(name);
    });
  });
}

function wireAttendance() {
  const dateInput = /** @type {HTMLInputElement} */ ($("#attendance-date"));
  dateInput.addEventListener("change", () => renderAttendance());

  $("#attendance-mark-all-present")?.addEventListener("click", () => {
    const dateStr = dateInput.value;
    const map = attendanceForDate(dateStr);
    state.students.forEach((s) => {
      map[s.id] = "present";
    });
    saveState();
    renderAttendance();
    toast("Everyone marked present");
  });

  $("#add-student")?.addEventListener("click", () => {
    const input = /** @type {HTMLInputElement} */ ($("#new-student-name"));
    const name = input.value.trim();
    if (!name) {
      toast("Enter a name first");
      return;
    }
    state.students.push({ id: uid(), name });
    input.value = "";
    saveState();
    renderAttendance();
    renderSeating();
    toast("Student added");
  });
}

function wireSchedule() {
  $("#schedule-add-row")?.addEventListener("click", () => {
    state.schedule.push({
      id: uid(),
      dayOfWeek: 1,
      start: "09:00",
      end: "10:00",
      subject: "",
      room: "",
    });
    saveState();
    renderSchedule();
  });
}

function wireSeating() {
  $("#seat-apply-grid")?.addEventListener("click", () => {
    const rows = Math.min(16, Math.max(1, Number(/** @type {HTMLInputElement} */ ($("#seat-rows")).value) || 1));
    const cols = Math.min(16, Math.max(1, Number(/** @type {HTMLInputElement} */ ($("#seat-cols")).value) || 1));
    const next = /** @type {Record<string, string | null>} */ ({});
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = seatKey(r, c);
        next[k] = state.seating.assignments[k] ?? null;
      }
    }
    state.seating.rows = rows;
    state.seating.cols = cols;
    state.seating.assignments = next;
    saveState();
    renderSeating();
    toast("Layout updated");
  });

  $("#seat-clear-assignments")?.addEventListener("click", () => {
    if (!confirm("Clear all seat assignments?")) return;
    Object.keys(state.seating.assignments).forEach((k) => {
      state.seating.assignments[k] = null;
    });
    saveState();
    renderSeating();
    toast("Seats cleared");
  });
}

function init() {
  registerServiceWorker();
  wireNav();
  wireAttendance();
  wireSchedule();
  wireSeating();

  const dateInput = /** @type {HTMLInputElement} */ ($("#attendance-date"));
  if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);

  renderAttendance();
  renderSchedule();
  renderSeating();
}

init();
