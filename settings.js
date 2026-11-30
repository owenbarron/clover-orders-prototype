// Campus Settings for Holy Cross, copied from admin CorporateClients/Edit.tsx (tabs in the same order).
// Every tab is read-only except the new Events tab (North Star, CCC-3347).
import { esc, message, $, $$ } from "./kit/shell.js";
import { EVENTS, CLIENT, FEE, WINDOW_HOURS } from "./data.js";

const fmtDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const SEMESTERS = [["Fall 2026", "2026-08-26", "2026-12-18"], ["Spring 2027", "2027-01-20", "2027-05-14"]];
const BREAKS = [["Thanksgiving break", "2026-11-25", "2026-11-29"], ["Winter break", "2026-12-19", "2027-01-19"]];
const TEAM = [["J. Alvarez", "jalvarez@example.edu", "Client admin · can refund"], ["P. Lin", "plin@example.edu", "Client staff"]];
const DEVICES = [
  ["Clover Flex C406UQ21140387", "Luth North stand", "Clover checkout", "Active", "Nov 20, 2026", "Nov 30, 2026 3:42 PM"],
  ["Clover Flex C406UQ21140512", "Luth South stand", "Clover checkout", "Active", "Nov 20, 2026", "Nov 30, 2026 3:20 PM"],
  ["Clover Flex C406UQ23310966", "Clover Flex C406UQ23310966", "Clover checkout", "Active", "Nov 30, 2026", "Nov 30, 2026 3:50 PM"],
];

const table = (cols, rows) => `<div class="ant-table-wrapper"><table class="ant-table middle">
  <thead><tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
  <tbody>${rows.length ? rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")
    : `<tr><td colspan="${cols.length}"><div class="ant-empty">No data</div></td></tr>`}</tbody></table></div>`;

const TABS = {
  General: () => `<dl class="ant-descriptions settings-desc">
      <dt>Name</dt><dd>${CLIENT}</dd>
      <dt>Short Name</dt><dd>Holy Cross</dd>
      <dt>Status</dt><dd><span class="ant-tag ant-tag-success">Active</span></dd>
      <dt>Locked</dt><dd>No</dd>
      <dt>Enable Missing Container Detection</dt><dd>Off</dd>
      <dt>Accountless checkout</dt><dd>Clover · return window ${WINDOW_HOURS} hours · lost cup fee $${FEE.toFixed(2)}</dd>
      <dt>Campus Card Provider</dt><dd class="muted">—</dd>
      <dt>TV dashboard URL</dt><dd class="muted">—</dd>
      <dt>Account Executive</dt><dd class="muted">—</dd>
    </dl>`,
  Memberships: () => table(["Name", "Containers", "Return window", "Late fee"], []),
  Team: () => table(["Name", "Email", "Role"], TEAM.map(([n, e, r]) => [esc(n), esc(e), esc(r)])),
  Extensions: () => table(["User", "Container", "Extended until", "Reason"], []),
  "Station Devices": () => table(["Tablet", "Location", "Role / Mode", "Status", "Created At", "Last Active At"],
    DEVICES.map(([t, l, m, s, c, a]) => [esc(t), esc(l), esc(m), `<span class="ant-tag ant-tag-success">${s}</span>`, c, a])),
  "Custom Reports": () => table(["Report", "Schedule", "Recipients"], []),
  Calendar: () => `
    <h3 class="ant-typography settings-h">Return Reminders</h3>
    <div class="ant-space settings-row"><button class="ant-switch" disabled aria-label="Enable return reminders"></button>
      <span>Send the reminders automatically</span><button class="ant-btn" disabled>Send reminders now</button></div>
    <h4 class="ant-typography settings-h">Semesters</h4>
    ${table(["Name", "Start", "End"], SEMESTERS.map(([n, s, e]) => [n, fmtDate(s), fmtDate(e)]))}
    <h4 class="ant-typography settings-h">Breaks</h4>
    ${table(["Name", "Start", "End"], BREAKS.map(([n, s, e]) => [n, fmtDate(s), fmtDate(e)]))}`,
};

// Events tab: editable rows like the Calendar tab's Semesters list (Form.List: Name, Date, Start time, Remove).
let rows = null;
function eventsTab() {
  rows ||= [...EVENTS].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map((e) => ({ ...e }));
  return `<h3 class="ant-typography settings-h">Events</h3>
    <div class="event-rows">${rows.map((r, i) => `<div class="event-row" data-i="${i}">
      <div class="ant-form-item"><label class="ant-form-item-label">Name</label>
        <input class="ant-input ev-name" value="${esc(r.name)}" maxlength="255" style="width:340px"></div>
      <div class="ant-form-item"><label class="ant-form-item-label">Date</label>
        <input class="ant-input ev-date" type="date" value="${r.date}" style="width:150px"></div>
      <div class="ant-form-item"><label class="ant-form-item-label">Start time</label>
        <input class="ant-input ev-start" type="time" value="${r.start}" style="width:120px"></div>
      <div class="ant-form-item"><label class="ant-form-item-label">&nbsp;</label>
        <button class="ant-btn ev-remove">Remove</button></div>
    </div>`).join("")}</div>
    <button class="ant-btn" id="ev-add">Add event</button>
    <div class="settings-save"><button class="ant-btn ant-btn-primary" id="ev-save">Save</button></div>`;
}
function readRows(root) {
  $$(".event-row", root).forEach((el) => {
    const r = rows[Number(el.dataset.i)];
    r.name = $(".ev-name", el).value; r.date = $(".ev-date", el).value; r.start = $(".ev-start", el).value;
  });
}
function wireEvents(root, redraw) {
  $$(".ev-remove", root).forEach((b) => b.addEventListener("click", () => {
    readRows(root); rows.splice(Number(b.closest(".event-row").dataset.i), 1); redraw();
  }));
  $("#ev-add", root).addEventListener("click", () => {
    readRows(root); rows.push({ id: "n" + Date.now(), name: "", date: "", start: "" }); redraw();
    $$(".ev-name", root).at(-1)?.focus();
  });
  $("#ev-save", root).addEventListener("click", () => {
    readRows(root);
    const bad = rows.findIndex((r) => !r.name.trim() || !r.date);
    if (bad >= 0) { $$(".event-row", root)[bad].querySelector(".ev-name")?.focus(); return message("Each event needs a name and a date"); }
    EVENTS.splice(0, EVENTS.length, ...rows.map((r, i) => ({ id: r.id || "e" + i, name: r.name.trim(), date: r.date, start: r.start || "00:00" })));
    rows = null; redraw(); message("Saved");
  });
}

let active = "General";
export function renderSettings(page, { scope, usefullAdmin, tab }) {
  const names = Object.keys(TABS).filter((t) => t !== "Custom Reports" || usefullAdmin);
  if (scope === "North Star") names.push("Events");
  if (tab) active = tab;
  if (!names.includes(active)) active = "General";
  const draw = () => {
    page.innerHTML = `<h4 class="ant-typography settings-title">${CLIENT}</h4>
      <div class="ant-tabs-nav settings-tabs">${names.map((n) => `<button class="ant-tabs-tab ${n === active ? "ant-tabs-tab-active" : ""}" data-tab="${n}">${n}${
        n === "Events" ? ' <span class="ant-tag ant-tag-warning">New</span>' : ""}</button>`).join("")}</div>
      <div class="settings-body">${active === "Events" ? eventsTab() : TABS[active]()}</div>`;
    $$("[data-tab]", page).forEach((b) => b.addEventListener("click", () => { active = b.dataset.tab; draw(); }));
    if (active === "Events") wireEvents(page, draw);
  };
  draw();
}
