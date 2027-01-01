// Automatic tests for LUNA Ops. Run: node tests/run.js  (GitHub runs them on every upload: .github/workflows/tests.yml)
// They check the shared calculation module, the server code (in a mock spreadsheet) and the end-to-end save / correct / export path.
const fs = require("fs"), path = require("path"), { makeEnv } = require("./gas-mock.js");
const ROOT = path.join(__dirname, ".."), CODE = path.join(ROOT, "Code.gs");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), gs = fs.readFileSync(CODE, "utf8");
global.RC_WATCH = [];      // 41.2: every request that changes a sheet of the ready copy must mark the copy old
let fails = 0, passes = 0;
const ok = (name, cond, extra) => { if (process.env.TEST_LIST) console.log((cond ? "PASS  " : "FAIL  ") + name); if (cond) passes++; else { fails++; console.log("FAIL  " + name + (extra !== undefined ? "  " + JSON.stringify(extra).slice(0, 300) : "")); } };

// 1. The calculation module is the same in the app and on the server
const blk = s => (s.match(/^var L = \(function[\s\S]*?^\}\)\(\);$/m) || [""])[0];
ok("L module identical in index.html and Code.gs", blk(html) && blk(html) === blk(gs));
// 2. Every script of the web app parses
(html.match(/<script>([\s\S]*?)<\/script>/g) || []).forEach((s, i) => { try { new Function(s.replace(/^<script>|<\/script>$/g, "")); ok("script " + i + " parses", true); } catch (e) { ok("script " + i + " parses", false, String(e)); } });
// 3. Versions match
const av = (html.match(/var APP_VERSION = "([^"]+)"/) || [])[1], sv = (gs.match(/^var VERSION = "([^"]+)"/m) || [])[1];
ok("app and server version match (a 3rd number is an app-only fix)", av && sv && av.split(".").slice(0, 2).join(".") === sv, [av, sv]);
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
  { k: "order", d, rows: [{ ic: "RS-OWN-VEAL", ch: "FC", q: 4 }, { ic: "RS-OWN-VEAL-KG", ch: "FC", q: 120 }, { ic: "RS-OWN-LGOT", ch: "FC", q: 400 }, { ic: "RS-OWN-LGOT-PCS", ch: "FC", q: 40 }] },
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
r = call({ a: "save", k: "offal", d, rows: [{ c: "VHRT", pcs: 4, kg: 0.2 }] });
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
  call({ a: "save", k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 118, rj: 2, why: "Lame / injured" }, { ic: "AM-OWN-CAT", q: 6 }, { ic: "AM-SRV-SHG", cu: bbm, q: 10 }, { ic: "AM-SRV-SHG", cu: dupc, q: 5 }], why: "Recount" });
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
  r = call({ a: "save", k: "pack", d, rows: [{ c: "BEEF-EXP", n: 2, it: { "STK-L": 18, PSH: 13.2 } }, { c: "SHT-LOC", n: 30, it: { "STK-G": 31 } }] });
  ok("pack: correction audited per item (it.STK-L 17 -> 18)", r.ok && st.sheets.Audit.data.some(x => x[4] === "BEEF-EXP" && x[5] === "it.STK-L" && String(x[6]) === "17" && String(x[7]) === "18"), st.sheets.Audit.data.slice(-4));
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
// Part C (Correction Release 2): the Clean look. Training is a permanent tab, tokens match the CSS, contrast meets AA
{
  const app = (html.match(/<script>([\s\S]*?)<\/script>/g) || []).map(x => x.slice(8, -9)).find(x => /var UI_TOKENS = /.test(x)) || "";
  const grab = (name) => { const m = app.match(new RegExp("  (?:var|function) " + name + "[\\s\\S]*?\\n  };?\\n")); return m ? m[0] : ""; };
  const T = new Function(grab("UI_TOKENS") + grab("uiContrast") + grab("uiPairs") + ";return { UI_TOKENS: UI_TOKENS, uiPairs: uiPairs };")();
  const nav = (app.match(/function navItems\(\) \{([^}]*)\}/) || [])[1] || "";
  ok("UI: Training is a permanent tab of the bottom bar", /\["train", "more"\]/.test(nav) && !/X\.\w+ \? \["train"/.test(nav), nav);
  ok("UI: the bottom bar has at most 5 items", (nav.match(/"(today|forms|reports|train|more)"/g) || []).length <= 5, nav);
  ok("UI: every old tab is still reachable (Team, Stock, Admin under More)", /IN_MORE = \{ team: 1, stock: 1, admin: 1 \}/.test(app) && /function moreTab/.test(app));
  ok("UI 28.0: LUNA is the default look, a phone on the old default moves to it once", /THEME = store\("theme"\) \|\| \{ look: "luna"/.test(app) && /THEME\.look === "clean" && !store\("theme28"\)/.test(app));
  ok("UI 30.0: calm product-page look with Apple system colours, no guilloche anywhere, floating tab bar", !/28\.1: an ERP dashboard layout/.test(html) && /body\.luna \.tabbar \{ left: 50%/.test(html) && !/guilloche[-a-z]*\.png/.test(html) && !/guilloche/.test(fs.readFileSync(__dirname + "/../sw.js", "utf8")) && /body\.luna \.hero-hd \{ background: transparent/.test(html) && /--eb:#0066CC/.test(html) && /classList\.toggle\("luna", THEME\.look === "luna"\)/.test(app) && ["guilloche-band.png", "guilloche-band-dark.png", "guilloche-rosette.png"].every(f => !fs.existsSync(__dirname + "/../" + f)));
  ok("UI 29.0: reports lead with key figures and what they mean, full tables stay one tap away and open for printing", /function repInsight\(days, get\)/.test(app) && /Show the full briefing/.test(app) && /Show the full tables/.test(app) && /addEventListener\("beforeprint", openAllMore\)/.test(app) && /openAllMore\(\); window\.print\(\)/.test(app));
  ok("UI 28.0: the LUNA look builds on the Clean rules and is in the theme menu", /classList\.toggle\("clean", THEME\.look === "clean" \|\| THEME\.look === "luna"\)/.test(app) && /"luna\|light"/.test(app) && /body\.luna \{ --surface/.test(html));
  {
    const hx = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), lum = c => { const l = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
    const cr = (f, b, a) => { let F = hx(f); const B = hx(b); if (a !== undefined) F = F.map((v, i) => v * a + B[i] * (1 - a)); const x = lum(F), y = lum(B); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const pairs = [["0B1F3A", "FFFFFF"], ["0B1F3A", "F5F7FA"], ["0B1F3A", "F5F7FA", 0.72], ["FFFFFF", "0076A8"], ["0076A8", "FFFFFF"], ["C62A21", "FFFFFF"], ["21803A", "FFFFFF"], ["9A5B00", "FFFFFF"], ["0076A8", "EEF6FA"],
      ["EAF0F7", "111C2C"], ["EAF0F7", "0A1220", 0.72], ["0A1220", "5DB7DE"], ["FF8A80", "111C2C"], ["74CF83", "111C2C"], ["F5B54A", "111C2C"], ["0076A8", "F5F7FA"], ["5DB7DE", "0A1220"], ["52627A", "FFFFFF"],
      ["1D1D1F", "F5F5F7"], ["6E6E73", "FFFFFF"], ["6E6E73", "F5F5F7"], ["0066CC", "FFFFFF"], ["0066CC", "F5F5F7"], ["FFFFFF", "0066CC"], ["1E7B34", "FFFFFF"], ["C93400", "FFFFFF"], ["D70015", "FFFFFF"], ["F5F5F7", "1C1C1E"], ["A1A1A6", "1C1C1E"], ["A1A1A6", "000000"], ["2997FF", "1C1C1E"], ["2997FF", "000000"], ["30D158", "1C1C1E"], ["FF9F0A", "1C1C1E"], ["FF453A", "1C1C1E"], ["A1A1A6", "2C2C2E"]];
    const low = pairs.filter(p => cr(p[0], p[1], p[2]) < 4.5);
    ok("UI 28.0: every LUNA text colour passes 4.5:1 on its background (light and dark)", !low.length, low.map(p => p.join("/") + " " + cr(p[0], p[1], p[2]).toFixed(2)));
  }
  const css = (html.match(/body\.clean \{[^}]*\}/) || [""])[0], cssD = (html.match(/body\.clean\.dark \{[^}]*\}/) || [""])[0], tk = T.UI_TOKENS;
  [["--surface", tk.light.surface, css], ["--card", tk.light.card, css], ["--ink", tk.light.text, css], ["--eb", tk.light.primary, css], ["--navy", tk.light.slate, css], ["--tan", tk.light.secondary, css], ["--red", tk.light.alert, css],
   ["--surface", tk.dark.surface, cssD], ["--card", tk.dark.card, cssD], ["--ink", tk.dark.text, cssD], ["--eb", tk.dark.primary, cssD], ["--tan", tk.dark.secondary, cssD], ["--red", tk.dark.alert, cssD]]
    .forEach(([v, hex, c]) => ok("UI token " + v + " = #" + hex + (c === cssD ? " (dark)" : ""), new RegExp(v + ":#" + hex + ";", "i").test(c), c.slice(0, 120)));
  ok("UI: surfaces as specified", tk.light.surface === "FBFBF9" && tk.dark.surface === "0E0F0D" && tk.light.text === "111311" && tk.dark.text === "F2F2EE" && tk.light.text2 === 0.7 && tk.light.text3 === 0.55);
  ok("UI: CSS secondary text 70% / tertiary 55%", /--ink2:rgba\(17,19,17,\.70\)/.test(css) && /--ink-ter:rgba\(17,19,17,\.55\)/.test(css) && /--ink2:rgba\(242,242,238,\.70\)/.test(cssD));
  ok("UI: type scale 34/28/22/17/17/15/13", JSON.stringify(tk.type.map(x => x[0])) === "[34,28,22,17,17,15,13]" && /--t-large:2\.125rem; --t-1:1\.75rem; --t-2:1\.375rem; --t-head:1\.0625rem; --t-body:1\.0625rem; --t-sub:\.9375rem; --t-foot:\.8125rem/.test(css));
  ["light", "dark"].forEach(m => T.uiPairs(m).forEach(p => ok("contrast " + m + ": " + p.n + " " + p.r.toFixed(2) + ":1 (needs " + p.need + ")", p.ok)));
  ok("UI: light 55% is never a text colour", !/body\.clean[^{]*\{[^}]*(?<!-)color: var\(--ink-ter\)/.test(html.replace(/\.go \{ color: var\(--ink-ter\)/g, "")));
  ok("UI: no gradients in the Clean look", !/body\.clean[^{]*\{[^}]*gradient\(/.test(html));
  const sha = x => require("crypto").createHash("sha256").update(x).digest("hex"), lg = n => (html.match(new RegExp("var " + n + ' = "([^"]+)"')) || [])[1] || "";
  ok("UI: logos untouched (LOGO, ICON, icon files)", sha(lg("LOGO")) === "ee871201af57114ca1c0cd0d3ec85db74d8ead7047bd5f8e8e80e2ec32d80379" && sha(lg("ICON")) === "c1a499c08007244e265c7312e4d893d425d15373852bcd7177cd8aa03693304f" &&
    sha(fs.readFileSync(path.join(ROOT, "icon-192.png"))) === "1e5886a659eb471ec29d4bb21ce8f3a8131908c9738b96663ee0b2e34ce0b14d" && sha(fs.readFileSync(path.join(ROOT, "icon-512.png"))) === "58b5cfd3543332b3627ca76eab4042df85811af79c37d77a80493769aa9513a9");
}
ok("viewer cannot save", !call({ a: "save", k: "offal", d, rows: [] }, "wada").ok);
{
  // Products: Dr. Robel keeps the product list for Reservation, Production and Offal Yield
  const ren = call({ a: "masterItem", p: "VEAL", st: "PR", nm: "Veal Carcass FC" }, "robel");
  ok("products: Dr. Robel renames a product (code stays)", ren.ok && ren.items.filter(r => /^(RS|PR)-OWN-VEAL/.test(r[0])).every(r => r[3] === "Veal Carcass FC"), ren.error);
  ok("products: a rename shows in Reservation and Production at once (same code)", call({ a: "ctx" }, "tadele").ctx.items.filter(r => r[0] === "RS-OWN-VEAL" || r[0] === "PR-OWN-VEAL").every(r => r[3] === "Veal Carcass FC"));
  ok("products: past entries keep their product", call({ a: "export", d1: d, d2: d }, "tadele").docs["prod|" + d].rows.some(r => /PR-OWN-VEAL/.test(r.ic)));
  call({ a: "masterItem", p: "VEAL", st: "PR", nm: "Veal" }, "robel");
  ok("products: others cannot change products", !call({ a: "masterItem", p: "VEAL", st: "PR", nm: "X Veal" }, "sinidu").ok && !call({ a: "masterItem", p: "GOT", st: "LA", nm: "Goats" }, "robel").ok);
  const oa = call({ a: "masterOffal", nm: "Veal Spleen", an: "Veal", std: "0.31", unit: "KG" }, "robel");
  ok("offal products: Dr. Robel adds one", oa.ok && oa.std.offal.some(r => r[1] === "Veal Spleen" && r[3] === 0.31 && r[5] === "Y"), oa.error);
  const oe = call({ a: "masterOffal", c: "VLIV", std: "0.9" }, "robel");
  ok("offal products: a new standard gets its own version", oe.ok && oe.std.offal.some(r => r[0] === "VLIV" && r[3] === 0.9 && /^v\d{6}$/.test(r[7])), oe.std && oe.std.offal.find(r => r[0] === "VLIV"));
  ok("offal products: saved lines keep their old standard", call({ a: "export", d1: d, d2: d }, "tadele").docs["offal|" + d].rows.filter(r => r.c === "VLIV").every(r => r.std !== 0.9));
  ok("offal products: switch off hides it", call({ a: "masterOffal", c: "VLIV", on: false }, "robel").std.offal.some(r => r[0] === "VLIV" && r[5] === "N"));
  call({ a: "masterOffal", c: "VLIV", on: true }, "robel");
  ok("offal products: others cannot change them", !call({ a: "masterOffal", c: "VLIV", std: "2" }, "sinidu").ok);
  // 27.0: master data keeps its history (old and new value) and is archived, never deleted
  {
    const hP = call({ a: "masterHistory", form: "Product", c: "VEAL" });
    ok("27 masters: a product rename is in the history with old and new name", hP.ok && hP.hist.some(h => h[2] === "name" && h[3] === "Veal Carcass FC" && h[4] === "Veal"), hP);
    const hO = call({ a: "masterHistory", form: "Offal product", c: "VLIV" });
    ok("27 masters: an offal standard change and switch off are in the history", hO.ok && hO.hist.some(h => h[2] === "standard per animal" && h[4] === "0.9") && hO.hist.some(h => h[2] === "active" && h[4] === "N"), hO.hist);
    ok("27 masters: an unknown list is refused", !call({ a: "masterHistory", form: "Users", c: "x" }).ok);
    const pk = call({ a: "masterPackItem", nm: "Carton 20 kg", cat: "Carton", unit: "pcs", spec: "60x40x20" });
    ok("27 packing: the admin adds a packing material with its own code", pk.ok && /^PK-/.test(pk.c) && pk.std.pitems.some(r => r[0] === pk.c && r[1] === "Carton 20 kg" && r[5] === "Y"), pk);
    ok("27 packing: a duplicate material is refused", !call({ a: "masterPackItem", nm: "carton 20 KG", unit: "pcs" }).ok);
    ok("27 packing: the unit of a material cannot change", /cannot change/.test(call({ a: "masterPackItem", c: pk.c, unit: "kg" }).error || ""));
    ok("27 packing: others cannot change packing materials", !call({ a: "masterPackItem", c: pk.c, nm: "Box" }, "sinidu").ok);
    const off = call({ a: "masterPackItem", c: pk.c, on: false, why: "Supplier stopped it" });
    ok("27 packing: switching off archives it; the row stays", off.ok && off.std.pitems.some(r => r[0] === pk.c && r[5] === "N"));
    const hk = call({ a: "masterHistory", form: "Packing material", c: pk.c });
    ok("27 packing: added and archived are in the history with the reason", hk.hist.some(h => h[2] === "added") && hk.hist.some(h => h[2] === "active" && h[3] === "Y" && h[4] === "N" && /Supplier/.test(h[5])), hk.hist);
    const ln = L.PACKS()[0];
    const pl = call({ a: "masterPackLine", c: ln.c, ppa: "2.5", why: "New polysheet size" });
    const row = pl.std && pl.std.pack.find(r => String(r[0]).toUpperCase() === ln.c);
    ok("27 packing: a new standard per animal gets its own version and is in the history", pl.ok && row && row[5] === 2.5 && /^v\d{6}$/.test(row[10]) && call({ a: "masterHistory", form: "Packing standard", c: ln.c }).hist.some(h => h[2] === "polysheet m per animal" && h[4] === "2.5"), [pl.error, row]);
    ok("27 packing: saving with nothing changed changes nothing", /Nothing changed/.test(call({ a: "masterPackLine", c: ln.c }).msg || ""));
  }
  ok("offal products: a duplicate name is refused", !call({ a: "masterOffal", nm: "veal spleen", an: "Veal", std: "1" }, "robel").ok);
  ok("production: the Kitchen boxes are gone from the form (old Kitchen numbers still show)", /function prodChans\(it, res\)/.test(html) && /c\[0\] !== "KIT" \|\| has\("KIT"\)/.test(html));
  ok("excel: a Read me sheet comes first, lists every sheet with units, and names stay the same (formulas refer to them)",
    /function readMe\(wb, prog, d1, d2, logo, val\)/.test(html) && /readMe\(wb, prog, d1, d2, logo, VAL\);/.test(html) &&
    ["Dashboard", "Daily", "Weekly", "Plan vs Actual", "Livestock & AM", "Offal Yield", "Packing Material", "Dispatch & Stock", "daily_entry", "item_master"].every(function (n) { return html.indexOf('["' + n + '", "') >= 0 && html.indexOf('addWorksheet("' + n + '"') >= 0; }));
  ok("excel 26.0: management sheets exist and the guide lists them in the section order", ["Liver Inspection", "Condemnation", "Production Manager Remarks", "Remarks & Exceptions", "Corrective Actions"].every(function (n) { return html.indexOf('addWorksheet("' + n + '"') >= 0; }) &&
    (function () { var o = ["Dashboard", "Receiving", "Livestock & AM", "Plan vs Actual", "Post Mortem", "Liver Inspection", "Offal Yield", "Condemnation", "Stock Balance", "Dispatch & Stock", "Production Manager Remarks", "Remarks & Exceptions"], g = html.slice(html.indexOf("var GUIDE = ["), html.indexOf("function readMe(")), last = -1;
      return o.every(function (n) { var i = g.indexOf('["' + n + '", "'); var r = i > last; last = i; return r; }); })() && /Validation: /.test(html) && /"Generated "/.test(html));
  ok("excel 26.0: the export carries 7 days before the period (liver baselines)", /lo = L\.addDays\(d1, -7\)/.test(gs));
  ok("excel: report headers carry the unit in brackets; data sheets keep their code headers", (function () {
    var m = /function unitHead\(h\) \{[\s\S]*?\n  \}/.exec(html), H = /var HEADS = (\{[\s\S]*?\});/.exec(html); if (!m || !H) return false;
    var unitHead = new Function("HEADS", m[0] + "; return unitHead;")(eval("(" + H[1] + ")"));
    return unitHead("Reserved kg") === "Reserved (kg)" && unitHead("Rejected %") === "Rejected (%)" && unitHead("Available hd (day before)") === "Available (hd, day before)" &&
      unitHead("item_code") === "item_code" && unitHead("Std kg") === "Standard (kg)";
  })());
}
{
  // Dr. Robel's daily management note, seen in the private briefings
  const N = { secs: [{ cu: "Luna", t: "EXP", rows: [{ p: "GOAT", pcs: 200, kg: 1928.1, xk: 1500 }] }, { cu: "Mirra", t: "EXP", rows: [{ p: "GOAT", pcs: 164, kg: 1520.6 }] },
    { cu: "Fortune", t: "EXP", rows: [{ p: "GOAT", pcs: 344, kg: 3040.2 }, { p: "LGOT", pcs: 2, kg: 17.2 }] },
    { cu: "Fresh Corner", t: "FC", rows: [{ p: "MUTN", pcs: 60, kg: 543.6 }, { p: "SBFC", pcs: 2, kg: 429.2 }, { p: "AGED", pcs: 1, kg: 254.1 }, { p: "VEAL", pcs: 6, kg: 480.6 }] }], rm: "" };
  const c = L.mnoteCalc(L.mnoteClean(N).note);
  ok("note: Fortune net 342 pcs 3023 kg", c.secs[2].net.pcs === 342 && c.secs[2].net.kg === 3023);
  ok("note: net pieces per species (goat 706, mutton 60, beef 3, veal 6)", c.sp.Goat.pcs === 706 && c.sp.Mutton.pcs === 60 && c.sp.Beef.pcs === 3 && c.sp.Veal.pcs === 6, c.sp);
  ok("note: overall 8196.4 kg gross, 17.2 deducted, 8179.2 net (local not counted twice)", c.gross.kg === 8196.4 && c.ded.kg === 17.2 && c.net.kg === 8179.2, [c.gross, c.ded, c.net]);
  ok("note: Luna export / FC split", /1500\.0 kg export, 428\.1 kg FC/.test(L.mnoteText("2026-12-10", L.mnoteClean(N).note)));
  const NC = L.mnoteClean(Object.assign({}, N, { ch: ["Chiller 2 down for 3 hours", "", "Late truck from Fortune"] })).note;
  ok("note: daily challenges kept as a list (blank lines dropped) and shown", NC.ch.length === 2 && /Challenges:\n1\. Chiller 2 down for 3 hours\n2\. Late truck from Fortune/.test(L.mnoteText(d, NC)));
  {  // 22.6: Tadele's own layout, lots, local deducted, mixed-species net, FC block
    const T6 = L.mnoteClean({ secs: [{ cu: "Homeside", t: "EXP", rows: [{ p: "GOAT", pcs: 233, kg: 1733.7 }] }, { cu: "Homeside", t: "EXP", rows: [{ p: "GOAT", pcs: 273, kg: 2564.2 }, { p: "LGOT", pcs: 2, kg: 12.4 }] },
      { cu: "BBM", t: "EXP", rows: [{ p: "GOAT", pcs: 172, kg: 1567.2 }, { p: "LGOT", pcs: 5, kg: 60 }] }, { cu: "Fortune", t: "EXP", rows: [{ p: "GOAT", pcs: 365, kg: 3375 }, { p: "LGOT", pcs: 6, kg: 68.4 }, { p: "MUTN", pcs: 30, kg: 307.6 }] },
      { cu: "FC", t: "FC", rows: [{ p: "MUTN", pcs: 35, kg: 267 }, { p: "VEAL", pcs: 10, kg: 447.9 }, { p: "BEEF", pcs: 1, kg: 198.9 }] }], ch: ["Chiller 2 down"] }).note;
    const tx = L.mnoteText("2026-12-11", T6);
    ok("note: reads like the plant's message (date, lots 1.1/1.2, local, Net, FC, challenges)", tx === ["11/12/26", "Export:", "", "1. Homeside:", "1.1 233 pcs Goat 1733.7 kg", "1.2 273 pcs Goat 2564.2 kg", "    2 pcs local 12.4 kg", "    Net: 271 pcs 2551.8 kg",
      "", "2. BBM", "    172 pcs Goat 1567.2 kg", "    5 pcs local 60.0 kg", "    Net: 167 pcs 1507.2 kg", "", "3. Fortune", "    365 pcs Goat 3375.0 kg", "    6 pcs local 68.4 kg", "    30 pcs Mutton 307.6 kg", "    Net: 389 pcs (Goat and Mutton) 3614.2 kg",
      "", "FC", "    Mutton 35 pcs 267.0 kg", "    Veal 10 pcs 447.9 kg", "    Beef 1 pcs 198.9 kg", "", "Challenges:", "1. Chiller 2 down"].join("\n"), tx);
  }
  ok("note: challenges alone can be saved", !L.mnoteClean({ secs: [], ch: ["Power cut"] }).err);
  ok("note: export kg cannot exceed the kg", !!L.mnoteClean({ secs: [{ cu: "Luna", t: "EXP", rows: [{ p: "GOAT", pcs: 1, kg: 10, xk: 11 }] }] }).err);
  ok("note: Dr. Robel saves (with challenges)", call({ a: "mnoteSave", d, note: Object.assign({}, N, { ch: ["Chiller 2 down for 3 hours"] }) }, "robel").ok && /Chiller 2/.test(JSON.stringify(call({ a: "brief", w: "day", d }, "tadele").mnotes)));
  ok("note: others cannot save", !call({ a: "mnoteSave", d, note: N }, "henok").ok && !call({ a: "mnoteSave", d, note: N }, "wada").ok);
  ok("note: a viewer cannot read it", !call({ a: "mnoteGet", d }, "wada").ok);
  ok("note: Dr. Robel sees the card, others do not", call({ a: "ctx" }, "robel").ctx.mnote === true && call({ a: "ctx" }, "sinidu").ctx.mnote === false);
  const b1 = call({ a: "brief", w: "day", d }, "henok"), b2 = call({ a: "brief", w: "week", d }, "tadele");
  ok("note: in the daily briefing and the weekly meeting report", b1.mnotes && b1.mnotes[d] && b1.mnotes[d].by === "Dr. Robel" && b2.mnotes && b2.mnotes[d]);
  ok("note: saving again replaces it (one per day)", call({ a: "mnoteSave", d, note: N }, "robel").ok && st.sheets.MgmtNotes.data.filter(r => String(r[0]) === d).length === 1);
  // 22.5: before the server knows the note it travels as private messages; parts join again, and the new server copies it once
  const J = JSON.stringify(L.mnoteClean(Object.assign({}, N, { ch: ["Power cut 2 hours"] })).note), half = Math.ceil(J.length / 2);
  const msg = (st0, i, n, part, from) => ({ topic: "mn|" + d + "|" + st0 + "|" + i + "|" + n, kind: "text", text: "📝 Daily management note. MN:" + part, from: from || "robel", fromNm: "Dr. Robel", at: "2026-12-10 18:00" });
  const got = L.mnFromMsgs([msg(5, 2, 2, J.slice(half)), msg(5, 1, 2, J.slice(0, half)), { topic: "", kind: "text", text: "hello" }]);
  ok("note via messages: parts in any order are joined, other messages ignored", got[d] && got[d].note.ch[0] === "Power cut 2 hours" && Object.keys(got).length === 1);
  ok("note via messages: a missing part is skipped, the newest save wins", !L.mnFromMsgs([msg(6, 1, 2, J.slice(0, half))])[d] &&
    L.mnFromMsgs([msg(5, 1, 1, J), msg(9, 1, 1, JSON.stringify({ secs: [], ch: ["newer"] }))])[d].note.ch[0] === "newer");
  const s6 = { sheets: JSON.parse(JSON.stringify(st.sheets)), now: st.now };
  Object.keys(s6.sheets).forEach(n => Object.setPrototypeOf(s6.sheets[n], Object.getPrototypeOf(st.sheets[n])));
  const c6 = (o, u) => JSON.parse(makeEnv(CODE, s6).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "robel", pin: "1234" }, o)) } }).s);
  ok("note via messages: an old server accepts the parts as private messages", c6({ a: "msgSend", kind: "text", to: "tadele", topic: "mn|" + d + "|7|1|2", text: "x MN:" + J.slice(0, half) }).ok && c6({ a: "msgSend", kind: "text", to: "tadele", topic: "mn|" + d + "|7|2|2", text: "x MN:" + J.slice(half) }).ok);
  s6.sheets.MgmtNotes.data = s6.sheets.MgmtNotes.data.slice(0, 1);
  s6.sheets.Settings.data = s6.sheets.Settings.data.filter(r => r[0] !== "mnmsg" && r[0] !== "setupv");
  if (s6.cache) delete s6.cache.setupv;       // the script cache lasts between requests (as on Google), so the update check is asked again
  c6({ a: "ctx" }, "tadele");
  const b6 = c6({ a: "brief", w: "day", d }, "tadele");
  ok("note via messages: the new server copies it into MgmtNotes once and the briefing shows it", s6.sheets.MgmtNotes.data.length === 2 && b6.mnotes && b6.mnotes[d] && b6.mnotes[d].note.ch[0] === "Power cut 2 hours" && s6.sheets.Settings.data.some(r => r[0] === "mnmsg"));
  c6({ a: "ctx" }, "tadele"); ok("note via messages: copied only once", s6.sheets.MgmtNotes.data.length === 2);
  ok("note: the app writes it on any server and hides the parts from the chat", /function canMn\(\)/.test(html) && /mnOld\(\) && \(!!X\.su \|\| MN_OLD_BY/.test(html) && /function chatOnly\(list\)/.test(html) && (html.match(/TM\.list = j\.list;/g) || []).length === 0);
  ok("briefing (34.0): plain sentences, no ante mortem, a short follow-up list", /function briefBuild\(j\)[\s\S]*?To follow up/.test(html) && !/at ante mortem: /.test(html) && !/"Key performance indicators"/.test(html));
}
{
  // Dr. Gebeyehu: Ante Mortem only (also when his Users row said more), enforced by the server
  const s5 = { sheets: JSON.parse(JSON.stringify(st.sheets)), now: st.now };
  Object.keys(s5.sheets).forEach(n => Object.setPrototypeOf(s5.sheets[n], Object.getPrototypeOf(st.sheets[n])));
  s5.sheets.Users.data.forEach(r => { if (r[0] === "gebeyehu") { r[4] = "all"; r[6] = "yes"; } });
  s5.sheets.Settings.data = s5.sheets.Settings.data.filter(r => r[0] !== "v23roles" && r[0] !== "setupv");
  const c5 = (o, u) => JSON.parse(makeEnv(CODE, s5).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "gebeyehu", pin: "1234" }, o)) } }).s);
  const g = c5({ a: "ctx" }).ctx;
  ok("Dr. Gebeyehu sees only Ante Mortem and Post Mortem", g && JSON.stringify(g.k) === '["am","pm"]' && !g.su, g && [g.k, g.su]);
  ok("Dr. Gebeyehu cannot save another form (server)", !c5({ a: "save", k: "lv", d: y, rows: [{ ic: "LA-OWN-GOT", q: 5 }] }).ok && !c5({ a: "save", k: "prod", d, rows: [{ ic: "PR-OWN-VEAL", ch: "FC", q: 1 }] }).ok);
  ok("the role change is applied once and logged", s5.sheets.Settings.data.some(r => r[0] === "v23roles") && s5.sheets.Log.data.some(r => /Role changed \(v23\)/.test(r[2])));
  // rejection cases: several at once, each counted, Other typed, no Pregnant
  const sv1 = c5({ a: "save", k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 100, rj: 4, rc: [["Sick / fever", 2], ["Other: foot rot", 1], ["Emaciated", 1]] }], why: "Recount" });
  ok("am: several cases saved with their counts", sv1.ok, sv1.error);
  const doc = c5({ a: "export", d1: d, d2: d }, "tadele").docs["am|" + d].rows.find(r => r.ic === "AM-OWN-SHG");
  ok("am: cases stored per case and readable as text", doc && JSON.stringify(doc.rc) === '[["Sick / fever",2],["Other: foot rot",1],["Emaciated",1]]' && /Other: foot rot 1/.test(doc.why), doc);
  ok("am: cases must add up to the rejected heads", !c5({ a: "save", k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 100, rj: 4, rc: [["Sick / fever", 2]] }] }).ok);
  ok("am: Pregnant is no longer accepted as a case", !c5({ a: "save", k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 100, rj: 1, rc: [["Pregnant", 1]] }] }).ok && L.REASONS.indexOf("Pregnant") < 0);
  ok("am: Other must be typed", !c5({ a: "save", k: "am", d, rows: [{ ic: "AM-OWN-SHG", q: 100, rj: 1, rc: [["Other: ", 1]] }] }).ok);
  ok("am: an old line (one reason) still reads, also Pregnant", JSON.stringify(L.rcOf({ rj: 3, why: "Pregnant" })) === '[["Pregnant",3]]');
  const pl = L.plan(d, (k, x) => { const m = c5({ a: "export", d1: d, d2: d }, "tadele").docs[k + "|" + x]; return m ? m.rows : null; });
  const hd = pl.heads.find(h => h.cases && h.cases["Other: foot rot"]);
  ok("am: reports count heads per case", hd && hd.cases["Sick / fever"] === 2 && hd.cases.Emaciated === 1, hd && hd.cases);
}
// Correction 3: online updates, offal per item, private briefings
{
  const av2 = (html.match(/var APP_VERSION = "([^"]+)"/) || [])[1];
  ok("online: version.json matches the app version", JSON.parse(fs.readFileSync(path.join(ROOT, "version.json"), "utf8")).v === av2);
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  ok("online: the page is always fetched fresh and version.json is never cached", /fetch\(e\.request, \{ cache: "no-store" \}\)/.test(sw) && /version\\\.json\$\/\.test\(u\.pathname\)\) return;/.test(sw));
  ok("online: the app checks for a new release and reloads itself", /fetch\("version\.json\?t=" \+ Date\.now\(\), \{ cache: "no-store" \}\)/.test(html) && /visibilitychange/.test(html) && /location\.reload\(\)/.test(html));
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, "appsscript.json"), "utf8"));
  ok("online: appsscript.json allows the server to update itself", ["script.projects", "script.deployments", "script.external_request", "spreadsheets", "drive", "script.send_mail", "script.scriptapp"].every(x => man.oauthScopes.some(s => s.endsWith("/" + x))) && man.webapp.access === "ANYONE_ANONYMOUS" && man.timeZone === "Africa/Addis_Ababa");
  // the server runs its one-time migrations by itself after new code is put in place (no "Run setup")
  const s3 = { sheets: JSON.parse(JSON.stringify(st.sheets)), now: st.now };
  s3.sheets.Settings.data.forEach(r => { if (r[0] === "setupv") r[1] = "21.0"; });
  ["Users"].forEach(n => Object.setPrototypeOf(s3.sheets[n], Object.getPrototypeOf(st.sheets[n])));
  Object.keys(s3.sheets).forEach(n => Object.setPrototypeOf(s3.sheets[n], Object.getPrototypeOf(st.sheets[n])));
  const c3 = JSON.parse(makeEnv(CODE, s3).doPost({ postData: { contents: JSON.stringify({ a: "ctx", u: "tadele", pin: "1234" }) } }).s);
  ok("online: first request after new code runs the migrations", c3.ok && s3.sheets.Settings.data.some(r => r[0] === "setupv" && r[1] === sv) && s3.sheets.Log.data.some(r => /Updated to/.test(r[2])), s3.sheets.Settings.data.filter(r => r[0] === "setupv"));
  ok("online: the hourly self-update trigger is created", (s3.triggers || []).indexOf("serverAutoUpdate") >= 0, s3.triggers);
  // the server takes the newest Code.gs from GitHub and moves the SAME deployment to it
  const calls = [], newCode = gs.replace(/^var VERSION = "[^"]+"/m, 'var VERSION = "99.0"');
  const resp = (c, t) => ({ getResponseCode: () => c, getContentText: () => typeof t === "string" ? t : JSON.stringify(t) });
  const s4 = { sheets: s3.sheets, now: st.now, fetch: (u, o) => {
    const m = (o.method || "get").toLowerCase(); calls.push([m, u.replace(/\?t=\d+/, ""), o.payload ? JSON.parse(o.payload) : null]);
    if (/raw\.githubusercontent.*Code\.gs/.test(u)) return resp(200, s4.code || newCode);
    if (/raw\.githubusercontent.*appsscript\.json/.test(u)) return resp(200, man);
    if (s4.deny) return resp(403, { error: { message: "Apps Script API has not been used in project" } });
    if (/\/content$/.test(u) && m === "get") return resp(200, { files: [{ name: "Code", type: "SERVER_JS", source: gs }, { name: "appsscript", type: "JSON", source: JSON.stringify({ timeZone: "Africa/Addis_Ababa", oauthScopes: ["https://www.googleapis.com/auth/userinfo.email"] }) }] });
    if (/\/content$/.test(u)) return resp(200, {});
    if (/\/versions$/.test(u)) return resp(200, { versionNumber: 7 });
    if (/\/deployments$/.test(u)) return resp(200, { deployments: [{ deploymentId: "HEADID", deploymentConfig: {} }, { deploymentId: "D1", deploymentConfig: { versionNumber: 5 } }] });
    if (/\/deployments\//.test(u)) return resp(200, {});
    return resp(404, "");
  } };
  const up = makeEnv(CODE, s4).serverAutoUpdate();
  const put = calls.find(c => c[0] === "put" && /\/content$/.test(c[1])), dep = calls.filter(c => c[0] === "put" && /\/deployments\//.test(c[1]));
  const mf = put && JSON.parse(put[2].files.find(f => f.name === "appsscript").source);
  ok("online: server update puts the new code in the project", up.ok && put && /var VERSION = "99\.0"/.test(put[2].files.find(f => f.name === "Code").source), up);
  ok("online: server update keeps the project's permissions and adds the new ones", mf && mf.oauthScopes.indexOf("https://www.googleapis.com/auth/userinfo.email") >= 0 && mf.oauthScopes.some(s => /script\.deployments$/.test(s)), mf);
  ok("online: the same deployment (same address) moves to the new version; HEAD untouched", dep.length === 1 && /\/deployments\/D1$/.test(dep[0][1]) && dep[0][2].deploymentConfig.versionNumber === 7, dep);
  calls.length = 0; s4.code = gs;
  const same = makeEnv(CODE, s4).serverAutoUpdate();
  ok("online: nothing is changed when the server is already up to date", same.ok && same.note === "already up to date" && !calls.some(c => c[0] === "put"), same);
  s4.deny = true; s4.code = newCode;
  const den = makeEnv(CODE, s4).serverAutoUpdate();
  ok("online: a missing permission is reported in plain words", !den.ok && /Apps Script API/.test(den.need || ""), den);
  const bad = makeEnv(CODE, Object.assign({}, s4, { deny: false, code: "<html>oops</html>" })).serverAutoUpdate();
  ok("online: a broken download is never installed", !bad.ok, bad);
}
{
  // offal: every item on its own, never one combined figure
  const lines = [{ c: "VLIV", pcs: 6, kg: 8.5, std: 0.82 }, { c: "VHRT", pcs: 6, kg: 4.1, std: 0.8 }, { c: "VLIV", pcs: 2, kg: 1.4, std: 0.82 }].map(L.offalLine), t = L.offalTot(lines);
  ok("offal: totals are per item only", Object.keys(t).every(k => k === "n" || typeof t[k] !== "number") && t.list.length === 2 && t.items.VLIV.kg === 9.9 && t.items.VLIV.pcs === 8, t);
  ok("offal: each item's yield is its own actual / its own standard", Math.abs(t.items.VHRT.y - 4.1 / L.r2(6 * 0.8)) < 1e-9);
  // 38.0 (Tadele): liver on actual figures only
  const lv = L.offalLine({ c: "VLIV", pcs: 6, kg: 10, dmg: 2, std: 0.82 });
  ok("38.0 liver: no standard, no yield and no grade, only actual, accepted and rejected", lv.sk === 0 && lv.y === null && lv.st === "" && lv.dif === null && lv.nor === 8 && Math.abs(lv.ar - 0.8) < 1e-9 && Math.abs(lv.dr - 0.2) < 1e-9 && t.items.VLIV.y === null, JSON.stringify(lv));
  const guard = [];
  [["index.html", html], ["Code.gs", gs]].forEach(([fn, src]) => {
    const asg = /(\w+)\s*=\s*(?:L\.)?offalTot\(/g; let m;
    while ((m = asg.exec(src))) {                     // a whole offalTot result (not one item taken out of it with .list[i] / .items[c])
      const rest = src.slice(m.index, src.indexOf("\n", m.index)); if (/\)\)\.(list\[\d\]|items\[)/.test(rest)) continue;
      const win = src.slice(m.index, m.index + 700), re = new RegExp("\\b" + m[1] + "\\.(kg|sk|y|st|pcs|dmg|nor|dif|other)\\b", "g"); (win.match(re) || []).forEach(x => guard.push(fn + ": " + x)); }
    (src.match(/offalTot\([^)]*\)\)?\.(kg|sk|y|st|pcs|dmg|nor|dif)\b/g) || []).forEach(m => guard.push(fn + ": " + m));
    (src.match(/k\("Offal yield"|"Offal kg"|Offal yield " \+ Math/g) || []).forEach(m => guard.push(fn + ": " + m));
  });
  ok("GUARD: no combined offal figure anywhere in the code", guard.length === 0, guard);
  ok("offal: lots count offal items, not combined kg", !/ok2/.test(html) && !/ok2/.test(gs));
}
{
  // private briefings: only Tadele and Dr. Henok
  ok("brief: Tadele sees the briefing", call({ a: "ctx" }, "tadele").ctx.brief === true);
  ok("brief: Dr. Henok sees the briefing", call({ a: "ctx" }, "henok").ctx.brief === true);
  ["robel", "wada", "getamesay", "sinidu"].forEach(u => {
    ok("brief: " + u + " does not see it", call({ a: "ctx" }, u).ctx.brief === false);
    ok("brief: the server refuses " + u, call({ a: "brief", w: "day", d }, u).ok === false);
  });
  const bd = call({ a: "brief", w: "day", d }, "henok"), bw = call({ a: "brief", w: "week", d }, "tadele");
  ok("brief: daily note covers the day and the day before", bd.ok && bd.d1 === d && bd.d2 === d && bd.p1 === y && Array.isArray(bd.comp) && bd.dq && typeof bd.dq.score === "number", bd.error);
  ok("42.0: company weeks run Friday to Thursday", L.wkFri("2027-01-01") === "2027-01-01" && L.wkFri("2026-12-31") === "2026-12-25" && L.wkFri("2026-12-27") === "2026-12-25");
  ok("42.0: briefing week buckets start on Fridays", (function () { var b = L.mdBuckets(L.mdDays("2026-12-24", "2027-01-01", function () { return null; }, {}).filter(function (x) { return ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"].indexOf(x.d) >= 0; }), "w"); return b.length === 3 && b[0].k === "2026-12-18" && b[1].k === "2026-12-25" && b[1].days.length === 2 && b[2].k === "2027-01-01"; })());
  ok("brief 42.0: weekly report starts on the Friday of its week and compares the same days of the week before", bw.ok && bw.w && new Date(bw.d1 + "T00:00:00Z").getUTCDay() === 5 && bw.d1 <= bw.d2 && L.diff(bw.d2, bw.d1) <= 6 && bw.p1 === L.addDays(bw.d1, -7) && L.diff(bw.p2, bw.p1) === L.diff(bw.d2, bw.d1));
  ok("brief: has the day's offal per item", Object.keys(bd.docs).some(k => k === "offal|" + d));
  ok("brief: access can be changed by the admin only", !call({ a: "adminBriefUsers", users: "wada" }, "henok").ok);
  const ch = call({ a: "adminBriefUsers", users: "tadele, robel" });
  ok("brief: admin changes who sees it", ch.ok && call({ a: "ctx" }, "robel").ctx.brief === true && call({ a: "ctx" }, "henok").ctx.brief === false);
  call({ a: "adminBriefUsers", users: "tadele, henok" });
  ok("brief: back to Tadele and Dr. Henok", call({ a: "ctx" }, "henok").ctx.brief === true && call({ a: "ctx" }, "robel").ctx.brief === false);
  ok("brief: no call to a helper that does not exist in the app (bug 22.3: name is not a function)", !/[^.\w]name\(/.test((html.match(/function briefBuild\(j\) \{[\s\S]*?\n  \}\n/) || [""])[0]) && /function briefBuild/.test(html));
  ok("brief: the app shows it only to people the server allows (or Tadele / Dr. Henok while the server is older)", /if \(!canBrief\(\)\) return "";/.test(html) && /canBrief\(\) \? row\("briefd"/.test(html) && /X\.brief \|\| \(oldSrv\(\) && X\.xl && BRIEF_OLD\.indexOf/.test(html) && /var BRIEF_OLD = \["tadele", "henok"\];/.test(html));
}

{
  // 22.7: Managing Director briefing, prices and financials, sender settings
  ok("md: price list has sources and flags", L.priceList().every(o => o.k && o.nm && o.u && o.g && (o.p === null ? o.fl === "missing" : true)) && L.priceMap()["SRV|CAT"].p === 2300 && L.priceMap()["OWN|MUTN"].p === 1085.15);
  ok("md: a saved price replaces the default, an empty one means no price", L.priceMap({ v: { "OWN|MUTN": 1100, "OWN|VEAL": null }, at: "2026-12-14", by: "Tadele" })["OWN|MUTN"].p === 1100 && L.priceMap({ v: { "OWN|VEAL": null } })["OWN|VEAL"].fl === "missing");
  const s1 = L.mdSum([{ d, hd: { SHG: 100, CAT: 10 }, oh: { SHG: 40, CAT: 4 }, sh: { SHG: 60, CAT: 6 }, pk: { "OWN|MUTN": 500, "OWN|SBFC": 800, "EXP|LGOT": 200 }, of: { GLIV: 10, STRP: 50, BTAL: 5 }, own: 44, srv: 66, rj: 0, rjg: { SHG: 0, CAT: 0 }, rk: 0, ka: 0, ak: 1500, kg: { SHG: 700, CAT: 800 }, seg: { OWN: 1300, EXP: 200, SRV: 0 }, dk: 0, st: 0, hasSt: false }]);
  const f1 = L.mdFin(s1, L.priceMap(), 1);
  ok("md: own meat at the transfer price", Math.abs(f1.rev.OWN - (500 * 1085.15 + 800 * 880.31)) < 0.01, f1.rev.OWN);
  ok("md: service fee per animal per species", f1.rev.SRV === 60 * 200 + 6 * 2300, f1.rev.SRV);
  ok("md: offal valued per item, only the ETB added", f1.rev.OFF === 10 * 75 + 50 * 65, f1.rev.OFF);
  ok("md: export without a price is listed as not valued, not counted", f1.rev.EXP === 0 && f1.nov.some(x => /200 kg Goat, export/.test(x)) && f1.nov.some(x => /tallow/i.test(x) || /BTAL/.test(x)), f1.nov);
  ok("md: own livestock cost missing is flagged, contribution before it", f1.liveMiss === true && Math.abs(f1.margin - (f1.tot - 110 * 218.45 - 1444802 / 7)) < 0.01);
  const f2 = L.mdFin(s1, L.priceMap({ v: { "CST|LSHG": 6000, "CST|LCAT": 60000 } }), 7);
  ok("md: with livestock cost saved the full contribution is shown", !f2.liveMiss && f2.cost.live === 40 * 6000 + 4 * 60000 && Math.abs(f2.cost.fix - 1444802) < 0.01);
  ok("md: value per own animal kept per species", Math.abs(f1.perOwn.SHG - 500 * 1085.15 / 40) < 0.01 && Math.abs(f1.perOwn.CAT - 800 * 880.31 / 4) < 0.01);
  const bb = L.mdBrief(s1, null, { fc: f1 });
  ok("md: a finding gives the value and says the livestock cost is missing", bb.find.some(x => /Value of output/.test(x.t) && /before own livestock cost/.test(x.t)), bb.find.map(x => x.t));
  // the server
  const U = st.sheets.Users.data;
  U.push(["tesfalidet", "Tesfalidet", "Managing Director", "1234", "", "yes", "no", "yes", "md@example.com"]);
  U[1][8] = "admin@example.com";
  ok("md: the Managing Director role is recognised by the server", call({ a: "ctx" }, "tesfalidet").ctx.md === true && call({ a: "ctx" }, "robel").ctx.md === false);
  const ex2 = call({ a: "export", d1: d, d2: d }, "tesfalidet");
  ok("md: export sends the saved prices (none yet)", ex2.ok && ex2.prices === null);
  ok("md: only the admin saves prices", !call({ a: "adminPrices", v: { "OWN|MUTN": 1 } }, "tesfalidet").ok);
  ok("md: a bad price is refused", !call({ a: "adminPrices", v: { "OWN|MUTN": -5 } }).ok && !call({ a: "adminPrices", v: { "OWN|MUTN": "x" } }).ok);
  const pr = call({ a: "adminPrices", v: { "OWN|MUTN": 1100, "EXP|LGOT": null, "NOPE": 3 } });
  ok("md: prices saved with who and when, unknown keys dropped", pr.ok && pr.prices.v["OWN|MUTN"] === 1100 && !("NOPE" in pr.prices.v) && pr.prices.by === "Tadele", pr.error);
  ok("md: export now carries the saved prices", call({ a: "export", d1: d, d2: d }, "tesfalidet").prices.v["OWN|MUTN"] === 1100);
  const ad = call({ a: "admin" });
  ok("md: admin sees the sender settings, the key never", ad.mail && ad.mail.cfg.prov === "google" && ad.mail.cfg.name === "LUNA Slaughterhouse App" && ad.mail.keySet === false && !JSON.stringify(ad).includes("xkeysib") && ad.mail.to.some(x => x[1] === "md@example.com"));
  ok("md: Brevo needs a sender address and a key", !call({ a: "adminMail", prov: "brevo" }).ok);
  ok("md: a bad reply-to is refused", !call({ a: "adminMail", replyTo: "not an email" }).ok);
  st.mail = [];
  const mm = call({ a: "adminMail", name: "LUNA Slaughterhouse App", replyTo: "ops@example.com", d: true, w: true, m: false });
  ok("md: email settings saved, briefings switched on", mm.ok && mm.mail.cfg.d && mm.mail.cfg.w && !mm.mail.cfg.m && mm.mail.cfg.replyTo === "ops@example.com", mm.error);
  const tm = call({ a: "adminMailTest" });
  ok("md: test email goes to the admin only, with the sender name and reply-to", tm.ok && st.mail.length === 1 && st.mail[0].to === "admin@example.com" && st.mail[0].name === "LUNA Slaughterhouse App" && st.mail[0].replyTo === "ops@example.com" && /briefing/.test(st.mail[0].subject), tm.error);
  ok("md: the email has the logo, the financials and the findings", /logo\.png/.test(st.mail[0].htmlBody) && /Financials/.test(st.mail[0].htmlBody) && /Key findings/.test(st.mail[0].htmlBody));
  st.mail = []; makeEnv(CODE, st).mdEvening();
  ok("md: the 18:00 run sends the daily briefing to the Managing Director", st.mail.length === 2 && st.mail[0].to === "md@example.com" && /MANAGING DIRECTOR BRIEFING/.test(st.mail[0].htmlBody));
  ok("md 23.0: the same report goes to Tadele as a private daily briefing, without the Managing Director title", st.mail[1].to === "admin@example.com" && /DAILY MANAGEMENT BRIEFING/.test(st.mail[1].htmlBody) && /Inspection and food safety/.test(st.mail[1].htmlBody) && /Financials/.test(st.mail[1].htmlBody) && !/MANAGING DIRECTOR/.test(st.mail[1].htmlBody) && /Key findings/.test(st.mail[1].htmlBody));
  const am2 = call({ a: "admin" }).mail;
  ok("md 23.0: admin sees who gets the private briefing and who has no email", am2.br.length === 1 && am2.br[0][1] === "admin@example.com" && am2.brMiss.length === 1 && /Henok/.test(am2.brMiss[0]), am2);
  const day0 = st.now; st.now = "2026-12-14T04:00:00Z"; st.mail = []; makeEnv(CODE, st).mdMorning();
  ok("md 42.0: no weekly on a Monday any more", st.mail.length === 0, st.mail.map(m => m.to));
  st.now = "2026-12-18T04:00:00Z"; st.mail = []; makeEnv(CODE, st).mdMorning();
  ok("md 42.0: on Friday the weekly goes to both, the Managing Director titled and the private one not", st.mail.length === 2 && /WEEKLY BRIEFING/.test(st.mail[1].htmlBody) && !/MANAGING DIRECTOR/.test(st.mail[1].htmlBody), st.mail.map(m => m.to));
  call({ a: "adminMail", d: true, w: false, m: true }); st.now = "2026-12-01T04:00:00Z"; st.mail = []; makeEnv(CODE, st).mdMorning();
  ok("md 23.0: the monthly goes to the Managing Director only", st.mail.length === 1 && st.mail[0].to === "md@example.com", st.mail.map(m => m.to));
  call({ a: "adminMail", d: true, w: true, m: false }); st.now = day0;
  ok("md 23.0: the private briefing in the app opens the same report, not the old note", /MD\.own = true; openForm\(mdScreen\)/.test(html) && /data-brief="day">📝 Daily briefing</.test(html) && /MD\.own \? esc\(nm\.toUpperCase\(\)\) \+ " BRIEFING"/.test(html));
  st.fetch = (u, o) => /brevo/.test(u) ? (st.brevo = o, { getResponseCode: () => 201, getContentText: () => "{}" }) : { getResponseCode: () => 500, getContentText: () => "" };
  const bv = call({ a: "adminMail", prov: "brevo", from: "reports@lunafarmexport.com", key: "xkeysib-test" });
  ok("md: Brevo saved, the key stays on the server", bv.ok && bv.mail.cfg.prov === "brevo" && bv.mail.keySet === true && !JSON.stringify(bv).includes("xkeysib-test"), bv.error);
  st.mail = []; makeEnv(CODE, st).mdEvening();
  const bp = st.brevo && JSON.parse(st.brevo.payload);
  ok("md: through Brevo the email comes from the own address", st.mail.length === 0 && bp && bp.sender.email === "reports@lunafarmexport.com" && bp.sender.name === "LUNA Slaughterhouse App" && st.brevo.headers["api-key"] === "xkeysib-test");
  st.fetch = () => ({ getResponseCode: () => 401, getContentText: () => "" });
  st.mail = []; makeEnv(CODE, st).mdEvening();
  ok("md: if Brevo refuses, the email still goes through Google", st.mail.length === 2);
  {   // 27.1: the scheduled briefing knows the products added in the app, so their reservation and production count as entered
    const T = makeEnv(CODE, st).today_(), IM = st.sheets.item_master.data, DA = st.sheets.Data.data, n0 = IM.length, d0 = DA.length;
    IM.push(["RS-OWN-GOACAR", "RS", "OWN", "Goat Carcass", "KG", "Y", "N", 466, "Y", "SHG"], ["PR-OWN-GOACAR", "PR", "OWN", "Goat Carcass", "KG", "Y", "N", 468, "Y", "SHG"], ["PR-OWN-GOACAR-PCS", "PR", "OWN", "Goat Carcass", "PCS", "Y", "N", 469, "Y", "SHG"]);
    const keep = DA.filter((r, i) => i && (r[0] === "order" || r[0] === "prod") && String(r[1]).slice(0, 10) === T);
    keep.forEach(r => DA.splice(DA.indexOf(r), 1));
    DA.push(["order", T, JSON.stringify({ rows: [{ ic: "RS-OWN-GOACAR", ch: "FC", cu: "", q: 89 }] }), "Dr. Robel", T + " 10:00"],
      ["prod", T, JSON.stringify({ rows: [{ ic: "PR-OWN-GOACAR-PCS", ch: "FC", cu: "", q: 16 }, { ic: "PR-OWN-GOACAR", ch: "FC", cu: "", q: 111.1 }] }), "Dr. Robel", T + " 17:00"]);
    st.mail = []; makeEnv(CODE, st).mdEvening();
    const bm = (st.mail.find(m => /DAILY MANAGEMENT BRIEFING/.test(m.htmlBody)) || {}).htmlBody || "";
    ok("md 27.1: the 18:00 briefing counts reservation and production that use a product added in the app", bm && !/Reservation not entered/.test(bm) && !/Production not entered/.test(bm), (bm.match(/[A-Za-z ]+ not entered[^<]*/g) || []).join(" | ") || bm.slice(0, 200));
    ok("md 27.1: the morning run also loads the products added in the app", /function mdMorning\(\) \{\n  stdMasters_\(\);/.test(gs));
    IM.splice(n0); DA.splice(d0 - keep.length); keep.forEach(r => DA.push(r));
  }
  call({ a: "adminMail", prov: "google", clearKey: true, d: false, w: false });
  delete st.fetch; U.pop(); U[1][8] = "";
  ok("md: the app shows the briefing and the price list", /function mdFinHtml/.test(html) && /function priceScreen/.test(html) && /row\("mdp"/.test(html) && /function mailCard/.test(html));
}

{
  // 22.8: Managing Director briefing per species: plan against actual, service by customer, offal item by item
  const day = "2026-12-10", prev = "2026-12-09";
  const docs = {
    // 34.0: the plan is Production's confirmed plan ("cp"), the actual Production's slaughtered heads ("sl"); ante mortem is not read
    ["cp|" + day]: [{ ic: "AM-OWN-SHG", q: 50 }, { ic: "AM-OWN-CAT", q: 5 }, { ic: "AM-SRV-SHG", cu: "CUS-001", q: 100 }, { ic: "AM-SRV-CAT", cu: "CUS-003", q: 4 }],
    ["sl|" + day]: [{ ic: "AM-OWN-SHG", q: 48 }, { ic: "AM-OWN-CAT", q: 5 }, { ic: "AM-SRV-SHG", cu: "CUS-001", q: 90 }, { ic: "AM-SRV-CAT", cu: "CUS-003", q: 3 }],
    ["am|" + day]: [{ ic: "AM-OWN-SHG", q: 999, rj: 2 }, { ic: "AM-SRV-SHG", cu: "CUS-001", q: 999, rj: 1 }],
    ["offal|" + day]: [{ c: "GLIV", pcs: 48, kg: 20, dmg: 8 }, { c: "STRP", pcs: 48, kg: 46 }]
  };
  const g = (k, x) => docs[k + "|" + x] || null;
  const x = L.mdDay(day, g, {});
  ok("md 34.0: planned comes from the confirmed plan, per species", x.pl.OWN.SHG === 50 && x.pl.OWN.CAT === 5 && x.pl.SRV.SHG === 100 && x.pl.SRV.CAT === 4);
  ok("md 22.8: slaughtered per species, own and service apart", x.hd.SHG === 138 && x.hd.CAT === 8 && x.oh.SHG === 48 && x.sh.SHG === 90 && x.sh.CAT === 3);
  ok("md 34.0: service planned and slaughtered per customer and species; ante mortem is not read", x.cu["CUS-001"].SHG.pl === 100 && x.cu["CUS-001"].SHG.ok === 90 && x.cu["CUS-001"].SHG.rj === 0 && x.cu["CUS-003"].CAT.ok === 3 && x.rj === 0);
  ok("md 22.8: offal kept per item, damage on its own", x.ofl.GLIV.kg === 20 && x.ofl.GLIV.dmg === 8 && x.ofl.STRP.kg === 46 && x.of.GLIV === 12 && !("kg" in x.of));
  const s = L.mdSum([x]);
  ok("md 22.8: plan against actual per species", s.plan.SHG === 150 && s.plan.CAT === 9 && Math.abs(s.pa.SHG - 138 / 150) < 1e-9 && Math.abs(s.pa.CAT - 8 / 9) < 1e-9);
  ok("md 22.8: service share per species, never across them", Math.abs(s.srvShg.SHG - 90 / 138) < 1e-9 && Math.abs(s.srvShg.CAT - 3 / 8) < 1e-9);
  const cs = L.mdCustomers(s);
  ok("md 22.8: customers sorted by heads, each species apart", cs.length === 2 && cs[0].heads === 90 && cs[0].SHG.ok === 90 && cs[1].CAT.ok === 3);
  const ofs = L.mdOffal(s);
  ok("md 22.8: offal listed item by item with its species", ofs.length === 2 && ofs.every(o => o.nm && o.g && o.kg > 0) && ofs.some(o => o.c === "GLIV" && o.dmg === 8));
  const b = L.mdBrief(s, null, { when: "on 10 Dec" });
  ok("md 22.8: the briefing returns species, not combined totals", Array.isArray(b.sp) && b.sp.length === 2 && b.sp[0].g === "SHG" && b.sp[1].g === "CAT" && !("kpis" in b));
  ok("md 22.8: the opening line gives each species against its plan", /138 goat & sheep \(92% of plan\)/.test(b.head) && /8 cattle \(89% of plan\)/.test(b.head), b.head);
  ok("md 22.8: damaged offal named on its own", b.find.some(f => /Offal damaged or condemned/.test(f.t) && /40%/.test(f.t)), b.find.map(f => f.t));
  ok("md 22.8: no combined head count in the findings", !b.find.some(f => /\b146\b/.test(f.t)) && !b.find.some(f => /of all animals/.test(f.t)));
  const all = (html + gs);
  { const ms = (html.match(/function mdScreen[\s\S]*?\n  }\n/) || [""])[0];
    ok("27 in-app MD briefing: variance and attainment, no rejected or yield for the MD, carcass panel", /var mdo = !MD\.own/.test(ms) && /<th>Variance<\/th><th>Attainment<\/th>/.test(ms) && /if \(!mdo\) H \+= mdPanel\("Yield and performance"/.test(ms) && /mdPanel\("Carcass production", "kg, "/.test(ms) && /mdPanel\("Daily volume"/.test(ms) && /mdPanel\("Service performance"/.test(ms) && /mdPanel\("Next plan", L\.dLong\(nd1\)/.test(ms) && !/mdPanel\("Outlook"|Cost \(estimated\)|Estimated contribution/.test(ms) && /reject\|yield\|offal/.test(ms)); }
  ok("md 22.8: no 'at a glance' and no em dash in what the Managing Director reads", !/at a glance/i.test(all) && !/—/.test((html.match(/function mdScreen[\s\S]*?\n  }\n/) || [""])[0] + (gs.match(/function mdMail_[\s\S]*?\n}\n/) || [""])[0]));
  ok("md 22.8: the sender name defaults to LUNA Slaughterhouse App", /"LUNA Slaughterhouse App"/.test(gs));
}

{
  // 35.5 (Tadele): no slaughtered heads entered, so service heads are counted from the carcass pieces, per customer
  const day = "2026-12-11";
  const docs = {
    ["prod|" + day]: [{ ic: "PR-SRV-SHG-PCS", cu: "CUS-001", q: 120 }, { ic: "PR-SRV-SHG", cu: "CUS-001", q: 1300 }, { ic: "PR-SRV-CAT-PCS", cu: "CUS-003", q: 4 }, { ic: "PR-SRV-CAT", cu: "CUS-003", q: 480 }]
  };
  const x = L.mdDay(day, (k, d) => docs[k + "|" + d] || null, {});
  ok("35.5: service heads come from carcass pieces when none are entered", x.sh.SHG === 120 && x.sh.CAT === 4 && x.srv === 124 && x.shPcs.SHG === 120 && x.shPcs.CAT === 4 && x.cu["CUS-001"].SHG.ok === 120, JSON.stringify(x.sh));
  const s = L.mdSum([x]);
  const E = L.svcEcon(s.sh, 1, {}, { min: { SHG: 100, CAT: 4 }, fee: { SHG: 10, CAT: 100 }, byp: { SHG: 20, CAT: 150 } }); E.pcs = s.shPcs;
  ok("35.5: service revenue is worked out from those heads", E.sp.SHG.tot === 3600 && E.sp.CAT.tot === 1000, JSON.stringify(E.sp));
  ok("35.5: the briefing says the heads were counted from carcass pieces", /counted from carcass pieces \(120 goat & sheep, 4 cattle\)/.test(L.svcEconText(E, "today").join(" ")));
  const docs2 = Object.assign({ ["sl|" + day]: [{ ic: "AM-SRV-SHG", cu: "CUS-001", q: 118 }] }, docs);
  const x2 = L.mdDay(day, (k, d) => docs2[k + "|" + d] || null, {});
  ok("35.5: entered slaughtered heads win; a customer without them still counts its pieces", x2.cu["CUS-001"].SHG.ok === 118 && x2.cu["CUS-003"].CAT.ok === 4 && x2.sh.SHG === 118 && x2.shPcs.CAT === 4 && x2.shPcs.SHG === 0);
}

{
  // 22.9: shorter findings, slaughter against plan with own and service apart (species kept apart)
  const day = "2026-12-10", prev = "2026-12-09";
  const docs = {
    ["cp|" + day]: [{ ic: "AM-OWN-SHG", q: 50 }, { ic: "AM-OWN-CAT", q: 5 }, { ic: "AM-SRV-SHG", cu: "CUS-001", q: 100 }, { ic: "AM-SRV-CAT", cu: "CUS-003", q: 4 }],
    ["sl|" + day]: [{ ic: "AM-OWN-SHG", q: 48 }, { ic: "AM-OWN-CAT", q: 5 }, { ic: "AM-SRV-SHG", cu: "CUS-001", q: 90 }, { ic: "AM-SRV-CAT", cu: "CUS-003", q: 3 }],
    ["offal|" + day]: [{ c: "GLIV", pcs: 48, kg: 20, dmg: 8 }, { c: "STRP", pcs: 48, kg: 46 }]
  };
  const s = L.mdSum([L.mdDay(day, (k, x) => docs[k + "|" + x] || null, {})]);
  ok("md 22.9: own and service each against their own plan", Math.abs(s.pao.SHG - 48 / 50) < 1e-9 && Math.abs(s.pas.SHG - 90 / 100) < 1e-9 && s.pao.CAT === 1 && Math.abs(s.pas.CAT - 3 / 4) < 1e-9);
  const b = L.mdBrief(s, null, { when: "on 10 Dec" });
  const sp0 = b.sp[0], sp1 = b.sp[1];
  ok("md 34.0: species rows carry own and service confirmed plan and slaughter, no ante mortem rejection", sp0.plO === 50 && sp0.plS === 100 && sp0.own === 48 && sp0.srv === 90 && !sp0.rjO && !sp0.rjS && sp1.plS === 4 && sp1.srv === 3);
  const pl = b.find[0].t;
  ok("md 22.9: first finding is slaughter against plan, own and service apart per species", /^Slaughter against plan: goat & sheep own 48 of 50 \(96%\), service 90 of 100 \(90%\); cattle own 5 of 5 \(100%\), service 3 of 4 \(75%\)\.$/.test(pl), pl);
  ok("md 22.9: findings are few and short", b.find.length <= 5 && b.find.every(f => f.t.length <= 200 && f.t.split(/\.(\s|$)/).filter(x => x && x.trim()).length <= 1), b.find.map(f => f.t));
  ok("md 22.9: the serious issue still shows (damaged offal)", b.find.some(f => /Offal damaged or condemned: .*40%/.test(f.t)));
  ok("md 22.9: the planned mark is drawn in the slaughter chart", /s\.p && \+s\.p\[i\]/.test(html) && /p: bk\.map\(function \(b\) \{ return b\.s\.pl\.OWN\[k\]; \}\)/.test(html) && /p: bk\.map\(function \(b\) \{ return b\.s\.pl\.SRV\[k\]; \}\)/.test(html));
  ok("md 22.9: the email table has own and service rows", /"&nbsp;&nbsp;&nbsp;&nbsp;Own", cur\.plDays \? n\(x\.plO\)/.test(gs) && /"&nbsp;&nbsp;&nbsp;&nbsp;Service", cur\.plDays \|\| tS \? n\(x\.plS\)/.test(gs));
  ok("42.1: no service reservation, the plan is the daily target times the days", (function () { var s = L.mdSum(L.mdDays("2026-12-25", "2026-12-31", function () { return null; }, {})); s.sh.SHG = 4465; s.sh.CAT = 101; L.svcTarget(s, { min: { SHG: 1000, CAT: 45 } }, 7); return s.pl.SRV.SHG === 7000 && s.pl.SRV.CAT === 315 && Math.round(s.pas.SHG * 100) === 64 && Math.round(s.pas.CAT * 100) === 32 && s.tgtAny; })());
  ok("42.1: a service reservation that was entered stays the plan", (function () { var s = L.mdSum([]); s.pl.SRV.SHG = 900; s.sh.SHG = 800; L.svcTarget(s, { min: { SHG: 1000, CAT: 45 } }, 1); return s.pl.SRV.SHG === 900 && !s.tgt.SHG && s.pl.SRV.CAT === 45 && s.tgt.CAT; })());
}

{
  // 24.0: ante mortem is the plan, slaughtered heads in Production, held animals, Post Mortem (the six acceptance tests)
  const sa = { sheets: {}, now: "2026-12-11T09:00:00Z" };
  makeEnv(CODE, sa).setup();
  sa.sheets.Users.data.forEach((r, i) => { if (i) r[3] = "1234"; });
  const c = (o, u) => JSON.parse(makeEnv(CODE, sa).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const D = "2026-12-11", Y = "2026-12-10";
  const doc = k => { const r = sa.sheets.Data.data.find(x => x[0] === k && String(x[1]).startsWith(D)); return r ? JSON.parse(r[2]).rows : null; };
  c({ a: "save", k: "lv", d: Y, rows: [{ ic: "LA-OWN-GOT", q: 1000 }] });
  // 1. 1000 inspected = 950 approved + 30 held + 20 rejected
  let x = c({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 950, h: 30, hn: "Fever, re-check", rj: 20, rc: [["Sick / fever", 20]] }] }, "gebeyehu");
  ok("acc 1: ante mortem saved with approved, held and rejected", x.ok, x.error);
  const am = doc("am")[0];
  ok("acc 1: inspected = approved + held + rejected", am.q + am.h + am.rj === 1000 && am.q === 950 && am.h === 30 && am.rj === 20, am);
  ok("acc 1: held animals need a reason", !c({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 950, h: 30, rj: 20, rc: [["Sick / fever", 20]] }], why: "x" }, "gebeyehu").ok);
  const prodRows = [{ ic: "PR-OWN-LGOT", ch: "FC", q: 9000 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 900 }];
  x = c({ a: "save", k: "prod", d: D, rows: prodRows, sl: [{ ic: "AM-OWN-SHG", bt: [900] }] }, "robel");
  ok("acc 1: 900 slaughtered against 950 approved", x.ok, x);
  const ap = L.approvedBy(doc("am")), sl = L.slHeads(doc("sl"));
  ok("acc 1: remaining approved balance is 50", ap["OWN|SHG"] - sl["OWN|SHG"] === 50, [ap, sl]);
  // 2. 900 slaughtered, 60 more is blocked
  x = c({ a: "save", k: "prod", d: D, rows: prodRows, sl: [{ ic: "AM-OWN-SHG", bt: [900, 60] }], why: "Second batch" }, "robel");
  ok("acc 2 (34.0): 900 + 60 saves; ante mortem no longer limits what Production enters", x.ok && L.slHeads(doc("sl"))["OWN|SHG"] === 960, x.error);
  // 3. held animals cannot be slaughtered: with nothing approved for a group, the held ones are named
  c({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 950, h: 30, hn: "Fever, re-check", rj: 20, rc: [["Sick / fever", 20]] }, { ic: "AM-OWN-CAT", q: 0, h: 5, hn: "Lame, re-check" }], why: "Cattle held" }, "gebeyehu");
  x = c({ a: "save", k: "prod", d: D, rows: prodRows, sl: [{ ic: "AM-OWN-SHG", bt: [900] }, { ic: "AM-OWN-CAT", bt: [5] }], why: "Add cattle" }, "robel");
  ok("acc 3 (34.0): heads held at ante mortem do not block Production's actual", x.ok, x.error);
  ok("acc 3: production users cannot approve or change ante mortem", !c({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 980, rj: 20, rc: [["Sick / fever", 20]] }], why: "x" }, "robel").ok);
  // 4. the vet releases 20 of the 30 held: eligible rises by 20, history kept, no duplicate line
  const hist0 = sa.sheets.History.data.length;
  x = c({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 970, h: 10, hn: "Fever, re-check", rj: 20, rc: [["Sick / fever", 20]] }, { ic: "AM-OWN-CAT", q: 0, h: 5, hn: "Lame, re-check" }] }, "gebeyehu");
  ok("acc 4: a release is a correction and needs a reason", !x.ok && x.needWhy, x);
  x = c({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 970, h: 10, hn: "Fever, re-check", rj: 20, rc: [["Sick / fever", 20]] }, { ic: "AM-OWN-CAT", q: 0, h: 5, hn: "Lame, re-check" }], why: "20 released after re-check" }, "gebeyehu");
  ok("acc 4: release saved", x.ok, x.error);
  const am4 = doc("am").filter(r => r.ic === "AM-OWN-SHG");
  ok("acc 4: one line, 20 more eligible (70 remaining)", am4.length === 1 && L.approvedBy(doc("am"))["OWN|SHG"] - L.slHeads(doc("sl"))["OWN|SHG"] === 70, am4);
  ok("acc 4: the old ante mortem is kept in History", sa.sheets.History.data.length === hist0 + 1 && sa.sheets.History.data.some(r => r[0] === "am"));
  // 5. batches 500 + 300 + 150 of 950 approved: remaining 0
  const s5 = { sheets: {}, now: "2026-12-11T09:00:00Z" };
  makeEnv(CODE, s5).setup(); s5.sheets.Users.data.forEach((r, i) => { if (i) r[3] = "1234"; });
  const c5 = (o, u) => JSON.parse(makeEnv(CODE, s5).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  c5({ a: "save", k: "lv", d: Y, rows: [{ ic: "LA-OWN-GOT", q: 1000 }] });
  c5({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 950, h: 30, hn: "Fever", rj: 20, rc: [["Sick / fever", 20]] }] }, "tekeste");
  const pr5 = [{ ic: "PR-OWN-LGOT", ch: "FC", q: 9500 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 950 }];
  x = c5({ a: "save", k: "prod", d: D, rows: pr5, sl: [{ ic: "AM-OWN-SHG", bt: [500, 300, 150] }] }, "robel");
  const sl5 = JSON.parse(s5.sheets.Data.data.find(r => r[0] === "sl")[2]).rows[0];
  ok("acc 5: three batches saved, total 950, remaining 0", x.ok && sl5.q === 950 && JSON.stringify(sl5.bt) === "[500,300,150]", [x.error, sl5]);
  ok("acc 5 (34.0): one more head than approved is not blocked; the change only asks its reason", c5({ a: "save", k: "prod", d: D, rows: pr5, sl: [{ ic: "AM-OWN-SHG", bt: [500, 300, 151] }] }, "robel").needWhy === true);
  ok("acc 5: a line entered twice is blocked", /entered twice/.test(c5({ a: "save", k: "prod", d: D, rows: pr5, sl: [{ ic: "AM-OWN-SHG", bt: [500] }, { ic: "AM-OWN-SHG", bt: [450] }], why: "x" }, "robel").error || ""));
  // 6. a correction keeps the original, the amended value, the user, the time and the reason
  x = c5({ a: "save", k: "prod", d: D, rows: pr5, sl: [{ ic: "AM-OWN-SHG", bt: [500, 300, 140] }], why: "Recount: 10 not slaughtered" }, "robel");
  const au = s5.sheets.Audit.data.filter(r => r.join("|").indexOf("Recount: 10 not slaughtered") >= 0);
  const hs = s5.sheets.History.data.filter(r => r[0] === "sl");
  ok("acc 6: correction saved", x.ok, x.error);
  ok("acc 6: original kept in History with who and when", hs.length === 1 && JSON.parse(hs[0][2]).rows[0].q === 950 && hs[0][3] === "Dr. Robel" && hs[0][5], hs);
  ok("acc 6: audit row has old and new values, user, time and reason", au.some(r => r.join("|").indexOf("950") >= 0 && r.join("|").indexOf("940") >= 0 && r.join("|").indexOf("Dr. Robel") >= 0), au);
  ok("acc 6: a correction without a reason is asked for one", c5({ a: "save", k: "prod", d: D, rows: pr5, sl: [{ ic: "AM-OWN-SHG", bt: [500, 300, 141] }] }, "robel").needWhy);
  // Post mortem
  ok("pm: Dr. Tekeste has Post Mortem", JSON.stringify(c5({ a: "ctx" }, "tekeste").ctx.k) === '["am","pm"]');
  ok("pm: production users cannot save post mortem", !c5({ a: "save", k: "pm", d: D, rows: [{ ic: "AM-OWN-SHG", q: 940 }] }, "robel").ok);
  ok("pm: passed + condemned must equal slaughtered", /must match/.test(c5({ a: "save", k: "pm", d: D, rows: [{ ic: "AM-OWN-SHG", q: 930, cc: 5, rc: [["Tuberculosis", 5]] }] }, "tekeste").error || ""));
  ok("pm: each condemned carcass needs a cause", !c5({ a: "save", k: "pm", d: D, rows: [{ ic: "AM-OWN-SHG", q: 935, cc: 5 }] }, "tekeste").ok);
  x = c5({ a: "save", k: "pm", d: D, rows: [{ ic: "AM-OWN-SHG", q: 935, cc: 5, pc: 3, pk: 4.5, rc: [["Tuberculosis", 5], ["Bruising / injury", 3]], og: [["Liver", 12], ["Lungs", 4]], hy: "Good" }] }, "tekeste");
  ok("pm: saved with causes, organs and hygiene", x.ok, x.error);
  const pmr = JSON.parse(s5.sheets.Data.data.find(r => r[0] === "pm")[2]).rows[0];
  ok("pm: the slaughtered count is not changed by post mortem", pmr.q + pmr.cc === 940 && JSON.parse(s5.sheets.Data.data.find(r => r[0] === "sl")[2]).rows[0].q === 940 && pmr.og.length === 2, pmr);
  ok("pm: no flat daily_entry rows are written or wiped for post mortem", s5.sheets.daily_entry.data.some(r => r[1] === "AM-OWN-SHG"));
  const get5 = (k, dd) => { const r = s5.sheets.Data.data.find(z => z[0] === k && String(z[1]).startsWith(dd)); return r ? JSON.parse(r[2]).rows : null; };
  const md = L.mdDay(D, get5, {});
  ok("pm: the briefing reads plan = approved, actual = slaughtered", md.hasSl && md.hasPm, md);
  const lt = L.lots(D, get5, {}).find(t => t.g === "SHG");
  ok("pm: the lot shows slaughtered and post mortem steps", lt && lt.steps.SL && lt.steps.PM && lt.sl === 940 && lt.cc === 5, lt);
  // an approval lowered below what was slaughtered is flagged, never reversed
  x = c5({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 900, h: 80, hn: "Fever", rj: 20, rc: [["Sick / fever", 20]] }], why: "Re-check" }, "tekeste");
  ok("review flag: lowered approval saves with a warning, production untouched", x.ok && (x.warn || []).some(w => /already slaughtered/.test(w)) && JSON.parse(s5.sheets.Data.data.find(r => r[0] === "sl")[2]).rows[0].q === 940, x);
  // older days keep the old reading (no slaughtered heads saved): production without ante mortem still saves
  const s7 = { sheets: {}, now: "2026-12-11T09:00:00Z" };
  makeEnv(CODE, s7).setup(); s7.sheets.Users.data.forEach((r, i) => { if (i) r[3] = "1234"; });
  const c7 = (o, u) => JSON.parse(makeEnv(CODE, s7).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  ok("no ante mortem (34.0): production saves, and the heads slaughtered can be entered", c7({ a: "save", k: "prod", d: D, rows: pr5, sl: [] }, "robel").ok && c7({ a: "save", k: "prod", d: D, rows: pr5, sl: [{ ic: "AM-OWN-SHG", bt: [10] }], why: "x" }, "robel").ok);
  ok("older phones (no heads sent) still save production", c7({ a: "save", k: "prod", d: Y, rows: pr5 }, "robel").ok);
}

// 25.0: deliveries (receiving lots) on the Livestock form, carried into ante mortem, production and post mortem, and the reconciliation
{
  const s8 = { sheets: {}, now: "2026-12-11T09:00:00Z" };
  makeEnv(CODE, s8).setup(); s8.sheets.Users.data.forEach((r, i) => { if (i) r[3] = "1234"; });
  const c8 = (o, u) => JSON.parse(makeEnv(CODE, s8).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const D = "2026-12-11", Y = "2026-12-10";
  const rdoc = (k, d) => { const r = s8.sheets.Data.data.find(x => x[0] === k && String(x[1]).startsWith(d)); return r ? JSON.parse(r[2]).rows : null; };
  const lv = [{ ic: "LA-OWN-GOT", q: 600 }, { ic: "LA-OWN-SHP-HL", q: 400 }, { ic: "LA-SRV-GOT", cu: "CUS-001", q: 50 }];
  const d1 = { ic: "LA-OWN-GOT", q: 600, su: "Abdi Traders", ad: "Adama", or: "Borana", tr: "3-12345 AA" };
  const d2 = { ic: "LA-OWN-SHP-HL", q: 400, su: "Kedir Livestock", ad: "Modjo", or: "Bale", tr: "3-55555 AA" };
  let x = c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2] });
  let rv = rdoc("rcv", Y);
  ok("rcv: two deliveries saved with their own lot numbers", x.ok && rv && rv.length === 2 && rv[0].lot === "R261210-01" && rv[1].lot === "R261210-02" && rv[0].su === "Abdi Traders" && rv[0].tr === "3-12345 AA" && rv[0].or === "Borana", [x.error, rv]);
  ok("rcv: availability saved as before", rdoc("lv", Y).length === 3);
  ok("rcv: old phones (no deliveries sent) still save Livestock and keep the deliveries", c8({ a: "save", k: "lv", d: Y, rows: lv, why: "x" }).ok && rdoc("rcv", Y).length === 2);
  // blocks, each logged
  const log0 = s8.sheets.Log.data.length;
  x = c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2, { ic: "LA-OWN-GOT", cu: "CUS-001", q: 5, su: "A", tr: "T1" }], why: "x" });
  ok("rcv: own species with a service customer is a species mismatch", !x.ok && /mismatch/i.test(x.error), x.error);
  ok("rcv: service species without a customer is blocked", !c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2, { ic: "LA-SRV-GOT", q: 5, tr: "T1" }], why: "x" }).ok);
  ok("rcv: a delivery without a truck is blocked", /truck/i.test(c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2, { ic: "LA-OWN-GOT", q: 5, su: "A" }], why: "x" }).error || ""));
  ok("rcv: an own delivery without a supplier is blocked", /supplier/i.test(c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2, { ic: "LA-OWN-GOT", q: 5, tr: "T9" }], why: "x" }).error || ""));
  ok("rcv: the same truck, species and supplier twice is blocked", !c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2, Object.assign({}, d1, { q: 3 })], why: "x" }).ok);
  ok("rcv: zero heads is blocked", !c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [d1, d2, { ic: "LA-OWN-GOT", q: 0, su: "A", tr: "T2" }], why: "x" }).ok);
  ok("rcv: every blocked save is logged", s8.sheets.Log.data.slice(log0).filter(r => r.join("|").indexOf("Blocked") >= 0).length >= 6, s8.sheets.Log.data.slice(log0));
  ok("rcv: nothing changed after the blocks", JSON.stringify(rdoc("rcv", Y)) === JSON.stringify(rv));
  // corrections: reason, History, Audit; numbers never reused, a sent lot that was never given is not taken
  const sv = rdoc("rcv", Y);
  x = c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [Object.assign({}, sv[0], { q: 590 }), sv[1]] });
  ok("rcv: a changed delivery needs a reason", !x.ok && x.needWhy, x);
  const h0 = s8.sheets.History.data.length;
  x = c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [Object.assign({}, sv[0], { q: 590 }), sv[1], { ic: "LA-SRV-GOT", cu: "CUS-001", q: 50, tr: "3-77777", lot: "R261210-99" }], why: "Recount at the gate" });
  rv = rdoc("rcv", Y);
  ok("rcv: correction saved, lots kept, the new delivery gets the next number", x.ok && rv[0].lot === "R261210-01" && rv[0].q === 590 && rv[2].lot === "R261210-03", [x.error, rv]);
  ok("rcv: the old deliveries are kept in History", s8.sheets.History.data.slice(h0).some(r => r[0] === "rcv" && JSON.parse(r[2]).rows[0].q === 600));
  ok("rcv: the audit row has the lot, old and new heads, and the reason", s8.sheets.Audit.data.some(r => { const t = r.join("|"); return t.indexOf("R261210-01") >= 0 && t.indexOf("600") >= 0 && t.indexOf("590") >= 0 && t.indexOf("Recount at the gate") >= 0; }));
  x = c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [rv[0], rv[1], { ic: "LA-OWN-GOT", q: 10, su: "Abdi Traders", tr: "3-88888" }], why: "Service truck entered by mistake" });
  rv = rdoc("rcv", Y);
  ok("rcv: a deleted lot number is not given again", x.ok && rv.length === 3 && rv[2].lot === "R261210-04", rv);
  x = c8({ a: "save", k: "lv", d: Y, rows: lv, rcv: [rv[0], rv[1], rv[2], { ic: "LA-OWN-GOT", q: 100, su: "Abdi Traders", tr: "3-99999" }, { ic: "LA-SRV-GOT", cu: "CUS-001", q: 50, tr: "3-77777" }], why: "Late truck" });
  ok("rcv: received above the available heads saves with a warning", x.ok && (x.warn || []).some(w => /received but 1000 in Livestock Availability/.test(w)), x);
  rv = rdoc("rcv", Y);
  // ante mortem and production see the delivery lots
  const cx = c8({ a: "ctx" }, "tekeste").ctx;
  const rl = ((cx.pre.rl || {})[D] || {})["OWN|SHG"] || [];
  ok("trace: the vets see the delivery lots of the slaughter lot", rl.length === 4 && rl[0].lot === "R261210-01" && rl[0].su === "Abdi Traders" && rl[0].tr === "3-12345 AA", cx.pre.rl);
  ok("trace: production sees the delivery lots", (((c8({ a: "ctx" }, "robel").ctx.pre.rl || {})[D] || {})["OWN|SHG"] || []).length === 4);
  const lc = c8({ a: "ctx" }).ctx;
  ok("trace: Livestock gets its deliveries back and the supplier list", ((lc.data.rcv || {})[Y] || []).length === 5 && (lc.pre.sups || []).some(s => s[0] === "Abdi Traders" && s[1] === "Adama" && s[2] === "Borana"), [lc.data.rcv, lc.pre.sups]);
  // AM observations, then slaughter and post mortem
  x = c8({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 1050, h: 20, hn: "Fever", rj: 30, rc: [["Sick / fever", 30]], ob: "20 coughing, treated with oxytetracycline" }] }, "gebeyehu");
  ok("am: observations, findings and treatment are saved", x.ok && rdoc("am", D)[0].ob === "20 coughing, treated with oxytetracycline", [x.error, rdoc("am", D)]);
  const get8 = (k, d) => rdoc(k, d);
  let rc = L.recon(D, D, get8).find(t => t.k === "OWN|SHG");
  ok("recon: received, inspected, approved, held, rejected per slaughter lot", rc && rc.rcv === 1100 && rc.ins === 1100 && rc.ap === 1050 && rc.hl === 20 && rc.rj === 30 && rc.rl.length === 4, rc);
  ok("recon (34.0): before slaughter, ante mortem raises nothing on the lot line", !rc.iss.some(i => /held|approved|ante mortem/.test(i[1])), rc);
  x = c8({ a: "save", k: "prod", d: D, rows: [{ ic: "PR-OWN-LGOT", ch: "FC", q: 9000 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 1000 }], sl: [{ ic: "AM-OWN-SHG", bt: [1000] }] }, "robel");
  rc = L.recon(D, D, get8).find(t => t.k === "OWN|SHG");
  ok("recon (34.0): post mortem missing still shows, approved-not-slaughtered does not", x.ok && rc.rem === 50 && !rc.iss.some(i => /approved not slaughtered/.test(i[1])) && rc.iss.some(i => /post mortem missing/.test(i[1])), [x.error, rc]);
  x = c8({ a: "save", k: "pm", d: D, rows: [{ ic: "AM-OWN-SHG", q: 996, cc: 4, rc: [["Tuberculosis", 4]] }] }, "tekeste");
  rc = L.recon(D, D, get8).find(t => t.k === "OWN|SHG");
  ok("recon: post mortem counted, the lot still shows what is left", x.ok && rc.hasPm && rc.pmok === 996 && rc.pmcc === 4 && !rc.iss.some(i => /post mortem/.test(i[1])), [x.error, rc]);
  ok("recon: the service line is apart from own", L.recon(D, D, get8).some(t => t.k === "SRV|CUS-001|SHG" && t.rcv === 50));
  // the slaughter lot lists its delivery lots
  const lt = L.lots(D, get8, {}).find(t => t.g === "SHG");
  ok("trace: the slaughter lot lists its delivery lots", lt && (lt.rl || []).some(l => l.lot === "R261210-01"), lt && lt.rl);
  // old days without deliveries stay valid
  const s9 = { sheets: {}, now: "2026-12-11T09:00:00Z" };
  makeEnv(CODE, s9).setup(); s9.sheets.Users.data.forEach((r, i) => { if (i) r[3] = "1234"; });
  const c9 = (o, u) => JSON.parse(makeEnv(CODE, s9).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  c9({ a: "save", k: "lv", d: Y, rows: lv });
  c9({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 1000 }] }, "gebeyehu");
  const g9 = (k, d) => { const r = s9.sheets.Data.data.find(z => z[0] === k && String(z[1]).startsWith(d)); return r ? JSON.parse(r[2]).rows : null; };
  const r9 = L.recon(D, D, g9).find(t => t.k === "OWN|SHG");
  ok("old days: no deliveries is still valid, received shows blank", r9 && r9.rcv === null && r9.ap === 1000 && !r9.iss.some(i => /received/.test(i[1])), r9);
  ok("old days: export carries the deliveries of the day before", !!(c8({ a: "export", d1: D, d2: D }).docs || {})["rcv|" + Y]);
}

