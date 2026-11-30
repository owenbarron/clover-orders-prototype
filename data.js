// Simulated Holy Cross orders. Order IDs, cup IDs and people are made up.
// "Now" is fixed so the Open orders stay open: Mon Nov 30 2026, 4:10 PM ET.
export const NOW = "2026-11-30T16:10:00-05:00";
export const FEE = 12;            // lost-cup fee per cup (Holy Cross client setting)
export const WINDOW_HOURS = 12;   // return window (Holy Cross client setting)
export const CLIENT = "College of the Holy Cross";

// Each Clover device is a USEFULL location (station mode "Clover checkout"), created automatically the first
// time it sends a cup order. Holy Cross or USEFULL can rename it in Locations; until then it shows the
// device name from Clover, or its serial.
const DEVICES = {
  N: { device: "Luth North stand", serial: "C406UQ21140387", named: true },
  S: { device: "Luth South stand", serial: "C406UQ21140512", named: true },
  X: { device: "Clover Flex C406UQ23310966", serial: "C406UQ23310966", named: false, createdAt: "2026-11-30T15:50:00-05:00" },
};

// Events (Campus Settings → Events, like Semesters). Orders match by date in the client's time zone;
// with two events on one day, an order goes to the latest event that started before the sale.
export const EVENTS = [
  { id: "e1", name: "Holy Cross vs Boston University (hockey)", date: "2026-11-28", start: "19:00" },
  { id: "e2", name: "Holy Cross vs Harvard (men's basketball)", date: "2026-11-29", start: "14:00" },
  { id: "e3", name: "Holy Cross vs Army (women's basketball)", date: "2026-11-30", start: "12:00" },
];
const BINS = { lobby: "Luth lobby bin", exit: "Luth north exit bin" };
const t = (d, hm) => `2026-11-${d}T${hm}:00-05:00`;

// Made-up names in the USEFULL container style (unique_name: Adjective Color Animal).
const ADJ = ["Sharp", "Brief", "Naval", "Perfect", "Logical", "Quiet", "Sunny", "Gentle", "Brave", "Tidy", "Lucky", "Rapid", "Polite", "Witty", "Humble"];
const COLOR = ["Aquamarine", "Moccasin", "Teal", "Turquoise", "Chocolate", "Titanium", "Coral", "Indigo", "Olive", "Salmon", "Plum"];
const ANIMAL = ["Condor", "Finch", "Egret", "Shrew", "Albatross", "Locust", "Otter", "Heron", "Badger", "Marmot", "Puffin", "Gecko", "Lynx", "Walrus"];
let n = 0;
const cupName = () => { const i = n++; return `${ADJ[(i * 7) % ADJ.length]} ${COLOR[(i * 5 + 3) % COLOR.length]} ${ANIMAL[(i * 3 + 1) % ANIMAL.length]}`; };
const cup = (returnedAt = null, bin = "lobby", extra = {}) =>
  ({ id: cupName(), returnedAt, bin: returnedAt ? BINS[bin] : null, feeCharged: false,
     waived: false, refunded: false, ...extra });

const order = (id, s, soldAt, authorized, cups, capture = {}, refunds = []) => ({
  id, ...DEVICES[s], soldAt, authorized, cups, paymentId: "PAY" + id.slice(0, 9),
  capture: { state: "pending", at: null, note: null, ...capture }, refunds,
});

const lost = (extra = {}) => cup(null, "lobby", { feeCharged: true, ...extra });

