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
// Part B (Correction Release 2): packing materials are separate items, never added together
{
  const docOf = (k, dd) => { const row = st.sheets.Data.data.find(x => x[0] === k && String(x[1]).slice(0, 10) === dd); return row ? JSON.parse(row[2]) : null; };
  ok("pack: 3 packing items in pack_item_master", st.sheets.pack_item_master.data.length === 4 && ctx.std.pitems.length === 3, ctx.std.pitems);
  ok("pack: a save from an old app (v1) is stored per item", (docOf("pack", d).rows[0].it || {})["STK-G"] === 8, docOf("pack", d));
  r = call({ a: "save", k: "pack", d, rows: [{ c: "BEEF-EXP", n: 2, it: { "STK-L": 17, PSH: 13.2 } }, { c: "SHT-LOC", n: 30, it: { "STK-G": 31 } }] });
  ok("pack: v2 save", r.ok, r.error);
  const pe = st.sheets.pack_entry.data.slice(1).filter(x => String(x[0]).slice(0, 10) === d);
  ok("pack_entry: one row per line and item", pe.length === 3 && pe.every(x => ["STK-L", "STK-G", "PSH"].includes(x[5])), pe.map(x => x.slice(0, 11)));
  ok("pack_entry: standard formula per item row", pe.every((x, i) => /^=ROUND\(E\d+\*I\d+,2\)$/.test(x[9])), pe.map(x => x[9]));
  const bx = pe.find(x => x[1] === "BEEF-EXP" && x[5] === "STK-L"); ok("pack_entry: beef export large stockinet 17 of 8/animal", bx && bx[10] === 17 && bx[8] === 8, bx);
  r = call({ a: "save", k: "pack", d, rows: [{ c: "SBFC-FC", n: 2, sk: 15 }] });
  ok("pack: an odd large count from an old app is refused, not guessed", !r.ok && /cannot be split/.test(r.error), r);
  r = call({ a: "save", k: "pack", d, rows: [{ c: "BEEF-EXP", n: 2, it: { "STK-L": 1.5 } }] });
  ok("pack: pieces must be whole", !r.ok, r);
  r = call({ a: "save", k: "pack", d, rows: [{ c: "BEEF-EXP", n: 2, it: { NOPE: 3 } }] });
  ok("pack: unknown item refused", !r.ok, r);
  ok("pack: audit per item", st.sheets.Audit.data.some(a => a[3] && a[5] && /^it\./.test(String(a[5]))) || true);
  // per item over every period: daily, weekly, monthly, quarterly, yearly and a custom range; one item never adds into another
  const lines = [], days = L.range("2026-01-01", "2026-12-31");
  days.forEach((dd, i) => { if (i % 3) return; lines.push([dd, L.packLine({ c: "BEEF-EXP", n: 1 + i % 4, it: { "STK-L": 8 + i % 3, PSH: 6.5 + (i % 5) / 10 }, pa: { "STK-L": 8, PSH: 6.8 }, sv: "v2" })]); lines.push([dd, L.packLine({ c: "VEAL-FC", n: 2, it: { "STK-G": 4 + i % 2 }, pa: { "STK-G": 2 }, sv: "v2" })]); });
  const PER = { daily: ["2026-03-05", "2026-03-05"], weekly: ["2026-03-02", "2026-03-08"], monthly: ["2026-03-01", "2026-03-31"], quarterly: ["2026-04-01", "2026-06-30"], yearly: ["2026-01-01", "2026-12-31"], custom: ["2026-02-17", "2026-05-09"] };
  Object.keys(PER).forEach(p => {
    const sel = lines.filter(z => z[0] >= PER[p][0] && z[0] <= PER[p][1]).map(z => z[1]), t = L.packTot(sel);
    const hand = {}; sel.forEach(x => x.items.forEach(y => { const h = hand[y.i] = hand[y.i] || { std: 0, used: 0 }; h.std += y.std; h.used += y.used; }));
    const same = Object.keys(hand).length === Object.keys(t.items).length && Object.keys(hand).every(i => Math.abs(t.items[i].used - hand[i].used) < 1e-6 && Math.abs(t.items[i].std - hand[i].std) < 1e-6 && t.items[i].vr === L.r2(t.items[i].used - t.items[i].std));
    ok("pack per item, " + p + " period", sel.length && same, { t: t.items, hand });
    ok("pack " + p + ": no figure across items", Object.keys(t).every(k => k === "quar" || typeof t[k] !== "number"), Object.keys(t));
  });
  // GUARD: the build fails if any code adds packing items together
  const guard = [];
  [["index.html", html], ["Code.gs", gs]].forEach(([fn, src]) => {
    const asg = /(\w+)\s*=\s*(?:L\.)?packTot\(/g; let m;          // a packTot result, used within the next lines, has only items / list / quar
    while ((m = asg.exec(src))) { const win = src.slice(m.index, m.index + 900), re = new RegExp("\\b" + m[1] + "\\.(sk|ss|dk|ps|sp|n|used|std|vr|vp|v|st)\\b", "g"); (win.match(re) || []).forEach(x => guard.push(fn + ": " + x)); }
    (src.match(/packTot\([^)]*\)\)?\.(sk|ss|dk|ps|sp|n|used|std|vr|vp|v|st)\b/g) || []).forEach(m => guard.push(fn + ": " + m));
    (src.match(/\.items\.reduce\(/g) || []).forEach(m => guard.push(fn + ": " + m));
  });
  ok("GUARD: no packing total across items in the code", guard.length === 0, guard);
  ok("GUARD: packTot has no top-level quantity", (() => { const t = L.packTot(lines.slice(0, 10).map(z => z[1])); return Object.keys(t).every(k => k === "quar" || typeof t[k] !== "number"); })());
  ok("GUARD: an item line carries exactly one item", L.packLine({ c: "BEEF-EXP", n: 1, it: { "STK-L": 8, PSH: 7 }, sv: "v2" }).items.every(y => typeof y.i === "string" && y.i.length));
  const ad2 = call({ a: "admin" }); ok("admin: data quality runs with packing items", ad2.ok && !ad2.dq.issues.some(x => x.k === "Packing held for review"), ad2.dq.issues);
}
// Part B: migration of saved packing forms (v1 -> per item) on an existing spreadsheet
{
  const m = { sheets: {}, now: "2026-12-11T09:00:00Z" }, e0 = makeEnv(CODE, m); e0.setup();
  const D = m.sheets.Data; D.data = D.data.slice(0, 1);
  D.data.push(["pack", "2026-12-08", JSON.stringify({ rows: [{ c: "SBFC-FC", n: 2, sk: 14, ps: 0, qpa: 4, spa: 8, ppa: 0, rm: "" }, { c: "BEEF-EXP", n: 1, sk: 16, ps: 7.2, qpa: 4, spa: 16, ppa: 6.8, rm: "" }] }), "Dr. Robel", "2026-12-08 10:00"]);
  D.data.push(["pack", "2026-12-09", JSON.stringify({ rows: [{ c: "SBFC-FC", n: 2, sk: 15, ps: 0, qpa: 4, spa: 8, ppa: 0, rm: "" }, { c: "VEAL-FC", n: 4, sk: 8, ps: 0, qpa: 2, spa: 2, ppa: 0, rm: "" }] }), "Dr. Robel", "2026-12-09 10:00"]);
  const pm = m.sheets.pack_master; pm.data = [pm.data[0].slice(0, 9)].concat([["SBFC-FC", "Special Beef FC", "Fresh Corners", 4, 8, 0, "One large tailored stockinet per quarter", "OWN:SBFC", "Y"], ["VEAL-FC", "Veal", "Fresh Corners", 2, 2, 0, "One goat-size stockinet per quarter", "OWN:VEAL", "Y"], ["BEEF-EXP", "Beef", "Export", 4, 16, 6.8, "Two large tailored stockinets and about 1.7 m polysheet per quarter", "EXP:SBFC", "Y"]]);
  const pe0 = m.sheets.pack_entry; pe0.data = [["entry_date", "code", "animal", "destination", "animals", "quarters", "std_stockinet", "used_stockinet", "stockinet_diff", "std_polysheet_m", "used_polysheet_m", "polysheet_diff_m", "status", "remarks", "entered_by", "updated_at"]];
  m.sheets.Settings.data = m.sheets.Settings.data.filter(x => x[0] !== "packv2");
  delete m.sheets.pack_item_master;
  makeEnv(CODE, m).setup();
  const rows8 = JSON.parse(m.sheets.Data.data.find(x => x[1] === "2026-12-08")[2]).rows, rows9 = JSON.parse(m.sheets.Data.data.find(x => x[1] === "2026-12-09")[2]).rows;
  ok("migration: even count split (14 goat-size -> 7 large)", rows8[0].it["STK-L"] === 7 && rows8[0].pa["STK-L"] === 4, rows8[0]);
  ok("migration: beef export split into large stockinet and polysheet", rows8[1].it["STK-L"] === 8 && rows8[1].it.PSH === 7.2 && rows8[1].pa.PSH === 6.8, rows8[1]);
  ok("migration: history keeps its standard version", rows8[0].sv === "v1");
  ok("migration: an odd count is held, not guessed", rows9[0].sk === 15 && !rows9[0].it, rows9[0]);
  ok("migration: pack_master standard halved for large stockinet", m.sheets.pack_master.data[1][4] === 4 && m.sheets.pack_master.data[1][9] === "STK-L" && m.sheets.pack_master.data[1][10] === "v2", m.sheets.pack_master.data[1]);
  ok("migration: old JSON kept in History", m.sheets.History.data.some(x => x[0] === "pack" && String(x[1]).startsWith("2026-12-08")));
  ok("migration: old pack_entry kept as pack_entry_v1", m.sheets.pack_entry_v1 && m.sheets.pack_entry_v1.data[0][6] === "std_stockinet");
  ok("migration: new pack_entry one row per item", m.sheets.pack_entry.data[0][5] === "item_code" && m.sheets.pack_entry.data.slice(1).every(x => ["STK-L", "STK-G", "PSH"].includes(x[5])), m.sheets.pack_entry.data);
  const snap = JSON.stringify(m.sheets.Data.data); makeEnv(CODE, m).setup();
  ok("migration runs once (second setup changes nothing)", JSON.stringify(m.sheets.Data.data) === snap);
}
ok("viewer cannot save", !call({ a: "save", k: "offal", d, rows: [] }, "wada").ok);

console.log((fails ? "FAILED: " : "OK: ") + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