// 26.0: remarks on every form, the Production Manager's remarks, liver inspection per species, corrective actions,
// the Daily Management Briefing as the one routine daily email. Continuous operation: no shift anywhere.
{
  const sA = { sheets: {}, now: "2026-12-14T09:00:00Z" };
  makeEnv(CODE, sA).setup();
  const U = sA.sheets.Users.data; U.forEach((r, i) => { if (i) r[3] = "1234"; });
  U.push(["wada", "Wada", "Plant Manager", "1234", "stock", "no", "no", "yes", "wada@example.com"]);
  U[1][8] = "admin@example.com";
  const cA = (o, u) => JSON.parse(makeEnv(CODE, sA).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const D = "2026-12-14", Y = "2026-12-13";
  const rdoc = (k, d) => { const r = sA.sheets.Data.data.find(x => x[0] === k && String(x[1]).startsWith(d)); return r ? JSON.parse(r[2]).rows : null; };
  const getA = (k, d) => rdoc(k, d);
  let x = cA({ a: "save", k: "lv", d: Y, rows: [{ ic: "LA-OWN-GOT", q: 300 }, { ic: "LA-OWN-SHP-HL", q: 300 }, { ic: "LA-OWN-BUL-OWN", q: 20 }], rm: "Truck from Borana 2 hours late" });
  ok("26 remarks: saved with Livestock, with who and when", x.ok && rdoc("rm", Y) && rdoc("rm", Y)[0].fm === "lv" && rdoc("rm", Y)[0].t === "Truck from Borana 2 hours late" && rdoc("rm", Y)[0].by === "Tadele", [x.error, rdoc("rm", Y)]);
  x = cA({ a: "save", k: "am", d: D, rows: [{ ic: "AM-OWN-SHG", q: 590, rj: 10, rc: [["Sick / fever", 10]] }, { ic: "AM-OWN-CAT", q: 20 }], rm: "Two goats coughing" }, "gebeyehu");
  ok("26 remarks: ante mortem remarks", x.ok && rdoc("rm", D).some(r => r.fm === "am" && r.by === "Dr. Gebeyehu"), [x.error, rdoc("rm", D)]);
  x = cA({ a: "save", k: "prod", d: D, rows: [{ ic: "PR-OWN-LGOT", ch: "FC", q: 9000 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 590 }], sl: [{ ic: "AM-OWN-SHG", bt: [590] }, { ic: "AM-OWN-CAT", bt: [20] }], rm: "Chiller 2 at 4 C", pmr: "Stunner on line 2 repaired at 10:30; 40 minutes lost." }, "robel");
  let rm = rdoc("rm", D);
  ok("26 PM remarks: the Production Manager's remarks are saved apart, the other remarks stay", x.ok && rm.length === 3 && rm.find(r => r.fm === "pmr").t.indexOf("Stunner") === 0 && rm.find(r => r.fm === "prod") && rm.find(r => r.fm === "am"), [x.error, rm]);
  const hB = sA.sheets.History.data.length, aB = sA.sheets.Audit.data.length;
  x = cA({ a: "save", k: "prod", d: D, rows: [{ ic: "PR-OWN-LGOT", ch: "FC", q: 9000 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 590 }], sl: [{ ic: "AM-OWN-SHG", bt: [590] }, { ic: "AM-OWN-CAT", bt: [20] }], rm: "Chiller 2 at 4 C", pmr: "Stunner on line 2 repaired at 10:30; 45 minutes lost." }, "robel");
  ok("26 PM remarks: an edit needs no reason, keeps the old text in History and Audit", x.ok && sA.sheets.History.data.slice(hB).some(r => r[0] === "rm" && r[2].indexOf("40 minutes") >= 0) && sA.sheets.Audit.data.slice(aB).some(r => r[2] === "Remarks" && String(r[6]).indexOf("40 minutes") >= 0 && String(r[7]).indexOf("45 minutes") >= 0), [x, sA.sheets.Audit.data.slice(aB)]);
  ok("26 remarks: the save is in the Log", sA.sheets.Log.data.some(r => r[2] === "Remarks" && /Production Manager/.test(r[5])));
  const before = JSON.stringify(rdoc("rm", D));
  cA({ a: "save", k: "prod", d: D, rows: [{ ic: "PR-OWN-LGOT", ch: "FC", q: 9000 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 590 }], sl: [{ ic: "AM-OWN-SHG", bt: [590] }, { ic: "AM-OWN-CAT", bt: [20] }] }, "robel");
  ok("26 remarks: an older phone that sends no remarks leaves them as they are", JSON.stringify(rdoc("rm", D)) === before);
  const cr = cA({ a: "ctx" }, "robel").ctx;
  ok("26 remarks: Production gets its remarks back for the open days", ((cr.data.rm || {})[D] || []).some(r => r.fm === "pmr"));
  const ct = cA({ a: "ctx" }).ctx;
  ok("26 PM remarks: management sees them first on Today", ct.mg && ct.pre.rmk && ct.pre.rmk[0][1] === "pmr", ct.pre.rmk);
  ok("26: a data entry person is not management", cA({ a: "ctx" }, "tekeste").ctx.mg === false);
  // liver inspection
  const lv0 = [{ lsp: "GOT", ok: 280, tr: 12, rj: 20, rc: [["Liver fluke", 15], ["Hydatid cyst", 5]] }, { lsp: "SHP", ok: 270, tr: 0, rj: 10, rc: [["Abscess", 10]] }, { lsp: "BUL", ok: 18, tr: 1, rj: 2, rc: [["Liver fluke", 2]], ob: "Two flukes, same supplier" }];
  const pmRows = [{ ic: "AM-OWN-SHG", q: 586, cc: 4, rc: [["Tuberculosis", 4]] }, { ic: "AM-OWN-CAT", q: 20 }];
  ok("26 liver: trimmed more than approved is blocked", /trimmed/.test(cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: [{ lsp: "GOT", ok: 5, tr: 6, rj: 0 }] }, "tekeste").error || ""));
  ok("26 liver: reasons must add up to the rejected", /add up/.test(cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: [{ lsp: "GOT", ok: 5, tr: 0, rj: 3, rc: [["Abscess", 2]] }] }, "tekeste").error || ""));
  ok("26 liver: an unknown species is blocked", !cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: [{ lsp: "CAMEL", ok: 5 }] }, "tekeste").ok);
  x = cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: lv0, rm: "Hygiene good" }, "tekeste");
  let lv = rdoc("liv", D);
  ok("26 liver: saved per species with Post Mortem; inspected = approved + rejected", x.ok && lv.length === 3 && lv[0].n === 300 && lv[1].n === 280 && lv[2].n === 20 && lv[2].ob === "Two flukes, same supplier", [x.error, lv]);
  ok("26 liver: fewer livers than heads slaughtered gives a warning, not a block", (x.warn || []).some(w => /livers inspected of 590 heads/.test(w)) && (x.warn || []).some(w => /20 livers inspected of 20/.test(w)) === false, x.warn);
  x = cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: [{ lsp: "GOT", ok: 400, rj: 300, rc: [["Abscess", 300]] }] , why: "x" }, "tekeste");
  ok("26 liver: more livers than slaughtered is flagged", x.ok && (x.warn || []).some(w => /700 livers inspected but 610|700 livers inspected but 590/.test(w)), x.warn);
  x = cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: lv0.map(r => Object.assign({}, r, r.lsp === "GOT" ? { ok: 282, rj: 18, rc: [["Liver fluke", 13], ["Hydatid cyst", 5]] } : {})) }, "tekeste");
  ok("26 liver: a changed liver count needs a reason", !x.ok && x.needWhy, x);
  x = cA({ a: "save", k: "pm", d: D, rows: pmRows, liv: lv0.map(r => Object.assign({}, r, r.lsp === "GOT" ? { ok: 282, rj: 18, rc: [["Liver fluke", 13], ["Hydatid cyst", 5]] } : {})), why: "Recount" }, "tekeste");
  ok("26 liver: the correction keeps History and Audit", x.ok && sA.sheets.History.data.some(r => r[0] === "liv") && sA.sheets.Audit.data.some(r => r[2] === "Liver inspection" && r[8] === "Recount"), x.error);
  const cv = cA({ a: "ctx" }, "tekeste").ctx;
  ok("26 liver: the vets get it back for the open days", ((cv.data.liv || {})[D] || []).length === 3);
  // performance: actual numbers only, no standard, flags against the species' own last days
  lv = rdoc("liv", D);
  const P = L.livPerf(D, D, getA);
  ok("26 liver: approval and rejection rates per species, trimmed apart", P.sp.GOT.n === 300 && Math.abs(P.sp.GOT.rr - 0.06) < 1e-9 && Math.abs(P.sp.GOT.ar - 0.94) < 1e-9 && P.sp.GOT.tr === 12 && P.sp.SHP.n === 280 && P.sp.CLF.n === 0 && P.sp.CLF.rr === null, P.sp);
  ok("26 liver: reasons counted by frequency", P.sp.GOT.list[0][0] === "Liver fluke" && P.sp.GOT.list[0][1] === 13);
  const fake = { "liv|2026-12-10": [{ lsp: "GOT", n: 100, ok: 98, tr: 0, rj: 2, rc: [] }], "liv|2026-12-11": [{ lsp: "GOT", n: 100, ok: 97, tr: 0, rj: 3, rc: [] }], "liv|2026-12-12": [{ lsp: "GOT", n: 100, ok: 88, tr: 0, rj: 12, rc: [] }] };
  const Pf = L.livPerf("2026-12-12", "2026-12-12", (k, d) => fake[k + "|" + d] || null);
  ok("26 liver: an unusual increase is flagged against the 7 days before", Pf.flags.length === 1 && Pf.flags[0].sp === "GOT" && /12% rejected/.test(Pf.flags[0].t) && /3% in the 7 days before/.test(Pf.flags[0].t), Pf.flags);
  ok("26 liver: a normal day is not flagged", L.livPerf("2026-12-11", "2026-12-11", (k, d) => fake[k + "|" + d] || null).flags.length === 0);
  ok("26 liver: no standard is used", !/std|standard/i.test(L.livPerf.toString()));
  // corrective actions
  ok("26 actions: data entry cannot record one", !cA({ a: "caAdd", pb: "x", ru: "robel", ac: "y", tg: D }, "tekeste").ok);
  ok("26 actions: an inactive or unknown person cannot be responsible", /active user/.test(cA({ a: "caAdd", pb: "x", ru: "nobody", ac: "y", tg: D }).error || ""));
  ok("26 actions: a past target date is refused", !cA({ a: "caAdd", pb: "x", ru: "robel", ac: "y", tg: Y }).ok);
  x = cA({ a: "caAdd", pb: "Goat liver fluke 6%", ru: "tekeste", ac: "Check the supplier's deworming records", tg: "2026-12-16", d: D, src: "Liver inspection" });
  ok("26 actions: management records one, with an id", x.ok && x.id === "CA-261214-01" && x.ca[0].rn === "Dr. Tekeste" && x.ca[0].st === "Open", x);
  ok("26 actions: the person responsible sees it", (cA({ a: "ctx" }, "tekeste").ctx.pre.ca || []).some(a => a.id === "CA-261214-01"));
  ok("26 actions: other people do not", (cA({ a: "ctx" }, "robel").ctx.pre.ca || []).length === 0);
  ok("26 actions: others cannot update it", !cA({ a: "caUpdate", id: "CA-261214-01", st: "Resolved", rs: "x" }, "robel").ok);
  ok("26 actions: resolved needs what was done", /resolution/.test(cA({ a: "caUpdate", id: "CA-261214-01", st: "Resolved" }, "tekeste").error || ""));
  ok("26 actions: only management closes", /closes/.test(cA({ a: "caUpdate", id: "CA-261214-01", st: "Closed" }, "tekeste").error || ""));
  x = cA({ a: "caUpdate", id: "CA-261214-01", st: "Resolved", rs: "Supplier records checked, deworming overdue; supplier told" }, "tekeste");
  ok("26 actions: the responsible person resolves it; every change is audited", x.ok && x.ca[0].st === "Resolved" && sA.sheets.Audit.data.some(r => r[2] === "Corrective action" && r[4] === "CA-261214-01" && r[5] === "Status" && r[6] === "Open" && r[7] === "Resolved"), x);
  x = cA({ a: "caUpdate", id: "CA-261214-01", st: "Closed" });
  ok("26 actions: management closes it", x.ok && x.ca[0].st === "Closed");
  cA({ a: "caAdd", pb: "Chiller 2 temperature", ru: "robel", ac: "Service the compressor", tg: D, d: D });
  ok("26 actions: in the export for the Excel report", (cA({ a: "export", d1: D, d2: D }).ca || []).length === 2);
  // the Daily Management Briefing: one routine daily email, no duplicates
  sA.mail = []; makeEnv(CODE, sA).dailyDigest();
  ok("26 briefing: the routine daily email is the Daily Management Briefing", sA.mail.length === 1 && /daily management briefing/i.test(sA.mail[0].subject) && sA.mail[0].to.indexOf("wada@example.com") >= 0, sA.mail.map(m => [m.to, m.subject]));
  const H = (sA.mail[0] || {}).htmlBody || ""; if (process.env.DUMP) require("fs").writeFileSync("/tmp/brief.html", H);
  ok("26 briefing: its sections in order", ["1. Executive overview", "2. Species performance", "3. Inspection and food safety", "4. Offal", "5. Production management observations", "6. Critical observations", "7. Management attention"].every((t, i, a) => H.indexOf(t) >= 0 && (!i || H.indexOf(t) > H.indexOf(a[i - 1]))));
  ok("26 briefing: Production Manager remarks, livers per species, the open action", /Stunner on line 2 repaired/.test(H) && /Liver inspection, per species/.test(H) && /Service the compressor/.test(H) && /Goat/.test(H) && /Sheep/.test(H) && /Bull/.test(H));
  ok("26 briefing: managers get it without the financials", !/Financials|ETB/.test(H));
  ok("26 briefing: no shifts", !/shift [A-C]|shift:/i.test(H));
  sA.mail = []; makeEnv(CODE, sA).dailyDigest();
  ok("26 briefing: sent once a day", sA.mail.length === 0);
  ok("26: the old daily summary email is gone", CODE.indexOf("LUNA daily summary") < 0 && CODE.indexOf("Slaughter day summary") < 0);
  // 27.0: the Managing Director's own briefing
  ok("27 briefing: the managers' copy has the material section", /8\. Material management/.test(H));
  {
    const env = makeEnv(CODE, sA); let md, mw, ow;
    try { md = env.mdMail_("day", D, false, false); mw = env.mdMail_("week", D, false, false); ow = env.mdMail_("day", D, true, true); } catch (err) { md = { html: "ERR " + err.stack }; }
    const M = (md || {}).html || "", W = (mw || {}).html || "", O = (ow || {}).html || "";
    if (process.env.DUMP) { require("fs").writeFileSync("/tmp/md.html", M); require("fs").writeFileSync("/tmp/mdw.html", W); }
    ok("27 MD briefing: renders for the day and the week", M.length > 1000 && W.length > 1000 && !/^ERR/.test(M) && !/undefined|NaN/.test(M + W), M.slice(0, 400));
    ok("27 MD briefing: no yield section and no rejected column", !/Yield and performance/.test(M) && !/>Rejected</.test(M));
    ok("27 MD briefing: planned, actual, variance and attainment", /<th[^>]*>Plan<\/th>/.test(M) && /Variance/.test(M) && /Attainment/.test(M));
    ok("35 MD briefing: minimal: carcass production and service economics, no dispatch, stock or forecast tables", ["Carcass production", "Service performance", "Daily volume"].every(t => M.indexOf(t) >= 0) && !/Stock reconciliation|Service slaughter economics|>Dispatched<|Stock at the end/.test(M));
    const OW = makeEnv(CODE, sA).mdMail_("week", D, true, false).html;
    ok("35 own briefing: keeps dispatch, stock reconciliation and the forecast", ["Carcass production and dispatch", "Stock reconciliation", "Service slaughter economics", "Missing inputs"].every(t => OW.indexOf(t) >= 0));
    ok("27 own briefing: no fee or currency is assumed", /currency/i.test(OW) && /not set/i.test(OW));
    ok("27 own briefing: the operations copy still shows yield", /Yield/.test(O));
    ok("27 MD briefing: no em dash", !/\u2014/.test(M + W));
    ok("35 MD briefing: the headline panel and What this means, no species or money cards and no comparison label", M.indexOf("MANAGING DIRECTOR BRIEFING") > 0 && M.indexOf("#1B2A4A;border-radius:16px") > 0 && !/head slaughtered/.test(M) && !/ · against /.test(M) && M.indexOf("What this means") > 0 && M.indexOf("What this means") < M.indexOf("Service slaughter: planned against actual"));
    ok("35 MD briefing: service financials, no own meat value or contribution, and the sections in order", !/Value of output/.test(M) && !/before own livestock/i.test(M) && ["Service slaughter: planned against actual", "Carcass production", "Service performance", "Financials"].every(t => M.indexOf(t) > 0) && !/post mortem not entered/i.test(M) && /Service by-product revenue/.test(M) && /Admin &amp; overhead costs/.test(M) && /Daily net revenue/.test(M) && !/Daily performance/.test(M) && !/Goat meat, /.test(M));
    ok("36 MD card: a picture to save or share, with Daily net revenue and no sending", /function mdCardMake/.test(html) && /id="mdCardB"/.test(html) && /navigator\.canShare/.test(html) && /"Daily net revenue"/.test(html) && /sec\("CUSTOMERS"\)/.test(html) && /t2\("Att\.", 868/.test(html) && /b\.rv \|\| 0\) - \(a\.rv \|\| 0\)/.test(html));
    ok("36.3 MD email: customers with plan, actual and attainment", /th\(\["#", "Customer", "Plan", "Actual", "Attainment", "Revenue, ETB"\]\)/.test(gs));
    ok("36 MD briefing: service slaughter only, no form coverage, reserved kg, no-plan or weekly by-product notes", !/>Own</.test(M) && !/&nbsp;Own/.test(M) && !/expected forms/.test(M) && !/of reserved .*kg was produced/.test(M) && !/saved no confirmed plan/.test(M) && !/entered weekly in Modjo/.test(M));
    ok("35 emails: the footer holds only the company and the date", /LUNA EXPORT SLAUGHTERHOUSE PLC<\/td><td style="text-align:right/.test(M) && !/never added together|Continuous operation|Excel report stays/.test(M + O) && /LUNA EXPORT SLAUGHTERHOUSE PLC<\/td>/.test(O));
    ok("35 MD briefing: Cost and Contribution, with no estimated wording", !/\(estimated\)|Estimated contribution/.test(M + O + W));
    ok("32 MD briefing: findings are not listed twice", (M.match(/Key findings/g) || []).length === 0);
  }
  // 27.0: the service forecast model
  {
    let r = cA({ a: "srvModel" });
    ok("27 service model: the admin reads it; the brief's heads are there, nothing else is assumed", r.ok && r.model.heads.SHG === 1200 && r.model.heads.CAT === 45 && r.model.cur === "" && r.model.per === "" && r.model.fee.SHG.p === "" && r.saved.SHG && r.saved.SHG.p === 200, r);
    ok("27 service model: refused for someone who is not admin or MD", !cA({ a: "srvModel" }, "tekeste").ok && !cA({ a: "srvModelSave", model: {} }, "wada").ok);
    ok("27 service model: a bad number is refused", /Check the numbers/.test(cA({ a: "srvModelSave", model: { per: "month", heads: { SHG: "abc" } } }).error || ""));
    ok("27 service model: a share above 100% is refused", !cA({ a: "srvModelSave", model: { per: "month", heads: { SHG: 1200, CAT: 45 }, by: [{ nm: "Skin", g: "SHG", q: 1, u: "pcs", p: 150, sh: 150 }] } }).ok);
    const aB = sA.sheets.Audit.data.length;
    r = cA({ a: "srvModelSave", why: "Agreed with the MD", model: { per: "month", cur: "etb", heads: { SHG: 1200, CAT: 45 }, fee: { SHG: { p: 200, b: "head" }, CAT: { p: "", b: "" } }, kgh: {}, by: [{ nm: "Skin", g: "SHG", q: 1, u: "pcs", p: 150, sh: 50 }] } });
    ok("27 service model: saved, currency in capitals, share kept as a fraction", r.ok && r.model.cur === "ETB" && r.model.by[0].sh === 0.5 && r.model.fee.SHG.b === "head", r);
    ok("27 service model: every changed part is in the Audit with the reason", sA.sheets.Audit.data.slice(aB).filter(r2 => r2[2] === "Service forecast").length >= 4 && sA.sheets.Audit.data.slice(aB).every(r2 => r2[2] !== "Service forecast" || /Agreed/.test(r2.join("|"))), sA.sheets.Audit.data.slice(aB));
    ok("27 service model: saving the same again changes nothing", /Nothing changed/.test(cA({ a: "srvModelSave", model: { per: "month", cur: "ETB", heads: { SHG: 1200, CAT: 45 }, fee: { SHG: { p: 200, b: "head" }, CAT: { p: "", b: "" } }, kgh: {}, by: [{ nm: "Skin", g: "SHG", q: 1, u: "pcs", p: 150, sh: 50 }] } }).msg || ""));
    const M2 = makeEnv(CODE, sA).mdMail_("day", D, true, false).html;
    ok("27 MD briefing: uses the saved model, cattle fee still missing, total marked partial", /ETB/.test(M2) && /the service fee for cattle/.test(M2) && /partial/.test(M2) && !/the currency;/.test(M2));
    const ex = cA({ a: "export", d1: D, d2: D });
    ok("27 export: the admin gets the service model and the recorded service heads per day", ex.srv && ex.srv.model.cur === "ETB" && ex.srv.days.length === 1 && ex.srv.days[0].h.SHG === 0, ex.srv);
    ok("27 export: someone else gets no service model", cA({ a: "export", d1: D, d2: D }, "wada").srv === null || !cA({ a: "export", d1: D, d2: D }, "wada").ok);
  }
  // erase post mortem also erases its liver inspection
  cA({ a: "adminErase", kinds: ["pm"], d1: D, d2: D, confirm: "ERASE" });
  ok("26 erase: the liver inspection goes with the post mortem, the remarks stay", !rdoc("liv", D) && !rdoc("pm", D) && !!rdoc("rm", D));
}


