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
// Part A (Correction Release 2): customers
{
  const cus = () => call({ a: "ctx" }).ctx.customers, find = n => cus().find(c => c[1] === n);
  const yabu = find("YABU TRADING");
  let x = call({ a: "masterCustomer", c: yabu[0], nm: "YABU TRADING PLC" });
  ok("rename needs a reason", !x.ok && /reason/i.test(x.error), x);
  x = call({ a: "masterCustomer", c: yabu[0], nm: "YABU TRADING PLC", cp: "Ato Yabu", ph: "0911 111111, 0922 222222", em: "yabu@example.et", rg: "Addis Ababa", why: "Registered name" });
  ok("admin edits every field", x.ok && find("YABU TRADING PLC") && find("YABU TRADING PLC")[8] === "Addis Ababa" && find("YABU TRADING PLC")[2] === "0911 111111, 0922 222222", x);
  ok("rename keeps the code", find("YABU TRADING PLC")[0] === yabu[0] && /YABU TRADING/.test(find("YABU TRADING PLC")[9]));
  const au2 = st.sheets.Audit.data.filter(r => r[2] === "Customer" && r[4] === yabu[0]);
  ok("customer audit old -> new", au2.some(r => r[5] === "name" && r[6] === "YABU TRADING" && r[7] === "YABU TRADING PLC" && r[8] === "Registered name"), au2);
  ok("history action", call({ a: "masterCustomerHistory", c: yabu[0] }).hist.length >= 2);
  x = call({ a: "masterCustomer", c: yabu[0], nm: "yabu trading plc", cp: "Robel" }, "robel");
  ok("non-admin cannot edit", !x.ok);
  x = call({ a: "masterCustomerRequest", c: yabu[0], cp: "Ato Kebede", why: "New contact person" }, "robel");
  ok("non-admin can request a change", x.ok);
  const reqs = call({ a: "admin" }).requests; ok("admin sees the request", reqs.length === 1, reqs);
  x = call({ a: "masterRequestDecide", id: reqs[0][0], ok: true }); ok("approve applies it", x.ok && find("YABU TRADING PLC")[4] === "Ato Kebede", x);
  x = call({ a: "masterCustomer", nm: "BBM TRADING" }); ok("exact duplicate blocked", !x.ok);
  x = call({ a: "masterCustomer", nm: "New Shop", ph: "0911111111" }); ok("duplicate phone blocked", !x.ok && /phone/i.test(x.error), x);
  x = call({ a: "masterCustomer", nm: "BBM TRADNG" }); ok("near duplicate warns", !x.ok && x.near, x);
  x = call({ a: "masterCustomer", nm: "BBM TRADNG", force: true }); ok("near duplicate needs a reason", !x.ok);
  x = call({ a: "masterCustomer", nm: "BBM TRADNG", force: true, why: "Different owner" }); ok("near duplicate with reason", x.ok, x);
  const dupc = find("BBM TRADNG")[0], bbm = find("BBM TRADING")[0];
  call({ a: "save", k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 118, rj: 2, why: "Lame / injured" }, { ic: "AM-OWN-CAT", q: 6 }, { ic: "AM-SRV-SHG", cu: bbm, q: 10 }, { ic: "AM-SRV-SHG", cu: dupc, q: 5 }] });
  x = call({ a: "masterCustomerMerge", from: dupc, into: bbm, why: "Same company" });
  ok("merge", x.ok && x.moved === 1, x);
  const am = JSON.parse(st.sheets.Data.data.find(r => r[0] === "am" && String(r[1]).startsWith(d))[2]).rows.filter(r => r.ic === "AM-SRV-SHG");
  ok("merge moves and combines the entries", am.length === 1 && am[0].cu === bbm && am[0].q === 15, am);
  ok("merge updates daily_entry", !st.sheets.daily_entry.data.some(r => r[3] === dupc) && st.sheets.daily_entry.data.some(r => r[3] === bbm && r[1] === "AM-SRV-SHG" && Number(r[4]) === 15));
  ok("merged customer is off with an alias on the one that stays", find("BBM TRADNG")[3] === "N" && find("BBM TRADNG")[10] === bbm && /BBM TRADNG/.test(find("BBM TRADING")[9]));
  x = call({ a: "masterCustomerBulk", codes: [bbm], on: false, why: "Stopped" }); ok("bulk switch off", x.ok && find("BBM TRADING")[3] === "N");
  call({ a: "masterCustomerBulk", codes: [bbm], on: true, why: "Back" });
}
ok("viewer cannot save", !call({ a: "save", k: "offal", d, rows: [] }, "wada").ok);

console.log((fails ? "FAILED: " : "OK: ") + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