export const ORDERS = [
  // ---- Mon Nov 30, basketball (noon). Window still open on most.
  order("Q8M2K4N1P7R3T", "N", t(30, "15:42"), 10.5, [cup()]),
  order("B3V9L2X6C8D1F", "S", t(30, "15:20"), 21, [cup(t(30, "15:58")), cup()]),
  order("H7J2W5Q9Z3K8M", "N", t(30, "14:55"), 31.5, [cup(), cup(), cup()]),
  order("N4R8T2Y6U1I5O", "S", t(30, "13:10"), 10.5, [cup(t(30, "14:40"), "exit")], { state: "captured", at: t(30, "14:40") }),
  order("K2L8P4Q6R1S3U", "N", t(30, "12:35"), 21, [cup(t(30, "13:50")), cup(t(30, "14:05"))], { state: "captured", at: t(30, "14:05") }),

  // ---- Sun Nov 29, basketball (2 PM). Windows closed overnight.
  order("V5C1X7Z3B9N2M", "N", t(29, "14:22"), 10.5, [cup(t(29, "15:40"))], { state: "captured", at: t(29, "15:40") }),
  order("D8F2G6H4J1K9L", "S", t(29, "14:48"), 21, [cup(t(29, "16:02")), lost()], { state: "captured", at: t(30, "02:48") }),
  // Fee charged at window close, cup came back the next morning: the honest refund case.
  order("W3E7R1T5Y9U2I", "N", t(29, "15:05"), 10.5,
    [cup(t(30, "09:15"), "exit", { feeCharged: true })], { state: "captured", at: t(30, "03:05") }),
  // Two lost, one refunded by Holy Cross.
  order("P6O2I8U4Y1T7R", "S", t(29, "15:31"), 21, [lost({ refunded: true }), lost()], { state: "captured", at: t(30, "03:31") },
    [{ at: t(30, "10:42"), by: "J. Alvarez (Holy Cross)", amount: 12, status: "done",
       reason: "Season-ticket holder says she dropped it in the lobby bin at halftime." }]),
  // The card issuer declined the fee increase. Original amount captured; fee owed but not collected.
  order("A9S3D7F1G5H2J", "N", t(29, "16:10"), 10.5, [lost()],
    { state: "increment_failed", at: t(30, "04:10"), note: "Card issuer declined the $12.00 increase. Captured the original $10.50." }),
  order("Z4X8C2V6B1N5M", "S", t(29, "16:25"), 31.5, [cup(t(29, "17:30")), cup(t(29, "17:31")), cup(t(29, "17:31"))],
    { state: "captured", at: t(29, "17:31") }),

  // ---- Sat Nov 28, hockey (7 PM).
  order("M1N5B9V3C7X2Z", "N", t(28, "19:12"), 21, [cup(t(28, "21:40")), cup(t(28, "21:41"))], { state: "captured", at: t(28, "21:41") }),
  order("L7K3J9H1G5F2D", "S", t(28, "19:40"), 10.5, [lost({ refunded: true })], { state: "captured", at: t(29, "07:40") },
    [{ at: t(29, "11:05"), by: "Sam K. (USEFULL)", amount: 12, status: "done",
       reason: "Bin scanner at north exit was offline Sat night; cup found in bin Sunday." }]),
  // Capture failed outright: nothing collected.
  order("R2T6Y1U5I9O3P", "N", t(28, "20:05"), 21, [cup(t(28, "21:15")), lost()],
    { state: "capture_failed", at: t(29, "08:05"), note: "Clover returned an error on capture. Nothing was collected for this order." }),
  order("C5V9B3N7M1L4K", "S", t(28, "20:31"), 10.5, [lost()], { state: "captured", at: t(29, "08:31") }),
  order("E8R2T6Y4U1I7O", "N", t(28, "21:02"), 10.5, [cup(t(28, "22:10"), "exit")], { state: "captured", at: t(28, "22:10") }),

  // ---- Fri Nov 27: no event defined that day.
  order("G1H5J9K3L7M2N", "S", t(27, "17:20"), 10.5, [cup(t(27, "18:05"))], { state: "captured", at: t(27, "18:05") }),
  order("T6Y2U8I4O1P5A", "S", t(27, "17:45"), 10.5, [lost()], { state: "captured", at: t(28, "05:45") }),

  // ---- A device Holy Cross just moved to the beer line: first cup order today, location created automatically.
  order("F3G7H1J5K9L2Z", "X", t(30, "15:50"), 10.5, [cup()]),
];

// Clover order IDs are 13 characters. Refunds name no cups here; app.js fills them from cups marked refunded.

// What was on each order (from the stored Clover order). Any order with a cup drink is a pre-auth for its
// whole total, food included. Tax is a flat 5% here for the demo.
const EXTRAS = {
  B3V9L2X6C8D1F: [[1, "Soft Pretzel", 6], [1, "Bottled Water", 4]],
  P6O2I8U4Y1T7R: [[2, "Hot Dog", 5]],
  Z4X8C2V6B1N5M: [[1, "Nachos", 8], [2, "Popcorn", 5]],
  M1N5B9V3C7X2Z: [[1, "Bottled Water", 4]],
  K2L8P4Q6R1S3U: [[1, "Chicken Tenders", 11]],
};
for (const o of ORDERS) {
  o.items = [{ qty: o.cups.length, name: "Draft Beer 16 oz", amount: o.cups.length * 10 },
    ...(EXTRAS[o.id] || []).map(([qty, name, each]) => ({ qty, name, amount: qty * each }))];
  const subtotal = o.items.reduce((s, i) => s + i.amount, 0);
  o.tax = Math.round(subtotal * 5) / 100;
  o.authorized = subtotal + o.tax;
}