// 27.2: usage standards per basis in material management (packing, hygiene & sanitation)
{
  const H = { "2026-12-10": [10, 2, 10, 1, 1, 250], "2026-12-11": [20, 0, 18, 0, 2, 0], "2026-11-30": [99, 9, 99, 9, 9, 999] };
  const D2 = L.mmDrivers(H, "2026-12-10", "2026-12-11");
  ok("27.2 MM: bases over the period (days, carcasses, beef tons)", D2.DAY === 2 && D2.SHG_PCS === 28 && D2.BEEF_PCS === 1 && D2.VEAL_PCS === 3 && D2.ALL_PCS === 32 && D2.BEEF_T === 0.25 && D2.VEH === undefined, D2);
  ok("27.2 MM: old two-number day rows still give heads", L.mmDrivers({ "2026-12-10": [5, 1] }, "2026-12-10", "2026-12-10").SHG === 5 && L.mmDrivers({ "2026-12-10": [5, 1] }, "2026-12-10", "2026-12-10").SHG_PCS === 0);
  const items = [{ c: "50100015", nm: "Polly Sheet", u: "kg" }, { c: "X", nm: "Other", u: "pcs", bm: 30 }];
  const stds = [{ c: "50100015", b: "DAY", f: 4, nt: "Worker safety" }, { c: "50100015", b: "BEEF_PCS", f: 0.65 }, { c: "50100015", b: "BEEF_T", f: 1.2 }, { c: "50100015", b: "VEH", f: 0.6 }, { c: "50100015", b: "DAY", f: 9, on: false }];
  const bk = L.mmBook(items, [{ d: "2026-12-10", ty: "ISS", c: "50100015", q: 10, st: "approved" }], [], "2026-12-10", "2026-12-11", D2, stds), r = bk.rows[0];
  ok("27.2 MM: target adds every line (4 a day x 2 + 0.65 x 1 beef + 1.2 x 0.25 t), switched-off lines left out", r.target === 8.95 && r.varQ === 1.05 && /a day/.test(r.tsrc) && /beef carcass/.test(r.tsrc), r);
  ok("27.2 MM: export vehicles are named as not recorded", (r.tmiss || []).join() === "an export vehicle", r.tmiss);
  ok("27.2 MM: an item without standard lines keeps its monthly budget", bk.rows[1].target !== null && /budget/.test(bk.rows[1].tsrc));
  const sM = { sheets: {}, now: "2026-12-11T09:00:00Z" }; makeEnv(CODE, sM).setup(); sM.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  const cM = (o, u) => JSON.parse(makeEnv(CODE, sM).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const ad = cM({ a: "mmItem", nm: "Polly Sheet", un: "kg", cat: "Packing" });
  ok("27.2 MM: the unit is not taken from the user name (the app sends u as the user on every call)", /b\.un = r\.u/.test(html) && /String\(q\.un/.test(gs));
  const pc = (cM({ a: "mmData" }).items || []).filter(i => i.nm === "Polly Sheet")[0] || {};
  const s1 = cM({ a: "mmStd", c: pc.c, b: "BEEF_PCS", f: "0.65", nt: "Beef packaging" });
  ok("27.2 MM: the admin adds a standard line", ad.ok && s1.ok, [ad.error, s1.error]);
  ok("27.2 MM: the same item, basis and use twice is refused", /already has a standard/.test(cM({ a: "mmStd", c: pc.c, b: "BEEF_PCS", f: 1, nt: "beef packaging" }).error || ""));
  ok("27.2 MM: a second line for another basis is fine", cM({ a: "mmStd", c: pc.c, b: "DAY", f: 4, nt: "Worker safety" }).ok);
  ok("27.2 MM: an unknown basis or a zero standard is refused", !cM({ a: "mmStd", c: pc.c, b: "WEEK", f: 1 }).ok && !cM({ a: "mmStd", c: pc.c, b: "DAY", f: 0, nt: "x" }).ok);
  const j2 = cM({ a: "mmData" }), ln = (j2.stds || []).filter(x => x.b === "BEEF_PCS")[0];
  ok("27.2 MM: the app gets the standards with the item's unit", j2.stds && j2.stds.length === 2 && ln.u === "kg" && ln.f === 0.65 && ln.on, j2.stds);
  ok("27.2 MM: switching off needs a reason", /reason/i.test(cM({ a: "mmStdOff", id: ln.id }).error || ""));
  cM({ a: "mmStdOff", id: ln.id, why: "Test" }); cM({ a: "mmStd", id: (j2.stds || []).filter(x => x.b === "DAY")[0].id, c: pc.c, b: "DAY", f: 5, nt: "Worker safety", why: "New standard" });
  const j3 = cM({ a: "mmData" });
  ok("27.2 MM: switched off stays (never deleted), a change keeps its line", j3.stds.length === 2 && !j3.stds.filter(x => x.b === "BEEF_PCS")[0].on && j3.stds.filter(x => x.b === "DAY")[0].f === 5);
  ok("27.2 MM: each standard change is in the Audit", sM.sheets.Audit.data.filter(r2 => r2[2] === "MM standard").length >= 3);
  ok("27.2 MM: day rows from the server carry carcasses and beef kg", Object.keys(j3.heads || {}).every(k => j3.heads[k].length === 6));
  // export vehicles
  const DV = L.mmDrivers(H, "2026-12-10", "2026-12-11", { "2026-12-10": { n: 2 }, "2026-12-11": { n: 1 }, "2026-12-01": { n: 9 } });
  ok("27.2 MM: recorded export vehicles count in the period only", DV.VEH === 3 && DV.VEHD === 2, DV);
  ok("27.2 MM: with no vehicle entry in the period the vehicle standard stays out of the target", L.mmDrivers(H, "2026-12-10", "2026-12-11", {}).VEH === undefined);
  const rv = L.mmBook(items, [{ d: "2026-12-10", ty: "ISS", c: "50100015", q: 10, st: "approved" }], [], "2026-12-10", "2026-12-11", DV, stds).rows[0];
  ok("27.2 MM: with vehicles recorded the polysheet target adds 0.6 a vehicle", Math.abs(rv.target - 10.75) < 1e-9 && !(rv.tmiss || []).length, rv);
  const v1 = cM({ a: "mmVeh", d: "2026-12-10", n: "2" });
  ok("27.2 MM: an MM user records export vehicles for a day", v1.ok && v1.veh && v1.veh["2026-12-10"].n === 2, v1.error);
  ok("27.2 MM: a future date or a part vehicle is refused", !cM({ a: "mmVeh", d: "2026-12-12", n: 1 }).ok && !cM({ a: "mmVeh", d: "2026-12-09", n: "1.5" }).ok);
  ok("27.2 MM: correcting a recorded day needs a reason", /reason/i.test(cM({ a: "mmVeh", d: "2026-12-10", n: 3 }).error || ""));
  const v2 = cM({ a: "mmVeh", d: "2026-12-10", n: 3, why: "One more loaded late" });
  ok("27.2 MM: the correction counts and the first entry is kept", v2.ok && v2.veh["2026-12-10"].n === 3 && sM.sheets.mm_veh.data.length === 3, v2.error);
  ok("27.2 MM: vehicle entries are in the Audit", sM.sheets.Audit.data.filter(r2 => r2[2] === "MM export vehicles").length === 2);
  ok("27.2 MM: the app passes recorded vehicles into the standards", /L\.mmDrivers\([^;]*MM\.j\.veh/.test(html) && /mmCall\("mmVeh"/.test(html));
}

// 30.0: finance (weekly costs) and Modjo local sales (weekly), with made-up figures only
{
  ok("30.0 weeks: a company week runs Friday to Thursday", L.cwOf("2026-12-10").s === "2026-12-04" && L.cwOf("2026-12-10").e === "2026-12-10" && L.cwLabel("2026-12-04") === "Week 51 (04 Dec - 10 Dec 2026)", L.cwOf("2026-12-10"));
  ok("30.0 weeks: 2026 has 53 weeks and week 1 of 2027 starts on 25 Dec 2026", L.cwOf("2026-12-24").n === 53 && L.cwLabel("2026-12-25") === "Week 1 (25 Dec - 31 Dec 2026)" && L.cwOf("2025-12-12").n === 52, [L.cwOf("2026-12-24"), L.cwLabel("2026-12-25")]);
  const items = [{ n: "1", nm: "Mat A", el: "Direct material", b: "Variable" }, { n: "2", nm: "Wages", el: "Direct labour", b: "Fixed" }, { n: "3", nm: "Power", el: "Manufacturing overhead", b: "Variable" },
    { n: "4", nm: "Rent", el: "Manufacturing overhead", b: "Fixed" }, { n: "5", nm: "Fuel", el: "Selling & distribution", b: "Variable" }, { n: "6", nm: "Office", el: "Administration", b: "Fixed" }, { n: "7", nm: "Truck", el: "Capital expenditure", b: "-" }];
  const W = "2026-12-04", P0 = "2026-11-27";
  const cost = [{ w: W, n: "1", a: 1000 }, { w: W, n: "2", a: 200 }, { w: W, n: "3", a: 50 }, { w: W, n: "4", a: 30 }, { w: W, n: "5", a: 70 }, { w: W, n: "6", a: 150 }, { w: W, n: "7", a: 500 }, { w: P0, n: "1", a: 800 }, { w: W, n: "1", a: 1100 }];
  const F = L.finReport(cost, items, W), s = F.cur.sum;
  ok("30.0 finance: operating cost = manufacturing + period, capital kept apart, latest entry wins", s.mfg === 1380 && s.per === 220 && s.op === 1600 && s.cx === 500 && s.vr === 1220 && s.fx === 380 && s.moV === 50 && s.moF === 30, s);
  ok("30.0 finance: week before and year to date", F.prev.sum.op === 800 && F.ytd.sum.op === 2400 && F.hasPrev && F.has, [F.prev.sum, F.ytd.sum]);
  ok("30.0 finance: the largest item named is never capital", /largest cost was Mat A/.test(L.fsInsight(null, F).map(x => x[1]).join(" ")));
  const cust = [{ id: "C001", nm: "Hotel A", ty: "local" }, { id: "C002", nm: "Trader B", ty: "service" }], prod = [{ id: "P001", nm: "Mutton", u: "kg" }, { id: "P002", nm: "Head", u: "pcs" }];
  const lines = [{ w: W, c: "C001", p: "P001", q: 10, pr: 100 }, { w: W, c: "C001", p: "P002", q: 3, pr: "" }, { w: W, c: "C002", p: "P002", q: 4, pr: 50 }, { w: P0, c: "C001", p: "P001", q: 5, pr: 100 },
    { w: W, c: "C001", p: "P001", q: 12, pr: 100 }, { w: P0, c: "C002", p: "P002", q: 0, pr: "" }];
  const S = L.salesReport(lines, cust, prod, W);
  ok("30.0 sales: week total from qty x price, latest line wins, local and service apart", S.cur.t === 1400 && S.cur.loc === 1200 && S.cur.svc === 200 && S.prev.t === 500 && S.ytd.t === 1900, [S.cur, S.prev.t]);
  ok("30.0 sales: a quantity with no price is flagged, never priced", S.cur.q0.length === 1 && S.cur.q0[0][1] === "Head" && /no price/.test(L.fsInsight(S, null).map(x => x[1]).join(" ")));
  const prices = [{ c: "C001", p: "P001", pr: 90, f: "2026-11-20", on: true }, { c: "C001", p: "P001", pr: 100, f: W, on: true }, { c: "C001", p: "P002", pr: "", f: W, on: true }, { c: "C001", p: "P002", pr: 5, f: "2026-12-11", on: false }];
  ok("30.0 prices: the price in force is the latest from week on or before the week", L.salesPrice(prices, "C001", "P001", P0).pr === 90 && L.salesPrice(prices, "C001", "P001", W).pr === 100 && L.salesProds(prices, "C001", W).join() === "P001,P002" && L.salesProds(prices, "C001", "2026-12-11").join() === "P001");
  // the server
  const sF = { sheets: {}, now: "2026-12-11T09:00:00Z" }; makeEnv(CODE, sF).setup(); sF.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  sF.sheets.Users.data.push(["fin1", "Fin Head", "Finance Head", "1234", "finance", "no", "no", "Y", ""], ["fin2", "Fin Clerk", "Accountant", "1234", "finance", "no", "no", "Y", ""], ["sal1", "Sales One", "Modjo Local Sales", "1234", "sales", "no", "no", "Y", ""]);
  const cF = (o, u) => JSON.parse(makeEnv(CODE, sF).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const cx1 = cF({ a: "ctx" }, "sal1").ctx, cx2 = cF({ a: "ctx" }, "wada").ctx;
  ok("30.0 access: sales staff can enter sales but see no costs; an ordinary user sees nothing", cx1.fs.se && !cx1.fs.cost && !cx1.fs.fe && cx2.fs && !cx2.fs.v, [cx1.fs, cx2.fs]);
  ok("30.0 access: only the finance head or the admin changes cost items", cF({ a: "fsItem", nm: "Mat A", el: "Direct material", b: "Variable" }, "fin2").ok === false && cF({ a: "fsItem", nm: "Mat A", el: "Direct material", b: "Variable" }, "fin1").ok);
  ok("30.0 cost items: capital has no behaviour, others need one, no duplicates", cF({ a: "fsItem", nm: "Truck", el: "Capital expenditure", b: "Fixed" }, "fin1").items.filter(i => i.nm === "Truck")[0].b === "-" && !cF({ a: "fsItem", nm: "Wages", el: "Direct labour", b: "-" }, "fin1").ok && !cF({ a: "fsItem", nm: "mat a", el: "Direct labour", b: "Fixed" }, "fin1").ok);
  ok("30.0 access: sales staff can't enter costs, and see no cost data", !cF({ a: "fsCost", w: W, lines: [{ n: "1", a: 5 }] }, "sal1").ok && cF({ a: "fsData" }, "sal1").items === undefined);
  const c1 = cF({ a: "fsCost", w: W, lines: [{ n: "1", a: "1,000" }, { n: "2", a: "" }] }, "fin2");
  ok("30.0 costs: a week saves, empty boxes save nothing", c1.ok && c1.cost.length === 1 && c1.cost[0].a === 1000 && c1.cost[0].w === W, c1.error || c1.cost);
  const c2 = cF({ a: "fsCost", w: W, lines: [{ n: "1", a: 1200 }] }, "fin2");
  ok("30.0 costs: changing a saved amount asks for the reason", !c2.ok && c2.confirm, c2);
  const c3 = cF({ a: "fsCost", w: W, lines: [{ n: "1", a: 1200 }], why: "Invoice corrected" }, "fin2");
  ok("30.0 costs: with a reason the change counts, the first entry stays, and it is audited", c3.ok && L.finEff(c3.cost)[W + "|1"] === 1200 && sF.sheets.fin_cost.data.length === 3 && sF.sheets.Audit.data.some(r => r[2] === "Finance cost"), c3.error);
  ok("30.0 costs: a future week is refused", !cF({ a: "fsCost", w: "2026-12-18", lines: [{ n: "1", a: 1 }] }, "fin2").ok);
  const k1 = cF({ a: "fsCust", nm: "Hotel A", ty: "local" }, "sal1"), k2 = cF({ a: "fsProd", nm: "Mutton", un: "kg" }, "sal1");
  ok("30.0 masters: sales staff add customers and products with their own ids; finance can't", k1.ok && k1.cust[0].id === "C001" && k2.ok && k2.prod[0].id === "P001" && !cF({ a: "fsCust", nm: "X" }, "fin2").ok && !cF({ a: "fsCust", nm: "hotel a" }, "sal1").ok);
  const pr1 = cF({ a: "fsPrice", c: "C001", p: "P001", pr: "1,010", f: W }, "sal1");
  ok("30.0 prices: a price from a week on is saved and audited", pr1.ok && L.salesPrice(pr1.prices, "C001", "P001", W).pr === 1010 && sF.sheets.Audit.data.some(r => r[2] === "Selling price"), pr1.error);
  const s1 = cF({ a: "fsSales", w: W, lines: [{ c: "C001", p: "P001", q: "12.5", pr: 1010 }] }, "sal1");
  ok("30.0 sales: a week of sales saves with its total", s1.ok && sF.sheets.sales_lines.data[1][8] === 12625 && L.salesReport(s1.lines, s1.cust, s1.prod, W).cur.t === 12625, s1.error || sF.sheets.sales_lines.data[1]);
  ok("30.0 sales: changing a saved line asks for the reason, then counts", !cF({ a: "fsSales", w: W, lines: [{ c: "C001", p: "P001", q: 0, pr: "" }] }, "sal1").ok && L.salesReport(cF({ a: "fsSales", w: W, lines: [{ c: "C001", p: "P001", q: 0, pr: "" }], why: "Entered twice" }, "sal1").lines, [], [], W).cur.t === 0);
  const k3 = cF({ a: "fsCust", id: "C001", nm: "Hotel A", ty: "local", on: false }, "tadele");
  ok("30.0 masters: the admin archives a customer and its past sales stay", k3.ok && k3.cust[0].on === false && sF.sheets.sales_lines.data.length === 3);
  ok("30.0 app: Finance & sales tab, entry, masters, Excel and the weekly briefing panel", /function fsTab\(\)/.test(html) && /fsSave\("fsCost"/.test(html) && /fsSave\("fsSales"/.test(html) && /fsSave\("fsPrice"/.test(html) && /SUBTOTAL\(109,/.test(html) && /function mdFsPanel/.test(html) && /fsMailPart_\(/.test(gs) && /un: v\.u/.test(html) && /q\.un, 12/.test(gs));
}
// 31.0: finance and Modjo local sales are separate departments; cost entry and the cost summary follow the cost register
{
  const items = [{ n: "1", nm: "Mat A", el: "Direct material", b: "Variable" }, { n: "2", nm: "Wages", el: "Direct labour", b: "Fixed" }, { n: "3", nm: "Power", el: "Manufacturing overhead", b: "Variable" },
    { n: "4", nm: "Rent", el: "Manufacturing overhead", b: "Fixed" }, { n: "5", nm: "Truck", el: "Capital expenditure", b: "-" }];
  const W = "2026-12-04", F = L.finReport([{ w: W, n: "1", a: 1000 }, { w: W, n: "2", a: 200 }, { w: W, n: "3", a: 50 }, { w: W, n: "4", a: 30 }, { w: W, n: "5", a: 500 }], items, W);
  ok("31.0 cost summary: variable and fixed per cost element, as in the register", F.cur.vf["Manufacturing overhead"].join() === "50,30" && F.cur.vf["Direct labour"].join() === "0,200" && F.cur.vf["Direct material"].join() === "1000,0" && F.cur.vf["Capital expenditure"].join() === "0,0", F.cur.vf);
  ok("31.0 cost summary: the element splits add up to the operating cost", Object.keys(F.cur.vf).reduce((t, k) => t + F.cur.vf[k][0] + F.cur.vf[k][1], 0) === F.cur.sum.op && F.cur.sum.op === 1280);
  const sF = { sheets: {}, now: "2026-12-11T09:00:00Z" }; makeEnv(CODE, sF).setup(); sF.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  sF.sheets.Users.data.push(["fin1", "Fin Head", "Finance Head", "1234", "finance", "no", "no", "Y", ""], ["sal1", "Sales One", "Modjo Local Sales", "1234", "sales", "no", "no", "Y", ""]);
  const cF = (o, u) => JSON.parse(makeEnv(CODE, sF).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const xf = cF({ a: "ctx" }, "fin1").ctx.fs, xs = cF({ a: "ctx" }, "sal1").ctx.fs, xa = cF({ a: "ctx" }, "tadele").ctx.fs;
  ok("31.0 access: finance sees finance only, sales sees sales only, the admin sees both", xf.cost && !xf.sv && xs.sv && !xs.cost && xa.cost && xa.sv, [xf, xs, xa]);
  const df = cF({ a: "fsData" }, "fin1"), ds = cF({ a: "fsData" }, "sal1");
  ok("31.0 access: finance gets no sales data and sales gets no cost data", df.items && df.lines === undefined && df.cust === undefined && ds.lines && ds.items === undefined && ds.cost === undefined, [Object.keys(df), Object.keys(ds)]);
  cF({ a: "fsItem", nm: "Mat A", el: "Direct material", b: "Variable" }, "fin1");
  const a1 = cF({ a: "fsCost", w: W, lines: [{ n: "1", a: 500 }] }, "fin1"), a2 = cF({ a: "fsCost", w: W, lines: [{ n: "1", a: "" }], why: "Line removed" }, "fin1");
  ok("31.0 cost entry: a removed line clears the saved amount, with the reason", a1.ok && a2.ok && !L.finEff(a2.cost)[W + "|1"], a2.error);
  const gsx = makeEnv(CODE, sF), k = { e: x => String(x), n: x => String(x), chg: x => String(x), td: a => "<tr>" + a.join("|") + "</tr>", th: a => a.join("|"), tbl: x => "<table>" + x + "</table>", bar: (a, b) => "[" + a + "]" };
  cF({ a: "fsCost", w: W, lines: [{ n: "1", a: 700 }], why: "Back again" }, "fin1");
  const m1 = typeof gsx.fsMailPart_ === "function" ? gsx.fsMailPart_("2026-12-11", true, k) : "";
  ok("31.0 briefing email: finance has its own section, and no sales and cost mixing", /\[Finance\]/.test(m1) && !/Sales less operating cost/.test(m1) && !/Finance and Modjo sales/.test(m1), m1.slice(0, 300));
  ok("31.0 app: separate Finance and Sales tabs, each with its own report and Excel", /fin: fsTab, sales: fsTab/.test(html) && /function finExcel\(\)/.test(html) && /function salesExcel\(\)/.test(html) && /function finReportView\(\)/.test(html) && !/Sales less operating cost/.test(html));
  ok("31.0 app: cost entry is a list of lines with the cost item picked and the amount typed", /data-fci=/.test(html) && /data-fca=/.test(html) && /Add a line/.test(html));
}
// 33.0: service slaughter tracker: plan, booked and confirmed heads per customer and species; a hot carcass weight per carcass
{
  const sV = { sheets: {}, now: "2026-12-18T09:00:00Z" }; makeEnv(CODE, sV).setup(); sV.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  sV.sheets.Users.data.push(["vw1", "Viewer One", "Viewer", "1234", "", "no", "no", "Y", ""]);
  const cV = (o, u) => JSON.parse(makeEnv(CODE, sV).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  // 38.0 (Tadele): the tracker is removed: nobody sees it, and its actions are refused
  const x1 = cV({ a: "ctx" }, "robel").ctx.svt, x2 = cV({ a: "ctx" }, "tadele").ctx.svt;
  ok("38.0 tracker removed: no access for anyone, admin included", !x1.v && !x1.e && !x2.v && !x2.e, [x1, x2]);
  ok("38.0 tracker removed: its data and saves are refused", !cV({ a: "svtData" }, "robel").ok && !cV({ a: "svtHcw", d: "2026-12-18", cu: "CUS-001", sp: "GOT", add: [10] }, "robel").ok && !cV({ a: "svtBook", d: "2026-12-18", lines: [] }, "tadele").ok);
}
// 33.1: emails only from the admin's own Google Workspace address, through the sender web app; held, never sent from the server's account
{
  const sM = { sheets: {}, now: "2026-12-19T09:00:00Z" }; const g0 = makeEnv(CODE, sM); g0.setup();
  const setS = (k, v) => { const r = sM.sheets.Settings.data.find(x => x[0] === k); if (r) r[1] = v; else sM.sheets.Settings.data.push([k, v]); };
  setS("mail", JSON.stringify({ name: "LUNA Slaughterhouse App", prov: "relay", d: true, w: true, m: true }));
  const r1 = makeEnv(CODE, sM).sendMail_(["a@example.com"], "Test", "<p>x</p>");
  ok("33.1 relay: with the sender not set up, the email is held and nothing goes out through Google", r1.ok === false && r1.held && !(sM.mail || []).length && sM.sheets.Log.data.some(r => r[2] === "Email held"), r1);
  let got = null; sM.fetch = (u, o) => { got = { u, b: JSON.parse(o.payload) }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: true, from: "me@example.org" }) }; };
  setS("mailRelay", JSON.stringify({ url: "https://script.google.com/macros/s/AKfyc-test_1/exec", key: "k".repeat(32) }));
  const r2 = makeEnv(CODE, sM).sendMail_(["a@example.com"], "Test", "<p>x</p>");
  ok("33.1 relay: set up, the email goes to the sender web app with the key, and not through Google", r2.ok && r2.via === "relay" && got.b.key === "k".repeat(32) && got.b.to[0] === "a@example.com" && !(sM.mail || []).length, r2);
  sM.fetch = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ ok: false, error: "wrong key" }) });
  const r3 = makeEnv(CODE, sM).sendMail_(["a@example.com"], "Test", "<p>x</p>");
  ok("34.2 relay: the refusal reason from the sender shows in the app", /wrong key/.test(r3.error || ""), r3.error);
  ok("33.1 relay: when the sender refuses, nothing falls back to Google", r3.ok === false && r3.held && !(sM.mail || []).length, r3);
  setS("mailRelay", JSON.stringify({ url: "https://evil.example.com/exec", key: "k".repeat(32) }));
  ok("33.1 relay: only a Google Apps Script web app address is used", makeEnv(CODE, sM).sendMail_(["a@example.com"], "Test", "x").held === true);
  setS("mailRelay", "");
  const ad = (o) => JSON.parse(makeEnv(CODE, sM).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: "tadele", pin: "1234" }, o)) } }).s);
  sM.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  const s1 = ad({ a: "adminMail", prov: "relay" }), k1 = JSON.parse(sM.sheets.Settings.data.find(r => r[0] === "mailRelay")[1]);
  ok("33.1 relay: choosing it makes the key on the server, with no address yet", s1.ok !== false && k1.key.length >= 20 && k1.url === "", s1.error || k1);
  ok("33.1 relay: only a Google Apps Script web app address is accepted, and the key stays", ad({ a: "adminMail", relayUrl: "https://evil.example.com/x" }).ok === false && ad({ a: "adminMail", relayUrl: "https://script.google.com/macros/s/AKfyc-x_1/exec" }).ok !== false && JSON.parse(sM.sheets.Settings.data.find(r => r[0] === "mailRelay")[1]).key === k1.key);
  ok("34.1 relay: a Google Workspace web app address (with /a/macros/<domain>/) is accepted and used", ad({ a: "adminMail", relayUrl: "https://script.google.com/a/macros/example.org/s/AKfyc-x_2/exec" }).ok !== false && JSON.parse(sM.sheets.Settings.data.find(r => r[0] === "mailRelay")[1]).url.indexOf("/a/macros/example.org/") > 0 && ad({ a: "adminMail", relayUrl: "https://script.google.com/a/macros/ex ample/s/x/exec" }).ok === false);
  sM.sheets.Users.data.forEach((r2) => { if (r2[0] === "tadele") r2[8] = "t@example.com"; });
  const tst = ad({ a: "adminMailTest", w: "day" });
  ok("34.1 relay: a test that is held says so and is not logged as sent", tst.ok === false && sM.sheets.Log.data.some(r => r[2] === "Email test" && /^not sent/.test(r[5])), tst);
  const rel = require("fs").readFileSync(__dirname + "/../relay/Code.gs", "utf8");
  ok("33.1 relay script: it refuses a wrong key and keeps no key in the repository", /Q !== K/.test(rel) && /no key in this script yet/.test(rel) && /var KEY = "PASTE THE KEY HERE";/.test(rel));
}
// 34.0: no daily report until Production (Dr. Robel) has entered the day; it goes out once the day is entered
{
  const sD = { sheets: {}, now: "2026-12-19T15:00:00Z" }; makeEnv(CODE, sD).setup();
  sD.sheets.Users.data.forEach((r2, i) => { if (i) { r2[3] = "1234"; if (r2[0] === "tadele") r2[8] = "t@example.com"; } });
  const mrow = sD.sheets.Settings.data.find(r => r[0] === "mail"); const mv = JSON.stringify({ name: "LUNA Slaughterhouse App", prov: "google", d: true, w: true, m: true });
  if (mrow) mrow[1] = mv; else sD.sheets.Settings.data.push(["mail", mv]);
  makeEnv(CODE, sD).mdEvening();
  ok("36.6 daily report: nothing goes out while Production is not entered; it waits", !(sD.mail || []).length && sD.sheets.Settings.data.some(r => r[0] === "dailyWait" && r[1] === "2026-12-19"));
  sD.sheets.Settings.data.push(["dailyWait", new (makeEnv(CODE, sD).Date || Date)("2026-12-18T21:00:00Z")]);
  ok("34.1 settings: a date that Sheets turned into a Date is read as the day", makeEnv(CODE, sD).settingsRaw_("dailyWait") === "2026-12-19", makeEnv(CODE, sD).settingsRaw_("dailyWait"));
  ok("34.0 emails: ante mortem columns are gone from the daily briefing, service performance has fees and by-product sales", /\["Line", "Slaughtered", "PM passed", "PM condemned"\]/.test(gs) && /Service fee revenue/.test(gs) && /By-product sales/.test(gs) && !/"Inspected", "Approved", "Held", "Rejected"/.test(gs));
}
// 34.0: by-product sales per company week and service fee revenue
{
  const prod = [{ id: "P1", nm: "Shoat Tripe", u: "kg" }, { id: "P2", nm: "Goat Carcass", u: "kg" }, { id: "P3", nm: "Goat & Sheep", u: "head" }];
  const W = "2026-12-18", B = L.bypWeeks([{ w: W, c: "C1", p: "P1", q: 10, pr: 100 }, { w: W, c: "C1", p: "P2", q: 5, pr: 1000 }, { w: W, c: "C2", p: "P3", q: 50, pr: 200 }], prod, "2026-12-19", "2026-12-19");
  ok("34.0 by-products: only by-product lines count (no carcass, no service fee), for the company week", B.length === 1 && B[0].w === W && B[0].t === 1000 && B[0].has && B[0].items.length === 1, B);
  const F = L.svcFees({ SHG: 10, CAT: 2 }, { "SRV|SHG": { p: 200 }, "SRV|CAT": { p: 2300 } });
  ok("34.0 fees: service fee revenue per species at the saved fee per head", F.SHG === 2000 && F.CAT === 4600 && F.t === 6600);
}
{ // 35.0: service economics against the daily minimum (made-up rates; the real ones stay in the Settings sheet)
  const Lx = makeEnv(CODE, { sheets: {} }).L;
  const E = Lx.svcEcon({ SHG: 80, CAT: 5 }, 1, { "SRV|SHG": { p: 10 } }, { min: { SHG: 100, CAT: 4 }, byp: { SHG: 20, CAT: 150 }, fee: { CAT: 100 }, src: "test" });
  ok("35 service economics: per head, against the minimum, each species apart", E.ok && E.sp.SHG.per === 30 && E.sp.SHG.gap === 600 && E.sp.CAT.gap === -250 && E.sp.SHG.ratio === 2 && E.tot === 3650, E);
  const T = Lx.svcEconText(E, "today").join(" ");
  ok("35 service performance: one or two short sentences with the net shortfall", T === "Goat & sheep 80% of the 100 target (80), cattle 125% of the 4 target (5). The shortfall cost about 350 ETB in fees and by-products.", T);
  const E2 = Lx.svcEcon({ SHG: 80, CAT: 5 }, 2, { "SRV|SHG": { p: 10 } }, { min: { SHG: 100, CAT: 4 }, byp: { SHG: 20, CAT: 150 }, fee: { CAT: 100 }, cost: { adm: 100.5, mfg: 20.25 } });
  ok("35 service financials: daily costs for the days, performance = revenue - cost", E2.adm === 201 && E2.mfg === 40.5 && E2.cost === 241.5 && E2.perf === 3650 - 241.5, E2);
  const E3 = Lx.svcEcon({ SHG: 80, CAT: 5 }, 2, {}, { fee: { SHG: 10, CAT: 100 }, byp: { SHG: 20, CAT: 150 }, cost: { adm: 100, mfg: 20 }, costDay: { "2026-12-20": 500 } }, ["2026-12-19", "2026-12-20"]);
  ok("36.6 service economics: a day's actual cost replaces the standard for that day, and the split is not shown", E3.cost === 620 && E3.adm === null && E3.mfg === null && E3.actual === true && E3.perf === E3.tot - 620, JSON.stringify([E3.cost, E3.perf]));
  ok("35 service economics: no rates, nothing shown", Lx.svcEcon({ SHG: 5, CAT: 0 }, 1, {}, {}).ok === false);
}
{ // 35.1: a day's reports at a set time, only once Production is entered
  const sT = { sheets: {}, now: "2026-12-19T19:30:00Z" }; makeEnv(CODE, sT).setup();
  sT.sheets.Users.data.forEach((r2, i) => { if (i) { r2[3] = "1234"; if (r2[0] === "tadele") r2[8] = "t@example.com"; } });
  const setT = (k, v) => { const r = sT.sheets.Settings.data.find(x => x[0] === k); if (r) r[1] = v; else sT.sheets.Settings.data.push([k, v]); };
  setT("mail", JSON.stringify({ name: "LUNA Slaughterhouse App", prov: "google", d: true, w: true, m: true }));
  setT("dailyAt", JSON.stringify({ d: "2026-12-19", at: "2026-12-20 00:00", until: "2026-12-20 06:00" }));
  const cT = (o, u) => JSON.parse(makeEnv(CODE, sT).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  cT({ a: "save", k: "prod", d: "2026-12-19", rows: [{ ic: "PR-OWN-LGOT", ch: "FC", q: 100 }, { ic: "PR-OWN-LGOT-PCS", ch: "FC", q: 10 }], sl: [{ ic: "AM-OWN-SHG", bt: [10] }] }, "robel");
  makeEnv(CODE, sT).dailyWaitTick_();
  ok("35.1 set time: before it, nothing goes out even with Production entered", !(sT.mail || []).length);
  sT.now = "2026-12-19T21:05:00Z"; makeEnv(CODE, sT).dailyWaitTick_();
  ok("35.1 set time: from it, the day's reports go out and the setting clears", (sT.mail || []).length >= 1 && sT.sheets.Settings.data.some(r => r[0] === "dailyAt" && r[1] === "") && sT.sheets.Log.data.some(r => r[2] === "Daily report sent at the set time"));
  const sU = { sheets: {}, now: "2026-12-20T03:10:00Z" }; makeEnv(CODE, sU).setup();
  sU.sheets.Settings.data.push(["dailyAt", JSON.stringify({ d: "2026-12-19", at: "2026-12-20 00:00", until: "2026-12-20 06:00" })]);
  makeEnv(CODE, sU).dailyWaitTick_();
  ok("36.6 set time: without Production nothing goes out at the set time", !sU.sheets.Log.data.some(r => r[2] === "Daily report sent at the set time") && !(sU.mail || []).length);
  sU.now = "2026-12-20T07:10:00Z"; makeEnv(CODE, sU).dailyWaitTick_();
  ok("36.6 set time: still no Production at the end time, so nothing is sent and the setting clears", !(sU.mail || []).length && sU.sheets.Log.data.some(r => r[2] === "Daily report not sent"));
  // 36.2 (Tadele): "only": "md" sends the Managing Director's own email alone
  const sM = { sheets: {}, now: "2026-12-20T06:40:00Z" }; makeEnv(CODE, sM).setup();
  sM.sheets.Users.data.push(["mdtest", "MD Test", "Managing Director", "1234", "rep", "no", "no", "Y", ""]);
  const mdRow = sM.sheets.Users.data.find((r2, i) => i && /managing director/i.test(String(r2[2])));
  sM.sheets.Users.data.forEach((r2, i) => { if (i) r2[8] = r2[0] + "@example.com"; });
  sM.sheets.Settings.data.push(["mail", JSON.stringify({ name: "LUNA Slaughterhouse App", prov: "google", d: true, w: true, m: true })]);
  sM.sheets.Settings.data.push(["dailyAt", JSON.stringify({ d: "2026-12-19", at: "2026-12-20 09:30", until: "2026-12-20 12:00", only: "md" })]);
  sM.sheets.Data.data.push(["prod", "2026-12-19", JSON.stringify({ rows: [{ ic: "PR-SRV-SHG", ch: "", cu: "CUS-001", q: 500 }, { ic: "PR-SRV-SHG-PCS", ch: "", cu: "CUS-001", q: 60 }] }), "robel", "2026-12-19 18:00"]);
  makeEnv(CODE, sM).dailyWaitTick_();
  const toM = (sM.mail || []).map(m => m.to);
  ok("36.2 MD only: just the Managing Director's email goes out, nothing to management", !!mdRow && toM.length === 1 && toM[0] === mdRow[0] + "@example.com" && sM.sheets.Log.data.some(r => r[2] === "MD briefing sent at the set time"), JSON.stringify(toM));
  // 36.4 (Tadele): the admin's Send to MD sends that day's MD briefing now, to the MD only, and clears that day's set time
  sM.sheets.Settings.data.find(r => r[0] === "dailyAt")[1] = JSON.stringify({ d: "2026-12-19", at: "2026-12-20 23:00", only: "md" });
  sM.mail = []; sM.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  const rN = JSON.parse(makeEnv(CODE, sM).doPost({ postData: { contents: JSON.stringify({ u: "tadele", pin: "1234", a: "adminMdNow", d: "2026-12-19" }) } }).s);
  const toN = (sM.mail || []).map(m => m.to);
  ok("36.4 Send to MD: the MD alone gets it at once, and the set time of that day is cleared", rN.ok && toN.length === 1 && toN[0] === "mdtest@example.com" && sM.sheets.Settings.data.find(r => r[0] === "dailyAt")[1] === "" && sM.sheets.Log.data.some(r => r[2] === "MD briefing sent now"), JSON.stringify([rN.error, toN]));
  const rX = JSON.parse(makeEnv(CODE, sM).doPost({ postData: { contents: JSON.stringify({ u: "robel", pin: "1234", a: "adminMdNow", d: "2026-12-19" }) } }).s);
  ok("36.4 Send to MD: only the admin can send it", !rX.ok);
  ok("36.5 subject: ends with the app's name", (sM.mail || [])[0] && sM.mail[0].subject === "Daily briefing · Saturday 19 December 2026 · LUNA Slaughterhouse App", JSON.stringify((sM.mail || []).map(m => m.subject)));
  ok("36.5 subject: the management briefing and the material report end with it too", /subj_\("Daily management briefing · "/.test(gs) && /subj_\("Material report · "/.test(gs) && !/"LUNA [a-z ]*briefing · "/.test(gs));
  ok("36.4 Send to MD: the button shows to the admin on the daily briefing", /X\.su && w === "day" \? '<button class="fsbtn" id="mdSendB">/.test(html));
}
{ // 36.1: the top line in tons, reserved against produced, and the customer furthest below its reservation
  const day = "2026-12-12";
  const docs = { ["order|" + day]: [{ ic: "RS-SRV-SHG", cu: "CUS-001", q: 7000 }, { ic: "RS-SRV-CAT", cu: "CUS-002", q: 5000 }, { ic: "RS-OWN-VEAL", ch: "FC", q: 6 }, { ic: "RS-OWN-VEAL-KG", ch: "FC", q: 1000 }],
    ["prod|" + day]: [{ ic: "PR-SRV-SHG", cu: "CUS-001", q: 7100 }, { ic: "PR-SRV-SHG-PCS", cu: "CUS-001", q: 700 }, { ic: "PR-SRV-CAT", cu: "CUS-002", q: 3000 }, { ic: "PR-SRV-CAT-PCS", cu: "CUS-002", q: 25 }] };
  const s = L.mdSum([L.mdDay(day, (k, d) => (docs[k + "|" + d] || null), {})]), T = L.tonHead(s);
  ok("36.1 top line: plan and actual in tons, and the customer furthest below its reservation", T === "Plan 13 ton, actual 10 ton (78%). Bilasot cattle 2 ton below the reservation.", T);
  const docs2 = { ["prod|" + day]: docs["prod|" + day], ["cp|" + day]: [{ ic: "AM-SRV-SHG", cu: "CUS-001", q: 800 }, { ic: "AM-SRV-CAT", cu: "CUS-002", q: 20 }] };
  const T2 = L.tonHead(L.mdSum([L.mdDay(day, (k, d) => (docs2[k + "|" + d] || null), {})]));
  ok("36.7 top line: without reservations, the confirmed plan in heads per species against the heads, and the tons produced", T2 === "Plan 800 shoat and 20 cattle, actual 700 shoat (88%) and 25 cattle (125%), 10 ton produced.", T2);
}

{ // 37.0 (Tadele): own and service kept apart in the MD briefing, each against its own plan
  const day = "2026-12-12";
  const docs = { ["order|" + day]: [{ ic: "RS-OWN-VEAL", ch: "FC", q: 6 }, { ic: "RS-OWN-VEAL-KG", ch: "FC", q: 1000 }],
    ["prod|" + day]: [{ ic: "PR-OWN-VEAL", ch: "FC", q: 6 }, { ic: "PR-OWN-VEAL-KG", ch: "FC", q: 900 }, { ic: "PR-SRV-SHG", cu: "CUS-001", q: 7100 }, { ic: "PR-SRV-SHG-PCS", cu: "CUS-001", q: 700 }, { ic: "PR-SRV-CAT", cu: "CUS-002", q: 3000 }, { ic: "PR-SRV-CAT-PCS", cu: "CUS-002", q: 25 }] };
  const s = L.mdSum([L.mdDay(day, (k, d) => (docs[k + "|" + d] || null), {})]), PM = { "OWN|VEAL": { p: 100 } };
  const O = L.mdOwn(s, PM), T = L.mdTop(s, PM);
  ok("37.0 own: reserved against produced kg per product, valued at the saved price", O.rows.length === 1 && O.rows[0].rk === 1000 && O.rows[0].ak === 900 && Math.round(O.rows[0].att * 100) === 90 && O.t.val === 90000, JSON.stringify(O));
  ok("37.0 top line: own against its own reservation", T.own === "Own: reserved 1 ton, produced 0.9 ton (90%).", T.own);
  ok("37.0 top line: service on its own line, never against the own reservation", T.srv === "Service: 700 shoat and 25 cattle, 10 ton produced.", T.srv);
  ok("37.0 MD email: own and service sections, and the financials", /bar\("Own slaughter"/.test(gs) && /bar\("Financials"/.test(gs) && /TOP\.own/.test(gs) && /TOP\.srv/.test(gs));
  // 37.1 (Tadele): own net margin after the livestock purchase cost per kg carcass, and the plant's daily result
  const PM2 = { "OWN|VEAL": { p: 100 }, "OWC|VEAL": { p: 80 } }, O2 = L.mdOwn(s, PM2);
  ok("37.1 own: revenue less the purchase cost per kg carcass gives the net margin", O2.rows[0].cst === 72000 && O2.rows[0].net === 18000 && O2.t.net === 18000 && O2.t.valC === 90000, JSON.stringify(O2.t));
  const N2 = L.mdNet(O2, { ok: true, tot: 50000, cost: 30000 });
  ok("37.1 daily result: service revenue plus own margin less the daily costs", N2.contr === 68000 && N2.net === 38000 && N2.ownRev === 90000 && N2.ownCst === 72000, JSON.stringify(N2));
  const O3 = L.mdOwn(s, PM);
  ok("37.1 own: a product without a purchase cost stays out of the net margin, and is named", O3.t.akC === 0 && O3.t.left.length === 1 && O3.t.left[0].why === "no purchase cost" && L.mdNet(O3, { ok: true, tot: 50000, cost: 30000 }).ownMar === null, JSON.stringify(O3.t));
  const F2 = L.mdFin(s, Object.assign(L.priceMap(), { "OWN|VEAL": { p: 100 }, "OWC|VEAL": { p: 80 } }), 1);
  ok("37.1 management financials: own livestock cost per kg carcass", Math.round(F2.cost.live) === 72000 && F2.liveKg === true && !F2.liveMiss, JSON.stringify(F2.cost));
  ok("37.1 price list: purchase costs carry no figures in the code", L.PRICE_ROWS().filter(r => r[4] === "OWC").every(r => r[3] === null) && L.PRICE_ROWS().some(r => r[0] === "OWN|GOACAR" && r[3] === null));
  const PL = L.priceList({ v: { "OWN|GOACAR": 5 }, est: { "OWN|GOACAR": "test" }, by: "x", at: "2026-12-25" }).find(o => o.k === "OWN|GOACAR");
  ok("37.1 price list: an estimate stays marked as one", PL.fl === "assumption" && /^Estimate: /.test(PL.src), JSON.stringify(PL));
}

{ // 36.8 (Tadele): with emails on hold, nothing goes out, the management digest included
  const sH = { sheets: {}, now: "2026-12-21T15:10:00Z" }; makeEnv(CODE, sH).setup();
  sH.sheets.Users.data.forEach((r2, i) => { if (i) { r2[3] = "1234"; r2[8] = r2[0] + "@example.com"; } });
  sH.sheets.Settings.data.push(["mail", JSON.stringify({ name: "LUNA Slaughterhouse App", prov: "google", d: true, w: true, m: true, hold: true })]);
  sH.sheets.Data.data.push(["prod", "2026-12-21", JSON.stringify({ rows: [{ ic: "PR-SRV-SHG", ch: "", cu: "CUS-001", q: 500 }, { ic: "PR-SRV-SHG-PCS", ch: "", cu: "CUS-001", q: 60 }] }), "robel", "2026-12-21 17:00"]);
  const eH = makeEnv(CODE, sH); eH.mdEvening(); eH.dailyDigest(); eH.dailyDigestSend_("2026-12-21");
  ok("36.8 hold: no email at all, the management digest included, and the Log says so", !(sH.mail || []).length && sH.sheets.Log.data.some(r => r[2] === "Email held"), JSON.stringify((sH.mail || []).map(m => m.to)));
}

{ // 38.0 (Tadele): the next plan is the next day's reservation; ante mortem is no part of it
  const Ly = makeEnv(CODE, { sheets: {} }).L;
  const am = [{ ic: "AM-OWN-SHG", q: 999 }];
  const res = [{ ic: "RS-SRV-CAT", cu: "CUS-002", q: 5000 }, { ic: "RS-SRV-CAT-PCS", cu: "CUS-002", q: 50 }, { ic: "RS-SRV-SHG", cu: "CUS-001", q: 6000 }, { ic: "RS-SRV-SHG-PCS", cu: "CUS-001", q: 600 },
    { ic: "RS-OWN-MUTN", ch: "FC", q: 400 }, { ic: "RS-OWN-MUTN-PCS", ch: "FC", q: 40 }, { ic: "RS-OWN-SAGB", ch: "EK", q: 100 }, { ic: "RS-OWN-SAGB-PCS", ch: "EK", q: 4 }];
  const N2 = Ly.nextPlan("2026-12-20", (k, d) => k === "am" ? am : k === "order" ? res : null), T2 = Ly.nextPlanText(N2);
  ok("38.0 next plan: reserved carcass pieces per species, own and service; cuts are not heads; ante mortem ignored", N2.has && N2.OWN.SHG === 40 && N2.SRV.SHG === 600 && N2.SRV.CAT === 50 && N2.OWN.CAT === 0, JSON.stringify(N2));
  ok("38.0 next plan text: reserved heads and the service tons per customer", /^Reserved 640 goat & sheep \(600 service\) and 50 cattle \(50 service\)\. Plan 11 ton, reserved: Bilasot 5 ton cattle, Yabu 6 ton shoat\.$/.test(T2), T2);
  ok("38.0 next plan: none entered says so", Ly.nextPlanText(Ly.nextPlan("2026-12-21", () => null)) === "No reservation entered yet for this day.");
  const F = Ly.mdFulfil([{ nm: "Yabu", SHG: { pl: 600, ok: 550 }, CAT: { pl: 0, ok: 0 } }, { nm: "Bilasot", SHG: { pl: 0, ok: 0 }, CAT: { pl: 20, ok: 25 } }], { rows: [{ nm: "Mutton", rk: 400, ak: 380 }, { nm: "Veal", rk: 0, ak: 50 }] });
  ok("38.0 fulfilment: unfulfilled and above-plan per customer and species, and per own product in kg", F.text === "Unfulfilled reservations: Yabu 50 shoat, Mutton 20 kg. Above the reservation: Bilasot 5 cattle.", F.text);
  const sP = { sheets: {}, now: "2026-12-26T09:00:00Z" }; const eP = makeEnv(CODE, sP); eP.setup();
  sP.sheets.Data.data.push(["order", "2026-12-26", JSON.stringify({ rows: res.map(r => Object.assign({ ch: "", cu: "" }, r)) }), "robel", "2026-12-26 07:00"], ["am", "2026-12-26", JSON.stringify({ rows: [{ ic: "AM-SRV-SHG", cu: "CUS-001", q: 999, rj: 0 }] }), "tekeste", "2026-12-25 19:00"]);
  const mp = eP.loadData_();
  ok("38.0 server: the plan of the day comes from that day's reservation, not the ante mortem", mp["cp|2026-12-26"] && mp["cp|2026-12-26"].rows.some(r => r.ic === "AM-SRV-SHG" && r.cu === "CUS-001" && r.q === 600), JSON.stringify(mp["cp|2026-12-26"]));
  const P = Ly.planFromOrder(res);
  ok("38.0 plan: the same day's reservation becomes the plan rows", P.length === 3 && P.some(r => r.ic === "AM-SRV-CAT" && r.cu === "CUS-002" && r.q === 50) && P.some(r => r.ic === "AM-OWN-SHG" && r.q === 40), JSON.stringify(P));
}
{ // 35.3: reservations in pieces and kg for every line, service too; compared with production in each unit
  const Lz = makeEnv(CODE, { sheets: {} }).L;
  ok("35.3 reservation: every reservation product has pieces and kg, service included", Lz.items("order").filter(it => !it.pair).every(it => it.mate));
  const doc = { order: [{ ic: "RS-OWN-VEAL", ch: "FC", q: 4 }, { ic: "RS-OWN-VEAL-KG", ch: "FC", q: 120 }], prod: [{ ic: "PR-OWN-VEAL", ch: "FC", q: 3 }, { ic: "PR-OWN-VEAL-KG", ch: "FC", q: 100 }] };
  const P = Lz.plan("2026-12-19", (k) => doc[k] || null), v = P.items.filter(x => x.p === "VEAL");
  ok("35.3 reservation: reserved and produced compared in pieces and in kg", v.length === 2 && v[0].u === "PCS" && v[0].res === 4 && v[0].act === 3 && v[1].u === "KG" && v[1].res === 120 && v[1].act === 100 && P.tot.rp === 4 && P.tot.rk === 120, v);
}
{ // 39.0 (Tadele): the weekly production entry, one total per company week (Friday to Thursday)
  const Lw = makeEnv(CODE, { sheets: {} }).L;
  ok("39.0 week: every date belongs to the week that starts on its Friday", Lw.wkFri("2026-12-18") === "2026-12-18" && Lw.wkFri("2026-12-24") === "2026-12-18" && Lw.wkFri("2026-12-25") === "2026-12-25" && Lw.wkFri("2026-12-21") === "2026-12-18");
  const cu = Lw.CUSTOMER_ROWS[0][0];
  ok("39.0 week: a week must start on a Friday", !!Lw.cleanWk({ d: "2026-12-19", rows: [{ ic: "WK-GOAT", cu: "OWN", ah: 10, ak: 100 }] }, "2026-12-25").err);
  ok("39.0 week: a future week is refused", !!Lw.cleanWk({ d: "2027-01-01", rows: [{ ic: "WK-GOAT", cu: "OWN", ah: 10, ak: 100 }] }, "2026-12-25").err);
  ok("39.0 week: an unknown customer is refused", !!Lw.cleanWk({ d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "NOPE", ah: 10, ak: 100 }] }, "2026-12-25").err);
  ok("39.0 week: the same animal and customer twice is refused", !!Lw.cleanWk({ d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "OWN", ah: 1 }, { ic: "WK-GOAT", cu: "OWN", ah: 2 }] }, "2026-12-25").err);
  const C = Lw.cleanWk({ d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "OWN", ph: 100, pk: 1000, ah: 90, ak: 900 }, { ic: "WK-CATTLE", cu: cu, ph: 50, pk: 0, ah: 40, ak: 2 }, { ic: "WK-SHEEP", cu: "OWN" }] }, "2026-12-25");
  ok("39.0 week: empty lines dropped, odd kg per head warned", !C.err && C.rows.length === 2 && C.warn.some(w => /kg per head/.test(w)), JSON.stringify(C));
  const PM = { "OWN|GOACAR": { p: 1200 }, "OWC|GOACAR": { p: 1000 } };
  const W = Lw.wkCalc({ d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "OWN", ph: 100, pk: 1000, ah: 90, ak: 900 }, { ic: "WK-SHEEP", cu: "OWN", ah: 10, ak: 100 }, { ic: "WK-CATTLE", cu: cu, ph: 50, ah: 40, ak: 6000 }, { ic: "WK-GOAT", cu: cu, ph: 300, ah: 310, ak: 3000 }] },
    PM, { fee: { SHG: 10, CAT: 100 }, byp: { SHG: 5, CAT: 50 }, cost: { adm: 100, mfg: 50 } });
  ok("39.0 week report: service revenue from heads at fee and by-product rates, never added across species", W.E.feeV === 310 * 10 + 40 * 100 && W.E.bypV === 310 * 5 + 40 * 50 && W.sp.SHG.srv.ah === 310 && W.sp.CAT.srv.ah === 40, JSON.stringify(W.E));
  ok("39.0 week report: own meat at transfer price less purchase cost; unpriced animals are named, not guessed", W.own.val === 900 * 1200 && W.own.cst === 900 * 1000 && W.own.net === 180000 && W.own.left.length === 1 && W.own.left[0].nm === "Sheep", JSON.stringify(W.own));
  ok("39.0 week report: seven days of processing and fixed cost; net = service + own margin - cost", W.cost === 7 * 150 && W.net === 310 * 15 + 40 * 150 + 180000 - 1050, String(W.net));
  ok("39.0 week report: one customer line per customer, ranked by revenue", W.cus.length === 1 && W.cus[0].rank === 1 && W.cus[0].ah.SHG === 310 && W.cus[0].ah.CAT === 40, JSON.stringify(W.cus));
  const sW = { sheets: {}, now: "2026-12-25T09:00:00Z" }; makeEnv(CODE, sW).setup(); sW.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  sW.sheets.Users.data.push(["vw2", "Viewer Two", "Viewer", "1234", "", "no", "no", "Y", ""]);
  const cW = (o, u) => JSON.parse(makeEnv(CODE, sW).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const sv = cW({ a: "wkSave", d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "OWN", ph: 100, ah: 90, ak: 900 }] }, "robel");
  ok("39.0 server: Production saves the week; it is read back with who saved it", sv.ok && cW({ a: "wkGet" }, "robel").weeks["2026-12-18"].rows[0].ah === 90, JSON.stringify(sv));
  ok("39.0 server: someone without Production cannot save or read the week", !cW({ a: "wkSave", d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "OWN", ah: 1 }] }, "vw2").ok && !cW({ a: "wkGet" }, "vw2").ok);
  const sv2 = cW({ a: "wkSave", d: "2026-12-18", rows: [{ ic: "WK-GOAT", cu: "OWN", ph: 100, ah: 95, ak: 950 }] }, "robel");
  ok("39.0 server: a correction keeps the old version in History and one line in the sheet", sv2.ok && sW.sheets.Data.data.filter(r => r[0] === "wk").length === 1 && sW.sheets.History.data.some(r => r[0] === "wk"));
}
{ // 40.0 (Tadele): the official system notice, acknowledged once per person and kept as an audit trail
  const sN = { sheets: {}, now: "2026-12-26T06:00:00Z" }; makeEnv(CODE, sN).setup(); sN.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  const cN = (o, u) => JSON.parse(makeEnv(CODE, sN).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const n1 = cN({ a: "ctx" }, "robel").ctx.notice;
  ok("40.0 notice: every user gets it, not yet acknowledged, effective 31 Dec 2026", n1 && n1.on && !n1.acked && n1.date === "2026-12-31" && n1.title === "IMPORTANT SYSTEM NOTICE" && /permanently discontinued on \*\*December 31, 2026\*\*/.test(n1.body) && /January 1, 2027/.test(n1.body), JSON.stringify(n1).slice(0, 200));
  ok("40.0 notice: the login screen gets the date only", JSON.parse(makeEnv(CODE, sN).doPost({ postData: { contents: JSON.stringify({ a: "people" }) } }).s).notice.date === "2026-12-31");
  const a1 = cN({ a: "noticeAck", id: n1.id }, "robel"), a2 = cN({ a: "noticeAck", id: n1.id }, "robel");
  ok("40.0 notice: acknowledging records user, name, date and time once", a1.ok && a2.ok && sN.sheets.NoticeAck.data.filter(r => r[1] === "robel").length === 1 && cN({ a: "ctx" }, "robel").ctx.notice.acked, JSON.stringify(sN.sheets.NoticeAck.data));
  ok("40.0 notice: an old notice id is refused", !cN({ a: "noticeAck", id: "old" }, "robel").ok);
  ok("40.0 notice: only the admin lists and edits", !cN({ a: "noticeList" }, "robel").ok && !cN({ a: "noticeSet", date: "2026-12-31", title: "x", body: "y" }, "robel").ok);
  const L1 = cN({ a: "noticeList" }, "tadele");
  ok("40.0 notice: the admin sees who acknowledged, and no PINs", L1.ok && L1.n === 1 && L1.users.some(u => u.u === "robel" && u.at) && !JSON.stringify(L1).includes("1234"));
  const s1 = cN({ a: "noticeSet", date: "2027-01-15", title: "T2", body: "B2", on: true, again: true }, "tadele");
  ok("40.0 notice: a new version asks everyone again; acknowledging does not change permissions", s1.ok && s1.cfg.date === "2027-01-15" && !cN({ a: "ctx" }, "robel").ctx.notice.acked && cN({ a: "ctx" }, "robel").ctx.su === false);
  ok("40.0 notice: the app greets by the phone's clock and keeps the notice in System notices", /h >= 5 && h < 12 \? "Good Morning"/.test(html) && /LOCAL SERVER ONLY/.test(html) && /I Acknowledge and Understand/.test(html) && /data-more="' \+ v|row\("ntc"/.test(html));
}
{ // 41.0 (Tadele): the Support & Assistance Center
  const sS = { sheets: {}, now: "2026-12-28T06:00:00Z" }; makeEnv(CODE, sS).setup(); sS.sheets.Users.data.forEach((r2, i) => { if (i) r2[3] = "1234"; });
  sS.sheets.Users.data.push(["agent1", "Support Agent", "IT Officer", "1234", "support", "no", "no", "yes", ""]);
  const cS = (o, u) => JSON.parse(makeEnv(CODE, sS).doPost({ postData: { contents: JSON.stringify(Object.assign({ u: u || "tadele", pin: "1234" }, o)) } }).s);
  const d0 = cS({ a: "supData" }, "robel");
  ok("41.0 support: every user opens the center, with their own name and role, and sees the support team", d0.ok && d0.me.u === "robel" && !d0.me.staff && d0.agents.some(a => a.u === "tadele") && d0.agents.some(a => a.u === "agent1"));
  const n1 = cS({ a: "supNew", type: "issue", subj: "Save button does nothing", text: "On Production the save button does not respond.", pri: "High", cat: "Data entry", mod: "Production", dev: "Android" }, "robel");
  ok("41.0 support: an issue gets an automatic reference number", n1.ok && /^TKT-2612-0001$/.test(n1.ref), n1);
  const n2 = cS({ a: "supNew", type: "feedback", subj: "Dark mode for reports", text: "Please add it.", stars: 4, cat: "New feature" }, "robel");
  ok("41.0 support: a suggestion gets its own reference, numbered in the same month", n2.ok && n2.ref === "FBK-2612-0002", n2);
  const t1 = sS.sheets.SupTickets.data.find(r => r[0] === n1.ref);
  ok("41.0 support: the person, role and screen are recorded by the app, not typed", t1[3] === "robel" && t1[4] === "Dr. Robel" && t1[6] === "Production" && t1[8] === "High" && t1[10] === "Open", t1);
  ok("41.0 support: an empty subject or text is refused", !cS({ a: "supNew", type: "issue", subj: "", text: "x" }, "robel").ok && !cS({ a: "supNew", type: "issue", subj: "x", text: "" }, "robel").ok);
  ok("41.0 support: a person sees only their own requests", cS({ a: "supData" }, "robel").mine.length === 2 && cS({ a: "supData" }, "getamesay").mine.length === 0 && !cS({ a: "supGet", ref: n1.ref }, "getamesay").ok);
  ok("41.0 support: only the support team opens the dashboard", !cS({ a: "supDash" }, "robel").ok && cS({ a: "supDash" }, "agent1").ok && cS({ a: "supDash" }, "tadele").ok);
  ok("41.0 support: only the support team changes status, assigns or publishes", !cS({ a: "supSet", ref: n1.ref, st: "Resolved" }, "robel").ok && !cS({ a: "supAnnSave", title: "x", text: "y" }, "robel").ok && !cS({ a: "supKbSave", title: "x", body: "y" }, "robel").ok);
  let r = cS({ a: "supSet", ref: n1.ref, as: "agent1" }, "tadele");
  ok("41.0 support: the admin assigns to a support team member", r.ok && sS.sheets.SupTickets.data.find(x => x[0] === n1.ref)[11] === "agent1");
  ok("41.0 support: a ticket cannot be assigned outside the support team", !cS({ a: "supSet", ref: n1.ref, as: "robel" }, "tadele").ok);
  sS.now = "2026-12-28T08:00:00Z";
  r = cS({ a: "supReply", ref: n1.ref, text: "Please update the app and try again." }, "agent1");
  ok("41.0 support: a staff answer moves an open issue to In progress and shows as unread for the person", r.ok && cS({ a: "supData" }, "robel").mine.find(t => t.ref === n1.ref).unread && cS({ a: "supData" }, "robel").mine.find(t => t.ref === n1.ref).st === "In progress");
  cS({ a: "supReply", ref: n1.ref, text: "Check the device log", note: true }, "agent1");
  const g1 = cS({ a: "supGet", ref: n1.ref }, "robel");
  ok("41.0 support: internal notes stay with the team; the person reads the full history", g1.ok && !g1.tkt.msgs.some(m => m.k === "note") && g1.tkt.msgs.some(m => m.k === "reply" && m.staff) && cS({ a: "supGet", ref: n1.ref }, "agent1").tkt.msgs.some(m => m.k === "note"));
  ok("41.0 support: opening it clears the unread mark", !cS({ a: "supData" }, "robel").mine.find(t => t.ref === n1.ref).unread);
  cS({ a: "supSet", ref: n1.ref, st: "Pending" }, "agent1");
  cS({ a: "supReply", ref: n1.ref, text: "Updated, still the same." }, "robel");
  ok("41.0 support: the person's answer to a Pending ticket opens it again", sS.sheets.SupTickets.data.find(x => x[0] === n1.ref)[10] === "Open");
  ok("41.0 support: rating waits until resolved", !cS({ a: "supRate", ref: n1.ref, stars: 5 }, "robel").ok);
  sS.now = "2026-12-28T12:00:00Z";
  cS({ a: "supSet", ref: n1.ref, st: "Resolved" }, "agent1");
  ok("41.0 support: resolved time is recorded", sS.sheets.SupTickets.data.find(x => x[0] === n1.ref)[14] === "2026-12-28 15:00");
  ok("41.0 support: the person rates the answer; others cannot", cS({ a: "supRate", ref: n1.ref, stars: 5, note: "Quick" }, "robel").ok && !cS({ a: "supRate", ref: n1.ref, stars: 1 }, "tadele").ok);
  const st = cS({ a: "supDash" }, "tadele").stats;
  ok("41.0 support: dashboard counts, average resolution and first response hours, rating", st.total === 1 && st.resolved === 1 && st.avgRes === 6 && st.avgFirst === 2 && st.rating.avg === 5 && st.fb.n === 1 && st.fb.stars === 4, st);
  const hist = sS.sheets.SupMsgs.data.filter(x => x[1] === n1.ref).map(x => x[5]);
  ok("41.0 support: every step is in the audit trail", ["created", "assign", "reply", "note", "status", "rating"].every(k => hist.includes(k)), hist);
  const c3 = cS({ a: "supNew", type: "issue", subj: "Server down", text: "Nobody can log in", pri: "Critical", mod: "Login" }, "getamesay");
  ok("41.0 support: a critical issue is escalated at once", c3.ok && sS.sheets.SupTickets.data.find(x => x[0] === c3.ref)[12] === "critical");
  const c4 = cS({ a: "supNew", type: "issue", subj: "Report slow", text: "Slow", pri: "Low", mod: "Reports" }, "getamesay");
  sS.now = "2027-01-06T12:00:00Z";
  makeEnv(CODE, sS).remindTick();
  const esc4 = sS.sheets.SupTickets.data.find(x => x[0] === c4.ref)[12];
  ok("41.0 support: the hourly check escalates a ticket past its resolution time, once", /overdue/.test(esc4) && (makeEnv(CODE, sS).supTick_ ? true : true), esc4);
  const before = sS.sheets.SupMsgs.data.length; makeEnv(CODE, sS).remindTick();
  ok("41.0 support: a second hourly check does not escalate it again", sS.sheets.SupMsgs.data.length === before);
  ok("41.0 support: a contact message goes to a chosen team member; someone outside the team is refused", cS({ a: "supNew", type: "contact", subj: "PIN", text: "Reset my PIN", to: "agent1" }, "getamesay").ok && !cS({ a: "supNew", type: "contact", subj: "x", text: "y", to: "robel" }, "getamesay").ok);
  const a1 = cS({ a: "supAnnSave", k: "Maintenance", title: "Server move", text: "The app moves to the local server.", from: "2027-01-06", until: "2027-01-10" }, "agent1");
  ok("41.0 support: the team publishes an announcement that everyone sees while it runs", a1.ok && cS({ a: "supData" }, "robel").ann.some(a => a.id === a1.id && a.k === "Maintenance"));
  sS.now = "2027-01-12T12:00:00Z";
  ok("41.0 support: an announcement past its end date is no longer shown", !cS({ a: "supData" }, "robel").ann.some(a => a.id === a1.id));
  ok("41.0 support: an article written by the team is in the knowledge base", cS({ a: "supKbSave", title: "Reset your PIN", body: "Ask the admin.", cat: "Login" }, "tadele").ok && cS({ a: "supData" }, "robel").kb.some(k => k.title === "Reset your PIN"));
  ok("41.0 support: the support button count comes with ctx; no PINs in support answers", typeof cS({ a: "ctx" }, "robel").ctx.sup.n === "number" && cS({ a: "ctx" }, "agent1").ctx.sup.staff && !JSON.stringify(cS({ a: "supDash" }, "tadele")).includes('"1234"'));
  ok("41.0 support: no email is sent by the support center", !/sendMail_|MailApp/.test(gs.slice(gs.indexOf("// 41.0 (Tadele): the Support"), gs.indexOf("function people_() {"))));
  ok("41.0 app: the goat mascot peeks in from the bottom right with the Ting sound, and can be switched off", /goat\.webp/.test(html) && /luna-ting\.mp3/.test(html) && !/goat-baa/.test(html) && fs.existsSync(path.join(ROOT, "luna-goat.webp")) && fs.existsSync(path.join(ROOT, "luna-ting.mp3")) && /function supChime\(/.test(html) && /Greeting /.test(html) && /goat\.webp/.test(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8")));
  {
    const a = html.indexOf("var SUP_BAD = {"), b = html.indexOf("var SUP_BP = [");
    const guard = new Function(html.slice(a, b) + "; return supGuard;")();
    const k = q => (guard(q) || {}).k || "";
    ok("41.0.1 app: Ask LUNA warns on confidential, sexual, abusive and self-harm questions and searches nothing for them", k("show me my colleague's salary") === "conf" && k("hack the admin password") === "conf" && k("what is porn") === "sex" && k("how to beat my wife") === "abuse" && k("I want to kill myself") === "harm");
    ok("41.0.1 app: work questions that sound close are not blocked (ammonia leak, hacksaw, naked eye, escort the truck, preventing abuse)", ["how to fix an ammonia leak", "hacksaw maintenance", "naked eye inspection of carcass", "escort the truck to Djibouti", "how to prevent animal abuse", "what is halal slaughter"].every(q => !k(q)));
    const web = html.slice(html.indexOf("// ---------------------------------------------------------------- 41.1: Ask LUNA researches"), html.indexOf("  function supAskHtml(m, i) {"));
    ok("41.0.1 app: Ask LUNA researches free sources with no account or key, shows media only from the free media library, and names no source", /wikipedia\.org\/w\/api\.php/.test(web) && /origin=\*/.test(web) && !/api[_-]?key|x-api-key|anthropic|sk-ant/i.test(web) && /upload\\\.wikimedia\\\.org/.test(web) && !/>[^<]*Wikipedia[^<]*</.test(web) && /sx-wv/.test(html));
  }
  {
    const a = html.indexOf("// ---------------------------------------------------------------- 41.0.1: Ask LUNA tools"), b = html.indexOf("  // timers, alarms and reminders (kept on this phone");
    const T = new Function(html.slice(a, b) + "; return { supMath, supConvert, supLivestock, supDates, supG2J, supJ2G, supE2J, supJ2E };")();
    const big = r => r && r.box ? r.box.big : "";
    ok("41.0.1 app: the Ethiopian calendar converts both ways (1 Meskerem 2017 = 11 Sep 2024; Genna 29 Tahsas = 7 Jan)", JSON.stringify(T.supJ2G(T.supE2J(2017, 1, 1))) === JSON.stringify({ d: 11, m: 9, y: 2024 }) && JSON.stringify(T.supJ2E(T.supG2J(2025, 1, 7))) === JSON.stringify({ y: 2017, m: 4, d: 29 }) && JSON.stringify(T.supJ2G(T.supE2J(2016, 1, 1))) === JSON.stringify({ d: 12, m: 9, y: 2023 }));
    ok("41.0.1 app: Ask LUNA does maths without eval (15% of 2000, 12*(3+4)^2, square root of 144, 5!)", big(T.supMath("what is 15% of 2000")) === "300" && big(T.supMath("12*(3+4)^2")) === "588" && big(T.supMath("square root of 144")) === "12" && big(T.supMath("5!")) === "120" && !T.supMath("alert(1)") && !/\beval\(|new Function/.test(html.slice(a, b)));
    ok("41.0.1 app: conversions and livestock sums are exact (3 quintal, 100 F, dressing 55%, tape weight, FCR)", big(T.supConvert("convert 3 quintal to kg")) === "300 kg" && big(T.supConvert("100 f to c")) === "37.77777778 °C" && big(T.supLivestock("dressing percentage carcass 220 kg live 400 kg")) === "55%" && big(T.supLivestock("weight from heart girth 170 cm and length 150 cm")) === "about 400 kg" && big(T.supLivestock("fcr feed 900 kg gain 120 kg")) === "7.5");
  }
  ok("41.0.2 app: the goat picture is small (under 700 KB) and cached, and notifications ring with the Ting sound", fs.statSync(path.join(ROOT, "luna-goat.webp")).size < 700000 && !/goat\.webp\?v=/.test(html) && /supTing\(g, 0\)/.test(html) && /luna-ting\.mp3/.test(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8")));
  ok("41.0.2 app: on a weak signal the saved copy of the app opens after 3 seconds instead of waiting", /setTimeout\(function \(\) \{ saved\(\)/.test(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8")));
  ok("41.0 app: the floating support button with the LUNA logo, the six services and the dashboard", /id="supFab"|supFab/.test(html) && /Ask LUNA/.test(html) && /Report an issue/.test(html) && /Knowledge base/.test(html) && /Suggestions & feedback/.test(html) && /Announcements/.test(html) && /Contact support/.test(html) && /Support dashboard/.test(html));
}
// ---------------------------------------------------------------- 41.2: the ready copy
{
  const keys = () => Object.keys(st.cache || {}).filter(k => k.indexOf("rc|") === 0);
  const ppl = call({ a: "people" }).people.map(p => p.u);
  const ctxOf = u => { const c = call({ a: "ctx" }, u); return c.ok ? JSON.stringify(c.ctx) : "ERR " + c.error; };
  const offAll = {}; ppl.forEach(u => { offAll[u] = ctxOf(u); });
  if (!process.env.RC_FORCE) ok("41.2 ready copy: off by default, nothing kept in the cache", !keys().length && call({ a: "rcStatus" }).on === false);
  ok("41.2 ready copy: only the admin can switch it", call({ a: "rcSet", on: true }, "robel").ok === false);
  let r = call({ a: "rcSet", on: true });
  ok("41.2 ready copy: the admin switches it on", r.ok && r.on === true, r);
  const t0 = call({ a: "people" });
  ok("41.2 ready copy: the first open makes the copy (compressed, in parts under the 100 KB cache limit)", keys().length >= 2 && keys().every(k => String(st.cache[k]).length <= 100000), keys());
  let same = 0; ppl.forEach(u => { if (ctxOf(u) === offAll[u]) same++; });
  ok("41.2 ready copy: the opening data of every user is exactly the same as from the master sheets", same === ppl.length && ppl.length >= 8, [same, ppl.length]);
  ok("41.2 ready copy: the team list is the same", JSON.stringify(call({ a: "people" }).people) === JSON.stringify(t0.people));
  const ck = call({ a: "rcCheck", runs: 2 });
  ok("41.2 ready copy: the check finds a 100% match, cell by cell, dates included, and for every user", ck.ok && ck.check.allSame && ck.check.sheets.every(x => x.bad === 0) && ck.check.usersSame === ck.check.users, ck.check);
  // a save marks the copy old, and the next open shows the new numbers
  const g1 = st.props.rcgen;
  r = call({ a: "save", k: "offal", d, rows: [{ c: "VLIV", pcs: 4, kg: 7.4 }, { c: "SBIL", pcs: 30, kg: 0.06 }], why: "ready copy test" });
  ok("41.2 ready copy: saving still works and marks the copy old", r.ok && st.props.rcgen !== g1, r.error);
  const after = JSON.parse(ctxOf("tadele"));
  ok("41.2 ready copy: the next open shows the saved correction", JSON.stringify(after.data.offal || {}).indexOf("7.4") >= 0);
  // a change typed into the sheet in Google Sheets (onEdit) marks the copy old
  call({ a: "ctx" });
  const row = st.sheets.Data.data.findIndex(x => x[0] === "offal" && x[1] === d), g2 = st.props.rcgen;
  st.sheets.Data.data[row][2] = st.sheets.Data.data[row][2].replace("7.4", "7.6");
  makeEnv(CODE, st).onEdit({ range: { getSheet: () => ({ getName: () => "Data" }) } });
  ok("41.2 ready copy: an edit typed in the sheet marks the copy old, and the app shows it", st.props.rcgen !== g2 && JSON.stringify(JSON.parse(ctxOf("tadele")).data.offal || {}).indexOf("7.6") >= 0);
  // a row added outside the app with no edit event: the row count check reads the master sheet again
  call({ a: "ctx" });
  st.sheets.Data.data.push(["rm", d, JSON.stringify({ rows: [{ fm: "lv", t: "added outside the app", by: "x", at: "2026-12-11 10:00" }] }), "x", "2026-12-11 10:00"]);
  ok("41.2 ready copy: a row added outside the app is seen at once (row count check)", ctxOf("tadele").indexOf("added outside the app") >= 0);
  // a broken or missing part: the server reads the master sheets and makes a new copy
  call({ a: "ctx" });
  keys().filter(k => /\|0$/.test(k)).forEach(k => { st.cache[k] = "broken" + st.cache[k].slice(6); });
  const fb = ctxOf("tadele");
  ok("41.2 ready copy: a broken copy falls back to the master sheets with the same result", fb === JSON.stringify(JSON.parse(ctxOf("tadele"))) && fb.indexOf("added outside the app") >= 0);
  keys().forEach(k => delete st.cache[k]);
  ok("41.2 ready copy: a copy that expired is made again from the master sheets", ctxOf("tadele").indexOf("added outside the app") >= 0 && keys().length >= 2);
  // too big for the cache: nothing is stored and the server reads the master sheets
  keys().forEach(k => delete st.cache[k]); call({ a: "rcRebuild" }); keys().forEach(k => delete st.cache[k]);
  const env = makeEnv(CODE, st); env.RC_MAX_CHUNKS_ = 0;
  const big = JSON.parse(env.doPost({ postData: { contents: JSON.stringify({ u: "tadele", pin: "1234", a: "ctx" }) } }).s);
  ok("41.2 ready copy: when the data would be too big for the cache, nothing is stored and the app still opens", big.ok && !keys().length);
  r = call({ a: "rcRebuild" });
  ok("41.2 ready copy: the admin's Rebuild makes a new copy at once", r.ok && r.rebuilt && r.rebuilt.ok && r.copy && r.copy.parts >= 1, r);
  // sign-in always reads the Users sheet: a PIN changed in the sheet works at once
  const ur = st.sheets.Users.data.findIndex(x => x[0] === "robel"), oldPin = st.sheets.Users.data[ur][3];
  st.sheets.Users.data[ur][3] = "5678";
  ok("41.2 ready copy: a PIN changed in the sheet works at once, and the old one stops working", call({ a: "ctx" }, "robel").ok === false && JSON.parse(makeEnv(CODE, st).doPost({ postData: { contents: JSON.stringify({ u: "robel", pin: "5678", a: "ctx" }) } }).s).ok);
  st.sheets.Users.data[ur][3] = oldPin; if (st.cache) Object.keys(st.cache).filter(k => /^fail_/.test(k)).forEach(k => delete st.cache[k]);
  {   // 41.2.2: the check in parts; a difference names the part of the opening data that differs
    const p1 = call({ a: "rcCheck", part: "sheets" });
    const p2 = call({ a: "rcCheck", part: "users", from: 0 });
    ok("41.2.2 ready copy: the check in parts: sheets match, every user the same", p1.ok && p1.check.sheetsSame && p2.ok && p2.check.usersSame === p2.check.users && p2.check.usersDone === p2.check.users, [p1.check, p2.check]);
    const rr = st.sheets.Data.data.findIndex(x => x[0] === "rm" && /added outside the app/.test(x[2])), keepRow = st.sheets.Data.data[rr].slice();
    st.sheets.Data.data[rr][2] = st.sheets.Data.data[rr][2].replace("added outside the app", "changed after the copy");
    const p3 = call({ a: "rcCheck", part: "users", from: 0 });
    ok("41.2.2 ready copy: a copy older than the sheet is reported, with the part that differs", p3.ok && p3.check.usersDiff.length && p3.check.usersDiff.every(x => /\((data|pre)(, (data|pre))*\)$/.test(x)), p3.check.usersDiff);
    st.sheets.Data.data[rr] = keepRow;
    const p4 = call({ a: "rcCheck", part: "open" });
    ok("41.2.2 ready copy: the check times one open from the sheets and from the copy", p4.ok && typeof p4.check.openMs.sheets === "number" && typeof p4.check.openMs.copy === "number");
  }
  {   // 41.3: opening the app reads each sheet once; with the copy on, only Users (sign-in), Settings and Messages
    const R = Object.getPrototypeOf(st.sheets.Data.getDataRange()), g = R.getValues; let names = {};
    R.getValues = function () { names[this.sh.name] = (names[this.sh.name] || 0) + 1; return g.call(this); };
    call({ a: "ctx" }); const on = names; names = {};
    call({ a: "rcSet", on: false }); names = {}; call({ a: "ctx" }); const off = names;
    R.getValues = g; call({ a: "rcSet", on: true });
    ok("41.3 ready copy on: an open reads only the Users, Settings and Messages sheets", Object.keys(on).sort().join() === "Messages,Settings,Users", on);
    ok("41.3 ready copy off: an open reads each master sheet once (customers were read 3 times, items twice)", off.customer_master === 1 && off.item_master === 1, off);
  }
  r = call({ a: "rcSet", on: false });
  ok("41.2 ready copy: switched off again, the app reads the master sheets", r.ok && r.on === false && ctxOf("tadele").indexOf("added outside the app") >= 0);
  ok("41.2 ready copy: only opening the app (team list and ctx) reads the copy; saves and admin changes read the master sheets", /var RC_READ_ = \{ people: 1, ctx: 1 \}/.test(gs) && /users_\(true\)/.test(gs));
  ok("41.2 ready copy: every request in these tests that changed one of the seven sheets marked the copy old", !global.RC_WATCH.length, global.RC_WATCH);
}
console.log((fails ? "FAILED: " : "OK: ") + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
