// Reports → Transactions → "Accountless Cup Purchases" (CCC-3341). Styled like the Looker Studio "Charge History" page
// embedded in admin Reports. One row per lost cup, so USEFULL can invoice each client for fees owed.
// Toggles (Owen, Dec 3): "Exclude uncollected" and "Exclude refunded", both on by default, drop those cups from the
// whole report. To invoice = purchases in the report × USEFULL's revenue share (default 75%: USEFULL keeps $9 of each $12).
import { esc, message, $, $$ } from "./kit/shell.js";
import { ORDERS, FEE, CLIENT } from "./data.js";

const MENU = [["Operations", true], ["Checkouts", true], ["Returns", true], ["USEFULL Users", false], ["Late and Lost", true],
  ["Transactions", true], ["Data Sanity", false]];
const RANGES = { nov: ["Nov 1, 2026 - Nov 30, 2026", "2026-11-01", "2026-11-30"], oct: ["Oct 1, 2026 - Oct 31, 2026", "2026-10-01", "2026-10-31"] };
const R = { range: "nov", client: "", provider: "", noUncollected: true, noRefunded: true, share: 75 };

const day = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const short = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const usd = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// One row per cup that had a fee (not returned in the window, or returned after the fee).
function lostCups() {
  const [, from, to] = RANGES[R.range];
  const rows = [];
  for (const o of ORDERS) {
    if (o.capture.state === "pending") continue;
    const d = day(o.soldAt);
    if (d < from || d > to) continue;
    if (R.client && R.client !== CLIENT) continue;
    if (R.provider && R.provider !== "Clover") continue;
    for (const c of o.cups.filter((x) => x.feeCharged)) {
      const collected = o.capture.state === "captured";
      if (R.noUncollected && !collected) continue;
      if (R.noRefunded && c.refunded) continue;
      rows.push({ date: d, order: o.id, cup: c.id, device: o.device, fee: FEE, collected,
        refunded: c.refunded ? FEE : 0, late: !!c.returnedAt });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.order.localeCompare(b.order));
}

function chart(rows) {
  const byDay = new Map();
  for (const r of rows) byDay.set(r.date, (byDay.get(r.date) || 0) + r.fee);
  const days = [...byDay.keys()].sort();
  if (!days.length) return `<div class="lk-empty">No data</div>`;
  const max = Math.max(...byDay.values()), top = Math.ceil(max / 12) * 12 + 12;
  const W = 820, H = 470, L = 46, B = 40, plotH = H - B - 20, bw = Math.min(110, (W - L - 40) / days.length * 0.6);
  const step = (W - L - 20) / days.length;
  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((top / 4) * i));
  return `<svg viewBox="0 0 ${W} ${H}" class="lk-chart" role="img" aria-label="Cup purchases by sale date">
    ${ticks.map((t) => { const y = 20 + plotH - (t / top) * plotH; return `<line x1="${L}" x2="${W - 10}" y1="${y}" y2="${y}" class="lk-grid"/>
      <text x="${L - 8}" y="${y + 4}" text-anchor="end" class="lk-tick">${t}</text>`; }).join("")}
    ${days.map((d, i) => { const v = byDay.get(d), h = (v / top) * plotH, x = L + step * i + (step - bw) / 2, y = 20 + plotH - h;
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" class="lk-bar"/>
        <text x="${x + bw / 2}" y="${y + 16}" text-anchor="middle" class="lk-val">${usd(v)}</text>
        <text x="${x + bw / 2}" y="${H - 16}" text-anchor="middle" class="lk-tick">${short(d).replace(", 2026", "")}</text>`; }).join("")}
    <text x="14" y="${20 + plotH / 2}" transform="rotate(-90 14 ${20 + plotH / 2})" text-anchor="middle" class="lk-tick">Cup purchases, $</text>
  </svg>`;
}

const select = (id, label, value, options) => `<label class="lk-filter"><select id="${id}" aria-label="${label}">
  ${options.map(([v, l]) => `<option value="${v}" ${v === value ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;

export function renderReport(page) {
  const rows = lostCups();
  const sum = (a, k) => a.reduce((s, r) => s + r[k], 0);
  const purchases = sum(rows, "fee");
  const summary = rows.length ? [{
    client: CLIENT, provider: "Clover", cups: rows.length, purchases, refunded: sum(rows, "refunded"),
    notCollected: sum(rows.filter((r) => !r.collected), "fee"), invoice: Math.round(purchases * R.share) / 100,
  }] : [];
  page.innerHTML = `
    <div class="lk-menu">${MENU.map(([m, drop]) => `<button class="lk-menu-item ${m === "Transactions" ? "active" : ""}">${m}${drop ? " ▾" : ""}</button>`).join("")}</div>
    <h1 class="lk-title">Accountless Cup Purchases</h1>
    <div class="lk-layout">
      <div>
        <div class="lk-filters">
          ${select("r-range", "Date range", R.range, Object.entries(RANGES).map(([k, v]) => [k, v[0]]))}
          ${select("r-client", "Corporate Client", R.client, [["", "Corporate Client"], [CLIENT, CLIENT]])}
          ${select("r-provider", "Provider", R.provider, [["", "Provider"], ["Clover", "Clover"]])}
        </div>
        <div class="lk-filters lk-options">
          <label class="lk-check"><input type="checkbox" id="r-nouncollected" ${R.noUncollected ? "checked" : ""}>Exclude uncollected</label>
          <label class="lk-check"><input type="checkbox" id="r-norefunded" ${R.noRefunded ? "checked" : ""}>Exclude refunded</label>
          <label class="lk-share">USEFULL rev share <input type="number" id="r-share" min="0" max="100" step="1" value="${R.share}"> %</label>
        </div>
        <div class="lk-legend"><span class="lk-swatch"></span>Cup purchases, $</div>
        ${chart(rows)}
      </div>
      <div>
        <table class="lk-table">
          <thead><tr><th>Corporate Client ▴</th><th>Provider</th><th class="n">Cups purchased</th><th class="n">Purchases, $</th>
            <th class="n">Refunded, $</th><th class="n">Not collected, $</th><th class="n">USEFULL share</th><th class="n">To invoice, $</th></tr></thead>
          <tbody>${summary.length ? summary.map((s) => `<tr><td>${esc(s.client)}</td><td>${s.provider}</td><td class="n">${s.cups}</td>
            <td class="n">${usd(s.purchases)}</td><td class="n">${usd(s.refunded)}</td><td class="n">${usd(s.notCollected)}</td>
            <td class="n">${R.share}%</td><td class="n"><strong>${usd(s.invoice)}</strong></td></tr>`).join("") : `<tr><td colspan="8" class="lk-none">No data</td></tr>`}</tbody>
        </table>
        <div class="lk-table-tools"><button class="lk-link" id="r-csv">Export CSV</button></div>
        <table class="lk-table">
          <thead><tr><th>Sale Date ▾</th><th>Order ID</th><th>Cup</th><th>Device</th><th class="n">Purchase, $</th>
            <th class="n">Refunded, $</th><th>Collected</th></tr></thead>
          <tbody>${rows.length ? rows.map((r) => `<tr><td>${short(r.date)}</td><td class="mono">${r.order}</td><td>${esc(r.cup)}</td>
            <td>${esc(r.device)}</td><td class="n">${r.fee}</td><td class="n">${r.refunded || ""}</td>
            <td>${r.collected ? "Yes" : '<span class="err">No</span>'}</td></tr>`).join("") : `<tr><td colspan="7" class="lk-none">No data</td></tr>`}</tbody>
        </table>
      </div>
    </div>`;
  $("#r-range", page).addEventListener("change", (e) => { R.range = e.target.value; renderReport(page); });
  $("#r-client", page).addEventListener("change", (e) => { R.client = e.target.value; renderReport(page); });
  $("#r-provider", page).addEventListener("change", (e) => { R.provider = e.target.value; renderReport(page); });
  $("#r-nouncollected", page).addEventListener("change", (e) => { R.noUncollected = e.target.checked; renderReport(page); });
  $("#r-norefunded", page).addEventListener("change", (e) => { R.noRefunded = e.target.checked; renderReport(page); });
  $("#r-share", page).addEventListener("change", (e) => {
    const v = Math.round(Number(e.target.value));
    R.share = Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 75;
    renderReport(page);
  });
  $("#r-csv", page).addEventListener("click", () => message(`Exported ${rows.length} rows (prototype)`));
  $$(".lk-menu-item", page).forEach((b) => b.addEventListener("click", () => { if (!b.classList.contains("active")) message("Not part of this prototype"); }));
}
