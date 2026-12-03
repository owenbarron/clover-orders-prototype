import { renderShell, openDrawer, message, esc, $, $$, NAV, CAMPUS_ADMIN_NAV } from "./kit/shell.js";
import { ORDERS, NOW, FEE, WINDOW_HOURS, CLIENT, EVENTS } from "./data.js";
import { renderSettings } from "./settings.js";
import { renderReport } from "./report.js";
import { renderDashboard, unmountDashboard } from "./dashboard.js";

let scope = "MVP";
let view = ["home", "orders", "campus-settings", "reports"].includes(new URLSearchParams(location.search).get("view"))
  ? new URLSearchParams(location.search).get("view") : "orders"; // "home" | "orders" | "campus-settings" | "reports"
let settingsTab = null;

// ---------- Who is looking (prototype control) ----------
const ROLES = {
  "usefull-admin": { label: "USEFULL · Administrator", usefull: true, refund: "yes", avatar: "SK", who: "Sam K. (USEFULL)" },
  "usefull-team": { label: "USEFULL · Team member", usefull: true, refund: "admins-only", avatar: "TR" },
  "hc-refunds": { label: "Holy Cross · Can refund", usefull: false, refund: "yes", avatar: "JA", who: "J. Alvarez (Holy Cross)" },
  "hc-view": { label: "Holy Cross · View only", usefull: false, refund: "no", avatar: "PL" },
};
const params = new URLSearchParams(location.search);
let roleKey = params.get("as") in ROLES ? params.get("as") : (localStorage.getItem("orders:as") || "usefull-admin");
if (!(roleKey in ROLES)) roleKey = "usefull-admin";
const role = () => ROLES[roleKey];

