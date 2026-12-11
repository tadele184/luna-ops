// Automatic tests for LUNA Ops. Run: node tests/run.js  (GitHub runs them on every upload: .github/workflows/tests.yml)
// They check the shared calculation module, the server code (in a mock spreadsheet) and the end-to-end save / correct / export path.
const fs = require("fs"), path = require("path"), { makeEnv } = require("./gas-mock.js");
const ROOT = path.join(__dirname, ".."), CODE = path.join(ROOT, "Code.gs");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), gs = fs.readFileSync(CODE, "utf8");
let fails = 0, passes = 0;
const ok = (name, cond, extra) => { if (cond) passes++; else { fails++; console.log("FAIL  " + name + (extra !== undefined ? "  " + JSON.stringify(extra).slice(0, 300) : "")); } };

// 1. The calculation module is the same in the app and on the server
const blk = s => (s.match(/^var L = \(function[\s\S]*?^\}\)\(\);$/m) || [""])[0];
ok("L module identical in index.html and Code.gs", blk(html) && blk(html) === blk(gs));
// 2. Every script of the web app parses
(html.match(/<script>([\s\S]*?)<\/script>/g) || []).forEach((s, i) => { try { new Function(s.replace(/^<script>|<\/script>$/g, "")); ok("script " + i + " parses", true); } catch (e) { ok("script " + i + " parses", false, String(e)); } });
// 3. Versions match
const av = (html.match(/var APP_VERSION = "([^"]+)"/) || [])[1], sv = (gs.match(/^var VERSION = "([^"]+)"/m) || [])[1];
ok("app and server version match", av && av === sv, [av, sv]);
// 4. Known answers (rounding like Excel, offal standard v2, units, lots, audit)
const L = new Function(blk(html) + ";return L")();
L.selfTest().forEach(t => ok("selfTest: " + t[0], t[1], { got: t[2], want: t[3] }));
ok("offal standard v2 has 22 parts", L.OFFAL_ROWS().length === 22, L.OFFAL_ROWS().length);
ok("bile is in litres", (L.OFFAL().BBIL || {}).u === "L" && (L.OFFAL().SBIL || {}).u === "L");

// 5. The server, from an empty spreadsheet
const st = { sheets: {}, now: "2026-12-11T09:00:00Z" };
makeEnv(CODE, st).setup();
st.sheets.Users.data.forEach((r, i) => { if (i) r[3] = "1234"; });
const call = (o, u) => JSON.parse(makeEnv(CODE, st).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
const ctx = call({ a: "ctx" }).ctx;
ok("ctx loads", ctx && ctx.v === sv);
ok("16 active service customers", ctx.customers.filter(c => c[3] === "Y").length === 16, ctx.customers.filter(c => c[3] === "Y").map(c => c[1]));
ok("offal standard rows from the server", ctx.std.offal.length === 22);
const d = "2026-12-11", y = "2026-12-10";
const saves = [
  { k: "lv", d: y, rows: [{ ic: "LA-OWN-GOT", q: 120 }, { ic: "LA-OWN-CLF-OWN", q: 6 }] },
  { k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 118, rj: 2, why: "Lame / injured" }, { ic: "AM-OWN-CAT", q: 6 }] },
  { k: "order", d, rows: [{ ic: "RS-OWN-VEAL", ch: "FC", q: 4 }, { ic: "RS-OWN-LGOT", ch: "FC", q: 400 }] },
  { k: "prod", d, rows: [{ ic: "PR-OWN-VEAL", ch: "FC", q: 4 }, { ic: "PR-OWN-VEAL-KG", ch: "FC", q: 520 }, { ic: "PR-OWN-LGOT", ch: "FC", q: 390 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 30 }] },
  { k: "offal", d, rows: [{ c: "VLIV", pcs: 4, kg: 6 }, { c: "SBIL", pcs: 30, kg: 0.06 }] },
  { k: "pack", d, rows: [{ c: "VEAL-FC", n: 4, sk: 8 }] }
];
saves.forEach(s => { const r = call(Object.assign({ a: "save" }, s)); ok("save " + s.k, r.ok, r.error); });
const oe = st.sheets.offal_entry.data.slice(1).filter(r => r[1] === "VLIV" && String(r[0]).startsWith("2026-12-11") || r[1] === "VLIV");
ok("offal_entry keeps unit and standard version", oe.length && oe[oe.length - 1][16] === "KG" && oe[oe.length - 1][17] === "v2", oe[oe.length - 1]);
let r = call({ a: "save", k: "offal", d, rows: [{ c: "VLIV", pcs: 4, kg: 6.5 }, { c: "SBIL", pcs: 30, kg: 0.06 }] });
ok("correction saved", r.ok && r.replaced);
const au = st.sheets.Audit.data.slice(1);
ok("audit trail old -> new", au.some(a => a[4] === "VLIV" && a[5] === "kg" && a[6] === "6" && a[7] === "6.5"), au);
call({ a: "adminFlags", reasons: true });
r = call({ a: "save", k: "offal", d, rows: [{ c: "VLIV", pcs: 4, kg: 0.5 }] });
ok("warning needs a reason when switched on", r.needWhy && r.warn.length, r);
r = call({ a: "save", k: "offal", d, rows: [{ c: "VLIV", pcs: 4, kg: 0.5 }], why: "test" });
ok("saved with a reason", r.ok);
call({ a: "adminFlags", reasons: false });
const ex = call({ a: "export", d1: y, d2: d });
ok("export", ex.ok && Object.keys(ex.docs).length >= 6, ex.error || Object.keys(ex.docs || {}));
const ad = call({ a: "admin" });
ok("admin: data quality", ad.ok && ad.dq && typeof ad.dq.score === "number", ad.error);
ok("admin: offal reconciles with offal_entry", !ad.dq.issues.some(x => x.k === "Reconciliation"), ad.dq.issues);
r = call({ a: "trainDone", id: "offal" }, "robel");
ok("training lesson recorded", r.ok && r.trained && r.trained.offal);
ok("admin sees training", (call({ a: "admin" }).training["Dr. Robel"] || {}).offal);
ok("viewer cannot save", !call({ a: "save", k: "offal", d, rows: [] }, "wada").ok);

console.log((fails ? "FAILED: " : "OK: ") + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