const RECEIPT_ICON = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">
  <path d="M3.5 1.5h9v13l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1z"/><path d="M5.5 5h5M5.5 7.5h5M5.5 10h3" stroke-linecap="round"/></svg>`;

// ---------- Derived state ----------
const money = (v) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toFixed(2);
const at = (iso) => new Date(iso);
const nowMs = at(NOW).getTime();
const windowEnd = (o) => new Date(at(o.soldAt).getTime() + WINDOW_HOURS * 3600e3).toISOString();
const fmt = (iso, withDay = true) => at(iso).toLocaleString("en-US", {
  ...(withDay ? { weekday: "short", month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" });
const fmtDay = (iso) => at(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

const isOpen = (o) => o.capture.state === "pending";
const feeCups = (o) => o.cups.filter((c) => c.feeCharged);
const feesCharged = (o) => (o.capture.state === "captured" ? feeCups(o).length * FEE : 0);
const refunded = (o) => o.refunds.reduce((s, r) => s + r.amount, 0);
const refundable = (o) => feeCups(o).filter((c) => !c.refunded && o.capture.state === "captured");
const captured = (o) => o.capture.state === "captured" ? o.authorized + feesCharged(o)
  : o.capture.state === "increment_failed" ? o.authorized : 0;
const lateCups = (o) => o.cups.filter((c) => c.feeCharged && c.returnedAt && !c.refunded);
const backCount = (o) => o.cups.filter((c) => c.returnedAt).length;

const STATUS = {
  open: { label: "Open", tag: "ant-tag-processing" },
  returned: { label: "All returned", tag: "ant-tag-success" },
  fee: { label: "Cup purchased", tag: "" },
  partly: { label: "Partly refunded", tag: "ant-tag-purple" },
  refunded: { label: "Refunded", tag: "ant-tag-purple" },
  failed: { label: "Charge failed", tag: "ant-tag-error" },
};
function status(o) {
  const s = o.capture.state;
  if (s === "pending") return "open";
  if (s === "increment_failed" || s === "capture_failed") return "failed";
  const fees = feesCharged(o), ref = refunded(o);
  if (!fees) return "returned";
  if (ref >= fees) return "refunded";
  return ref ? "partly" : "fee";
}
const tag = (key) => `<span class="ant-tag ${STATUS[key].tag}">${STATUS[key].label}</span>`;

function cupStatus(o, c) {
  if (c.refunded) return '<span class="ant-tag ant-tag-purple">Purchase refunded</span>';
  if (c.feeCharged && c.returnedAt) return '<span class="ant-tag ant-tag-warning">Returned after purchase</span>';
  if (c.returnedAt) return '<span class="ant-tag ant-tag-success">Returned</span>';
  if (c.waived) return '<span class="ant-tag">Purchase canceled</span>';
  if (isOpen(o)) return '<span class="ant-tag ant-tag-processing">Out</span>';
  if (c.feeCharged && o.capture.state !== "captured") return '<span class="ant-tag ant-tag-error">Not returned, purchase not collected</span>';
  return '<span class="ant-tag">Not returned, purchased</span>';
}

// ---------- Events (North Star): matched by date, never stored on the order ----------
const dayKey = (iso) => at(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
function eventFor(o) {
  const day = EVENTS.filter((e) => e.date === dayKey(o.soldAt)).sort((a, b) => a.start.localeCompare(b.start));
  if (!day.length) return null;
  const hm = at(o.soldAt).toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" });
  return [...day].reverse().find((e) => e.start <= hm) || day[0];
}
const eventLabel = (e) => (e ? e.name : "No event");
// Name and date are separate fields; pickers show them joined, newest first.
const eventShortDate = (e) => new Date(`${e.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const eventOption = (e) => `${e.name} · ${eventShortDate(e)}`;
const eventsNewestFirst = () => [...EVENTS].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
const eventDate = (e) => new Date(`${e.date}T${e.start}:00-05:00`).toLocaleString("en-US",
  { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// ---------- Filters ----------
const F = { q: "", status: "", device: "", event: "", range: "7", late: false };
function filtered() {
  const q = F.q.trim().toUpperCase();
  return ORDERS.filter((o) => {
    if (q && !o.id.includes(q) && !o.cups.some((c) => c.id.toUpperCase().includes(q))) return false;
    if (F.status && status(o) !== F.status) return false;
    if (F.device && o.device !== F.device) return false;
    if (scope === "North Star" && F.event && (eventFor(o)?.id || "none") !== F.event) return false;
    if (F.late && !lateCups(o).length) return false;
    const days = F.range === "all" ? Infinity : Number(F.range);
    const startOfToday = new Date(NOW); startOfToday.setHours(0, 0, 0, 0);
    if (at(o.soldAt) < new Date(startOfToday.getTime() - (days - 1) * 864e5)) return false;
    return true;
  }).sort((a, b) => at(b.soldAt) - at(a.soldAt));
}

// ---------- Page ----------
const page = renderShell({
  active: view,
  nav: role().usefull ? NAV : CAMPUS_ADMIN_NAV,
  addNav: [{ group: "Main", after: "assignments", key: "orders", label: "Orders", icon: RECEIPT_ICON, isNew: true }],
  avatar: role().avatar,
  scopes: ["MVP", "North Star"],
  storageKey: "orders",
  dataNote: "Simulated Holy Cross orders, cups and people. Clock fixed at Mon Nov 30, 4:10 PM.",
  protoControlsHtml: `<span>Viewing as</span><select class="ant-select" id="as" style="height:24px;padding:0 26px 0 8px;font-size:12px">
    ${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === roleKey ? "selected" : ""}>${r.label}</option>`).join("")}</select>`,
  onScope: (s) => { scope = s; if (scope !== "North Star") F.event = ""; draw(); },
  onNav: (key) => {
    if (key === "home" || key === "orders" || key === "campus-settings" || key === "reports") { view = key; setViewParam(key); settingsTab = null; draw(); }
    else message("Not part of this prototype");
  },
});
$("#as").addEventListener("change", (e) => {
  localStorage.setItem("orders:as", e.target.value);
  const u = new URL(location.href); u.searchParams.set("as", e.target.value); location.href = u.toString();
});

function summary(rows) {
  const cupsTotal = rows.reduce((s, o) => s + o.cups.length, 0);
  const back = rows.reduce((s, o) => s + backCount(o), 0);
  const fees = rows.reduce((s, o) => s + feesCharged(o), 0);
  const feeN = rows.reduce((s, o) => s + (o.capture.state === "captured" ? feeCups(o).length : 0), 0);
  const ref = rows.reduce((s, o) => s + refunded(o), 0);
  const refN = rows.reduce((s, o) => s + o.refunds.length, 0);
  const late = rows.reduce((s, o) => s + lateCups(o).length, 0);
  const open = rows.filter(isOpen).length;
  const failed = rows.filter((o) => status(o) === "failed").length;
  const stat = (title, value, sub) => `<div class="ant-card stat"><div class="ant-card-body">
    <div class="ant-statistic-title">${title}</div><div class="ant-statistic-content">${value}</div><div class="stat-sub">${sub}</div></div></div>`;
  return `<div class="stats">
    ${stat("Orders", rows.length, `${open} open now${failed ? ` · <a href="#" data-quick="failed">${failed} charge failed</a>` : ""}`)}
    ${stat("Cups returned", `${back} <span class="of">of ${cupsTotal}</span>`, cupsTotal ? `${Math.round((back / cupsTotal) * 100)}% return rate` : "—")}
    ${stat("Cup purchases", money(fees), `${feeN} cup${feeN === 1 ? "" : "s"} not returned in ${WINDOW_HOURS} h`)}
    ${stat("Cup purchases refunded", money(ref), `${refN} refund${refN === 1 ? "" : "s"}${late ? ` · <a href="#" data-quick="late">${late} cup${late === 1 ? "" : "s"} came back after purchase</a>` : ""}`)}
  </div>`;
}

function setViewParam(key) { const u = new URL(location.href); u.searchParams.set("view", key); history.replaceState(null, "", u); }
function openOrdersFor(eventName) {
  view = "orders"; setViewParam("orders"); selectNav("orders");
  const e = EVENTS.find((x) => x.name === eventName);
  if (e && scope === "North Star") { F.event = e.id; F.range = "all"; }
  draw();
  if (!e) message("Simulated season: this event has no orders in the Orders list");
  else if (scope !== "North Star") message("Switch Scope to North Star to filter Orders by event");
}

function draw() {
  if (view === "home") {
    renderDashboard(page, { onOpenOrders: openOrdersFor, showStadium: true });
    return;
  }
  unmountDashboard();
  if (view === "campus-settings") {
    renderSettings(page, { scope, usefullAdmin: roleKey === "usefull-admin", tab: settingsTab });
    settingsTab = null; return;
  }
  if (view === "reports") {
    if (!role().usefull) { page.innerHTML = '<div class="ant-empty">Only USEFULL staff see this report.</div>'; return; }
    renderReport(page); return;
  }
  drawOrders();
}
function selectNav(key) {
  $$(".sidebar .ant-menu-item-selected").forEach((x) => x.classList.remove("ant-menu-item-selected"));
  document.querySelector(`.sidebar [data-nav="${key}"]`)?.classList.add("ant-menu-item-selected");
}

function drawOrders() {
  const rows = filtered();
  const devices = [...new Set(ORDERS.map((o) => o.device))];
  const ns = scope === "North Star";
  page.innerHTML = `
    <div class="page-header">
      <div><h2 class="ant-typography">Orders</h2>
</div>
      <div class="ant-space"><button class="ant-btn" id="export">Export CSV</button></div>
    </div>
    ${summary(rows)}
    <div class="filters ant-space">
      <span class="ant-input-affix search"><span class="muted">⌕</span><input id="q" placeholder="Order ID or cup name" value="${esc(F.q)}"></span>
      <select class="ant-select" id="f-status"><option value="">All statuses</option>
        ${Object.entries(STATUS).map(([k, s]) => `<option value="${k}" ${F.status === k ? "selected" : ""}>${s.label}</option>`).join("")}</select>
      ${ns ? `<select class="ant-select" id="f-event"><option value="">All events</option>
        ${eventsNewestFirst().map((e) => `<option value="${e.id}" ${F.event === e.id ? "selected" : ""}>${esc(eventOption(e))}</option>`).join("")}
        <option value="none" ${F.event === "none" ? "selected" : ""}>No event</option></select>` : ""}
      <select class="ant-select" id="f-device"><option value="">All devices</option>
        ${devices.map((s) => `<option ${F.device === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <select class="ant-select" id="f-range">
        ${[["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["all", "All time"]].map(([v, l]) =>
          `<option value="${v}" ${F.range === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <label class="ant-checkbox-wrapper"><input type="checkbox" id="f-late" ${F.late ? "checked" : ""}>Returned after purchase only</label>
      ${F.q || F.status || F.device || F.event || F.late ? '<button class="ant-btn ant-btn-link" id="clear">Clear filters</button>' : ""}
    </div>
    <div class="ant-table-wrapper"><table class="ant-table middle">
      <thead><tr><th>Order ID</th><th>Sold</th><th>Device</th><th>Cups returned</th><th>Status</th>
        <th class="num">Authorized</th><th class="num">Captured</th><th class="num">Cup purchases</th><th class="num">Refunded</th></tr></thead>
      <tbody>${rows.length ? (ns ? grouped(rows) : rows.map(row).join("")) : `<tr><td colspan="9"><div class="ant-empty">No orders match these filters.</div></td></tr>`}</tbody>
    </table></div>
    ${ns ? `<div class="scope-note ns-note">North Star · <a href="#" id="edit-events">Edit events</a></div>` : ""}
    <div class="ant-pagination">${rows.length ? `1–${rows.length} of ${rows.length}` : ""}</div>`;

  $("#q").addEventListener("input", (e) => { F.q = e.target.value; redrawKeepFocus("#q"); });
  $("#f-status").addEventListener("change", (e) => { F.status = e.target.value; draw(); });
  $("#f-device").addEventListener("change", (e) => { F.device = e.target.value; draw(); });
  $("#f-event")?.addEventListener("change", (e) => { F.event = e.target.value; F.range = "all"; draw(); });
  $("#edit-events")?.addEventListener("click", (e) => { e.preventDefault(); view = "campus-settings"; settingsTab = "Events"; selectNav("campus-settings"); draw(); });
  $("#f-range").addEventListener("change", (e) => { F.range = e.target.value; draw(); });
  $("#f-late").addEventListener("change", (e) => { F.late = e.target.checked; draw(); });
  $("#clear")?.addEventListener("click", () => { Object.assign(F, { q: "", status: "", device: "", event: "", late: false }); draw(); });
  $("#export").addEventListener("click", () => message(`Exported ${rows.length} orders (prototype)`));
  $$("[data-quick]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    if (a.dataset.quick === "late") F.late = true; else F.status = "failed";
    F.range = "all"; draw();
  }));
  $$("tr.clickable").forEach((tr) => tr.addEventListener("click", () => openOrder(tr.dataset.id)));
}
function redrawKeepFocus(sel) {
  const el = $(sel), pos = el.selectionStart; draw(); const n = $(sel); n.focus(); n.setSelectionRange(pos, pos);
}

function grouped(rows) {
  const groups = new Map();
  for (const o of rows) {
    const e = eventFor(o), k = e?.id || "none";
    if (!groups.has(k)) groups.set(k, { e, rows: [] });
    groups.get(k).rows.push(o);
  }
  return [...groups.values()].map(({ e, rows: rs }) => {
    const cups = rs.reduce((s, o) => s + o.cups.length, 0), back = rs.reduce((s, o) => s + backCount(o), 0);
    const fees = rs.reduce((s, o) => s + feesCharged(o), 0), ref = rs.reduce((s, o) => s + refunded(o), 0);
    return `<tr class="group-row"><td colspan="9"><strong class="grp-name">${esc(eventLabel(e))}</strong>
      <span>${e ? eventDate(e) : ""}</span>
      <span class="grp-stats">${rs.length} order${rs.length === 1 ? "" : "s"} · ${back} of ${cups} cups returned · ${money(fees)} cup purchases${ref ? ` · ${money(ref)} refunded` : ""}</span></td></tr>
      ${rs.map(row).join("")}`;
  }).join("");
}

function row(o) {
  const st = status(o), late = lateCups(o).length;
  const fees = o.capture.state === "captured" ? feesCharged(o)
    : st === "failed" && feeCups(o).length ? null : 0;
  return `<tr class="clickable" data-id="${o.id}">
    <td><span class="mono">${o.id}</span></td>
    <td class="nowrap">${fmt(o.soldAt)}</td>
    <td class="nowrap">${esc(o.device)}${o.named ? "" : ' <span class="ant-tag ant-tag-warning">New</span>'}</td>
    <td class="nowrap">${backCount(o)} of ${o.cups.length}${late ? ` <span class="ant-tag ant-tag-warning">${late} after purchase</span>` : ""}</td>
    <td>${tag(st)}</td>
    <td class="num">${money(o.authorized)}</td>
    <td class="num">${isOpen(o) ? '<span class="muted">—</span>' : money(captured(o))}</td>
    <td class="num">${fees === null ? '<span class="err">Not collected</span>' : fees ? money(fees) : '<span class="muted">—</span>'}</td>
    <td class="num">${refunded(o) ? money(refunded(o)) : '<span class="muted">—</span>'}</td>
  </tr>`;
}

// ---------- Order drawer ----------
let drawer = null;
function openOrder(id) {
  const o = ORDERS.find((x) => x.id === id);
  const st = status(o);
  drawer = openDrawer({
    title: `Order ${o.id}`, width: 780, extraHtml: tag(st),
    bodyHtml: orderBody(o), footerHtml: orderFooter(o), onClose: () => { drawer = null; },
  });
  const btn = $("#act", drawer.el);
  btn?.addEventListener("click", () => (btn.dataset.kind === "refund" ? refundModal(o) : waiveModal(o)));
  $("[data-location]", drawer.el)?.addEventListener("click", (e) => { e.preventDefault(); message(`Would open Locations → ${o.device}`); });
  $$("[data-assignment]", drawer.el).forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); message(`Would open the assignment for ${a.dataset.assignment}`);
  }));
}
const reopen = (o) => { if (drawer) { drawer.close(); openOrder(o.id); } draw(); };

function alertFor(o) {
  // Only a charge failure gets an alert: it shows Clover's failure reason.
  return status(o) === "failed" ? `<div class="ant-alert ant-alert-error">${esc(o.capture.note)}</div>` : "";
}

function orderBody(o) {
  const st = status(o);
  const fees = feeCups(o).length;
  const moneyRows = [
    ...orderItems(o).lines.map((l) => [`${l.qty} × ${esc(l.name)}`, money(l.amount)]),
    ["Tax", money(orderItems(o).tax)],
    ["Authorized", money(o.authorized), "total"],
    ...(isOpen(o) ? [] : [[`Cup purchase${fees === 1 ? "" : "s"} (${fees} × ${money(FEE)})`,
      o.capture.state === "captured" ? money(fees * FEE) : fees ? '<span class="err">Not collected</span>' : money(0)]]),
    ["Captured", isOpen(o) ? '<span class="muted">Not yet</span>' : money(captured(o))],
    ...(o.refunds.length ? [["Refunded", money(-refunded(o))]] : []),
  ];
  return `
    ${alertFor(o)}
    <div class="drawer-grid">
      <section>
        <h4 class="ant-typography sec">Order</h4>
        <dl class="ant-descriptions">
          <dt>Order ID</dt><dd><span class="mono">${o.id}</span> · <a href="#" onclick="return false">Open in Clover ↗</a></dd>
          ${role().usefull ? `<dt>Client</dt><dd>${CLIENT}</dd><dt>Clover payment</dt><dd><span class="mono">${o.paymentId}</span></dd>` : ""}
          <dt>Device</dt><dd>${esc(o.device)} · <a href="#" class="nowrap" data-location>Location ↗</a>
            ${o.named ? `<div class="muted small-text">Serial ${o.serial}</div>` : ""}</dd>
          ${scope === "North Star" ? `<dt>Event</dt><dd>${eventFor(o) ? esc(eventOption(eventFor(o))) : '<span class="muted">No event</span>'}</dd>` : ""}
          <dt>Sold</dt><dd>${fmt(o.soldAt)}</dd>
          <dt>${isOpen(o) ? "Window closes" : "Closed"}</dt><dd>${isOpen(o) ? fmt(windowEnd(o)) : fmt(o.capture.at)}</dd>
        </dl>
      </section>
      <section>
        <h4 class="ant-typography sec">Payment</h4>
        <table class="ant-table small money"><tbody>${moneyRows.map(([k, v, cls]) => `<tr class="${cls || ""}"><td>${k}</td><td class="num">${v}</td></tr>`).join("")}</tbody></table>
      </section>
    </div>

    <h4 class="ant-typography sec">Cups <span class="muted">${backCount(o)} of ${o.cups.length} back</span></h4>
    <div class="ant-table-wrapper"><table class="ant-table small">
      <thead><tr><th>Cup</th><th>Status</th><th>Returned</th><th class="num">Purchase</th><th></th></tr></thead>
      <tbody>${o.cups.map((c) => `<tr>
        <td>${c.id}</td><td>${cupStatus(o, c)}</td>
        <td>${c.returnedAt ? `${fmt(c.returnedAt)}<div class="muted small-text">${esc(c.bin)}</div>` : '<span class="muted">—</span>'}</td>
        <td class="num">${c.feeCharged ? (c.refunded ? `<s class="muted">${money(FEE)}</s>` : money(FEE)) : '<span class="muted">—</span>'}</td>
        <td class="num"><a href="#" data-assignment="${c.id}">Assignment</a></td></tr>`).join("")}</tbody>
    </table></div>

    ${o.refunds.length ? `<h4 class="ant-typography sec">Refunds</h4>
      <div class="ant-list">${o.refunds.map((r) => `<div class="ant-list-item">
        <div class="ant-list-item-meta">
          <div class="ant-list-item-meta-title">${money(r.amount)} · ${r.cups.join(", ")}</div>
          <div class="reason">“${esc(r.reason)}”</div>
          <div class="ant-list-item-meta-description">${esc(r.by)} · ${fmt(r.at)}</div>
        </div>
        <div class="ant-list-item-action">${r.status === "pending"
          ? '<span class="ant-badge-status"><span class="ant-badge-status-dot processing"></span>Sent to Clover</span>'
          : '<span class="ant-badge-status"><span class="ant-badge-status-dot success"></span>Refunded</span>'}</div>
      </div>`).join("")}</div>` : ""}

    <h4 class="ant-typography sec">History</h4>
    <ul class="ant-timeline">${timeline(o).map((e) => `<li class="ant-timeline-item">
      <span class="ant-timeline-item-head ${e.color || ""}"></span>
      <div class="ant-timeline-item-content">${e.text}<div class="muted">${fmt(e.at)}${e.by ? ` · ${esc(e.by)}` : ""}</div></div></li>`).join("")}</ul>`;
}

// What was on the order, read from the stored Clover order (the data source is that blob).
function orderItems(o) {
  return { lines: o.items, tax: o.tax };
}

function timeline(o) {
  const ev = [{ at: o.soldAt, text: `Sold · ${o.cups.length} cup${o.cups.length === 1 ? "" : "s"} · authorized ${money(o.authorized)}`, color: "gray" }];
  for (const c of o.cups) {
    if (c.returnedAt) ev.push({ at: c.returnedAt, text: `${c.id} returned · ${esc(c.bin)}`,
      color: c.feeCharged ? "warning" : "" });
    if (c.waivedAt) ev.push({ at: c.waivedAt, text: `Purchase canceled for ${c.id}: “${esc(c.waiveReason)}”`, by: c.waivedBy, color: "purple" });
  }
  const s = o.capture.state, fees = feeCups(o).length;
  if (s === "captured") ev.push({ at: o.capture.at, text: fees
    ? `Captured ${money(captured(o))} · ${fees} cup purchase${fees === 1 ? "" : "s"}`
    : `Captured ${money(o.authorized)}` });
  if (s === "increment_failed" || s === "capture_failed") ev.push({ at: o.capture.at, text: esc(o.capture.note), color: "error" });
  for (const r of o.refunds) ev.push({ at: r.at, text: `Refunded ${money(r.amount)} · ${r.cups.join(", ")}: “${esc(r.reason)}”`, by: r.by, color: "purple" });
  return ev.sort((a, b) => at(a.at) - at(b.at));
}

function orderFooter(o) {
  const r = role();
  const waivable = isOpen(o) && o.cups.some((c) => !c.returnedAt && !c.waived);
  const kind = refundable(o).length ? "refund" : waivable ? "waive" : null;
  if (!kind || r.refund === "no") return `<button class="ant-btn" data-close>Close</button>`;
  const label = kind === "refund" ? "Refund cup purchase" : "Cancel cup purchase";
  if (r.refund === "admins-only") return `<span class="muted footer-note">Only administrators can ${kind === "refund" ? "refund" : "cancel"} cup purchases.</span>
    <button class="ant-btn" data-close>Close</button><button class="ant-btn ant-btn-primary" disabled>${label}</button>`;
  return `<button class="ant-btn" data-close>Close</button><button class="ant-btn ant-btn-primary" id="act" data-kind="${kind}">${label}</button>`;
}

// ---------- Refund / waive modal ----------
function modal({ title, bodyHtml, okLabel, onOk, valid }) {
  const root = document.createElement("div");
  root.innerHTML = `<div class="ant-mask" style="z-index:1002"></div>
    <div class="ant-modal" role="dialog" aria-label="${esc(title)}" style="z-index:1003">
      <div class="ant-modal-title">${esc(title)}</div>${bodyHtml}
      <div class="ant-modal-footer"><button class="ant-btn" data-x>Close</button><button class="ant-btn ant-btn-primary" id="ok"></button></div>
    </div>`;
  document.body.appendChild(root);
  const close = () => root.remove();
  $$("[data-x]", root).forEach((b) => b.addEventListener("click", close));
  root.querySelector(".ant-mask").addEventListener("click", close);
  const ok = $("#ok", root);
  const sync = () => { const v = valid(root); ok.disabled = !v.ok; ok.textContent = okLabel(v); };
  root.addEventListener("input", sync); sync();
  ok.addEventListener("click", () => { onOk(root); close(); });
  $("textarea", root)?.focus();
  return root;
}

const cupPicker = (cups, preselect) => `<div class="ant-form-item"><label class="ant-form-item-label">Cups</label>
  <div class="cup-pick">${cups.map((c) => `<label class="ant-checkbox-wrapper"><input type="checkbox" value="${c.id}" ${preselect(c) ? "checked" : ""}>
    <span>${c.id}</span><span class="muted">${c.returnedAt ? `returned ${fmt(c.returnedAt)}` : "not returned"}</span></label>`).join("")}</div></div>`;
const reasonField = (placeholder) => `<div class="ant-form-item"><label class="ant-form-item-label" for="reason">Reason</label>
  <textarea class="ant-input" id="reason" maxlength="140" rows="2" placeholder="${placeholder}"></textarea>
  <div class="ant-form-item-extra"><span></span><span id="count">0 / 140</span></div></div>`;
const picked = (root) => $$(".cup-pick input:checked", root).map((i) => i.value);
const reasonOf = (root) => { const t = $("#reason", root).value.trim(); $("#count", root).textContent = `${$("#reason", root).value.length} / 140`; return t; };

function refundModal(o) {
  const cups = refundable(o);
  modal({
    title: "Refund cup purchase",
    bodyHtml: `${cupPicker(cups, (c) => !!c.returnedAt || cups.length === 1)}
      ${reasonField("e.g. Customer says they returned it at halftime")}`,
    valid: (root) => { const n = picked(root).length, r = reasonOf(root); return { ok: n > 0 && r.length > 0, n }; },
    okLabel: (v) => `Refund ${money(v.n * FEE)}`,
    onOk: (root) => {
      const ids = picked(root), reason = reasonOf(root);
      o.cups.filter((c) => ids.includes(c.id)).forEach((c) => { c.refunded = true; });
      const r = { at: NOW, by: role().who, cups: ids, amount: ids.length * FEE, reason, status: "pending" };
      o.refunds.push(r);
      message(`Refund of ${money(r.amount)} sent to Clover`);
      reopen(o);
      setTimeout(() => { r.status = "done"; if (drawer) reopen(o); else draw(); }, 1600);
    },
  });
}

function waiveModal(o) {
  const cups = o.cups.filter((c) => !c.returnedAt && !c.waived);
  modal({
    title: "Cancel cup purchase",
    bodyHtml: `${cupPicker(cups, () => cups.length === 1)}
      ${reasonField("e.g. Cup broke at the stand")}`,
    valid: (root) => { const n = picked(root).length, r = reasonOf(root); return { ok: n > 0 && r.length > 0, n }; },
    okLabel: (v) => (v.n > 1 ? `Cancel ${v.n} purchases` : "Cancel purchase"),
    onOk: (root) => {
      const ids = picked(root), reason = reasonOf(root);
      o.cups.filter((c) => ids.includes(c.id)).forEach((c) => Object.assign(c, { waived: true, waivedAt: NOW, waiveReason: reason, waivedBy: role().who }));
      message(ids.length > 1 ? "Purchases canceled" : "Purchase canceled");
      reopen(o);
    },
  });
}

// Fill refund cup lists from cups marked refunded (data.js keeps refunds short).
for (const o of ORDERS) for (const r of o.refunds) r.cups ||= o.cups.filter((c) => c.refunded).map((c) => c.id);
