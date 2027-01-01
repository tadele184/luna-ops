// LUNA server v19.0. Paste this whole file into Extensions > Apps Script (replace everything), then Run > setup.

// ============================================================================================================
// SHARED LOGIC (used by the server in Google Apps Script AND by the app on the phone).
// The forms follow the LUNA Daily Numbers data model: one number per item, coded STAGE-SEGMENT-ITEM.
//   LA Livestock Availability   entered on S-1 (animals in the lairage the day before slaughter)
//   AM Ante Mortem              done on S-1, recorded for the slaughter day S
//   RS Reservation              for S (the production order, the plan)
//   PR Production               on S (what was produced)
// Segments: OWN (Fresh Corner FC and Kitchen KIT), EXP export, SRV service customers.
// A saved line is {ic: item_code, ch: channel_code, cu: customer_code, q: qty}; Ante Mortem lines also carry rj
// (rejected heads) and why (the reason). Dates are ISO text "yyyy-mm-dd" everywhere.
// ============================================================================================================
var L = (function () {
  // ---------------------------------------------------------------- master data (item_master, customer_master, lookups)
  // code, stage, segment, item name, uom, channel required, customer required, sort order, active
  var ITEM_ROWS = [
    ["LA-OWN-SHP-HL", "LA", "OWN", "HL Sheep", "PCS", "N", "N", 10, "Y"], ["LA-OWN-GOT", "LA", "OWN", "Goat", "PCS", "N", "N", 20, "Y"],
    ["LA-OWN-CLF-SUP", "LA", "OWN", "Calf Supplier", "PCS", "N", "N", 30, "Y"], ["LA-OWN-CLF-OWN", "LA", "OWN", "Calf Own", "PCS", "N", "N", 40, "Y"],
    ["LA-OWN-BUL-SUP", "LA", "OWN", "Bull Supplier", "PCS", "N", "N", 50, "Y"], ["LA-OWN-BUL-OWN", "LA", "OWN", "Bull Own", "PCS", "N", "N", 60, "Y"],
    ["LA-SRV-SHP-HL", "LA", "SRV", "HL Sheep", "PCS", "N", "Y", 70, "Y"], ["LA-SRV-GOT", "LA", "SRV", "Goat", "PCS", "N", "Y", 80, "Y"],
    ["LA-SRV-CLF-SUP", "LA", "SRV", "Calf Supplier", "PCS", "N", "Y", 90, "Y"], ["LA-SRV-CLF-OWN", "LA", "SRV", "Calf Own", "PCS", "N", "Y", 100, "Y"],
    ["LA-SRV-BUL-SUP", "LA", "SRV", "Bull Supplier", "PCS", "N", "Y", 110, "Y"], ["LA-SRV-BUL-OWN", "LA", "SRV", "Bull Own", "PCS", "N", "Y", 120, "Y"],
    ["AM-OWN-SHG", "AM", "OWN", "Goat & Sheep", "PCS", "N", "N", 130, "Y"], ["AM-OWN-CAT", "AM", "OWN", "Cattle", "PCS", "N", "N", 140, "Y"],
    ["AM-SRV-SHG", "AM", "SRV", "Goat & Sheep", "PCS", "N", "Y", 150, "Y"], ["AM-SRV-CAT", "AM", "SRV", "Cattle", "PCS", "N", "Y", 160, "Y"],
    ["RS-OWN-VEAL", "RS", "OWN", "Veal", "PCS", "Y", "N", 170, "Y"], ["RS-OWN-MUTN", "RS", "OWN", "Mutton", "KG", "Y", "N", 180, "Y"],
    ["RS-OWN-LGOT", "RS", "OWN", "Local Goat", "KG", "Y", "N", 190, "Y"], ["RS-OWN-SBFC", "RS", "OWN", "Special Beef FC", "PCS", "Y", "N", 200, "Y"],
    ["RS-OWN-SRIB", "RS", "OWN", "Special Ribeye", "KG", "Y", "N", 210, "Y"], ["RS-OWN-SAGB", "RS", "OWN", "Special Aged Beef", "KG", "Y", "N", 220, "Y"],
    ["RS-OWN-RIBS", "RS", "OWN", "Ribs for Slow Cooking", "KG", "Y", "N", 230, "Y"], ["RS-OWN-OSSO", "RS", "OWN", "Ossobuco", "KG", "Y", "N", 240, "Y"],
    ["RS-EXP-VEAL", "RS", "EXP", "Veal", "PCS", "N", "N", 250, "Y"], ["RS-EXP-MUTN", "RS", "EXP", "Mutton", "KG", "N", "N", 260, "Y"],
    ["RS-EXP-LGOT", "RS", "EXP", "Local Goat", "KG", "N", "N", 270, "Y"], ["RS-EXP-SBFC", "RS", "EXP", "Special Beef FC", "PCS", "N", "N", 280, "Y"],
    ["RS-EXP-SRIB", "RS", "EXP", "Special Ribeye", "KG", "N", "N", 290, "Y"], ["RS-EXP-SAGB", "RS", "EXP", "Special Aged Beef", "KG", "N", "N", 300, "Y"],
    ["RS-EXP-RIBS", "RS", "EXP", "Ribs for Slow Cooking", "KG", "N", "N", 310, "Y"], ["RS-EXP-OSSO", "RS", "EXP", "Ossobuco", "KG", "N", "N", 320, "Y"],
    ["RS-SRV-SHG", "RS", "SRV", "Goat & Sheep", "KG", "N", "Y", 330, "Y"], ["RS-SRV-CAT", "RS", "SRV", "Cattle", "KG", "N", "Y", 340, "Y"],
    ["PR-OWN-VEAL", "PR", "OWN", "Veal", "PCS", "Y", "N", 350, "Y"], ["PR-OWN-MUTN", "PR", "OWN", "Mutton", "KG", "Y", "N", 360, "Y"],
    ["PR-OWN-LGOT", "PR", "OWN", "Local Goat", "KG", "Y", "N", 370, "Y"], ["PR-OWN-SBFC", "PR", "OWN", "Special Beef FC", "PCS", "Y", "N", 380, "Y"],
    ["PR-EXP-VEAL", "PR", "EXP", "Veal", "PCS", "N", "N", 390, "Y"], ["PR-EXP-MUTN", "PR", "EXP", "Mutton", "KG", "N", "N", 400, "Y"],
    ["PR-EXP-LGOT", "PR", "EXP", "Local Goat", "KG", "N", "N", 410, "Y"], ["PR-EXP-SBFC", "PR", "EXP", "Special Beef FC", "PCS", "N", "N", 420, "Y"],
    ["PR-SRV-SHG", "PR", "SRV", "Goat & Sheep", "KG", "N", "Y", 430, "Y"], ["PR-SRV-CAT", "PR", "SRV", "Cattle", "KG", "N", "Y", 440, "Y"],
    // Production is counted in pieces AND kg: each production item has a second code for its other unit
    ["PR-OWN-VEAL-KG", "PR", "OWN", "Veal", "KG", "Y", "N", 351, "Y"], ["PR-OWN-MUTN-PCS", "PR", "OWN", "Mutton", "PCS", "Y", "N", 361, "Y"],
    ["PR-OWN-LGOT-PCS", "PR", "OWN", "Local Goat", "PCS", "Y", "N", 371, "Y"], ["PR-OWN-SBFC-KG", "PR", "OWN", "Special Beef FC", "KG", "Y", "N", 381, "Y"],
    ["PR-EXP-VEAL-KG", "PR", "EXP", "Veal", "KG", "N", "N", 391, "Y"], ["PR-EXP-MUTN-PCS", "PR", "EXP", "Mutton", "PCS", "N", "N", 401, "Y"],
    ["PR-EXP-LGOT-PCS", "PR", "EXP", "Local Goat", "PCS", "N", "N", 411, "Y"], ["PR-EXP-SBFC-KG", "PR", "EXP", "Special Beef FC", "KG", "N", "N", 421, "Y"],
    ["PR-SRV-SHG-PCS", "PR", "SRV", "Goat & Sheep", "PCS", "N", "Y", 431, "Y"], ["PR-SRV-CAT-PCS", "PR", "SRV", "Cattle", "PCS", "N", "Y", 441, "Y"]
  ];
  // Service livestock is counted per service customer (customer_required = Y), so each customer's animals can be
  // followed through ante mortem and production.
  // the service customers already used by Luna (customer_master)
  var CUSTOMER_ROWS = [["CUS-001", "YABU"], ["CUS-002", "BILASOT"], ["CUS-003", "BBM"], ["CUS-004", "ART MERI"], ["CUS-005", "GETACHEW"],
    ["CUS-006", "BLACK PHOENIX"], ["CUS-007", "HABTAMU DEMBEL"], ["CUS-008", "AL HALAL"], ["CUS-009", "YASMIN JIBRIL"], ["CUS-010", "HOMESIDE"], ["CUS-011", "FUAD"]];
  var STAGES = [["LA", "Livestock Availability"], ["AM", "Ante Mortem"], ["RS", "Reservation"], ["PR", "Production"]];
  var SEGMENTS = [["OWN", "Own (Fresh Corner & Kitchen)"], ["EXP", "Export"], ["SRV", "Service"]];
  var CHANNELS = [["FC", "Fresh Corner"], ["KIT", "Kitchen"]];
  var STAGE = { lv: "LA", am: "AM", order: "RS", prod: "PR", pm: "AM" };   // Post Mortem uses the ante mortem lines (segment, species, customer)
  var KINDS = { lv: "Livestock Availability", am: "Ante Mortem", order: "Reservation", prod: "Production", pm: "Post Mortem", stock: "Dispatch & Stock", offal: "Offal Yield", pack: "Packing Material" };
  // Reasons for rejection at ante mortem. "Pregnant" was removed (Dec 2026); old records keep their text.
  // A line can carry several cases, each with its own count: rc = [[case, heads], ...]; "Other: <typed text>" is free.
  var REASONS = ["Sick / fever", "Lame / injured", "Emaciated", "Dead on arrival", "Other"];
  // Post mortem (Dec 2026): the cause of each condemned carcass (whole or partly), and the organs condemned, each with a count
  var PM_REASONS = ["Tuberculosis", "Cysticercosis", "Hydatid cyst", "Liver fluke", "Abscess", "Bruising / injury", "Contamination", "Emaciation", "Other"];
  var ORGANS = ["Liver", "Lungs", "Heart", "Kidneys", "Spleen", "Head", "Other"];
  function rcText(rc) { return (rc || []).map(function (c) { return c[0] + " " + c[1]; }).join("; "); }
  function rcOf(r) { return r && r.rj ? (Array.isArray(r.rc) && r.rc.length ? r.rc : [[r.why || "Not given", r.rj]]) : []; }   // old lines: one case
  function rcClean(rc, rj, list, verb) {
    list = list || REASONS;
    if (!Array.isArray(rc) || rc.length > 12) return { err: "the cases are not valid." };
    var out = [], at = {}, sum = 0;
    for (var i = 0; i < rc.length; i++) {
      var c = rc[i] || [], nm = txt(c[0], 80), n = int_(c[1], 0, 100000);
      if (/^other\b/i.test(nm)) { var t = txt(nm.replace(/^other\s*:?\s*/i, ""), 60); if (!t) return { err: "type what the other case is." }; nm = "Other: " + t; }
      else { var canon = list.filter(function (x) { return x.toLowerCase() === nm.toLowerCase() && x !== "Other"; })[0]; if (!canon) return { err: "unknown case \"" + nm + "\"." }; nm = canon; }
      if (n === null) return { err: nm + ": the number of heads must be a whole number." };
      if (!n) continue;
      sum += n; if (at[nm.toLowerCase()] !== undefined) out[at[nm.toLowerCase()]][1] += n; else { at[nm.toLowerCase()] = out.length; out.push([nm, n]); }
    }
    if (sum !== rj) return { err: "the cases add up to " + sum + " but " + rj + " were " + (verb || "rejected") + "." };
    return { rc: out };
  }
  function organClean(og) {          // [[organ, count], ...]; "Other: <typed text>" is free
    if (og == null || og === "") return { og: [] };
    if (!Array.isArray(og) || og.length > 12) return { err: "the organs are not valid." };
    var out = [], at = {};
    for (var i = 0; i < og.length; i++) {
      var c = og[i] || [], nm = txt(c[0], 80), n = int_(c[1], 0, 100000);
      if (/^other\b/i.test(nm)) { var t = txt(nm.replace(/^other\s*:?\s*/i, ""), 60); if (!t) return { err: "type which other organ." }; nm = "Other: " + t; }
      else { var canon = ORGANS.filter(function (x) { return x.toLowerCase() === nm.toLowerCase() && x !== "Other"; })[0]; if (!canon) return { err: "unknown organ \"" + nm + "\"." }; nm = canon; }
      if (n === null) return { err: nm + ": the number condemned must be a whole number." };
      if (!n) continue;
      if (at[nm] !== undefined) out[at[nm]][1] += n; else { at[nm] = out.length; out.push([nm, n]); }
    }
    return { og: out };
  }
  var GROUPS = [["SHG", "Goat & Sheep"], ["CAT", "Cattle"]];
  // Carcass weight per head, kg (cold carcass, Ethiopian highland and lowland breeds): the usual range and the most
  // that is physically possible. Used to check that kg reserved or produced can come from the heads that passed.
  var YIELD = { SHG: { lo: 8, hi: 22, max: 35 }, CAT: { lo: 90, hi: 300, max: 450 } };
  // which animals each product comes from
  var PGROUP = { VEAL: "CAT", MUTN: "SHG", LGOT: "SHG", GOACAR: "SHG", SPEGOA: "SHG", BHMUTC: "SHG", SBFC: "CAT", SRIB: "CAT", SAGB: "CAT", RIBS: "CAT", OSSO: "CAT", SHG: "SHG", CAT: "CAT" };

  var ITEM = {}, ITEMS = [];
  // v20: items and customers can come from the item_master and customer_master sheets (products and species added in the
  // app). The lists are rebuilt in place, so every reference to them stays valid. An optional 10th item column is the
  // species group (SHG goat & sheep, CAT cattle) of a product or a livestock species added in the app.
  function buildItems() {
    Object.keys(ITEM).forEach(function (k) { delete ITEM[k]; }); ITEMS.length = 0;
    ITEM_ROWS.forEach(function (r) {
      var it = { c: r[0], st: r[1], sg: r[2], nm: r[3], u: r[4], ch: r[5] === "Y", cu: r[6] === "Y", so: Number(r[7]) || 0, on: String(r[8]).toUpperCase() !== "N" };
      it.p = r[0].split("-").slice(2).join("-");                       // the item part of the code: VEAL, SHP-HL, ...
      if ((r[1] === "PR" || r[1] === "RS") && /-(KG|PCS)$/.test(r[0])) { it.pair = true; it.base = r[0].replace(/-(KG|PCS)$/, ""); it.p = it.p.replace(/-(KG|PCS)$/, ""); }
      var grp = String(r[9] || "").toUpperCase();
      it.g = r[1] === "AM" ? it.p : /^(SHG|CAT)$/.test(grp) ? grp : /^(SHP|GOT)/.test(it.p) ? "SHG" : /^(CLF|BUL)/.test(it.p) ? "CAT" : "";   // head group
      if ((r[1] === "RS" || r[1] === "PR") && /^(SHG|CAT)$/.test(grp) && !PGROUP[it.p]) PGROUP[it.p] = grp;
      ITEM[r[0]] = it; ITEMS.push(it);
    });
    ITEMS.forEach(function (it) { if (it.pair && ITEM[it.base]) ITEM[it.base].mate = it.c; });
    // 35.0 (Tadele): an own or export reservation is entered in pieces and kg, as production is; the second unit of
    // each reservation product is made here, so products added in the app get it too
    ITEMS.slice().forEach(function (it) {
      if (it.st !== "RS" || it.pair || it.mate) return;     // 35.3: service reservations too
      var u2 = it.u === "KG" ? "PCS" : "KG", c2 = it.c + "-" + u2; if (ITEM[c2]) return;
      var m = { c: c2, st: "RS", sg: it.sg, nm: it.nm, u: u2, ch: it.ch, cu: it.cu, so: it.so + 0.5, on: it.on, p: it.p, pair: true, base: it.c, g: it.g };
      ITEM[c2] = m; ITEMS.push(m); it.mate = c2;
    });
    CUSTOMERS.length = 0; Object.keys(CU).forEach(function (k) { delete CU[k]; });
    CUSTOMER_ROWS.forEach(function (c) { CUSTOMERS.push(c[1]); CU[c[0]] = c[1]; });
    PRODUCTS.length = 0; Object.keys(PROD).forEach(function (k) { delete PROD[k]; });
    ITEMS.forEach(function (it) {
      if (it.st !== "PR" || it.pair || PROD[it.p]) return;
      PROD[it.p] = { k: it.p, nm: it.sg === "SRV" ? "Service " + it.nm.toLowerCase() : it.nm, u: it.u };
      PRODUCTS.push(PROD[it.p]);
    });
  }
  var BASE_ITEMS = ITEM_ROWS.map(function (r) { return r.slice(); }), BASE_CUS = CUSTOMER_ROWS.map(function (c) { return c.slice(); });
  // v20: one lot per slaughter day and species, e.g. L261211-CAT. A lot follows the animals from availability (the day
  // before) through ante mortem, reservation and production to offal and dispatch. Nothing is entered for it: it is
  // built from the forms. led = the stock ledger of that day ({product: line}).
  function lotNo(d, g) { return "L" + String(d).slice(2).replace(/-/g, "") + "-" + g; }
  function lots(d, get, led) {
    var p = plan(d, get), out = {}, o = function (g) { return out[g] = out[g] || { lot: lotNo(d, g), d: d, g: g, nm: grpName(g), av: 0, ok: 0, rj: 0, hl: 0, sl: 0, pm: 0, cc: 0, hasLv: false, hasAm: false, rk: 0, rp: 0, pp: 0, pk: 0, oi: 0, dk: 0, dp: 0, lk: 0, bk: 0, steps: {} }; };
    var rl0 = rcvLots(d, get); Object.keys(rl0).forEach(function (k) { var t = o(k.split("|").pop()); t.rl = (t.rl || []).concat(rl0[k]); });
    p.heads.forEach(function (x) { var t = o(x.g); if (x.av !== null) { t.av += x.av; t.hasLv = true; } if (x.ok !== null) { t.ok += x.ok; t.rj += x.rj; t.hl += x.hl; t.hasAm = true; } t.sl += x.sl || 0; t.pm += x.pm || 0; t.cc += x.cc; });
    p.items.forEach(function (x) { var g = PGROUP[x.p]; if (!g || !x.res) return; var t = o(g); if (x.u === "KG") t.rk = r1(t.rk + x.res); else t.rp += x.res; });
    var pb = prodByProduct(get("prod", d)); Object.keys(pb).forEach(function (k) { var g = PGROUP[k]; if (!g) return; var t = o(g); t.pp += pb[k][0]; t.pk = r1(t.pk + pb[k][1]); });
    ((get("offal", d)) || []).forEach(function (r) {
      var m = OFFAL[r.c], src = m ? String(m.src).split(/[+:]/).filter(function (x) { return PGROUP[x]; })[0] : null, g = src ? PGROUP[src] : null;
      if (!g) return; var t = o(g); if (Number(r.kg) > 0) t.oi++;     // offal items recorded (each product is its own item, kg are never added)
    });
    Object.keys(led || {}).forEach(function (k) { var g = PGROUP[k], x = led[k]; if (!g || !x) return; var t = o(g); t.dp += x.sold[0]; t.dk = r1(t.dk + x.sold[1]); t.lk = r1(t.lk + x.dmg[1] + (x.shr || 0)); t.bk = r1(t.bk + x.bal[1]); });
    var hasSt = !!get("stock", d);
    return ["CAT", "SHG"].filter(function (g) { var t = out[g]; return t && (t.av || t.ok || t.rk || t.rp || t.pk || t.pp || t.dk || t.sl); }).map(function (g) {
      var t = out[g];
      t.steps = { LA: t.hasLv, AM: t.hasAm, RS: !!(t.rk || t.rp), PR: !!(t.pk || t.pp), OF: t.oi > 0, DS: hasSt };
      if (p.has.sl) { t.steps.SL = t.sl > 0; t.steps.PM = t.pm + t.cc > 0; }        // Dec 2026: slaughtered heads and post mortem
      var miss = Object.keys(t.steps).filter(function (k) { return !t.steps[k]; });
      t.st = miss.length ? "Open: " + miss.map(function (k) { return { LA: "availability", AM: "ante mortem", RS: "reservation", PR: "production", OF: "offal", DS: "dispatch", SL: "slaughtered heads", PM: "post mortem" }[k]; }).join(", ") : "Complete";
      return t;
    });
  }
  function setItems(rows, cus) {
    var okRow = function (r) { return Array.isArray(r) && /^(LA|AM|RS|PR)-(OWN|EXP|SRV)-[A-Z0-9-]+$/.test(String(r[0])) && /^(LA|AM|RS|PR)$/.test(r[1]) && /^(KG|PCS)$/.test(r[4]); };
    if (Array.isArray(rows) && rows.filter(okRow).length) {
      var seen = {}, list = rows.filter(function (r) { if (!okRow(r) || seen[r[0]]) return false; seen[r[0]] = 1; return true; });
      BASE_ITEMS.forEach(function (r) { if (!seen[r[0]]) list.push(r); });     // built-in items missing from the sheet stay known (history)
      ITEM_ROWS.length = 0; list.forEach(function (r) { ITEM_ROWS.push(r.slice(0, 10)); });
    }
    if (Array.isArray(cus) && cus.length) {
      var seen2 = {}, list2 = cus.filter(function (c) { if (!c || !/^[A-Za-z0-9-]+$/.test(String(c[0])) || !String(c[1] || "").trim() || seen2[c[0]]) return false; seen2[c[0]] = 1; return true; });
      BASE_CUS.forEach(function (c) { if (!seen2[c[0]]) list2.push(c); });
      if (list2.length) { CUSTOMER_ROWS.length = 0; list2.forEach(function (c) { CUSTOMER_ROWS.push([String(c[0]), String(c[1]).trim()]); }); }
    }
    buildItems();
  }
  // the [pieces code, kg code] of a production item
  function units(c) { var it = ITEM[c]; if (!it) return [null, null]; var b = it.pair ? ITEM[it.base] : it, m = ITEM[b.mate]; return b.u === "PCS" ? [b.c, m && m.c] : [m && m.c, b.c]; }
  var CUSTOMERS = [], CU = {};
  function name(list, code) { for (var i = 0; i < list.length; i++) if (list[i][0] === code) return list[i][1]; return code; }
  function cuName(code) { return CU[code] || code || ""; }
  function chName(code) { return name(CHANNELS, code); }
  function sgName(code) { return name(SEGMENTS, code); }
  function sgShort(code) { return { OWN: "Own", EXP: "Export", SRV: "Service" }[code] || code; }
  function grpName(code) { return name(GROUPS, code); }
  function items(kind, all) { return ITEMS.filter(function (it) { return it.st === STAGE[kind] && (all || it.on); }); }
  function segs(kind) { var out = []; items(kind).forEach(function (it) { if (out.indexOf(it.sg) < 0) out.push(it.sg); }); return out; }

  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var DOWL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // ---------------------------------------------------------------- dates
  function isISO(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s; }
  function addDays(iso, k) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }
  function diff(a, b) { return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5); }   // a - b in days
  function dObj(iso) { return new Date(iso + "T00:00:00Z"); }
  function dShort(iso) { var d = dObj(iso); return DOW[d.getUTCDay()] + " " + ("0" + d.getUTCDate()).slice(-2) + " " + MON[d.getUTCMonth()]; }
  function dLong(iso) { var d = dObj(iso); return DOWL[d.getUTCDay()] + " " + ("0" + d.getUTCDate()).slice(-2) + " " + MONL[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
  function dDM(iso) { var d = dObj(iso); return ("0" + d.getUTCDate()).slice(-2) + " " + MON[d.getUTCMonth()]; }
  function range(d1, d2) { var out = [], d = d1; while (d <= d2) { out.push(d); d = addDays(d, 1); } return out; }

  // Which dates each form may be saved (and corrected) for, relative to today: everyone the past week, the admin the
  // past month. A cut-off set by the admin closes older dates for everyone.
  function win(kind, admin) {
    var w = { lv: [-7, 0], am: [-7, 1], order: [-7, 2], prod: [-7, 0], pm: [-7, 0], stock: [-7, 0], offal: [-7, 0], pack: [-7, 0] }[kind];
    return admin ? [-31, w[1]] : [w[0], w[1]];
  }
  function defaultDate(kind, t) { return addDays(t, { lv: 0, am: 1, order: 1, prod: 0, pm: 0, stock: 0, offal: 0, pack: 0 }[kind]); }

  // ---------------------------------------------------------------- numbers and text
  function n(x) { return x ? Math.round(x).toLocaleString("en-US") : "-"; }
  // v21: exact decimal rounding, half away from zero, the same as Excel's ROUND (1.005 -> 1.01, 2.675 -> 2.68, -0.25 -> -0.3)
  function rnd(x, dp) { x = +x || 0; var p = Math.pow(10, dp || 0), m = Math.round(Number((Math.abs(x) * p).toPrecision(15))); return (x < 0 ? -m : m) / p || 0; }
  function n1(x) { return x ? rnd(x, 1).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "-"; }
  function nu(x, u) { return u === "KG" ? n1(x) : n(x); }
  function pct(x) { return Math.round(x * 100) + "%"; }
  function r1(x) { return rnd(x, 1); }
  function int_(v, lo, hi) {
    if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
    var f = Number(v);
    if (!isFinite(f) || f !== Math.floor(f) || f < lo || f > hi) return null;
    return f;
  }
  function num_(v, lo, hi) {
    if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
    var f = Number(v);
    if (!isFinite(f) || f < lo || f > hi) return null;
    return rnd(f, 1);
  }
  function qty(v, u, lo) { var z = v === "" || v == null ? 0 : v; return u === "KG" ? num_(z, lo || 0, 1e7) : int_(z, lo || 0, 100000); }
  function txt(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max || 80); }
  function key(r) { return r.ic + "|" + (r.ch || "") + "|" + (r.cu || ""); }          // the unique key, with the date
  function label(r) {                                                              // "Own · Fresh Corner", "Export", "YABU"
    var it = ITEM[r.ic] || {};
    return it.sg === "OWN" ? (r.ch ? chName(r.ch) : "Own") : it.sg === "SRV" ? (r.cu ? cuName(r.cu) : "Service") : sgShort(it.sg);
  }
  // ---------------------------------------------------------------- Dr. Robel's daily management note (dispatch summary)
  // note = { secs: [{ cu: "Luna", t: "EXP" | "FC", rows: [{ p: product code, pcs, kg, xk: of which export kg, ded: true }] }], rm }
  // A deduction row (local / reject) is taken off its customer's net. Totals by pieces are NET pieces per species;
  // the overall weight is shown gross, deductions and net, so nothing is counted twice.
  var MN_PRODUCTS = [["GOAT", "Goat", "Goat"], ["MUTN", "Mutton", "Mutton"], ["SBFC", "Special Beef FC", "Beef"], ["AGED", "Aged beef", "Beef"], ["BEEF", "Beef", "Beef"], ["VEAL", "Veal", "Veal"], ["LGOT", "Local goat", "Goat"], ["REJ", "Reject", ""]];
  var MN_SPECIES = ["Goat", "Mutton", "Beef", "Veal"];
  function mnProd(c) { for (var i = 0; i < MN_PRODUCTS.length; i++) if (MN_PRODUCTS[i][0] === c) return MN_PRODUCTS[i]; return [c, c, ""]; }
  function mnoteClean(note) {
    if (!note || !Array.isArray(note.secs) || note.secs.length > 30) return { err: "The note is not valid." };
    var out = { secs: [], rm: txt(note.rm, 1500), ch: (Array.isArray(note.ch) ? note.ch : []).slice(0, 15).map(function (x) { return txt(x, 300); }).filter(String) };
    for (var i = 0; i < note.secs.length; i++) {
      var sc = note.secs[i] || {}, cu = txt(sc.cu, 40), rows = [];
      if (!Array.isArray(sc.rows) || sc.rows.length > 30) return { err: "The note is not valid." };
      for (var j = 0; j < sc.rows.length; j++) {
        var r = sc.rows[j] || {}, pr = mnProd(String(r.p || "").toUpperCase()), pcs = int_(r.pcs === "" || r.pcs == null ? 0 : r.pcs, 0, 100000), kg = num_(r.kg === "" || r.kg == null ? 0 : r.kg, 0, 1e6);
        var xk = r.xk === "" || r.xk == null ? null : num_(r.xk, 0, 1e6);
        if (!pr[2] && pr[0] !== "REJ") return { err: (cu || "Customer " + (i + 1)) + ": choose the product." };
        if (pcs === null || kg === null || (r.xk !== "" && r.xk != null && xk === null)) return { err: (cu || "Customer " + (i + 1)) + ", " + pr[1] + ": pieces must be whole numbers and kg a number." };
        if (xk !== null && xk > kg) return { err: (cu || "Customer " + (i + 1)) + ", " + pr[1] + ": export kg is more than the kg." };
        if (!pcs && !kg) continue;
        var row = { p: pr[0], pcs: pcs, kg: r2(kg) }; if (xk !== null) row.xk = r2(xk); if (r.ded || pr[0] === "LGOT" || pr[0] === "REJ") row.ded = true;
        rows.push(row);
      }
      if (!rows.length) continue;
      if (!cu) return { err: "Customer " + (i + 1) + ": write the customer's name." };
      out.secs.push({ cu: cu, t: sc.t === "FC" ? "FC" : "EXP", rows: rows });
    }
    if (!out.secs.length && !out.rm && !out.ch.length) return { err: "Nothing entered yet." };
    return { note: out };
  }
  function mnoteCalc(note) {
    var sp = {}, T = { pcs: 0, kg: 0, dpcs: 0, dkg: 0 };
    MN_SPECIES.forEach(function (x) { sp[x] = { pcs: 0, kg: 0 }; });
    var secs = ((note && note.secs) || []).map(function (sc) {
      var g = { pcs: 0, kg: 0 }, d = { pcs: 0, kg: 0 }, xk = 0, hasX = false;
      sc.rows.forEach(function (r) {
        var pr = mnProd(r.p);
        if (r.ded) { d.pcs += r.pcs; d.kg += r.kg; if (sp[pr[2]]) { sp[pr[2]].pcs -= r.pcs; sp[pr[2]].kg -= r.kg; } }
        else { g.pcs += r.pcs; g.kg += r.kg; if (sp[pr[2]]) { sp[pr[2]].pcs += r.pcs; sp[pr[2]].kg += r.kg; } }
        if (r.xk != null) { hasX = true; xk += r.xk; }
      });
      T.pcs += g.pcs; T.kg += g.kg; T.dpcs += d.pcs; T.dkg += d.kg;
      return { cu: sc.cu, t: sc.t, rows: sc.rows, g: { pcs: g.pcs, kg: r2(g.kg) }, d: { pcs: d.pcs, kg: r2(d.kg) }, net: { pcs: g.pcs - d.pcs, kg: r2(g.kg - d.kg) }, xk: hasX ? r2(xk) : null };
    });
    MN_SPECIES.forEach(function (x) { sp[x].kg = r2(sp[x].kg); });
    return { secs: secs, sp: sp, gross: { pcs: T.pcs, kg: r2(T.kg) }, ded: { pcs: T.dpcs, kg: r2(T.dkg) }, net: { pcs: T.pcs - T.dpcs, kg: r2(T.kg - T.dkg) } };
  }
  // 22.6: the note reads exactly like the plant's own message (Tadele, 11 Dec 2026):
  //   11/12/26 / Export: / 1. Homeside: / 1.1 233 pcs Goat 1733.7 kg / 1.2 273 pcs Goat ... / 2 pcs local 12.4 kg /
  //   Net: 271 pcs 2551.8 kg / ... / FC / Mutton 35 pcs 267.0 kg / ... / Challenges: 1. ...
  // Lots of one customer are its sections in a row with the same name. Net is shown when something is deducted or
  // species are mixed. Older notes (export kg split, remarks, named FC customers) still read correctly.
  function mnoteText(d, note, by) {
    var c = mnoteCalc(note), f = function (x) { return (Math.round(x * 10) / 10).toFixed(1); };
    var dd = String(d || ""), o = [dd.length === 10 ? dd.slice(8, 10) + "/" + dd.slice(5, 7) + "/" + dd.slice(2, 4) : dd];
    var nm = function (r) { return r.p === "LGOT" ? "local" : r.p === "REJ" ? "reject" : mnProd(r.p)[1]; };
    var xk = function (r) { return r.xk != null ? " (" + f(r.xk) + " kg export, " + f(r.kg - r.xk) + " kg FC)" : ""; };
    var net = function (s, ind) {
      var sps = []; s.rows.forEach(function (r) { var sp = mnProd(r.p)[2]; if (!r.ded && sp && sps.indexOf(sp) < 0) sps.push(sp); });
      if (s.d.pcs || s.d.kg || sps.length > 1) o.push(ind + "Net: " + s.net.pcs + " pcs" + (sps.length > 1 ? " (" + sps.join(" and ") + ")" : "") + " " + f(s.net.kg) + " kg");
    };
    var exp = c.secs.filter(function (s) { return s.t === "EXP"; }), fc = c.secs.filter(function (s) { return s.t !== "EXP"; });
    if (exp.length) {
      o.push("Export:");
      var groups = []; exp.forEach(function (s) { var g = groups[groups.length - 1]; if (g && g.cu === s.cu) g.lots.push(s); else groups.push({ cu: s.cu, lots: [s] }); });
      groups.forEach(function (g, gi) {
        o.push("", (gi + 1) + ". " + g.cu + (g.lots.length > 1 ? ":" : ""));
        g.lots.forEach(function (s, li) {
          s.rows.forEach(function (r, ri) { o.push((g.lots.length > 1 && ri === 0 ? (gi + 1) + "." + (li + 1) + " " : "    ") + r.pcs + " pcs " + nm(r) + " " + f(r.kg) + " kg" + xk(r)); });
          net(s, "    ");
        });
      });
    }
    if (fc.length) {
      o.push("", "FC");
      fc.forEach(function (s) {
        var named = s.cu && !/^(fc|fresh corner)$/i.test(s.cu) && fc.length > 1;
        if (named) o.push("  " + s.cu + ":");
        s.rows.forEach(function (r) { o.push("    " + (r.ded ? r.pcs + " pcs " + nm(r) + " " + f(r.kg) + " kg" : nm(r) + " " + r.pcs + " pcs " + f(r.kg) + " kg") + xk(r)); });
        if (s.d.pcs || s.d.kg) net(s, "    ");
      });
    }
    if (note && note.ch && note.ch.length) { o.push("", "Challenges:"); note.ch.forEach(function (x, i) { o.push((i + 1) + ". " + x); }); }
    if (note && note.rm) o.push("", note.rm);
    return o.join("\n");
  }
  // 22.4: before the server knows the note (older than 22.3) it travels as private team messages to the briefing
  // people: topic "mn|date|stamp|part|parts", text "... MN:" + a piece of the note's JSON. This puts the parts together
  // again (the newest save per date wins). The 22.4 server copies them into MgmtNotes once.
  function mnFromMsgs(list) {
    var parts = {}, out = {};
    (list || []).forEach(function (m) {
      var t = /^mn\|(\d{4}-\d{2}-\d{2})\|(\d+)\|(\d+)\|(\d+)$/.exec(String(m.topic || "")), i = String(m.text || "").indexOf("MN:");
      if (!t || m.kind !== "text" || i < 0) return;
      var k = t[1] + "|" + t[2], p = parts[k] = parts[k] || { d: t[1], st: +t[2], n: +t[4], by: m.fromNm || m.from, from: m.from, at: m.at, c: {} };
      p.c[t[3]] = String(m.text).slice(i + 3);
    });
    Object.keys(parts).forEach(function (k) {
      var p = parts[k], s = "";
      for (var i = 1; i <= p.n; i++) { if (p.c[i] == null) return; s += p.c[i]; }
      try { var c = mnoteClean(JSON.parse(s)); if (c.err) return; if (!out[p.d] || out[p.d].st < p.st) out[p.d] = { by: p.by, from: p.from, at: p.at, note: c.note, st: p.st }; } catch (e) { /* a part is missing or broken: skip it */ }
    });
    return out;
  }
  function remarks(r) { return r.rj ? "Inspected " + (r.q + r.rj) + ", rejected " + r.rj + ": " + (r.why || "") : (r.rm || ""); }

  // Saved before the data model changed (version 17 and older): kept in the sheet, not used by the app.
  function isNew(kind, rows) {
    if (!Array.isArray(rows)) return false;
    if (kind === "offal") return rows.every(function (r) { return r && r.c && typeof r.kg === "number"; });
    if (kind === "pack") return rows.every(function (r) { return r && r.c && typeof r.n === "number"; });   // v1 or v2 lines
    if (kind === "stock") return rows.every(function (r) { return r && PROD[r.sp] && Object.keys(r.out || {}).every(function (k) { return typeof r.out[k] === "number" || Array.isArray(r.out[k]); }); });
    return rows.every(function (r) { return r && ITEM[r.ic]; });
  }

  // ---------------------------------------------------------------- validation (the server always re-checks)
  // getDoc(kind, iso) returns the saved rows or null. Returns {d, rows, warn, err}.
  // allow(kind, date) decides whether a date may be saved (normal window, cut-off, reopened dates). Default: the window.
  function inWin(kind, d, t, admin) { var w = win(kind, admin), k = diff(d, t); return k >= w[0] && k <= w[1]; }
  // ---------------------------------------------------------------- ante mortem -> slaughter -> post mortem (Dec 2026)
  // One key per slaughter lot line: own and export animals together per species ("OWN|SHG"), service per customer and
  // species ("SRV|CUS-001|CAT"). Approved = heads that passed ante mortem (after any release of held animals).
  function gk(it, cu) { var g = it.st === "AM" ? it.p : PGROUP[it.p]; return it.sg === "SRV" ? "SRV|" + (cu || "") + "|" + g : "OWN|" + g; }
  function gkName(k) { var p = k.split("|"), g = p[p.length - 1]; return (p[0] === "SRV" ? cuName(p[1]) : "Own & export") + " " + grpName(g).toLowerCase(); }
  function byKey(rows, f) {
    if (!rows) return null;
    var t = {};
    rows.forEach(function (r) { var it = ITEM[r.ic]; if (!it || it.st !== "AM") return; var k = gk(it, r.cu); t[k] = (t[k] || 0) + (Number(r[f]) || 0); });
    return t;
  }
  function approvedBy(am) { return byKey(am, "q") || {}; }
  function heldBy(am) { return byKey(am, "h") || {}; }
  function slHeads(sl) { return byKey(sl, "q"); }
  // ---------------------------------------------------------------- livestock receiving (25.0)
  // Each delivery (one truck, one species, one supplier) gets its own lot number R<yymmdd>-<nn>, saved with Livestock
  // Availability as the doc "rcv". It is carried into the slaughter lot of the next day (L<yymmdd>-<group>) by its line key.
  function rcvKey(it, cu) { return it.sg === "SRV" ? "SRV|" + (cu || "") + "|" + it.g : "OWN|" + it.g; }
  function rcvLotNo(d, n) { return "R" + String(d).slice(2).replace(/-/g, "") + "-" + (n < 10 ? "0" : "") + n; }
  function rcvSeq(lot) { var m = /-(\d+)$/.exec(String(lot || "")); return m ? +m[1] : 0; }
  // rows: {lot, ic (livestock item), cu, q heads, su supplier, ad address, or origin, tr truck}; old: the saved rows;
  // used: the highest lot number ever given out for that date (from History too), so a number is never used twice.
  function cleanRcv(d, rows, lvRows, old, used) {
    var bad = function (m) { return { err: m, warn: [] }; }, out = [], seen = {}, have = {}, warn = [], keep = {}, next = used || 0;
    if (!isISO(d)) return bad("Choose the date.");
    if (!Array.isArray(rows) || rows.length > 60) return bad("The deliveries are not valid.");
    (old || []).forEach(function (r) { if (r.lot) { keep[r.lot] = 1; next = Math.max(next, rcvSeq(r.lot)); } });
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, it = ITEM[r.ic], who = "Delivery " + (i + 1);
      if (!it || it.st !== "LA") return bad(who + ": choose the species.");
      if (!it.on) return bad(who + ": " + it.nm + " is no longer in use.");
      var cu = it.cu ? txt(r.cu).toUpperCase() : "";
      if (it.cu && !CU[cu]) return bad(who + ": choose the service customer.");
      if (!it.cu && txt(r.cu)) return bad(who + ": species mismatch: " + it.nm + " is an own species but a service customer was chosen. Choose the service species.");
      who += " (" + (cu ? cuName(cu) + " " : "") + it.nm + ")";
      var q = int_(r.q, 1, 100000), su = txt(r.su, 80), ad = txt(r.ad, 120), or = txt(r.or, 80), tr = txt(r.tr, 20).toUpperCase();
      if (q === null) return bad(who + ": enter the number of heads.");
      if (!su && !cu) return bad(who + ": enter the supplier.");
      if (!tr) return bad(who + ": enter the truck registration number.");
      var dk = tr + "|" + it.c + "|" + cu + "|" + su.toLowerCase();
      if (seen[dk]) return bad(who + ": the same truck, supplier and species is entered twice.");
      seen[dk] = 1;
      var lot = keep[r.lot] && !have[r.lot] ? r.lot : "";
      if (lot) have[lot] = 1;
      out.push({ lot: lot, ic: it.c, ch: "", cu: cu, q: q, su: su, ad: ad, or: or, tr: tr });
    }
    out.forEach(function (x) { if (!x.lot) { next++; x.lot = rcvLotNo(d, next); } });
    var rc = {}, av = {};
    out.forEach(function (x) { var k = rcvKey(ITEM[x.ic], x.cu); rc[k] = (rc[k] || 0) + x.q; });
    (lvRows || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g) return; var k = rcvKey(it, r.cu); av[k] = (av[k] || 0) + (Number(r.q) || 0); });
    Object.keys(rc).forEach(function (k) { if (rc[k] > (av[k] || 0)) warn.push(gkName(k) + ": " + rc[k] + " received but " + (av[k] || 0) + " in Livestock Availability. Check both."); });
    return { rows: out, warn: warn, err: null };
  }
  // the deliveries behind one slaughter day, per line key: received the day before (the lairage day)
  function rcvLots(S, getDoc) {
    var t = {};
    (getDoc("rcv", addDays(S, -1)) || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g) return; var k = rcvKey(it, r.cu); (t[k] = t[k] || []).push({ lot: r.lot, nm: it.nm, q: r.q, su: r.su, ad: r.ad, or: r.or, tr: r.tr, cu: r.cu }); });
    return t;
  }
  // Reconciliation per slaughter day and line: received, available, inspected, approved, held, rejected, slaughtered,
  // remaining approved, post mortem. Species groups are never added together.
  function recon(d1, d2, getDoc) {
    var out = [];
    range(d1, d2).forEach(function (d) {
      var lv = getDoc("lv", addDays(d, -1)), am = getDoc("am", d), sd = getDoc("sl", d), pd = getDoc("pm", d), rl = rcvLots(d, getDoc), av = {};
      (lv || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g) return; var k = rcvKey(it, r.cu); av[k] = (av[k] || 0) + (Number(r.q) || 0); });
      var ap = byKey(am, "q") || {}, hl = byKey(am, "h") || {}, rj = byKey(am, "rj") || {}, sl = byKey(sd, "q"), pq = byKey(pd, "q") || {}, pc = byKey(pd, "cc") || {}, pp = byKey(pd, "pc") || {}, ks = {};
      [av, ap, hl, rj, rl, sl || {}, pq].forEach(function (o) { Object.keys(o).forEach(function (k) { ks[k] = 1; }); });
      Object.keys(ks).sort().forEach(function (k) {
        var g = k.split("|").pop(), lots = rl[k] || [], x = {
          d: d, lot: lotNo(d, g), k: k, g: g, nm: gkName(k), rl: lots, rcv: lots.length ? lots.reduce(function (a, l) { return a + l.q; }, 0) : null,
          av: lv ? av[k] || 0 : null, hasAm: !!am, ins: am ? (ap[k] || 0) + (hl[k] || 0) + (rj[k] || 0) : null, ap: am ? ap[k] || 0 : null, hl: am ? hl[k] || 0 : null, rj: am ? rj[k] || 0 : null,
          sl: sl ? sl[k] || 0 : null, hasPm: k in pq, pmok: pq[k] || 0, pmcc: pc[k] || 0, pmpc: pp[k] || 0, iss: []
        };
        x.rem = sl && am ? x.ap - x.sl : null;
        // 34.0: ante mortem is data only, so a lot line raises no ante mortem issue
        if (x.sl && !x.hasPm) x.iss.push(["a", "post mortem missing"]);
        if (x.hasPm && sl && x.pmok + x.pmcc !== x.sl) x.iss.push(["r", "post mortem " + (x.pmok + x.pmcc) + " but " + x.sl + " slaughtered"]);
        if (x.rcv !== null && x.av !== null && x.rcv > x.av) x.iss.push(["a", x.rcv + " received but " + x.av + " available"]);
        x.st = x.iss.length ? (x.iss.some(function (i) { return i[0] === "r"; }) ? "Difference" : "Open") : "Reconciled";
        out.push(x);
      });
    });
    return out;
  }
  // Slaughtered heads, saved with Production: per lot line, in one or more batches. Never more than approved at ante
  // mortem for that day; held and rejected animals cannot be slaughtered; products need their slaughtered heads.
  // ---------------------------------------------------------------- 26.0: liver inspection (actual results, never a standard)
  // Per species: inspected = approved + rejected. Trimmed (partly condemned) livers are approved after trimming, so they
  // are a part of the approved count, shown apart, and never counted again as rejected. Saved with Post Mortem (doc "liv").
  var LIVER_SP = [["GOT", "Goat", "SHG"], ["SHP", "Sheep", "SHG"], ["CLF", "Calf", "CAT"], ["BUL", "Bull", "CAT"]];
  var LIVER_REASONS = ["Liver fluke", "Hydatid cyst", "Abscess", "Cirrhosis / fibrosis", "Telangiectasis", "Milk spots (parasites)", "Discolouration", "Contamination", "Other"];
  function livName(c) { var x = LIVER_SP.filter(function (y) { return y[0] === c; })[0]; return x ? x[1] : c; }
  function livGroup(c) { var x = LIVER_SP.filter(function (y) { return y[0] === c; })[0]; return x ? x[2] : ""; }
  function cleanLiv(d, rows, getDoc) {
    var bad = function (m) { return { err: m, warn: [] }; }, out = [], warn = [], seen = {};
    if (!Array.isArray(rows) || rows.length > 8) return bad("The liver inspection is not valid.");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, sp = String(r.lsp || ""), nm = livName(sp), who = "Livers, " + nm;
      if (!livGroup(sp)) return bad("Liver inspection: unknown species.");
      if (seen[sp]) return bad(who + ": entered twice.");
      seen[sp] = 1;
      var ok = int_(r.ok === "" || r.ok == null ? 0 : r.ok, 0, 100000), rj = int_(r.rj === "" || r.rj == null ? 0 : r.rj, 0, 100000), tr = int_(r.tr === "" || r.tr == null ? 0 : r.tr, 0, 100000);
      if (ok === null || rj === null || tr === null) return bad(who + ": the numbers must be whole numbers.");
      if (tr > ok) return bad(who + ": " + tr + " trimmed but only " + ok + " approved. Trimmed livers are part of the approved ones.");
      var x = { lsp: sp, n: ok + rj, ok: ok, tr: tr, rj: rj, rc: [], ob: txt(r.ob, 300) };
      if (rj) {
        var c = rcClean(Array.isArray(r.rc) ? r.rc : [], rj, LIVER_REASONS, "rejected");
        if (c.err) return bad(who + ": " + c.err);
        x.rc = c.rc;
      }
      if (!x.n && !x.ob) continue;
      out.push(x);
    }
    if (getDoc) {                       // livers inspected against the heads slaughtered (Production), per species group
      var sl = slHeads(getDoc("sl", d));
      if (sl) ["SHG", "CAT"].forEach(function (g) {
        var hd = 0, n = 0; Object.keys(sl).forEach(function (k) { if (k.split("|").pop() === g) hd += sl[k]; });
        out.forEach(function (x) { if (livGroup(x.lsp) === g) n += x.n; });
        if (n > hd) warn.push(grpName(g) + ": " + n + " livers inspected but " + hd + " heads slaughtered. Check the counts.");
        else if (n && n < hd) warn.push(grpName(g) + ": " + n + " livers inspected of " + hd + " heads slaughtered (" + (hd - n) + " not recorded).");
      });
    }
    return { rows: out, warn: warn };
  }
  // Liver performance of a period, from the actual counts only. Daily rates per species, reasons and their frequency,
  // and a flag when a day's rejection rate is unusually high against that species' own last 7 days (actual, not a standard).
  function livPerf(d1, d2, getDoc) {
    var Z = function () { return { n: 0, ok: 0, tr: 0, rj: 0, rc: {}, days: 0 }; }, sp = {}, days = [], flags = [], hist = {};
    LIVER_SP.forEach(function (x) { sp[x[0]] = Z(); });
    var rate = function (o) { o.ar = o.n ? o.ok / o.n : null; o.rr = o.n ? o.rj / o.n : null; o.trr = o.n ? o.tr / o.n : null; return o; };
    range(addDays(d1, -7), d2).forEach(function (d) {
      var rows = getDoc("liv", d); if (!rows) return;
      var day = { d: d, sp: {} };
      rows.forEach(function (r) {
        if (!sp[r.lsp]) return;
        var o = rate({ n: r.n || 0, ok: r.ok || 0, tr: r.tr || 0, rj: r.rj || 0, rc: r.rc || [], ob: r.ob || "" });
        (hist[r.lsp] = hist[r.lsp] || []).push([d, o]);
        if (d < d1) return;
        day.sp[r.lsp] = o;
        var t = sp[r.lsp]; t.n += o.n; t.ok += o.ok; t.tr += o.tr; t.rj += o.rj; if (o.n) t.days++;
        (r.rc || []).forEach(function (c) { t.rc[c[0]] = (t.rc[c[0]] || 0) + c[1]; });
        if (o.n) {                         // the species' own last 7 days before this one
          var prev = hist[r.lsp].filter(function (h) { return h[0] < d && h[0] >= addDays(d, -7) && h[1].n; }), pn = 0, pr = 0;
          prev.forEach(function (h) { pn += h[1].n; pr += h[1].rj; });
          var base = pn ? pr / pn : null;
          o.base = base;
          if (o.n >= 5 && o.rr >= 0.3 || (base !== null && prev.length >= 2 && o.n >= 5 && o.rr >= base * 1.5 && o.rr - base >= 0.05))
            flags.push({ d: d, sp: r.lsp, nm: livName(r.lsp), rr: o.rr, base: base, n: o.n, rj: o.rj, t: livName(r.lsp) + " livers: " + Math.round(o.rr * 100) + "% rejected (" + o.rj + " of " + o.n + ")" + (base !== null ? ", against " + Math.round(base * 100) + "% in the 7 days before" : "") });
        }
      });
      if (d >= d1) days.push(day);
    });
    Object.keys(sp).forEach(function (c) { var t = rate(sp[c]); t.list = Object.keys(t.rc).map(function (k) { return [k, t.rc[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); });
    return { sp: sp, days: days, flags: flags };
  }
  // 26.0: remarks per form and day (doc "rm"): one entry per form ("fm" = the form, or "pmr" for the Production Manager),
  // with who and when. A save changes only its own entry; the others are kept as they are.
  function rmMerge(old, fm, text, by, at) {
    var t = String(text == null ? "" : text).replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, 1500), out = [], had = null;
    (old || []).forEach(function (r) { if (r.fm === fm) had = r; else out.push(r); });
    if (had && had.t === t) return null;           // unchanged
    if (!had && !t) return null;
    if (t) out.push({ fm: fm, t: t, by: by, at: at });
    out.sort(function (a, b) { return a.fm < b.fm ? -1 : 1; });
    return out;
  }
  function rmOf(rows, fm) { var r = (rows || []).filter(function (x) { return x.fm === fm; })[0]; return r || null; }
  var RM_NAME = { pmr: "Production Manager" };
  function rmName(fm) { return RM_NAME[fm] || KINDS[fm] || fm; }
  function cleanHeads(d, rows, prodRows, getDoc) {
    var bad = function (m) { return { err: m, warn: [] }; }, out = [], at = {}, warn = [];
    if (!Array.isArray(rows) || rows.length > 100) return bad("The slaughtered heads are not valid.");
    var am = getDoc("am", d), cpk = getDoc("cp", d) ? approvedBy(getDoc("cp", d)) : null, prev = slHeads(getDoc("sl", d)) || {};
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, it = ITEM[r.ic];
      if (!it || it.st !== "AM") return bad("Slaughtered heads, line " + (i + 1) + ": unknown species.");
      var cu = it.cu ? txt(r.cu).toUpperCase() : "";
      if (it.cu && !CU[cu]) return bad("Slaughtered heads: choose the service customer.");
      var bt = Array.isArray(r.bt) ? r.bt : [r.q], list = [], k = gk(it, cu);
      if (bt.length > 20) return bad(gkName(k) + ": too many batches.");
      for (var j = 0; j < bt.length; j++) { var nb = int_(bt[j] === "" || bt[j] == null ? 0 : bt[j], 0, 100000); if (nb === null) return bad(gkName(k) + ": slaughtered heads must be whole numbers."); if (nb) list.push(nb); }
      if (!list.length) continue;
      if (k in at) return bad(gkName(k) + ": entered twice.");
      at[k] = out.length; out.push({ ic: it.c, ch: "", cu: cu, q: list.reduce(function (a, b) { return a + b; }, 0), bt: list });
    }
    for (var m = 0; m < out.length; m++) {
      var x = out[m], kk = gk(ITEM[x.ic], x.cu), who = gkName(kk);
      // 34.0: Production enters the actual; the confirmed plan is the reference, and ante mortem is data only (no block)
      if (cpk && cpk[kk] !== undefined && x.q > cpk[kk]) warn.push(who + ": " + x.q + " slaughtered against " + cpk[kk] + " in the confirmed plan.");
      else if (cpk && cpk[kk] === undefined) warn.push(who + ": not in the confirmed plan for this day.");
    }
    var hs = {}, kg = {}, pcs = {};
    out.forEach(function (r) { hs[gk(ITEM[r.ic], r.cu)] = r.q; });
    (prodRows || []).forEach(function (r) {
      var it = ITEM[r.ic]; if (!it || !PGROUP[it.p]) return;
      var k = gk(it, r.cu);
      if (it.u === "KG") kg[k] = r1((kg[k] || 0) + r.q); else if (PGROUP[it.p] === "SHG") pcs[k] = (pcs[k] || 0) + r.q;
    });
    for (var k2 in kg) if (kg[k2] && !hs[k2]) warn.push(gkName(k2) + ": " + n1(kg[k2]) + " kg produced but no slaughtered heads are entered. Enter the heads slaughtered too.");
    Object.keys(hs).forEach(function (k) {
      var g = k.split("|").pop(), y = YIELD[g], per = kg[k] ? kg[k] / hs[k] : null;
      if (!kg[k]) warn.push(gkName(k) + ": " + hs[k] + " slaughtered but no kg produced yet.");
      else if (per < y.lo * 0.75 || per > y.hi * 1.4) warn.push(gkName(k) + ": " + n1(per) + " kg per slaughtered head is outside the usual " + y.lo + "-" + y.hi + " kg. Check the kg or the heads.");
      if (pcs[k] > hs[k]) warn.push(gkName(k) + ": " + pcs[k] + " carcasses produced but only " + hs[k] + " slaughtered.");
    });
    return { rows: out, warn: warn, err: null };
  }

  function clean(kind, data, t, admin, getDoc, allow) {
    var bad = function (m) { return { err: m, warn: [] }; };
    if (!KINDS[kind]) return bad("Unknown form.");
    if (kind === "stock") return cleanStock(data, t, admin, allow);
    if (kind === "offal" || kind === "pack") return cleanOffal(kind, data, t, admin, allow);
    var d = data && data.d;
    if (!isISO(d)) return bad("Choose the date.");
    if (!(allow ? allow(kind, d) : inWin(kind, d, t, admin))) return bad("This date is closed. Ask the admin to reopen it.");
    var rows = data.rows;
    if (!Array.isArray(rows) || rows.length > 300) return bad("The data is not valid.");
    var out = [], at = {}, warn = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, it = ITEM[r.ic];
      if (!it || it.st !== STAGE[kind]) return bad("Line " + (i + 1) + ": unknown item.");
      if (!it.on) return bad(it.nm + " is no longer in use.");
      var who = sgShort(it.sg) + " " + it.nm;
      var ch = it.ch ? txt(r.ch).toUpperCase() : "", cu = it.cu ? txt(r.cu).toUpperCase() : "";
      if (it.ch && !CHANNELS.some(function (c) { return c[0] === ch; })) return bad(who + ": choose Fresh Corner or Kitchen.");
      if (it.cu && !CU[cu]) return bad(who + ": choose the service customer.");
      var q = qty(r.q, it.u);
      if (q === null) return bad(who + (it.u === "KG" ? ": kg must be a number." : ": enter whole numbers."));
      var x = { ic: it.c, ch: ch, cu: cu, q: q };
      if (kind === "am") {
        var rj = int_(r.rj === "" || r.rj == null ? 0 : r.rj, 0, 100000), why = txt(r.why, 120);
        if (rj === null) return bad(who + ": rejected heads must be a whole number.");
        if (rj && r.rc != null) { var rcc = rcClean(r.rc, rj); if (rcc.err) return bad(who + ": " + rcc.err); x.rc = rcc.rc; why = txt(rcText(rcc.rc), 300); }
        if (rj && !why) return bad(who + ": give the reason for the " + rj + " rejected.");
        x.rj = rj; x.why = rj ? why : "";
        // Dec 2026: held animals wait for the veterinarian's decision. Inspected = approved (q) + held + rejected.
        var hd = int_(r.h === "" || r.h == null ? 0 : r.h, 0, 100000), hn = txt(r.hn, 200);
        if (hd === null) return bad(who + ": held heads must be a whole number.");
        if (hd && !hn) return bad(who + ": say why the " + hd + " held animal" + (hd === 1 ? " is" : "s are") + " held.");
        if (hd) { x.h = hd; x.hn = hn; }
        var ob = txt(r.ob, 200); if (ob) x.ob = ob;          // 25.0: observations, clinical findings, treatment
      }
      if (kind === "pm") {               // carcasses passed (q), condemned whole (cc) and partly (pc, with kg trimmed), organs
        var cc = int_(r.cc === "" || r.cc == null ? 0 : r.cc, 0, 100000), pc = int_(r.pc === "" || r.pc == null ? 0 : r.pc, 0, 100000), pk = qty(r.pk, "KG");
        if (cc === null || pc === null) return bad(who + ": condemned carcasses must be whole numbers.");
        if (pk === null) return bad(who + ": the trimmed kg must be a number.");
        if (pc > x.q) return bad(who + ": " + pc + " partly condemned but only " + x.q + " carcasses passed.");
        if (pk && !pc) return bad(who + ": trimmed kg needs the number of partly condemned carcasses.");
        if (cc + pc) {
          var pcc = rcClean(Array.isArray(r.rc) ? r.rc : [], cc + pc, PM_REASONS, "condemned");
          if (pcc.err) return bad(who + ": " + pcc.err);
          if (!pcc.rc.length) return bad(who + ": enter the cause of each condemned carcass.");
          x.rc = pcc.rc;
        }
        var ogc = organClean(r.og); if (ogc.err) return bad(who + ": " + ogc.err);
        x.cc = cc; x.pc = pc; x.pk = pk; x.og = ogc.og; x.hy = txt(r.hy, 200);
      }
      if (!x.q && !x.rj && !x.h && !x.cc && !x.pc && !(x.og && x.og.length)) continue;
      var k = key(x);
      if (k in at && kind === "pm") return bad(who + ": entered twice.");
      if (k in at) { var y = out[at[k]]; y.q = r1(y.q + x.q); if (x.rj) { if (y.rj || x.rc) { y.rc = rcOf(y).concat(rcOf(x)); y.why = txt(rcText(y.rc), 300); } else y.why = y.why || x.why; y.rj = (y.rj || 0) + x.rj; } if (x.h) { y.h = (y.h || 0) + x.h; y.hn = txt([y.hn, x.hn].filter(Boolean).join("; "), 200); } if (x.ob) y.ob = txt([y.ob, x.ob].filter(Boolean).join("; "), 200); }
      else { at[k] = out.length; out.push(x); }
    }
    if (!out.length) return bad("Nothing entered yet.");
    if (kind === "am") {
      var av = available(d, getDoc), avc = availableCu(d, getDoc), ins = {}, insc = {};
      out.forEach(function (r) {
        var it = ITEM[r.ic], g = it.sg + "|" + it.g, n = r.q + (r.rj || 0);
        ins[g] = (ins[g] || 0) + n;
        if (r.cu) insc[r.cu + "|" + it.g] = (insc[r.cu + "|" + it.g] || 0) + n;
      });
      Object.keys(ins).forEach(function (g) {
        var p = g.split("|");
        if (g in av && ins[g] > av[g]) warn.push(sgShort(p[0]) + " " + grpName(p[1]) + ": " + ins[g] + " inspected but " + av[g] + " available.");
      });
      Object.keys(insc).forEach(function (k) {         // each service customer: inspected cannot be more than its animals in the lairage
        var p = k.split("|");
        if (insc[k] > (avc[k] || 0)) warn.push(cuName(p[0]) + " " + grpName(p[1]).toLowerCase() + ": " + insc[k] + " inspected but " + (avc[k] || 0) + " in the lairage.");
      });
    }
    if (kind === "am" && getDoc) {             // an approval lowered below the heads already slaughtered is flagged, never reversed
      var slk = slHeads(getDoc("sl", d)), apk = approvedBy(out);
      if (slk) Object.keys(slk).forEach(function (k) { if (slk[k] > (apk[k] || 0)) warn.push(gkName(k) + ": " + slk[k] + " already slaughtered but only " + (apk[k] || 0) + " approved now. Production stays as saved; this needs veterinary and management review."); });
    }
    if (kind === "pm" && getDoc) {             // passed + condemned carcasses must equal the heads slaughtered in Production
      var sl = slHeads(getDoc("sl", d)), seen = {};
      out.forEach(function (r) { var k = gk(ITEM[r.ic], r.cu); seen[k] = (seen[k] || 0) + r.q + r.cc; });
      if (!sl) warn.push("No slaughtered heads are saved in Production for this day yet, so the carcasses cannot be checked against them.");
      else {
        for (var sk in seen) {
          if (!sl[sk]) return bad(gkName(sk) + ": post mortem entered but no animals are slaughtered in Production for this day.");
          if (seen[sk] !== sl[sk]) return bad(gkName(sk) + ": " + seen[sk] + " carcasses inspected (passed + condemned) but " + sl[sk] + " slaughtered in Production. They must match.");
        }
        Object.keys(sl).forEach(function (k) { if (!(k in seen)) warn.push(gkName(k) + ": " + sl[k] + " slaughtered but no post mortem entered."); });
      }
    }
    if (kind === "prod" || kind === "order") {   // pieces and kg go together (35.0: the reservation too), and kg per carcass must be possible
      var by = {};
      out.forEach(function (r) { var it = ITEM[r.ic], b = it.pair ? it.base : it.c, k = b + "|" + r.ch + "|" + r.cu; by[k] = by[k] || [0, 0]; by[k][it.u === "PCS" ? 0 : 1] += r.q; });
      for (var bk in by) {
        var pp = bk.split("|"), bi = ITEM[pp[0]], whoP = (pp[2] ? cuName(pp[2]) : pp[1] ? "Own " + chName(pp[1]) : sgShort(bi.sg)) + " " + bi.nm, v2 = by[bk];
        var hasPair = !!(bi.mate || bi.pair);     // 35.3: a line without a second unit (none in the form) is not asked for it
        if (hasPair && v2[0] && !v2[1]) return bad(whoP + ": enter the kg too.");
        if (hasPair && v2[1] && !v2[0]) return bad(whoP + ": enter the pieces too.");
        var gp = PGROUP[bi.p], per = v2[0] ? v2[1] / v2[0] : 0;
        if (per > 450) return bad(whoP + ": " + n1(per) + " kg per piece is not possible. Check pieces and kg.");
        if (gp === "SHG" && (per < YIELD.SHG.lo * 0.75 || per > YIELD.SHG.hi * 1.4)) warn.push(whoP + ": " + n1(per) + " kg per carcass is outside the usual " + YIELD.SHG.lo + "-" + YIELD.SHG.hi + " kg.");
      }
    }
    // 38.0 (Tadele): planning and production no longer depend on the ante mortem or the livestock count
    return { d: d, rows: out, warn: warn, err: null };
  }
  // Kg reserved or produced cannot be more than the animals can give: Own and Export come from Luna's own heads that
  // passed ante mortem (or are available, before ante mortem); Service from each customer's own animals.
  function kgCheck(kind, d, rows, getDoc) {
    var warn = [], pass = getDoc("am", d) ? amPassed(d, getDoc) : available(d, getDoc), la = getDoc("lv", addDays(d, -1)) || [];
    var kg = {}, src = getDoc("am", d) ? "passed ante mortem" : "available";
    var pcs = {};
    rows.forEach(function (r) {
      var it = ITEM[r.ic]; if (!it) return;
      var g = PGROUP[it.p], k = it.sg === "SRV" ? "SRV|" + r.cu + "|" + g : "OWN|" + g;
      if (it.u === "KG") kg[k] = r1((kg[k] || 0) + r.q);
      else if (kind === "prod" && g === "SHG") pcs[k] = (pcs[k] || 0) + r.q;     // one goat or sheep carcass per head
    });
    Object.keys(pcs).forEach(function (k) {
      var p = k.split("|"), hd = p[0] === "OWN" ? pass["OWN|SHG"] : (byCu(getDoc("am", d))[p[1] + "|SHG"] !== undefined ? byCu(getDoc("am", d))[p[1] + "|SHG"] : byCu(la)[p[1] + "|SHG"]);
      if (hd !== undefined && pcs[k] > hd) warn.push((p[0] === "OWN" ? "Own and Export goat & sheep" : cuName(p[1]) + " goat & sheep") + ": " + n(pcs[k]) + " carcasses produced but only " + n(hd) + " heads.");
    });
    Object.keys(kg).forEach(function (k) {
      var p = k.split("|"), g = p[p.length - 1], heads = null, who, src2 = "";
      if (p[0] === "OWN") { heads = pass["OWN|" + g]; who = "Own and Export " + grpName(g).toLowerCase(); }
      else {
        var amc = byCu(getDoc("am", d)), lac = byCu(la), kk = p[1] + "|" + g;
        if (kk in amc) { heads = amc[kk]; src2 = "passed ante mortem"; } else if (kk in lac) { heads = lac[kk]; src2 = "in the lairage"; }
        who = cuName(p[1]) + " " + grpName(g).toLowerCase();
      }
      if (heads === null || heads === undefined) return;
      var most = heads * YIELD[g].max;
      if (kg[k] > most) warn.push(who + ": " + n1(kg[k]) + " kg " + (kind === "order" ? "reserved" : "produced") + " is more than " + n(heads) + " heads " + (p[0] === "OWN" ? src : src2) + " can give (at most about " + n(most) + " kg). Check the kg or the heads.");
    });
    return warn;
  }

  // ---------------------------------------------------------------- the plan for a slaughter day
  // heads per segment and group: {"OWN|SHG": n}
  function heads(rows, field) {
    var t = {};
    (rows || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g) return; var k = it.sg + "|" + it.g; t[k] = (t[k] || 0) + (Number(r[field || "q"]) || 0); });
    return t;
  }
  function available(S, getDoc) { return heads(getDoc("lv", addDays(S, -1))); }
  // per service customer and group: {"CUS-001|SHG": n}, from Livestock Availability (field "q") or Ante Mortem
  function byCu(rows, field) {
    var t = {};
    (rows || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g || !r.cu) return; var k = r.cu + "|" + it.g; t[k] = (t[k] || 0) + (Number(r[field || "q"]) || 0); });
    return t;
  }
  function availableCu(S, getDoc) { return byCu(getDoc("lv", addDays(S, -1))); }
  function amPassed(S, getDoc) { return heads(getDoc("am", S)); }

  function plan(S, getDoc) {
    var lvDay = addDays(S, -1);
    var la = getDoc("lv", lvDay), am = getDoc("am", S), rs = getDoc("order", S), pr = getDoc("prod", S), sl = getDoc("sl", S), pm = getDoc("pm", S), cp = getDoc("cp", S);
    var hd = [], hk = {};
    // ok = approved at ante mortem, hl = held, sl = slaughtered (Production), pm / cc / pc = post mortem passed, condemned, partly
    ["OWN", "SRV"].forEach(function (sg) { GROUPS.forEach(function (g) { var x = { sg: sg, g: g[0], nm: g[1], av: null, ok: null, rj: 0, hl: 0, why: [], cases: {}, sl: sl ? 0 : null, pm: null, cc: 0, pc: 0, cp: null }; hk[sg + "|" + g[0]] = x; hd.push(x); }); });
    (la || []).forEach(function (r) { var it = ITEM[r.ic], x = it && hk[it.sg + "|" + it.g]; if (x) x.av = (x.av || 0) + r.q; });
    (am || []).forEach(function (r) {
      var it = ITEM[r.ic], x = it && hk[it.sg + "|" + it.g]; if (!x) return;
      x.ok = (x.ok || 0) + r.q; x.rj += r.rj || 0; x.hl += r.h || 0;
      rcOf(r).forEach(function (c) { x.why.push(c[1] + " " + c[0]); x.cases[c[0]] = (x.cases[c[0]] || 0) + c[1]; });   // each case with its own count
    });
    (sl || []).forEach(function (r) { var it = ITEM[r.ic], x = it && hk[it.sg + "|" + it.g]; if (x) x.sl += r.q; });
    (cp || []).forEach(function (r) { var it = ITEM[r.ic], x = it && hk[it.sg + "|" + it.g]; if (x) x.cp = (x.cp || 0) + (+r.q || 0); });   // 34.0: the confirmed plan (Production)
    (pm || []).forEach(function (r) { var it = ITEM[r.ic], x = it && hk[it.sg + "|" + it.g]; if (!x) return; x.pm = (x.pm || 0) + r.q; x.cc += r.cc || 0; x.pc += r.pc || 0; });
    var lines = {}, list = [];
    function add(rows, f) {
      (rows || []).forEach(function (r) {
        var it0 = ITEM[r.ic]; if (!it0) return;
        var it = it0.pair ? ITEM[it0.base] : it0;
        // 35.3 (Tadele): reserved and produced compare in pieces and in kg, one line for each unit
        var k = it.sg + "|" + it.p + "|" + (r.ch || "") + "|" + (r.cu || "") + "|" + it0.u;
        if (!lines[k]) { lines[k] = { sg: it.sg, p: it.p, nm: it.nm, u: it0.u, ch: r.ch || "", cu: r.cu || "", res: null, act: null, ap: null, ak: null }; list.push(lines[k]); }
        var x = lines[k];
        if (f === "act") { if (it0.u === "PCS") x.ap = (x.ap || 0) + r.q; else x.ak = r1((x.ak || 0) + r.q); }
        x[f] = r1((x[f] || 0) + r.q);
      });
    }
    add(rs, "res"); add(pr, "act");
    var sgo = ["OWN", "EXP", "SRV"];
    list.sort(function (a, b) {
      return sgo.indexOf(a.sg) - sgo.indexOf(b.sg) || (a.cu ? CUSTOMERS.indexOf(cuName(a.cu)) : 0) - (b.cu ? CUSTOMERS.indexOf(cuName(b.cu)) : 0) ||
        prodOrder(a.p) - prodOrder(b.p) || (a.ch < b.ch ? -1 : a.ch > b.ch ? 1 : 0) || (a.u === b.u ? 0 : a.u === "PCS" ? -1 : 1);
    });
    var tot = { av: 0, ok: 0, rj: 0, hl: 0, sl: sl ? 0 : null, cc: 0, rp: 0, rk: 0, ap: 0, ak: 0 };
    hd.forEach(function (x) { tot.av += x.av || 0; tot.ok += x.ok || 0; tot.rj += x.rj; tot.hl += x.hl; tot.cc += x.cc; if (sl) tot.sl += x.sl || 0; });
    list.forEach(function (x) { if (x.u === "KG") tot.rk = r1(tot.rk + (x.res || 0)); else tot.rp += x.res || 0; tot.ap += x.ap || 0; tot.ak = r1(tot.ak + (x.ak || 0)); });
    return { day: S, lvDay: lvDay, heads: hd.filter(function (x) { return x.av !== null || x.ok !== null || x.sl || x.pm !== null || x.cp !== null; }), items: list, tot: tot, la: la || [],
      has: { lv: !!la, am: !!am, order: !!rs, prod: !!pr, sl: !!sl, pm: !!pm } };
  }
  function prodOrder(p) { var o = ["VEAL", "MUTN", "LGOT", "SBFC", "SRIB", "SAGB", "RIBS", "OSSO", "SHG", "CAT"]; var i = o.indexOf(p); return i < 0 ? 99 : i; }
  function hasAny(p) { return p.has.lv || p.has.am || p.has.order || p.has.prod; }
  function lineName(x) { return (x.sg === "OWN" ? "Own " + chName(x.ch) : x.sg === "EXP" ? "Export" : cuName(x.cu)) + " · " + x.nm; }

  // Alerts for one slaughter day: [level, text] with level "r" (red) or "a" (amber)
  function alerts(p) {
    var out = [];
    p.heads.forEach(function (x) {
      // 34.0 (Tadele): ante mortem is data only and raises nothing here; slaughter is checked against the confirmed plan
      var who = sgShort(x.sg) + " " + x.nm;
      if (x.sl !== null && x.cp !== null && x.sl > x.cp) out.push(["a", who + ": " + n(x.sl) + " slaughtered against " + n(x.cp) + " in the confirmed plan"]);
      if (x.sl !== null && x.cp && x.sl < x.cp) out.push(["a", who + ": " + n(x.sl) + " of " + n(x.cp) + " confirmed slaughtered"]);
      if (x.sl && x.pm === null && p.has.pm) out.push(["a", who + ": " + n(x.sl) + " slaughtered but no post mortem entered"]);
      if (x.pm !== null && x.sl !== null && x.pm + x.cc !== x.sl) out.push(["r", who + ": post mortem " + n(x.pm + x.cc) + " carcasses but " + n(x.sl) + " slaughtered"]);
      if (x.cc) out.push(["a", who + ": " + n(x.cc) + " carcass" + (x.cc === 1 ? "" : "es") + " condemned at post mortem"]);
    });
    if (p.has.sl && !p.has.pm && p.tot.sl) out.push(["a", "Post mortem not entered yet for the " + n(p.tot.sl) + " slaughtered animals"]);
    var cuHeads = {};
    (p.la || []).forEach(function (r) { var it = ITEM[r.ic]; if (it && it.sg === "SRV" && r.cu) { var k = r.cu + "|" + it.g; cuHeads[k] = (cuHeads[k] || 0) + r.q; } });
    p.items.forEach(function (x) {
      if (x.sg !== "SRV" || !x.cu || x.u !== "KG") return;
      var g = PGROUP[x.p], h = cuHeads[x.cu + "|" + g], kgv = Math.max(x.res || 0, x.act || 0);
      if (h !== undefined && kgv > h * YIELD[g].max) out.push(["r", lineName(x) + ": " + n1(kgv) + " kg but only " + n(h) + " heads of " + cuName(x.cu) + " in the lairage"]);
    });
    p.items.forEach(function (x) {
      var who = lineName(x), u = x.u === "KG" ? " kg" : " pcs";
      if (x.res && x.act !== null && x.act < 0.95 * x.res) out.push(["a", who + ": produced " + nu(x.act, x.u) + " of " + nu(x.res, x.u) + u + " (" + pct(x.act / x.res) + ")"]);
      if (x.res && x.act !== null && x.act > 1.1 * x.res) out.push(["a", who + ": produced " + nu(x.act, x.u) + u + ", more than the " + nu(x.res, x.u) + " reserved"]);
      if (x.res && x.act === null && p.has.prod) out.push(["a", who + ": " + nu(x.res, x.u) + u + " reserved, nothing produced"]);
    });
    return out;
  }

  // ---------------------------------------------------------------- dispatch and stock (the carcass entry sheet)
  // Products come from the Production items (Own and Export together; service per customer), counted in pieces AND kg,
  // like the carcass entry sheet. One stock document per date: rows [{sp: product, open: [pcs, kg] or null,
  // out: {line: [pcs, kg]}}]. In = Production of that date. Balance = BBF + In - local sale - service customers - export
  // - damage (pcs and kg) - shrinkage (kg). Detained carcasses stay in the warehouse (shown, not deducted).
  var PRODUCTS = [], PROD = {};
  buildItems();
  var LOCAL = [["modjo", "Modjo Sales"], ["fk", "Fresh Kitchen"], ["fc", "Fresh Corner"]];
  var EXPORT = [["exp", "Own export"]];
  var QUALITY = [["detp", "Detained during production"], ["detl", "Detained during loading"], ["dmg", "Damage / condemnation"]];
  function outKeys() { return LOCAL.map(function (x) { return x[0]; }).concat(CUSTOMER_ROWS.map(function (c) { return c[0]; }), ["exp", "detp", "detl", "dmg", "shr"]); }
  function outLabel(k) {
    if (CU[k]) return CU[k];
    var all = LOCAL.concat(EXPORT, QUALITY, [["shr", "Shrinkage (kg)"]]);
    for (var i = 0; i < all.length; i++) if (all[i][0] === k) return all[i][1];
    return k;
  }
  function prodName(k) { return PROD[k] ? PROD[k].nm : k; }
  function prodUnit(k) { return PROD[k] ? PROD[k].u : "PCS"; }
  // a stock value as [pieces, kg]; a single number saved by version 18.0-18.6 counts in the product's own unit
  function pair(v, sp) { if (Array.isArray(v)) return [Number(v[0]) || 0, r1(Number(v[1]) || 0)]; var x = Number(v) || 0; return prodUnit(sp) === "KG" ? [0, r1(x)] : [x, 0]; }
  function normStock(rows) {
    return (rows || []).map(function (r) {
      var o = {}; Object.keys(r.out || {}).forEach(function (k) { o[k] = pair(r.out[k], r.sp); });
      return { sp: r.sp, open: r.open === null || r.open === undefined || r.open === "" ? null : pair(r.open, r.sp), out: o };
    });
  }
  function cleanStock(data, t, admin, allow) {
    var bad = function (m) { return { err: m, warn: [] }; };
    var d = data && data.d;
    if (!isISO(d)) return bad("Choose the date.");
    if (!(allow ? allow("stock", d) : inWin("stock", d, t, admin))) return bad("This date is closed. Ask the admin to reopen it.");
    var rows = data.rows, keys = outKeys(), out = [], seen = {};
    if (!Array.isArray(rows) || rows.length > 20) return bad("The data is not valid.");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, p = PROD[r.sp];
      if (!p) return bad("Choose the product.");
      if (seen[r.sp]) return bad(p.nm + " is listed twice."); seen[r.sp] = 1;
      var o = {}, src = r.out || {};
      for (var k in src) {
        if (keys.indexOf(k) < 0) return bad(p.nm + ": unknown line " + k + ".");
        var v = Array.isArray(src[k]) ? src[k] : [0, 0];
        var pc = k === "shr" ? 0 : int_(v[0] === "" || v[0] == null ? 0 : v[0], 0, 100000), kg = num_(v[1] === "" || v[1] == null ? 0 : v[1], k === "shr" ? -1000 : 0, 1e7);
        if (pc === null || kg === null) return bad(p.nm + ", " + outLabel(k) + ": pieces must be whole numbers and kg a number.");
        if (pc && !kg) return bad(p.nm + ", " + outLabel(k) + ": enter the kg.");
        if (pc && kg / pc > 450) return bad(p.nm + ", " + outLabel(k) + ": " + n1(kg / pc) + " kg per piece is not possible.");
        if (pc || kg) o[k] = [pc, kg];
      }
      var open = null;
      if (admin && Array.isArray(r.open)) {
        var op = int_(r.open[0] === "" || r.open[0] == null ? 0 : r.open[0], 0, 100000), ok = num_(r.open[1] === "" || r.open[1] == null ? 0 : r.open[1], 0, 1e7);
        if (op === null || ok === null) return bad(p.nm + ": the opening stock must be numbers.");
        open = [op, ok];
      }
      out.push({ sp: r.sp, open: open, out: o });
    }
    if (!out.length) return bad("Nothing entered yet.");
    return { d: d, rows: out, warn: [], err: null };
  }
  function add2(a, b) { return [a[0] + b[0], r1(a[1] + b[1])]; }
  function sub2(a, b) { return [a[0] - b[0], r1(a[1] - b[1])]; }
  function prodByProduct(rows) {
    var t = {};
    (rows || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it) return; var x = t[it.p] = t[it.p] || [0, 0]; if (it.u === "PCS") x[0] += r.q; else x[1] = r1(x[1] + r.q); });
    return t;
  }
  // What was produced that day per dispatch line, as a suggestion: Own FC -> Fresh Corner, KIT -> Fresh Kitchen,
  // Export -> Own export, service -> that customer.
  function useOf(rows) {
    var u = {};
    (rows || []).forEach(function (r) {
      var it = ITEM[r.ic]; if (!it) return;
      var k = it.sg === "OWN" ? (r.ch === "KIT" ? "fk" : "fc") : it.sg === "EXP" ? "exp" : r.cu;
      var x = (u[it.p] = u[it.p] || {}), y = (x[k] = x[k] || [0, 0]);
      if (it.u === "PCS") y[0] += r.q; else y[1] = r1(y[1] + r.q);
    });
    return u;
  }
  // One product on one day. bbf and inn are [pcs, kg]; row is the saved stock row (or null).
  function stockLine(sp, bbf, inn, row) {
    var o = (row && row.out) || {}, g = function (k) { return o[k] ? pair(o[k], sp) : [0, 0]; };
    var sumOf = function (ks) { return ks.reduce(function (a, k) { return add2(a, g(k)); }, [0, 0]); };
    var b = row && row.open ? pair(row.open, sp) : bbf;
    var tot = add2(b, inn), local = sumOf(LOCAL.map(function (x) { return x[0]; })), service = sumOf(CUSTOMER_ROWS.map(function (c) { return c[0]; }));
    var exp = g("exp"), dmg = g("dmg"), det = sumOf(["detp", "detl"]), shr = g("shr")[1];
    var out = add2(add2(local, service), exp), bal = sub2(sub2(sub2(tot, out), dmg), [0, shr]);
    return { sp: sp, nm: prodName(sp), u: prodUnit(sp), open: !!(row && row.open), bbf: b, inn: inn, tot: tot, out: o, local: local, service: service, exp: exp,
      sold: out, det: det, dmg: dmg, shr: shr, bal: bal, rate: inn[1] > 0 ? shr / inn[1] : null, perf: inn[1] > 0 ? (service[1] + exp[1] - shr) / inn[1] : null };
  }
  // Runs the stock from the first day with production or stock up to "until". days = every date that has a prod or
  // stock document (any order). Returns {byDay: {day: {product: line}}, bal: {product: [pcs, kg]}}.
  function ledger(days, getDoc, until) {
    var list = days.filter(function (d) { return d <= until; }).sort(), seen = {}, bal = {}, byDay = {};
    list.forEach(function (d) {
      if (seen[d]) return; seen[d] = 1;
      var inn = prodByProduct(getDoc("prod", d)), st = normStock(getDoc("stock", d)), rowOf = {};
      st.forEach(function (r) { rowOf[r.sp] = r; });
      var ps = PRODUCTS.map(function (p) { return p.k; }).filter(function (k) { return (bal[k] && (bal[k][0] || bal[k][1])) || inn[k] || rowOf[k]; });
      byDay[d] = {};
      ps.forEach(function (k) { var x = stockLine(k, bal[k] || [0, 0], inn[k] || [0, 0], rowOf[k] || null); byDay[d][k] = x; bal[k] = x.bal; });
    });
    return { byDay: byDay, bal: bal };
  }

  // ---------------------------------------------------------------- v19: offal yield and packing material
  // Offal yield: the standard kg per piece of each offal product (the plant's yield standard). The admin can change a
  // standard or add a product in the offal_master sheet; each saved line keeps the standard it was judged against.
  // src = the production items whose pieces suggest the number of pieces (Own and Export, not Service).
  // code, product, animal, standard kg per piece, src, active
  // v21: STANDARD v2 = the plant's "Standard Vs Actual" sheet (Dec 2026): standard quantity per animal slaughtered, in
  // KG, L (bile) or ST (shoat tripe, counted). The single source of truth. Every saved line keeps the standard and the
  // version it was judged against, so history is never recomputed. v1 (Dec 2026, per piece) is kept for old records.
  // code, product, animal, standard per animal, src, active, unit, standard version
  var OFFAL_STD = "v2";
  var OFFAL_ROWS = [
    ["BKID", "Beef Kidney", "Special Beef Bull FC", 0.7650958904109588, "SBFC", "Y", "KG", "v2"], ["BHRT", "Beef Heart", "Special Beef Bull FC", 1.360586301369863, "SBFC", "Y", "KG", "v2"],
    ["BTNG", "Beef Tongue", "Special Beef Bull FC", 0.9836931506849316, "SBFC", "Y", "KG", "v2"], ["BLIV", "Beef Liver", "Special Beef Bull FC", 3.2186616438356164, "SBFC", "Y", "KG", "v2"],
    ["BTRM", "Beef Trim Meat", "Special Beef Bull FC", 0.7839424657534246, "SBFC", "Y", "KG", "v2"], ["BTAL", "Beef Tallow", "Special Beef Bull FC", 4.420956164383562, "SBFC", "Y", "KG", "v2"],
    ["BBIL", "Beef Bile", "Special Beef Bull FC", 0.5276520547945205, "SBFC", "Y", "L", "v2"], ["CTRP", "Cattle Tripe", "Special Beef Bull FC", 8.404716438356164, "SBFC", "Y", "KG", "v2"],
    ["SKID", "Shoat Kidney", "Goat", 0.058113621262458476, "LGOT+MUTN", "Y", "KG", "v2"], ["GHRT", "Shoat Heart", "Goat", 0.06125980066445182, "LGOT+MUTN", "Y", "KG", "v2"],
    ["STNG", "Shoat Tongue", "Goat", 0.04626893687707641, "LGOT+MUTN", "Y", "KG", "v2"], ["GLIV", "Shoat Liver", "Goat", 0.1850747508305648, "LGOT+MUTN", "Y", "KG", "v2"],
    ["STRP", "Shoat Tripe", "Goat", 1, "LGOT+MUTN", "Y", "ST", "v2"], ["STAL", "Shoat Tallow", "Goat", 0.05052524916943522, "LGOT+MUTN", "Y", "KG", "v2"],
    ["SBIL", "Shoat Bile", "Goat", 0.0018509966777408638, "LGOT+MUTN", "Y", "L", "v2"], ["STRM", "Shoat Trim Meat", "Goat", 0.012400332225913621, "LGOT+MUTN", "Y", "KG", "v2"],
    ["VKID", "Veal Kidney", "Veal", 0.3384700934579439, "VEAL", "Y", "KG", "v2"], ["VHRT", "Veal Heart", "Veal", 0.49111355140186913, "VEAL", "Y", "KG", "v2"],
    ["VTNG", "Veal Tongue", "Veal", 0.37829018691588784, "VEAL", "Y", "KG", "v2"], ["VLIV", "Veal Liver", "Veal", 1.5131602803738318, "VEAL", "Y", "KG", "v2"],
    ["VTAL", "Veal Tallow", "Veal", 2.840493457943925, "VEAL", "Y", "KG", "v2"], ["VTRM", "Veal Trim Meat", "Veal", 0.45387429906542054, "VEAL", "Y", "KG", "v2"]
  ];
  var OFFAL_V1 = { VTRM: 0.84, VLIV: 0.82, VHRT: 0.8, GLIV: 1.61, GHRT: 1.12 };   // the v1 standards (per piece), for the record
  var UNITS = { KG: "kg", L: "litre", ST: "pcs" };
  // Packing materials (Correction Release 2): every material is its own item and is never added to another one.
  // code, name, category, unit, size / spec, active, standard version
  var PACK_STD = "v2";
  var PACK_ITEM_ROWS = [
    ["STK-L", "Large tailored stockinet", "Stockinet", "pcs", "Beef quarter size", "Y", "v2"],
    ["STK-G", "Goat-size stockinet", "Stockinet", "pcs", "Goat carcass or veal quarter size", "Y", "v2"],
    ["PSH", "Polysheet", "Sheet", "m", "Roll, cut to length", "Y", "v2"]
  ];
  // Packing lines, from the Statement of stockinet and polysheet consumption (Production Head):
  // code, animal, destination, quarters per animal, stockinet per animal, polysheet m per animal, how, src, active,
  // stockinet item, standard version. In v2 the stockinet per animal is counted in its own item (large OR goat-size);
  // v1 counted every stockinet in goat-size pieces (one large = two goat-size), which mixed two materials.
  var PACK_ROWS = [
    ["SBFC-FC", "Special Beef FC", "Fresh Corners", 4, 4, 0, "One large tailored stockinet per quarter", "OWN:SBFC", "Y", "STK-L", "v2"],
    ["VEAL-FC", "Veal", "Fresh Corners", 2, 2, 0, "One goat-size stockinet per quarter", "OWN:VEAL", "Y", "STK-G", "v2"],
    ["BEEF-EXP", "Beef", "Export", 4, 8, 6.8, "Two large tailored stockinets and about 1.7 m polysheet per quarter", "EXP:SBFC", "Y", "STK-L", "v2"],
    ["SHT-LOC", "Shoat", "Local", 0, 1, 0, "One goat-size stockinet per carcass", "OWN:LGOT+MUTN", "Y", "STK-G", "v2"],
    ["SHT-EXP", "Shoat", "Export", 0, 1, 0, "One goat-size stockinet per carcass; large goats may need one more", "EXP:LGOT+MUTN", "Y", "STK-G", "v2"]
  ];
  var PACK_V1_ITEM = { "SBFC-FC": "STK-L", "BEEF-EXP": "STK-L" };     // which stockinet each v1 line used
  var PITEM = {}, PITEMS = [];
  var OFFAL = {}, OFFALS = [], PACK = {}, PACKS = [];
  // Yield status: actual kg against the standard kg. Packing: used against the standard, within +-5% is on standard.
  var GRADES = [[1, "Excellent"], [0.9, "Good"], [0.75, "Fair"], [0, "Poor"]], PACK_TOL = 0.05;
  function setMasters(offal, pack, pitems) {
    if (Array.isArray(pitems) && pitems.length) PACK_ITEM_ROWS = pitems;
    PITEM = {}; PITEMS = PACK_ITEM_ROWS.filter(function (r) { return r && r[0]; }).map(function (r) {
      var o = { i: String(r[0]).trim().toUpperCase(), nm: String(r[1] || r[0]), cat: String(r[2] || ""), u: String(r[3] || "pcs"), spec: String(r[4] || ""), on: String(r[5] || "Y").trim().toUpperCase() !== "N", v: String(r[6] || "v2") };
      PITEM[o.i] = o; return o;
    });
    var num = function (v, d) { var x = Number(v); return isFinite(x) && x >= 0 ? x : d; };
    if (Array.isArray(offal) && offal.length) OFFAL_ROWS = offal;
    if (Array.isArray(pack) && pack.length) PACK_ROWS = pack;
    OFFAL = {}; OFFALS = OFFAL_ROWS.filter(function (r) { return r && r[0]; }).map(function (r) {
      var o = { c: String(r[0]).trim().toUpperCase(), nm: String(r[1] || r[0]), an: String(r[2] || ""), std: num(r[3], 0), src: String(r[4] || ""), on: String(r[5] || "Y").trim().toUpperCase() !== "N",
        u: UNITS[String(r[6] || "").trim().toUpperCase()] ? String(r[6]).trim().toUpperCase() : "KG", v: String(r[7] || "").trim() || "v1" };
      OFFAL[o.c] = o; return o;
    });
    PACK = {}; PACKS = PACK_ROWS.filter(function (r) { return r && r[0]; }).map(function (r) {
      var o = { c: String(r[0]).trim().toUpperCase(), an: String(r[1] || r[0]), dst: String(r[2] || ""), qpa: num(r[3], 0), spa: num(r[4], 0), ppa: num(r[5], 0), how: String(r[6] || ""), src: String(r[7] || ""), on: String(r[8] || "Y").trim().toUpperCase() !== "N" };
      o.v = String(r[10] || "").trim() || "v1";
      o.si = String(r[9] || "").trim().toUpperCase() || PACK_V1_ITEM[o.c] || (/large tailored/i.test(o.how) ? "STK-L" : "STK-G");
      if (o.v === "v1" && o.si === "STK-L") o.spa = o.spa / 2;           // a v1 row counted large stockinets twice (goat-size pieces)
      o.pa = {}; if (o.spa) o.pa[o.si] = o.spa; if (o.ppa) o.pa.PSH = o.ppa;
      o.items = Object.keys(o.pa); if (!o.items.length) o.items = [o.si];
      o.nm = o.an + " · " + o.dst; PACK[o.c] = o; return o;
    });
  }
  setMasters();
  function r2(x) { return rnd(x, 2); }
  // v21 audit: what changed between two saves of a form, line by line: [[line, field, old, new], ...]
  var KEYF = ["lot", "ic", "c", "cu", "ch", "sg", "g", "p", "fm", "lsp"];     // "lot": a delivery (25.0), so two trucks of one species stay apart
  function rowKey(r) { return KEYF.filter(function (f) { return r[f] !== undefined && r[f] !== ""; }).map(function (f) { return r[f]; }).join(" / ") || "line"; }
  function diffRows(a, b) {
    var A = {}, B = {}, out = [], keys = [];
    (a || []).forEach(function (r) { var k = rowKey(r); A[k] = r; if (keys.indexOf(k) < 0) keys.push(k); });
    (b || []).forEach(function (r) { var k = rowKey(r); B[k] = r; if (keys.indexOf(k) < 0) keys.push(k); });
    keys.forEach(function (k) {
      if (!B[k]) return out.push([k, "line", "entered", "removed"]);
      if (!A[k]) return out.push([k, "line", "", "added"]);
      var flat = function (r) { var o = {}; Object.keys(r).forEach(function (f) { var v = r[f]; if (v && typeof v === "object" && !Array.isArray(v)) Object.keys(v).forEach(function (g) { o[f + "." + g] = v[g]; }); else o[f] = v; }); return o; };
      var x = flat(A[k]), y = flat(B[k]), fs = [];      // v22: a packing line's items are compared one by one (it.STK-L ...)
      Object.keys(x).concat(Object.keys(y)).forEach(function (f) { if (KEYF.indexOf(f) < 0 && fs.indexOf(f) < 0) fs.push(f); });
      fs.forEach(function (f) {
        var o = x[f] === undefined ? "" : x[f], v = y[f] === undefined ? "" : y[f];
        if (String(o) !== String(v) && !(Number(o) === Number(v) && o !== "" && v !== "")) out.push([k, f, o, v]);
      });
    });
    return out;
  }
  // v21: known answers that must always hold. Run by the automatic tests (CI) and from Diagnostics on the phone.
  function selfTest() {
    var t = [], eq = function (nm, got, want) { t.push([nm, JSON.stringify(got) === JSON.stringify(want), got, want]); };
    eq("round 1.005 to 2 dp (Excel 1.01)", rnd(1.005, 2), 1.01); eq("round 2.675 to 2 dp", rnd(2.675, 2), 2.68); eq("round -0.25 to 1 dp", rnd(-0.25, 1), -0.3);
    eq("round 0.1+0.2", rnd(0.1 + 0.2, 2), 0.3); eq("round 1234.5649 to 2 dp", rnd(1234.5649, 2), 1234.56); eq("round 0", rnd(0, 2), 0);
    var o = OFFAL.VHRT, ln = offalLine({ c: "VHRT", pcs: 6, kg: 8.5, dmg: 0.5, std: o ? o.std : 1.5131602803738318, u: "KG", sv: "v2" });
    eq("offal standard kg = ROUND(animals x std, 2)", ln.sk, rnd(6 * (o ? o.std : 1.5131602803738318), 2)); eq("offal normal = actual - damage", ln.nor, 8); eq("offal difference", ln.dif, rnd(8.5 - ln.sk, 2));
    eq("offal yield grade", grade(0.9361), "Good"); eq("grade 100%", grade(1), "Excellent"); eq("grade 74.9%", grade(0.749), "Poor");
    var old = offalLine({ c: "VHRT", pcs: 6, kg: 8, std: 0.82 }); eq("history keeps its v1 standard", [old.std, old.sv, old.u], [0.82, "v1", "KG"]);
    var tot = offalTot([ln, offalLine({ c: "SBIL", pcs: 120, kg: 0.3, std: 0.0019, u: "L", sv: "v2" }), offalLine({ c: "VHRT", pcs: 2, kg: 1.5, std: 0.82 })]);
    eq("offal totals are per product only (no combined figure)", [Object.keys(tot).sort().join(), tot.list.length, tot.items.VHRT.kg, tot.items.VHRT.pcs, tot.items.SBIL.u, tot.items.SBIL.kg], ["items,list,n", 2, 10, 8, "L", 0.3]);
    eq("lot number", lotNo("2026-12-11", "CAT"), "L261211-CAT");
    eq("rejection cases: several, each counted, Other typed", rcClean([["Sick / fever", 2], ["Other: foot rot", 1], ["sick / fever", 1]], 4).rc, [["Sick / fever", 3], ["Other: foot rot", 1]]);
    eq("rejection cases must add up", !!rcClean([["Emaciated", 1]], 2).err, true); eq("Pregnant is no longer a case", !!rcClean([["Pregnant", 1]], 1).err, true);
    eq("Other needs text", !!rcClean([["Other", 1]], 1).err, true); eq("old line reads as one case", rcOf({ rj: 2, why: "Pregnant" }), [["Pregnant", 2]]);
    eq("audit diff", diffRows([{ ic: "A", q: 1 }], [{ ic: "A", q: 2 }]), [["A", "q", 1, 2]]);
    var pk = packLine({ c: "BEEF-EXP", n: 3, it: { "STK-L": 25, PSH: 20 }, pa: { "STK-L": 8, PSH: 6.8 }, sv: "v2" });
    eq("packing: one result per item", pk.items.map(function (x) { return [x.i, x.std, x.used, x.vr]; }), [["STK-L", 24, 25, 1], ["PSH", 20.4, 20, -0.4]]);
    var pv1 = packNorm({ c: "SBFC-FC", n: 2, sk: 16, ps: 0, spa: 8 }); eq("packing v1 large stockinet split", [pv1.it, pv1.pa["STK-L"], pv1.quar], [{ "STK-L": 8 }, 4, ""]);
    eq("packing v1 odd large count quarantined", !!packNorm({ c: "SBFC-FC", n: 2, sk: 15 }).quar, true);
    var ptt = packTot([pk, packLine({ c: "VEAL-FC", n: 4, it: { "STK-G": 8 }, pa: { "STK-G": 2 }, sv: "v2" })]);
    eq("audit diff per packing item", diffRows([{ c: "VEAL-FC", n: 2, it: { "STK-G": 4 } }], [{ c: "VEAL-FC", n: 2, it: { "STK-G": 5 } }]), [["VEAL-FC", "it.STK-G", 4, 5]]);
    eq("packing totals are per item only", Object.keys(ptt).sort().concat(Object.keys(ptt.items)), ["items", "list", "quar", "STK-L", "PSH", "STK-G"]);
    eq("audit diff, line removed and added", diffRows([{ ic: "A", q: 1 }], [{ ic: "B", q: 1 }]), [["A", "line", "entered", "removed"], ["B", "line", "", "added"]]);
    return t;
  }
  function grade(y) { if (y === null || y === undefined) return ""; for (var i = 0; i < GRADES.length; i++) if (y >= GRADES[i][0] - 1e-9) return GRADES[i][1]; return "Poor"; }
  // One saved offal line, worked out: standard kg, normal kg, difference, yield and status
  // 38.0 (Tadele): liver damage and rejection are unpredictable, so liver is measured on actual figures only: kg, accepted
  // and rejected kg, acceptance and rejection rates and revenue; no standard, expected yield or grade
  function isLiver(c) { return /LIV$/.test(String(c || "")); }
  function offalLine(r) {
    var o = OFFAL[r.c] || { nm: r.c, an: "" }, std = isLiver(r.c) ? 0 : r.std !== undefined ? r.std : o.std || 0, sk = r2(r.pcs * std), dmg = r.dmg || 0;
    var u = r.u || (r.sv ? o.u : "KG") || "KG", sv = r.sv || "v1";      // lines saved before v21 are kg, standard v1
    var y = sk > 0 ? r.kg / sk : null;
    return { c: r.c, nm: o.nm, an: o.an, pcs: r.pcs, std: std, sk: sk, kg: r.kg, dmg: dmg, nor: r2(r.kg - dmg), dif: isLiver(r.c) ? null : r2(r.kg - sk), y: y, dr: r.kg > 0 ? dmg / r.kg : null, ar: r.kg > 0 ? (r.kg - dmg) / r.kg : null, liv: isLiver(r.c), st: grade(y), rm: r.rm || "", u: u, sv: sv };
  }
  // A saved packing line in the v2 form: {c, n, it: {item: quantity}, pa: {item: standard per animal}, rm, sv}.
  // Lines saved before (v1: sk in goat-size pieces, ps in metres) are split per item; a large-stockinet count that is
  // not even cannot be split and is quarantined (kept, shown for review, not counted).
  function packNorm(r) {
    if (!r) return r;
    if (r.it) return r;
    var o = PACK[r.c] || { si: PACK_V1_ITEM[r.c] || "STK-G" }, si = PACK_V1_ITEM[r.c] || o.si || "STK-G", it = {}, pa = {}, quar = "";
    var spa = r.spa !== undefined ? r.spa : (o.spa || 0) * (si === "STK-L" ? 2 : 1), sk = r.sk || 0;
    if (si === "STK-L") { if (sk % 2) quar = sk + " stockinets (goat-size count) cannot be split into large stockinets"; else { if (sk) it[si] = sk / 2; pa[si] = spa / 2; } }
    else { if (sk) it[si] = sk; pa[si] = spa; }
    var ppa = r.ppa !== undefined ? r.ppa : o.ppa || 0;
    if (r.ps) it.PSH = r.ps; if (ppa) pa.PSH = ppa;
    return { c: r.c, n: r.n || 0, it: it, pa: pa, qpa: r.qpa, rm: r.rm || "", sv: "v1", quar: quar, raw: quar ? { sk: r.sk, ps: r.ps } : undefined };
  }
  function packGrade1(vp) { return vp === null || vp === undefined ? "" : vp > PACK_TOL ? "Over use" : vp < -PACK_TOL ? "Below standard" : "On standard"; }
  // One packing line worked out per item: standard = animals x standard per animal, used, variance, variance %, status
  function packLine(r) {
    r = packNorm(r);
    var o = PACK[r.c] || { nm: r.c, an: r.c, dst: "", pa: {}, items: [], qpa: 0 }, qpa = r.qpa !== undefined ? r.qpa : o.qpa || 0, codes = [];
    Object.keys(r.pa || {}).concat(Object.keys(r.it || {})).forEach(function (i) { if (codes.indexOf(i) < 0) codes.push(i); });
    var items = codes.map(function (i) {
      var m = PITEM[i] || { nm: i, u: "" }, pa = (r.pa || {})[i] !== undefined ? r.pa[i] : (o.pa || {})[i] || 0, std = r2(r.n * pa), used = r2((r.it || {})[i] || 0), vr = r2(used - std), vp = std > 0 ? vr / std : null;
      return { i: i, nm: m.nm, u: m.u, pa: pa, std: std, used: used, vr: vr, vp: vp, st: packGrade1(vp) };
    }).filter(function (x) { return x.pa || x.used; });
    if (r.quar) items = [];                    // held for review: not counted in any item
    return { c: r.c, nm: o.nm, an: o.an, dst: o.dst, n: r.n, q: r.n * qpa, items: items, rm: r.rm || "", sv: r.sv || "v2", quar: r.quar || "", raw: r.raw };
  }
  // Totals of several lines, per packing item only (GROUP BY item). There is no total across items: they are different materials.
  function packTot(lines) {
    var by = {}, quar = 0;
    lines.forEach(function (x) {
      if (x.quar) quar++;
      (x.items || []).forEach(function (y) {
        var t = by[y.i] = by[y.i] || { i: y.i, nm: y.nm, u: y.u, n: 0, std: 0, used: 0, lines: 0 };
        t.n += x.n; t.std += y.std; t.used += y.used; t.lines++;
      });
    });
    Object.keys(by).forEach(function (i) { var t = by[i]; t.std = r2(t.std); t.used = r2(t.used); t.vr = r2(t.used - t.std); t.vp = t.std > 0 ? t.vr / t.std : null; t.st = packGrade1(t.vp); });
    var order = PITEMS.map(function (x) { return x.i; });
    return { items: by, list: Object.keys(by).sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); }).map(function (i) { return by[i]; }), quar: quar };
  }
  // Totals of several lines (any days), PER OFFAL PRODUCT only (GROUP BY product). Every offal item is different
  // (liver, heart, tripe, bile ...), so there is no figure across products: no combined kg, no combined yield.
  function offalTot(lines) {
    var by = {};
    lines.forEach(function (x) {
      var t = by[x.c] = by[x.c] || { c: x.c, nm: x.nm, an: x.an, u: x.u || "KG", pcs: 0, sk: 0, kg: 0, dmg: 0, lines: 0 };
      t.pcs += x.pcs; t.sk += x.sk; t.kg += x.kg; t.dmg += x.dmg; t.lines++;
    });
    var order = OFFALS.map(function (r) { return r.c; });
    var list = Object.keys(by).sort(function (a, b) { var i = order.indexOf(a), j = order.indexOf(b); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j) || (a < b ? -1 : 1); }).map(function (c) {
      var t = by[c]; t.sk = r2(t.sk); t.kg = r2(t.kg); t.dmg = r2(t.dmg); t.nor = r2(t.kg - t.dmg); t.dif = r2(t.kg - t.sk);
      t.y = t.sk > 0 ? t.kg / t.sk : null; t.dr = t.kg > 0 ? t.dmg / t.kg : null; t.st = grade(t.y); return t;
    });
    return { items: by, list: list, n: lines.length };
  }
  // pieces produced that day for a src such as "VEAL", "LGOT+MUTN" or "EXP:SBFC" (Own and Export unless a segment is given)
  function srcPieces(prodRows, src) {
    var sg = src.indexOf(":") > 0 ? src.split(":")[0] : null, ps = src.replace(/^\w+:/, "").split("+"), n = 0;
    (prodRows || []).forEach(function (r) {
      var it = ITEM[r.ic]; if (!it || it.u !== "PCS" || ps.indexOf(it.p) < 0) return;
      if (sg ? it.sg === sg : it.sg !== "SRV") n += r.q;
    });
    return n;
  }
  function offalSug(prodRows) { var o = {}; OFFALS.forEach(function (x) { if (x.src) o[x.c] = srcPieces(prodRows, x.src); }); return o; }
  function packSug(prodRows) { var o = {}; PACKS.forEach(function (x) { if (x.src) o[x.c] = srcPieces(prodRows, x.src); }); return o; }
  function cleanOffal(kind, data, t, admin, allow) {
    var bad = function (m) { return { err: m, warn: [] }; }, d = data && data.d, offal = kind === "offal";
    if (!isISO(d)) return bad("Choose the date.");
    if (!(allow ? allow(kind, d) : inWin(kind, d, t, admin))) return bad("This date is closed. Ask the admin to reopen it.");
    var rows = data.rows, out = [], seen = {}, warn = [];
    if (!Array.isArray(rows) || rows.length > 60) return bad("The data is not valid.");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, c = String(r.c || "").toUpperCase(), m = offal ? OFFAL[c] : PACK[c];
      if (!m) return bad("Line " + (i + 1) + ": unknown " + (offal ? "product." : "packing line."));
      if (seen[c]) return bad(m.nm + " is listed twice."); seen[c] = 1;
      var z = function (v) { return v === "" || v == null ? 0 : v; }, rm = txt(r.rm, 120);
      if (offal) {
        var pcs = int_(z(r.pcs), 0, 100000), kg = num_(z(r.kg), 0, 1e6), dmg = num_(z(r.dmg), 0, 1e6);
        if (pcs === null) return bad(m.nm + ": pieces must be a whole number.");
        var un = UNITS[m.u] || "kg";
        if (kg === null || dmg === null) return bad(m.nm + ": the quantity (" + un + ") must be a number.");
        if (!kg && !dmg) continue;               // pieces alone (filled in from production) are not a weighing
        if (!m.on) return bad(m.nm + " is no longer in use.");
        if (kg && !pcs) return bad(m.nm + ": enter the number of animals.");
        if (dmg > kg) return bad(m.nm + ": damage (" + dmg + " " + un + ") cannot be more than the actual (" + kg + " " + un + ").");
        var x = { c: c, pcs: pcs, kg: r2(kg), dmg: r2(dmg), std: m.std, rm: rm, u: m.u, sv: m.v }, L1 = offalLine(x);
        if (L1.y !== null && L1.y > 2.5) warn.push(m.nm + ": " + n1(kg) + " " + un + " is " + Math.round(L1.y * 100) + "% of the standard " + n1(L1.sk) + " " + un + ". Check the animals and the quantity.");
        else if (L1.y !== null && kg > 0 && L1.y < 0.5) warn.push(m.nm + ": " + n1(kg) + " " + un + " is only " + Math.round(L1.y * 100) + "% of the standard " + n1(L1.sk) + " " + un + ". Check the animals and the quantity.");
        out.push(x);
      } else {
        var an = int_(z(r.n), 0, 100000), it0 = r.it;
        if (!it0 && (r.sk || r.ps)) {                 // an entry from an app that is not updated yet (v1): split it per item
          var nv = packNorm({ c: c, n: an || 0, sk: int_(z(r.sk), 0, 1000000) || 0, ps: num_(z(r.ps), 0, 1e6) || 0 });
          if (nv.quar) return bad(m.nm + ": " + nv.quar + ". Update the app and enter each stockinet type separately.");
          it0 = nv.it;
        }
        if (an === null) return bad(m.nm + ": animals must be a whole number.");
        var it = {}, any = false;
        for (var ic in (it0 || {})) {
          var pm = PITEM[ic]; if (!pm) return bad(m.nm + ": unknown packing item " + ic + ".");
          var qv = pm.u === "pcs" ? int_(z(it0[ic]), 0, 1000000) : num_(z(it0[ic]), 0, 1e6);
          if (qv === null) return bad(m.nm + ": " + pm.nm + (pm.u === "pcs" ? " must be a whole number." : " must be a number of " + pm.u + "."));
          if (qv) { it[ic] = pm.u === "pcs" ? qv : r2(qv); any = true; }
        }
        if (!any) continue;                       // animals alone (filled in from production) are not a count
        if (!m.on) return bad(m.nm + " is no longer in use.");
        if (!an) return bad(m.nm + ": enter the number of animals.");
        var pa = {}; m.items.forEach(function (ic2) { pa[ic2] = m.pa[ic2] || 0; }); Object.keys(it).forEach(function (ic2) { if (pa[ic2] === undefined) pa[ic2] = m.pa[ic2] || 0; });
        var y = { c: c, n: an, it: it, pa: pa, qpa: m.qpa, rm: rm, sv: PACK_STD }, P = packLine(y);
        P.items.forEach(function (q) { if (q.vp !== null && q.vp > 0.25 && !rm) warn.push(m.nm + ": " + q.used + " " + q.u + " " + q.nm.toLowerCase() + " used, " + q.std + " expected (+" + Math.round(q.vp * 100) + "%). Add a remark with the reason."); });
        out.push(y);
      }
    }
    if (!out.length) return bad("Nothing entered yet.");
    return { d: d, rows: out, warn: warn, err: null };
  }

  // ---------------------------------------------------------------- 22.7: prices and financials for the MD briefing
  // The price list the briefing values the output with. Each row: key, name, unit, price (null = no price saved),
  // group (OWN own meat at the transfer price, EXP export, SRV service fee per head, OFF offal and by-products,
  // CST cost), source, date of the source, flag ("" checked, "check" to confirm, "assumption" an estimate, "missing").
  // The admin can change any price in the app (Settings "prices"); a saved price replaces the default.
  var PRICE_SRC = "Week 51 transfer price list (4 to 10 Dec 2026)", PRICE_D = "2026-12-10";
  var PRICE_ROWS = [
    ["OWN|VEAL", "Veal carcass, Fresh Corner", "ETB/kg", 811, "OWN", PRICE_SRC, PRICE_D, ""],
    ["OWN|MUTN", "Mutton carcass, Fresh Corner", "ETB/kg", 1085.15, "OWN", PRICE_SRC, PRICE_D, ""],
    ["OWN|LGOT", "Goat carcass, Fresh Corner", "ETB/kg", 1122, "OWN", PRICE_SRC, PRICE_D, ""],
    ["OWN|SBFC", "Special beef carcass FC", "ETB/kg", 880.31, "OWN", PRICE_SRC, PRICE_D, ""],
    ["OWN|SRIB", "Special ribeye, Kitchen", "ETB/kg", 1298, "OWN", PRICE_SRC, PRICE_D, ""],
    ["OWN|SAGB", "Special aged beef, Kitchen", "ETB/kg", 1298, "OWN", PRICE_SRC, PRICE_D, ""],
    ["OWN|RIBS", "Ribs for slow cooking", "ETB/kg", 528, "OWN", "Week 51: FC beef ribs, deboning price plus 10%", PRICE_D, "check"],
    ["OWN|OSSO", "Ossobuco", "ETB/kg", null, "OWN", "No price saved", "", "missing"],
    ["OWN|GOACAR", "Goat carcass, Fresh Corner", "ETB/kg", null, "OWN", "No price saved", "", "missing"],   // 37.1: the goat carcass item in use
    ["EXP|VEAL", "Veal, export", "ETB/kg", null, "EXP", "No export price saved", "", "missing"],
    ["EXP|MUTN", "Mutton, export", "ETB/kg", null, "EXP", "No export price saved", "", "missing"],
    ["EXP|LGOT", "Goat, export", "ETB/kg", null, "EXP", "No export price saved", "", "missing"],
    ["EXP|SBFC", "Beef, export", "ETB/kg", null, "EXP", "No export price saved", "", "missing"],
    ["SRV|SHG", "Service fee, goat & sheep", "ETB/head", 200, "SRV", "Service fee, before VAT", "2026-11-15", ""],
    ["SRV|CAT", "Service fee, cattle", "ETB/head", 2300, "SRV", "Service fee, before VAT", "2026-11-15", ""],
    ["OFF|BKID", "Beef kidney", "ETB/kg", 241, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|BHRT", "Beef heart", "ETB/kg", 218, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|BTNG", "Beef tongue", "ETB/kg", 174, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|BLIV", "Beef liver", "ETB/kg", 135, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|CTRP", "Cattle tripe", "ETB/kg", 155, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|SKID", "Shoat kidney", "ETB/kg", 116, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|GHRT", "Shoat heart", "ETB/kg", 86, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|STNG", "Shoat tongue", "ETB/kg", 120, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|GLIV", "Shoat liver", "ETB/kg", 75, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|STRP", "Shoat tripe", "ETB/pcs", 65, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|STRM", "Shoat trim meat", "ETB/kg", 71.31, "OFF", "Week 51 damage table", PRICE_D, "check"],
    ["OFF|VKID", "Veal kidney", "ETB/kg", 241, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|VHRT", "Veal heart", "ETB/kg", 218, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|VTNG", "Veal tongue", "ETB/kg", 174, "OFF", PRICE_SRC, PRICE_D, ""],
    ["OFF|VLIV", "Veal liver", "ETB/kg", 135, "OFF", PRICE_SRC, PRICE_D, ""],
    ["CST|CONV", "Processing cost per animal (labour, variable overhead, selling)", "ETB/head", 218.45, "CST", "Week 51 cost summary: 612,106 ETB over 2,802 animals", PRICE_D, "assumption"],
    ["CST|FIX", "Fixed cost (fixed overhead, administration)", "ETB/week", 1444802, "CST", "Week 51 cost summary", PRICE_D, "assumption"],
    ["CST|LSHG", "Livestock cost per own goat or sheep", "ETB/head", null, "CST", "Not saved: needed from Finance", "", "missing"],
    ["CST|LCAT", "Livestock cost per own cattle or calf", "ETB/head", null, "CST", "Not saved: needed from Finance", "", "missing"],
    // 37.1 (Tadele): own livestock purchase cost per kg carcass, per product
    ["OWC|MUTN", "HL sheep, for mutton carcass", "ETB/kg carcass", null, "OWC", "Not saved", "", "missing"],
    ["OWC|GOACAR", "Goat, for goat carcass", "ETB/kg carcass", null, "OWC", "Not saved", "", "missing"],
    ["OWC|LGOT", "Goat, for local goat carcass", "ETB/kg carcass", null, "OWC", "Not saved", "", "missing"],
    ["OWC|SBFC", "Cattle, for beef carcass", "ETB/kg carcass", null, "OWC", "Not saved", "", "missing"],
    ["OWC|SAGB", "Cattle, for aged beef", "ETB/kg carcass", null, "OWC", "Not saved", "", "missing"],
    ["OWC|VEAL", "Calf, for veal carcass", "ETB/kg carcass", null, "OWC", "Not saved", "", "missing"]
  ];
  // The price list with the admin's saved prices on top: saved = { v: { key: price or null }, at, by }.
  function priceList(saved) {
    var v = (saved && saved.v) || {};
    return PRICE_ROWS.map(function (r) {
      var o = { k: r[0], nm: r[1], u: r[2], p: r[3], g: r[4], src: r[5], d: r[6], fl: r[7] };
      if (Object.prototype.hasOwnProperty.call(v, o.k)) {
        var x = v[o.k]; o.p = x === null || x === "" || !isFinite(+x) || +x < 0 ? null : +x;
        o.src = "Saved in the app" + (saved.by ? " by " + saved.by : ""); o.d = String(saved.at || "").slice(0, 10); o.fl = o.p === null ? "missing" : "";
        if (o.p !== null && saved.est && saved.est[o.k]) { o.src = "Estimate: " + saved.est[o.k]; o.fl = "assumption"; }   // 37.1
      }
      return o;
    });
  }
  function priceMap(saved) { var m = {}; priceList(saved).forEach(function (o) { m[o.k] = o; }); return m; }
  // Financials of a period (s from mdSum, days = calendar days in it). Own meat at the transfer price, export at the
  // export price, service at the fee per animal, offal per item (every item its own price, only the ETB are added).
  // Cost: processing per animal, fixed cost per week (spread over the days), livestock per own animal when saved.
  function mdFin(s, PM, days) {
    PM = PM || priceMap(); var P = function (k) { var o = PM[k]; return o && o.p !== null && o.p !== undefined ? o.p : null; };
    var f = { rev: { OWN: 0, EXP: 0, SRV: 0, OFF: 0 }, kg: { OWN: 0, EXP: 0 }, vkg: { OWN: 0, EXP: 0 }, byG: { SHG: 0, CAT: 0 }, byP: {}, perP: {}, lines: [], offI: [], nov: [], days: days || s.n || 1 };
    Object.keys(s.pk || {}).forEach(function (k) {
      var q = s.pk[k], sg = k.split("|")[0], p = k.split("|")[1]; if (!q || (sg !== "OWN" && sg !== "EXP")) return;
      f.kg[sg] += q; var pr = P(k);
      if (pr === null) { f.nov.push(rnd(q, 0).toLocaleString("en-US") + " kg " + ((PM[k] && PM[k].nm) || p)); return; }
      f.rev[sg] += q * pr; f.vkg[sg] += q; if (PGROUP[p]) f.byG[PGROUP[p]] += q * pr; f.byP[p] = (f.byP[p] || 0) + q * pr;
      f.lines.push({ sg: sg, p: p, g: PGROUP[p] || "", kg: q, pr: pr, v: q * pr });   // each product on its own line
    });
    f.srvG = { SHG: 0, CAT: 0 }; f.srvV = { SHG: 0, CAT: 0 }; f.hdG = { SHG: (s.hd || {}).SHG || 0, CAT: (s.hd || {}).CAT || 0 }; f.ownG = { SHG: (s.oh || {}).SHG || 0, CAT: (s.oh || {}).CAT || 0 };
    ["SHG", "CAT"].forEach(function (g) { var pr = P("SRV|" + g), n = (s.sh || {})[g] || 0; if (n && pr === null) f.nov.push(n + " service " + (g === "CAT" ? "cattle" : "goat & sheep")); f.srvG[g] = n; f.srvV[g] = n * (pr || 0); f.rev.SRV += n * (pr || 0); });
    Object.keys(s.of || {}).forEach(function (c) { var q = s.of[c], pr = P("OFF|" + c); if (q > 0 && pr !== null) { f.rev.OFF += q * pr; f.offI.push({ c: c, nm: (OFFAL[c] && OFFAL[c].nm) || (PM["OFF|" + c] && PM["OFF|" + c].nm) || c, q: q, u: (OFFAL[c] && OFFAL[c].u) || "KG", pr: pr, v: q * pr }); } else if (q > 0) f.nov.push(((PM["OFF|" + c] && PM["OFF|" + c].nm) || (OFFAL[c] && OFFAL[c].nm) || c)); });
    f.tot = f.rev.OWN + f.rev.EXP + f.rev.SRV + f.rev.OFF;
    var heads = s.heads || 0, oh = s.oh || { SHG: 0, CAT: 0 };
    f.cost = { conv: heads * (P("CST|CONV") || 0), fix: (P("CST|FIX") || 0) * f.days / 7, live: 0 };
    f.liveMiss = false;
    // 37.1 (Tadele): own livestock at the purchase cost per kg carcass of each product, when any is saved; per head otherwise
    if (PRICE_ROWS.some(function (r) { return r[4] === "OWC" && P(r[0]) !== null; })) {
      f.liveLeft = [];   // products with no purchase cost saved: named under the contribution, not hidden
      f.lines.forEach(function (l) { var c = P("OWC|" + l.p); if (c === null) { if (l.kg) f.liveLeft.push(mdPName(l.p)); } else { l.cst = l.kg * c; f.cost.live += l.cst; } });
      f.liveKg = true;
    } else ["SHG", "CAT"].forEach(function (g) { var pr = P("CST|L" + g); if (!oh[g]) return; if (pr === null) f.liveMiss = true; else f.cost.live += oh[g] * pr; });
    f.cost.tot = f.cost.conv + f.cost.fix + f.cost.live;
    f.margin = f.tot - f.cost.tot; f.mr = f.tot ? f.margin / f.tot : null;
    f.perKgOwn = f.vkg.OWN ? f.rev.OWN / f.vkg.OWN : null;
    f.perOwn = { SHG: oh.SHG ? f.byG.SHG / oh.SHG : null, CAT: oh.CAT ? f.byG.CAT / oh.CAT : null };
    f.perSrv = s.srv ? f.rev.SRV / s.srv : null;
    Object.keys(f.byP).forEach(function (p) { var n = ((s.pp || {})["OWN|" + p] || 0) + ((s.pp || {})["EXP|" + p] || 0); f.perP[p] = n ? f.byP[p] / n : null; });   // per carcass of each product (a calf is not a bull)
    f.offPerHead = heads ? f.rev.OFF / heads : null;
    f.perHead = heads ? f.tot / heads : null;
    f.heads = heads; f.srvN = s.srv || 0; f.ownN = s.own || 0;
    return f;
  }
  // ---------------------------------------------------------------- 22.8: Managing Director briefing (an economist's read)
  // Every figure is kept per species: goat & sheep and cattle are never added together, and neither are the products
  // (mutton, goat meat, veal, special beef, service carcasses) nor the offal items. Planned slaughter = the animals in
  // Livestock Availability (entered the day before); slaughtered = passed ante mortem; rejected = refused at ante mortem.
  var MD_SP = [["SHG", "Goat & sheep"], ["CAT", "Cattle"]];
  var MD_PN = { MUTN: "Mutton (sheep)", LGOT: "Goat meat", VEAL: "Veal (calves)", SBFC: "Special beef (bulls)", SHG: "Service goat & sheep", CAT: "Service cattle" };
  function mdPName(p) { return MD_PN[p] || prodName(p); }
  function mdGrp(k) { var p = String(k).split(/[-|:]/); return PGROUP[k] || PGROUP[p[p.length - 1]] || PGROUP[p[0]] || ""; }
  function mdZ() { return { SHG: 0, CAT: 0 }; }
  function mdCuRow() { return { SHG: { pl: 0, ok: 0, rj: 0, kg: 0, pcs: 0 }, CAT: { pl: 0, ok: 0, rj: 0, kg: 0, pcs: 0 } }; }
  function mdDay(d, getDoc, day) {
    var p = plan(d, getDoc), x = { d: d, hd: mdZ(), oh: mdZ(), sh: mdZ(), pl: { OWN: mdZ(), SRV: mdZ() }, hasPl: false, cu: {}, pk: {}, pp: {}, of: {}, ofl: {}, own: 0, srv: 0, rj: 0, rjg: mdZ(), rjs: { OWN: mdZ(), SRV: mdZ() },
      ins: mdZ(), hl: mdZ(), cc: mdZ(), pmok: mdZ(), hasSl: false, hasPm: false,
      rk: 0, ka: 0, rkg: mdZ(), kag: mdZ(), ak: 0, kg: mdZ(), kgs: { OWN: mdZ(), SRV: mdZ() }, seg: { OWN: 0, EXP: 0, SRV: 0 }, dk: 0, dkg: mdZ(), dkp: {}, st: 0, stg: mdZ(), stp: {}, hasSt: false };
    var cu = function (c) { return x.cu[c] = x.cu[c] || mdCuRow(); };
    // 34.0 (Tadele, Dec 2026): ante mortem is collected as data only and is no part of the reports. The plan is the
    // confirmed plan that Production enters (doc "cp", from Plan & bookings) and the actual is the heads slaughtered that
    // Production enters (doc "sl"). A day without a confirmed plan has no plan; a day without slaughtered heads has none.
    var sl = getDoc("sl", d), cp = getDoc("cp", d) || [];
    x.hasSl = !!sl;
    cp.forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g || !x.pl[it.sg]) return; var q = +r.q || 0; x.hasPl = true; x.pl[it.sg][it.g] += q; if (it.sg === "SRV" && r.cu && r.cu !== "ALL") cu(r.cu)[it.g].pl += q; });
    // slaughtered: Production
    (sl || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g || !x.hd.hasOwnProperty(it.g)) return; var q = +r.q || 0, g = it.g;
      x.hd[g] += q; if (it.sg === "SRV") { x.srv += q; x.sh[g] += q; if (r.cu) cu(r.cu)[g].ok += q; } else { x.own += q; x.oh[g] += q; } });
    // post mortem: carcasses passed and condemned
    (getDoc("pm", d) || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !it.g || !x.hd.hasOwnProperty(it.g)) return; x.hasPm = true; x.pmok[it.g] += +r.q || 0; x.cc[it.g] += +r.cc || 0; });
    x.rcu = {};
    // 37.0 (Tadele): own and export slaughter by product, reserved against produced, in pieces and kg, from the forms
    x.ownP = {};
    [["order", "r"], ["prod", "a"]].forEach(function (dk) { (getDoc(dk[0], d) || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || (it.sg !== "OWN" && it.sg !== "EXP")) return; var q = +r.q || 0; if (!q) return;
      var o = x.ownP[it.p] = x.ownP[it.p] || { p: it.p, g: PGROUP[it.p] || "", rk: 0, rp: 0, ak: 0, ap: 0 }; o[dk[1] + (it.u === "KG" ? "k" : "p")] = r1(o[dk[1] + (it.u === "KG" ? "k" : "p")] + q); }); });
    p.items.forEach(function (it) { if (it.u === "KG" && it.res && it.sg === "SRV" && it.cu && PGROUP[it.p]) { var rq = x.rcu[it.cu + "|" + PGROUP[it.p]] = x.rcu[it.cu + "|" + PGROUP[it.p]] || { cu: it.cu, g: PGROUP[it.p], res: 0, act: 0 }; rq.res = r1(rq.res + it.res); rq.act = r1(rq.act + (it.act || 0)); }   // 36.1
      if (it.u === "KG" && it.res) { x.rk = r1(x.rk + it.res); x.ka = r1(x.ka + (it.act || 0)); if (PGROUP[it.p]) { x.rkg[PGROUP[it.p]] = r1(x.rkg[PGROUP[it.p]] + it.res); x.kag[PGROUP[it.p]] = r1(x.kag[PGROUP[it.p]] + (it.act || 0)); } } var k = it.ak || 0, n = it.ap || 0, g = PGROUP[it.p], K = it.sg + "|" + it.p;
      if (n) x.pp[K] = (x.pp[K] || 0) + n;
      if (it.sg === "SRV" && it.cu && g) { cu(it.cu)[g].kg = r1(cu(it.cu)[g].kg + k); cu(it.cu)[g].pcs += n; }
      if (!k) return; if (g) { x.kg[g] = r1(x.kg[g] + k); x.kgs[it.sg === "SRV" ? "SRV" : "OWN"][g] = r1(x.kgs[it.sg === "SRV" ? "SRV" : "OWN"][g] + k); }
      x.seg[it.sg] = r1((x.seg[it.sg] || 0) + k); x.pk[K] = r1((x.pk[K] || 0) + k); x.ak = r1(x.ak + k); });
    // 35.5 (Tadele): a service customer with carcasses produced but no slaughtered heads entered is counted at one head
    // a carcass piece, per species
    Object.keys(x.cu).forEach(function (c) { ["SHG", "CAT"].forEach(function (g) { var o = x.cu[c][g]; if (o.ok || !o.pcs) return;
      o.ok = o.pcs; x.sh[g] += o.pcs; x.hd[g] += o.pcs; x.srv += o.pcs; x.shPcs = x.shPcs || mdZ(); x.shPcs[g] += o.pcs; }); });
    // offal: each item on its own (net of damage for its value; standard, actual and damage for its yield)
    (getDoc("offal", d) || []).forEach(function (r) { if (!r || !r.c) return; var l = offalLine(r), q = (+r.kg || 0) - (+r.dmg || 0), o = x.ofl[r.c] = x.ofl[r.c] || { pcs: 0, sk: 0, kg: 0, dmg: 0, u: l.u };
      o.pcs += +r.pcs || 0; o.sk = r2(o.sk + l.sk); o.kg = r2(o.kg + (+r.kg || 0)); o.dmg = r2(o.dmg + (+r.dmg || 0)); if (q > 0) x.of[r.c] = r2((x.of[r.c] || 0) + q); });
    // dispatch and stock per product (kg), then per species
    Object.keys(day || {}).forEach(function (k) { var y = day[k], g = PGROUP[k], s = (y.sold && y.sold[1]) || 0, b = (y.bal && y.bal[1]) || 0; x.hasSt = true;
      x.dkp[k] = r1((x.dkp[k] || 0) + s); x.stp[k] = r1(b); x.dk = r1(x.dk + s); x.st = r1(x.st + b); if (g) { x.dkg[g] = r1(x.dkg[g] + s); x.stg[g] = r1(x.stg[g] + b); } });
    return x;
  }
  function mdDays(d1, d2, getDoc, byDay) { return range(d1, d2).map(function (d) { return mdDay(d, getDoc, (byDay || {})[d]); }); }
  function mdSum(list) {
    var s = { n: list.length, op: 0, hd: mdZ(), oh: mdZ(), sh: mdZ(), pl: { OWN: mdZ(), SRV: mdZ() }, plDays: 0, cu: {}, pk: {}, pp: {}, of: {}, ofl: {}, own: 0, srv: 0, rj: 0, rjg: mdZ(), rjs: { OWN: mdZ(), SRV: mdZ() },
      rk: 0, ka: 0, rkg: mdZ(), kag: mdZ(), ak: 0, kg: mdZ(), kgs: { OWN: mdZ(), SRV: mdZ() }, seg: { OWN: 0, EXP: 0, SRV: 0 }, dk: 0, dkg: mdZ(), dkp: {}, st: null, stg: null, stp: null,
      ins: mdZ(), hl: mdZ(), cc: mdZ(), pmok: mdZ(), slDays: 0, pmMiss: 0 };
    list.forEach(function (x) {
      ["SHG", "CAT"].forEach(function (g) { ["ins", "hl", "cc", "pmok"].forEach(function (f) { s[f][g] += ((x[f] || {})[g]) || 0; }); });
      if (x.hasSl) { s.slDays++; if (!x.hasPm && (x.own + x.srv)) s.pmMiss++; }
      ["SHG", "CAT"].forEach(function (g) {
        s.rkg[g] = r1(s.rkg[g] + ((x.rkg || {})[g] || 0)); s.kag[g] = r1(s.kag[g] + ((x.kag || {})[g] || 0));
        s.hd[g] += x.hd[g]; s.oh[g] += (x.oh || {})[g] || 0; s.sh[g] += (x.sh || {})[g] || 0; s.rjg[g] += x.rjg[g]; s.kg[g] = r1(s.kg[g] + x.kg[g]); s.dkg[g] = r1(s.dkg[g] + ((x.dkg || {})[g] || 0));
        ["OWN", "SRV"].forEach(function (sg) { s.pl[sg][g] += ((x.pl || {})[sg] || {})[g] || 0; s.rjs[sg][g] += ((x.rjs || {})[sg] || {})[g] || 0; s.kgs[sg][g] = r1(s.kgs[sg][g] + (((x.kgs || {})[sg] || {})[g] || 0)); });
      });
      ["OWN", "EXP", "SRV"].forEach(function (g) { s.seg[g] = r1(s.seg[g] + (x.seg[g] || 0)); });
      s.ownP = s.ownP || {}; Object.keys(x.ownP || {}).forEach(function (k) { var a = x.ownP[k], o = s.ownP[k] = s.ownP[k] || { p: a.p, g: a.g, rk: 0, rp: 0, ak: 0, ap: 0 }; ["rk", "rp", "ak", "ap"].forEach(function (f) { o[f] = r1(o[f] + a[f]); }); });   // 37.0
      Object.keys(x.pk || {}).forEach(function (k) { s.pk[k] = r1((s.pk[k] || 0) + x.pk[k]); });
      Object.keys(x.pp || {}).forEach(function (k) { s.pp[k] = (s.pp[k] || 0) + x.pp[k]; });
      Object.keys(x.of || {}).forEach(function (k) { s.of[k] = r2((s.of[k] || 0) + x.of[k]); });
      Object.keys(x.ofl || {}).forEach(function (k) { var a = x.ofl[k], o = s.ofl[k] = s.ofl[k] || { pcs: 0, sk: 0, kg: 0, dmg: 0, u: a.u }; o.pcs += a.pcs; o.sk = r2(o.sk + a.sk); o.kg = r2(o.kg + a.kg); o.dmg = r2(o.dmg + a.dmg); });
      Object.keys(x.dkp || {}).forEach(function (k) { s.dkp[k] = r1((s.dkp[k] || 0) + x.dkp[k]); });
      Object.keys(x.cu || {}).forEach(function (c) { var a = x.cu[c], o = s.cu[c] = s.cu[c] || mdCuRow(); ["SHG", "CAT"].forEach(function (g) { ["pl", "ok", "rj", "pcs"].forEach(function (f) { o[g][f] += a[g][f]; }); o[g].kg = r1(o[g].kg + a[g].kg); }); });
      s.rcu = s.rcu || {}; Object.keys(x.rcu || {}).forEach(function (k) { var a = x.rcu[k], o = s.rcu[k] = s.rcu[k] || { cu: a.cu, g: a.g, res: 0, act: 0 }; o.res = r1(o.res + a.res); o.act = r1(o.act + a.act); });
      if (x.shPcs) { s.shPcs = s.shPcs || mdZ(); s.shPcs.SHG += x.shPcs.SHG; s.shPcs.CAT += x.shPcs.CAT; } s.own += x.own; s.srv += x.srv; s.rj += x.rj; s.rk = r1(s.rk + x.rk); s.ka = r1(s.ka + x.ka); s.ak = r1(s.ak + x.ak); s.dk = r1(s.dk + x.dk);
      if (x.hasPl) s.plDays++;
      if (x.ak || x.own + x.srv) s.op++;
      if (x.hasSt) { s.st = x.st; s.stg = { SHG: x.stg.SHG, CAT: x.stg.CAT }; s.stp = x.stp; }
    });
    s.heads = s.own + s.srv;
    s.plan = { SHG: s.pl.OWN.SHG + s.pl.SRV.SHG, CAT: s.pl.OWN.CAT + s.pl.SRV.CAT };
    s.pa = { SHG: s.plan.SHG ? s.hd.SHG / s.plan.SHG : null, CAT: s.plan.CAT ? s.hd.CAT / s.plan.CAT : null };
    s.pao = { SHG: s.pl.OWN.SHG ? s.oh.SHG / s.pl.OWN.SHG : null, CAT: s.pl.OWN.CAT ? s.oh.CAT / s.pl.OWN.CAT : null };   // own and service against their own plan
    s.pas = { SHG: s.pl.SRV.SHG ? s.sh.SHG / s.pl.SRV.SHG : null, CAT: s.pl.SRV.CAT ? s.sh.CAT / s.pl.SRV.CAT : null };
    var insT = s.ins.SHG + s.ins.CAT;            // rejected out of all heads inspected (approved + held + rejected)
    s.rjr = insT ? s.rj / insT : null;
    s.rjrg = { SHG: s.ins.SHG ? s.rjg.SHG / s.ins.SHG : null, CAT: s.ins.CAT ? s.rjg.CAT / s.ins.CAT : null };
    // carcass weight per head, per species and kept apart for own and service animals (different buyers, different animals)
    var cw = function (k, h) { return h && k ? k / h : null; };
    s.cw = { SHG: cw(s.kg.SHG, s.hd.SHG), CAT: cw(s.kg.CAT, s.hd.CAT) };
    s.cwo = { SHG: cw(s.kgs.OWN.SHG, s.oh.SHG), CAT: cw(s.kgs.OWN.CAT, s.oh.CAT) };
    s.cws = { SHG: cw(s.kgs.SRV.SHG, s.sh.SHG), CAT: cw(s.kgs.SRV.CAT, s.sh.CAT) };
    s.att = s.rk ? s.ka / s.rk : null;   // only lines reserved in kg, against what was produced on those lines
    s.sell = s.ak ? s.dk / s.ak : null;
    s.dPerDay = s.op ? s.dk / s.op : null;
    s.cover = s.st !== null && s.dPerDay ? s.st / s.dPerDay : null;
    s.coverg = { SHG: null, CAT: null };
    if (s.stg) ["SHG", "CAT"].forEach(function (g) { var dd = s.op ? s.dkg[g] / s.op : 0; s.coverg[g] = dd ? s.stg[g] / dd : null; });
    s.srvShare = s.heads ? s.srv / s.heads : null;
    s.srvShg = { SHG: s.hd.SHG ? s.sh.SHG / s.hd.SHG : null, CAT: s.hd.CAT ? s.sh.CAT / s.hd.CAT : null };   // per species, never across them
    s.attg = { SHG: s.rkg.SHG ? s.kag.SHG / s.rkg.SHG : null, CAT: s.rkg.CAT ? s.kag.CAT / s.rkg.CAT : null };
    return s;
  }
  // The products of a period, each on its own line with its species: kg and pieces produced, kg dispatched, kg in stock.
  function mdProducts(s) {
    var keys = {};
    Object.keys(s.pk || {}).concat(Object.keys(s.pp || {})).forEach(function (k) { keys[k.split("|")[1]] = 1; });
    Object.keys(s.dkp || {}).concat(Object.keys(s.stp || {})).forEach(function (k) { keys[k] = 1; });
    return Object.keys(keys).filter(function (p) { return PGROUP[p]; }).sort(function (a, b) { return (PGROUP[a] === PGROUP[b] ? 0 : PGROUP[a] === "SHG" ? -1 : 1) || prodOrder(a) - prodOrder(b); }).map(function (p) {
      var kg = 0, pcs = 0; ["OWN", "EXP", "SRV"].forEach(function (sg) { kg += (s.pk || {})[sg + "|" + p] || 0; pcs += (s.pp || {})[sg + "|" + p] || 0; });
      return { p: p, nm: mdPName(p), g: PGROUP[p], kg: r1(kg), exp: r1((s.pk || {})["EXP|" + p] || 0), pcs: pcs, dk: r1((s.dkp || {})[p] || 0), st: s.stp ? r1(s.stp[p] || 0) : null };
    }).filter(function (o) { return o.kg || o.pcs || o.dk || o.st; });
  }
  // Service customers of a period, per species: planned, slaughtered, rejected, kg produced, kg a head. Most animals first.
  function mdCustomers(s) {
    return Object.keys(s.cu || {}).map(function (c) {
      var a = s.cu[c], o = { c: c, nm: cuName(c), heads: a.SHG.ok + a.CAT.ok };
      ["SHG", "CAT"].forEach(function (g) { var z = a[g]; o[g] = { pl: z.pl, ok: z.ok, rj: z.rj, kg: z.kg, pcs: z.pcs, cw: z.ok && z.kg ? z.kg / z.ok : null, pa: z.pl ? z.ok / z.pl : null }; });
      return o;
    }).filter(function (o) { return o.heads || o.SHG.pl || o.CAT.pl || o.SHG.kg || o.CAT.kg; }).sort(function (a, b) { return b.heads - a.heads || (a.nm < b.nm ? -1 : 1); });
  }
  // Offal of a period, item by item (never added together): animals, standard, actual, damage, yield, status.
  function mdOffal(s) {
    var order = OFFALS.map(function (r) { return r.c; });
    return Object.keys(s.ofl || {}).sort(function (a, b) { var i = order.indexOf(a), j = order.indexOf(b); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j); }).map(function (c) {
      var o = s.ofl[c], m = OFFAL[c] || { nm: c, an: "" }, y = o.sk > 0 ? o.kg / o.sk : null, g = m.src ? PGROUP[String(m.src).split(/[+:]/).filter(function (x) { return PGROUP[x]; })[0]] || "" : "";
      var lv = isLiver(c); if (lv) y = null;   // 38.0
      return { c: c, nm: m.nm, an: m.an, g: g, u: o.u || m.u || "KG", pcs: o.pcs, sk: lv ? 0 : o.sk, kg: o.kg, dmg: o.dmg, net: r2(o.kg - o.dmg), y: y, st: grade(y), liv: lv, ar: o.kg > 0 ? (o.kg - o.dmg) / o.kg : null, rr: o.kg > 0 ? o.dmg / o.kg : null };
    });
  }
  // Days grouped per day, per company week (Friday to Thursday, 42.0) or per month, each with its own totals (for the charts).
  function mdBuckets(list, by) {
    var out = [], idx = {}, M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    list.forEach(function (x) {
      var d = x.d, k = by === "d" ? d : by === "w" ? wkFri(d) : d.slice(0, 7);
      if (idx[k] === undefined) { idx[k] = out.length; out.push({ k: k, l: by === "d" ? dDM(d) : by === "w" ? dDM(k) : M[+k.slice(5, 7) - 1] + " " + k.slice(2, 4), days: [] }); }
      out[idx[k]].days.push(x);
    });
    out.forEach(function (b) { b.s = mdSum(b.days); });
    return out;
  }
  // The briefing: cur = this period, base = what it is compared with. avg = true divides the base by its operating days
  // (the daily briefing compares the day with the average day of the 7 days before). Returns the figures per species,
  // the yield figures and short findings in plain words, each with a level: g (good), a (watch), r (act).
  function mdBrief(cur, base, o) {
    o = o || {};
    var f = base && o.avg && base.op ? 1 / base.op : 1, B = function (v) { return v === null || v === undefined ? null : v * f; };
    var pc = function (a, b) { return b ? (a - b) / b : null; };
    var k0 = function (x) { return Math.round(x || 0).toLocaleString("en-US"); }, k1 = function (x) { return rnd(x || 0, 1).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); };
    var pt = function (x) { return x === null || x === undefined ? "-" : Math.round(x * 100) + "%"; };
    var ch = function (c) { return c === null || c === undefined ? "" : (c >= 0 ? "up " : "down ") + Math.abs(Math.round(c * 100)) + "%"; };
    var vs = o.vs || "the period before", F = [];
    var sp = MD_SP.map(function (g) {
      var k = g[0], b = base;
      return { g: k, l: g[1], heads: cur.hd[k], hc: b ? pc(cur.hd[k], B(b.hd[k])) : null, plan: cur.plan[k], pa: cur.pa[k], rj: cur.rjg[k], own: cur.oh[k], srv: cur.sh[k], plO: cur.pl.OWN[k], plS: cur.pl.SRV[k], paO: cur.pao[k], paS: cur.pas[k], rjO: cur.rjs.OWN[k], rjS: cur.rjs.SRV[k],
        ak: cur.kg[k], akc: b ? pc(cur.kg[k], B(b.kg[k])) : null, dk: cur.dkg[k], dkc: b ? pc(cur.dkg[k], B(b.dkg[k])) : null, st: cur.stg ? cur.stg[k] : null, cover: cur.coverg[k] };
    });
    var unit = [], P1 = mdProducts(cur), P0 = base ? mdProducts(base) : [], pw = function (L0, p) { var o = L0.filter(function (z) { return z.p === p; })[0]; return o && o.pcs && o.kg ? o.kg / o.pcs : null; };
    MD_SP.forEach(function (g) { var k = g[0];
      P1.filter(function (o) { return o.g === k && o.pcs && o.kg; }).forEach(function (o) { unit.push({ l: "Carcass weight, " + o.nm.toLowerCase().replace("service ", "service: "), v: o.kg / o.pcs, u: "kg a carcass", b: pw(P0, o.p), d: 1 }); });
    });
    MD_SP.forEach(function (g) { if (cur.attg[g[0]] !== null) unit.push({ l: "Production against reservation, " + g[1].toLowerCase(), v: cur.attg[g[0]], u: "%", b: base ? base.attg[g[0]] : null }); });
    var none = !cur.heads && !cur.ak && !cur.dk;
    if (none) return { sp: sp, unit: unit, find: [{ lv: "a", t: "No slaughter was recorded " + (o.when || "in this period") + "." }], head: "No slaughter was recorded " + (o.when || "in this period") + "." };
    // Key findings, kept short: the Managing Director reads them between meetings. Three that are always there
    // (slaughter against plan, own and service apart; service; value), then the one or two most serious issues.
    var rt = function (a, p) { return p ? a / p : null; };
    var pl = [], worstPa = null;
    sp.forEach(function (x) {
      var bits = [];
      [["own", x.own, x.plO], ["service", x.srv, x.plS]].forEach(function (z) {
        if (!z[1] && !z[2]) return;
        var r = rt(z[1], z[2]); if (r !== null && (worstPa === null || r < worstPa)) worstPa = r;
        bits.push(z[0] + " " + k0(z[1]) + (z[2] ? " of " + k0(z[2]) + " (" + pt(r) + ")" : ", no plan"));
      });
      if (bits.length) pl.push(x.l.toLowerCase() + " " + bits.join(", "));
    });
    if (pl.length) F.push({ lv: worstPa === null ? "a" : worstPa >= 0.95 ? "g" : worstPa >= 0.85 ? "a" : "r", t: "Slaughter against plan: " + pl.join("; ") + "." });
    if (cur.srv) {
      var cs = mdCustomers(cur).filter(function (c) { return c.heads; });
      F.push({ lv: "g", t: "Service: " + k0(cur.sh.SHG) + " goat & sheep and " + k0(cur.sh.CAT) + " cattle for " + cs.length + (cs.length === 1 ? " customer" : " customers") + (cs.length > 1 ? ", largest " + cs[0].nm : "") + "." });
    }
    var fc = o.fc, fb = o.fb;
    if (fc && fc.tot) {
      var cv0 = fb && fb.tot ? pc(fc.tot, B(fb.tot)) : null;
      F.push({ lv: cv0 === null || cv0 >= -0.05 ? "g" : cv0 >= -0.15 ? "a" : "r", t: "Value of output " + k0(fc.tot) + " ETB" + (cv0 !== null ? " (" + ch(cv0) + " against " + vs + ")" : "") + ", contribution " + k0(fc.margin) + " ETB" + (fc.liveMiss ? " before own livestock cost" : "") + "." });
    }
    // issues: only the serious ones, red first, at most two
    var I = [], nm = function (k) { return k === "SHG" ? "goat & sheep" : "cattle"; };
    if (o.cov !== undefined && o.cov !== null && o.cov < 1) I.push({ lv: o.cov < 0.8 ? "r" : "a", t: "Only " + pt(o.cov) + " of the expected forms were sent, so some figures may be incomplete." });
    var dropK = null; sp.forEach(function (x) { if (x.akc !== null && x.akc < -0.05 && (dropK === null || x.akc < dropK.akc)) dropK = x; });
    if (dropK) I.push({ lv: dropK.akc >= -0.15 ? "a" : "r", t: "Meat produced " + ch(dropK.akc) + " for " + dropK.l.toLowerCase() + " against " + vs + "." });
    var rjW = null; MD_SP.forEach(function (g) { var v = cur.rjrg[g[0]]; if (v && v > 0.01 && (rjW === null || v > cur.rjrg[rjW])) rjW = g[0]; });
    if (rjW) I.push({ lv: cur.rjrg[rjW] > 0.03 ? "r" : "a", t: "Ante mortem rejection " + (cur.rjrg[rjW] * 100).toFixed(1) + "% for " + nm(rjW) + " (" + k0(cur.rjg[rjW]) + " animals)." });
    var ccW = null; MD_SP.forEach(function (g) { var c = (cur.cc || {})[g[0]] || 0, h = cur.hd[g[0]]; if (c && h && (ccW === null || c / h > ccW[1])) ccW = [g[0], c / h, c]; });
    if (ccW) I.push({ lv: ccW[1] > 0.03 ? "r" : "a", t: "Post mortem condemned " + k0(ccW[2]) + " " + nm(ccW[0]) + " carcass" + (ccW[2] === 1 ? "" : "es") + " (" + (ccW[1] * 100).toFixed(1) + "% of slaughtered)." });
    if (cur.pmMiss) I.push({ lv: "a", t: "Post mortem not entered for " + cur.pmMiss + " slaughter day" + (cur.pmMiss === 1 ? "" : "s") + "." });
    var ofl = mdOffal(cur), dmg = ofl.filter(function (x) { return x.kg > 0 && x.dmg / x.kg > 0.05; }).sort(function (a, b) { return b.dmg / b.kg - a.dmg / a.kg; });
    if (dmg.length) I.push({ lv: dmg[0].dmg / dmg[0].kg > 0.15 ? "r" : "a", t: "Offal damaged or condemned: " + dmg.slice(0, 3).map(function (x) { return x.nm + " " + pt(x.dmg / x.kg); }).join(", ") + "." });
    var lowO = ofl.filter(function (x) { return x.y !== null && x.y < 0.9; }).sort(function (a, b) { return a.y - b.y; });
    if (lowO.length) I.push({ lv: lowO[0].y < 0.75 ? "r" : "a", t: "Offal below standard: " + lowO.slice(0, 3).map(function (x) { return x.nm + " " + pt(x.y); }).join(", ") + "." });
    var ag = MD_SP.filter(function (g) { return cur.attg[g[0]] !== null; });
    if (ag.length) { var loG = ag.reduce(function (m, g) { return m === null || cur.attg[g[0]] < cur.attg[m[0]] ? g : m; }, null), hiG = ag.reduce(function (m, g) { return m === null || cur.attg[g[0]] > cur.attg[m[0]] ? g : m; }, null);
      if (cur.attg[loG[0]] < 0.95) I.push({ lv: cur.attg[loG[0]] >= 0.85 ? "a" : "r", t: "Only " + pt(cur.attg[loG[0]]) + " of reserved " + nm(loG[0]) + " kg was produced, so orders are at risk." });
      else if (cur.attg[hiG[0]] > 1.1) I.push({ lv: "a", t: pt(cur.attg[hiG[0]]) + " of reserved " + nm(hiG[0]) + " kg was produced, which adds to stock." }); }
    if (cur.stg) { var stW = null; sp.forEach(function (x) { if (x.st && x.cover !== null && x.cover > 1.2 && (stW === null || x.cover > stW.cover)) stW = x; });
      if (stW) I.push({ lv: stW.cover > 2 ? "r" : "a", t: "Stock building up: " + stW.l.toLowerCase() + " " + k0(stW.st) + " kg, " + rnd(stW.cover, 1) + " days of dispatch." }); }
    I.filter(function (x) { return x.lv === "r"; }).concat(I.filter(function (x) { return x.lv === "a"; })).slice(0, 2).forEach(function (x) { F.push(x); });
    var hp = sp.filter(function (x) { return x.heads || x.plan; }).map(function (x) { return k0(x.heads) + " " + x.l.toLowerCase() + (x.plan ? " (" + pt(x.pa) + " of plan)" : ""); });
    var worst = F.filter(function (x) { return x.lv === "r"; })[0] || F.filter(function (x) { return x.lv === "a"; })[0];
    var head = "Slaughtered " + (o.when || "in this period") + ": " + hp.join(" and ") + "." + (worst && worst !== F[0] ? " " + worst.t.split(/\.(?:\s|$)/)[0] + "." : "");
    return { sp: sp, unit: unit, find: F, head: head };
  }
  // ---------------------------------------------------------------- 27.0: material management (MM)
  // Every stock change is a movement. OPEN opening balance, RCV goods received (the accepted quantity), ISS issued to a
  // department, RET returned to store, ADJ adjustment (the quantity carries its sign), WO damaged, expired or written off.
  // Only approved movements change the stock; pending ones wait for an approver and rejected or reversed ones stay as history.
  var MM_TYPES = [["OPEN", "Opening balance", 1], ["RCV", "Goods receipt", 1], ["ISS", "Issue", -1], ["RET", "Return to store", 1], ["ADJ", "Adjustment", 1], ["WO", "Write-off", -1]];
  var MM_TYPE = {}; MM_TYPES.forEach(function (t) { MM_TYPE[t[0]] = { nm: t[1], s: t[2] }; });
  function mmSigned(m) { var t = MM_TYPE[m.ty]; return t ? t.s * (+m.q || 0) : 0; }
  function mmCounts(m) { return m && m.st === "approved"; }
  // The price in force for an item on a day: the newest price line (any supplier) whose effective date is on or before
  // the day. Archived lines are not used; replaced lines stay valid for the days before the newer price.
  function mmPrice(prices, code, d) {
    var best = null;
    (prices || []).forEach(function (p) {
      if (p.c !== code || p.st === "archived" || !p.ef || p.ef > d || !(+p.p > 0)) return;
      if (!best || p.ef > best.ef || (p.ef === best.ef && String(p.at) > String(best.at))) best = p;
    });
    return best;
  }
  // The value of one movement: a receipt at its own unit price when one was entered, everything else at the price list
  // in force on the day. src says which; "missing" means no price, and the value is left out (never estimated).
  function mmValue(m, prices) {
    var q = Math.abs(mmSigned(m));
    if (m.ty === "RCV" && +m.up > 0) return { v: r2(q * m.up), p: +m.up, cur: m.cu || "", src: "receipt" };
    var p = mmPrice(prices, m.c, m.d);
    return p ? { v: r2(q * p.p), p: +p.p, cur: p.cu || "", src: "price list" } : { v: null, p: null, cur: "", src: "missing" };
  }
  function mmDaysIn(d) { var y = +d.slice(0, 4), m = +d.slice(5, 7); return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  // The book for a period d1..d2. items: [{c, nm, cat, u, min, bm (budget a month), sb (standard basis SHG|CAT), sq (standard
  // per head), on}], moves, prices, heads: {SHG, CAT} slaughtered in the period (for the standards). Per item:
  // open + received + returned - issued + adjusted - written off = closing (the same identity for the totals).
  // 27.2: usage standards per basis (packing, hygiene & sanitation). An item can have several lines, each a factor per basis
  // (wrapping and hanging, per vehicle and per day). The target for a period is the sum of factor x basis over the period.
  var MM_BASES = [["DAY", "a day"], ["SHG_PCS", "a goat & sheep carcass"], ["BEEF_PCS", "a beef carcass"], ["VEAL_PCS", "a veal carcass"], ["ALL_PCS", "a carcass (all species)"],
    ["BEEF_T", "a ton of beef carcass"], ["VEH", "an export vehicle"], ["SHG", "a goat & sheep head slaughtered"], ["CAT", "a cattle head slaughtered"]];
  var MM_BASE = {}; MM_BASES.forEach(function (b) { MM_BASE[b[0]] = b[1]; });
  // beef carcass products (cuts such as ribs or osso buco are made from these and are not counted again); veal is kept apart
  function mmBeefCarcass(p) { return PGROUP[p] === "CAT" && p !== "VEAL" && (p === "SBFC" || p === "CAT" || /CAR/.test(p)); }
  // one day of the MD book (mdDay) to [goat & sheep heads, cattle heads, goat & sheep carcasses, beef carcasses, veal carcasses, beef carcass kg]
  function mmDayRow(x) {
    var r = [x.hd.SHG || 0, x.hd.CAT || 0, 0, 0, 0, 0];
    Object.keys(x.pp || {}).forEach(function (k) { var p = k.split("|")[1], n = +x.pp[k] || 0; if (p === "VEAL") r[4] += n; else if (PGROUP[p] === "SHG") r[2] += n; else if (mmBeefCarcass(p)) r[3] += n; });
    Object.keys(x.pk || {}).forEach(function (k) { var p = k.split("|")[1]; if (mmBeefCarcass(p)) r[5] = r1(r[5] + (+x.pk[k] || 0)); });
    return r;
  }
  // totals of each basis over d1..d2 from the server's day rows {date: mmDayRow}; V = export vehicles {date: {n}} (27.2), VEH stays unknown without it.
  function mmDrivers(H, d1, d2, V) {
    var o = { DAY: range(d1, d2).length, SHG: 0, CAT: 0, SHG_PCS: 0, BEEF_PCS: 0, VEAL_PCS: 0, ALL_PCS: 0, BEEF_T: 0 }, kg = 0;
    Object.keys(H || {}).forEach(function (d) { if (d < d1 || d > d2) return; var r = H[d] || [];
      o.SHG += +r[0] || 0; o.CAT += +r[1] || 0; o.SHG_PCS += +r[2] || 0; o.BEEF_PCS += +r[3] || 0; o.VEAL_PCS += +r[4] || 0; kg += +r[5] || 0; });
    o.ALL_PCS = o.SHG_PCS + o.BEEF_PCS + o.VEAL_PCS; o.BEEF_T = r2(kg / 1000);
    if (V) { var vn = 0, vd = 0; Object.keys(V).forEach(function (d) { if (d < d1 || d > d2) return; vn += +(V[d] && V[d].n) || 0; vd++; }); o.VEHD = vd; if (vd) o.VEH = vn; }   // no entry in the period: still unknown
    return o;
  }
  function mmBook(items, moves, prices, d1, d2, heads, stds) {
    var at = {}, rows = (items || []).map(function (it) {
      var o = { c: it.c, nm: it.nm, cat: it.cat || "", u: it.u || "", min: +it.min || 0, on: it.on !== false, open: 0, rcv: 0, ret: 0, iss: 0, adj: 0, wo: 0, close: 0,
        v: { rcv: 0, ret: 0, iss: 0, adj: 0, wo: 0 }, miss: 0, cur: {}, target: null, tsrc: "", varQ: null, pNow: null, pStart: null, pEff: null, vClose: null };
      at[it.c] = o; return o;
    });
    var dept = {}, pend = [], lots = {}, budget = function (it) {
      if (!(+it.bm > 0)) return null; var t = 0; range(d1, d2).forEach(function (d) { t += +it.bm / mmDaysIn(d); }); return r2(t);
    };
    (moves || []).forEach(function (m) {
      var o = at[m.c]; if (!o || !m.d) return;
      if (m.st === "pending") { if (m.d <= d2) pend.push(m); return; }
      if (!mmCounts(m) || m.d > d2) return;
      var s = mmSigned(m);
      if (m.lt) { var lk = m.c + "|" + m.lt, l = lots[lk] = lots[lk] || { c: m.c, nm: o.nm, u: o.u, lt: m.lt, ex: "", q: 0 }; l.q = r2(l.q + s); if (m.ex && (m.ty === "RCV" || m.ty === "OPEN")) l.ex = m.ex; }
      if (m.d < d1) { o.open = r2(o.open + s); return; }
      var k = { OPEN: "adj", RCV: "rcv", ISS: "iss", RET: "ret", ADJ: "adj", WO: "wo" }[m.ty];
      if (m.ty === "OPEN") o.open = r2(o.open + s);       // an opening balance entered inside the period counts as opening
      else o[k] = r2(o[k] + (m.ty === "ADJ" ? s : Math.abs(s)));
      var val = mmValue(m, prices);
      if (val.v === null) o.miss++;
      else if (m.ty !== "OPEN") { o.v[k] = r2(o.v[k] + (m.ty === "ADJ" ? (s < 0 ? -val.v : val.v) : val.v)); if (val.cur) o.cur[val.cur] = 1; }
      if ((m.ty === "ISS" || m.ty === "RET") && m.dp) {
        var dd = dept[m.dp] = dept[m.dp] || {}, x = dd[m.c] = dd[m.c] || { q: 0, v: 0, miss: 0 }, sg = m.ty === "ISS" ? 1 : -1;
        x.q = r2(x.q + sg * Math.abs(s)); if (val.v === null) x.miss++; else x.v = r2(x.v + sg * val.v);
      }
    });
    rows.forEach(function (o) {
      var it = (items || []).filter(function (x) { return x.c === o.c; })[0] || {};
      o.close = r2(o.open + o.rcv + o.ret - o.iss + o.adj - o.wo);
      o.net = r2(o.iss - o.ret);
      var sl = (stds || []).filter(function (x) { return x.c === o.c && x.on !== false && +x.f > 0 && MM_BASE[x.b]; });
      if (sl.length && heads) {
        var tt = 0, parts = [], miss = [];
        sl.forEach(function (x) { var v = heads[x.b]; if (v === undefined || v === null) { miss.push(MM_BASE[x.b]); return; } tt += +x.f * v; parts.push(r2(+x.f * 10000) / 10000 + " " + (x.u || o.u) + " " + MM_BASE[x.b]); });
        if (parts.length) { o.target = r2(tt); o.tsrc = "standard " + parts.join(" + "); }
        if (miss.length) o.tmiss = miss;
      }
      else if (it.sb && +it.sq > 0 && heads && heads[it.sb] !== undefined) { o.target = r2(+it.sq * (+heads[it.sb] || 0)); o.tsrc = "standard " + it.sq + " " + o.u + " a head (" + (it.sb === "CAT" ? "cattle" : "goat & sheep") + ")"; }
      else { var b = budget(it); if (b !== null) { o.target = b; o.tsrc = "budget " + it.bm + " " + o.u + " a month"; } }
      if (o.target !== null) o.varQ = r2(o.net - o.target);
      var pn = mmPrice(prices, o.c, d2), ps = mmPrice(prices, o.c, addDays(d1, -1));
      o.pNow = pn ? +pn.p : null; o.pStart = ps ? +ps.p : null; o.cuNow = pn ? pn.cu || "" : "";
      o.pEff = pn && ps && o.net ? r2(o.net * (pn.p - ps.p)) : null;     // what the price change since the start of the period added to this period's consumption cost
      o.vClose = pn ? r2(o.close * pn.p) : null;
      o.below = o.on && o.min > 0 && o.close < o.min;
    });
    var lotList = Object.keys(lots).map(function (k) { return lots[k]; }).filter(function (l) { return l.q > 0; });
    return { rows: rows, dept: dept, pend: pend, lots: lotList, expiring: lotList.filter(function (l) { return l.ex && l.ex <= addDays(d2, 30); }).sort(function (a, b) { return a.ex < b.ex ? -1 : 1; }) };
  }
  // Totals of a book per currency (values are never added across currencies). Quantities are only added per item.
  function mmTotals(bk) {
    var t = {};
    bk.rows.forEach(function (o) { var cs = Object.keys(o.cur); if (o.cuNow && cs.indexOf(o.cuNow) < 0) cs.push(o.cuNow); var c = cs.length === 1 ? cs[0] : cs.length ? "mixed" : "";
      var x = t[c] = t[c] || { rcv: 0, iss: 0, ret: 0, adj: 0, wo: 0, close: 0, pEff: 0, miss: 0 };
      ["rcv", "iss", "ret", "adj", "wo"].forEach(function (k) { x[k] = r2(x[k] + o.v[k]); }); if (o.vClose !== null) x.close = r2(x.close + o.vClose); if (o.pEff !== null) x.pEff = r2(x.pEff + o.pEff); x.miss += o.miss; });
    return t;
  }

  // ---------------------------------------------------------------- 27.0: carcass stock reconciliation (MD briefing)
  // From the stock ledger (L.ledger byDay), per species, kg: opening stock (the balance carried in on the first day) +
  // produced into stock - dispatched (local, service customers and export) - damaged - shrinkage +/- counted corrections
  // (an opening count entered on the Dispatch form replaces the carried balance) = closing stock.
  function mdStock(byDay, d1, d2) {
    var out = {}, prev = {}, days = Object.keys(byDay || {}).filter(function (d) { return d <= d2; }).sort();
    MD_SP.forEach(function (g) { out[g[0]] = { g: g[0], l: g[1], open: null, inn: 0, sold: 0, dmg: 0, shr: 0, corr: 0, close: 0 }; });
    days.forEach(function (d) {
      var day = byDay[d];
      Object.keys(day).forEach(function (k) {
        var x = day[k], g = PGROUP[k], o = out[g]; if (!o) return;
        var bbf = (x.bbf && x.bbf[1]) || 0, was = prev[k] === undefined ? null : prev[k];
        if (d >= d1) {
          if (o._seen === undefined) o._seen = {};
          if (!o._seen[k]) { o._seen[k] = 1; o.open = r1((o.open || 0) + (was === null ? bbf : was)); if (was !== null && Math.abs(bbf - was) > 0.001) o.corr = r1(o.corr + bbf - was); }
          else if (was !== null && Math.abs(bbf - was) > 0.001) o.corr = r1(o.corr + bbf - was);
          o.inn = r1(o.inn + ((x.inn && x.inn[1]) || 0)); o.sold = r1(o.sold + ((x.sold && x.sold[1]) || 0)); o.dmg = r1(o.dmg + ((x.dmg && x.dmg[1]) || 0)); o.shr = r1(o.shr + (+x.shr || 0));
        }
        prev[k] = (x.bal && x.bal[1]) || 0;
      });
    });
    MD_SP.forEach(function (g) {
      var o = out[g[0]], led = 0;
      Object.keys(prev).forEach(function (k) { if (PGROUP[k] === g[0]) led = r1(led + prev[k]); });
      if (o.open === null) o.open = led;      // no stock line in the period: the stock stayed as it was
      o.close = r1(o.open + o.inn - o.sold - o.dmg - o.shr + o.corr);
      o.ledger = led; o.diff = r1(o.close - led); delete o._seen;
    });
    return out;
  }
  // Carcass produced per species and production type (own local, own export, service), kg, from a period's sum.
  function mdProdTypes(s) {
    var o = {}; MD_SP.forEach(function (g) { o[g[0]] = { OWN: 0, EXP: 0, SRV: 0 }; });
    Object.keys(s.pk || {}).forEach(function (k) { var p = k.split("|"), g = PGROUP[p[1]]; if (o[g] && o[g][p[0]] !== undefined) o[g][p[0]] = r1(o[g][p[0]] + s.pk[k]); });
    return o;
  }

  // ---------------------------------------------------------------- 27.0: service slaughter economics
  // The forecast model is kept by an authorised user (Admin > Service forecast). Nothing is assumed: a figure that is not
  // set stays missing and the line says so. a = { per: "day"|"week"|"month"|"", heads: {SHG, CAT}, cur, fee: {SHG: {p, b: "head"|"kg"},
  // CAT: {...}}, kgh: {SHG, CAT} (expected kg a head, needed for a fee per kg), by: [{nm, g, q (a head), u, p, sh (LUNA's share, 0..1)}] }
  function srvScale(a, d1, d2) {
    var n = range(d1, d2), f = 0;
    if (!a || !a.per) return null;
    n.forEach(function (d) { f += a.per === "day" ? 1 : a.per === "week" ? 1 / 7 : 1 / mmDaysIn(d); });
    return f;
  }
  function srvModel(a, d1, d2, act) {
    a = a || {}; act = act || {};
    var f = srvScale(a, d1, d2), miss = [], lines = [], cur = a.cur || "", nm = function (g) { return g === "CAT" ? "cattle" : "goat & sheep"; };
    if (!a.per) miss.push("the period of the planned heads (a day, a week or a month)");
    if (!cur) miss.push("the currency");
    var fh = {}; MD_SP.forEach(function (g) { var k = g[0], h = a.heads ? +a.heads[k] : NaN; fh[k] = f !== null && h >= 0 ? r1(h * f) : null; if (!(h >= 0)) miss.push("planned " + nm(k) + " heads"); });
    MD_SP.forEach(function (g) {
      var k = g[0], fe = (a.fee || {})[k] || {}, p = +fe.p > 0 ? +fe.p : null, b = fe.b === "kg" ? "kg" : fe.b === "head" ? "head" : "";
      var kgh = +((a.kgh || {})[k]) > 0 ? +a.kgh[k] : null, ah = +((act.heads || {})[k]) || 0, ak = +((act.kg || {})[k]) || 0;
      if (p === null) miss.push("the service fee for " + nm(k));
      if (!b) miss.push("the charging basis for " + nm(k) + " (per head or per kg)");
      if (b === "kg" && kgh === null) miss.push("the expected kg a head for " + nm(k));
      var fq = b === "kg" ? (fh[k] !== null && kgh !== null ? r1(fh[k] * kgh) : null) : fh[k], aq = b === "kg" ? ak : ah;
      lines.push({ kind: "fee", g: k, nm: "Service fee, " + nm(k), basis: b, p: p,
        fq: fq, fv: fq !== null && p !== null ? r2(fq * p) : null, aq: b ? aq : null, av: b && p !== null ? r2(aq * p) : null,
        note: !b || p === null ? "Fee or basis not set" : b === "kg" ? "kg = heads x expected kg a head (forecast); recorded service kg (actual)" : "heads planned (forecast); service heads recorded on the Production form (actual)" });
    });
    (a.by || []).forEach(function (x) {
      var g = x.g === "CAT" ? "CAT" : "SHG", q = +x.q > 0 ? +x.q : null, p = +x.p > 0 ? +x.p : null, sh = x.sh === "" || x.sh === null || x.sh === undefined ? null : +x.sh;
      if (q === null || p === null || sh === null) miss.push("the " + (q === null ? "quantity a head" : p === null ? "price" : "LUNA share") + " for " + (x.nm || "a by-product"));
      var fq = fh[g] !== null && q !== null ? r2(fh[g] * q) : null;
      lines.push({ kind: "by", g: g, nm: (x.nm || "By-product") + ", " + nm(g), basis: x.u || "", p: p, sh: sh, fq: fq, fv: fq !== null && p !== null && sh !== null ? r2(fq * p * sh) : null, aq: null, av: null,
        note: "No by-product sales are recorded in the app, so the actual is not available" });
    });
    var sum = function (kind, f2) { var t = 0, any = false; lines.forEach(function (l) { if (l.kind === kind && l[f2] !== null) { t += l[f2]; any = true; } }); return any ? r2(t) : null; };
    var tot = { feeF: sum("fee", "fv"), feeA: sum("fee", "av"), byF: sum("by", "fv"), byA: null };
    tot.allF = tot.feeF === null && tot.byF === null ? null : r2((tot.feeF || 0) + (tot.byF || 0));
    tot.part = lines.some(function (l) { return l.fv === null; });      // a total that leaves out a missing line is marked partial
    return { cur: cur, per: a.per || "", fh: fh, lines: lines, tot: tot, miss: miss.filter(function (m, i) { return miss.indexOf(m) === i; }), f: f };
  }
  // ---------------------------------------------------------------- 30.0: company weeks, finance costs and Modjo local sales
  // A company week runs Friday to Thursday. Week 1 of year Y starts 7 days before the Friday on or before 1 January of Y,
  // so 2026 has 53 weeks (Week 1 = 19 to 25 Dec 2025, Week 53 = 18 to 24 Dec 2026) and Week 1 of 2027 starts 25 Dec 2026.
  var MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function cwFirst(y) { var j = y + "-01-01", wd = new Date(j + "T00:00:00Z").getUTCDay(); return addDays(j, -((wd + 2) % 7) - 7); }
  function cwOf(d) {
    var y = +d.slice(0, 4) + 1; while (cwFirst(y) > d) y--;
    var f = cwFirst(y), n = Math.floor(diff(d, f) / 7) + 1, s = addDays(f, 7 * (n - 1));
    return { y: y, n: n, s: s, e: addDays(s, 6) };
  }
  function cwDM(d) { return d.slice(8, 10) + " " + MONS[+d.slice(5, 7) - 1]; }
  function cwLabel(s) { var w = cwOf(s); return "Week " + w.n + " (" + cwDM(w.s) + " - " + cwDM(w.e) + " " + w.e.slice(0, 4) + ")"; }
  function cwYearStart(s) { return cwFirst(cwOf(s).y); }
  function cwList(s, k) { var out = []; for (var i = k - 1; i >= 0; i--) out.push(addDays(cwOf(s).s, -7 * i)); return out; }   // the k weeks up to s, oldest first
  var FIN_EL = [["Direct material", "Manufacturing cost"], ["Direct labour", "Manufacturing cost"], ["Manufacturing overhead", "Manufacturing cost"],
    ["Selling & distribution", "Period cost"], ["Administration", "Period cost"], ["Finance cost", "Period cost"], ["Capital expenditure", "Capital expenditure"]];
  var FIN_GROUP = {}; FIN_EL.forEach(function (e) { FIN_GROUP[e[0]] = e[1]; });
  function finGroup(el) { return FIN_GROUP[el] || ""; }
  // The effective amount of each item in each week: the latest row for a week and item counts. rows: [{w, n, a}]
  function finEff(rows) { var o = {}; (rows || []).forEach(function (r) { o[r.w + "|" + r.n] = +r.a || 0; }); return o; }
  // One week (or a set of weeks) of costs, laid out like the Cost Summary: elements, groups, variable and fixed, capex apart.
  function finWeek(eff, items, weeks) {
    var byN = {}, el = {}, vf = {}, it = {}, sum = { mfg: 0, per: 0, op: 0, vr: 0, fx: 0, cx: 0, moV: 0, moF: 0, n: 0 };
    (items || []).forEach(function (i) { byN[i.n] = i; });
    FIN_EL.forEach(function (e) { el[e[0]] = 0; vf[e[0]] = [0, 0]; });
    weeks.forEach(function (w) {
      Object.keys(eff).forEach(function (k) {
        if (k.split("|")[0] !== w) return;
        var n = k.split("|")[1], a = eff[k], i = byN[n]; if (!a) return;
        var e = i ? i.el : "", g = finGroup(e), b = i ? i.b : "";
        if (!g) return;
        el[e] = (el[e] || 0) + a; sum.n++;
        it[n] = (it[n] || 0) + a;
        if (g === "Capital expenditure") { sum.cx += a; return; }
        if (g === "Manufacturing cost") sum.mfg += a; else sum.per += a;
        if (b === "Fixed") { sum.fx += a; vf[e][1] += a; } else { sum.vr += a; vf[e][0] += a; }
        if (e === "Manufacturing overhead") { if (b === "Fixed") sum.moF += a; else sum.moV += a; }
      });
    });
    sum.op = sum.mfg + sum.per;
    Object.keys(sum).forEach(function (k) { sum[k] = rnd(sum[k], 2); });
    Object.keys(el).forEach(function (k) { el[k] = rnd(el[k], 2); vf[k] = [rnd(vf[k][0], 2), rnd(vf[k][1], 2)]; });
    var list = Object.keys(it).map(function (n) { var i = byN[n] || {}; return { n: n, nm: i.nm || ("Item " + n), el: i.el || "", b: i.b || "", a: rnd(it[n], 2) }; }).sort(function (a, b) { return b.a - a.a; });
    return { el: el, vf: vf, sum: sum, items: list };
  }
  // This week, the week before and the company year to date, for the week that starts on s.
  function finReport(rows, items, s) {
    var eff = finEff(rows), w = cwOf(s).s, p = addDays(w, -7), y0 = cwYearStart(w), ytd = [];
    for (var x = y0; x <= w; x = addDays(x, 7)) ytd.push(x);
    var trend = cwList(w, 8).map(function (x) { return [x, finWeek(eff, items, [x]).sum.op]; });
    var entered = function (x) { return Object.keys(eff).some(function (k) { return k.split("|")[0] === x; }); };
    return { w: w, cur: finWeek(eff, items, [w]), prev: finWeek(eff, items, [p]), ytd: finWeek(eff, items, ytd), trend: trend, has: entered(w), hasPrev: entered(p), weeks: ytd.length };
  }
  // Modjo local sales. lines: [{w, c, p, q, pr}]; the latest line for a week, customer and product counts.
  function salesEff(lines) {
    var o = {};
    (lines || []).forEach(function (l) {
      var q = +l.q || 0, pr = l.pr === "" || l.pr === null || l.pr === undefined ? null : +l.pr, k = l.w + "|" + l.c + "|" + l.p;
      if (!q && !pr) { delete o[k]; return; }
      o[k] = { w: l.w, c: l.c, p: l.p, q: q, pr: pr, t: pr === null ? 0 : rnd(q * pr, 4) };
    });
    return o;
  }
  // The price of a product for a customer in a week: the latest price set from that week or earlier. prices: [{c, p, pr, f, on}]
  function salesPrice(prices, c, p, w) {
    var best = null;
    (prices || []).forEach(function (x) { if (x.c === c && x.p === p && x.f <= w && (!best || x.f >= best.f)) best = x; });
    return best;
  }
  // The products a customer buys in a week (a price row that is on), in the order they were first listed.
  function salesProds(prices, c, w) {
    var seen = [];
    (prices || []).forEach(function (x) { if (x.c === c && seen.indexOf(x.p) < 0) seen.push(x.p); });
    return seen.filter(function (p) { var b = salesPrice(prices, c, p, w); return b && b.on; });
  }
  function salesWeek(eff, cust, prod, weeks) {
    var C = {}, P = {}, out = { t: 0, loc: 0, svc: 0, n: 0, q0: [] }, byC = {}, byP = {};
    (cust || []).forEach(function (c) { C[c.id] = c; }); (prod || []).forEach(function (p) { P[p.id] = p; });
    Object.keys(eff).forEach(function (k) {
      var l = eff[k]; if (weeks.indexOf(l.w) < 0) return;
      var c = C[l.c] || { id: l.c, nm: l.c, ty: "local" }, p = P[l.p] || { id: l.p, nm: l.p, u: "" };
      out.n++; out.t += l.t; if (c.ty === "service") out.svc += l.t; else out.loc += l.t;
      if (l.q && l.pr === null) out.q0.push([c.nm, p.nm, l.w]);
      var bc = byC[c.id] = byC[c.id] || { id: c.id, nm: c.nm, ty: c.ty || "local", t: 0, n: 0 }; bc.t += l.t; bc.n++;
      var bp = byP[p.id] = byP[p.id] || { id: p.id, nm: p.nm, u: p.u || "", q: 0, t: 0 }; bp.q += l.q; bp.t += l.t;
    });
    ["t", "loc", "svc"].forEach(function (k) { out[k] = rnd(out[k], 2); });
    out.byC = Object.keys(byC).map(function (k) { byC[k].t = rnd(byC[k].t, 2); return byC[k]; }).sort(function (a, b) { return b.t - a.t; });
    out.byP = Object.keys(byP).map(function (k) { byP[k].t = rnd(byP[k].t, 2); byP[k].q = rnd(byP[k].q, 2); return byP[k]; }).sort(function (a, b) { return b.t - a.t; });
    return out;
  }
  function salesReport(lines, cust, prod, s) {
    var eff = salesEff(lines), w = cwOf(s).s, p = addDays(w, -7), y0 = cwYearStart(w), ytd = [];
    for (var x = y0; x <= w; x = addDays(x, 7)) ytd.push(x);
    var trend = cwList(w, 8).map(function (x) { return [x, salesWeek(eff, cust, prod, [x]).t]; });
    var entered = function (x) { return Object.keys(eff).some(function (k) { return eff[k].w === x; }); };
    return { w: w, cur: salesWeek(eff, cust, prod, [w]), prev: salesWeek(eff, cust, prod, [p]), ytd: salesWeek(eff, cust, prod, ytd), trend: trend, has: entered(w), hasPrev: entered(p), weeks: ytd.length };
  }
  function pctCh(a, b) { return b ? (a - b) / b : null; }
  // The few findings that matter, most important first: [level, text], level "r" (act), "a" (watch), "g" (good), "i" (info)
  function fsInsight(S, F) {
    var out = [], f0 = function (x) { return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }, pc = function (x) { return Math.round(Math.abs(x) * 100) + "%"; };
    if (S) {
      if (!S.has) out.push(["a", "No Modjo sales are entered for this week yet."]);
      else {
        var ch = pctCh(S.cur.t, S.prev.t);
        if (ch !== null) out.push([ch < -0.1 ? "r" : ch > 0.1 ? "g" : "i", "Modjo sales were " + f0(S.cur.t) + " ETB, " + (ch >= 0 ? "up " : "down ") + pc(ch) + " on the week before (" + f0(S.prev.t) + ")."]);
        else out.push(["i", "Modjo sales were " + f0(S.cur.t) + " ETB. The week before has no sales entered to compare."]);
        var top = S.cur.byC[0];
        if (top && S.cur.t) { var sh = top.t / S.cur.t; out.push([sh > 0.6 ? "a" : "i", top.nm + " bought " + pc(sh) + " of the week's sales" + (sh > 0.6 ? ", so the week depends on one customer." : ".")]); }
        if (S.cur.svc) out.push(["i", "Service slaughter brought " + f0(S.cur.svc) + " ETB, " + pc(S.cur.svc / S.cur.t) + " of the week."]);
        if (S.cur.q0.length) out.push(["r", S.cur.q0.length + " sales line" + (S.cur.q0.length > 1 ? "s have" : " has") + " a quantity but no price, so " + (S.cur.q0.length > 1 ? "they count" : "it counts") + " as zero: " + S.cur.q0.slice(0, 3).map(function (x) { return x[1] + " (" + x[0] + ")"; }).join(", ") + "."]);
      }
    }
    if (F) {
      if (!F.has) out.push(["a", "No costs are entered for this week yet."]);
      else {
        var c = F.cur.sum, cp = pctCh(c.op, F.prev.sum.op);
        out.push([cp !== null && cp > 0.15 ? "r" : cp !== null && cp > 0.05 ? "a" : "i", "Operating cost was " + f0(c.op) + " ETB" + (cp !== null ? ", " + (cp >= 0 ? "up " : "down ") + pc(cp) + " on the week before." : ".")]);
        var big = F.cur.items.filter(function (i) { return finGroup(i.el) !== "Capital expenditure"; })[0];
        if (big && c.op) out.push(["i", "The largest cost was " + big.nm + " at " + f0(big.a) + " ETB, " + pc(big.a / c.op) + " of operating cost."]);
        if (c.op) out.push(["i", "Manufacturing cost was " + pc(c.mfg / c.op) + " of operating cost, and " + pc(c.vr / c.op) + " of operating cost is variable."]);
        if (c.cx) out.push(["i", "Capital spending of " + f0(c.cx) + " ETB is kept out of operating cost."]);
      }
    }
    return out;
  }
  // ---------------- 33.0: service slaughter tracker. Production enters each service customer's planned, booked and
  // confirmed heads per species and day, and the hot carcass weight (HCW) of each carcass. Species are never added
  // together: every figure is per species. A carcass taken out stays in the record with an empty weight.
  var SVC_SP = [["GOT", "Goat"], ["SBH", "BH Sheep"], ["SHL", "HL Sheep"], ["CAT", "Cattle"]], SVC_SPN = {};
  SVC_SP.forEach(function (s) { SVC_SPN[s[0]] = s[1]; });
  var SVC_KG = { GOT: [2, 60], SBH: [2, 60], SHL: [2, 60], CAT: [30, 700] };   // a weight outside this is a typing error
  function svcSp(sp) { return SVC_SPN[sp] || sp || ""; }
  function svcKgOk(sp, kg) { var r = SVC_KG[sp]; return !!r && typeof kg === "number" && isFinite(kg) && kg >= r[0] && kg <= r[1]; }
  // bookings: the latest saved row for a day, customer and species counts
  function svcBookEff(rows) {
    var o = {};
    (rows || []).forEach(function (r) { var k = r.d + "|" + r.cu + "|" + r.sp; if (!o[k] || String(r.at) >= String(o[k].at)) o[k] = r; });
    return o;
  }
  // carcasses: the latest saved row for a day, customer, species and carcass number counts; an empty weight is a removed carcass
  function svcHcwEff(rows, keepRemoved) {
    var o = {};
    (rows || []).forEach(function (r) { var k = r.d + "|" + r.cu + "|" + r.sp + "|" + r.no; if (!o[k] || String(r.at) >= String(o[k].at)) o[k] = r; });
    return Object.keys(o).map(function (k) { return o[k]; }).filter(function (r) { return keepRemoved || typeof r.kg === "number"; })
      .sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.cu < b.cu ? -1 : a.cu > b.cu ? 1 : a.sp < b.sp ? -1 : a.sp > b.sp ? 1 : a.no - b.no; });
  }
  // the running figures of one batch (one day, customer and species), in carcass order: total so far and average so far
  function svcRun(list) {
    var t = 0;
    return (list || []).map(function (x, i) {
      t += x.kg;
      return { no: x.no, kg: x.kg, n: i + 1, tot: r2(t), avg: r2(t / (i + 1)) };
    });
  }
  function svcStats(kgs) {
    var n0 = kgs.length, t = 0, mn = null, mx = null;
    kgs.forEach(function (k) { t += k; if (mn === null || k < mn) mn = k; if (mx === null || k > mx) mx = k; });
    return { n: n0, tot: r2(t), avg: n0 ? r2(t / n0) : null, min: mn, max: mx };
  }
  // The report for the days from f to t (and the same number of days before, to compare). Per customer and species:
  // planned, booked, confirmed, carcasses weighed, total, average, lightest and heaviest; per species the same for all
  // customers; per batch the carcasses with their running figures.
  function svcReport(book, hcw, f, t) {
    var days = diff(t, f) + 1, pf = addDays(f, -days), pt = addDays(f, -1), bk = svcBookEff(book), all = svcHcwEff(hcw);
    var inR = function (d, a, b) { return d >= a && d <= b; };
    var cur = all.filter(function (r) { return inR(r.d, f, t); }), prv = all.filter(function (r) { return inR(r.d, pf, pt); });
    var lines = {}, line = function (cu, sp) { var k = cu + "|" + sp; return lines[k] = lines[k] || { cu: cu, nm: cu === "OWN" ? "Own & export (LUNA)" : cuName(cu), sp: sp, spn: svcSp(sp), pl: null, bk: null, cf: null, kgs: [] }; };
    var add = function (o, f2, v) { if (v === null || v === undefined || v === "") return; o[f2] = (o[f2] || 0) + Number(v); };
    Object.keys(bk).forEach(function (k) { var b = bk[k]; if (!inR(b.d, f, t)) return; var x = line(b.cu, b.sp); add(x, "pl", b.pl); add(x, "bk", b.bk); add(x, "cf", b.cf); });
    cur.forEach(function (r) { line(r.cu, r.sp).kgs.push(r.kg); });
    var spo = {}; SVC_SP.forEach(function (s, i) { spo[s[0]] = i; });
    var rows = Object.keys(lines).map(function (k) { var x = lines[k], s = svcStats(x.kgs); delete x.kgs; for (var q in s) x[q] = s[q]; return x; })
      .sort(function (a, b) { return (spo[a.sp] - spo[b.sp]) || (b.n - a.n) || (a.nm < b.nm ? -1 : 1); });
    var sp = {};
    SVC_SP.forEach(function (s) {
      var c = svcStats(cur.filter(function (r) { return r.sp === s[0]; }).map(function (r) { return r.kg; })), p = svcStats(prv.filter(function (r) { return r.sp === s[0]; }).map(function (r) { return r.kg; }));
      var cf = 0, hasCf = false; rows.forEach(function (x) { if (x.sp === s[0] && x.cf !== null) { cf += x.cf; hasCf = true; } });
      sp[s[0]] = { sp: s[0], nm: s[1], cur: c, prev: p, cf: hasCf ? cf : null };
    });
    var bat = {};
    cur.forEach(function (r) { var k = r.d + "|" + r.cu + "|" + r.sp; (bat[k] = bat[k] || { d: r.d, cu: r.cu, nm: cuName(r.cu), sp: r.sp, spn: svcSp(r.sp), list: [] }).list.push(r); });
    var batches = Object.keys(bat).sort().map(function (k) { var b = bat[k]; b.run = svcRun(b.list); delete b.list; return b; });
    var R = { f: f, t: t, days: days, pf: pf, pt: pt, rows: rows, sp: sp, batches: batches, n: cur.length };
    R.ins = svcInsight(R);
    return R;
  }
  // What this means: a few plain findings, the important first. "r" red, "a" amber, "g" good, "i" information.
  function svcInsight(R) {
    var out = [], f0 = function (x) { return Math.round(x).toLocaleString("en-US"); }, k2 = function (x) { return rnd(x, 1).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); };
    R.rows.forEach(function (x) {
      if (x.cf !== null && x.n > x.cf) out.push(["r", x.nm + ", " + x.spn + ": " + f0(x.n) + " carcasses weighed against " + f0(x.cf) + " confirmed."]);
    });
    R.rows.forEach(function (x) {
      if (x.cf && !x.n) out.push(["a", x.nm + ", " + x.spn + ": " + f0(x.cf) + " confirmed, but no carcass weight is entered."]);
      else if (x.cf && x.n < x.cf) out.push(["a", x.nm + ", " + x.spn + ": " + f0(x.n) + " of " + f0(x.cf) + " confirmed carcasses weighed."]);
    });
    var odd = 0;
    R.batches.forEach(function (b) { var a = b.run.length ? b.run[b.run.length - 1].avg : 0; if (b.run.length >= 5) b.run.forEach(function (c) { if (Math.abs(c.kg - a) > a * 0.4) odd++; }); });
    if (odd) out.push(["a", odd + " carcass" + (odd > 1 ? "es are" : " is") + " more than 40% away from the average of the same customer and species. Check them for typing errors."]);
    SVC_SP.forEach(function (s) {
      var x = R.sp[s[0]]; if (!x.cur.n) return;
      var ch = x.prev.n && x.prev.avg ? (x.cur.avg - x.prev.avg) / x.prev.avg : null;
      out.push(["i", s[1] + ": " + f0(x.cur.n) + " carcasses weighed, " + k2(x.cur.avg) + " kg on average" + (ch === null ? "." : ", " + (Math.abs(ch) < 0.005 ? "the same as" : Math.round(Math.abs(ch) * 100) + "% " + (ch > 0 ? "heavier than" : "lighter than")) + " the period before (" + k2(x.prev.avg) + " kg).")]);
      var cs = R.rows.filter(function (r) { return r.sp === s[0] && r.n >= 10; });
      if (cs.length >= 2) {
        var lo = cs.slice().sort(function (a, b) { return a.avg - b.avg; })[0], hi = cs.slice().sort(function (a, b) { return b.avg - a.avg; })[0];
        out.push(["i", s[1] + ": " + hi.nm + " has the heaviest carcasses at " + k2(hi.avg) + " kg, " + lo.nm + " the lightest at " + k2(lo.avg) + " kg."]);
      }
    });
    if (!R.n) out.push(["i", "No carcass weights are entered for this period."]);
    return out;
  }
  // ---------------- 34.0: service performance. By-products are LUNA's (offal, hides, heads, tripe, dog food ...): their
  // sales come from Modjo local sales, entered weekly, so they are given per company week, never split to days or customers.
  var BYP_RX = /tripe|kidney|kideny|tongue|tounge|liver|heart|hoove|intestine|pancrea|dog|pizel|penis|omasum|hide|head|lung/i;
  function isByp(prod) { return !!prod && BYP_RX.test(prod.nm || "") && !/carcass/i.test(prod.nm || ""); }
  // by-product sales of the company weeks that touch d1..d2: [{w, t, items: [{p, nm, u, q, t}], has}] (has: any sales entered that week)
  function bypWeeks(lines, prod, d1, d2) {
    var P = {}; (prod || []).forEach(function (x) { P[x.id] = x; });
    var eff = salesEff(lines || []), out = [], w = cwOf(d1).s;
    for (; w <= d2; w = addDays(w, 7)) {
      var it = {}, t = 0, has = false;
      Object.keys(eff).forEach(function (k) { var e = eff[k]; if (e.w !== w) return; has = true; var pp = P[e.p]; if (!isByp(pp)) return;
        var o = it[e.p] = it[e.p] || { p: e.p, nm: pp.nm, u: pp.u || "kg", q: 0, t: 0 }; o.q = rnd(o.q + e.q, 3); o.t = rnd(o.t + e.t, 2); t = rnd(t + e.t, 2); });
      out.push({ w: w, t: t, has: has, items: Object.keys(it).map(function (k) { return it[k]; }).sort(function (a, b) { return b.t - a.t; }) });
    }
    return out;
  }
  // service fee revenue at the saved fees per head: {SHG, CAT, t} (null where the fee is not saved)
  // 35.0 (Tadele): the economics of service slaughter against a daily minimum volume. cfg (kept in Settings, never in
  // the code): min = heads a day per species, byp = by-product revenue per head, fee = fee per head when the price list
  // has none, src = where the rates come from. days = the days in the period. Each species stays on its own.
  // 42.1 (Tadele, Jan 1): where no service reservation is entered, the service plan is the daily target
  // (1,000 goat & sheep and 45 cattle a day, in the service settings) times the days of the period
  function svcTarget(s, cfg, days) {
    var mn = (cfg || {}).min || {}; s.tgt = { SHG: false, CAT: false }; s.tgtAny = false;
    ["SHG", "CAT"].forEach(function (g) {
      if (s.pl.SRV[g] > 0 || !(+mn[g] > 0)) return;
      s.pl.SRV[g] = +mn[g] * (days || 1); s.pas[g] = s.sh[g] / s.pl.SRV[g]; s.tgt[g] = true; s.tgtAny = true;
    });
    return s;
  }
  function svcEcon(sh, days, PM, cfg, dates) {
    cfg = cfg || {}; var mn = cfg.min || {}, bp = cfg.byp || {}, fe = cfg.fee || {}, out = { sp: {}, ok: false, src: cfg.src || "" };
    ["SHG", "CAT"].forEach(function (g) {
      var f = PM && PM["SRV|" + g], fee = f && f.p !== null && f.p !== undefined && f.p !== "" ? +f.p : fe[g] !== undefined && fe[g] !== "" ? +fe[g] : null;
      var by = bp[g] !== undefined && bp[g] !== "" ? +bp[g] : null, m = mn[g] ? +mn[g] * (days || 1) : null, h = +sh[g] || 0;
      var per = fee === null && by === null ? null : (fee || 0) + (by || 0);
      out.sp[g] = { h: h, min: m, pct: m ? h / m : null, fee: fee, byp: by, per: per, feeV: fee === null ? null : h * fee, bypV: by === null ? null : h * by,
        tot: per === null ? null : h * per, atMin: per === null || m === null ? null : m * per, gap: per === null || m === null ? null : (m - h) * per, ratio: fee && by !== null ? by / fee : null };
      if (m !== null && per !== null) out.ok = true;
    });
    var T = function (k) { var a = out.sp.SHG[k], b = out.sp.CAT[k]; return a === null && b === null ? null : (a || 0) + (b || 0); };
    out.tot = T("tot"); out.atMin = T("atMin"); out.gap = T("gap"); out.feeV = T("feeV"); out.bypV = T("bypV");
    // 35.0 (Tadele): the daily admin & overhead and manufacturing costs, for the period's days; performance = revenue - cost
    var cs = cfg.cost || {}, num = function (v) { return v === undefined || v === null || v === "" || isNaN(+v) ? null : +v; }, ad = num(cs.adm), mf = num(cs.mfg);
    out.adm = ad === null ? null : rnd(ad * (days || 1), 2); out.mfg = mf === null ? null : rnd(mf * (days || 1), 2);
    out.cost = out.adm === null && out.mfg === null ? null : rnd((out.adm || 0) + (out.mfg || 0), 2);
    // 36.6 (Tadele): a day's actual processing and overhead cost, when given, replaces the standard for that day; the
    // split into admin & overhead and manufacturing is then not shown
    var cd = cfg.costDay || {};
    if (dates && dates.some(function (d) { return num(cd[d]) !== null; })) {
      var per0 = (ad || 0) + (mf || 0); out.cost = rnd(dates.reduce(function (a, d) { return a + (num(cd[d]) !== null ? num(cd[d]) : per0); }, 0), 2); out.adm = null; out.mfg = null; out.actual = true;
    }
    out.perf = out.tot === null || out.cost === null ? null : rnd(out.tot - out.cost, 2);
    return out;
  }
  // 35.0: what the service performance means, in one or two short sentences
  function svcEconText(E, when) {
    var t = [], nm = { SHG: "goat & sheep", CAT: "cattle" }, f0 = function (v) { return Math.round(v).toLocaleString("en-US"); };
    var on = ["SHG", "CAT"].filter(function (g) { return E.sp[g].min; });
    if (!on.length) return t;
    t.push(on.map(function (g, i) { var x = E.sp[g]; return (i ? nm[g] : nm[g].charAt(0).toUpperCase() + nm[g].slice(1)) + " " + Math.round(x.pct * 100) + "% of the " + f0(x.min) + " target (" + f0(x.h) + ")"; }).join(", ") + ".");
    if (E.gap !== null && Math.round(E.gap)) t.push(E.gap > 0 ? "The shortfall cost about " + f0(E.gap) + " ETB in fees and by-products." : "Volume above target added about " + f0(-E.gap) + " ETB.");
    // 35.5: say when service heads were counted from carcass pieces because no slaughtered heads were entered
    // species are never added together
    if (E.pcs && (E.pcs.SHG || E.pcs.CAT)) t.push("Service heads counted from carcass pieces (" + ["SHG", "CAT"].filter(function (g) { return E.pcs[g]; }).map(function (g) { return f0(E.pcs[g]) + " " + nm[g]; }).join(", ") + "), as no slaughtered heads were entered.");
    return t;
  }
  // 37.0 (Tadele): own and export slaughter for the Managing Director, product by product (never added across
  // species): reserved against produced in pieces and kg, and the value at the saved prices
  function mdOwn(s, PM) {
    PM = PM || {};
    var rows = Object.keys(s.ownP || {}).map(function (k) { var o = s.ownP[k], pr = PM["OWN|" + k] || PM["EXP|" + k], pv = pr && pr.p !== null && pr.p !== undefined && pr.p !== "" ? +pr.p : null;
      var cq = PM["OWC|" + k], cv = cq && cq.p !== null && cq.p !== undefined && cq.p !== "" ? +cq.p : null;   // 37.1: purchase cost per kg carcass
      var val = pv === null ? null : rnd(o.ak * pv, 2), cst = cv === null ? null : rnd(o.ak * cv, 2);
      return { p: k, nm: mdPName(k), g: o.g, rk: o.rk, rp: o.rp, ak: o.ak, ap: o.ap, att: o.rk ? o.ak / o.rk : o.rp ? o.ap / o.rp : null, pr: pv, val: val, cpk: cv, cst: cst,
        net: val === null || cst === null ? null : rnd(val - cst, 2), mpk: pv === null || cv === null ? null : rnd(pv - cv, 2) }; })
      .filter(function (r) { return r.rk || r.rp || r.ak || r.ap; }).sort(function (a, b) { return (a.g === b.g ? 0 : a.g === "SHG" ? -1 : 1) || b.ak - a.ak; });
    var t = { rk: 0, ak: 0, val: 0, priced: true, valC: 0, cst: 0, net: 0, akC: 0, left: [] };
    rows.forEach(function (r) { t.rk = r1(t.rk + r.rk); t.ak = r1(t.ak + r.ak); if (r.val === null) { if (r.ak) t.priced = false; } else t.val = rnd(t.val + r.val, 2);
      // 37.1: the net margin counts a product only when it has both a selling price and a purchase cost
      if (r.net !== null) { t.valC = rnd(t.valC + r.val, 2); t.cst = rnd(t.cst + r.cst, 2); t.net = rnd(t.net + r.net, 2); t.akC = r1(t.akC + r.ak); } else if (r.ak) t.left.push({ nm: r.nm, why: r.val === null ? "no selling price" : "no purchase cost", kg: r.ak, val: r.val }); });
    return { rows: rows, t: t, heads: { SHG: (s.oh || {}).SHG || 0, CAT: (s.oh || {}).CAT || 0 } };
  }
  // 37.1 (Tadele): the plant's daily result: service revenue (fees and by-products) plus the own net margin (own meat at
  // the transfer prices less the livestock purchase cost per kg carcass), less admin & overhead and manufacturing costs
  function mdNet(O, EC) {
    var srv = EC && EC.ok ? EC.tot : null, own = O && O.t.akC ? O.t : null;
    if (srv === null && !own) return null;
    var cost = EC && EC.ok ? EC.cost : null, mar = own ? own.net : 0;
    return { srv: srv, ownRev: own ? own.valC : null, ownCst: own ? own.cst : null, ownMar: own ? own.net : null, rev: (srv || 0) + (own ? own.valC : 0),
      contr: (srv || 0) + mar, cost: cost, net: cost === null ? null : rnd((srv || 0) + mar - cost, 2), left: O ? O.t.left : [] };
  }
  // 38.0 (Tadele): reservation fulfilment: what was reserved and not produced (unfulfilled), and what was produced above
  // the reservation, per service customer and species in heads, and per own product in kg. Never added across species.
  function mdFulfil(cs, O) {
    var f0 = function (v) { return Math.round(v).toLocaleString("en-US"); }, sw = { SHG: "shoat", CAT: "cattle" }, out = { short: [], over: [] };
    (cs || []).forEach(function (c) { ["SHG", "CAT"].forEach(function (g) { var pl = c[g].pl || 0, ok = c[g].ok || 0; if (!pl) return;
      if (ok < pl) out.short.push(c.nm + " " + f0(pl - ok) + " " + sw[g]); else if (ok > pl) out.over.push(c.nm + " " + f0(ok - pl) + " " + sw[g]); }); });
    ((O && O.rows) || []).forEach(function (r) { if (!r.rk) return; var d = r1(r.ak - r.rk); if (d < 0) out.short.push(r.nm + " " + f0(-d) + " kg"); else if (d > 0) out.over.push(r.nm + " " + f0(d) + " kg"); });
    out.text = [out.short.length ? "Unfulfilled reservations: " + out.short.join(", ") + "." : "", out.over.length ? "Above the reservation: " + out.over.join(", ") + "." : ""].filter(String).join(" ");
    return out;
  }
  // 39.0 (Tadele): the weekly production entry. One total per company week (Friday to Thursday), per animal, for Own
  // and for each service customer: the plan (reservation) and the actual, in heads and kg. Own meat is valued at the
  // transfer price less the purchase cost of the product kept for that animal; service at the fee and by-product rates
  // per head; the week's processing and overhead cost is seven days of the daily cost. Never added across species.
  var WK_AN = [["GOAT", "Goat", "SHG", "GOACAR"], ["SHEEP", "Sheep", "SHG", "MUTN"], ["CATTLE", "Cattle", "CAT", "SBFC"], ["CALF", "Calf", "CAT", "VEAL"]];
  var WK_KPH = { GOAT: [4, 40], SHEEP: [4, 40], CATTLE: [60, 450], CALF: [15, 300] };
  function wkFri(d) { return addDays(d, -((new Date(d + "T00:00:00Z").getUTCDay() + 2) % 7)); }
  function cleanWk(data, t) {
    var bad = function (m) { return { err: m, warn: [] }; }, d = data && data.d;
    if (!isISO(d) || wkFri(d) !== d) return bad("Choose the week. It starts on a Friday.");
    if (d > t) return bad("This week has not started yet.");
    var rows = data.rows;
    if (!Array.isArray(rows) || rows.length > 300) return bad("The data is not valid.");
    var AN = {}, out = [], seen = {}, warn = [];
    WK_AN.forEach(function (a) { AN[a[0]] = a; });
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {}, a = AN[String(r.ic || "").replace(/^WK-/, "").toUpperCase()];
      if (!a) return bad("Line " + (i + 1) + ": unknown animal.");
      var cu = txt(r.cu).toUpperCase();
      if (cu !== "OWN" && !CU[cu]) return bad(a[1] + ": choose the service customer.");
      var who = a[1] + ", " + (cu === "OWN" ? "Own" : cuName(cu));
      var ph = qty(r.ph, "PCS"), pk = qty(r.pk, "KG"), ah = qty(r.ah, "PCS"), ak = qty(r.ak, "KG");
      if (ph === null || ah === null) return bad(who + ": heads must be whole numbers.");
      if (pk === null || ak === null) return bad(who + ": kg must be a number.");
      if (!ph && !pk && !ah && !ak) continue;
      var k = a[0] + "|" + cu;
      if (seen[k]) return bad(who + ": entered twice.");
      seen[k] = 1;
      if (ah && !ak) warn.push(who + ": " + ah + " heads slaughtered but no kg.");
      if (ak && !ah) warn.push(who + ": " + ak + " kg but no heads.");
      if (ah && ak) { var kph = ak / ah, lim = WK_KPH[a[0]]; if (kph < lim[0] || kph > lim[1]) warn.push(who + ": " + r1(kph) + " kg per head. Check the kg."); }
      out.push({ ic: "WK-" + a[0], cu: cu, ph: ph, pk: r1(pk), ah: ah, ak: r1(ak) });
    }
    if (!out.length) return bad("Nothing entered yet.");
    return { d: d, rows: out, warn: warn };
  }
  function wkCalc(doc, PM, cfg) {
    PM = PM || {};
    var d = doc.d, AN = {}, num = function (v) { return v === null || v === undefined || v === "" || isNaN(+v) ? null : +v; };
    var z = function () { return { ph: 0, pk: 0, ah: 0, ak: 0 }; };
    var secs = WK_AN.map(function (a) { var s = { a: a[0], nm: a[1], g: a[2], p: a[3], rows: [] }; AN[a[0]] = s; return s; });
    var sp = { SHG: { own: z(), srv: z() }, CAT: { own: z(), srv: z() } }, sh = { SHG: 0, CAT: 0 }, own = { val: 0, cst: 0, net: 0, kg: 0, left: [] }, srvRows = [];
    (doc.rows || []).forEach(function (r) {
      var s = AN[String(r.ic || "").replace(/^WK-/, "")]; if (!s) return;
      var o = { cu: r.cu, nm: r.cu === "OWN" ? "Own" : cuName(r.cu), g: s.g, an: s.nm, ph: +r.ph || 0, pk: +r.pk || 0, ah: +r.ah || 0, ak: +r.ak || 0 };
      o.va = o.ah - o.ph; o.vk = r1(o.ak - o.pk); o.att = o.ph ? o.ah / o.ph : o.pk ? o.ak / o.pk : null;
      var t = sp[s.g][r.cu === "OWN" ? "own" : "srv"];
      ["ph", "pk", "ah", "ak"].forEach(function (f) { t[f] = r1(t[f] + o[f]); });
      if (r.cu === "OWN") {
        var pv = num((PM["OWN|" + s.p] || PM["EXP|" + s.p] || {}).p), cv = num((PM["OWC|" + s.p] || {}).p);
        o.pr = pv; o.cpk = cv; o.val = pv === null ? null : rnd(o.ak * pv, 2); o.cst = cv === null ? null : rnd(o.ak * cv, 2);
        o.net = o.val === null || o.cst === null ? null : rnd(o.val - o.cst, 2);
        if (o.net !== null) { own.val = rnd(own.val + o.val, 2); own.cst = rnd(own.cst + o.cst, 2); own.net = rnd(own.net + o.net, 2); own.kg = r1(own.kg + o.ak); }
        else if (o.ak) own.left.push({ nm: s.nm, why: pv === null ? "no selling price" : "no purchase cost", kg: o.ak });
      } else { sh[s.g] += o.ah; srvRows.push(o); }
      s.rows.push(o);
    });
    secs.forEach(function (s) { s.rows.sort(function (a, b) { return a.cu === "OWN" ? -1 : b.cu === "OWN" ? 1 : b.ah - a.ah; }); });
    var E = svcEcon(sh, 7, PM, cfg || {}, range(d, addDays(d, 6)));
    var cus = {};
    srvRows.forEach(function (o) {
      var per = E.sp[o.g].per; o.rev = per === null ? null : rnd(o.ah * per, 2);
      var c = cus[o.cu] || (cus[o.cu] = { cu: o.cu, nm: o.nm, ph: { SHG: 0, CAT: 0 }, ah: { SHG: 0, CAT: 0 }, ak: 0, rev: 0, priced: true });
      c.ph[o.g] += o.ph; c.ah[o.g] += o.ah; c.ak = r1(c.ak + o.ak); if (o.rev === null) c.priced = false; else c.rev = rnd(c.rev + o.rev, 2);
    });
    var cl = Object.keys(cus).map(function (k) { return cus[k]; }).sort(function (a, b) { return b.rev - a.rev || (b.ah.SHG + b.ah.CAT) - (a.ah.SHG + a.ah.CAT); });
    cl.forEach(function (c, i) { c.rank = i + 1; });
    var srv = E.tot, hasOwn = sp.SHG.own.ak || sp.CAT.own.ak;
    return { d: d, d2: addDays(d, 6), secs: secs.filter(function (s) { return s.rows.length; }), sp: sp, sh: sh, E: E, own: own, hasOwn: !!hasOwn, cus: cl, srv: srv,
      rev: rnd((srv || 0) + own.val, 2), contr: rnd((srv || 0) + own.net, 2), cost: E.cost, net: E.cost === null ? null : rnd((srv || 0) + own.net - E.cost, 2) };
  }
  function mdTop(s, PM) {
    var tn = function (kg) { var t = kg / 1000; return (t >= 10 ? Math.round(t).toLocaleString("en-US") : (Math.round(t * 10) / 10).toFixed(1).replace(/\.0$/, "")) + " ton"; };
    var O = mdOwn(s, PM), own = "", srv = "";
    if (O.t.rk || O.t.ak) own = "Own: " + (O.t.rk ? "reserved " + tn(O.t.rk) + ", produced " + tn(O.t.ak) + " (" + Math.round(O.t.ak / O.t.rk * 100) + "%)" : "produced " + tn(O.t.ak) + ", no reservation entered") + ".";
    var sk = (s.seg || {}).SRV || 0, pl = s.pl && s.pl.SRV, hd = s.sh || {}, sw = { SHG: "shoat", CAT: "cattle" }, f0 = function (v) { return Math.round(v).toLocaleString("en-US"); };
    var gs = ["SHG", "CAT"].filter(function (g) { return (pl && pl[g]) || hd[g]; });
    if (gs.length || sk) srv = "Service: " + gs.map(function (g) { return f0(hd[g] || 0) + " " + sw[g] + (pl && pl[g] ? " of " + f0(pl[g]) + " planned (" + Math.round((hd[g] || 0) / pl[g] * 100) + "%)" : ""); }).join(" and ") + (sk ? (gs.length ? ", " : "") + tn(sk) + " produced" : "") + ".";
    return { own: own, srv: srv, t: [own, srv].filter(String).join(" ") };
  }
  // 36.1 (Tadele): the top line in tons: reserved (the plan) against carcass kg produced, and the customer furthest below
  // its reservation when that is half a ton or more
  function tonHead(s) {
    if (!s) return "";
    // 36.7 (Tadele): without reservations, the top line gives the confirmed plan in heads against the service heads, per
    // species (never added together), and the tons produced
    if (!s.rk) {
      var pl = s.pl && s.pl.SRV, hd = s.sh || {}, sw = { SHG: "shoat", CAT: "cattle" }, f0 = function (v) { return Math.round(v).toLocaleString("en-US"); };
      var gs = ["SHG", "CAT"].filter(function (g) { return pl && pl[g]; }); if (!gs.length) return "";
      return "Plan " + gs.map(function (g) { return f0(pl[g]) + " " + sw[g]; }).join(" and ") + ", actual " + gs.map(function (g) { return f0(hd[g] || 0) + " " + sw[g] + " (" + Math.round((hd[g] || 0) / pl[g] * 100) + "%)"; }).join(" and ") +
        (s.ak ? ", " + Math.round(s.ak / 1000).toLocaleString("en-US") + " ton produced" : "") + ".";
    }
    var tn = function (kg) { return Math.round(kg / 1000).toLocaleString("en-US") + " ton"; }, nm = { SHG: "shoat", CAT: "cattle" };
    var tc = function (t) { return String(t).toLowerCase().replace(/(^|[\s(&-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); };
    var t = "Plan " + tn(s.rk) + ", actual " + tn(s.ak) + " (" + Math.round(s.ak / s.rk * 100) + "%).";
    var lo = null; Object.keys(s.rcu || {}).forEach(function (k) { var o = s.rcu[k], gap = o.res - o.act; if (gap >= 500 && (!lo || gap > lo.gap)) lo = { cu: o.cu, g: o.g, gap: gap }; });
    if (lo) t += " " + tc(cuName(lo.cu)) + " " + nm[lo.g] + " " + (Math.round(lo.gap / 100) / 10).toFixed(1).replace(/\.0$/, "") + " ton below the reservation.";
    return t;
  }
  // 35.2 (Tadele): the next plan, from the heads approved at ante mortem for the next day (own and service, each species
  // apart). Ante mortem is used only here, as the briefing's last part, never in the report figures.
  // 38.0 (Tadele): one operational day. The plan of a day is the reservation of that same day: own and export carcass
  // pieces (one carcass is one head; cuts such as aged beef or ribeye are not heads), and service pieces per customer and
  // species. Ante mortem is a compliance record only, and no part of the plan.
  var CARC = { VEAL: 1, MUTN: 1, LGOT: 1, GOACAR: 1, SBFC: 1, BHMUTC: 1, SPEGOA: 1 };
  function planFromOrder(rows) {
    var by = {};
    (rows || []).forEach(function (r) { var it = ITEM[r.ic], q = +r.q || 0; if (!it || it.st !== "RS" || it.u !== "PCS" || !q) return;
      var g = PGROUP[it.p] || it.g; if (g !== "SHG" && g !== "CAT") return;
      var srv = it.sg === "SRV"; if (!srv && !CARC[it.p]) return; if (srv && !r.cu) return;
      var ic = "AM-" + (srv ? "SRV" : "OWN") + "-" + g, k = ic + "|" + (srv ? r.cu : "");
      (by[k] = by[k] || { ic: ic, ch: "", cu: srv ? r.cu : "", q: 0 }).q += q; });
    return Object.keys(by).map(function (k) { return by[k]; });
  }
  function nextPlan(d, getDoc) {
    var o = { d: d, has: false, OWN: { SHG: 0, CAT: 0 }, SRV: { SHG: 0, CAT: 0 } };
    planFromOrder(getDoc("order", d)).forEach(function (r) { var it = ITEM[r.ic]; if (!it || !o[it.sg] || !(it.g in o[it.sg])) return; o.has = true; o[it.sg][it.g] += +r.q || 0; });   // 38.0
    // 36.0 (Tadele): the service reservations of that day, kg per customer and species
    o.res = []; var rk = {};
    (getDoc("order", d) || []).forEach(function (r) { var it = ITEM[r.ic]; if (!it || it.sg !== "SRV" || it.u !== "KG" || !r.cu || !+r.q) return; var g = PGROUP[it.p] || it.g; if (g !== "SHG" && g !== "CAT") return;
      var k = r.cu + "|" + g; if (!rk[k]) { rk[k] = { cu: r.cu, nm: cuName(r.cu), g: g, kg: 0 }; o.res.push(rk[k]); } rk[k].kg += +r.q; });
    return o;
  }
  function nextPlanText(N) {
    var f0 = function (v) { return Math.round(v).toLocaleString("en-US"); }, nm = { SHG: "goat & sheep", CAT: "cattle" }, sw = { SHG: "shoat", CAT: "cattle" };
    var tc = function (t) { return String(t).toLowerCase().replace(/(^|[\s(&-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); };
    var tn = function (kg) { var t = Math.round(kg / 100) / 10; return (t % 1 ? t.toFixed(1) : String(t)) + " ton"; };
    var resT = (N.res || []).reduce(function (a, r) { return a + r.kg; }, 0);
    var res = (N.res || []).length ? " Plan " + tn(resT) + ", reserved: " + N.res.map(function (r) { return tc(r.nm) + " " + tn(r.kg) + " " + sw[r.g]; }).join(", ") + "." : "";
    if (!N.has) return res ? res.slice(1) : "No reservation entered yet for this day.";
    // 36.0 (Tadele): the service heads in brackets, as he writes it; 38.0: from the reservation of that day
    return "Reserved " + ["SHG", "CAT"].filter(function (g) { return N.OWN[g] + N.SRV[g]; }).map(function (g) { var t = N.OWN[g] + N.SRV[g]; return f0(t) + " " + nm[g] + " (" + f0(N.SRV[g]) + " service)"; }).join(" and ") + "." + res;
  }
  function svcFees(sh, PM) {
    var o = { t: 0, any: false }; ["SHG", "CAT"].forEach(function (g) { var f = PM && PM["SRV|" + g], p = f && f.p !== null && f.p !== undefined ? +f.p : null; o[g] = p === null ? null : rnd((+sh[g] || 0) * p, 2); if (o[g] !== null) { o.t = rnd(o.t + o[g], 2); o.any = true; } });
    return o;
  }
  return {
    cwFirst: cwFirst, cwOf: cwOf, cwLabel: cwLabel, cwYearStart: cwYearStart, cwList: cwList, cwDM: cwDM, FIN_EL: FIN_EL, finGroup: finGroup, finEff: finEff, finWeek: finWeek, finReport: finReport,
    salesEff: salesEff, salesPrice: salesPrice, salesProds: salesProds, salesWeek: salesWeek, salesReport: salesReport, fsInsight: fsInsight, pctCh: pctCh,
    BYP_RX: BYP_RX, isByp: isByp, bypWeeks: bypWeeks, svcFees: svcFees, isLiver: isLiver, planFromOrder: planFromOrder, CARC: CARC, nextPlan: nextPlan, nextPlanText: nextPlanText, WK_AN: WK_AN, wkFri: wkFri, cleanWk: cleanWk, wkCalc: wkCalc, svcEcon: svcEcon, svcTarget: svcTarget, svcEconText: svcEconText, tonHead: tonHead, mdOwn: mdOwn, mdTop: mdTop, mdNet: mdNet, mdFulfil: mdFulfil,
    SVC_SP: SVC_SP, SVC_KG: SVC_KG, svcSp: svcSp, svcKgOk: svcKgOk, svcBookEff: svcBookEff, svcHcwEff: svcHcwEff, svcRun: svcRun, svcStats: svcStats, svcReport: svcReport, svcInsight: svcInsight,
    MM_TYPES: MM_TYPES, MM_TYPE: MM_TYPE, mmSigned: mmSigned, mmPrice: mmPrice, mmValue: mmValue, mmBook: mmBook, MM_BASES: MM_BASES, MM_BASE: MM_BASE, mmDayRow: mmDayRow, mmDrivers: mmDrivers, mmTotals: mmTotals, mmDaysIn: mmDaysIn, mdStock: mdStock, mdProdTypes: mdProdTypes, srvScale: srvScale, srvModel: srvModel,
    OFFAL_ROWS: function () { return OFFAL_ROWS; }, PACK_ROWS: function () { return PACK_ROWS; }, OFFAL: function () { return OFFAL; }, OFFALS: function () { return OFFALS; }, PACK: function () { return PACK; }, PACKS: function () { return PACKS; },
    GRADES: GRADES, PACK_TOL: PACK_TOL, PACK_STD: PACK_STD, PACK_ITEM_ROWS: function () { return PACK_ITEM_ROWS; }, PITEM: function () { return PITEM; }, PITEMS: function () { return PITEMS; }, packNorm: packNorm, OFFAL_STD: OFFAL_STD, rnd: rnd, r2: r2, diffRows: diffRows, selfTest: selfTest, OFFAL_V1: OFFAL_V1, UNITS: UNITS, setMasters: setMasters, setItems: setItems, lotNo: lotNo, lots: lots, offalLine: offalLine, packLine: packLine, offalTot: offalTot, packTot: packTot, offalSug: offalSug, packSug: packSug, grade: grade, packGrade: packGrade1, r2: r2,
    ITEMS: ITEMS, ITEM: ITEM, ITEM_ROWS: ITEM_ROWS, CUSTOMER_ROWS: CUSTOMER_ROWS, CUSTOMERS: CUSTOMERS, STAGES: STAGES, SEGMENTS: SEGMENTS, CHANNELS: CHANNELS,
    STAGE: STAGE, KINDS: KINDS, YIELD: YIELD, PGROUP: PGROUP, REASONS: REASONS, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, rcvKey: rcvKey, rcvLotNo: rcvLotNo, rcvSeq: rcvSeq, cleanRcv: cleanRcv, rcvLots: rcvLots, recon: recon, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, PM_REASONS: PM_REASONS, ORGANS: ORGANS, gk: gk, gkName: gkName, approvedBy: approvedBy, heldBy: heldBy, slHeads: slHeads, cleanHeads: cleanHeads, MN_PRODUCTS: MN_PRODUCTS, MN_SPECIES: MN_SPECIES, mnProd: mnProd, mnoteClean: mnoteClean, mnoteCalc: mnoteCalc, mnoteText: mnoteText, mnFromMsgs: mnFromMsgs, rcText: rcText, rcOf: rcOf, GROUPS: GROUPS, PRODUCTS: PRODUCTS, PROD: PROD, LOCAL: LOCAL, EXPORT: EXPORT, QUALITY: QUALITY,
    items: items, segs: segs, cuName: cuName, chName: chName, sgName: sgName, sgShort: sgShort, grpName: grpName, label: label, remarks: remarks, key: key, isNew: isNew,
    isISO: isISO, inWin: inWin, addDays: addDays, diff: diff, dShort: dShort, dLong: dLong, dDM: dDM, range: range, win: win, defaultDate: defaultDate,
    n: n, n1: n1, nu: nu, r1: r1, txt: txt, clean: clean, heads: heads, available: available, availableCu: availableCu, byCu: byCu, amPassed: amPassed, plan: plan, hasAny: hasAny, lineName: lineName, alerts: alerts, mdGrp: mdGrp, mdDay: mdDay, mdDays: mdDays, mdSum: mdSum, mdBuckets: mdBuckets, mdBrief: mdBrief, MD_SP: MD_SP, mdPName: mdPName, mdProducts: mdProducts, mdCustomers: mdCustomers, mdOffal: mdOffal, PRICE_ROWS: function () { return PRICE_ROWS; }, priceList: priceList, priceMap: priceMap, mdFin: mdFin,
    LIVER_SP: LIVER_SP, LIVER_REASONS: LIVER_REASONS, livName: livName, livGroup: livGroup, cleanLiv: cleanLiv, livPerf: livPerf, rmMerge: rmMerge, rmOf: rmOf, rmName: rmName,
    outKeys: outKeys, outLabel: outLabel, prodName: prodName, prodUnit: prodUnit, cleanStock: cleanStock, normStock: normStock, pair: pair, units: units, add2: add2, prodByProduct: prodByProduct, useOf: useOf, stockLine: stockLine, ledger: ledger
  };
})();

// ============================================================================================================
// SERVER (Google Apps Script, inside your Google Sheet). It stores every entry in this spreadsheet:
//   Users    who may log in, their PIN and their forms (edit here: add people, change PINs, switch someone off)
//   Data     one line per form and date (the live entry; do not edit by hand)
//   History  every earlier version of an entry, kept when someone saves a correction
//   daily_entry      the numbers in the LUNA Daily Numbers layout: one row = one number (date, item, channel, customer)
//   daily_summary    change the yellow date: the day's figures roll up from daily_entry
//   item_master, customer_master, lookups, dq_checks   the master data and the checks of the data model
//   stock_entry      Dispatch & Stock as readable lines
//   offal_entry      Offal Yield lines: pieces, standard kg, actual kg, damage, difference, yield and status (formulas)
//   pack_entry       Packing Material lines: animals, stockinet and polysheet, standard against used (formulas)
//   offal_master     the offal products and their standard kg per piece (the admin may change a standard or add a product)
//   pack_master      stockinet and polysheet per animal, per animal type and destination (v22: which stockinet item)
//   pack_item_master the packing materials, each its own item: large stockinet, goat-size stockinet, polysheet (v22)
//   pack_entry_v1    the old packing sheet (one row per line, stockinets added together), kept read-only after the v22 migration
//   Log      who saved, corrected or erased what, and when
//   Settings the cut-off date and the dates the admin reopened
// ============================================================================================================
var VERSION = "42.1";
var TZ = "Africa/Addis_Ababa";
var HEAD = {
  NoticeAck: ["At", "User ID", "Name", "Notice"],
  // 41.0: the Support & Assistance Center (do not edit by hand: every change is a line in SupMsgs)
  SupTickets: ["Ref", "Type", "Created at", "User ID", "Name", "Role", "Module", "Category", "Priority", "Subject", "Status", "Assigned to", "Escalated", "Updated at", "Resolved at", "Rating", "Rating note", "Device", "Last by", "User seen", "Staff seen"],
  SupMsgs: ["Id", "Ref", "At", "User ID", "Name", "Kind", "Text", "File", "Mime"],
  SupAnn: ["Id", "At", "By", "Kind", "Title", "Text", "From", "Until", "Active", "Pinned"],
  SupKb: ["Id", "Category", "Title", "Steps", "Tags", "Active", "Updated at", "Updated by"],
  Users: ["Username", "Name", "Role", "PIN", "Forms", "Excel", "Admin", "Active", "Email"],
  Data: ["Form", "Date", "Data (do not edit)", "Saved by", "Saved at"],
  History: ["Form", "Date", "Data", "Saved by", "Saved at", "Replaced at"],
  daily_entry: ["entry_date", "item_code", "channel_code", "customer_code", "qty", "remarks", "entered_by", "created_at", "updated_at"],
  stock_entry: ["entry_date", "product", "line", "pcs", "kg", "entered_by", "updated_at"],
  offal_entry: ["entry_date", "code", "product", "animal", "pcs", "std_kg_per_pc", "std_kg", "actual_kg", "damage_kg", "normal_kg", "difference_kg", "yield", "status", "remarks", "entered_by", "updated_at", "unit", "standard_version"],
  pack_entry: ["entry_date", "code", "animal", "destination", "animals", "item_code", "item", "unit", "std_per_animal", "std_qty", "used_qty", "difference", "diff_pct", "status", "remarks", "entered_by", "updated_at", "standard_version"],
  pack_item_master: ["code", "name", "category", "unit", "size_spec", "active", "standard_version"],
  offal_master: ["code", "product", "animal", "std_kg_per_pc", "pieces_from_production", "active", "unit", "standard_version"],
  pack_master: ["code", "animal", "destination", "quarters_per_animal", "stockinet_per_animal", "polysheet_m_per_animal", "how_it_is_packed", "animals_from_production", "active", "stockinet_item", "standard_version"],
  item_master: ["item_code", "stage_code", "segment_code", "item_name", "uom", "channel_required", "customer_required", "sort_order", "active", "species_group"],
  customer_master: ["customer_code", "customer_name", "phone", "active", "contact_person", "email", "address", "notes", "region", "aliases", "merged_into"],
  Requests: ["Id", "At", "By", "Type", "Code", "Change (do not edit)", "Reason", "Status", "Decided by", "Decided at", "Note"],
  lookups: ["stage_code", "stage_name", "segment_code", "segment_name", "channel_code", "channel_name", "uom", "yes_no"],
  Log: ["At", "By", "Action", "Form", "Date", "Note"],
  Settings: ["Key", "Value"],
  Push: ["Username", "Channel key (do not share)"],
  Messages: ["Id", "At", "From", "To", "Kind", "Text", "File", "Mime", "Topic", "Reply to", "Heard by", "Done by", "Seconds"],
  Reminders: ["At", "User", "Name", "Forms", "Message", "Result", "Kind"],
  Audit: ["At", "By", "Form", "Date", "Line", "Field", "Old", "New", "Reason"],
  MgmtNotes: ["Date", "By", "At", "Note (do not edit)", "Text"],
  Actions: ["Id", "Created at", "Created by", "Date", "Problem", "Responsible (username)", "Responsible", "Corrective action", "Target date", "Status", "Resolution", "Updated at", "Updated by", "Source"],
  // 27.0: material management (do not edit by hand: the app keeps the history and the audit)
  mm_items: ["code", "name", "category", "unit", "minimum", "reorder_qty", "budget_per_month", "standard_basis", "standard_per_head", "lot_tracked", "expiry_tracked", "department", "active", "notes", "created_at", "created_by", "updated_at", "updated_by"],
  mm_prices: ["id", "item_code", "supplier", "currency", "unit", "price", "effective_date", "entered_by", "entered_at", "status", "note"],
  mm_std: ["id", "item_code", "basis", "factor", "unit", "note", "active", "updated_at", "updated_by"],
  mm_veh: ["date", "vehicles", "note", "entered_by", "entered_at"],
  fin_items: ["no", "cost_item", "cost_element", "behaviour", "active", "updated_at", "updated_by"],
  fin_cost: ["week_start", "week", "item_no", "cost_item", "amount_etb", "note", "entered_by", "entered_at"],
  sales_cust: ["id", "customer", "type", "active", "updated_at", "updated_by"],
  sales_prod: ["id", "product", "unit", "active", "updated_at", "updated_by"],
  sales_price: ["customer_id", "customer", "product_id", "product", "price_etb", "from_week_start", "active", "updated_at", "updated_by"],
  sales_lines: ["week_start", "week", "customer_id", "customer", "product_id", "product", "qty", "price_etb", "total_etb", "entered_by", "entered_at"],
  // 33.0: service slaughter tracker (do not edit by hand: the latest row counts, and changes are in Audit)
  svc_book: ["date", "customer_id", "customer", "species", "planned", "booked", "confirmed", "entered_by", "entered_at"],
  svc_hcw: ["date", "customer_id", "customer", "species", "carcass_no", "hcw_kg", "entered_by", "entered_at"],
  mm_moves: ["id", "at", "date", "by", "type", "item_code", "item", "qty", "unit", "department", "reference", "lot", "expiry", "supplier", "unit_price", "currency", "reason", "status", "approved_by", "approved_at", "note", "delivered_qty", "rejected_qty", "inspection", "by_user"],
  mm_requests: ["id", "at", "by", "department", "item_code", "item", "qty", "unit", "needed_by", "supplier", "reason", "status", "decided_by", "decided_at", "note", "reference", "by_user"]
};
var TEXT_COLS = { SupTickets: 21, SupMsgs: 9, SupAnn: 10, SupKb: 8, svc_book: 4, svc_hcw: 4, fin_items: 4, fin_cost: 4, sales_cust: 4, sales_prod: 4, sales_price: 4, sales_lines: 6, Actions: 14, MgmtNotes: 5, Audit: 9, Users: 9, Data: 5, History: 6, daily_entry: 0, stock_entry: 0, offal_entry: 0, pack_entry: 0, offal_master: 3, pack_master: 3, pack_item_master: 3, item_master: 10, customer_master: 11, Requests: 11, mm_items: 18, mm_prices: 11, mm_std: 9, mm_veh: 5, mm_moves: 25, mm_requests: 17, lookups: 8, Log: 6, Settings: 2, Push: 2, Messages: 12, Reminders: 7 };   // these first columns are kept as plain text
var DEFAULT_USERS = [
  ["tadele", "Tadele", "Super Admin", "all", "yes", "yes"],
  ["getamesay", "Getamesay", "Livestock Availability", "lv", "yes", "no"],
  ["tekeste", "Dr. Tekeste", "Ante Mortem", "am", "yes", "no"],
  ["gebeyehu", "Dr. Gebeyehu", "Ante Mortem", "am", "yes", "no"],
  ["robel", "Dr. Robel", "Production Head", "order, prod, offal, pack", "yes", "no"],
  ["sinidu", "Sinidu", "Livestock Dispatch", "stock", "yes", "no"],
  ["henok", "Dr. Henok", "Plant Manager", "", "yes", "no"],
  ["wada", "Wada Abe", "Viewer", "", "yes", "no"],
  ["hawi", "Hawi Gemechu", "Viewer", "", "yes", "no"]
];

// ---------------------------------------------------------------- run once: Run > setup
// ---------------------------------------------------------------- Online updates (Correction: "update online, no reinstall")
// 1. After new code is in place, the first request runs the one-time migrations by itself (no "Run setup" needed).
// 2. serverAutoUpdate (hourly trigger, or Admin > Server updates > Update now) takes the newest Code.gs from GitHub,
//    puts it into this Apps Script project and moves the SAME web-app deployment to it, so the app's server address
//    never changes. Needs, once: the Apps Script API switched on (script.google.com/home/usersettings) and the
//    appsscript.json of the repository pasted into the project's manifest (Project Settings > Show "appsscript.json").
var REPO_RAW = "https://raw.githubusercontent.com/tadele184/luna-ops/main/";
function migrate_() {
  sheet_("Settings");
  heads_();
  offalStd21_();
  customers21_();
  pack22_();
  masters_();
  var us = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Users");
  if (us && us.getLastRow() > 1) { roles20_(us); roles23_(us); roles27_(us); }
  ["mm_items", "mm_prices", "mm_moves", "mm_requests"].forEach(function (n) { sheet_(n); });
  mnImport24_();
  var tr = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (tr.indexOf("dailyDigest") < 0) ScriptApp.newTrigger("dailyDigest").timeBased().atHour(18).everyDays(1).inTimezone(TZ).create();
  if (tr.indexOf("remindTick") < 0) ScriptApp.newTrigger("remindTick").timeBased().everyHours(1).create();
  if (tr.indexOf("serverAutoUpdate") < 0) ScriptApp.newTrigger("serverAutoUpdate").timeBased().everyHours(1).create();
  mdTriggers_();
  setSetting_("setupv", VERSION);
}
function upgrade_() {
  var c = CacheService.getScriptCache(); if (c.get("setupv") === VERSION) return;
  if (settingsRaw_("setupv") !== VERSION) {
    var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return;
    try { if (settingsRaw_("setupv") !== VERSION) { migrate_(); rcBump_("server update " + VERSION); log_("server", "Updated to " + VERSION, "", "", "migrations done online"); } }
    catch (e) { log_("server", "Update " + VERSION + " needs attention", "", "", String(e && e.message || e)); return; }
    finally { lock.releaseLock(); }
  }
  c.put("setupv", VERSION, 21600);
}
function verNum_(v) { var p = String(v || "0").split("."); return (+p[0] || 0) * 1000 + (+p[1] || 0); }
function serverAutoUpdate() { return serverUpdate_(false); }
function serverUpdate_(force) {
  var out = { at: now_(), from: VERSION };
  try {
    var src = UrlFetchApp.fetch(REPO_RAW + "Code.gs?t=" + Date.now(), { muteHttpExceptions: true });
    if (src.getResponseCode() !== 200) throw new Error("GitHub answered " + src.getResponseCode());
    var code = src.getContentText(), nv = (code.match(/^var VERSION = "([^"]+)"/m) || [])[1];
    out.to = nv;
    if (!nv || code.indexOf("function doPost(") < 0) throw new Error("the file on GitHub does not look like the LUNA server");
    if (!force && verNum_(nv) <= verNum_(VERSION)) { out.ok = true; out.note = "already up to date"; setSetting_("srvupd", JSON.stringify(out)); return out; }
    var api = "https://script.googleapis.com/v1/projects/" + ScriptApp.getScriptId(), h = { Authorization: "Bearer " + ScriptApp.getOAuthToken() };
    var call = function (method, path, body) {
      var r = UrlFetchApp.fetch(api + path, { method: method, headers: h, contentType: "application/json", payload: body ? JSON.stringify(body) : undefined, muteHttpExceptions: true });
      var t = r.getContentText(); if (r.getResponseCode() >= 300) throw new Error(method + " " + path + " " + r.getResponseCode() + ": " + t.slice(0, 300));
      return t ? JSON.parse(t) : {};
    };
    var cur = call("get", "/content"), files = cur.files || [], done = false;
    var man = UrlFetchApp.fetch(REPO_RAW + "appsscript.json?t=" + Date.now(), { muteHttpExceptions: true });
    files = files.map(function (f) {
      if (f.type === "SERVER_JS" && /var VERSION = "/.test(f.source || "")) { done = true; return { name: f.name, type: f.type, source: code }; }
      if (f.type === "JSON" && f.name === "appsscript" && man.getResponseCode() === 200) {   // keep this project's settings, add any new permission
        var a = JSON.parse(f.source), b = JSON.parse(man.getContentText()), sc = (a.oauthScopes || []).slice();
        (b.oauthScopes || []).forEach(function (s) { if (sc.indexOf(s) < 0) sc.push(s); }); a.oauthScopes = sc; return { name: f.name, type: f.type, source: JSON.stringify(a, null, 2) };
      }
      return { name: f.name, type: f.type, source: f.source };
    });
    if (!done) throw new Error("the server file was not found in the project");
    call("put", "/content", { files: files });
    var ver = call("post", "/versions", { description: "LUNA " + nv + " (online update)" });
    var deps = (call("get", "/deployments").deployments || []).filter(function (d) { return d.deploymentConfig && d.deploymentConfig.versionNumber; }), moved = 0;
    deps.forEach(function (d) {
      call("put", "/deployments/" + d.deploymentId, { deploymentConfig: { scriptId: ScriptApp.getScriptId(), versionNumber: ver.versionNumber, manifestFileName: "appsscript", description: "LUNA " + nv } });
      moved++;
    });
    out.ok = true; out.version = ver.versionNumber; out.deployments = moved; out.note = "updated";
    log_("server", "Online update " + VERSION + " → " + nv, "", "", "version " + ver.versionNumber + ", " + moved + " deployment(s)");
  } catch (e) {
    out.ok = false; out.error = String(e && e.message || e);
    if (/403|PERMISSION|has not been used|disabled/i.test(out.error)) out.need = "Switch on the Apps Script API at script.google.com/home/usersettings and paste appsscript.json from the repository into the project manifest (once).";
  }
  setSetting_("srvupd", JSON.stringify(out));
  return out;
}
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ["Users", "Data", "History", "daily_entry", "stock_entry", "offal_entry", "pack_entry", "Log", "Settings", "Messages", "Push"].forEach(function (n) { sheet_(n); });
  heads_();                                       // v21: new columns, offal standard v2, the new customer list
  offalStd21_();
  customers21_();
  pack22_();
  masters_();
  setSetting_("setupv", VERSION);
  var us = ss.getSheetByName("Users");
  if (us.getRange(1, 9).getValues()[0][0] !== "Email") us.getRange(1, 9).setValue("Email");
  var fresh = us.getLastRow() < 2;
  if (fresh) {
    var used = {};
    var rows = DEFAULT_USERS.map(function (u) {
      var pin; do { pin = String(1000 + Math.floor(Math.random() * 9000)); } while (used[pin]); used[pin] = 1;
      return [u[0], u[1], u[2], pin, u[3], u[4], u[5], "yes"];
    });
    us.getRange(2, 1, rows.length, 8).setValues(rows);
    setSetting_("v20roles", now_());
  } else { roles20_(us); roles23_(us); }
  var yn = SpreadsheetApp.newDataValidation().requireValueInList(["yes", "no"], true).build();
  us.getRange("F2:H200").setDataValidation(yn);
  us.setColumnWidths(1, 8, 130);
  us.setColumnWidth(3, 200);
  mediaFolder_();
  // the daily summary email at 18:00 (to everyone with an Email who is an admin or a manager)
  var has = ScriptApp.getProjectTriggers().some(function (tr) { return tr.getHandlerFunction() === "dailyDigest"; });
  if (!has) ScriptApp.newTrigger("dailyDigest").timeBased().atHour(18).everyDays(1).inTimezone(TZ).create();
  // v20: the voice reminders are checked every hour on the server (sent every 2 hours by default, see Admin)
  sheet_("Reminders");
  var hasR = ScriptApp.getProjectTriggers().some(function (tr) { return tr.getHandlerFunction() === "remindTick"; });
  if (!hasR) ScriptApp.newTrigger("remindTick").timeBased().everyHours(1).create();
  if (!ScriptApp.getProjectTriggers().some(function (tr) { return tr.getHandlerFunction() === "serverAutoUpdate"; })) ScriptApp.newTrigger("serverAutoUpdate").timeBased().everyHours(1).create();
  mdTriggers_();
  var first = ss.getSheetByName("Sheet1");
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  ss.setActiveSheet(us);
  rcBump_("setup");
  Logger.log("Ready. Open the Users tab to see each person's PIN.");
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    var h = HEAD[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight("bold").setBackground("#0B1F3A").setFontColor("#FFFFFF");
    sh.setFrozenRows(1);
    if (TEXT_COLS[name]) sh.getRange(1, 1, sh.getMaxRows(), TEXT_COLS[name]).setNumberFormat("@");
    else sh.getRange(2, 1, sh.getMaxRows() - 1, 1).setNumberFormat("yyyy-mm-dd");      // entry_date is a real date (for SUMIFS)
    if (typeof RC_SHEETS_ !== "undefined" && RC_SHEETS_.indexOf(name) >= 0) rcTouch_("new sheet " + name);   // 41.3
  }
  return sh;
}

// The master data of the LUNA Daily Numbers model, the daily summary and the data checks. Master rows that exist are kept
// (the admin may set active = N or add a phone number); missing items and customers are added.
function masters_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fill = function (name, rows) {
    var sh = sheet_(name), v = sh.getDataRange().getValues(), have = {};
    for (var i = 1; i < v.length; i++) have[String(v[i][0])] = 1;
    if (name === "item_master") {                                     // keep the rules of each item up to date; names, order and active stay as set
      if (String(sh.getRange(1, 10).getValues()[0][0]) !== "species_group") sh.getRange(1, 10).setValue("species_group").setFontWeight("bold").setBackground("#0B1F3A").setFontColor("#FFFFFF");
      rows.forEach(function (r) {
        for (var j = 1; j < v.length; j++) if (String(v[j][0]) === r[0]) [1, 2, 4, 5, 6].forEach(function (c) { if (String(v[j][c]) !== String(r[c])) sh.getRange(j + 1, c + 1).setValue(r[c]); });
      });
    }
    var add = rows.filter(function (r) { return !have[String(r[0])]; });
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, add[0].length).setValues(add);
    return sh;
  };
  fill("item_master", L.ITEM_ROWS);
  fill("customer_master", L.CUSTOMER_ROWS.map(function (c) { return [c[0], c[1], "", "Y"]; }));
  fill("offal_master", L.OFFAL_ROWS());          // existing rows (the admin's standards) are kept
  fill("pack_master", L.PACK_ROWS());
  fill("pack_item_master", L.PACK_ITEM_ROWS());
  var lk = sheet_("lookups");
  if (lk.getLastRow() < 2) {
    var rows = [];
    for (var i = 0; i < 4; i++) rows.push([L.STAGES[i][0], L.STAGES[i][1], L.SEGMENTS[i] ? L.SEGMENTS[i][0] : "", L.SEGMENTS[i] ? L.SEGMENTS[i][1] : "",
      L.CHANNELS[i] ? L.CHANNELS[i][0] : "", L.CHANNELS[i] ? L.CHANNELS[i][1] : "", ["PCS", "KG", "", ""][i], ["Y", "N", "", ""][i]]);
    lk.getRange(2, 1, rows.length, 8).setValues(rows);
  }
  if (true) {                                  // rebuilt at every setup, so new items appear (the report date is kept)
    var sm = ss.getSheetByName("daily_summary"), keepDate = today_();
    if (sm) { var d0 = sm.getRange(2, 2).getValues()[0][0]; if (d0) keepDate = d0; sm.clearContents(); } else sm = ss.insertSheet("daily_summary");
    var out = [["LUNA Daily Numbers", "", "", "", "", ""], ["Report date", keepDate, "", "", "", ""], ["", "", "", "", "", ""],
      ["Item", "UOM", "Fresh Corner", "Kitchen", "Total", "item_code"]];
    var E = "daily_entry!$E:$E,daily_entry!$A:$A,$B$2,daily_entry!$B:$B,$F";
    L.STAGES.forEach(function (st) {
      out.push([st[1].toUpperCase(), "", "", "", "", ""]);
      L.SEGMENTS.forEach(function (sg) {
        var list = L.ITEMS.filter(function (it) { return it.st === st[0] && it.sg === sg[0]; });
        if (!list.length) return;
        out.push([sg[1], "", "", "", "", ""]);
        list.forEach(function (it) {
          var r = out.length + 1;
          out.push(["   " + it.nm, it.u, it.ch ? "=SUMIFS(" + E + r + ',daily_entry!$C:$C,"FC")' : "", it.ch ? "=SUMIFS(" + E + r + ',daily_entry!$C:$C,"KIT")' : "", "=SUMIFS(" + E + r + ")", it.c]);
        });
      });
    });
    sm.getRange(1, 1, out.length, 6).setValues(out);
    sm.getRange("B2").setNumberFormat("yyyy-mm-dd").setBackground("#FFF2CC");
    sm.getRange("A4:F4").setFontWeight("bold").setBackground("#0B1F3A").setFontColor("#FFFFFF");
    sm.getRange("A1").setFontWeight("bold");
  }
  if (!ss.getSheetByName("dq_checks")) {
    var dq = ss.insertSheet("dq_checks"), f = [["entry_date", "item_code", "item_known", "channel_ok", "customer_ok", "status"]];
    for (var r = 2; r <= 501; r++) f.push(['=IF(daily_entry!A' + r + '="","",daily_entry!A' + r + ')', '=IF(daily_entry!B' + r + '="","",daily_entry!B' + r + ')',
      '=IF(B' + r + '="","",IF(ISNUMBER(MATCH(B' + r + ',item_master!$A:$A,0)),"OK","ERR"))',
      '=IF(OR(B' + r + '="",C' + r + '="ERR"),"",IF(INDEX(item_master!$F:$F,MATCH(B' + r + ',item_master!$A:$A,0))="Y",IF(daily_entry!C' + r + '="","ERR","OK"),IF(daily_entry!C' + r + '="","OK","ERR")))',
      '=IF(OR(B' + r + '="",C' + r + '="ERR"),"",IF(INDEX(item_master!$G:$G,MATCH(B' + r + ',item_master!$A:$A,0))="Y",IF(daily_entry!D' + r + '="","ERR","OK"),IF(daily_entry!D' + r + '="","OK","ERR")))',
      '=IF(B' + r + '="","",IF(COUNTIF(C' + r + ':E' + r + ',"ERR")>0,"ERR","OK"))']);
    dq.getRange(1, 1, f.length, 6).setValues(f);
    dq.getRange("A1:F1").setFontWeight("bold").setBackground("#0B1F3A").setFontColor("#FFFFFF");
  }
}
// v19: the offal standards and the packing material per animal, from the offal_master and pack_master sheets
function stdMasters_() {
  var read = function (n) {
    var sh = rcSheet_(n); if (!sh || sh.lastRow < 2) return null;
    return sh.rng(2, 1, sh.lastRow - 1, HEAD[n].length).filter(function (r) { return String(r[0]).trim(); });
  };
  L.setMasters(read("offal_master"), read("pack_master"), read("pack_item_master"));
  L.setItems(itemRows_(), cusRows_().map(function (c) { return [c[0], c[1]]; }));     // v20: products, species and customers added in the app
}
// v20: the item_master and customer_master rows as the app uses them
function itemRows_() {
  var sh = rcSheet_("item_master"); if (!sh || sh.lastRow < 2) return null;
  var w = Math.min(10, sh.lastCol);
  return sh.rng(2, 1, sh.lastRow - 1, w).map(function (r) {
    var t = function (i) { return String(r[i] == null ? "" : r[i]).trim(); };
    return [t(0).toUpperCase(), t(1).toUpperCase(), t(2).toUpperCase(), t(3), t(4).toUpperCase(), t(5).toUpperCase() === "Y" ? "Y" : "N", t(6).toUpperCase() === "Y" ? "Y" : "N",
      Number(r[7]) || 0, t(8).toUpperCase() === "N" ? "N" : "Y", w > 9 ? t(9).toUpperCase() : ""];
  }).filter(function (r) { return r[0]; });
}
function cusRows_() {
  var sh = rcSheet_("customer_master"); if (!sh || sh.lastRow < 2) return [];
  var w = Math.max(4, Math.min(11, sh.lastCol));
  return sh.rng(2, 1, sh.lastRow - 1, w).map(function (r) {
    var t = function (i) { return String(r[i] == null ? "" : r[i]).trim(); };
    return [t(0), t(1), t(2), t(3).toUpperCase() === "N" ? "N" : "Y", t(4), t(5), t(6), t(7), t(8), t(9), t(10)];
  }).filter(function (r) { return r[0] && r[1]; });
}
// v21: the header row of every sheet gets the columns added since it was made (data is never moved)
function heads_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEAD).forEach(function (n) {
    var sh = ss.getSheetByName(n); if (!sh) return;
    var h = HEAD[n], cur = sh.getRange(1, 1, 1, h.length).getValues()[0];
    for (var i = 0; i < h.length; i++) if (!String(cur[i] || "").trim()) sh.getRange(1, i + 1).setValue(h[i]).setFontWeight("bold").setBackground("#0B1F3A").setFontColor("#FFFFFF");
  });
}
// v21: offal standard v2 (the plant's Standard vs Actual sheet). Rows of the same code get the v2 standard; the old
// standard stays on every saved line (and in the Log), so history is not recomputed. Other rows are kept as they are.
function offalStd21_() {
  if (settingsRaw_("offalstd") === L.OFFAL_STD) return;
  var sh = sheet_("offal_master"), v = sh.getDataRange().getValues(), at = {}, n = HEAD.offal_master.length, changed = [];
  for (var i = 1; i < v.length; i++) at[String(v[i][0]).trim().toUpperCase()] = i + 1;
  L.OFFAL_ROWS().filter(function (r) { return r[7] === L.OFFAL_STD; }).forEach(function (r) {
    var row = at[r[0]];
    if (row) {
      var old = v[row - 1];
      if (String(old[7] || "") !== L.OFFAL_STD) changed.push(r[0] + " " + (old[1] || "") + " " + old[3] + " (" + (old[7] || "v1") + ") \u2192 " + r[1] + " " + r[3] + " " + r[6] + " per animal (" + r[7] + ")");
      sh.getRange(row, 1, 1, n).setValues([r.slice(0, n)]);
    } else { sh.appendRow(r.slice(0, n)); changed.push(r[0] + " " + r[1] + " added (" + r[7] + ")"); }
  });
  changed.forEach(function (c) { log_("setup", "Offal standard " + L.OFFAL_STD, "offal", "", c); });
  setSetting_("offalstd", L.OFFAL_STD);
  stdMasters_();
}
// v22 (Correction Release 2): packing materials are separate items. Runs once (Settings "packv2"):
//  1. pack_item_master gets the items; pack_master rows get their stockinet item, and a v1 "large" standard (counted in
//     goat-size pieces) is halved into large stockinets.
//  2. every saved Packing Material form is split per item (the old JSON goes to History). A line whose large-stockinet
//     count cannot be split (an odd number of goat-size pieces) is left as it was and held for review in Data quality.
//  3. the old pack_entry sheet is kept as pack_entry_v1 and a new pack_entry (one row per line and item) is written.
function pack22_() {
  if (settingsRaw_("packv2")) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet(), at = now_(), notes = [];
  sheet_("pack_item_master");
  stdMasters_();
  var pm = sheet_("pack_master"), pv = pm.getDataRange().getValues(), n = HEAD.pack_master.length;
  for (var i = 1; i < pv.length; i++) {
    var c = String(pv[i][0]).trim().toUpperCase(), o = L.PACK()[c]; if (!c || !o) continue;
    if (String(pv[i][10] || "").trim() === L.PACK_STD) continue;
    var row = [pv[i][0], pv[i][1], pv[i][2], pv[i][3], o.spa, pv[i][5], pv[i][6], pv[i][7], pv[i][8], o.si, L.PACK_STD];
    if (Number(pv[i][4]) !== o.spa) notes.push(c + ": " + pv[i][4] + " goat-size pieces per animal \u2192 " + o.spa + " " + ((L.PITEM()[o.si] || {}).nm || o.si) + " per animal");
    pm.getRange(i + 1, 1, 1, n).setValues([row]);
  }
  stdMasters_();
  var sh = sheet_("Data"), v = sh.getDataRange().getValues(), docs = 0, quar = 0, all = [];
  for (var r = 1; r < v.length; r++) {
    if (String(v[r][0]) !== "pack") continue;
    var j; try { j = JSON.parse(String(v[r][2] || "{}")); } catch (e) { continue; }
    var d = iso_(v[r][1]), rows = (j.rows || []).map(L.packNorm), bad = rows.filter(function (x) { return x && x.quar; });
    if (bad.length) { quar += bad.length; bad.forEach(function (x) { notes.push(d + " " + x.c + ": held for review, " + x.quar); }); all.push([d, j.rows, v[r][3], v[r][4]]); continue; }
    var out = rows.map(function (x) { return { c: x.c, n: x.n, it: x.it, pa: x.pa, qpa: x.qpa, rm: x.rm, sv: x.sv }; });
    if ((j.rows || []).some(function (x) { return x && !x.it; })) {
      var prev = sh.getRange(r + 1, 1, 1, 5).getValues()[0];
      sheet_("History").appendRow([prev[0], d, prev[2], prev[3], at_(prev[4]), at]);
      sh.getRange(r + 1, 3).setValue(JSON.stringify({ rows: out }));
      docs++;
    }
    all.push([d, out, v[r][3], v[r][4]]);
  }
  var old = ss.getSheetByName("pack_entry");
  if (old && String(old.getRange(1, 6).getValues()[0][0]) !== "item_code") {
    if (ss.getSheetByName("pack_entry_v1")) ss.deleteSheet(ss.getSheetByName("pack_entry_v1"));
    old.setName("pack_entry_v1");
  }
  sheet_("pack_entry");
  all.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).forEach(function (x) { writeOffal_("pack", x[0], x[1], String(x[2] || ""), at_(x[3]) || at); });
  notes.unshift(docs + " packing forms split per item, " + quar + " line(s) held for review");
  notes.forEach(function (t) { log_("setup", "Packing items " + L.PACK_STD, "pack", "", t); });
  setSetting_("packv2", JSON.stringify({ at: at, docs: docs, quar: quar }));
}
// v21: the service customer list chosen by Tadele. Matching customers are renamed (their code and history stay), new
// ones are added, the rest are switched off (never deleted). Anything that cannot be matched is written to the Log.
var CUS21 = [["YABU", "YABU TRADING"], ["", "MUHAMMED HUSSINE ADEM"], ["", "MIRRA IMPORT & EXPORT"], ["HOMESIDE", "HOMESIDE TRADING"], ["BBM", "BBM TRADING"],
  ["BILASOT", "BILASOT TRADING"], ["", "ISMAEL ZENINU"], ["GETACHEW", "GETACHEW TESFAYE"], ["AL HALAL", "HALLALE"], ["", "FORTUNE IMPORT AND EXPORT"], ["", "RNR TRADING"],
  ["HABTAMU DEMBEL", "HABTAMU DENBEL"], ["", "NAHOME MULUGETA"], ["", "DIRE LIVESTOCK"], ["", "DEDAL TRADING"], ["", "SELAMAWIT LEMA"]];
function customers21_() {
  if (settingsRaw_("v21cust")) return;
  var sh = sheet_("customer_master"), list = cusRows_(), rowOf = {}, keep = {}, notes = [];
  var v = sh.getDataRange().getValues(); for (var i = 1; i < v.length; i++) rowOf[String(v[i][0]).trim()] = i + 1;
  var byName = function (nm) { return list.filter(function (c) { return normName_(c[1]) === normName_(nm); })[0]; };
  var next = list.reduce(function (m, c) { return Math.max(m, Number(String(c[0]).replace(/\D/g, "")) || 0); }, 0);
  CUS21.forEach(function (p) {
    var hit = byName(p[1]) || (p[0] ? byName(p[0]) || list.filter(function (c) { return !keep[c[0]] && normName_(c[1]).indexOf(normName_(p[0])) === 0; })[0] : null);
    if (hit) {
      keep[hit[0]] = 1;
      if (hit[1] !== p[1]) { sh.getRange(rowOf[hit[0]], 2).setValue(p[1]); notes.push(hit[0] + ": " + hit[1] + " \u2192 " + p[1]); }
      if (hit[3] === "N") { sh.getRange(rowOf[hit[0]], 4).setValue("Y"); notes.push(hit[0] + " " + p[1] + " switched on"); }
    } else {
      if (p[0]) notes.push("Review: " + p[0] + " was not found, " + p[1] + " added as a new customer");
      var c = "CUS-" + ("00" + (++next)).slice(-3); sh.appendRow([c, p[1], "", "Y", "", "", "", ""]); keep[c] = 1; notes.push(c + " " + p[1] + " added");
    }
  });
  list.forEach(function (c) { if (!keep[c[0]] && c[3] !== "N") { sh.getRange(rowOf[c[0]], 4).setValue("N"); notes.push(c[0] + " " + c[1] + " switched off (history kept)"); } });
  notes.forEach(function (n) { log_("setup", "Customer list v21", "", "", n); });
  setSetting_("v21cust", now_());
}
// ---------------------------------------------------------------- v21 CR2: customers. Codes never change; names are labels.
var CUS_F = { nm: [1, "name"], ph: [2, "phone"], cp: [4, "contact person"], em: [5, "email"], ad: [6, "address"], nt: [7, "notes"], rg: [8, "region"] };
function phones_(v) { return String(v || "").split(/[,;\/]/).map(function (p) { return p.replace(/[^\d+ ]/g, "").replace(/\s+/g, " ").trim(); }).filter(Boolean); }
function lev_(a, b) {
  if (a === b) return 0; var m = a.length, n = b.length, d = [], i, j; if (!m || !n) return m + n;
  for (i = 0; i <= m; i++) { d[i] = [i]; } for (j = 1; j <= n; j++) d[0][j] = j;
  for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
// Checks and saves one customer (new when q.c is empty). Returns {ok} or {ok:false, error, near}.
function cusSave_(q, user) {
  var list = cusRows_(), c = String(q.c || "").trim(), at = now_();
  if (c) {                                     // fields not sent keep their value
    var cur0 = list.filter(function (x) { return x[0] === c; })[0]; if (!cur0) return { ok: false, error: "Customer not found." };
    q = JSON.parse(JSON.stringify(q)); Object.keys(CUS_F).forEach(function (f) { if (q[f] == null) q[f] = cur0[CUS_F[f][0]]; });
  }
  var v = { nm: String(q.nm || "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 60), cp: String(q.cp || "").replace(/\s+/g, " ").trim().slice(0, 60),
    em: String(q.em || "").trim().toLowerCase().slice(0, 80), ad: String(q.ad || "").replace(/\s+/g, " ").trim().slice(0, 120), nt: String(q.nt || "").trim().slice(0, 300),
    rg: String(q.rg || "").replace(/\s+/g, " ").trim().slice(0, 60) };
  var ps = phones_(q.ph); v.ph = ps.join(", ").slice(0, 60);
  if (v.nm.length < 2 || v.nm.length > 50) return { ok: false, error: "Type the customer name (2 to 50 letters)." };
  if (v.em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.em)) return { ok: false, error: "The email address is not valid." };
  for (var i = 0; i < ps.length; i++) { var dg = ps[i].replace(/\D/g, "").length; if (dg < 9 || dg > 15) return { ok: false, error: "Phone " + ps[i] + " is not valid (9 to 15 digits)." }; }
  var others = list.filter(function (x) { return x[0] !== c; }), nn = normName_(v.nm);
  var same = others.filter(function (x) { return normName_(x[1]) === nn && x[3] !== "N"; })[0] || others.filter(function (x) { return normName_(x[1]) === nn; })[0];
  if (same) return { ok: false, error: "\u201c" + same[1] + "\u201d is already a customer" + (same[3] === "N" ? " (switched off; switch it on instead)." : ".") };
  var dig = function (p) { return p.replace(/\D/g, "").slice(-9); };
  var sp = others.filter(function (x) { return ps.some(function (p) { return phones_(x[2]).some(function (o) { return dig(o) === dig(p); }); }); })[0];
  if (sp) return { ok: false, error: "Phone " + v.ph + " already belongs to " + sp[1] + "." };
  var se = v.em && others.filter(function (x) { return String(x[5]).toLowerCase() === v.em; })[0];
  if (se) return { ok: false, error: "Email " + v.em + " already belongs to " + se[1] + "." };
  var near = others.filter(function (x) { var o = normName_(x[1]); return o.length > 3 && nn.length > 3 && (lev_(o, nn) <= 2 || o.indexOf(nn) >= 0 || nn.indexOf(o) >= 0); }).map(function (x) { return x[1]; });
  var why = String(q.why || "").trim().slice(0, 300);
  if (near.length && !q.force) return { ok: false, near: near, error: "Looks like an existing customer: " + near.join(", ") + ". If it is really different, save again with a reason." };
  if (near.length && !why) return { ok: false, near: near, error: "Give the reason it is a different customer." };
  var cs = sheet_("customer_master");
  if (!c) {
    var n = list.reduce(function (m, x) { var k = Number(String(x[0]).replace(/\D/g, "")); return Math.max(m, k || 0); }, 0) + 1;
    c = "CUS-" + ("00" + n).slice(-3);
    cs.getRange(cs.getLastRow() + 1, 1, 1, 11).setValues([[c, v.nm, v.ph, "Y", v.cp, v.em, v.ad, v.nt, v.rg, "", ""]]);
    sheet_("Audit").appendRow([at, user.nm, "Customer", "", c, "added", "", v.nm, why || (near.length ? "" : "")]);
    log_(user.nm, "Customer added", "", "", v.nm + " (" + c + ")");
    return { ok: true, c: c };
  }
  var cv = cs.getDataRange().getValues(), row = 0, old;
  for (var k2 = 1; k2 < cv.length; k2++) if (String(cv[k2][0]).trim() === c) { row = k2 + 1; old = cv[k2]; }
  if (!row) return { ok: false, error: "Customer not found." };
  var ov = function (col) { return String(old[col] == null ? "" : old[col]).trim(); };
  var oldOn = ov(3).toUpperCase() === "N" ? "N" : "Y", newOn = q.on === true || q.on === "Y" ? "Y" : q.on === false || q.on === "N" ? "N" : oldOn;
  if (newOn === "Y" && oldOn === "N" && ov(10)) return { ok: false, error: "This customer was merged into " + ov(10) + " and stays off." };
  var changes = [];
  Object.keys(CUS_F).forEach(function (f) { var col = CUS_F[f][0]; if (ov(col) !== v[f]) changes.push([CUS_F[f][1], ov(col), v[f], col]); });
  if (oldOn !== newOn) changes.push(["active", oldOn, newOn, 3]);
  if (!changes.length) return { ok: true, c: c, same: true };
  if (changes.some(function (x) { return x[0] === "name" || x[0] === "active"; }) && !why) return { ok: false, needWhy: true, error: "Give the reason for changing the " + changes.filter(function (x) { return x[0] === "name" || x[0] === "active"; }).map(function (x) { return x[0] === "active" ? "status" : "name"; }).join(" and ") + "." };
  changes.forEach(function (x) { cs.getRange(row, x[3] + 1).setValue(x[2]); });
  if (changes.some(function (x) { return x[0] === "name"; })) {     // the old name stays findable
    var al = ov(9) ? ov(9).split("|") : []; if (al.indexOf(ov(1)) < 0) al.push(ov(1)); cs.getRange(row, 10).setValue(al.join("|"));
  }
  var aud = changes.map(function (x) { return [at, user.nm, "Customer", "", c, x[0], x[1], x[2], why]; }), as = sheet_("Audit");
  as.getRange(as.getLastRow() + 1, 1, aud.length, 9).setValues(aud);
  log_(user.nm, "Customer changed", "", "", c + ": " + changes.map(function (x) { return x[0] + " " + (x[1] || "–") + " → " + (x[2] || "–"); }).join("; ") + (why ? " · " + why : ""));
  return { ok: true, c: c, changed: changes.length };
}
// Moves every saved entry of one customer to another, adds the old name as an alias, switches the old one off.
function cusMerge_(from, into, why, user) {
  var list = cusRows_(), A = list.filter(function (x) { return x[0] === from; })[0], B = list.filter(function (x) { return x[0] === into; })[0];
  if (!A || !B || from === into) return { ok: false, error: "Choose two different customers." };
  if (!why) return { ok: false, error: "Give the reason for the merge." };
  var sh = sheet_("Data"), v = sh.getDataRange().getValues(), at = now_(), moved = 0, docs = 0;
  for (var i = 1; i < v.length; i++) {
    var k = String(v[i][0]); if (!k) continue;
    var j; try { j = JSON.parse(String(v[i][2] || "{}")); } catch (e) { continue; }
    var rows = j.rows || [], hit = rows.some(function (r) { return r && r.cu === from; }); if (!hit) continue;
    var out = [], idx = {};
    rows.forEach(function (r) {
      if (r && r.cu === from) { r = JSON.parse(JSON.stringify(r)); r.cu = into; moved++; }
      var key = [r.ic, r.ch || "", r.cu || ""].join("|");
      if (r.ic && idx[key] !== undefined) { var t = out[idx[key]]; if ((r.rc || t.rc) && r.rj) { t.rc = L.rcOf(t).concat(L.rcOf(r)); t.why = L.rcText(t.rc); r = Object.assign({}, r, { why: "" }); } ["q", "rj"].forEach(function (f) { if (typeof r[f] === "number") t[f] = (t[f] || 0) + r[f]; }); if (r.why && t.why !== r.why) t.why = [t.why, r.why].filter(Boolean).join("; "); }
      else { idx[key] = out.length; out.push(r); }
    });
    var d = iso_(v[i][1]), prev = sh.getRange(i + 1, 1, 1, 5).getValues()[0];
    sheet_("History").appendRow([prev[0], d, prev[2], prev[3], at_(prev[4]), at]);
    sh.getRange(i + 1, 3).setValue(JSON.stringify({ rows: out }));
    writeEntries_(k, d, out, String(v[i][3] || user.nm), at_(v[i][4]) || at);
    docs++;
  }
  var cs = sheet_("customer_master"), cv = cs.getDataRange().getValues();
  for (var r2 = 1; r2 < cv.length; r2++) {
    var cd = String(cv[r2][0]).trim();
    if (cd === from) { cs.getRange(r2 + 1, 4).setValue("N"); cs.getRange(r2 + 1, 11).setValue(into); }
    if (cd === into) { var al = String(cv[r2][9] || "") ? String(cv[r2][9]).split("|") : []; [A[1]].concat(A[9] ? A[9].split("|") : []).forEach(function (n) { if (al.indexOf(n) < 0) al.push(n); }); cs.getRange(r2 + 1, 10).setValue(al.join("|")); }
  }
  var as = sheet_("Audit");
  as.getRange(as.getLastRow() + 1, 1, 2, 9).setValues([[at, user.nm, "Customer", "", from, "merged into", A[1], into + " " + B[1], why], [at, user.nm, "Customer", "", into, "merged in", "", from + " " + A[1] + " (" + moved + " lines, " + docs + " forms)", why]]);
  log_(user.nm, "Customers merged", "", "", A[1] + " (" + from + ") → " + B[1] + " (" + into + "): " + moved + " lines in " + docs + " forms · " + why);
  return { ok: true, moved: moved, docs: docs };
}
function normName_(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); }

// v20: products, livestock species and service customers are added and edited in the app. Codes never change, so
// all history stays linked; only names, phone numbers and active can be edited.
function master_(q, user) {
  var can = function (ks) { return user.admin || ks.some(function (k) { return user.k.indexOf(k) >= 0; }); };
  var nm = String(q.nm || "").replace(/\s+/g, " ").trim(), grp = String(q.g || "").toUpperCase();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), im = sheet_("item_master"), rows = itemRows_() || [];
    if (String(im.getRange(1, 10).getValues()[0][0]) !== "species_group") im.getRange(1, 10).setValue("species_group");
    var maxSo = rows.reduce(function (m, r) { return Math.max(m, Number(r[7]) || 0); }, 0);
    var newCode = function (stage) {
      var w = nm.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").trim().split(/\s+/).filter(String);
      var base = (w.length > 1 ? w.map(function (x) { return x.slice(0, 3); }).join("").slice(0, 6) : (w[0] || "ITEM").slice(0, 5)).replace(/^(KG|PCS)$/, "X$1");
      var used = {}; rows.forEach(function (r) { used[r[0].split("-").slice(2).join("-").replace(/-(KG|PCS)$/, "")] = 1; });
      ["SHG", "CAT"].forEach(function (x) { used[x] = 1; });
      var c = base, i = 2; while (used[c]) c = base + (i++);
      return c;
    };
    if (q.a === "masterProduct" || q.a === "masterSpecies") {
      var prod = q.a === "masterProduct";
      if (!can(prod ? ["order", "prod"] : ["lv"])) return { ok: false, error: prod ? "Only the production team or the admin can add a product." : "Only the livestock team or the admin can add a species." };
      if (nm.length < 2 || nm.length > 40) return { ok: false, error: "Type a name (2 to 40 letters)." };
      if (!/^(SHG|CAT)$/.test(grp)) return { ok: false, error: "Choose the animal group: goat & sheep or cattle." };
      var u = String(q.unit || "PCS").toUpperCase(); if (!/^(KG|PCS)$/.test(u)) u = "PCS";
      var st = prod ? "PR" : "LA", dup = rows.filter(function (r) { return r[1] === st && r[2] !== "SRV" && normName_(r[3]) === normName_(nm); })[0];
      if (dup) return { ok: false, error: "\u201c" + dup[3] + "\u201d already exists" + (dup[8] === "N" ? " but is switched off. The admin can switch it on again in Admin." : ".") };
      var code = newCode(st), o = u === "KG" ? "PCS" : "KG", so = maxSo + 10, add;
      if (prod) add = [["RS-OWN-" + code, "RS", "OWN", nm, u, "Y", "N"], ["RS-EXP-" + code, "RS", "EXP", nm, u, "N", "N"],
        ["PR-OWN-" + code, "PR", "OWN", nm, u, "Y", "N"], ["PR-OWN-" + code + "-" + o, "PR", "OWN", nm, o, "Y", "N"],
        ["PR-EXP-" + code, "PR", "EXP", nm, u, "N", "N"], ["PR-EXP-" + code + "-" + o, "PR", "EXP", nm, o, "N", "N"]];
      else add = [["LA-OWN-" + code, "LA", "OWN", nm, "PCS", "N", "N"], ["LA-SRV-" + code, "LA", "SRV", nm, "PCS", "N", "Y"]];
      add = add.map(function (r, i) { return r.concat([so + i, "Y", grp]); });
      im.getRange(im.getLastRow() + 1, 1, add.length, 10).setValues(add);
      log_(user.nm, prod ? "Product added" : "Species added", "", "", nm + " (" + code + ", " + (grp === "CAT" ? "cattle" : "goat & sheep") + (prod ? ", " + u : "") + ")");
      auditOne_(user.nm, prod ? "Product" : "Species", code, "added", "", nm + ", " + (grp === "CAT" ? "cattle" : "goat & sheep") + (prod ? ", " + u : ""), String(q.why || ""));
    } else if (q.a === "masterItem") {                 // rename or switch off a product or species (all its codes)
      var p = String(q.p || "").toUpperCase(), st2 = q.st === "LA" ? "LA" : "PR";
      // Dec 2026: the production team (Dr. Robel) may rename or switch off products; species stay with the admin
      if (!(user.admin || (st2 === "PR" && can(["order", "prod"])))) return { ok: false, error: st2 === "PR" ? "Only the production team or the admin can change a product." : "Only the admin can change a species." };
      var hit = function (r) { return r[0].split("-").slice(2).join("-").replace(/-(KG|PCS)$/, "") === p && (st2 === "LA" ? r[1] === "LA" : r[1] === "RS" || r[1] === "PR") && r[2] !== "SRV"; };
      var mine = rows.filter(hit); if (!mine.length) return { ok: false, error: "Not found." };
      if (nm) {
        if (nm.length < 2 || nm.length > 40) return { ok: false, error: "Type a name (2 to 40 letters)." };
        var clash = rows.filter(function (r) { return !hit(r) && r[1] === (st2 === "LA" ? "LA" : "PR") && r[2] !== "SRV" && normName_(r[3]) === normName_(nm); })[0];
        if (clash) return { ok: false, error: "\u201c" + clash[3] + "\u201d already exists." };
      }
      var wasOn = mine.some(function (r) { return r[8] !== "N"; }), iwhy = String(q.why || "").replace(/\s+/g, " ").trim().slice(0, 300);
      if (nm && nm !== mine[0][3]) auditOne_(user.nm, st2 === "LA" ? "Species" : "Product", p, "name", mine[0][3], nm, iwhy);
      if ((q.on === true || q.on === false) && q.on !== wasOn) auditOne_(user.nm, st2 === "LA" ? "Species" : "Product", p, "active", wasOn ? "Y" : "N", q.on ? "Y" : "N", iwhy);
      var v = im.getDataRange().getValues();
      for (var j = 1; j < v.length; j++) {
        var r0 = String(v[j][0]).trim().toUpperCase(); if (!mine.some(function (r) { return r[0] === r0; })) continue;
        if (nm) im.getRange(j + 1, 4).setValue(nm);
        if (q.on === true || q.on === false) im.getRange(j + 1, 9).setValue(q.on ? "Y" : "N");
      }
      log_(user.nm, st2 === "LA" ? "Species changed" : "Product changed", "", "", mine[0][3] + (nm && nm !== mine[0][3] ? " \u2192 " + nm : "") + (q.on === false ? " (switched off)" : q.on === true ? " (switched on)" : ""));
    } else if (q.a === "masterOffal") {                // Dec 2026: offal products: add, rename, animal, standard, unit, switch off
      if (!can(["offal"])) return { ok: false, error: "Only the offal team (Dr. Robel) or the admin can change offal products." };
      var oc = String(q.c || "").toUpperCase(), osh = sheet_("offal_master"), ov = osh.getDataRange().getValues(), orow = 0, cur = null;
      for (var oi = 1; oi < ov.length; oi++) if (String(ov[oi][0]).trim().toUpperCase() === oc && oc) { orow = oi + 1; cur = ov[oi]; }
      if (oc && !orow) return { ok: false, error: "Not found." };
      var onm = nm || (cur ? String(cur[1]) : ""), oan = String(q.an == null ? (cur ? cur[2] : "") : q.an).replace(/\s+/g, " ").trim().slice(0, 40);
      var ostd = q.std == null || q.std === "" ? (cur ? Number(cur[3]) : NaN) : Number(q.std), ou = String(q.unit || (cur ? cur[6] : "KG")).toUpperCase();
      if (onm.length < 2 || onm.length > 40) return { ok: false, error: "Type a name (2 to 40 letters)." };
      if (!(ostd > 0 && ostd < 1000)) return { ok: false, error: "Type the standard per animal (a number above 0)." };
      if (["KG", "L", "ST"].indexOf(ou) < 0) ou = "KG";
      var oclash = ov.slice(1).filter(function (r) { return String(r[0]).trim().toUpperCase() !== oc && normName_(String(r[1])) === normName_(onm); })[0];
      if (oclash) return { ok: false, error: "\u201c" + oclash[1] + "\u201d already exists." };
      var stdChanged = !cur || Math.abs(Number(cur[3]) - ostd) > 1e-12 || String(cur[6] || "KG").toUpperCase() !== ou;
      var ver = stdChanged ? "v" + today_().replace(/-/g, "").slice(2) : String(cur[7] || "v2");     // a new standard gets its own version; old lines keep theirs
      var on2 = q.on === false ? "N" : q.on === true ? "Y" : cur ? String(cur[5] || "Y") : "Y";
      if (!oc) {
        var w2 = onm.toUpperCase().replace(/[^A-Z ]/g, " ").trim().split(/\s+/), base2 = (w2.length > 1 ? w2[0].charAt(0) + w2[w2.length - 1].slice(0, 3) : w2[0].slice(0, 4)) || "OFF", used2 = {};
        ov.slice(1).forEach(function (r) { used2[String(r[0]).trim().toUpperCase()] = 1; });
        oc = base2; var n2 = 2; while (used2[oc]) oc = base2 + (n2++);
        osh.appendRow([oc, onm, oan, ostd, String(q.src || ""), on2, ou, ver]);
        auditOne_(user.nm, "Offal product", oc, "added", "", onm + ", " + oan + ", " + ostd + " " + ou + " per animal (" + ver + ")", String(q.why || ""));
        log_(user.nm, "Offal product added", "", "", onm + " (" + oc + ", " + ostd + " " + ou + " per animal)");
      } else {
        var owhy = String(q.why || "").replace(/\s+/g, " ").trim().slice(0, 300);
        [["name", cur[1], onm], ["animal", cur[2], oan], ["standard per animal", cur[3], ostd], ["unit", cur[6] || "KG", ou], ["active", cur[5] || "Y", on2], ["standard version", cur[7] || "", ver]].forEach(function (f) {
          if (String(f[1]) !== String(f[2])) auditOne_(user.nm, "Offal product", oc, f[0], f[1], f[2], owhy);
        });
        osh.getRange(orow, 1, 1, 8).setValues([[oc, onm, oan, ostd, String(cur[4] || ""), on2, ou, ver]]);
        log_(user.nm, "Offal product changed", "", "", String(cur[1]) + (onm !== String(cur[1]) ? " \u2192 " + onm : "") + (stdChanged ? ", standard " + cur[3] + " \u2192 " + ostd + " " + ou + " (" + ver + ")" : "") + (on2 !== String(cur[5] || "Y") ? (on2 === "N" ? " (switched off)" : " (switched on)") : ""));
      }
      stdMasters_();
      return { ok: true, c: oc, std: { offal: L.OFFAL_ROWS(), pack: L.PACK_ROWS(), pitems: L.PACK_ITEM_ROWS() }, items: L.ITEM_ROWS, customers: cusRows_(), off: activeMaster_() };
    } else if (q.a === "masterPackItem" || q.a === "masterPackLine") {   // 27.0: packing materials and their standard per animal
      if (!can(["pack"])) return { ok: false, error: "Only the packing team or the admin can change packing materials." };
      var pwhy = String(q.why || "").replace(/\s+/g, " ").trim().slice(0, 300), pcode = String(q.c || "").trim().toUpperCase(), pver = "v" + today_().replace(/-/g, "").slice(2);
      var ish = q.a === "masterPackItem", psh = sheet_(ish ? "pack_item_master" : "pack_master"), pw = HEAD[ish ? "pack_item_master" : "pack_master"].length, pvv = psh.getDataRange().getValues(), prow = 0, pcur = null;
      for (var pi = 1; pi < pvv.length; pi++) if (pcode && String(pvv[pi][0]).trim().toUpperCase() === pcode) { prow = pi + 1; pcur = pvv[pi].slice(0, pw); while (pcur.length < pw) pcur.push(""); }
      if (pcode && !prow) return { ok: false, error: "Not found." };
      var pnum = function (v, old) { if (v === undefined || v === null || v === "") return old; var x = Number(String(v).replace(",", ".")); return isFinite(x) && x >= 0 && x < 1000 ? x : NaN; };
      var nrow, fields;
      if (ish) {
        var pn = nm || (pcur ? String(pcur[1]) : ""), pu = String(q.unit == null || q.unit === "" ? (pcur ? pcur[3] : "pcs") : q.unit).trim().toLowerCase();
        if (pn.length < 2 || pn.length > 40) return { ok: false, error: "Type a name (2 to 40 letters)." };
        if (["pcs", "m", "kg", "roll"].indexOf(pu) < 0) return { ok: false, error: "Choose the unit: pcs, m, kg or roll." };
        if (pcur && String(pcur[3]).trim().toLowerCase() !== pu) return { ok: false, error: "The unit of a packing material cannot change, because saved entries are in the old unit. Switch it off and add a new material instead." };
        var pdup = pvv.slice(1).filter(function (r) { return String(r[0]).trim().toUpperCase() !== pcode && normName_(String(r[1])) === normName_(pn); })[0];
        if (pdup) return { ok: false, error: "\u201c" + pdup[1] + "\u201d already exists." };
        if (!pcode) { var pb = "PK-" + (pn.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5) || "ITEM"), pk = 2, pused = {}; pvv.slice(1).forEach(function (r) { pused[String(r[0]).trim().toUpperCase()] = 1; }); pcode = pb; while (pused[pcode]) pcode = pb + (pk++); }
        nrow = [pcode, pn, String(q.cat == null ? (pcur ? pcur[2] : "") : q.cat).replace(/\s+/g, " ").trim().slice(0, 30), pu, String(q.spec == null ? (pcur ? pcur[4] : "") : q.spec).replace(/\s+/g, " ").trim().slice(0, 60),
          q.on === false ? "N" : q.on === true ? "Y" : pcur ? (String(pcur[5]).toUpperCase() === "N" ? "N" : "Y") : "Y", pcur ? String(pcur[6] || "v2") : pver];
        fields = ["code", "name", "category", "unit", "size", "active", "standard version"];
      } else {
        if (!pcur) return { ok: false, error: "Choose the packing line to change." };
        var spa = pnum(q.spa, Number(pcur[4]) || 0), ppa = pnum(q.ppa, Number(pcur[5]) || 0), qpa = pnum(q.qpa, Number(pcur[3]) || 0);
        if (isNaN(spa) || isNaN(ppa) || isNaN(qpa)) return { ok: false, error: "Type the standard as a number (0 or more)." };
        var si = q.si == null || q.si === "" ? String(pcur[9] || "") : String(q.si).trim().toUpperCase();
        if (si && !L.PITEM()[si]) return { ok: false, error: "Choose a packing material from the list." };
        var stdCh = Math.abs(spa - (Number(pcur[4]) || 0)) > 1e-12 || Math.abs(ppa - (Number(pcur[5]) || 0)) > 1e-12 || Math.abs(qpa - (Number(pcur[3]) || 0)) > 1e-12 || si !== String(pcur[9] || "");
        nrow = pcur.slice(); nrow[3] = qpa; nrow[4] = spa; nrow[5] = ppa; nrow[9] = si; nrow[10] = stdCh ? pver : String(pcur[10] || "");
        nrow[8] = q.on === false ? "N" : q.on === true ? "Y" : (String(pcur[8]).toUpperCase() === "N" ? "N" : "Y");
        if (q.how != null) nrow[6] = String(q.how).replace(/\s+/g, " ").trim().slice(0, 80);
        fields = ["code", "animal", "destination", "quarters per animal", "stockinet per animal", "polysheet m per animal", "how it is packed", "animals from production", "active", "stockinet item", "standard version"];
      }
      var pform = ish ? "Packing material" : "Packing standard", ponIdx = ish ? 5 : 8;
      if (!prow) { psh.appendRow(nrow); auditOne_(user.nm, pform, pcode, "added", "", nrow.join(" | "), pwhy); log_(user.nm, pform + " added", "", "", nrow[1] + " (" + pcode + ")"); }
      else {
        var nch = 0; nrow.forEach(function (v2, k) { if (String(v2) !== String(pcur[k])) { auditOne_(user.nm, pform, pcode, fields[k], pcur[k], v2, pwhy); nch++; } });
        if (!nch) return { ok: true, msg: "Nothing changed.", std: { offal: L.OFFAL_ROWS(), pack: L.PACK_ROWS(), pitems: L.PACK_ITEM_ROWS() }, items: L.ITEM_ROWS, customers: cusRows_(), off: activeMaster_() };
        psh.getRange(prow, 1, 1, pw).setValues([nrow]);
        log_(user.nm, pform + " changed", "", "", pcode + " · " + nch + " field(s)" + (pwhy ? " · " + pwhy : ""));
      }
      stdMasters_();
      return { ok: true, c: pcode, std: { offal: L.OFFAL_ROWS(), pack: L.PACK_ROWS(), pitems: L.PACK_ITEM_ROWS() }, items: L.ITEM_ROWS, customers: cusRows_(), off: activeMaster_() };
    } else if (q.a === "masterHistory") {               // 27.0: the before/after history of one master record
      var hf = String(q.form || ""), hk = String(q.c || "").trim().toUpperCase();
      if (["Product", "Species", "Offal product", "Packing material", "Packing standard"].indexOf(hf) < 0) return { ok: false, error: "Unknown list." };
      return { ok: true, hist: sheet_("Audit").getDataRange().getValues().slice(1).filter(function (r) { return String(r[2]) === hf && String(r[4]).toUpperCase() === hk; })
        .map(function (r) { return [at_(r[0]), String(r[1]), String(r[5]), String(r[6]), String(r[7]), String(r[8])]; }).reverse().slice(0, 200) };
    } else if (q.a === "masterCustomer") {             // add a customer (data entry team or admin); edit an existing one (admin only)
      var cc = String(q.c || "").trim();
      if (cc && !user.admin) return { ok: false, error: "Only the admin can change a customer. Send a change request instead." };
      if (!cc && !can(["lv", "am", "order", "prod", "stock"])) return { ok: false, error: "Only the data entry team or the admin can add customers." };
      var res = cusSave_(q, user);
      if (!res.ok) return res;
    } else if (q.a === "masterCustomerBulk") {          // v21 CR2: switch several customers off or on
      if (!user.admin) return { ok: false, error: "Only the admin can do this." };
      var why = String(q.why || "").trim(); if (!why) return { ok: false, error: "Give the reason." };
      var codes = (q.codes || []).map(String), on = !!q.on, cs2 = sheet_("customer_master"), cv2 = cs2.getDataRange().getValues(), at2 = now_(), aud = [];
      for (var i2 = 1; i2 < cv2.length; i2++) {
        var cd = String(cv2[i2][0]).trim(); if (codes.indexOf(cd) < 0) continue;
        var was = String(cv2[i2][3]).toUpperCase() === "N" ? "N" : "Y"; if (was === (on ? "Y" : "N")) continue;
        if (on && String(cv2[i2][10] || "")) continue;                 // merged-away customers stay off
        cs2.getRange(i2 + 1, 4).setValue(on ? "Y" : "N");
        aud.push([at2, user.nm, "Customer", "", cd, "active", was, on ? "Y" : "N", why]);
      }
      if (aud.length) { var as2 = sheet_("Audit"); as2.getRange(as2.getLastRow() + 1, 1, aud.length, 9).setValues(aud); }
      log_(user.nm, on ? "Customers switched on" : "Customers switched off", "", "", aud.map(function (x) { return x[4]; }).join(", ") + " · " + why);
    } else if (q.a === "masterCustomerMerge") {         // v21 CR2: merge a duplicate into the customer that stays
      if (!user.admin) return { ok: false, error: "Only the admin can do this." };
      var mr = cusMerge_(String(q.from || ""), String(q.into || ""), String(q.why || "").trim(), user);
      if (!mr.ok) return mr;
      stdMasters_(); return { ok: true, moved: mr.moved, docs: mr.docs, items: L.ITEM_ROWS, customers: cusRows_(), off: activeMaster_() };
    } else if (q.a === "masterCustomerRequest") {       // v21 CR2: anyone else asks the admin for a change
      var rc = String(q.c || "").trim(), rwhy = String(q.why || "").trim();
      if (!cusRows_().some(function (x) { return x[0] === rc; })) return { ok: false, error: "Customer not found." };
      if (!rwhy) return { ok: false, error: "Say what should change and why." };
      var ch = {}; ["nm", "cp", "ph", "em", "ad", "rg", "nt", "on"].forEach(function (f) { if (q[f] != null) ch[f] = q[f]; });
      sheet_("Requests").appendRow(["R" + Date.now(), now_(), user.nm, "Customer", rc, JSON.stringify(ch), rwhy.slice(0, 300), "open", "", "", ""]);
      log_(user.nm, "Customer change requested", "", "", rc + " · " + rwhy);
      return { ok: true, requested: true, items: L.ITEM_ROWS, customers: cusRows_(), off: activeMaster_() };
    } else if (q.a === "masterRequestDecide") {         // admin approves (applies) or rejects a request
      if (!user.admin) return { ok: false, error: "Only the admin can do this." };
      var rs = sheet_("Requests"), rv = rs.getDataRange().getValues(), rrow = 0;
      for (var i3 = 1; i3 < rv.length; i3++) if (String(rv[i3][0]) === String(q.id) && String(rv[i3][7]) === "open") rrow = i3 + 1;
      if (!rrow) return { ok: false, error: "This request is already decided." };
      var rq = rs.getRange(rrow, 1, 1, 11).getValues()[0];
      if (q.ok) {
        var body = JSON.parse(String(rq[5] || "{}")); body.c = String(rq[4]); body.why = "Request from " + rq[2] + ": " + rq[6]; body.force = !!q.force;
        var ar = cusSave_(body, user); if (!ar.ok) return ar;
      }
      rs.getRange(rrow, 8, 1, 4).setValues([[q.ok ? "approved" : "rejected", user.nm, now_(), String(q.note || "")]]);
      log_(user.nm, q.ok ? "Request approved" : "Request rejected", "", "", rq[4] + " from " + rq[2]);
    } else if (q.a === "masterCustomerHistory") {
      var hc = String(q.c || "");
      return { ok: true, hist: sheet_("Audit").getDataRange().getValues().slice(1).filter(function (r) { return String(r[2]) === "Customer" && String(r[4]) === hc; })
        .map(function (r) { return [at_(r[0]), String(r[1]), String(r[5]), String(r[6]), String(r[7]), String(r[8])]; }).reverse() };
    } else return { ok: false, error: "Unknown request." };
  } finally { lock.releaseLock(); }
  stdMasters_();
  return { ok: true, items: L.ITEM_ROWS, customers: cusRows_(), off: activeMaster_() };
}

// v20: the new responsibilities, set once by setup. Only the Forms cell of these five people changes (and Sinidu's role
// title); anyone missing is added. Every other user stays exactly as they are.
// Dec 2026 (Tadele): Dr. Gebeyehu enters Ante Mortem only. Applied once (Settings "v23roles"): Forms = am, not admin.
// After that the Users sheet is the place to change it again.
function roles23_(us) {
  if (settingsRaw_("v23roles")) return;
  var v = us.getDataRange().getValues(), done = [];
  for (var i = 1; i < v.length; i++) {
    if (!/gebeyehu/i.test(String(v[i][0]) + " " + String(v[i][1]))) continue;
    if (String(v[i][4]).trim().toLowerCase() !== "am") { done.push(String(v[i][1]) + ": forms " + (String(v[i][4]).trim() || "none") + " \u2192 am"); us.getRange(i + 1, 5).setValue("am"); }
    if (yes_(v[i][6])) { done.push(String(v[i][1]) + ": admin \u2192 no"); us.getRange(i + 1, 7).setValue("no"); }
  }
  done.forEach(function (d) { log_("setup", "Role changed (v23)", "", "", d); });
  setSetting_("v23roles", now_());
}
function roles20_(us) {
  if (settingsRaw_("v20roles")) return;
  var want = [[/getamesay/i, "lv", null, ["getamesay", "Getamesay", "Livestock Availability"]],
    [/robel/i, "order, prod, offal, pack", null, ["robel", "Dr. Robel", "Production Head"]],
    [/sinidu/i, "stock", "Livestock Dispatch", ["sinidu", "Sinidu", "Livestock Dispatch"]],
    [/gebeyehu/i, "am", null, ["gebeyehu", "Dr. Gebeyehu", "Ante Mortem"]],
    [/tekeste/i, "am", null, ["tekeste", "Dr. Tekeste", "Ante Mortem"]]];
  var v = us.getDataRange().getValues(), pins = {}, done = [];
  for (var i = 1; i < v.length; i++) pins[String(v[i][3])] = 1;
  want.forEach(function (w) {
    var found = false;
    for (var i = 1; i < v.length; i++) {
      if (!String(v[i][0]).trim() || !(w[0].test(String(v[i][0])) || w[0].test(String(v[i][1])))) continue;
      found = true;
      if (String(v[i][4]).trim() !== w[1]) { us.getRange(i + 1, 5).setValue(w[1]); done.push(String(v[i][1]) + ": " + (String(v[i][4]).trim() || "none") + " \u2192 " + w[1]); }
      if (w[2] && String(v[i][2]).trim() !== w[2]) us.getRange(i + 1, 3).setValue(w[2]);
    }
    if (!found) {
      var pin; do { pin = String(1000 + Math.floor(Math.random() * 9000)); } while (pins[pin]); pins[pin] = 1;
      us.appendRow([w[3][0], w[3][1], w[3][2], pin, w[1], "yes", "no", "yes"]);
      done.push(w[3][1] + " added (" + w[1] + ")");
    }
  });
  done.forEach(function (d) { log_("setup", "Role changed (v20)", "", "", d); });
  setSetting_("v20roles", now_());
}
// items and customers the admin switched off in the master sheets (active = N)
function activeMaster_() {
  var off = {};
  ["item_master", "customer_master"].forEach(function (n) {
    var sh = rcSheet_(n); if (!sh) return;                // 41.3: the read already made for this request, or the ready copy
    var v = sh.lastRow ? sh.rng(1, 1, sh.lastRow, sh.lastCol) : [[""]], col = n === "item_master" ? 8 : 3;
    for (var i = 1; i < v.length; i++) if (String(v[i][col]).trim().toUpperCase() === "N") off[String(v[i][0]).trim()] = 1;
  });
  return off;
}

// ---------------------------------------------------------------- web entry points
function doGet() { return json_({ ok: true, server: "LUNA Ops", v: VERSION, t: today_() }); }

function doPost(e) {
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    upgrade_();
    rcStart_(q.a);        // 41.2: opening the app may read the ready copy
    stdMasters_();
    if (q.a === "people") { var nc0 = noticeCfg_(); return json_({ ok: true, people: people_(), notice: nc0.on ? { date: nc0.date } : null }); }
    var user = auth_(q);
    if (user.error) return json_({ ok: false, error: user.error, auth: true });
    if (q.a === "ctx") { if (q.av) apkSeen_(user, String(q.av)); var cx0 = ctx_(user, loadData_()); try { cx0.notice = noticeFor_(user); } catch (eN) {} try { cx0.sup = supBadge_(user); } catch (eS) {} return json_({ ok: true, ctx: cx0 }); }
    if (/^notice/.test(q.a)) return json_(notice_(q, user));
    if (q.a === "supAnnSave" || q.a === "supKbSave") return json_(supAdm_(q, user));
    if (/^sup[A-Z]/.test(q.a)) return json_(sup_(q, user));
    if (q.a === "save") return json_(save_(q, user));
    if (q.a === "export") return json_(export_(q, user));
    if (q.a === "pin") return json_(pin_(q, user));
    if (q.a === "trainDone") return json_(trainDone_(q, user));
    if (q.a === "brief") return json_(brief_(q, user));
    if (/^wk[A-Z]/.test(q.a)) return json_(wk_(q, user));
    if (/^mnote/.test(q.a)) return json_(mnote_(q, user));
    if (/^ca[A-Z]/.test(q.a)) return json_(ca_(q, user));
    if (/^msg/.test(q.a)) return json_(msg_(q, user));
    if (/^call/.test(q.a)) return json_(call_(q, user));
    if (/^master/.test(q.a)) return json_(master_(q, user));
    if (/^mm[A-Z]/.test(q.a)) return json_(mm_(q, user));
    if (/^fs[A-Z]/.test(q.a)) return json_(fs_(q, user));
    if (/^svt[A-Z]/.test(q.a)) return json_(svt_(q, user));
    if (/^srv[A-Z]/.test(q.a)) return json_(srv_(q, user));
    if (/^rc[A-Z]/.test(q.a)) return json_(rc_(q, user));
    if (/^admin/.test(q.a)) return json_(user.admin ? admin_(q, user) : { ok: false, error: "Only the admin can do this." });
    return json_({ ok: false, error: "Unknown request." });
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    if (/DriveApp|MailApp|ScriptApp|auth\/drive|permission|authori/i.test(msg)) return json_({ ok: false, error: "The server needs one more permission for photos, videos and voice notes. Admin: open the Google Sheet, Extensions > Apps Script, choose setup and click Run, allow access, then Deploy > Manage deployments > New version." });
    return json_({ ok: false, error: "Server error: " + msg });
  } finally {
    try { rcEnd_(q && q.a); } catch (eR) {}     // 41.2: a request that may have written marks the ready copy old
    RC_ = null;
  }
}
// 41.2: an edit typed into one of the seven sheets in Google Sheets marks the ready copy old
function onEdit(e) {
  try { var n = e && e.range && e.range.getSheet().getName(); if (RC_SHEETS_.indexOf(n) >= 0) rcBump_("edited in the sheet: " + n); } catch (x) {}
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function today_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd"); }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm"); }
function iso_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, "yyyy-MM-dd") : String(v == null ? "" : v).trim(); }
function at_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, "yyyy-MM-dd HH:mm") : String(v == null ? "" : v).trim(); }
function yes_(v) { return /^(y|yes|true|1|✓|ok)$/i.test(String(v == null ? "" : v).trim()); }

// ---------------------------------------------------------------- users and PIN
function forms_(v, admin) {
  if (admin) return Object.keys(L.KINDS);
  var s = String(v || "").toLowerCase(), out = [];
  if (/\ball\b/.test(s)) return Object.keys(L.KINDS);
  var alias = { lv: "lv", livestock: "lv", available: "lv", am: "am", ante: "am", antemortem: "am", mortem: "am",
    order: "order", reservation: "order", prod: "prod", actual: "prod", production: "prod", stock: "stock", dispatch: "stock",
    offal: "offal", yield: "offal", pack: "pack", packing: "pack", stockinet: "pack", polysheet: "pack", pm: "pm", post: "pm", postmortem: "pm" };
  s.split(/[^a-z]+/).forEach(function (w) { var k = alias[w]; if (k && out.indexOf(k) < 0) out.push(k); });
  if (out.indexOf("am") >= 0 && out.indexOf("pm") < 0) out.push("pm");     // Dec 2026: the ante mortem veterinarians also do the post mortem
  return ["lv", "am", "order", "prod", "pm", "stock", "offal", "pack"].filter(function (k) { return out.indexOf(k) >= 0; });
}

function users_(fresh) {                 // fresh: read the sheet even when the ready copy is on (sign-in always does)
  var v = fresh ? sheet_("Users").getDataRange().getValues() : vals_("Users"), out = [];
  for (var i = 1; i < v.length; i++) {
    var u = String(v[i][0] || "").trim().toLowerCase().replace(/^@/, "");
    if (!u) continue;
    var admin = yes_(v[i][6]);
    out.push({ u: u, nm: String(v[i][1] || u), r: String(v[i][2] || ""), pin: String(v[i][3] == null ? "" : v[i][3]).trim(),
      k: forms_(v[i][4], admin), xl: admin || yes_(v[i][5]), admin: admin, active: yes_(v[i][7]), row: i + 1,
      email: String(v[i][8] || "").trim(), mgr: admin || /manager/i.test(String(v[i][2] || "")),
      fin: admin || /\bfin(ance)?\b/i.test(String(v[i][4] || "")), finHead: admin || (/\bfin(ance)?\b/i.test(String(v[i][4] || "")) && FIN_HEAD_ROLE_.test(String(v[i][2] || ""))),
      sales: admin || /\bsales\b/i.test(String(v[i][4] || "")),
      svt: admin || /\b(svc|service)\b/i.test(String(v[i][4] || "")),
      sup: admin || /\bsupport\b/i.test(String(v[i][4] || "")), mm: admin || /\b(mm|materials?)\b/i.test(String(v[i][4] || "")), mmHead: admin || (/\b(mm|materials?)\b/i.test(String(v[i][4] || "")) && MM_HEAD_ROLE_.test(String(v[i][2] || ""))) });
  }
  return out;
}

// 40.0 (Tadele): the official system notice. Every user sees it on opening the app until they acknowledge it; each
// acknowledgment is kept in the sheet "NoticeAck" (user, name, date and time). The admin edits the text and the date
// in Settings "notice"; a new version asks everyone again. Nothing here stops the hosting or deletes any data.
var NOTICE_DEF_ = { id: "hosting-2026-12-31-v2", on: true, date: "2026-12-31", kicker: "LUNA OPS · OFFICIAL NOTICE",
  title: "IMPORTANT SYSTEM NOTICE",
  body: "Dear Users,\n\nThe current cloud hosting service will be permanently discontinued on **December 31, 2026**.\n\n" +
    "This decision follows an assessment of low user engagement, limited adoption, and insufficient utilization, which no longer justify the continued cost and maintenance of the cloud hosting infrastructure.\n\n" +
    "**Effective January 1, 2027, the application will operate exclusively through local server infrastructure.** Cloud access will cease.\n\n" +
    "All users are expected to take note and prepare for this transition.\n\nThank you for your cooperation.",
  sign: "", signSub: "" };
function noticeCfg_() {
  var o = {}; try { o = JSON.parse(settingsRaw_("notice") || "{}") || {}; } catch (e) { o = {}; }
  var c = {}; Object.keys(NOTICE_DEF_).forEach(function (k) { c[k] = o[k] !== undefined && o[k] !== null && (o[k] !== "" || k === "sign" || k === "signSub") ? o[k] : NOTICE_DEF_[k]; });
  c.on = o.on === false ? false : true; if (!L.isISO(c.date)) c.date = NOTICE_DEF_.date;
  if (o.at) c.at = o.at; if (o.by) c.by = o.by;
  return c;
}
function noticeAcks_(id) {
  var v = vals_("NoticeAck"), out = [];
  for (var i = 1; i < v.length; i++) if (String(v[i][3]) === id) out.push({ at: at_(v[i][0]), u: String(v[i][1]), nm: String(v[i][2]) });
  return out;
}
function noticeFor_(user) {
  var c = noticeCfg_(); if (!c.on) return { on: false };
  var mine = noticeAcks_(c.id).filter(function (a) { return a.u.toLowerCase() === String(user.u).toLowerCase(); })[0];
  return { on: true, id: c.id, date: c.date, kicker: c.kicker, title: c.title, body: c.body, sign: c.sign, signSub: c.signSub, acked: !!mine, ackAt: mine ? mine.at : "", t: today_() };
}
function notice_(q, user) {
  var c = noticeCfg_();
  if (q.a === "noticeAck") {
    if (!c.on || String(q.id || "") !== c.id) return { ok: false, error: "This notice has changed. Open the app again." };
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var had = noticeAcks_(c.id).filter(function (a) { return a.u.toLowerCase() === String(user.u).toLowerCase(); })[0];
      if (had) return { ok: true, at: had.at };
      var at = now_(); sheet_("NoticeAck").appendRow([at, user.u, user.nm, c.id]); log_(user.nm, "Acknowledged", "System notice", "", c.id);
      return { ok: true, at: at };
    } finally { lock.releaseLock(); }
  }
  if (!user.admin) return { ok: false, error: "Only the admin can do this." };
  if (q.a === "noticeList") {
    var acks = noticeAcks_(c.id), by = {}; acks.forEach(function (a) { by[a.u.toLowerCase()] = a; });
    var us = users_().filter(function (u) { return u.active; }).map(function (u) { var a = by[String(u.u).toLowerCase()]; return { u: u.u, nm: u.nm, r: u.r || "", at: a ? a.at : "" }; });
    return { ok: true, cfg: c, users: us, n: acks.length };
  }
  if (q.a === "noticeSet") {
    var d = String(q.date || ""), tt = String(q.title || "").trim().slice(0, 200), bd = String(q.body || "").trim().slice(0, 6000);
    if (!L.isISO(d)) return { ok: false, error: "Choose the date." };
    if (!tt || !bd) return { ok: false, error: "The title and the text are needed." };
    var nx = { on: q.on !== false, date: d, kicker: String(q.kicker || NOTICE_DEF_.kicker).slice(0, 80), title: tt, body: bd, sign: String(q.sign == null ? c.sign : q.sign).slice(0, 80), signSub: String(q.signSub == null ? c.signSub : q.signSub).slice(0, 80),
      id: q.again ? "n-" + now_().replace(/\D/g, "") : c.id, at: now_(), by: user.nm };
    setSetting_("notice", JSON.stringify(nx)); log_(user.nm, "Saved", "System notice", d, q.again ? "new version, everyone asks again" : "edited");
    return { ok: true, cfg: noticeCfg_() };
  }
  return { ok: false, error: "Unknown request." };
}
// 41.0 (Tadele): the Support & Assistance Center. Every person can ask, report an issue (a ticket with a reference
// number), send a suggestion, read the announcements and write to the support team; the person, the role and the
// screen they were on come with every request. The support team (the super admin, and anyone with "support" in the
// Forms column of Users) answers, assigns, escalates and resolves, and sees the dashboard. Every change is a line in
// SupMsgs (the history and the audit trail). Nothing here sends an email: alerts are in-app only.
var SUP_TYPES_ = { issue: "TKT", feedback: "FBK", contact: "MSG" };
var SUP_PRI_ = ["Low", "Medium", "High", "Critical"];
var SUP_SLA_ = { Low: 168, Medium: 72, High: 24, Critical: 4 };        // hours to resolve before a ticket counts as overdue
var SUP_ST_ = { issue: ["Open", "In progress", "Pending", "Resolved", "Closed"], contact: ["Open", "In progress", "Pending", "Resolved", "Closed"], feedback: ["Open", "Under review", "Planned", "Implemented", "Declined"] };
var SUP_DONE_ = /^(Resolved|Closed|Implemented|Declined)$/;
var SUP_CATS_ = { issue: ["App not working", "Data entry", "Wrong figures", "Reports", "Login and PIN", "Sync and internet", "Notifications", "Other"],
  feedback: ["Improvement idea", "New feature", "Ease of use", "Report content", "Compliment", "Other"], contact: ["General question", "Access and permissions", "Training", "Other"] };
var SUP_ANN_K_ = ["Update", "Maintenance", "Alert"];
function supStaff_() { return users_().filter(function (u) { return u.active && u.sup; }); }
function supTxt_(v, n) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n); }
function supT_(s) { var m = String(s || "").match(/^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN; }
function supHrs_(a, b) { var x = supT_(a), y = supT_(b); return isNaN(x) || isNaN(y) ? null : Math.max(0, (y - x) / 3600000); }
function supRows_() {
  var v = vals_("SupTickets"), out = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i]; if (!r[0]) continue;
    out.push({ ref: String(r[0]), type: String(r[1]), at: at_(r[2]), u: String(r[3]), nm: String(r[4]), r: String(r[5] || ""), mod: String(r[6] || ""), cat: String(r[7] || ""),
      pri: String(r[8] || "Medium"), subj: String(r[9] || ""), st: String(r[10] || "Open"), as: String(r[11] || ""), esc: String(r[12] || ""), up: at_(r[13]), res: at_(r[14]),
      rate: Number(r[15]) || 0, rnote: String(r[16] || ""), dev: String(r[17] || ""), last: String(r[18] || ""), useen: at_(r[19]), sseen: at_(r[20]), row: i + 1 });
  }
  return out;
}
function supMsgs_(ref) {
  var v = vals_("SupMsgs"), out = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i]; if (!r[0] || (ref && String(r[1]) !== ref)) continue;
    out.push({ id: String(r[0]), ref: String(r[1]), at: at_(r[2]), u: String(r[3]), nm: String(r[4]), k: String(r[5]), t: String(r[6] || ""), f: String(r[7] || ""), mime: String(r[8] || "") });
  }
  return out;
}
function supWrite_(t) {
  sheet_("SupTickets").getRange(t.row, 1, 1, HEAD.SupTickets.length).setValues([[t.ref, t.type, t.at, t.u, t.nm, t.r, t.mod, t.cat, t.pri, t.subj, t.st, t.as, t.esc, t.up, t.res, t.rate || "", t.rnote, t.dev, t.last, t.useen, t.sseen]]);
  rcTouch_("support ticket " + t.ref);
}
function supMsg_(ref, user, k, text, file, mime) {
  var id = "m" + Date.now() + Math.floor(Math.random() * 1000);
  sheet_("SupMsgs").appendRow([id, ref, now_(), user ? user.u : "system", user ? user.nm : "LUNA OPS", k, String(text || "").slice(0, 4000), file || "", mime || ""]);
  rcTouch_("support message");
  return id;
}
function supRef_(type) {
  var ym = now_().slice(2, 4) + now_().slice(5, 7), max = 0;
  supRows_().forEach(function (t) { var m = t.ref.match(/^[A-Z]+-(\d{4})-(\d+)$/); if (m && m[1] === ym) max = Math.max(max, +m[2]); });
  return SUP_TYPES_[type] + "-" + ym + "-" + ("000" + (max + 1)).slice(-4);
}
function supShot_(q, user) {         // a screenshot or photo: kept in the LUNA Media folder on Drive, like the team photos
  if (!q.b64) return { f: "", mime: "" };
  var mime = String(q.mime || "").split(";")[0];
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return { err: "The screenshot must be a picture (JPG, PNG or WEBP)." };
  if (String(q.b64).length > 9000000) return { err: "The screenshot is too large. Choose a smaller picture." };
  try {
    var name = now_().replace(/[: ]/g, "-") + "_" + user.u + "_support." + { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime];
    return { f: mediaFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(q.b64), mime, name)).getId(), mime: mime };
  } catch (e) { return { f: "", mime: "", lost: true }; }
}
function supSee_(t, user) { return t.u === user.u || user.sup; }
function supOverdue_(t, now) { if (SUP_DONE_.test(t.st) || t.type === "feedback") return false; var h = supHrs_(t.at, now); return h !== null && h > (SUP_SLA_[t.pri] || 72); }
function supUnread_(t, user, msgs) {       // a staff answer the person has not opened yet, or a new message for the team
  var mine = t.u === user.u;
  return msgs.some(function (m) { return m.ref === t.ref && m.k === "reply" && (mine ? m.u !== user.u && m.at > (t.useen || "") : m.u === t.u && m.at > (t.sseen || "")); });
}
function supPub_(t, msgs, staff) {          // a ticket as the app shows it (internal notes only for the team)
  var names = {}; users_().forEach(function (u) { names[u.u] = u.nm; });
  return { ref: t.ref, type: t.type, at: t.at, u: t.u, nm: t.nm, r: t.r, mod: t.mod, cat: t.cat, pri: t.pri, subj: t.subj, st: t.st, as: t.as, asNm: t.as ? names[t.as] || t.as : "",
    esc: t.esc, up: t.up, res: t.res, rate: t.rate, rnote: t.rnote, dev: staff ? t.dev : "", sla: SUP_SLA_[t.pri] || 72,
    msgs: msgs ? msgs.filter(function (m) { return staff || m.k !== "note"; }).map(function (m) { return { id: m.id, at: m.at, u: m.u, nm: m.nm, k: m.k, t: m.t, img: !!m.f, staff: m.u !== t.u && m.u !== "system" }; }) : undefined };
}
function supAnn_(all) {
  var v = vals_("SupAnn"), out = [], t = today_();
  for (var i = 1; i < v.length; i++) {
    var r = v[i]; if (!r[0]) continue;
    var a = { id: String(r[0]), at: at_(r[1]), by: String(r[2] || ""), k: String(r[3] || "Update"), title: String(r[4] || ""), text: String(r[5] || ""), from: iso_(r[6]), until: iso_(r[7]), on: yes_(r[8]), pin: yes_(r[9]), row: i + 1 };
    a.live = a.on && (!a.from || a.from <= t) && (!a.until || a.until >= t);
    if (all || a.live) out.push(a);
  }
  return out.reverse();
}
function supKb_() {
  var v = sheet_("SupKb").getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) { var r = v[i]; if (!r[0]) continue; out.push({ id: String(r[0]), cat: String(r[1] || ""), title: String(r[2] || ""), body: String(r[3] || ""), tags: String(r[4] || ""), on: yes_(r[5]), up: at_(r[6]), by: String(r[7] || ""), row: i + 1 }); }
  return out;
}
function supBadge_(user) {                   // the small count on the support button (in ctx)
  var ts = supRows_(), msgs = supMsgs_(), n = 0, sn = 0, open = 0, crit = 0;
  ts.forEach(function (t) {
    if (t.u === user.u && supUnread_(t, user, msgs)) n++;
    if (user.sup && t.u !== user.u && !SUP_DONE_.test(t.st)) { open++; if (t.pri === "Critical" || t.esc) crit++; if (supUnread_(t, user, msgs)) sn++; }
  });
  return { staff: !!user.sup, n: n, sn: sn, open: open, crit: crit, ann: supAnn_(false).map(function (a) { return a.id; }) };
}
function supNotify_(list, note) { try { notify_(list, Object.assign({ t: "sup" }, note)); } catch (e) { /* the ticket is saved; only the alert is lost */ } }
function supStats_(ts, msgs, now) {
  var iss = ts.filter(function (t) { return t.type !== "feedback"; }), fb = ts.filter(function (t) { return t.type === "feedback"; });
  var by = function (list, key) { var o = {}; list.forEach(function (t) { var k = t[key] || "(none)"; o[k] = (o[k] || 0) + 1; }); return Object.keys(o).map(function (k) { return { k: k, n: o[k] }; }).sort(function (a, b) { return b.n - a.n; }); };
  var avg = function (a) { return a.length ? Math.round(a.reduce(function (s, x) { return s + x; }, 0) / a.length * 10) / 10 : null; };
  var resH = [], firstH = [], perPri = {}, perAg = {};
  SUP_PRI_.forEach(function (p) { perPri[p] = { p: p, n: 0, open: 0, res: [], over: 0 }; });
  iss.forEach(function (t) {
    var pp = perPri[t.pri] || perPri.Medium; pp.n++;
    if (SUP_DONE_.test(t.st)) { var h = supHrs_(t.at, t.res || t.up); if (h !== null) { resH.push(h); pp.res.push(h); } } else pp.open++;
    if (supOverdue_(t, now)) pp.over++;
    var fr = msgs.filter(function (m) { return m.ref === t.ref && m.k === "reply" && m.u !== t.u; })[0]; if (fr) { var h2 = supHrs_(t.at, fr.at); if (h2 !== null) firstH.push(h2); }
    if (t.as) { var a = perAg[t.as] = perAg[t.as] || { u: t.as, n: 0, done: 0, res: [], rate: [] }; a.n++; if (SUP_DONE_.test(t.st)) { a.done++; var h3 = supHrs_(t.at, t.res || t.up); if (h3 !== null) a.res.push(h3); } if (t.rate) a.rate.push(t.rate); }
  });
  var names = {}; users_().forEach(function (u) { names[u.u] = u.nm; });
  var cutoff = Date.UTC(+now.slice(0, 4), +now.slice(5, 7) - 1, +now.slice(8, 10)) - 90 * 86400000, rec = {};
  iss.forEach(function (t) { if (supT_(t.at) < cutoff) return; var k = (t.mod || "General") + " · " + (t.cat || "Other"); (rec[k] = rec[k] || []).push(t.ref); });
  var rated = iss.filter(function (t) { return t.rate; }), fbs = fb.filter(function (t) { return t.rate; });
  return {
    total: iss.length, open: iss.filter(function (t) { return /^(Open|In progress)$/.test(t.st); }).length, pending: iss.filter(function (t) { return t.st === "Pending"; }).length,
    resolved: iss.filter(function (t) { return SUP_DONE_.test(t.st); }).length, over: iss.filter(function (t) { return supOverdue_(t, now); }).length,
    esc: iss.filter(function (t) { return t.esc && !SUP_DONE_.test(t.st); }).length, unassigned: iss.filter(function (t) { return !t.as && !SUP_DONE_.test(t.st); }).length,
    avgRes: avg(resH), avgFirst: avg(firstH),
    pri: SUP_PRI_.map(function (p) { var x = perPri[p]; return { p: p, n: x.n, open: x.open, over: x.over, avg: avg(x.res), sla: SUP_SLA_[p] }; }),
    cat: by(iss, "cat"), mod: by(iss, "mod"), type: by(ts, "type"),
    rec: Object.keys(rec).filter(function (k) { return rec[k].length >= 2; }).map(function (k) { return { k: k, n: rec[k].length, refs: rec[k].slice(-5) }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8),
    agents: Object.keys(perAg).map(function (k) { var a = perAg[k]; return { u: a.u, nm: names[a.u] || a.u, n: a.n, done: a.done, avg: avg(a.res), rate: avg(a.rate) }; }),
    fb: { n: fb.length, open: fb.filter(function (t) { return !SUP_DONE_.test(t.st); }).length, stars: avg(fbs.map(function (t) { return t.rate; })), cat: by(fb, "cat"), st: by(fb, "st") },
    rating: { n: rated.length, avg: avg(rated.map(function (t) { return t.rate; })), good: rated.filter(function (t) { return t.rate >= 4; }).length }
  };
}
function supTick_() {                        // every hour: open tickets past their resolution time are escalated once
  var now = now_(), ts = supRows_(), staff = null, n = 0;
  ts.forEach(function (t) {
    if (!supOverdue_(t, now) || /overdue/.test(t.esc)) return;
    t.esc = t.esc ? t.esc + ", overdue" : "overdue"; t.up = now; supWrite_(t);
    supMsg_(t.ref, null, "escalate", "Escalated automatically: not resolved within " + (SUP_SLA_[t.pri] || 72) + " hours (" + t.pri + " priority).");
    staff = staff || supStaff_(); supNotify_(t.as ? staff.filter(function (u) { return u.u === t.as || u.admin; }) : staff, { ref: t.ref, title: "Overdue support ticket", text: t.ref + " · " + t.subj, pri: "high" }); n++;
  });
  if (n) log_("Server", "Support escalation", "", "", n + " overdue ticket(s)");
  return n;
}
function sup_(q, user) {
  var now = now_();
  if (q.a === "supData") {                   // what the person sees: their own requests, the announcements, the articles, the team
    var ts = supRows_(), msgs = supMsgs_(), mine = ts.filter(function (t) { return t.u === user.u; }).reverse();
    return { ok: true, me: { u: user.u, nm: user.nm, r: user.r, staff: !!user.sup }, mine: mine.map(function (t) { var p = supPub_(t); p.unread = supUnread_(t, user, msgs); return p; }),
      ann: supAnn_(false), kb: supKb_().filter(function (k) { return user.sup || k.on; }), agents: supStaff_().map(function (u) { return { u: u.u, nm: u.nm, r: u.r }; }),
      cats: SUP_CATS_, pri: SUP_PRI_, sla: SUP_SLA_, st: SUP_ST_, annK: SUP_ANN_K_, t: now };
  }
  if (q.a === "supGet") {
    var t = supRows_().filter(function (x) { return x.ref === String(q.ref || ""); })[0];
    if (!t || !supSee_(t, user)) return { ok: false, error: "This request cannot be opened." };
    if (t.u === user.u) t.useen = now; else t.sseen = now;
    supWrite_(t);
    var p = supPub_(t, supMsgs_(t.ref), !!user.sup);
    p.over = supOverdue_(t, now);
    return { ok: true, tkt: p, staff: !!user.sup, agents: user.sup ? supStaff_().map(function (u) { return { u: u.u, nm: u.nm }; }) : [] };
  }
  if (q.a === "supMedia") {
    var mm = supMsgs_().filter(function (m) { return m.id === String(q.id || ""); })[0], tt = mm && supRows_().filter(function (x) { return x.ref === mm.ref; })[0];
    if (!mm || !mm.f || !tt || !supSee_(tt, user) || (mm.k === "note" && !user.sup)) return { ok: false, error: "This picture cannot be opened." };
    return { ok: true, mime: mm.mime, b64: Utilities.base64Encode(DriveApp.getFileById(mm.f).getBlob().getBytes()) };
  }
  if (q.a === "supDash") {
    if (!user.sup) return { ok: false, error: "Only the support team can open the dashboard." };
    var all = supRows_(), ms = supMsgs_();
    return { ok: true, stats: supStats_(all, ms, now), list: all.slice().reverse().map(function (t) { var p = supPub_(t); p.over = supOverdue_(t, now); p.unread = supUnread_(t, user, ms); return p; }),
      ann: supAnn_(true), kb: supKb_(), agents: supStaff_().map(function (u) { return { u: u.u, nm: u.nm, r: u.r }; }), t: now };
  }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (q.a === "supNew") {
      var type = SUP_TYPES_[q.type] ? q.type : "", subj = supTxt_(q.subj, 140), text = supTxt_(q.text, 4000);
      if (!type) return { ok: false, error: "Choose what you want to send." };
      if (!subj) return { ok: false, error: type === "feedback" ? "Give your suggestion a short title." : "Write a short subject." };
      if (!text) return { ok: false, error: "Write a few words about it." };
      var pri = type === "issue" && SUP_PRI_.indexOf(q.pri) >= 0 ? q.pri : type === "feedback" ? "Low" : "Medium";
      var cat = SUP_CATS_[type].indexOf(q.cat) >= 0 ? q.cat : SUP_CATS_[type][SUP_CATS_[type].length - 1];
      var staff = supStaff_(), to = type === "contact" && q.to ? staff.filter(function (u) { return u.u === String(q.to); })[0] : null;
      if (type === "contact" && q.to && !to) return { ok: false, error: "Choose a person from the support team." };
      var shot = supShot_(q, user); if (shot.err) return { ok: false, error: shot.err };
      var ref = supRef_(type), rate = type === "feedback" ? Math.max(0, Math.min(5, Math.round(Number(q.stars) || 0))) : 0;
      var t2 = { ref: ref, type: type, at: now, u: user.u, nm: user.nm, r: user.r || "", mod: supTxt_(q.mod, 60) || "General", cat: cat, pri: pri, subj: subj, st: "Open", as: to ? to.u : "",
        esc: pri === "Critical" ? "critical" : "", up: now, res: "", rate: rate, rnote: "", dev: supTxt_(q.dev, 160), last: user.u, useen: now, sseen: "" };
      sheet_("SupTickets").appendRow([t2.ref, t2.type, t2.at, t2.u, t2.nm, t2.r, t2.mod, t2.cat, t2.pri, t2.subj, t2.st, t2.as, t2.esc, t2.up, t2.res, t2.rate || "", t2.rnote, t2.dev, t2.last, t2.useen, t2.sseen]);
      supMsg_(ref, user, "reply", text, shot.f, shot.mime);
      supMsg_(ref, null, "created", ({ issue: "Issue reported", feedback: "Suggestion received", contact: "Message to the support team" })[type] + " from " + user.nm + (user.r ? " (" + user.r + ")" : "") + " on " + t2.mod + (type === "issue" ? " · " + pri + " priority" : "") + (to ? " · for " + to.nm : "") + ".");
      if (pri === "Critical") supMsg_(ref, null, "escalate", "Escalated at once: critical priority.");
      log_(user.nm, "Support " + type, "", "", ref);
      var who = to ? staff.filter(function (u) { return u.u === to.u || u.admin; }) : staff;
      supNotify_(who.filter(function (u) { return u.u !== user.u; }), { ref: ref, title: pri === "Critical" ? "Critical issue reported" : ({ issue: "New issue", feedback: "New suggestion", contact: "New support message" })[type], text: user.nm + ": " + subj, pri: pri === "Critical" || pri === "High" ? "high" : "normal" });
      return { ok: true, ref: ref, shotLost: !!shot.lost };
    }
    var tk = supRows_().filter(function (x) { return x.ref === String(q.ref || ""); })[0];
    if (!tk || !supSee_(tk, user)) return { ok: false, error: "This request cannot be found." };
    var owner = users_().filter(function (u) { return u.u === tk.u; }), staffNow = function () { return supStaff_().filter(function (u) { return u.u !== user.u && (!tk.as || u.u === tk.as || u.admin); }); };
    if (q.a === "supReply") {
      var note = !!q.note && !!user.sup, tx = supTxt_(q.text, 4000);
      if (!tx && !q.b64) return { ok: false, error: "Write your message." };
      if (SUP_DONE_.test(tk.st) && tk.type !== "feedback" && !user.sup) return { ok: false, error: "This request is closed. Reopen it to write again." };
      var sh2 = supShot_(q, user); if (sh2.err) return { ok: false, error: sh2.err };
      supMsg_(tk.ref, user, note ? "note" : "reply", tx || "(picture)", sh2.f, sh2.mime);
      tk.up = now; tk.last = user.u;
      if (tk.u === user.u) { tk.useen = now; if (tk.st === "Pending") { tk.st = "Open"; supMsg_(tk.ref, null, "status", "Status: Open (the person answered)."); } }
      else { tk.sseen = now; if (!note && tk.st === "Open" && tk.type !== "feedback") { tk.st = "In progress"; supMsg_(tk.ref, user, "status", "Status: In progress."); } if (!tk.as && !note) tk.as = user.u; }
      supWrite_(tk);
      if (!note) { if (tk.u === user.u) supNotify_(staffNow(), { ref: tk.ref, title: "Reply on " + tk.ref, text: user.nm + ": " + (tx || "a picture").slice(0, 100) }); else supNotify_(owner, { ref: tk.ref, title: "Support answered " + tk.ref, text: (tx || "a picture").slice(0, 100) }); }
      return { ok: true };
    }
    if (q.a === "supRate") {
      if (tk.u !== user.u) return { ok: false, error: "Only the person who sent it can rate it." };
      if (!SUP_DONE_.test(tk.st)) return { ok: false, error: "You can rate it once it is resolved." };
      var s = Math.round(Number(q.stars)); if (!(s >= 1 && s <= 5)) return { ok: false, error: "Choose 1 to 5 stars." };
      tk.rate = s; tk.rnote = supTxt_(q.note, 400); tk.up = now; supWrite_(tk);
      supMsg_(tk.ref, user, "rating", s + " of 5" + (tk.rnote ? ": " + tk.rnote : ""));
      return { ok: true };
    }
    if (q.a === "supReopen") {
      if (tk.u !== user.u && !user.sup) return { ok: false, error: "Only the person who sent it can reopen it." };
      if (!SUP_DONE_.test(tk.st)) return { ok: true };
      tk.st = "Open"; tk.res = ""; tk.up = now; supWrite_(tk); supMsg_(tk.ref, user, "status", "Reopened" + (q.why ? ": " + supTxt_(q.why, 300) : "."));
      supNotify_(staffNow(), { ref: tk.ref, title: "Reopened " + tk.ref, text: tk.subj });
      return { ok: true };
    }
    if (q.a === "supSet") {
      if (!user.sup) return { ok: false, error: "Only the support team can change a request." };
      var ch = [];
      if (q.st && q.st !== tk.st) { if ((SUP_ST_[tk.type] || []).indexOf(q.st) < 0) return { ok: false, error: "Unknown status." }; ch.push(["status", "Status: " + q.st + "."]); tk.st = q.st; tk.res = SUP_DONE_.test(q.st) ? now : ""; }
      if (q.pri && q.pri !== tk.pri) { if (SUP_PRI_.indexOf(q.pri) < 0) return { ok: false, error: "Unknown priority." }; ch.push(["priority", "Priority: " + tk.pri + " → " + q.pri + "."]); tk.pri = q.pri; if (q.pri === "Critical" && !/critical/.test(tk.esc)) { tk.esc = tk.esc ? tk.esc + ", critical" : "critical"; ch.push(["escalate", "Escalated: critical priority."]); } }
      if (q.cat && q.cat !== tk.cat) { if ((SUP_CATS_[tk.type] || []).indexOf(q.cat) < 0) return { ok: false, error: "Unknown category." }; ch.push(["category", "Category: " + q.cat + "."]); tk.cat = q.cat; }
      if (q.as !== undefined && String(q.as) !== tk.as) {
        var ag = q.as ? supStaff_().filter(function (u) { return u.u === String(q.as); })[0] : null;
        if (q.as && !ag) return { ok: false, error: "Choose a person from the support team." };
        ch.push(["assign", ag ? "Assigned to " + ag.nm + "." : "Unassigned."]); tk.as = ag ? ag.u : "";
        if (ag && ag.u !== user.u) supNotify_([ag], { ref: tk.ref, title: "Assigned to you: " + tk.ref, text: tk.subj, pri: tk.pri === "Critical" || tk.pri === "High" ? "high" : "normal" });
      }
      if (q.esc) { tk.esc = tk.esc ? tk.esc + ", manual" : "manual"; ch.push(["escalate", "Escalated by " + user.nm + (q.why ? ": " + supTxt_(q.why, 300) : ".")]); supNotify_(supStaff_().filter(function (u) { return u.admin && u.u !== user.u; }), { ref: tk.ref, title: "Escalated: " + tk.ref, text: tk.subj, pri: "high" }); }
      if (!ch.length) return { ok: true };
      tk.up = now; tk.sseen = now; tk.last = user.u; supWrite_(tk);
      ch.forEach(function (c) { supMsg_(tk.ref, user, c[0], c[1]); });
      if (q.st) supNotify_(owner.filter(function (u) { return u.u !== user.u; }), { ref: tk.ref, title: tk.ref + " · " + tk.st, text: tk.subj });
      log_(user.nm, "Support change", "", "", tk.ref + ": " + ch.map(function (c) { return c[1]; }).join(" "));
      return { ok: true };
    }
    return { ok: false, error: "Unknown request." };
  } finally { lock.releaseLock(); }
}
function supAdm_(q, user) {                  // announcements and articles (the support team)
  if (!user.sup) return { ok: false, error: "Only the support team can do this." };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (q.a === "supAnnSave") {
      var tt = supTxt_(q.title, 140), bd = supTxt_(q.text, 3000), k = SUP_ANN_K_.indexOf(q.k) >= 0 ? q.k : "Update";
      if (!tt || !bd) return { ok: false, error: "The title and the text are needed." };
      var fr = L.isISO(q.from) ? q.from : today_(), un = L.isISO(q.until) ? q.until : "";
      if (un && un < fr) return { ok: false, error: "The end date is before the start date." };
      var ex = q.id ? supAnn_(true).filter(function (a) { return a.id === String(q.id); })[0] : null, sh = sheet_("SupAnn");
      if (q.id && !ex) return { ok: false, error: "This announcement is no longer there." };
      var row = [ex ? ex.id : "a" + Date.now(), ex ? ex.at : now_(), ex ? ex.by : user.nm, k, tt, bd, fr, un, q.on === false ? "no" : "yes", q.pin ? "yes" : "no"];
      if (ex) sh.getRange(ex.row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
      log_(user.nm, ex ? "Edited announcement" : "Published announcement", "", fr, tt);
      if (!ex && q.on !== false && fr <= today_()) supNotify_(users_().filter(function (u) { return u.active && u.u !== user.u; }), { ann: row[0], title: k === "Alert" ? "Important: " + tt : k === "Maintenance" ? "Maintenance: " + tt : "LUNA OPS update: " + tt, text: bd.slice(0, 120), pri: k === "Alert" ? "high" : "normal" });
      return { ok: true, id: row[0] };
    }
    if (q.a === "supKbSave") {
      var t2 = supTxt_(q.title, 140), b2 = supTxt_(q.body, 6000);
      if (!t2 || !b2) return { ok: false, error: "The title and the steps are needed." };
      var id = supTxt_(q.id, 40) || "kb" + Date.now(), have = supKb_().filter(function (x) { return x.id === id; })[0], sh2 = sheet_("SupKb");
      var r2 = [id, supTxt_(q.cat, 60) || "General", t2, b2, supTxt_(q.tags, 300), q.on === false ? "no" : "yes", now_(), user.nm];
      if (have) sh2.getRange(have.row, 1, 1, r2.length).setValues([r2]); else sh2.appendRow(r2);
      log_(user.nm, have ? "Edited article" : "Added article", "", "", t2);
      return { ok: true, id: id };
    }
    return { ok: false, error: "Unknown request." };
  } finally { lock.releaseLock(); }
}
function people_() {
  return users_().filter(function (u) { return u.active; }).map(function (u) { return { u: u.u, nm: u.nm, r: u.r }; });
}

function auth_(q) {
  var name = String(q.u || "").trim().toLowerCase(), pin = String(q.pin == null ? "" : q.pin).trim();
  var cache = CacheService.getScriptCache(), key = "fail_" + name, fails = Number(cache.get(key) || 0);
  if (fails >= 5) return { error: "Too many wrong PINs. Wait 15 minutes, then try again." };
  var user = users_(true).filter(function (u) { return u.u === name && u.active; })[0];
  var good = user && pin && (user.pin === pin || (/^\d+$/.test(pin) && /^\d+$/.test(user.pin) && Number(user.pin) === Number(pin)));
  if (!good) {
    cache.put(key, String(fails + 1), 900);
    return { error: user ? "Wrong PIN." : "This user is not active. Ask the admin." };
  }
  if (fails) cache.remove(key);
  return user;
}

function pin_(q, user) {
  var p = String(q.newPin || "").trim();
  if (!/^\d{4,6}$/.test(p)) return { ok: false, error: "The PIN must be 4 to 6 digits." };
  sheet_("Users").getRange(user.row, 4).setValue(p);
  return { ok: true };
}

// ---------------------------------------------------------------- data
// 26.0: documents saved together with a form, each with History and Audit like any entry
var SIDE_ = { sl: "Slaughtered heads", rcv: "Deliveries", rm: "Remarks", liv: "Liver inspection", wk: "Weekly production" };
// ---------------------------------------------------------------- 41.2 (Tadele): the ready copy
// Opening the app ("people" and "ctx") used to read the Data sheet, Users and the five master sheets from Google every
// time, and the Data sheet grows every day. The ready copy keeps those seven sheets, exactly as Sheets returns them
// (dates included), compressed in the script cache. Only "people" and "ctx" read from it; every save, correction and
// admin change reads and writes the master sheets as before, and a change marks the ready copy old (a new "generation"),
// so the next open reads the master sheets again and makes a new copy. The Google Sheet is never changed by this.
// Off until the admin switches it on in the Support dashboard. If anything is missing, broken or too big, the server
// reads the master sheets, as before.
var RC_SHEETS_ = ["Data", "Users", "item_master", "customer_master", "offal_master", "pack_master", "pack_item_master",
  "SupTickets", "SupMsgs", "SupAnn", "NoticeAck", "Actions"];          // 41.3: and the sheets of the support count, the notice and the actions
var RC_READ_ = { people: 1, ctx: 1 };                     // the only requests that may read the ready copy
// Requests that never write any of the seven sheets (checked by the tests on every request they make). Any other
// request marks the ready copy old when it ends, whether it changed something or not.
// 41.3: support, notice and action requests that change those sheets are no longer kept (supGet and the hourly escalation
// mark the copy old themselves when they write, through supWrite_ and supMsg_).
var RC_KEEP_ = /^(people|ctx|msg|supGet$|supDash$|supData$|supMedia$|call|noticeList$|mnote|caList$|fs[A-Z]|svt|mm[A-Z]|srv|export$|brief$|trainDone$|wkGet$|masterHistory$|masterCustomerHistory$|admin$|rc[A-Z])/;
var RC_CHUNK_ = 90000, RC_MAX_CHUNKS_ = 80, RC_TTL_ = 21600;
var RC_ = null;                                          // this request: { use, gen, bundle, hit, ms, why }
function rcProps_() { try { return PropertiesService.getScriptProperties(); } catch (e) { return null; } }
function rcBump_(why) {                                  // marks the ready copy old: the next open reads the master sheets
  var p = rcProps_(); if (!p) return;
  try { p.setProperty("rcgen", String(Date.now()) + "-" + Math.floor(Math.random() * 1e6)); if (why) p.setProperty("rcwhy", String(why).slice(0, 80)); } catch (e) {}
}
function rcStart_(a) {
  RC_ = { use: false, gen: "", bundle: null, hit: false, ms: 0, why: "", read: !!RC_READ_[a], memo: {} };
  if (!RC_READ_[a]) return;
  var p = rcProps_(); if (!p) return;
  var all = {}; try { all = p.getProperties() || {}; } catch (e) { return; }
  if (all.rcon !== "1") return;
  RC_.use = true; RC_.gen = String(all.rcgen || "0");
}
function rcEnd_(a) {                                     // after a request: anything that may have written marks the copy old
  if (RC_KEEP_.test(String(a || ""))) return;
  var p = rcProps_(); if (!p) return;
  try { if (p.getProperty("rcon") !== "1") return; } catch (e) { return; }     // off: nothing to mark (switching on starts a new generation)
  try { SpreadsheetApp.flush(); } catch (e) {}
  rcBump_(a);
}
// 41.3: a write outside a request's end (the hourly support escalation, a ticket marked seen): mark the copy old now
function rcTouch_(why) {
  var p = rcProps_(); if (!p) return;
  try { if (p.getProperty("rcon") !== "1") return; } catch (e) { return; }
  try { SpreadsheetApp.flush(); } catch (e) {}
  rcBump_(why);
}
function rcKey_(gen) { return "rc|" + VERSION + "|" + gen; }
function rcEnc_(o) {                                     // JSON that keeps dates as dates
  return JSON.stringify(o, function (k, v) { var x = this[k]; return Object.prototype.toString.call(x) === "[object Date]" ? { "\u0000d": x.getTime() } : v; });
}
function rcDec_(s) {
  return JSON.parse(s, function (k, v) { return v && typeof v === "object" && !Array.isArray(v) && typeof v["\u0000d"] === "number" && Object.keys(v).length === 1 ? new Date(v["\u0000d"]) : v; });
}
function rcSum_(s) { var h = 0; for (var i = 0; i < s.length; i += 7) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ":" + s.length; }
function rcFresh_() {                                    // the seven sheets, read from Google
  var ss = SpreadsheetApp.getActiveSpreadsheet(), out = {};
  RC_SHEETS_.forEach(function (n) {                    // the master sheets may be missing (then null); the others are made, as the app does
    var sh = /_master$/.test(n) ? ss.getSheetByName(n) : sheet_(n); out[n] = sh ? sh.getDataRange().getValues() : null; });
  return out;
}
function rcLoad_(gen) {                                  // the ready copy of this generation, or null (with the reason)
  var c = CacheService.getScriptCache(), key = rcKey_(gen), meta = null;
  try { meta = JSON.parse(c.get(key + "|m") || "null"); } catch (e) { meta = null; }
  if (!meta || !(meta.n > 0)) return { why: "no ready copy yet" };
  var keys = []; for (var i = 0; i < meta.n; i++) keys.push(key + "|" + i);
  var got = c.getAll(keys), s = "";
  for (var j = 0; j < keys.length; j++) { if (typeof got[keys[j]] !== "string") return { why: "part of the ready copy expired" }; s += got[keys[j]]; }
  if (rcSum_(s) !== meta.sum) return { why: "the ready copy failed its check" };
  try {
    var txt = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(s), "application/x-gzip")).getDataAsString();
    var b = rcDec_(txt);
    if (!b || typeof b !== "object" || RC_SHEETS_.some(function (n) { return !(n in b); })) return { why: "the ready copy is incomplete" };
    return { b: b, meta: meta };
  } catch (e) { return { why: "the ready copy could not be read" }; }
}
function rcStore_(gen, b) {                              // false when it would be too big for the cache (then the sheets are read)
  var s = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(rcEnc_(b), "application/json")).getBytes());
  var n = Math.ceil(s.length / RC_CHUNK_); if (n > RC_MAX_CHUNKS_) return { ok: false, size: s.length, n: n };
  var key = rcKey_(gen), put = {};
  for (var i = 0; i < n; i++) put[key + "|" + i] = s.slice(i * RC_CHUNK_, (i + 1) * RC_CHUNK_);
  var c = CacheService.getScriptCache(); c.putAll(put, RC_TTL_);
  c.put(key + "|m", JSON.stringify({ n: n, sum: rcSum_(s), at: now_(), size: s.length, rows: (b.Data || []).length }), RC_TTL_);
  return { ok: true, size: s.length, n: n };
}
// The ready copy for this request: loaded once, checked against the Data sheet's row count (a cheap check that
// catches rows added or removed outside the app), and rebuilt from the master sheets when needed.
function rcBundle_() {
  if (!RC_ || !RC_.use) return null;
  if (RC_.bundle) return RC_.bundle;
  var t0 = Date.now(), r = rcLoad_(RC_.gen);
  if (r.b) {
    var ds = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data"), last = ds ? ds.getLastRow() : 0;
    if ((r.b.Data ? r.b.Data.length : 0) === last || (!r.b.Data && !ds)) { RC_.bundle = r.b; RC_.hit = true; RC_.ms = Date.now() - t0; return RC_.bundle; }
    r.why = "the Data sheet has a different number of rows";
  }
  RC_.why = r.why || "";
  var b = rcFresh_(); RC_.bundle = b; RC_.ms = Date.now() - t0;
  try { rcStore_(RC_.gen, b); } catch (e) { RC_.why += "; not stored: " + String(e && e.message || e); }
  return b;
}
// Every read of the seven sheets goes through these two: from the ready copy when this request may use it,
// otherwise from Google exactly as before. vals_ = getDataRange().getValues(); rng_ = getRange(r, c, nr, nc).getValues().
function vals_(name) {
  var b = rcBundle_();
  if (b) return b[name] ? b[name].map(function (row) { return row.slice(); }) : (sheet_(name).getDataRange().getValues());
  if (RC_ && RC_.read) {                                 // 41.3: opening the app reads each sheet once, even with the copy off
    if (!RC_.memo[name]) RC_.memo[name] = sheet_(name).getDataRange().getValues();
    return RC_.memo[name].map(function (row) { return row.slice(); });
  }
  return sheet_(name).getDataRange().getValues();
}
function rcSheet_(name) {                                // { lastRow, lastCol, rng(r, c, nr, nc) } from the ready copy or the sheet
  var b = rcBundle_();
  if (b && b[name]) {
    var g = b[name], lr = g.length === 1 && g[0].every(function (x) { return x === ""; }) ? 0 : g.length, lc = lr ? g[0].length : 0;
    return { lastRow: lr, lastCol: lc, rng: function (r, c, nr, nc) {
      var out = []; for (var i = 0; i < nr; i++) { var row = []; for (var j = 0; j < nc; j++) { var v = (g[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? "" : v); } out.push(row); } return out; } };
  }
  if (b && b[name] === null) return null;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); if (!sh) return null;
  if (RC_ && RC_.read) {                                 // 41.3: one read per sheet while opening the app
    if (!RC_.memo[name]) RC_.memo[name] = sh.getDataRange().getValues();
    var m0 = RC_.memo[name], lr0 = m0.length === 1 && m0[0].every(function (x) { return x === ""; }) ? 0 : m0.length;
    return { lastRow: lr0, lastCol: lr0 ? m0[0].length : 0, rng: function (r, c, nr, nc) {
      var out = []; for (var i = 0; i < nr; i++) { var row = []; for (var j = 0; j < nc; j++) { var v = (m0[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? "" : v); } out.push(row); } return out; } };
  }
  return { lastRow: sh.getLastRow(), lastCol: sh.getLastColumn(), rng: function (r, c, nr, nc) { return sh.getRange(r, c, nr, nc).getValues(); } };
}
function rcSame_(a, b) {                                 // exactly the same values: type, dates to the millisecond
  if (a === b) return true;
  var da = Object.prototype.toString.call(a), db = Object.prototype.toString.call(b);
  if (da !== db) return false;
  if (da === "[object Date]") return a.getTime() === b.getTime();
  if (Array.isArray(a)) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (!rcSame_(a[i], b[i])) return false; return true; }
  if (a && typeof a === "object") { var ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false; for (var j = 0; j < ka.length; j++) if (!rcSame_(a[ka[j]], b[ka[j]])) return false; return true; }
  return typeof a === "number" && typeof b === "number" && isNaN(a) && isNaN(b);
}
// 41.2.2: where the time of one open goes. Every server function (name ending in "_") is timed while the server does
// the work of one open for this admin from the Google Sheet (team list, sign-in, opening data, notice, support count),
// nothing is written. "self" is the time spent in the function itself, without the functions it calls.
function rcProfile_(user, gen) {             // gen: time it with the ready copy of this generation; null: from the sheets
  var G = typeof globalThis !== "undefined" ? globalThis : (function () { return this; })();
  var skip = /^(rc|now_$|today_$|json_$|doPost$|doGet$|onEdit$|log_$|setSetting_$|apkSeen_$)/, stat = {}, stack = [], saved = {};
  Object.keys(G).forEach(function (n) {
    if (!/_$/.test(n) || skip.test(n) || typeof G[n] !== "function") return;
    var f = G[n]; saved[n] = f;
    G[n] = function () {
      var t = Date.now(); stack.push(0);
      try { return f.apply(this, arguments); }
      finally {
        var d = Date.now() - t, kids = stack.pop(), x = stat[n] || (stat[n] = { n: n, ms: 0, self: 0, calls: 0 });
        x.ms += d; x.self += d - kids; x.calls++;
        if (stack.length) stack[stack.length - 1] += d;
      }
    };
  });
  RC_ = gen ? { use: true, gen: gen, bundle: null, hit: false, read: true, memo: {} } : { use: false, read: true, memo: {} };
  var t0 = Date.now(), steps = [], step = function (nm, fn) { var a = Date.now(), r = fn(); steps.push({ n: nm, ms: Date.now() - a }); return r; };
  try {
    step("update check", function () { upgrade_(); });
    step("master sheets", function () { stdMasters_(); });
    step("team list", function () { people_(); });
    var me = step("sign-in (Users sheet)", function () { return users_(true).filter(function (u) { return u.u === user.u; })[0] || user; });
    var map = step("read the Data sheet", function () { return loadData_(); });
    var cx = step("build the opening data", function () { return ctx_(me, map); });
    step("system notice", function () { try { cx.notice = noticeFor_(me); } catch (e) {} });
    step("support count", function () { try { cx.sup = supBadge_(me); } catch (e) {} });
    var size = step("make the answer", function () { return JSON.stringify({ ok: true, ctx: cx }).length; });
  } finally { Object.keys(saved).forEach(function (n) { G[n] = saved[n]; }); RC_ = { use: false }; }
  var top = Object.keys(stat).map(function (k) { return stat[k]; }).sort(function (a, b) { return b.self - a.self; }).slice(0, 12);
  return { ms: Date.now() - t0, steps: steps, top: top, kb: Math.round((size || 0) / 1024) };
}
// The admin's controls (Support dashboard): status, switch on or off, rebuild now, and the check that compares the
// ready copy with the master sheets cell by cell and the opening data (ctx) of every active user, and times both.
function rc_(q, user) {
  if (!user.admin) return { ok: false, error: "Only the admin can do this." };
  var p = rcProps_(); if (!p) return { ok: false, error: "The server cannot keep the ready copy switch." };
  if (q.a === "rcSet") { p.setProperty("rcon", q.on ? "1" : "0"); rcBump_("switched " + (q.on ? "on" : "off")); log_(user.nm, "Ready copy", "", "", q.on ? "switched on" : "switched off"); }
  if (q.a === "rcRebuild") { rcBump_("rebuilt by " + user.nm); log_(user.nm, "Ready copy", "", "", "rebuilt"); }
  var all = p.getProperties() || {}, gen = String(all.rcgen || "0"), out = { ok: true, on: all.rcon === "1", why: all.rcwhy || "" };
  if (q.a === "rcRebuild") { var t0 = Date.now(), st = { ok: false }; try { st = rcStore_(gen, rcFresh_()); } catch (eB) { st = { ok: false, err: String(eB && eB.message || eB) }; } out.rebuilt = { ok: st.ok, ms: Date.now() - t0, size: st.size, parts: st.n, err: st.err }; }
  var meta = function () { var m0 = null; try { m0 = JSON.parse(CacheService.getScriptCache().get(rcKey_(gen) + "|m") || "null"); } catch (e) {} return m0; }, m = meta();
  if (q.a === "rcCheck") {
    // The check comes in parts so that each request stays well under a minute on Google's server:
    // part "sheets" (read the sheets and the copy, compare cell by cell, time both), part "users" (the opening data of
    // the active users from both, a few at a time: from = where to go on), part "open" (time the server work of one open).
    // With no part (the tests), everything at once.
    var part = String(q.part || ""), runs = Math.max(1, Math.min(5, Number(q.runs) || (part ? 1 : 3))), start = Date.now();
    var med = function (a) { var s0 = a.slice().sort(function (x, y) { return x - y; }); return s0.length ? s0[Math.floor(s0.length / 2)] : null; };
    var loadCopy = function () { var r0 = rcLoad_(gen); if (!r0.b) out.copyWhy = r0.why; return r0.b || null; };
    out.check = { at: now_(), part: part || "all" };
    if (!part || part === "sheets") {
      var tf = [], tc = [], fresh = null, got = null;
      for (var i = 0; i < runs; i++) { var a0 = Date.now(); fresh = rcFresh_(); tf.push(Date.now() - a0); }
      try { rcStore_(gen, fresh); } catch (eS) { out.copyWhy = String(eS && eS.message || eS); }      // a new copy of the sheets as they are now
      for (var k = 0; k < runs; k++) { var b0 = Date.now(); got = loadCopy(); tc.push(Date.now() - b0); if (!got) break; }
      out.check.sheetsMs = med(tf); out.check.copyMs = got ? med(tc) : null;
      out.check.sheets = RC_SHEETS_.map(function (n) {
        var f = fresh[n], c = got ? got[n] : undefined, bad = 0, first = "";
        if (got) { var rows = Math.max(f ? f.length : 0, c ? c.length : 0); for (var r2 = 0; r2 < rows; r2++) if (!rcSame_((f || [])[r2], (c || [])[r2])) { bad++; if (!first) first = "row " + (r2 + 1); } }
        return { n: n, rows: f ? f.length : 0, cols: f && f.length ? f[0].length : 0, cells: f ? f.reduce(function (s, x) { return s + x.length; }, 0) : 0, bad: got ? bad : null, first: first };
      });
      out.check.sheetsSame = !!got && out.check.sheets.every(function (s) { return s.bad === 0; });
    }
    var saveRC = RC_;
    if (!part || part === "users") {
      var cp = loadCopy(), people = users_().filter(function (u) { return u.active; }), from = Math.max(0, Number(q.from) || 0), same = 0, diff = [], done = from;
      // the clock is held still while both are built, so a new minute between them is not counted as a difference
      var realNow = now_, realToday = today_, nowV = now_(), todayV = today_();
      now_ = function () { return nowV; }; today_ = function () { return todayV; };
      try {
        if (cp) for (var ui = from; ui < people.length; ui++) {
          if (part && ui > from && Date.now() - start > 20000) break;      // go on in the next request
          var u = people[ui];
          RC_ = { use: false }; var x = ctx_(u, loadData_());
          RC_ = { use: true, gen: gen, bundle: cp, hit: true }; var y = ctx_(u, loadData_());
          if (JSON.stringify(x) === JSON.stringify(y)) same++;
          else diff.push(u.nm + " (" + Object.keys(x).filter(function (kk) { return JSON.stringify(x[kk]) !== JSON.stringify(y[kk]); }).join(", ") + ")");
          done = ui + 1;
        }
      } finally { now_ = realNow; today_ = realToday; RC_ = saveRC; }
      out.check.users = people.length; out.check.usersFrom = from; out.check.usersDone = cp ? done : from; out.check.usersSame = same; out.check.usersDiff = diff;
    }
    if (!part || part === "open") {
      var open1 = function (useCopy) {
        var t1 = Date.now();
        RC_ = useCopy ? { use: true, gen: gen, bundle: null, hit: false, read: true, memo: {} } : { use: false, read: true, memo: {} };
        stdMasters_(); people_(); ctx_(user, loadData_());
        return Date.now() - t1;
      };
      var hasCopy = !!rcLoad_(gen).b, oS = [], oC = [];
      for (var o = 0; o < runs; o++) { oS.push(open1(false)); if (hasCopy) oC.push(open1(true)); }
      RC_ = saveRC;
      out.openMs = { sheets: med(oS), copy: hasCopy ? med(oC) : null };
      out.check.openMs = out.openMs;
      out.check.parts = rcProfile_(user, null); out.check.partsCopy = hasCopy ? rcProfile_(user, gen) : null; RC_ = saveRC;
    }
    if (!part) {
      out.check.runs = runs;
      out.check.allSame = out.check.sheetsSame && !out.check.usersDiff.length && out.check.usersSame === out.check.users;
    }
    out.check.ms = Date.now() - start;
    log_(user.nm, "Ready copy", "", "", "check " + out.check.part + ": " + JSON.stringify({ s: out.check.sheetsSame, sm: out.check.sheetsMs, cm: out.check.copyMs, u: out.check.usersSame, ud: out.check.usersDiff, o: out.check.openMs, ms: out.check.ms }).slice(0, 400));
  }
  m = meta(); out.copy = m ? { at: m.at, size: m.size, parts: m.n, rows: m.rows } : null;
  return out;
}

function loadData_() {
  var v = vals_("Data"), map = {};
  for (var i = 1; i < v.length; i++) {
    var k = String(v[i][0] || "").trim(), d = iso_(v[i][1]);
    if (!(L.KINDS[k] || SIDE_[k]) || !L.isISO(d)) continue;     // side documents: "sl" slaughtered heads, "rcv" deliveries, "rm" remarks, "liv" liver inspection
    var rows = null;
    try { rows = JSON.parse(v[i][2]).rows; } catch (e) { rows = null; }
    if (k === "rm" || k === "liv" || k === "wk") { if (!Array.isArray(rows)) continue; }
    else if (!L.isNew(k === "sl" ? "am" : k === "rcv" ? "lv" : k, rows)) continue;   // saved in the layout before version 18: kept in the sheet, not used
    if (k === "stock") rows = L.normStock(rows);      // pieces and kg
    map[k + "|" + d] = { rows: rows, by: String(v[i][3] || ""), at: at_(v[i][4]), row: i + 1 };
  }
  cpDocs_(map);
  return map;
}
// 38.0 (Tadele): one operational day. The plan of a day ("cp") is the reservation of that same day, worked out from it:
// own and export carcass pieces and service pieces per customer, in the layout of the ante mortem lines. Plan & bookings
// and the ante mortem are no part of it.
function cpDocs_(map) {
  Object.keys(map).forEach(function (k) {
    var p = k.split("|"); if (p[0] !== "order" || !map[k]) return;
    var rows = L.planFromOrder(map[k].rows || []); if (!rows.length) return;
    map["cp|" + p[1]] = { rows: rows, by: map[k].by, at: map[k].at };
  });
}
function stockDays_(map) {
  var out = [];
  Object.keys(map).forEach(function (key) { var p = key.split("|"); if ((p[0] === "prod" || p[0] === "stock") && out.indexOf(p[1]) < 0) out.push(p[1]); });
  return out;
}
// ---------------------------------------------------------------- settings: cut-off and reopened dates
function settings_() {
  var v = setRows_(), o = {};
  for (var i = 1; i < v.length; i++) if (v[i][0]) o[String(v[i][0])] = v[i][1] instanceof Date ? iso_(v[i][1]) : String(v[i][1] == null ? "" : v[i][1]);
  var opens = [];
  try { opens = JSON.parse(o.opens || "[]"); } catch (e) { opens = []; }
  return { cut: L.isISO(o.cutoff) ? o.cutoff : "", opens: opens };
}
function setSetting_(key, value) {
  var sh = sheet_("Settings"), v = sh.getDataRange().getValues();
  SETV_ = null;
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === key) { sh.getRange(i + 1, 2).setNumberFormat("@").setValue(value); return; }   // 34.1: plain text, so 2026-12-19 stays text
  sh.appendRow([key, ""]); sh.getRange(sh.getLastRow(), 2).setNumberFormat("@").setValue(value);
}
function isOpen_(st, k, d, t) { return st.opens.some(function (o) { return (o.k === k || o.k === "all") && o.d === d && o.until >= t; }); }
// A date may be saved when the admin reopened it, or when it is after the cut-off and inside the normal window.
function allow_(user, st, t) {
  return function (k, d) { return isOpen_(st, k, d, t) || (!(st.cut && d <= st.cut) && L.inWin(k, d, t, user.admin)); };
}
function log_(by, action, k, d, note) { sheet_("Log").appendRow([now_(), by, action, k ? L.KINDS[k] || k : "", d || "", note || ""]); }

function getter_(map) { return function (k, d) { var x = map[k + "|" + d]; return x ? x.rows : null; }; }

function save_(q, user) {
  var k = q.k;
  if (user.k.indexOf(k) < 0) return { ok: false, error: "You cannot save this form." };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var map = loadData_(), t = today_();
    var st = settings_(), c = L.clean(k, q, t, user.admin, getter_(map), allow_(user, st, t));
    if (c.err) { log_(user.nm, "Blocked", k, q.d, c.err); return { ok: false, error: c.err }; }     // 25.0: every blocked save is an audit event
    if (k === "stock") {
      var trial = {}; Object.keys(map).forEach(function (key) { trial[key] = map[key]; });
      trial["stock|" + c.d] = { rows: c.rows };
      var day = L.ledger(stockDays_(trial).concat([c.d]), getter_(trial), c.d).byDay[c.d] || {};
      for (var sp in day) {
        var x = day[sp];
        if (x.bal[0] < 0) return { ok: false, error: x.nm + ": " + (-x.bal[0]) + " pieces more dispatched than in stock (" + x.tot[0] + ")." };
        if (x.bal[1] < 0) c.warn.push(x.nm + ": the kg balance is below zero (" + x.bal[1] + " kg). Check the weights.");
        if (x.bal[0] === 0 && x.bal[1] > 0.5) c.warn.push(x.nm + ": no pieces left but " + x.bal[1] + " kg still in stock. Check the weights or record the shrinkage.");
        if (x.shr > 0 && x.tot[1] > 0 && x.shr > 0.05 * x.tot[1]) c.warn.push(x.nm + ": shrinkage " + x.shr + " kg is " + (x.shr / x.tot[1] * 100).toFixed(1) + "% of the stock. Chilled carcasses usually lose 1-3%. Check the weights.");
      }
    } else {
      var off = activeMaster_(), gone = c.rows.filter(function (r) { return off[r.ic] || (r.cu && off[r.cu]); })[0];
      if (gone) return { ok: false, error: (off[gone.ic] ? L.ITEM[gone.ic].nm : L.cuName(gone.cu)) + " is switched off (active = N) in the master sheet." };
    }
    // Dec 2026: Production also carries the slaughtered heads (doc "sl"); they are checked against ante mortem approval
    var hs = null, oldSl = map["sl|" + c.d];
    if (k === "prod" && Array.isArray(q.sl)) {
      hs = L.cleanHeads(c.d, q.sl, c.rows, getter_(map));
      if (hs.err) { log_(user.nm, "Blocked", "prod", c.d, hs.err); return { ok: false, error: hs.err }; }
      c.warn = c.warn.concat(hs.warn);
      if (!hs.rows.length && !oldSl) hs = null;
    }
    // 25.0: Livestock also carries the deliveries (doc "rcv"): supplier, truck, origin and a lot number per delivery
    var rv = null, oldRv = map["rcv|" + c.d];
    if (k === "lv" && Array.isArray(q.rcv)) {
      rv = L.cleanRcv(c.d, q.rcv, c.rows, oldRv ? oldRv.rows : null, rcvUsed_(c.d));
      if (rv.err) { log_(user.nm, "Blocked", "lv", c.d, rv.err); return { ok: false, error: rv.err }; }
      c.warn = c.warn.concat(rv.warn);
      if (!rv.rows.length && !oldRv) rv = null;
    }
    // 26.0: Post Mortem also carries the liver inspection per species (doc "liv"): approved, trimmed, rejected, reasons
    var lv = null, oldLiv = map["liv|" + c.d];
    if (k === "pm" && Array.isArray(q.liv)) {
      lv = L.cleanLiv(c.d, q.liv, getter_(map));
      if (lv.err) { log_(user.nm, "Blocked", "pm", c.d, lv.err); return { ok: false, error: lv.err }; }
      c.warn = c.warn.concat(lv.warn);
      if (!lv.rows.length && !oldLiv) lv = null;
    }
    if (rv && oldRv && L.diffRows(oldRv.rows, rv.rows).length && !String(q.why || "").trim()) {
      if (!q.queued) return { ok: false, needWhy: true, warn: c.warn.concat(["You are changing saved deliveries. Say why; the old and new values and your reason are kept in the audit trail."]) };
      q.why = "(sent later from the phone, no reason given)";
    }
    // v21: with the "reasons" switch on, a save with warnings needs a reason (entries sent later from the outbox are kept, marked)
    var why = String(q.why || "").trim().slice(0, 300);
    var old = map[k + "|" + c.d], amend = (old && (k === "am" || k === "prod" || k === "pm") && L.diffRows(old.rows, c.rows).length) || (hs && oldSl && L.diffRows(oldSl.rows, hs.rows).length) || (lv && oldLiv && L.diffRows(oldLiv.rows, lv.rows).length);
    if (amend && !why) {        // Dec 2026: a correction of ante mortem, production or post mortem keeps the reason in the audit trail
      if (!q.queued) return { ok: false, needWhy: true, warn: c.warn.concat(["You are changing a saved " + L.KINDS[k] + " entry. Say why; the old and new numbers and your reason are kept in the audit trail."]) };
      why = "(sent later from the phone, no reason given)";
    }
    if (c.warn.length && !why && flags_().reasons) { if (!q.queued) return { ok: false, needWhy: true, warn: c.warn }; why = "(sent later from the phone, no reason given)"; }
    var sh = sheet_("Data"), at = now_(), json = JSON.stringify({ rows: c.rows });
    if (old) {
      var prev = sh.getRange(old.row, 1, 1, 5).getValues()[0];
      sheet_("History").appendRow([prev[0], iso_(prev[1]), prev[2], prev[3], at_(prev[4]), at]);
      sh.getRange(old.row, 1, 1, 5).setValues([[k, c.d, json, user.nm, at]]);
    } else {
      sh.appendRow([k, c.d, json, user.nm, at]);
    }
    map[k + "|" + c.d] = { rows: c.rows, by: user.nm, at: at };
    writeEntries_(k, c.d, c.rows, user.nm, at);
    var ch = audit_(user.nm, k, c.d, old ? old.rows : null, c.rows, why, c.warn, at);
    if (hs) ch += saveSide_(sh, map, "sl", c.d, hs.rows, oldSl, user, at, why);     // the slaughtered heads: same History and Audit as any entry
    if (rv) ch += saveSide_(sh, map, "rcv", c.d, rv.rows, oldRv, user, at, why);    // the deliveries
    if (lv) ch += saveSide_(sh, map, "liv", c.d, lv.rows, oldLiv, user, at, why);    // 26.0: the liver inspection
    // 26.0: the remarks of this form (any form), and the Production Manager's remarks (Production): who and when are kept,
    // an edit keeps the old text in History and Audit. Remarks of other forms on the same day are not touched.
    var oldRm = map["rm|" + c.d], rmRows = oldRm ? oldRm.rows : [], rmCh = [];
    [[k, q.rm], ["pmr", k === "prod" ? q.pmr : undefined]].forEach(function (x) {
      if (typeof x[1] !== "string") return;
      var m = L.rmMerge(rmRows, x[0], x[1], user.nm, at); if (m) { rmRows = m; rmCh.push(L.rmName(x[0])); }
    });
    if (rmCh.length) saveSide_(sh, map, "rm", c.d, rmRows, oldRm, user, at, "");
    log_(user.nm, old ? "Corrected" : "Saved", k, c.d, (old ? ch + " change" + (ch === 1 ? "" : "s") : "") + (why ? (old ? "; " : "") + "reason: " + why : ""));
    if (rmCh.length) log_(user.nm, "Remarks", k, c.d, rmCh.join(", ") + (oldRm ? " (edited, old text in History)" : ""));
    return { ok: true, replaced: !!old, warn: c.warn, ctx: ctx_(user, map) };
  } finally {
    lock.releaseLock();
  }
}

// A document saved together with a form (slaughtered heads with Production, deliveries with Livestock): the old one
// goes to History, every changed value to Audit with the reason, nothing is overwritten silently.
function saveSide_(sh, map, k, d, rows, old, user, at, why) {
  var j = JSON.stringify({ rows: rows });
  if (old) {
    var pv = sh.getRange(old.row, 1, 1, 5).getValues()[0];
    sheet_("History").appendRow([pv[0], iso_(pv[1]), pv[2], pv[3], at_(pv[4]), at]);
    sh.getRange(old.row, 1, 1, 5).setValues([[k, d, j, user.nm, at]]);
  } else { sh.appendRow([k, d, j, user.nm, at]); }
  map[k + "|" + d] = { rows: rows, by: user.nm, at: at, row: old ? old.row : sh.getLastRow() };
  if (!old) return 0;
  var out = L.diffRows(old.rows, rows).map(function (x) { return [at, user.nm, k === "sl" ? "Slaughtered heads" : "Deliveries", d, String(x[0]), String(x[1]), String(x[2]), String(x[3]), why || ""]; });
  out.forEach(function (r) { r[2] = SIDE_[k] || k; });
  if (out.length) { var a = sheet_("Audit"); a.getRange(a.getLastRow() + 1, 1, out.length, 9).setValues(out); }
  return out.length;
}
// the highest delivery lot number ever given for a date (saved or in History), so a lot number is never used twice
function rcvUsed_(d) {
  var v = sheet_("History").getDataRange().getValues(), n = 0;
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === "rcv" && iso_(v[i][1]) === d) { try { JSON.parse(v[i][2]).rows.forEach(function (r) { n = Math.max(n, L.rcvSeq(r.lot)); }); } catch (e) {} }
  return n;
}

// daily_entry (the LUNA Daily Numbers layout): the rows of this form and date are replaced (upsert on date, item,
// channel and customer; created_at is kept for a key that already existed). Dispatch & Stock goes to stock_entry.
function writeEntries_(k, d, rows, by, at) {
  if (k === "offal" || k === "pack") return writeOffal_(k, d, rows, by, at);
  if (k === "pm" || SIDE_[k]) return;       // post mortem and slaughtered heads live in Data (with History and Audit) only
  var stock = k === "stock", sh = sheet_(stock ? "stock_entry" : "daily_entry"), n = HEAD[stock ? "stock_entry" : "daily_entry"].length, last = sh.getLastRow();
  var all = last > 1 ? sh.getRange(2, 1, last - 1, n).getValues() : [], keep = [], created = {};
  var mine = function (r) { return iso_(r[0]) === d && (stock || String(r[1]).slice(0, 2) === L.STAGE[k]); };
  all.forEach(function (r) {
    r[0] = iso_(r[0]);
    if (mine(r)) { if (!stock) created[r[1] + "|" + r[2] + "|" + r[3]] = at_(r[7]); return; }
    if (!stock) { r[7] = at_(r[7]); r[8] = at_(r[8]); } else r[6] = at_(r[6]);
    keep.push(r);
  });
  rows.forEach(function (r) {
    if (stock) {
      if (r.open) keep.push([d, L.prodName(r.sp), "Opening stock (set)", r.open[0], r.open[1], by, at]);
      Object.keys(r.out).forEach(function (o) { keep.push([d, L.prodName(r.sp), L.outLabel(o), o === "shr" ? "" : r.out[o][0], r.out[o][1], by, at]); });
      return;
    }
    var key = r.ic + "|" + (r.ch || "") + "|" + (r.cu || "");
    keep.push([d, r.ic, r.ch || "", r.cu || "", r.q, L.remarks(r), by, created[key] || at, at]);
  });
  var so = function (r) { var it = L.ITEM[r[1]]; return it ? it.so : 0; };
  keep.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : stock ? 0 : so(a) - so(b); });
  if (stock) sh.getRange(1, 1, 1, n).setValues([HEAD.stock_entry]);       // the header changed in 18.7 (pieces and kg)
  if (last > 1) sh.getRange(2, 1, last - 1, n).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, n).setValues(keep);
}

// Offal Yield and Packing Material as readable lines; the computed columns are formulas, so the sheet explains itself.
function writeOffal_(k, d, rows, by, at) {
  var name = k + "_entry", sh = sheet_(name), n = HEAD[name].length, last = sh.getLastRow();
  var keep = (last > 1 ? sh.getRange(2, 1, last - 1, n).getValues() : []).filter(function (r) { return iso_(r[0]) !== d; }).map(function (r) { r[0] = iso_(r[0]); return r; });
  rows.forEach(function (r) {
    if (k === "offal") { var x = L.offalLine(r); keep.push([d, r.c, x.nm, x.an, r.pcs, r.std, "", r.kg, r.dmg, "", "", "", "", r.rm || "", by, at, x.u, x.sv]); }
    else { var y = L.packLine(r); y.items.forEach(function (z) { keep.push([d, r.c, y.an, y.dst, r.n, z.i, z.nm, z.u, z.pa, "", z.used, "", "", "", r.rm || "", by, at, y.sv]); }); }
  });
  keep.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  if (last > 1) sh.getRange(2, 1, last - 1, n).clearContent();
  if (!keep.length) return;
  keep.forEach(function (r, i) {             // the formulas of each line
    var R = i + 2;
    if (k === "offal") {
      r[6] = "=ROUND(E" + R + "*F" + R + ",2)"; r[9] = "=H" + R + "-I" + R; r[10] = "=H" + R + "-G" + R; r[11] = "=IFERROR(H" + R + "/G" + R + ',"")';
      r[12] = '=IF(L' + R + '="","",IF(L' + R + ">=" + L.GRADES[0][0] + ',"' + L.GRADES[0][1] + '",IF(L' + R + ">=" + L.GRADES[1][0] + ',"' + L.GRADES[1][1] + '",IF(L' + R + ">=" + L.GRADES[2][0] + ',"' + L.GRADES[2][1] + '","Poor"))))';
    } else {
      r[9] = "=ROUND(E" + R + "*I" + R + ",2)"; r[11] = "=K" + R + "-J" + R; r[12] = '=IF(J' + R + '>0,L' + R + '/J' + R + ',"")';     // one packing item per row
      r[13] = '=IF(M' + R + '="","",IF(M' + R + ">" + L.PACK_TOL + ',"Over use",IF(M' + R + "<-" + L.PACK_TOL + ',"Below standard","On standard")))';
    }
  });
  sh.getRange(2, 1, keep.length, n).setValues(keep);
  if (k === "offal") sh.getRange(2, 12, keep.length, 1).setNumberFormat("0%"); else sh.getRange(2, 13, keep.length, 1).setNumberFormat("0%");
}

// ---------------------------------------------------------------- what the app needs for one person
function ctx_(user, map) {
  var t = today_(), get = getter_(map), ks = user.k, data = {}, meta = {}, pre = {}, w = {}, dd = {};
  Object.keys(L.KINDS).forEach(function (k) { w[k] = L.win(k, user.admin); dd[k] = L.defaultDate(k, t); });
  var cfg = settings_(), ok = allow_(user, cfg, t), dates = {};
  Object.keys(L.KINDS).forEach(function (k) {     // the dates each form can be saved for now
    var out = [];
    for (var i = w[k][0]; i <= w[k][1]; i++) { var d0 = L.addDays(t, i); if (ok(k, d0)) out.push(d0); }
    cfg.opens.forEach(function (o) { if ((o.k === k || o.k === "all") && o.until >= t && out.indexOf(o.d) < 0) out.push(o.d); });
    dates[k] = out.sort();
    if (out.indexOf(dd[k]) < 0) dd[k] = out.length ? out[out.length - 1] : dd[k];
  });
  var days = function (k) { return dates[k]; };
  var pairs = function (o) { return Object.keys(o).map(function (key) { var p = key.split("|"); return [p[0], p[1], o[key]]; }); };
  ks.forEach(function (k) {
    days(k).forEach(function (d) {
      var x = map[k + "|" + d];
      if (x) { (data[k] = data[k] || {})[d] = x.rows; (meta[k] = meta[k] || {})[d] = [x.by, x.at]; }
    });
  });
  if (ks.indexOf("am") >= 0) { pre.av = {}; pre.avCu = {}; days("am").forEach(function (d) { pre.av[d] = L.available(d, get); pre.avCu[d] = L.availableCu(d, get); }); }
  if (ks.indexOf("lv") >= 0) {             // 25.0: the deliveries of each open day, and the suppliers used lately (name, address, origin)
    data.rcv = {}; var sup = {};
    days("lv").forEach(function (d) { if (get("rcv", d)) data.rcv[d] = get("rcv", d); });
    Object.keys(map).filter(function (key) { return key.indexOf("rcv|") === 0 && key.split("|")[1] >= L.addDays(t, -90); }).sort()
      .forEach(function (key) { map[key].rows.forEach(function (r) { if (!r.su) return; var o = sup[r.su.toLowerCase()] || [r.su, "", ""]; sup[r.su.toLowerCase()] = [r.su, r.ad || o[1], r.or || o[2]]; }); });
    pre.sups = Object.keys(sup).map(function (x) { return sup[x]; }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).slice(0, 80);
  }
  ["am", "prod", "pm"].forEach(function (k) {           // 25.0: the delivery lots behind each slaughter day
    if (ks.indexOf(k) < 0) return;
    pre.rl = pre.rl || {}; days(k).forEach(function (d) { if (!pre.rl[d]) pre.rl[d] = L.rcvLots(d, get); });
  });
  if (ks.indexOf("order") >= 0) {
    pre.ok = {}; pre.av2 = {};
    days("order").forEach(function (d) { pre.ok[d] = get("am", d) ? L.amPassed(d, get) : null; pre.av2[d] = L.available(d, get); });
  }
  if (ks.indexOf("prod") >= 0) {
    pre.res = {}; pre.ap = {}; pre.hl = {}; data.sl = {};
    pre.cp = {}; days("prod").forEach(function (d) { pre.cp[d] = get("cp", d) ? L.approvedBy(get("cp", d)) : null; pre.res[d] = get("order", d) || []; pre.ap[d] = get("am", d) ? L.approvedBy(get("am", d)) : null; pre.hl[d] = L.heldBy(get("am", d)); if (get("sl", d)) data.sl[d] = get("sl", d); });
  }
  data.rm = {};                            // 26.0: the remarks of each open day of the user's forms
  ks.forEach(function (k) { days(k).forEach(function (d) { if (get("rm", d)) data.rm[d] = get("rm", d); }); });
  if (ks.indexOf("pm") >= 0) { data.liv = {}; days("pm").forEach(function (d) { if (get("liv", d)) data.liv[d] = get("liv", d); }); }
  var mg = mgmt_(user);
  if (mg) {                                // 26.0: management: remarks of the last 3 days (Production Manager first), liver flags of the week
    pre.rmk = [];
    for (var ri = 0; ri < 3; ri++) { var rd = L.addDays(t, -ri); (get("rm", rd) || []).forEach(function (r) { pre.rmk.push([rd, r.fm, r.t, r.by, r.at]); }); }
    pre.rmk.sort(function (a, b) { return a[0] !== b[0] ? (a[0] < b[0] ? 1 : -1) : (a[1] === "pmr" ? -1 : b[1] === "pmr" ? 1 : 0); });
    pre.lf = L.livPerf(L.addDays(t, -6), t, get).flags;
  }
  pre.ca = caFor_(user, mg).filter(function (a) { return a.st !== "Closed"; }).slice(0, 60);
  if (ks.indexOf("pm") >= 0) {             // post mortem: the heads slaughtered in Production, per lot line
    pre.slh = {}; pre.ap = pre.ap || {}; days("pm").forEach(function (d) { pre.slh[d] = L.slHeads(get("sl", d)); if (!(d in pre.ap)) pre.ap[d] = get("am", d) ? L.approvedBy(get("am", d)) : null; });
  }
  if (ks.indexOf("order") >= 0 || ks.indexOf("prod") >= 0) {      // service customers used lately, most recent first
    var cus = [];
    Object.keys(map).filter(function (key) { return /^(order|prod)\|/.test(key) && key.split("|")[1] >= L.addDays(t, -30); }).sort(function (a, b) { return a.split("|")[1] < b.split("|")[1] ? 1 : -1; })
      .forEach(function (key) { map[key].rows.forEach(function (r) { if (r.cu && cus.indexOf(r.cu) < 0) cus.push(r.cu); }); });
    pre.cus = cus;
  }
  if (ks.indexOf("lv") >= 0) {           // service customers whose animals were in the lairage lately
    var cl = [];
    Object.keys(map).filter(function (key) { return key.indexOf("lv|") === 0 && key.split("|")[1] >= L.addDays(t, -14); }).sort().reverse()
      .forEach(function (key) { map[key].rows.forEach(function (r) { if (r.cu && cl.indexOf(r.cu) < 0) cl.push(r.cu); }); });
    pre.cusLv = cl;
  }
  if (ks.indexOf("stock") >= 0) {
    pre.stk = {};
    days("stock").forEach(function (d) {
      var prod = get("prod", d) || [];
      pre.stk[d] = { bbf: L.ledger(stockDays_(map), get, L.addDays(d, -1)).bal, inn: L.prodByProduct(prod), use: L.useOf(prod) };
    });
  }
  ["offal", "pack"].forEach(function (k) {        // pieces and animals produced that day, as suggestions
    if (ks.indexOf(k) < 0) return;
    var s = pre[k === "offal" ? "sugO" : "sugP"] = {};
    days(k).forEach(function (d) { s[d] = k === "offal" ? L.offalSug(get("prod", d)) : L.packSug(get("prod", d)); });
  });
  var ox = [t, L.addDays(t, -1)].map(function (d) {   // offal yield and packing, today and yesterday
    var o = get("offal", d), p = get("pack", d);
    return [d, o ? L.offalTot(o.map(L.offalLine)) : null, p ? L.packTot(p.map(L.packLine)) : null];
  });
  var led = L.ledger(stockDays_(map).concat([t]), get, t), stock = { now: led.bal, days: [] };
  Object.keys(led.byDay).sort().reverse().slice(0, 7).forEach(function (d) {
    var day = led.byDay[d];
    stock.days.push([d, Object.keys(day).map(function (sp) { var x = day[sp]; return [sp, x.bbf, x.inn, x.sold, L.add2(x.dmg, [0, x.shr]), x.bal, x.u]; }), !!get("stock", d)]);
  });
  var dl = [];                          // the last 10 slaughter days and tomorrow, newest first
  for (var i = 1; i >= -9; i--) {
    var dd2 = L.addDays(t, i), pl = L.plan(dd2, get), T = pl.tot;
    dl.push([dd2, [pl.has.lv, pl.has.am, pl.has.order, pl.has.prod, !!get("stock", dd2)].map(Number), T.av, T.ok, T.rp, T.rk, T.ap, T.ak, T.rj]);
  }
  var st = {}, rep = [];
  [t, L.addDays(t, 1)].forEach(function (d) {
    var p = L.plan(d, get);
    st[d] = ["lv", "am", "order", "prod", "stock"].map(function (k) { return k === "stock" ? (get("stock", d) ? 1 : 0) : p.has[k] ? 1 : 0; });
    rep.push([d, { heads: p.heads.map(function (x) { return [x.sg, x.g, x.av, x.ok, x.rj]; }), items: p.items.map(function (x) { return [x.sg, x.p, x.nm, x.u, x.ch, x.cu, x.res, x.act]; }), tot: p.tot }, L.alerts(p)]);
  });
  var hhmm = now_().slice(11);
  return { v: VERSION, mg: mg, md: isMd_(user), brief: canBrief_(user), mnote: canNote_(user), apk: apkCfg_(), trained: trainAll_()[user.nm] || {}, dates: dates, cut: cfg.cut, opens: cfg.opens.filter(function (o) { return o.until >= t; }), u: user.u, nm: user.nm, r: user.r, su: user.admin, mm: !!user.mm, mmHead: !!user.mmHead, fs: fsAccess_(user), svt: svtAccess_(user), k: ks, xl: user.xl, t: t, hm: hhmm,
    off: activeMaster_(), rs: L.REASONS, w: w, dd: dd,
    data: data, meta: meta, pre: pre, st: st, rep: rep, stock: stock, days: dl, ox: ox, std: { offal: L.OFFAL_ROWS(), pack: L.PACK_ROWS(), pitems: L.PACK_ITEM_ROWS() }, items: L.ITEM_ROWS, customers: cusRows_(),
    lab: { local: L.LOCAL, exp: L.EXPORT, q: L.QUALITY }, team: people_(), unread: unread_(user), push: pushCtx_(user) };
}

// ---------------------------------------------------------------- 30.0: finance costs and Modjo local sales (company weeks, Friday to Thursday)
// Who: the admin; anybody whose Forms cell in Users says "finance" (cost entry) or "sales" (Modjo local sales); the people on
// the briefing list read both. The finance head (a role that reads like "Finance Head") and the admin keep the cost items;
// sales users and the admin keep the customers, products and selling prices. Nothing is deleted: every save adds a row, the
// latest row for a week and item (or week, customer and product) counts, and every change of a saved figure is in Audit.
var FIN_HEAD_ROLE_ = /financ.*(head|manager|director)|\bcfo\b/i;
function fsAccess_(user) {
  // 31.0: finance and sales are separate departments. cost: sees finance; sv: sees Modjo local sales.
  var cost = !!(user.admin || user.fin || canBrief_(user)), sv = !!(user.admin || user.sales || canBrief_(user));
  return { v: cost || sv, cost: cost, sv: sv, fe: !!(user.admin || user.fin), fh: !!(user.admin || user.finHead), se: !!(user.admin || user.sales) };
}
function fsTxt_(v, n) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n || 80); }
function fsKey_(v) { return fsTxt_(v).toLowerCase(); }
function fsWeek_(v) { var d = iso_(v); return L.isISO(d) ? L.cwOf(d).s : ""; }
function fsItems_() {
  return sheet_("fin_items").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); }).map(function (r, i) {
    return { n: String(r[0]).trim(), nm: fsTxt_(r[1]), el: fsTxt_(r[2]), b: fsTxt_(r[3]) || "-", on: String(r[4] || "Y").toUpperCase() !== "N", row: i + 2 };
  });
}
function fsCost_() {
  return sheet_("fin_cost").getDataRange().getValues().slice(1).filter(function (r) { return fsWeek_(r[0]) && String(r[2]).trim(); }).map(function (r) {
    return { w: fsWeek_(r[0]), n: String(r[2]).trim(), a: Number(r[4]) || 0, nt: String(r[5] || ""), by: String(r[6] || ""), at: at_(r[7]) };
  });
}
function fsCust_() {
  return sheet_("sales_cust").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r, i) {
    return { id: String(r[0]).trim(), nm: fsTxt_(r[1]), ty: /serv/i.test(String(r[2])) ? "service" : "local", on: String(r[3] || "Y").toUpperCase() !== "N", row: i + 2 };
  });
}
function fsProd_() {
  return sheet_("sales_prod").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r, i) {
    return { id: String(r[0]).trim(), nm: fsTxt_(r[1]), u: fsTxt_(r[2], 12) || "kg", on: String(r[3] || "Y").toUpperCase() !== "N", row: i + 2 };
  });
}
function fsPrices_() {
  return sheet_("sales_price").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim() && String(r[2]).trim() && fsWeek_(r[5]); }).map(function (r) {
    return { c: String(r[0]).trim(), p: String(r[2]).trim(), pr: r[4] === "" || r[4] === null ? "" : Number(r[4]) || 0, f: fsWeek_(r[5]), on: String(r[6] || "Y").toUpperCase() !== "N", at: at_(r[7]), by: String(r[8] || "") };
  });
}
function fsLines_() {
  return sheet_("sales_lines").getDataRange().getValues().slice(1).filter(function (r) { return fsWeek_(r[0]) && String(r[2]).trim() && String(r[4]).trim(); }).map(function (r) {
    return { w: fsWeek_(r[0]), c: String(r[2]).trim(), p: String(r[4]).trim(), q: Number(r[6]) || 0, pr: r[7] === "" || r[7] === null ? "" : Number(r[7]) || 0, by: String(r[9] || ""), at: at_(r[10]) };
  });
}
function fsData_(user) {
  var a = fsAccess_(user), t = today_(), out = { ok: true, t: t, cw: L.cwOf(t).s, me: { u: user.u, nm: user.nm, admin: !!user.admin, cost: a.cost, sv: a.sv, fe: a.fe, fh: a.fh, se: a.se } };
  if (a.sv) {
    out.cust = fsCust_(); out.prod = fsProd_(); out.prices = fsPrices_(); out.lines = fsLines_();
    out.cust.forEach(function (x) { delete x.row; }); out.prod.forEach(function (x) { delete x.row; });
  }
  if (a.cost) { out.items = fsItems_(); out.items.forEach(function (x) { delete x.row; }); out.cost = fsCost_(); }
  return out;
}
function fs_(q, user) {
  var a = fsAccess_(user);
  if (!a.v) return { ok: false, error: "Finance and sales are not open for you. Ask the admin." };
  if (q.a === "fsData") return fsData_(user);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var r = fsDo_(q, user, a);
    if (r && r.ok === false) { log_(user.nm, "Finance & sales blocked", "", "", r.error); return r; }
    var d = fsData_(user); if (r && r.msg) d.msg = r.msg; return d;
  } finally { lock.releaseLock(); }
}
function fsDo_(q, user, a) {
  var t = today_(), cw = L.cwOf(t).s, why = fsTxt_(q.why, 300), at = now_();
  var wkOk = function (w) { return w && w <= cw && w >= "2020-01-01"; };
  if (q.a === "fsCost") {                                   // a week of costs (finance)
    if (!a.fe) return { ok: false, error: "Only finance or the admin can enter costs." };
    var w = fsWeek_(q.w); if (!wkOk(w)) return { ok: false, error: "Choose a week up to this week." };
    var items = fsItems_(), byN = {}; items.forEach(function (i) { byN[i.n] = i; });
    var eff = L.finEff(fsCost_()), add = [], changed = 0, bad = "";
    (Array.isArray(q.lines) ? q.lines : []).forEach(function (l) {
      var n = String(l.n || "").trim(), v = l.a === "" || l.a === null || l.a === undefined ? 0 : Number(String(l.a).replace(/,/g, ""));
      if (!byN[n]) { bad = bad || "A cost item is not in the list. Reload and try again."; return; }
      if (!isFinite(v) || v < 0 || v > 1e11) { bad = bad || "Check the amount for " + byN[n].nm + "."; return; }
      v = Math.round(v * 100) / 100;
      var old = eff[w + "|" + n] || 0; if (Math.abs(old - v) < 0.005) return;
      if (old) changed++;
      add.push([w, L.cwLabel(w), n, byN[n].nm, v, fsTxt_(l.nt, 120), user.nm, at, old]);
    });
    if (bad) return { ok: false, error: bad };
    if (!add.length) return { ok: true, msg: "Nothing changed." };
    if (changed && why.length < 3) return { ok: false, error: "You changed " + changed + " saved amount" + (changed > 1 ? "s" : "") + ". Give the reason in a few words.", confirm: true };
    var sh = sheet_("fin_cost"); sh.getRange(sh.getLastRow() + 1, 1, add.length, 8).setValues(add.map(function (x) { return x.slice(0, 8); }));
    add.forEach(function (x) { if (x[8]) auditOne_(user.nm, "Finance cost", x[2], x[3] + " · " + x[1], x[8], x[4], why); });
    log_(user.nm, "Finance costs saved", "", w, add.length + " line" + (add.length > 1 ? "s" : "") + " for " + L.cwLabel(w));
    return { ok: true, msg: "Saved " + add.length + " cost line" + (add.length > 1 ? "s" : "") + " for " + L.cwLabel(w) + "." };
  }
  if (q.a === "fsItem") {                                   // add or change a cost item (finance head or admin)
    if (!a.fh) return { ok: false, error: "Only the finance head or the admin can change the cost items." };
    var it = fsItems_(), nm = fsTxt_(q.nm), el = fsTxt_(q.el), b = /^fix/i.test(q.b) ? "Fixed" : /^var/i.test(q.b) ? "Variable" : "-";
    if (!nm) return { ok: false, error: "Give the cost item a name." };
    if (!L.finGroup(el)) return { ok: false, error: "Choose the cost element." };
    if (el === "Capital expenditure") b = "-"; else if (b === "-") return { ok: false, error: "Choose variable or fixed." };
    var same = it.filter(function (i) { return fsKey_(i.nm) === fsKey_(nm) && i.n !== String(q.n || ""); })[0];
    if (same) return { ok: false, error: "There is already a cost item called " + same.nm + "." };
    var on = q.on === false || q.on === "N" ? "N" : "Y", ish = sheet_("fin_items");
    if (q.n) {
      var cur = it.filter(function (i) { return i.n === String(q.n); })[0]; if (!cur) return { ok: false, error: "Cost item not found." };
      [["cost_item", cur.nm, nm], ["cost_element", cur.el, el], ["behaviour", cur.b, b], ["active", cur.on ? "Y" : "N", on]].forEach(function (f) { if (String(f[1]) !== String(f[2])) auditOne_(user.nm, "Cost item", cur.n, f[0], f[1], f[2], why); });
      ish.getRange(cur.row, 2, 1, 6).setValues([[nm, el, b, on, at, user.nm]]);
      return { ok: true, msg: on === "N" ? nm + " is archived. Its past amounts stay in the reports." : "Saved " + nm + "." };
    }
    var next = it.reduce(function (m, i) { return Math.max(m, Number(i.n) || 0); }, 0) + 1;
    ish.appendRow([String(next), nm, el, b, "Y", at, user.nm]);
    auditOne_(user.nm, "Cost item", next, "added", "", nm + " · " + el + " · " + b, why);
    return { ok: true, msg: "Added " + nm + "." };
  }
  if (!a.se) return { ok: false, error: "Only Modjo sales or the admin can change sales." };
  var cust = fsCust_(), prod = fsProd_(), C = {}, P = {}; cust.forEach(function (c) { C[c.id] = c; }); prod.forEach(function (p) { P[p.id] = p; });
  if (q.a === "fsCust" || q.a === "fsProd") {               // add or change a customer or a product
    var isC = q.a === "fsCust", list = isC ? cust : prod, nm2 = fsTxt_(q.nm, 60), sh2 = sheet_(isC ? "sales_cust" : "sales_prod");
    var third = isC ? (/serv/i.test(String(q.ty)) ? "service" : "local") : fsTxt_(q.un, 12) || "kg", on2 = q.on === false || q.on === "N" ? "N" : "Y";
    if (!nm2) return { ok: false, error: "Give the " + (isC ? "customer" : "product") + " a name." };
    var dup = list.filter(function (x) { return fsKey_(x.nm) === fsKey_(nm2) && x.id !== String(q.id || ""); })[0];
    if (dup) return { ok: false, error: "There is already a " + (isC ? "customer" : "product") + " called " + dup.nm + "." };
    if (q.id) {
      var o = list.filter(function (x) { return x.id === String(q.id); })[0]; if (!o) return { ok: false, error: (isC ? "Customer" : "Product") + " not found." };
      [["name", o.nm, nm2], [isC ? "type" : "unit", isC ? o.ty : o.u, third], ["active", o.on ? "Y" : "N", on2]].forEach(function (f) { if (String(f[1]) !== String(f[2])) auditOne_(user.nm, isC ? "Sales customer" : "Sales product", o.id, f[0], f[1], f[2], why); });
      sh2.getRange(o.row, 2, 1, 5).setValues([[nm2, third, on2, at, user.nm]]);
      return { ok: true, msg: on2 === "N" ? nm2 + " is archived. Past sales stay in the reports." : "Saved " + nm2 + "." };
    }
    var nx = list.reduce(function (m, x) { return Math.max(m, Number(String(x.id).replace(/\D/g, "")) || 0); }, 0) + 1, id = (isC ? "C" : "P") + ("00" + nx).slice(-3);
    sh2.appendRow([id, nm2, third, "Y", at, user.nm]);
    auditOne_(user.nm, isC ? "Sales customer" : "Sales product", id, "added", "", nm2 + " · " + third, why);
    return { ok: true, msg: "Added " + nm2 + "." };
  }
  if (q.a === "fsPrice") {                                  // a customer's product and its selling price from a week on
    var c = C[String(q.c)], p = P[String(q.p)], f = fsWeek_(q.f || cw);
    if (!c || !p) return { ok: false, error: "Choose the customer and the product." };
    if (!f || f > L.addDays(cw, 7 * 8)) return { ok: false, error: "Choose the week the price starts." };
    var pr = q.pr === "" || q.pr === null || q.pr === undefined ? "" : Number(String(q.pr).replace(/,/g, ""));
    if (pr !== "" && (!isFinite(pr) || pr < 0 || pr > 1e7)) return { ok: false, error: "Check the price." };
    if (pr !== "") pr = Math.round(pr * 10000) / 10000;
    var on3 = q.on === false || q.on === "N" ? "N" : "Y", prev = L.salesPrice(fsPrices_(), c.id, p.id, f);
    sheet_("sales_price").appendRow([c.id, c.nm, p.id, p.nm, pr, f, on3, at, user.nm]);
    auditOne_(user.nm, "Selling price", c.id + "/" + p.id, c.nm + " · " + p.nm + " from " + L.cwLabel(f), prev ? (prev.on ? prev.pr : "removed") : "", on3 === "N" ? "removed" : pr, why);
    return { ok: true, msg: on3 === "N" ? p.nm + " is off " + c.nm + "'s list from " + L.cwLabel(f) + "." : p.nm + " for " + c.nm + ": " + (pr === "" ? "price typed at entry" : pr + " ETB") + " from " + L.cwLabel(f) + "." };
  }
  if (q.a === "fsSales") {                                  // a week of Modjo sales
    var w2 = fsWeek_(q.w); if (!wkOk(w2)) return { ok: false, error: "Choose a week up to this week." };
    var eff2 = L.salesEff(fsLines_()), add2 = [], ch2 = 0, bad2 = "";
    (Array.isArray(q.lines) ? q.lines : []).forEach(function (l) {
      var cc = C[String(l.c)], pp = P[String(l.p)];
      if (!cc || !pp) { bad2 = bad2 || "A customer or product is not in the list. Reload and try again."; return; }
      var qv = l.q === "" || l.q === null || l.q === undefined ? 0 : Number(String(l.q).replace(/,/g, "")), pv = l.pr === "" || l.pr === null || l.pr === undefined ? "" : Number(String(l.pr).replace(/,/g, ""));
      if (!isFinite(qv) || qv < 0 || qv > 1e7) { bad2 = bad2 || "Check the quantity of " + pp.nm + " for " + cc.nm + "."; return; }
      if (pv !== "" && (!isFinite(pv) || pv < 0 || pv > 1e7)) { bad2 = bad2 || "Check the price of " + pp.nm + " for " + cc.nm + "."; return; }
      qv = Math.round(qv * 1000) / 1000; if (pv !== "") pv = Math.round(pv * 10000) / 10000;
      var old = eff2[w2 + "|" + cc.id + "|" + pp.id];
      if (!qv && (!old || !old.q)) return;                 // an empty line that was never saved
      if (old && Math.abs(old.q - qv) < 0.0005 && String(old.pr === null ? "" : old.pr) === String(pv)) return;
      if (old) ch2++;
      add2.push([w2, L.cwLabel(w2), cc.id, cc.nm, pp.id, pp.nm, qv, qv ? pv : "", pv === "" ? 0 : Math.round(qv * pv * 100) / 100, user.nm, at, old ? old.q + " × " + (old.pr === null ? "no price" : old.pr) : ""]);
    });
    if (bad2) return { ok: false, error: bad2 };
    if (!add2.length) return { ok: true, msg: "Nothing changed." };
    if (ch2 && why.length < 3) return { ok: false, error: "You changed " + ch2 + " saved line" + (ch2 > 1 ? "s" : "") + ". Give the reason in a few words.", confirm: true };
    var sh3 = sheet_("sales_lines"); sh3.getRange(sh3.getLastRow() + 1, 1, add2.length, 11).setValues(add2.map(function (x) { return x.slice(0, 11); }));
    add2.forEach(function (x) { if (x[11]) auditOne_(user.nm, "Modjo sales", x[2] + "/" + x[4], x[3] + " · " + x[5] + " · " + x[1], x[11], x[6] + " × " + (x[7] === "" ? "no price" : x[7]), why); });
    log_(user.nm, "Modjo sales saved", "", w2, add2.length + " line" + (add2.length > 1 ? "s" : "") + " for " + L.cwLabel(w2));
    return { ok: true, msg: "Saved " + add2.length + " sales line" + (add2.length > 1 ? "s" : "") + " for " + L.cwLabel(w2) + "." };
  }
  return { ok: false, error: "Unknown request." };
}
// ---------------------------------------------------------------- 33.0: service slaughter tracker
// Production (the Production form, or "svc" in the Forms cell) and the admin enter each service customer's planned,
// booked and confirmed heads per species and day, and the hot carcass weight of every carcass. The admin, production,
// the briefing readers (Tadele, Dr. Henok, Ashenafi) and the Managing Director read the report. Nothing is deleted:
// every save adds rows, the latest row for a day, customer and species (and carcass number) counts, a carcass taken
// out keeps its row with an empty weight, and every change of a saved figure is in Audit.
function svtAccess_(user) {
  // 38.0 (Tadele): the service slaughter tracker (hot carcass weight per customer and species, Plan & bookings) is
  // removed: nobody sees it and no action of it runs. Its sheets are left as they are.
  return { v: false, e: false };
}
function svtCust_() {   // 34.0: "OWN" is LUNA's own and export slaughter, for the confirmed plan only (no carcass weights)
  return [{ id: "OWN", nm: "Own & export (LUNA)", own: true }].concat(cusRows_().filter(function (r) { return r[3] !== "N"; }).map(function (r) { return { id: r[0], nm: r[1] }; }));
}
function svtNum_(v) { if (v === "" || v === null || v === undefined) return null; var x = Number(String(v).replace(/,/g, "")); return isFinite(x) ? x : NaN; }
function svtBook_(f, t) {
  return sheet_("svc_book").getDataRange().getValues().slice(1).map(function (r) {
    return { d: iso_(r[0]), cu: String(r[1]).trim(), sp: String(r[3]).trim(), pl: svtNum_(r[4]), bk: svtNum_(r[5]), cf: svtNum_(r[6]), by: String(r[7] || ""), at: at_(r[8]) };
  }).filter(function (r) { return L.isISO(r.d) && r.cu && r.sp && (!f || (r.d >= f && r.d <= t)); });
}
function svtHcw_(f, t) {
  return sheet_("svc_hcw").getDataRange().getValues().slice(1).map(function (r) {
    var kg = svtNum_(r[5]);
    return { d: iso_(r[0]), cu: String(r[1]).trim(), sp: String(r[3]).trim(), no: Number(r[4]) || 0, kg: kg === null || isNaN(kg) ? null : kg, by: String(r[6] || ""), at: at_(r[7]) };
  }).filter(function (r) { return L.isISO(r.d) && r.cu && r.sp && r.no > 0 && (!f || (r.d >= f && r.d <= t)); });
}
function svtData_(user, q) {
  var a = svtAccess_(user), t = today_(), to = L.isISO(q.t) && q.t <= L.addDays(t, 62) ? q.t : t, fr = L.isISO(q.f) && q.f <= to ? q.f : L.addDays(to, -13);
  if (L.diff(to, fr) > 130) fr = L.addDays(to, -130);
  return { ok: true, t: t, f: fr, to: to, me: { u: user.u, nm: user.nm, e: a.e, admin: !!user.admin }, cust: svtCust_(), book: svtBook_(fr, to), hcw: svtHcw_(fr, to), kg: L.SVC_KG };
}
function svt_(q, user) {
  var a = svtAccess_(user);
  if (!a.v) return { ok: false, error: "The service slaughter tracker is not open for you. Ask the admin." };
  if (q.a === "svtData") return svtData_(user, q);
  if (!a.e) return { ok: false, error: "Only production or the admin can enter service slaughter figures." };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var r = svtDo_(q, user);
    if (r && r.ok === false) { log_(user.nm, "Service slaughter blocked", "", q.d || "", r.error); return r; }
    var d = svtData_(user, q); if (r && r.msg) d.msg = r.msg; return d;
  } finally { lock.releaseLock(); }
}
function svtDo_(q, user) {
  var t = today_(), why = fsTxt_(q.why, 300), at = now_(), d = iso_(q.d);
  var cust = {}; svtCust_().forEach(function (c) { cust[c.id] = c; });
  if (q.a === "svtBook") {                                   // planned, booked and confirmed heads for a day
    if (!L.isISO(d) || d > L.addDays(t, 60) || d < "2020-01-01") return { ok: false, error: "Choose a day up to 60 days ahead." };
    var eff = L.svcBookEff(svtBook_(d, d)), add = [], ch = 0, bad = "", seen = {};
    (Array.isArray(q.lines) ? q.lines : []).forEach(function (l) {
      var cu = cust[String(l.cu || "")], sp = String(l.sp || "");
      if (!cu || !L.svcSp(sp) || L.svcSp(sp) === sp) { bad = bad || "A customer or species is not in the list. Reload and try again."; return; }
      if (seen[cu.id + "|" + sp]) { bad = bad || cu.nm + ", " + L.svcSp(sp) + " is on two lines. Keep one."; return; }
      seen[cu.id + "|" + sp] = 1;
      var v = [svtNum_(l.pl), svtNum_(l.bk), svtNum_(l.cf)];
      if (v.some(function (x) { return x !== null && (isNaN(x) || x < 0 || x > 100000 || Math.round(x) !== x); })) { bad = bad || "Heads for " + cu.nm + ", " + L.svcSp(sp) + " must be whole numbers."; return; }
      var old = eff[d + "|" + cu.id + "|" + sp], same = old && String(old.pl) === String(v[0]) && String(old.bk) === String(v[1]) && String(old.cf) === String(v[2]);
      if (same || (!old && v.every(function (x) { return x === null; }))) return;
      if (old) ch++;
      add.push([d, cu.id, cu.nm, sp, v[0] === null ? "" : v[0], v[1] === null ? "" : v[1], v[2] === null ? "" : v[2], user.nm, at,
        old ? [old.pl, old.bk, old.cf].map(function (x) { return x === null ? "-" : x; }).join(" / ") : ""]);
    });
    if (bad) return { ok: false, error: bad };
    if (!add.length) return { ok: true, msg: "Nothing changed." };
    if (ch && why.length < 3) return { ok: false, error: "You changed " + ch + " saved line" + (ch > 1 ? "s" : "") + ". Give the reason in a few words.", confirm: true };
    var sh = sheet_("svc_book"); sh.getRange(sh.getLastRow() + 1, 1, add.length, 9).setValues(add.map(function (x) { return x.slice(0, 9); }));
    add.forEach(function (x) { if (x[9]) auditOne_(user.nm, "Service slaughter plan", x[1] + "/" + x[3], x[2] + " · " + L.svcSp(x[3]) + " · " + x[0], x[9], [x[4], x[5], x[6]].map(function (y) { return y === "" ? "-" : y; }).join(" / "), why); });
    log_(user.nm, "Service slaughter plan saved", "", d, add.length + " line" + (add.length > 1 ? "s" : ""));
    return { ok: true, msg: "Saved " + add.length + " line" + (add.length > 1 ? "s" : "") + " for " + d + "." };
  }
  if (q.a === "svtHcw") {                                    // hot carcass weights for one day, customer and species
    var cu2 = cust[String(q.cu || "")], sp2 = String(q.sp || "");
    if (!L.isISO(d) || d > t || d < "2020-01-01") return { ok: false, error: "Choose a day up to today." };
    if (!cu2 || cu2.own || L.svcSp(sp2) === sp2) return { ok: false, error: "Choose the service customer and the species." };
    var have = L.svcHcwEff(svtHcw_(d, d).filter(function (r) { return r.cu === cu2.id && r.sp === sp2; }), true), byNo = {}, top = 0;
    have.forEach(function (r) { byNo[r.no] = r; if (r.no > top) top = r.no; });
    var rng = L.SVC_KG[sp2], rows = [], ch2 = 0, bad2 = "", kgOf = function (v) { var x = svtNum_(v); return x === null || isNaN(x) ? x : Math.round(x * 100) / 100; };
    (Array.isArray(q.set) ? q.set : []).forEach(function (s) {
      var no = Number(s.no), old = byNo[no]; if (!old) { bad2 = bad2 || "Carcass " + s.no + " is not saved. Reload and try again."; return; }
      var kg = kgOf(s.kg);
      if (kg !== null && !L.svcKgOk(sp2, kg)) { bad2 = bad2 || "Carcass " + no + ": " + s.kg + " kg is outside " + rng[0] + " to " + rng[1] + " kg for " + L.svcSp(sp2) + "."; return; }
      if (kg === old.kg) return;
      ch2++; rows.push([d, cu2.id, cu2.nm, sp2, no, kg === null ? "" : kg, user.nm, at, old.kg === null ? "removed" : old.kg]);
    });
    (Array.isArray(q.add) ? q.add : []).slice(0, 3000).forEach(function (v) {
      var kg = kgOf(v);
      if (kg === null) return;
      if (isNaN(kg) || !L.svcKgOk(sp2, kg)) { bad2 = bad2 || v + " kg is outside " + rng[0] + " to " + rng[1] + " kg for " + L.svcSp(sp2) + ". Check it and save again."; return; }
      top++; rows.push([d, cu2.id, cu2.nm, sp2, top, kg, user.nm, at, ""]);
    });
    if (bad2) return { ok: false, error: bad2 };
    if (!rows.length) return { ok: true, msg: "Nothing changed." };
    if (ch2 && why.length < 3) return { ok: false, error: "You changed or took out " + ch2 + " saved carcass" + (ch2 > 1 ? "es" : "") + ". Give the reason in a few words.", confirm: true };
    var sh2 = sheet_("svc_hcw"); sh2.getRange(sh2.getLastRow() + 1, 1, rows.length, 8).setValues(rows.map(function (x) { return x.slice(0, 8); }));
    rows.forEach(function (x) { if (x[8] !== "") auditOne_(user.nm, "Hot carcass weight", x[1] + "/" + x[3] + "/" + x[4], x[2] + " · " + L.svcSp(x[3]) + " · carcass " + x[4] + " · " + x[0], x[8], x[5] === "" ? "removed" : x[5], why); });
    var nAdd = rows.length - ch2;
    log_(user.nm, "Hot carcass weights saved", "", d, cu2.nm + " · " + L.svcSp(sp2) + ": " + nAdd + " added, " + ch2 + " changed");
    return { ok: true, msg: (nAdd ? "Saved " + nAdd + " carcass" + (nAdd > 1 ? "es" : "") : "") + (nAdd && ch2 ? " and " : "") + (ch2 ? (nAdd ? "" : "Saved ") + ch2 + " change" + (ch2 > 1 ? "s" : "") : "") + " for " + cu2.nm + ", " + L.svcSp(sp2) + "." };
  }
  return { ok: false, error: "Unknown request." };
}
// The last full company week that ends on or before d, with the week before and the year to date (for the weekly briefing).
function fsBrief_(d, cost) {
  try {
    var w = L.cwOf(d); var s = w.e <= d ? w.s : L.addDays(w.s, -7);
    var S = L.salesReport(fsLines_(), fsCust_(), fsProd_(), s), F = cost ? L.finReport(fsCost_(), fsItems_(), s) : null;
    var lite = function (R, f) { return R ? { has: R.has, hasPrev: R.hasPrev, cur: f(R.cur), prev: f(R.prev), ytd: f(R.ytd), trend: R.trend } : null; };
    return { w: s, label: L.cwLabel(s), insS: L.fsInsight(S, null), insF: F ? L.fsInsight(null, F) : [],
      s: lite(S, function (x) { return { t: x.t, loc: x.loc, svc: x.svc, top: x.byC.slice(0, 5).map(function (c) { return [c.nm, c.t, c.ty]; }), n: x.n }; }),
      f: lite(F, function (x) { return { sum: x.sum, el: x.el, top: x.items.slice(0, 5).map(function (i) { return [i.nm, i.a]; }) }; }) };
  } catch (e) { return null; }
}
// The finance and sales part of the weekly briefing email.
function fsMailPart_(d, cost, k) {
  var B = fsBrief_(d, cost); if (!B) return "";
  var S = B.s, F = B.f, out = "", chg = function (a, b) { return b ? k.chg((a - b) / b) : ""; };
  var ul = function (arr) { var x = arr.map(function (f) { return '<li style="font:13px/1.45 Arial;margin:3px 0">' + k.e(f[1]) + "</li>"; }).join(""); return x ? '<ul style="margin:8px 0 0;padding-left:18px">' + x + "</ul>" : ""; };
  var head = k.th(["ETB", "This week", "Week before", "Change", "Year to date"]);
  // 31.0: finance and Modjo local sales are separate departments, so each has its own section
  if (F && (F.has || F.hasPrev)) {
    var c = F.cur.sum, p = F.prev.sum, y = F.ytd.sum;
    out += k.bar("Finance", k.e(B.label)) + k.tbl(head +
      k.td(["<b>Total operating cost</b>", "<b>" + k.n(c.op) + "</b>", k.n(p.op), chg(c.op, p.op), k.n(y.op)], true) +
      k.td(["&nbsp;&nbsp;&nbsp;&nbsp;Manufacturing cost", k.n(c.mfg), k.n(p.mfg), chg(c.mfg, p.mfg), k.n(y.mfg)]) +
      k.td(["&nbsp;&nbsp;&nbsp;&nbsp;Period cost", k.n(c.per), k.n(p.per), chg(c.per, p.per), k.n(y.per)]) +
      k.td(["&nbsp;&nbsp;&nbsp;&nbsp;Variable", k.n(c.vr), k.n(p.vr), chg(c.vr, p.vr), k.n(y.vr)]) +
      k.td(["&nbsp;&nbsp;&nbsp;&nbsp;Fixed", k.n(c.fx), k.n(p.fx), chg(c.fx, p.fx), k.n(y.fx)]) +
      k.td(["Capital expenditure", k.n(c.cx), k.n(p.cx), chg(c.cx, p.cx), k.n(y.cx)])) + ul(B.insF);
  }
  if (S && (S.has || S.hasPrev)) {
    out += k.bar("Modjo local sales", k.e(B.label)) + k.tbl(head +
      k.td(["<b>Modjo sales</b>", "<b>" + k.n(S.cur.t) + "</b>", k.n(S.prev.t), chg(S.cur.t, S.prev.t), k.n(S.ytd.t)], true) +
      k.td(["&nbsp;&nbsp;&nbsp;&nbsp;Local customers", k.n(S.cur.loc), k.n(S.prev.loc), chg(S.cur.loc, S.prev.loc), k.n(S.ytd.loc)]) +
      k.td(["&nbsp;&nbsp;&nbsp;&nbsp;Service slaughter", k.n(S.cur.svc), k.n(S.prev.svc), chg(S.cur.svc, S.prev.svc), k.n(S.ytd.svc)])) + ul(B.insS);
  }
  return out;
}

// ---------------------------------------------------------------- 27.0: material management (MM)
// Who: the admin and anybody whose Forms cell in Users says "mm". Approvers: the admin and the MM head (a role that reads
// like "MM Administration Head" or "Materials manager"). Nobody approves their own entry. Every change is in the Log and in
// Audit (old and new value); history is never deleted: items and prices are archived, movements are rejected or reversed.
var MM_HEAD_ROLE_ = /\bmm\b.*(head|manager)|material.*(head|manager)/i;
function mmCfg_() {
  var c = {}; try { c = JSON.parse(settingsRaw_("mm") || "{}") || {}; } catch (e) { c = {}; }
  var arr = function (x) { return Array.isArray(x) ? x.map(String).filter(String) : []; };
  var m = c.mail || {};
  return { depts: arr(c.depts), cats: arr(c.cats), units: arr(c.units), cur: String(c.cur || ""),
    mail: { on: !!m.on, to: arr(m.to).filter(okEmail_), hour: m.hour === undefined || m.hour === null || m.hour === "" ? null : Number(m.hour), days: Array.isArray(m.days) ? m.days.map(Number) : [1, 2, 3, 4, 5, 6, 7] },
    last: c.last || null };
}
function mmSaveCfg_(c) { setSetting_("mm", JSON.stringify(c)); }
function auditOne_(by, form, code, field, old, nw, why) {
  sheet_("Audit").appendRow([now_(), by, form, today_(), String(code || ""), field, old === null || old === undefined ? "" : String(old), nw === null || nw === undefined ? "" : String(nw), why || ""]);
}
function mmItems_() {
  return sheet_("mm_items").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r) {
    return { c: String(r[0]).trim(), nm: String(r[1]), cat: String(r[2] || ""), u: String(r[3] || ""), min: Number(r[4]) || 0, rq: Number(r[5]) || 0, bm: r[6] === "" ? "" : Number(r[6]) || 0,
      sb: String(r[7] || ""), sq: r[8] === "" ? "" : Number(r[8]) || 0, lot: yes_(r[9]), exp: yes_(r[10]), dp: String(r[11] || ""), on: String(r[12] || "Y").toUpperCase() !== "N", nt: String(r[13] || ""),
      at: at_(r[14]), by: String(r[15] || ""), uat: at_(r[16]), uby: String(r[17] || "") };
  });
}
function mmPrices_() {
  return sheet_("mm_prices").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r) {
    return { id: String(r[0]), c: String(r[1]), su: String(r[2] || ""), cu: String(r[3] || ""), u: String(r[4] || ""), p: Number(r[5]) || 0, ef: iso_(r[6]), by: String(r[7] || ""), at: at_(r[8]), st: String(r[9] || "active"), nt: String(r[10] || "") };
  });
}
function mmMoves_() {
  return sheet_("mm_moves").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r, i) {
    return { id: String(r[0]), at: at_(r[1]), d: iso_(r[2]), by: String(r[3] || ""), ty: String(r[4]), c: String(r[5]), nm: String(r[6] || ""), q: Number(r[7]) || 0, u: String(r[8] || ""), dp: String(r[9] || ""),
      rf: String(r[10] || ""), lt: String(r[11] || ""), ex: iso_(r[12]), su: String(r[13] || ""), up: r[14] === "" ? "" : Number(r[14]) || 0, cu: String(r[15] || ""), rs: String(r[16] || ""), st: String(r[17] || "approved"),
      ab: String(r[18] || ""), aa: at_(r[19]), nt: String(r[20] || ""), rcv: r[21] === "" ? "" : Number(r[21]) || 0, rej: r[22] === "" ? "" : Number(r[22]) || 0, ins: String(r[23] || ""), byu: String(r[24] || ""), row: i + 2 };
  });
}
function mmReqs_() {
  return sheet_("mm_requests").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r, i) {
    return { id: String(r[0]), at: at_(r[1]), by: String(r[2] || ""), dp: String(r[3] || ""), c: String(r[4]), nm: String(r[5] || ""), q: Number(r[6]) || 0, u: String(r[7] || ""), nb: iso_(r[8]), su: String(r[9] || ""),
      rs: String(r[10] || ""), st: String(r[11] || "pending"), db: String(r[12] || ""), da: at_(r[13]), nt: String(r[14] || ""), rf: String(r[15] || ""), byu: String(r[16] || ""), row: i + 2 };
  });
}
// 27.2: usage standards (packing, hygiene & sanitation). An item can have several lines, each a factor per basis (L.MM_BASES).
function mmStds_() {
  return sheet_("mm_std").getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]).trim(); }).map(function (r) {
    return { id: String(r[0]), c: String(r[1]).trim(), b: String(r[2] || "").trim(), f: Number(r[3]) || 0, u: String(r[4] || ""), nt: String(r[5] || ""), on: String(r[6] || "Y").toUpperCase() !== "N", uat: at_(r[7]), uby: String(r[8] || "") };
  });
}
// 27.2: export vehicles a day {date: {n, nt, by, at}}; the latest row for a date counts.
function mmVeh_() {
  var out = {};
  sheet_("mm_veh").getDataRange().getValues().slice(1).forEach(function (r) {
    var d = iso_(r[0]); if (!L.isISO(d)) return; out[d] = { n: Number(r[1]) || 0, nt: String(r[2] || ""), by: String(r[3] || ""), at: at_(r[4]) };
  });
  return out;
}
function mmData_(user) {
  var c = mmCfg_(), out = { ok: true, items: mmItems_(), prices: mmPrices_(), moves: mmMoves_(), reqs: mmReqs_(), stds: mmStds_(), veh: mmVeh_(), cfg: { depts: c.depts, cats: c.cats, units: c.units, cur: c.cur },
    me: { u: user.u, nm: user.nm, head: !!user.mmHead, admin: !!user.admin }, heads: mmHeads_() };
  if (user.admin) out.mail = { cfg: c.mail, last: c.last, users: users_().filter(function (u) { return u.active && u.mm; }).map(function (u) { return { u: u.u, nm: u.nm, email: u.email }; }) };
  out.moves.forEach(function (m) { delete m.row; }); out.reqs.forEach(function (r) { delete r.row; });
  return out;
}
// Heads slaughtered and carcasses produced per day (for the usage standards), the last 400 days.
function mmHeads_() {
  try {
    var map = loadData_(), get = getter_(map), t = today_(), out = {};
    // 27.2: [goat & sheep heads, cattle heads, goat & sheep carcasses, beef carcasses, veal carcasses, beef carcass kg]
    L.mdDays(L.addDays(t, -400), t, get).forEach(function (x) { var r = L.mmDayRow(x); if (r.some(function (v) { return v; })) out[x.d] = r; });
    return out;
  } catch (e) { return {}; }
}
function mmNum_(v) { var x = Number(String(v == null ? "" : v).replace(/,/g, "")); return isFinite(x) ? x : NaN; }
function mm_(q, user) {
  if (!user.mm) return { ok: false, error: "Material management is not open for you. Ask the admin." };
  if (q.a === "mmData") return mmData_(user);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var r = mmDo_(q, user);
    if (r && r.ok === false) { log_(user.nm, "MM blocked", "", "", r.error); return r; }
    var d = mmData_(user); if (r && r.msg) d.msg = r.msg; return d;
  } finally { lock.releaseLock(); }
}
function mmDo_(q, user) {
  var t = today_(), c = mmCfg_(), head = !!user.mmHead, why = String(q.why || "").replace(/\s+/g, " ").trim().slice(0, 300);
  var items = mmItems_(), byC = {}; items.forEach(function (i) { byC[i.c] = i; });
  var IH = HEAD.mm_items.length;
  if (q.a === "mmCfg") {                                 // departments, categories, units, currency (the MM head or the admin)
    if (!head) return { ok: false, error: "Only the MM head or the admin can change these lists." };
    var clean = function (x) { return (Array.isArray(x) ? x : String(x || "").split(/[\n,;]+/)).map(function (s) { return String(s).replace(/\s+/g, " ").trim().slice(0, 40); }).filter(String).filter(function (s, i, a) { return a.indexOf(s) === i; }).slice(0, 60); };
    var raw = {}; try { raw = JSON.parse(settingsRaw_("mm") || "{}") || {}; } catch (e) { raw = {}; }
    var nw = { depts: clean(q.depts), cats: clean(q.cats), units: clean(q.units), cur: String(q.cur || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) };
    ["depts", "cats", "units", "cur"].forEach(function (k) { var o = JSON.stringify(c[k]), n = JSON.stringify(nw[k]); if (o !== n) { auditOne_(user.nm, "MM settings", "", k, o, n, why); raw[k] = nw[k]; } });
    mmSaveCfg_(raw); log_(user.nm, "MM settings changed", "", "", "departments " + nw.depts.length + ", categories " + nw.cats.length + ", units " + nw.units.length + (nw.cur ? ", currency " + nw.cur : ""));
    return { ok: true, msg: "Saved." };
  }
  if (q.a === "mmMail" || q.a === "mmMailTest") {       // the MM report email: recipients and schedule (the admin only)
    if (!user.admin) return { ok: false, error: "Only the admin can set who gets the material report." };
    var raw2 = {}; try { raw2 = JSON.parse(settingsRaw_("mm") || "{}") || {}; } catch (e) { raw2 = {}; }
    if (q.a === "mmMailTest") {
      var to = c.mail.to; if (!to.length) return { ok: false, error: "Add at least one recipient first." };
      var res = mmSendReport_(t, "test by " + user.nm); return res.ok ? { ok: true, msg: "Sent to " + to.join(", ") + "." } : { ok: false, error: "Not sent: " + res.error };
    }
    var list = (Array.isArray(q.to) ? q.to : String(q.to || "").split(/[\s,;]+/)).map(function (s) { return String(s).trim(); }).filter(String);
    var bad = list.filter(function (x) { return !okEmail_(x); }); if (bad.length) return { ok: false, error: "Not an email address: " + bad.join(", ") };
    var hr = q.hour === "" || q.hour === null || q.hour === undefined ? null : Number(q.hour);
    if (hr !== null && !(hr >= 0 && hr <= 23 && Math.floor(hr) === hr)) return { ok: false, error: "Choose the hour (0 to 23)." };
    var days = (Array.isArray(q.days) ? q.days : []).map(Number).filter(function (x) { return x >= 1 && x <= 7; });
    if (q.on && (!list.length || hr === null || !days.length)) return { ok: false, error: "To switch it on, set the recipients, the hour and at least one day." };
    var m2 = { on: !!q.on, to: list, hour: hr, days: days.length ? days : [1, 2, 3, 4, 5, 6, 7] };
    auditOne_(user.nm, "MM report email", "", "schedule", JSON.stringify(c.mail), JSON.stringify(m2), why);
    raw2.mail = m2; mmSaveCfg_(raw2); log_(user.nm, "MM report email " + (m2.on ? "on" : "off"), "", "", m2.to.length + " recipient(s), " + (hr === null ? "no hour" : hr + ":00"));
    return { ok: true, msg: m2.on ? "On. It goes at " + hr + ":00 on the days you chose." : "Saved. The email stays off." };
  }
  if (q.a === "mmItem") {                               // add or edit an item (the MM head or the admin)
    if (!head) return { ok: false, error: "Only the MM head or the admin can add or change items." };
    var nm = String(q.nm || "").replace(/\s+/g, " ").trim(), code = String(q.c || "").trim().toUpperCase(), cur0 = code ? byC[code] : null;
    if (code && !cur0) return { ok: false, error: "Item not found." };
    if (nm.length < 2 || nm.length > 60) return { ok: false, error: "Type the item name (2 to 60 letters)." };
    var u = String(q.un || "").trim(); if (!u) return { ok: false, error: "Choose the unit." };     // 27.2: was q.u, which the app fills with the user name
    if (cur0 && cur0.u !== u && mmMoves_().some(function (m) { return m.c === code; })) return { ok: false, error: "The unit cannot change once the item has movements. Archive it and add a new item." };
    var num = function (v, lab) { if (v === "" || v === null || v === undefined) return ""; var x = mmNum_(v); if (!(x >= 0)) throw new Error(lab); return x; };
    var vals;
    try { vals = { min: num(q.min, "Minimum must be 0 or more."), rq: num(q.rq, "Reorder quantity must be 0 or more."), bm: num(q.bm, "Budget must be 0 or more."), sq: num(q.sq, "Standard must be 0 or more.") }; }
    catch (e) { return { ok: false, error: e.message }; }
    var sb = /^(SHG|CAT)$/.test(String(q.sb || "")) ? String(q.sb) : "";
    if (vals.sq !== "" && vals.sq > 0 && !sb) return { ok: false, error: "Choose what the standard is per (a goat & sheep head or a cattle head)." };
    var dup = items.filter(function (i) { return i.c !== code && normName_(i.nm) === normName_(nm); })[0];
    if (dup) return { ok: false, error: "“" + dup.nm + "” already exists" + (dup.on ? "." : " (archived). Switch it on again instead.") };
    var row = [code, nm, String(q.cat || "").trim().slice(0, 40), u, vals.min === "" ? 0 : vals.min, vals.rq === "" ? 0 : vals.rq, vals.bm, sb, vals.sq, q.lot ? "Y" : "N", q.exp ? "Y" : "N", String(q.dp || "").trim().slice(0, 40), cur0 ? (cur0.on ? "Y" : "N") : "Y", String(q.nt || "").slice(0, 200)];
    var sh = sheet_("mm_items");
    if (!cur0) {
      var base = nm.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").trim().split(/\s+/).map(function (w) { return w.slice(0, 3); }).join("").slice(0, 6) || "ITEM", n = 1;
      code = "MM-" + base; while (byC[code]) code = "MM-" + base + (++n);
      row[0] = code;
      sh.appendRow(row.concat([now_(), user.nm, now_(), user.nm]));
      auditOne_(user.nm, "MM item", code, "added", "", nm + " (" + u + ")", why);
      log_(user.nm, "MM item added", "", "", nm + " (" + code + ")");
      return { ok: true, msg: "Added " + nm + "." };
    }
    var F = ["code", "name", "category", "unit", "minimum", "reorder qty", "budget a month", "standard basis", "standard a head", "lot tracked", "expiry tracked", "department", "active", "notes"];
    var old = [cur0.c, cur0.nm, cur0.cat, cur0.u, cur0.min, cur0.rq, cur0.bm, cur0.sb, cur0.sq, cur0.lot ? "Y" : "N", cur0.exp ? "Y" : "N", cur0.dp, cur0.on ? "Y" : "N", cur0.nt], ch = 0;
    for (var f = 1; f < F.length; f++) if (String(old[f]) !== String(row[f])) { auditOne_(user.nm, "MM item", code, F[f], old[f], row[f], why); ch++; }
    if (!ch) return { ok: true, msg: "Nothing changed." };
    var rr = mmRow_(sh, code); sh.getRange(rr, 1, 1, 14).setValues([row]); sh.getRange(rr, 17, 1, 2).setValues([[now_(), user.nm]]);
    log_(user.nm, "MM item changed", "", "", nm + " (" + code + "), " + ch + " field(s)");
    return { ok: true, msg: "Saved " + nm + "." };
  }
  if (q.a === "mmItemOn") {                             // archive (never delete) or switch on again
    if (!head) return { ok: false, error: "Only the MM head or the admin can archive items." };
    var it = byC[String(q.c || "")]; if (!it) return { ok: false, error: "Item not found." };
    if (!why) return { ok: false, error: "Give the reason." };
    if (!q.on) {
      var bk = L.mmBook(items, mmMoves_(), [], t, t, null), bal = bk.rows.filter(function (o) { return o.c === it.c; })[0];
      if (bal && Math.abs(bal.close) > 1e-9 && !q.force) return { ok: false, error: it.nm + " still has " + bal.close + " " + it.u + " in stock. Issue, return or write it off first, or confirm to archive anyway.", confirm: true };
    }
    var sh2 = sheet_("mm_items"), r2 = mmRow_(sh2, it.c); sh2.getRange(r2, 13).setValue(q.on ? "Y" : "N"); sh2.getRange(r2, 17, 1, 2).setValues([[now_(), user.nm]]);
    auditOne_(user.nm, "MM item", it.c, "active", it.on ? "Y" : "N", q.on ? "Y" : "N", why);
    log_(user.nm, q.on ? "MM item switched on" : "MM item archived", "", "", it.nm + " · " + why);
    return { ok: true, msg: (q.on ? "Switched on: " : "Archived: ") + it.nm + "." };
  }
  if (q.a === "mmPrice") {                              // a new price line; older prices stay for the days before it
    if (!head) return { ok: false, error: "Only the MM head or the admin can change prices." };
    var pi = byC[String(q.c || "")]; if (!pi) return { ok: false, error: "Item not found." };
    var pp = mmNum_(q.p), cu = String(q.cu || c.cur || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3), ef = String(q.ef || ""), su = String(q.su || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!(pp > 0)) return { ok: false, error: "Type the price (above 0)." };
    if (!cu) return { ok: false, error: "Choose the currency." };
    if (!L.isISO(ef)) return { ok: false, error: "Choose the effective date." };
    if (!su) return { ok: false, error: "Type the supplier." };
    var ps = sheet_("mm_prices"), prs = mmPrices_(), same = prs.filter(function (p) { return p.c === pi.c && p.su.toLowerCase() === su.toLowerCase() && p.ef === ef && p.st === "active"; })[0];
    if (same) {
      var sr = mmRowId_(ps, same.id); ps.getRange(sr, 10).setValue("replaced");
      auditOne_(user.nm, "MM price", pi.c, "price " + su + " from " + ef, same.p + " " + same.cu, pp + " " + cu, why || "Corrected");
    } else {
      var prev = L.mmPrice(prs, pi.c, ef);
      auditOne_(user.nm, "MM price", pi.c, "price from " + ef + " (" + su + ")", prev ? prev.p + " " + prev.cu + " (" + prev.su + ", from " + prev.ef + ")" : "", pp + " " + cu, why);
    }
    ps.appendRow(["P" + Date.now(), pi.c, su, cu, pi.u, pp, ef, user.nm, now_(), "active", String(q.nt || "").slice(0, 200)]);
    log_(user.nm, "MM price saved", "", "", pi.nm + ": " + pp + " " + cu + " a " + pi.u + " from " + ef + " (" + su + ")");
    return { ok: true, msg: "Price saved for " + pi.nm + "." };
  }
  if (q.a === "mmStd") {                                // 27.2: add or change a usage standard line (the MM head or the admin)
    if (!head) return { ok: false, error: "Only the MM head or the admin can set standards." };
    var si = byC[String(q.c || "")]; if (!si) return { ok: false, error: "Item not found." };
    var sb2 = String(q.b || ""); if (!L.MM_BASE[sb2]) return { ok: false, error: "Choose what the standard is per." };
    var sf = mmNum_(q.f); if (!(sf > 0)) return { ok: false, error: "Type the standard (above 0)." };
    var snt = String(q.nt || "").replace(/\s+/g, " ").trim().slice(0, 80), ss = sheet_("mm_std"), all = mmStds_();
    var scur = q.id ? all.filter(function (x) { return x.id === String(q.id); })[0] : null;
    if (q.id && !scur) return { ok: false, error: "Standard not found." };
    var sdup = all.filter(function (x) { return x.on && x.c === si.c && x.b === sb2 && normName_(x.nt) === normName_(snt) && (!scur || x.id !== scur.id); })[0];
    if (sdup) return { ok: false, error: si.nm + " already has a standard " + L.MM_BASE[sb2] + (snt ? " (" + snt + ")" : "") + ". Change that line instead." };
    var sdesc = function (f, u, b, nt) { return f + " " + u + " " + (L.MM_BASE[b] || b) + (nt ? " (" + nt + ")" : ""); }, snew = sdesc(sf, si.u, sb2, snt);
    if (!scur) {
      ss.appendRow(["S" + Date.now(), si.c, sb2, sf, si.u, snt, "Y", now_(), user.nm]);
      auditOne_(user.nm, "MM standard", si.c, "standard", "", snew, why);
      log_(user.nm, "MM standard added", "", "", si.nm + ": " + snew);
      return { ok: true, msg: "Standard added for " + si.nm + "." };
    }
    var sold = sdesc(scur.f, scur.u, scur.b, scur.nt) + (scur.on ? "" : " (off)");
    if (sold === snew) return { ok: true, msg: "Nothing changed." };
    ss.getRange(mmRowId_(ss, scur.id), 3, 1, 7).setValues([[sb2, sf, si.u, snt, "Y", now_(), user.nm]]);
    auditOne_(user.nm, "MM standard", si.c, "standard", sold, snew, why);
    log_(user.nm, "MM standard changed", "", "", si.nm + ": " + snew);
    return { ok: true, msg: "Standard saved for " + si.nm + "." };
  }
  if (q.a === "mmVeh") {                                // 27.2: export vehicles loaded on a day (any MM user); a correction needs a reason
    var vd = String(q.d || ""); if (!L.isISO(vd) || vd > t) return { ok: false, error: "Choose the date (today or before)." };
    var vn = mmNum_(q.n); if (!(vn >= 0 && vn <= 1000 && Math.floor(vn) === vn)) return { ok: false, error: "Type the number of export vehicles (a whole number)." };
    var vnt = String(q.nt || "").replace(/\s+/g, " ").trim().slice(0, 120), vold = mmVeh_()[vd];
    if (vold && vold.n === vn && vold.nt === vnt) return { ok: true, msg: "Nothing changed." };
    if (vold && !why) return { ok: false, error: vd + " already has " + vold.n + " vehicle(s). Give the reason for the correction." };
    sheet_("mm_veh").appendRow([vd, vn, vnt, user.nm, now_()]);
    auditOne_(user.nm, "MM export vehicles", vd, "vehicles", vold ? String(vold.n) : "", String(vn), why);
    log_(user.nm, vold ? "MM export vehicles corrected" : "MM export vehicles recorded", "", "", vd + ": " + vn + (vnt ? " (" + vnt + ")" : "") + (why ? " · " + why : ""));
    return { ok: true, msg: "Export vehicles saved for " + vd + "." };
  }
  if (q.a === "mmStdOff") {
    if (!head) return { ok: false, error: "Only the MM head or the admin can set standards." };
    if (!why) return { ok: false, error: "Give the reason." };
    var ss2 = sheet_("mm_std"), sl2 = mmStds_().filter(function (x) { return x.id === String(q.id); })[0]; if (!sl2) return { ok: false, error: "Standard not found." };
    ss2.getRange(mmRowId_(ss2, sl2.id), 7, 1, 3).setValues([["N", now_(), user.nm]]);
    auditOne_(user.nm, "MM standard", sl2.c, "active", "Y", "N", why);
    log_(user.nm, "MM standard switched off", "", "", sl2.c + " " + sl2.f + " " + sl2.u + " " + (L.MM_BASE[sl2.b] || sl2.b) + " · " + why);
    return { ok: true, msg: "Standard switched off." };
  }
  if (q.a === "mmPriceOff") {
    if (!head) return { ok: false, error: "Only the MM head or the admin can change prices." };
    if (!why) return { ok: false, error: "Give the reason." };
    var ps2 = sheet_("mm_prices"), pl = mmPrices_().filter(function (p) { return p.id === String(q.id); })[0]; if (!pl) return { ok: false, error: "Price not found." };
    ps2.getRange(mmRowId_(ps2, pl.id), 10).setValue("archived");
    auditOne_(user.nm, "MM price", pl.c, "status " + pl.su + " from " + pl.ef, pl.st, "archived", why);
    log_(user.nm, "MM price archived", "", "", pl.c + " " + pl.p + " " + pl.cu + " from " + pl.ef + " · " + why);
    return { ok: true, msg: "Price archived." };
  }
  if (q.a === "mmMove") return mmMove_(q, user, items, byC, c, t);
  if (q.a === "mmCount") {                              // a stock count: each difference becomes an adjustment waiting for approval
    var d = String(q.d || t); if (!L.isISO(d) || d > t) return { ok: false, error: "Choose the count date (today or before)." };
    var lines = (q.lines || []).filter(function (l) { return l && byC[l.c] && l.n !== "" && l.n !== null && l.n !== undefined; });
    if (!lines.length) return { ok: false, error: "Type at least one counted quantity." };
    var bk2 = L.mmBook(items, mmMoves_(), [], d, d, null), bookOf = {}; bk2.rows.forEach(function (o) { bookOf[o.c] = o.close; });
    var made = 0, ms = sheet_("mm_moves");
    for (var i = 0; i < lines.length; i++) {
      var cn = mmNum_(lines[i].n); if (!(cn >= 0)) return { ok: false, error: "Counted quantity for " + byC[lines[i].c].nm + " must be 0 or more." };
      var df = L.r2(cn - (bookOf[lines[i].c] || 0)); if (Math.abs(df) < 1e-9) continue;
      var rs = "Stock count " + d + ": book " + (bookOf[lines[i].c] || 0) + ", counted " + cn + (lines[i].rs ? ". " + String(lines[i].rs).slice(0, 200) : why ? ". " + why : "");
      ms.appendRow(mmRowOf_({ ty: "ADJ", d: d, c: lines[i].c, nm: byC[lines[i].c].nm, q: df, u: byC[lines[i].c].u, rf: String(q.rf || "COUNT-" + d), rs: rs, st: "pending" }, user));
      made++;
    }
    log_(user.nm, "MM stock count", "", d, lines.length + " item(s) counted, " + made + " difference(s) waiting for approval");
    return { ok: true, msg: made ? made + " difference(s) sent for approval." : "Counted. No differences." };
  }
  if (q.a === "mmDecide") {                              // approve or reject a pending movement (not your own)
    if (!head) return { ok: false, error: "Only the MM head or the admin can approve." };
    var mv = mmMoves_().filter(function (m) { return m.id === String(q.id); })[0]; if (!mv) return { ok: false, error: "Not found." };
    if (mv.st !== "pending") return { ok: false, error: "Already " + mv.st + "." };
    if (mv.byu === user.u || (!mv.byu && mv.by === user.nm)) return { ok: false, error: "Somebody else has to approve your own entry." };
    if (!q.ok && !why) return { ok: false, error: "Give the reason for rejecting." };
    if (q.ok && (mv.ty === "WO" || (mv.ty === "ADJ" && mv.q < 0))) {
      var bk3 = L.mmBook(items, mmMoves_(), [], t, t, null), b3 = bk3.rows.filter(function (o) { return o.c === mv.c; })[0];
      if (b3 && b3.close + mmSignedQ_(mv) < -1e-9) return { ok: false, error: "Approving this would take " + mv.nm + " below zero (" + b3.close + " " + mv.u + " in stock)." };
    }
    var ms2 = sheet_("mm_moves"); ms2.getRange(mv.row, 18, 1, 4).setValues([[q.ok ? "approved" : "rejected", user.nm, now_(), why || mv.nt]]);
    auditOne_(user.nm, "MM movement", mv.id, "status", "pending", q.ok ? "approved" : "rejected", why);
    log_(user.nm, q.ok ? "MM approved" : "MM rejected", "", mv.d, L.MM_TYPE[mv.ty].nm + " " + mv.nm + " " + mv.q + " " + mv.u + (why ? " · " + why : ""));
    return { ok: true, msg: q.ok ? "Approved." : "Rejected." };
  }
  if (q.a === "mmReverse") {                             // a wrong approved movement is reversed, never deleted
    if (!head) return { ok: false, error: "Only the MM head or the admin can reverse a movement." };
    if (!why) return { ok: false, error: "Give the reason." };
    var mv2 = mmMoves_().filter(function (m) { return m.id === String(q.id); })[0]; if (!mv2) return { ok: false, error: "Not found." };
    if (mv2.st !== "approved") return { ok: false, error: "Only an approved movement can be reversed." };
    if (/^REV:/.test(mv2.rf)) return { ok: false, error: "This is already a reversal." };
    var ms3 = sheet_("mm_moves"), sg = mmSignedQ_(mv2);
    var bk4 = L.mmBook(items, mmMoves_(), [], t, t, null), b4 = bk4.rows.filter(function (o) { return o.c === mv2.c; })[0];
    if (b4 && b4.close - sg < -1e-9) return { ok: false, error: "Reversing this would take " + mv2.nm + " below zero." };
    ms3.appendRow(mmRowOf_({ ty: "ADJ", d: t, c: mv2.c, nm: mv2.nm, q: -sg, u: mv2.u, dp: mv2.dp, rf: "REV:" + mv2.id, lt: mv2.lt, rs: "Reversal of " + L.MM_TYPE[mv2.ty].nm.toLowerCase() + " of " + mv2.d + ": " + why, st: "approved", ab: user.nm, aa: now_() }, user));
    ms3.getRange(mv2.row, 21).setValue((mv2.nt ? mv2.nt + " · " : "") + "reversed " + now_() + " by " + user.nm);
    auditOne_(user.nm, "MM movement", mv2.id, "reversed", mv2.q + " " + mv2.u, "", why);
    log_(user.nm, "MM reversed", "", mv2.d, L.MM_TYPE[mv2.ty].nm + " " + mv2.nm + " " + mv2.q + " " + mv2.u + " · " + why);
    return { ok: true, msg: "Reversed. The original stays in the history." };
  }
  if (q.a === "mmRequest") {                             // purchase or replenishment request
    var ri = byC[String(q.c || "")]; if (!ri || !ri.on) return { ok: false, error: "Choose an active item." };
    var rq = mmNum_(q.q); if (!(rq > 0)) return { ok: false, error: "Type the quantity (above 0)." };
    if (q.nb && !L.isISO(String(q.nb))) return { ok: false, error: "Check the needed-by date." };
    if (!why) return { ok: false, error: "Say why it is needed." };
    sheet_("mm_requests").appendRow(["R" + Date.now(), now_(), user.nm, String(q.dp || "").slice(0, 40), ri.c, ri.nm, rq, ri.u, String(q.nb || ""), String(q.su || "").slice(0, 60), why, "pending", "", "", "", "", user.u]);
    log_(user.nm, "MM request", "", "", ri.nm + " " + rq + " " + ri.u + " · " + why);
    return { ok: true, msg: "Request sent for approval." };
  }
  if (q.a === "mmReqStatus") {                           // approve, reject, mark ordered, received, cancelled
    var rqs = mmReqs_().filter(function (x) { return x.id === String(q.id); })[0]; if (!rqs) return { ok: false, error: "Not found." };
    var to2 = String(q.st || ""), flow = { pending: ["approved", "rejected", "cancelled"], approved: ["ordered", "cancelled"], ordered: ["received", "cancelled"] };
    if ((flow[rqs.st] || []).indexOf(to2) < 0) return { ok: false, error: "A " + rqs.st + " request cannot become " + to2 + "." };
    if (to2 === "cancelled" ? !(head || rqs.byu === user.u) : !head) return { ok: false, error: "Only the MM head or the admin can do this." };
    if ((to2 === "approved" || to2 === "rejected") && (rqs.byu === user.u || (!rqs.byu && rqs.by === user.nm))) return { ok: false, error: "Somebody else has to approve your own request." };
    if ((to2 === "rejected" || to2 === "cancelled") && !why) return { ok: false, error: "Give the reason." };
    var rsh = sheet_("mm_requests"); rsh.getRange(rqs.row, 12, 1, 5).setValues([[to2, user.nm, now_(), why || rqs.nt, String(q.rf || rqs.rf || "").slice(0, 60)]]);
    auditOne_(user.nm, "MM request", rqs.id, "status", rqs.st, to2, why);
    log_(user.nm, "MM request " + to2, "", "", rqs.nm + " " + rqs.q + " " + rqs.u + (why ? " · " + why : ""));
    return { ok: true, msg: "Request " + to2 + "." };
  }
  return { ok: false, error: "Unknown request." };
}
function mmSignedQ_(m) { return L.mmSigned(m); }
function mmRow_(sh, code) { var v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues(); for (var i = 1; i < v.length; i++) if (String(v[i][0]).trim() === code) return i + 1; throw new Error("Row not found: " + code); }
function mmRowId_(sh, id) { return mmRow_(sh, id); }
function mmRowOf_(m, user) {
  return ["M" + Date.now() + Math.floor(Math.random() * 1000), now_(), m.d, user.nm, m.ty, m.c, m.nm, m.q, m.u, m.dp || "", m.rf || "", m.lt || "", m.ex || "", m.su || "", m.up === undefined ? "" : m.up, m.cu || "",
    m.rs || "", m.st || "approved", m.ab || "", m.aa || "", m.nt || "", m.rcv === undefined ? "" : m.rcv, m.rej === undefined ? "" : m.rej, m.ins || "", user.u];
}
// One movement: receipt (with inspection), issue, return, write-off, opening balance. Issues and returns need a department;
// receipts need the supplier and a reference; write-offs and opening balances wait for approval.
function mmMove_(q, user, items, byC, c, t) {
  var ty = String(q.ty || ""), it = byC[String(q.c || "")], d = String(q.d || t), qty = mmNum_(q.q);
  if (["RCV", "ISS", "RET", "WO", "OPEN"].indexOf(ty) < 0) return { ok: false, error: "Choose the type of movement." };
  if (!it) return { ok: false, error: "Choose the item." };
  if (!it.on) return { ok: false, error: it.nm + " is archived." };
  if (!L.isISO(d) || d > t) return { ok: false, error: "Choose the date (today or before)." };
  if (d < L.addDays(t, -60) && !user.admin) return { ok: false, error: "Dates more than 60 days back need the admin." };
  var why = String(q.why || "").replace(/\s+/g, " ").trim().slice(0, 300), dp = String(q.dp || "").replace(/\s+/g, " ").trim().slice(0, 40), rf = String(q.rf || "").trim().slice(0, 60);
  var lt = String(q.lt || "").trim().slice(0, 40), ex = String(q.ex || "").trim(), m = { ty: ty, d: d, c: it.c, nm: it.nm, u: it.u, dp: dp, rf: rf, lt: lt, rs: why };
  if (ty === "RCV") {
    var rcv = mmNum_(q.rcv), rej = q.rej === "" || q.rej === undefined ? 0 : mmNum_(q.rej);
    if (!(rcv > 0)) return { ok: false, error: "Type the quantity delivered (above 0)." };
    if (!(rej >= 0) || rej > rcv) return { ok: false, error: "Rejected at inspection must be between 0 and the quantity delivered." };
    qty = L.r2(rcv - rej); if (!(qty > 0)) return { ok: false, error: "Nothing accepted, so nothing goes into stock. Record the rejection in the note of the request instead." };
    if (rej > 0 && !why) return { ok: false, error: "Say why part of the delivery was rejected." };
    m.su = String(q.su || "").replace(/\s+/g, " ").trim().slice(0, 60); if (!m.su) return { ok: false, error: "Type the supplier." };
    if (!rf) return { ok: false, error: "Type the delivery note or invoice number." };
    m.rcv = rcv; m.rej = rej; m.ins = String(q.ins || "").slice(0, 200);
    if (q.up !== "" && q.up !== undefined && q.up !== null) { var up = mmNum_(q.up); if (!(up > 0)) return { ok: false, error: "The unit price must be above 0 (or leave it empty to use the price list)." }; m.up = up; m.cu = String(q.cu || c.cur || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3); if (!m.cu) return { ok: false, error: "Choose the currency of the unit price." }; }
    if (q.rq) { var rqs = mmReqs_().filter(function (x) { return x.id === String(q.rq); })[0]; if (rqs && rqs.st === "ordered") { sheet_("mm_requests").getRange(rqs.row, 12, 1, 5).setValues([["received", user.nm, now_(), rqs.nt, rf]]); auditOne_(user.nm, "MM request", rqs.id, "status", "ordered", "received", "Goods receipt " + rf); } }
  } else if (!(qty > 0)) return { ok: false, error: "Type the quantity (above 0)." };
  if (it.lot && (ty === "RCV" || ty === "OPEN") && !lt) return { ok: false, error: it.nm + " is tracked by lot. Type the lot or batch number." };
  if (it.exp && (ty === "RCV" || ty === "OPEN")) { if (!L.isISO(ex)) return { ok: false, error: it.nm + " is tracked by expiry. Choose the expiry date." }; m.ex = ex; }
  if ((ty === "ISS" || ty === "RET") && !dp) return { ok: false, error: "Choose the department." };
  if ((ty === "WO" || ty === "OPEN" || ty === "RET") && !why) return { ok: false, error: ty === "WO" ? "Say why (damaged, expired or other) for the write-off." : ty === "RET" ? "Say why it is returned." : "Say where the opening balance comes from (for example the count on that day)." };
  m.q = qty;
  if (ty === "ISS" || ty === "WO") {
    var bk = L.mmBook(items, mmMoves_(), [], t, t, null), b = bk.rows.filter(function (o) { return o.c === it.c; })[0], have = b ? b.close : 0;
    if (qty > have + 1e-9) return { ok: false, error: "Only " + have + " " + it.u + " of " + it.nm + " in stock." };
    if (lt) { var lot = bk.lots.filter(function (l) { return l.c === it.c && l.lt === lt; })[0]; if (!lot || qty > lot.q + 1e-9) return { ok: false, error: "Lot " + lt + " has only " + (lot ? lot.q : 0) + " " + it.u + "." }; }
  }
  m.st = ty === "WO" || ty === "OPEN" ? "pending" : "approved";
  if (m.st === "approved") { m.ab = user.nm; m.aa = now_(); }
  sheet_("mm_moves").appendRow(mmRowOf_(m, user));
  log_(user.nm, "MM " + L.MM_TYPE[ty].nm.toLowerCase(), "", d, it.nm + " " + qty + " " + it.u + (dp ? " to " + dp : "") + (m.su ? " from " + m.su : "") + (rf ? " (" + rf + ")" : "") + (m.st === "pending" ? ", waiting for approval" : ""));
  return { ok: true, msg: L.MM_TYPE[ty].nm + " saved" + (m.st === "pending" ? ", waiting for approval." : ".") };
}
// 27.0: the service slaughter forecast model. Kept by the admin or the Managing Director, every change in the Audit sheet.
// Nothing is assumed: the planned heads (1,200 goat & sheep, 45 cattle) come from the brief of 15 Dec 2026, whose period
// is not stated, so the period, the currency, the fees, the basis and the by-product rules stay empty until someone sets them.
var SRV_DEF_ = { per: "", heads: { SHG: 1200, CAT: 45 }, cur: "", fee: { SHG: { p: "", b: "" }, CAT: { p: "", b: "" } }, kgh: { SHG: "", CAT: "" }, by: [],
  src: "Planned heads from the requirements brief of 15 Dec 2026 (1,200 sheep & goats, 45 cattle). The brief does not state the period." };
function srvModelCfg_() {
  var a = null; try { a = JSON.parse(settingsRaw_("srvModel") || "null"); } catch (e) { a = null; }
  if (!a || typeof a !== "object") a = JSON.parse(JSON.stringify(SRV_DEF_));
  return a;
}
function canSrv_(user) { return !!user && (user.admin || isMd_(user)); }
function srv_(q, user) {
  if (!canSrv_(user)) return { ok: false, error: "Only the admin or the Managing Director can see the service forecast model." };
  var a = srvModelCfg_();
  if (q.a === "srvModel") return { ok: true, model: a, saved: srvSavedFees_() };
  if (q.a !== "srvModelSave") return { ok: false, error: "Unknown request." };
  var m = q.model || {}, why = String(q.why || "").replace(/\s+/g, " ").trim().slice(0, 300), num = function (v) { if (v === "" || v === null || v === undefined) return ""; var x = Number(String(v).replace(/,/g, "")); return isFinite(x) && x >= 0 ? x : NaN; };
  var nw = { per: /^(day|week|month)$/.test(String(m.per || "")) ? String(m.per) : "", heads: {}, cur: String(m.cur || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3), fee: {}, kgh: {}, by: [], src: a.src || SRV_DEF_.src };
  var bad = [];
  ["SHG", "CAT"].forEach(function (g) {
    var h = num((m.heads || {})[g]), p = num(((m.fee || {})[g] || {}).p), k = num((m.kgh || {})[g]), b = String(((m.fee || {})[g] || {}).b || "");
    if (isNaN(h) || isNaN(p) || isNaN(k)) bad.push(g === "CAT" ? "cattle" : "goat & sheep");
    nw.heads[g] = h; nw.fee[g] = { p: p, b: /^(head|kg)$/.test(b) ? b : "" }; nw.kgh[g] = k;
  });
  (Array.isArray(m.by) ? m.by : []).slice(0, 20).forEach(function (x) {
    var nm = String(x.nm || "").replace(/\s+/g, " ").trim().slice(0, 40); if (!nm) return;
    var qq = num(x.q), pp = num(x.p), sh = num(x.sh);
    if (isNaN(qq) || isNaN(pp) || isNaN(sh) || (sh !== "" && sh > 100)) { bad.push(nm); return; }
    nw.by.push({ nm: nm, g: x.g === "CAT" ? "CAT" : "SHG", q: qq, u: String(x.u || "").trim().slice(0, 12), p: pp, sh: sh === "" ? "" : sh / 100 });
  });
  if (bad.length) return { ok: false, error: "Check the numbers for " + bad.join(", ") + " (0 or more; the share is 0 to 100%)." };
  var F = { per: "period", heads: "planned heads", cur: "currency", fee: "service fees", kgh: "kg a head", by: "by-products" }, ch = 0;
  Object.keys(F).forEach(function (k) { var o = JSON.stringify(a[k] === undefined ? "" : a[k]), n2 = JSON.stringify(nw[k]); if (o !== n2) { auditOne_(user.nm, "Service forecast", "", F[k], o, n2, why); ch++; } });
  if (!ch) return { ok: true, model: a, msg: "Nothing changed." };
  setSetting_("srvModel", JSON.stringify(nw));
  log_(user.nm, "Service forecast changed", "", "", ch + " part(s)" + (why ? " · " + why : ""));
  return { ok: true, model: nw, msg: "Saved." };
}
// The service fees on the saved price list (Prices), shown next to the model as a reference; never copied in by itself.
function srvSavedFees_() {
  var out = {};
  try { var P = L.priceMap(pricesSaved_()); ["SHG", "CAT"].forEach(function (g) { var o = P["SRV|" + g]; if (o && o.p !== null && o.p !== undefined) out[g] = { p: o.p, u: o.u || "", src: o.src || "", d: o.d || "" }; }); } catch (e) {}
  return out;
}
// 27.0: Ashenafi, MM Administration Head. Added once (Settings "v27roles") with a random unique PIN, material management
// only (Forms "mm"), no Excel of the daily reports, not admin. After that the Users sheet is the place to change it.
function roles27_(us) {
  if (settingsRaw_("v27roles")) return;
  var v = us.getDataRange().getValues(), pins = {}, found = false;
  for (var i = 1; i < v.length; i++) { pins[String(v[i][3])] = 1; if (/ashenafi/i.test(String(v[i][0]) + " " + String(v[i][1]))) found = true; }
  if (!found) {
    var pin; do { pin = String(1000 + Math.floor(Math.random() * 9000)); } while (pins[pin]);
    us.appendRow(["ashenafi", "Ashenafi", "MM Administration Head", pin, "mm", "no", "no", "yes", ""]);
    log_("setup", "User added (v27)", "", "", "Ashenafi: MM Administration Head, material management only");
    auditOne_("setup", "Users", "ashenafi", "added", "", "role MM Administration Head; forms mm; Excel no; admin no", "27.0 material management");
  }
  setSetting_("v27roles", now_());
}
// The material report (email): stock below minimum, waiting approvals, what moved today, consumption by department this
// month, lots close to expiry, open purchase requests. Values only where a price is saved.
function mmReport_(d) {
  var items = mmItems_(), moves = mmMoves_(), prices = mmPrices_(), reqs = mmReqs_(), c = mmCfg_();
  var m1 = d.slice(0, 8) + "01", day = L.mmBook(items, moves, prices, d, d, null), mon = L.mmBook(items, moves, prices, m1, d, null);
  var act = items.filter(function (i) { return i.on; }), below = day.rows.filter(function (o) { return o.below; });
  var todays = moves.filter(function (m) { return m.d === d; });
  var openReq = reqs.filter(function (r) { return ["pending", "approved", "ordered"].indexOf(r.st) >= 0; });
  // 28.0: usage against the standards, month to date (packing, hygiene & sanitation)
  var std = [], stds = mmStds_().filter(function (x) { return x.on; });
  if (stds.length) { try { var Hd = L.mmDrivers(mmHeads_(), m1, d, mmVeh_()); std = L.mmBook(items, moves, prices, m1, d, Hd, stds).rows.filter(function (o) { return o.target !== null && /standard/.test(o.tsrc || ""); });
    std.forEach(function (o) { o.pr = L.mmPrice(prices, o.c, d); }); } catch (e) { std = []; } }
  return { d: d, items: act.length, below: below, pend: day.pend, today: todays, mon: mon, day: day, openReq: openReq, cur: c.cur, tot: L.mmTotals(mon), std: std };
}
function mmHtml_(R, H) {
  var e = H.e, n = function (x) { return x === null || x === undefined ? "-" : (+x).toLocaleString("en-US", { maximumFractionDigits: 2 }); }, td = H.td, th = H.th, tbl = H.tbl, grey = H.grey;
  var p1 = function (t) { return '<p style="font:13px/1.45 Arial;color:' + grey + ';margin:6px 0">' + t + "</p>"; };
  var sub = H.msub || function (t) { return '<div style="font:700 12px Arial;color:' + H.navy + ';margin:12px 0 4px">' + t + "</div>"; };
  var stdT = (R.std || []).length ? sub("Usage against standards, month to date") + tbl(th(["Item", "Target", "Used", "Variance"].concat(H.noMoney ? [] : ["Cost of use"])) + R.std.map(function (o) {
    var pc = o.target ? o.varQ / o.target : null, col = pc === null ? grey : pc > 0.1 ? "#C62A21" : pc > 0 ? "#9A5B00" : "#21803A";
    return td(["<b>" + e(o.nm) + "</b>", n(o.target) + " " + e(o.u), n(o.net) + " " + e(o.u), '<b style="color:' + col + '">' + (o.varQ > 0 ? "+" : "") + n(o.varQ) + (pc === null ? "" : " (" + (pc > 0 ? "+" : "") + Math.round(pc * 100) + "%)") + "</b>"].concat(H.noMoney ? [] : [o.pr ? n(Math.round((o.net || 0) * o.pr.p)) + " " + e(o.pr.cu) : "no price"]));
  }).join("")) : "";
  var dept = {}; Object.keys(R.mon.dept).forEach(function (dp) { var x = R.mon.dept[dp]; Object.keys(x).forEach(function (cd) { var it = R.mon.rows.filter(function (o) { return o.c === cd; })[0]; (dept[dp] = dept[dp] || []).push([it ? it.nm : cd, x[cd].q, it ? it.u : "", x[cd].miss ? null : x[cd].v]); }); });
  return (R.items ? "" : p1("No material items are set up yet. The MM head adds them in the app under Materials.")) +
    sub("Below minimum") + (R.below.length ? tbl(th(["Item", "In stock", "Minimum"]) + R.below.map(function (o) { return td([e(o.nm), n(o.close) + " " + e(o.u), n(o.min)]); }).join("")) : p1("No item is below its minimum.")) +
    sub("Waiting for approval") + (R.pend.length ? tbl(th(["Movement", "Item", "Quantity", "By"]) + R.pend.slice(0, 15).map(function (m) { return td([e(L.MM_TYPE[m.ty].nm) + " " + e(m.d), e(m.nm), n(m.q) + " " + e(m.u), e(m.by)]); }).join("")) : p1("Nothing waiting.")) +
    sub("Movements on this day") + (R.today.length ? tbl(th(["Type", "Item", "Quantity", "Department or supplier"]) + R.today.slice(0, 30).map(function (m) { return td([e(L.MM_TYPE[m.ty].nm) + (m.st !== "approved" ? " (" + e(m.st) + ")" : ""), e(m.nm), n(m.q) + " " + e(m.u), e(m.dp || m.su || "")]); }).join("")) : p1("No movements recorded on this day.")) +
    stdT + sub("Consumption by department, month to date") + (Object.keys(dept).length ? tbl(th(["Department and item", "Issued less returned"].concat(H.noMoney ? [] : ["Value" + (R.cur ? ", " + e(R.cur) : "")])) + Object.keys(dept).sort().map(function (dp) { return dept[dp].map(function (x, i) { return td([(i ? "" : "<b>" + e(dp) + "</b><br>") + "&nbsp;&nbsp;" + e(x[0]), n(x[1]) + " " + e(x[2])].concat(H.noMoney ? [] : [x[3] === null ? "no price" : n(x[3])])); }).join(""); }).join("")) : p1("No issues this month.")) +
    (R.day.expiring.length ? sub("Lots close to expiry (30 days)") + tbl(th(["Item and lot", "Left", "Expiry"]) + R.day.expiring.slice(0, 15).map(function (l) { return td([e(l.nm) + " · " + e(l.lt), n(l.q) + " " + e(l.u), e(l.ex)]); }).join("")) : "") +
    sub("Open purchase requests") + (R.openReq.length ? tbl(th(["Item", "Quantity", "Status", "Needed by"]) + R.openReq.slice(0, 15).map(function (r) { return td([e(r.nm), n(r.q) + " " + e(r.u), e(r.st), e(r.nb || "-")]); }).join("")) : p1("No open requests."));
}
function mmSendReport_(d, why) {
  var c = mmCfg_(), to = c.mail.to, raw = {}; try { raw = JSON.parse(settingsRaw_("mm") || "{}") || {}; } catch (e) { raw = {}; }
  var res;
  try {
    var R = mmReport_(d), e = function (x) { return String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
    var H = { e: e, navy: "#0B1F3A", grey: "#52627A", td: function (cells) { return "<tr>" + cells.map(function (x, i) { return '<td style="font:13px Arial;color:#0B1F3A;padding:9px 10px;border-bottom:1px solid #E3E8EF;text-align:' + (i ? "right" : "left") + '">' + x + "</td>"; }).join("") + "</tr>"; },
      th: function (cells) { return "<tr>" + cells.map(function (x, i) { return '<th style="font:700 10.5px Arial;letter-spacing:.5px;text-transform:uppercase;color:#52627A;background:#EEF2F7;padding:8px 10px;text-align:' + (i ? "right" : "left") + '">' + x + "</th>"; }).join("") + "</tr>"; },
      tbl: function (r) { return '<table style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #E3E8EF;border-top:0">' + r + "</table>"; },
      msub: function (t) { return '<div style="background:#0B1F3A;color:#fff;font:700 13px Arial;padding:10px 12px;border-radius:10px 10px 0 0;margin:20px 0 0">' + t + "</div>"; } };
    var kpi = function (lab, v, sub2, col) { return '<td style="width:25%;padding:4px"><div style="background:#fff;border:1px solid #E3E8EF;border-left:5px solid ' + col + ';border-radius:12px;padding:10px 12px"><div style="font:700 10px Arial;letter-spacing:.6px;color:#52627A;text-transform:uppercase">' + lab + '</div><div style="font:800 22px Arial;color:#0B1F3A;margin:4px 0 2px">' + v + '</div><div style="font:12px Arial;color:#52627A">' + sub2 + "</div></div></td>"; };
    var money = function (k) { var t2 = R.tot, cs = Object.keys(t2).filter(function (c) { return t2[c][k]; }); return cs.length ? cs.map(function (c) { return Math.round(t2[c][k]).toLocaleString("en-US") + (c && c !== "mixed" ? " " + e(c) : ""); }).join(" + ") : "0"; };
    var netI = (function () { var t2 = R.tot, cs = Object.keys(t2).filter(function (c) { return t2[c].iss - t2[c].ret; }); return cs.length ? cs.map(function (c) { return Math.round(t2[c].iss - t2[c].ret).toLocaleString("en-US") + (c && c !== "mixed" ? " " + e(c) : ""); }).join(" + ") : "0"; })();
    var kpis = '<table style="width:100%;border-collapse:separate;margin:12px -4px 4px"><tr>' + kpi("Below minimum", R.below.length, R.below.length ? "to reorder" : "all above minimum", R.below.length ? "#E6332A" : "#3DAA35") +
      kpi("Waiting approval", R.pend.length, "movements", R.pend.length ? "#F39200" : "#3DAA35") + kpi("Net issued", netI, "month to date", "#0076A8") + kpi("Stock value", money("close"), "at today's prices", "#0B1F3A") + "</tr></table>";
    var html = '<div style="background:#F5F7FA;padding:16px 8px"><div style="max-width:680px;margin:0 auto;font-family:Arial;color:#0B1F3A;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E3E8EF"><div style="height:5px;background:#E6332A;background:linear-gradient(90deg,#E6332A 25%,#F39200 25% 50%,#3DAA35 50% 75%,#0076A8 75%)"></div><div style="padding:14px 18px 20px">' +
      '<table style="width:100%;margin:0 0 4px"><tr><td><img src="https://tadele184.github.io/luna-ops/logo.png" alt="LUNA" height="34" style="height:34px"></td><td style="text-align:right;font:700 10px Arial;letter-spacing:2px;color:#52627A">MATERIAL REPORT<br>' + e(L.dLong(d).toUpperCase()) + "</td></tr></table>" +
      '<div style="font:600 11px Arial;letter-spacing:1.5px;color:#52627A;margin-top:12px">MATERIAL MANAGEMENT · ' + e(L.dLong(d).toUpperCase()) + '</div><h2 style="margin:2px 0 0;font:800 26px Arial;color:#0B1F3A">Material report <span style="font-weight:300;color:#52627A">month to date</span></h2>' +
      '<div style="margin:10px 0 0;padding:3px 0 3px 10px;border-left:3px solid #0076A8;font:13px/1.5 Arial;color:#52627A">' + R.below.length + " below minimum, " + R.pend.length + " waiting for approval, " + R.openReq.length + " open request(s).</div>" + kpis + mmHtml_(R, H) +
      '<table style="width:100%;border-top:1px solid #E3E8EF;margin-top:20px;padding-top:8px"><tr><td style="font:700 10px Arial;letter-spacing:2px;color:#52627A">LUNA EXPORT SLAUGHTERHOUSE PLC</td><td style="text-align:right;font:11px Arial;color:#52627A">All amounts in ETB unless stated</td></tr></table>' +
      '<p style="font:11px Arial;color:#52627A;margin:6px 0 0">Approved movements only. Values use the receipt price or the price list in force on the day; items without a price show "no price".</p></div></div></div>';
    res = to.length ? sendMail_(to, subj_("Material report · " + L.dLong(d)), html) : { ok: false, error: "No recipients set." };
  } catch (err) { res = { ok: false, error: String(err && err.message || err) }; }
  raw.last = { at: now_(), ok: !!res.ok, error: res.ok ? "" : String(res.error || ""), to: to.length, via: res.via || "", why: why || "schedule" };
  mmSaveCfg_(raw);
  log_("Server", res.ok ? "MM report sent" : "MM report not sent", "", d, (res.ok ? to.length + " recipient(s) via " + res.via : res.error) + (why ? " · " + why : ""));
  auditOne_("Server", "Report delivery", "MM report", "status", "", res.ok ? "sent to " + to.length + " recipient(s)" : "failed: " + res.error, why || "schedule");
  return res;
}
// Called every hour (remindTick): sends once a day at the set hour on the set days, only when switched on with recipients.
function mmTick_() {
  var c = mmCfg_(); if (!c.mail.on || !c.mail.to.length || c.mail.hour === null) return;
  var t = today_(), hr = Number(now_().slice(11, 13)), wd = ((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
  if (hr !== c.mail.hour || c.mail.days.indexOf(wd) < 0) return;
  if (c.last && String(c.last.at).slice(0, 10) === t && c.last.ok && c.last.why === "schedule") return;
  mmSendReport_(t, "schedule");
}

// ---------------------------------------------------------------- 26.0: corrective actions
// Management (admin, managers, the briefing people, the MD) records a problem, the person responsible, the action and a
// target date. The responsible person moves it on (In progress, Resolved with what was done); management closes it.
// Every change is in the Log and in Audit (old and new value). Only active users can be made responsible.
var CA_ST = ["Open", "In progress", "Resolved", "Closed"];
function mgmt_(u) { return !!u && (u.admin || u.mgr || canBrief_(u) || isMd_(u)); }
function actions_() {
  var v = vals_("Actions"), out = [];
  for (var i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    out.push({ id: String(v[i][0]), at: at_(v[i][1]), by: String(v[i][2]), d: iso_(v[i][3]), pb: String(v[i][4]), ru: String(v[i][5]), rn: String(v[i][6]), ac: String(v[i][7]),
      tg: iso_(v[i][8]), st: String(v[i][9] || "Open"), rs: String(v[i][10]), ua: at_(v[i][11]), ub: String(v[i][12]), src: String(v[i][13]), row: i + 1 });
  }
  return out;
}
function caFor_(user, mg) {
  var t = today_();
  return actions_().filter(function (a) { return mg || a.ru === user.u; })
    .map(function (a) { var o = {}; Object.keys(a).forEach(function (x) { if (x !== "row") o[x] = a[x]; }); o.late = a.st !== "Resolved" && a.st !== "Closed" && a.tg && a.tg < t ? 1 : 0; return o; })
    .sort(function (a, b) { return a.at < b.at ? 1 : -1; });
}
function caNotify_(u, text) {
  var db = fbUrl_(); if (!db || !u) return;
  try { fbFetch_(db, "inbox/" + pushKey_(u.u), "post", { t: "ca", text: text, at: Date.now(), pri: "high" }); } catch (e) { /* the action stays in the list */ }
}
function ca_(q, user) {
  var mg = mgmt_(user), t = today_();
  if (q.a === "caList") return { ok: true, ca: caFor_(user, mg), mg: mg, people: mg ? users_().filter(function (u) { return u.active; }).map(function (u) { return [u.u, u.nm]; }) : [] };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_("Actions"), at = now_(), us = users_(), clean = function (v, n) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n); };
    var audit = function (id, f, o, n) { if (String(o) !== String(n)) sheet_("Audit").appendRow([at, user.nm, "Corrective action", "", id, f, String(o), String(n), ""]); };
    if (q.a === "caAdd") {
      if (!mg) return { ok: false, error: "Only management records corrective actions." };
      var pb = clean(q.pb, 500), ac = clean(q.ac, 500), r = us.filter(function (u) { return u.active && u.u === String(q.ru || ""); })[0];
      if (!pb) return { ok: false, error: "Describe the problem." };
      if (!r) return { ok: false, error: "Choose the person responsible (an active user)." };
      if (!ac) return { ok: false, error: "Write the corrective action." };
      if (!L.isISO(q.tg) || q.tg < t) return { ok: false, error: "Choose a target date from today on." };
      var d = L.isISO(q.d) ? q.d : t, pre = "CA-" + t.slice(2).replace(/-/g, "") + "-", n = 0;
      actions_().forEach(function (a) { if (a.id.indexOf(pre) === 0) n = Math.max(n, Number(a.id.slice(pre.length)) || 0); });
      var id = pre + ("0" + (n + 1)).slice(-2);
      sh.appendRow([id, at, user.nm, d, pb, r.u, r.nm, ac, q.tg, "Open", "", at, user.nm, clean(q.src, 200)]);
      audit(id, "Recorded", "", pb + " / " + r.nm + " / " + ac + " / by " + q.tg);
      log_(user.nm, "Corrective action", "", d, id + " to " + r.nm + ": " + pb);
      caNotify_(r, "Dear " + r.nm + ", a corrective action was assigned to you: " + ac + " (problem: " + pb + "). Target date " + q.tg + ". Thank you.");
      return { ok: true, id: id, ca: caFor_(user, mg) };
    }
    if (q.a === "caUpdate") {
      var a = actions_().filter(function (x) { return x.id === String(q.id || ""); })[0];
      if (!a) return { ok: false, error: "This corrective action is not in the list any more." };
      var mine = a.ru === user.u;
      if (!mg && !mine) return { ok: false, error: "Only the person responsible or management can update this action." };
      var nx = { st: a.st, rs: a.rs, pb: a.pb, ac: a.ac, tg: a.tg, ru: a.ru, rn: a.rn };
      if (q.st != null) { if (CA_ST.indexOf(q.st) < 0) return { ok: false, error: "Unknown status." }; if (q.st === "Closed" && !mg) return { ok: false, error: "Management closes an action." }; nx.st = q.st; }
      if (q.rs != null) nx.rs = clean(q.rs, 500);
      if (nx.st === "Resolved" && !nx.rs) return { ok: false, error: "Say what was done (the resolution)." };
      if (mg) {
        if (q.pb != null && clean(q.pb, 500)) nx.pb = clean(q.pb, 500);
        if (q.ac != null && clean(q.ac, 500)) nx.ac = clean(q.ac, 500);
        if (q.tg != null) { if (!L.isISO(q.tg)) return { ok: false, error: "Choose the target date." }; nx.tg = q.tg; }
        if (q.ru != null && q.ru !== a.ru) { var r2 = us.filter(function (u) { return u.active && u.u === String(q.ru); })[0]; if (!r2) return { ok: false, error: "Choose an active user." }; nx.ru = r2.u; nx.rn = r2.nm; }
      }
      var F = [["Problem", "pb", 5], ["Responsible", "rn", 7], ["Corrective action", "ac", 8], ["Target date", "tg", 9], ["Status", "st", 10], ["Resolution", "rs", 11]], n2 = 0;
      F.forEach(function (f) { if (String(a[f[1]]) !== String(nx[f[1]])) { audit(a.id, f[0], a[f[1]], nx[f[1]]); n2++; } });
      if (!n2) return { ok: true, ca: caFor_(user, mg) };
      sh.getRange(a.row, 5, 1, 9).setValues([[nx.pb, nx.ru, nx.rn, nx.ac, nx.tg, nx.st, nx.rs, at, user.nm]]);
      log_(user.nm, "Corrective action", "", a.d, a.id + ": " + nx.st + (nx.rs ? " (" + nx.rs + ")" : ""));
      if (nx.ru !== a.ru) caNotify_(us.filter(function (u) { return u.u === nx.ru; })[0], "Dear " + nx.rn + ", a corrective action was assigned to you: " + nx.ac + ". Target date " + nx.tg + ". Thank you.");
      return { ok: true, ca: caFor_(user, mg) };
    }
    return { ok: false, error: "Unknown request." };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- data for the Excel report (built on the phone)
function export_(q, user) {
  if (!user.xl) return { ok: false, error: "The Excel report is not enabled for you. Ask the admin." };
  var d1 = q.d1, d2 = q.d2;
  if (!L.isISO(d1) || !L.isISO(d2) || d2 < d1 || L.diff(d2, d1) > 366) return { ok: false, error: "Choose a period of up to one year." };
  var map = loadData_(), lo = L.addDays(d1, -7), docs = {};   // 26.0: 7 days before, for the liver baselines
  Object.keys(map).forEach(function (key) {
    var d = key.split("|")[1];
    if (d >= lo && d <= d2) docs[key] = { rows: map[key].rows, by: map[key].by, at: map[key].at };
  });
  var led = L.ledger(stockDays_(map).concat(L.range(d1, d2)), getter_(map), d2).byDay, ledg = {};
  L.range(d1, d2).forEach(function (d) { ledg[d] = led[d] || {}; });
  var resp = {};                                   // v20: who is responsible for each form (active people, admins only if nobody else)
  var us = users_().filter(function (u) { return u.active; });
  Object.keys(L.KINDS).forEach(function (k) {
    var own = us.filter(function (u) { return !u.admin && u.k.indexOf(k) >= 0; });
    resp[k] = (own.length ? own : us.filter(function (u) { return u.admin; })).map(function (u) { return u.nm; });
  });
  var ca = actions_().filter(function (a) { return (a.d >= d1 && a.d <= d2) || (a.st !== "Closed" && a.d <= d2); }).map(function (a) { delete a.row; return a; });
  // 27.0: the service forecast model and the recorded service heads and kg per day, for the Service forecast and
  // Assumptions sheets. Only for the admin and the Managing Director, who keep the model.
  var srv = null;
  if (canSrv_(user)) {
    try {
      var getE = getter_(map), dd = L.mdDays(d1, d2, getE, led);
      srv = { model: srvModelCfg_(), saved: srvSavedFees_(), days: dd.map(function (x) { var s1 = L.mdSum([x]); return { d: x.d, h: { SHG: s1.sh.SHG || 0, CAT: s1.sh.CAT || 0 }, kg: { SHG: (s1.kgs.SRV || {}).SHG || 0, CAT: (s1.kgs.SRV || {}).CAT || 0 } }; }) };
    } catch (err) { srv = { error: String(err && err.message || err) }; }
  }
  var byp = []; try { byp = L.bypWeeks(fsLines_(), fsProd_(), d1, d2); } catch (eB) { byp = []; }   // 34.0: by-product sales (weekly), for service performance
  return { ok: true, d1: d1, d2: d2, docs: docs, byp: byp, led: ledg, at: now_(), items: L.ITEM_ROWS, customers: cusRows_(), resp: resp, prices: pricesSaved_(), ca: ca, srv: srv, econ: srvEconCfg_() };
}

// ---------------------------------------------------------------- Private briefings (Correction: "only for Tadele & Dr. Henok")
// The daily briefing note and the weekly briefing meeting report. The server answers only the people listed in
// Settings "briefUsers" (default: tadele, henok); everybody else gets "not allowed" and the app never shows the card.
// Dr. Robel's daily management note: written by Settings "mnoteUsers" (default robel) or an admin, read by them and
// by the briefing people. One note per date (a new save replaces it; the old one stays in the Log).
function mnoteUsers_() { return (settingsRaw_("mnoteUsers") || "robel").toLowerCase().split(/[\s,;]+/).filter(String); }
function canNote_(user) { return !!user && (user.admin || mnoteUsers_().indexOf(String(user.u).toLowerCase()) >= 0); }
function mnotes_(d1, d2) {
  var v = sheet_("MgmtNotes").getDataRange().getValues(), out = {};
  for (var i = 1; i < v.length; i++) { var d = iso_(v[i][0]); if (d >= d1 && d <= d2) { try { out[d] = { by: String(v[i][1]), at: at_(v[i][2]), note: JSON.parse(String(v[i][3])) }; } catch (e) {} } }
  return out;
}
function mnote_(q, user) {
  if (!canNote_(user) && !canBrief_(user)) return { ok: false, error: "This note is not shared with you." };
  var t = today_();
  if (q.a === "mnoteGet") { var d = L.isISO(q.d) ? q.d : t; return { ok: true, notes: mnotes_(L.addDays(d, -14), d), write: canNote_(user) }; }
  if (q.a !== "mnoteSave") return { ok: false, error: "Unknown request." };
  if (!canNote_(user)) return { ok: false, error: "Only Dr. Robel (or the admin) writes the management note." };
  if (!L.isISO(q.d) || q.d > L.addDays(t, 1) || q.d < L.addDays(t, -60)) return { ok: false, error: "Choose the date." };
  var c = L.mnoteClean(q.note); if (c.err) return { ok: false, error: c.err };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_("MgmtNotes"), v = sh.getDataRange().getValues(), row = 0;
    for (var i = 1; i < v.length; i++) if (iso_(v[i][0]) === q.d) row = i + 1;
    var vals = [q.d, user.nm, now_(), JSON.stringify(c.note), L.mnoteText(q.d, c.note, user.nm)];
    if (row) { log_(user.nm, "Management note replaced", "", q.d, String(v[row - 1][3]).slice(0, 400)); sh.getRange(row, 1, 1, 5).setValues([vals]); }
    else { sh.appendRow(vals); log_(user.nm, "Management note", "", q.d, ""); }
  } finally { lock.releaseLock(); }
  return { ok: true, note: c.note };
}
// 22.4: notes Dr. Robel saved while the server was older than 22.3 travelled as private messages (topic "mn|...").
// Copied once into MgmtNotes (a date that already has a note keeps it). Settings "mnmsg" = done.
function mnImport24_() {
  if (settingsRaw_("mnmsg")) return;
  var names = {}; users_().forEach(function (u) { names[u.u] = u.nm; });
  var found = L.mnFromMsgs(messages_().map(function (m) { return { topic: m.topic, text: m.text, kind: m.kind, from: m.from, fromNm: names[m.from] || m.from, at: m.at }; }));
  var sh = sheet_("MgmtNotes"), v = sh.getDataRange().getValues(), have = {}, n = 0;
  for (var i = 1; i < v.length; i++) have[iso_(v[i][0])] = true;
  Object.keys(found).sort().forEach(function (d) {
    if (have[d]) return; var f = found[d];
    sh.appendRow([d, f.by, f.at, JSON.stringify(f.note), L.mnoteText(d, f.note, f.by)]); n++;
  });
  if (n) log_("server", "Management notes copied from messages", "", "", n + " note" + (n === 1 ? "" : "s"));
  setSetting_("mnmsg", "1");
}
function briefUsers_() { return (settingsRaw_("briefUsers") || "tadele,henok").toLowerCase().split(/[\s,;]+/).filter(String); }
function canBrief_(user) { return !!user && briefUsers_().indexOf(String(user.u).toLowerCase()) >= 0; }
function brief_(q, user) {
  if (!canBrief_(user)) return { ok: false, error: "This briefing is private." };
  var t = today_(), w = q.w === "week", d = L.isISO(q.d) && q.d <= t ? q.d : t;
  var d1 = w ? L.wkFri(d) : d, p1 = w ? L.addDays(d1, -7) : L.addDays(d1, -1), p2 = w ? L.addDays(p1, L.diff(d, d1)) : p1;   // 42.0: Friday to Thursday
  var map = loadData_(), lo = L.addDays(p1, -1), docs = {};
  Object.keys(map).forEach(function (key) { var x = key.split("|")[1]; if (x >= lo && x <= d) docs[key] = { rows: map[key].rows, by: map[key].by, at: map[key].at }; });
  var led = L.ledger(stockDays_(map).concat(L.range(p1, d)), getter_(map), d).byDay, ledg = {};
  L.range(p1, d).forEach(function (x) { ledg[x] = led[x] || {}; });
  var us = users_().filter(function (u) { return u.active && !u.admin && u.k.length; }), comp = us.map(function (u) {   // who sent their forms in the period
    var due = 0, done = 0, miss = [];
    L.range(d1, d).forEach(function (x) { u.k.forEach(function (k) { due++; if (map[k + "|" + x]) done++; else miss.push([x, k]); }); });
    return [u.nm, u.r, done, due, miss.slice(0, 14)];
  });
  var dq = dq_(map, Math.max(7, L.diff(t, d1) + 1));
  var req = sheet_("Requests").getDataRange().getValues().slice(1).filter(function (r) { return String(r[7]) === "open"; }).length;
  log_(user.nm, w ? "Weekly briefing" : "Daily briefing", "", d, "");
  var byp = []; try { byp = L.bypWeeks(fsLines_(), fsProd_(), d1, d); } catch (eB) { byp = []; }   // 34.0: by-product sales (weekly), for service performance
  return { ok: true, w: w, d1: d1, d2: d, p1: p1, p2: p2, docs: docs, byp: byp, led: ledg, comp: comp, dq: { score: dq.score, issues: dq.issues.filter(function (i) { return !i.d || i.d >= p1; }).slice(0, 40) }, req: req, mnotes: mnotes_(p1, d), fs: w ? fsBrief_(d, true) : null, at: now_() };
}

// ---------------------------------------------------------------- admin: cut-off, reopen, erase, activity
function admin_(q, user) {
  var t = today_(), st = settings_();
  if (q.a === "admin") {
    var map = loadData_(), count = {};
    Object.keys(map).forEach(function (key) { var k = key.split("|")[0]; count[k] = (count[k] || 0) + 1; });
    var lg = sheet_("Log").getDataRange().getValues().slice(1).map(function (r) { return [at_(r[0]), String(r[1]), String(r[2]), String(r[3]), iso_(r[4]), String(r[5] || "")]; });
    return { ok: true, cut: st.cut, opens: st.opens.filter(function (o) { return o.until >= t; }), count: count, log: lg.slice(-60).reverse(), t: t, firebase: settingsRaw_("firebase"), relay: !!settingsRaw_("turn"),
      comp: compliance_(map), remind: remindCfg_(), rlog: remindLog_().slice(-30).reverse(),
      srv: { v: VERSION, upd: (function () { try { return JSON.parse(settingsRaw_("srvupd") || "null"); } catch (e) { return null; } })(), brief: briefUsers_() },
      apk: apkCfg_(), apkSeen: apkSeenAll_(), prices: pricesSaved_(), mail: { cfg: mailCfg_(), relaySet: !!relayCfg_().url, relayUrl: relayCfg_().url, relayKey: relayCfg_().key, keySet: !!settingsRaw_("mailKey"), md: mdUsers_(), to: mdRecipients_().map(function (u) { return [u.nm, u.email]; }), br: briefRecipients_().map(function (u) { return [u.nm, u.email]; }), brMiss: users_().filter(function (u) { return u.active && !u.email && canBrief_(u) && !isMd_(u); }).map(function (u) { return u.nm; }), me: !!user.email }, apkLatest: apkLatest_(), dq: dq_(map, 14), flags: flags_(), training: trainAll_(),
      requests: sheet_("Requests").getDataRange().getValues().slice(1).filter(function (r) { return String(r[7]) === "open"; }).map(function (r) { return [String(r[0]), at_(r[1]), String(r[2]), String(r[3]), String(r[4]), String(r[5]), String(r[6])]; }),
      people: users_().filter(function (u) { return u.active; }).map(function (u) { return [u.nm, u.k, u.admin, u.xl]; }),
      audit: sheet_("Audit").getDataRange().getValues().slice(1).slice(-40).reverse().map(function (r) { return [at_(r[0]), String(r[1]), String(r[2]), iso_(r[3]), String(r[4]), String(r[5]), String(r[6]), String(r[7]), String(r[8])]; }) };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (q.a === "adminCutoff") {
      if (q.d && (!L.isISO(q.d) || q.d > t)) return { ok: false, error: "Choose a date up to today." };
      setSetting_("cutoff", q.d || "");
      log_(user.nm, q.d ? "Cut-off set" : "Cut-off removed", "", q.d || st.cut, q.d ? "Entries up to this date are closed" : "");
    } else if (q.a === "adminReopen") {
      if (!(L.KINDS[q.k] || q.k === "all") || !L.isISO(q.d) || q.d > L.addDays(t, 2)) return { ok: false, error: "Choose the form and a date." };
      var days = Math.max(1, Math.min(14, Number(q.days) || 1)), until = L.addDays(t, days - 1);
      var opens = st.opens.filter(function (o) { return o.until >= t && !(o.k === q.k && o.d === q.d); });
      opens.push({ k: q.k, d: q.d, until: until });
      setSetting_("opens", JSON.stringify(opens));
      log_(user.nm, "Reopened", q.k === "all" ? "" : q.k, q.d, (q.k === "all" ? "All forms" : "") + " open until " + until);
    } else if (q.a === "adminFirebase") {
      var url = String(q.url || "").trim().replace(/\/+$/, "");
      if (url && !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/.test(url)) return { ok: false, error: "Paste the database link from Firebase. It starts with https:// and ends with firebaseio.com or firebasedatabase.app." };
      if (url) {
        var test = fbFetch_(url, "inbox/" + pushKey_(user.u), "post", { t: "test", at: Date.now() });
        if (test !== 200) return { ok: false, error: "Firebase did not accept the test (code " + test + "). Check that the database exists and the rules are published." };
      }
      setSetting_("firebase", url);
      log_(user.nm, url ? "Calls switched on" : "Calls switched off", "", "", url);
    } else if (q.a === "adminRelay") {
      var rs = String(q.src || "").trim(), ru = String(q.user || "").trim(), rp = String(q.pass || "").trim();
      if (ru || rp) {                         // the username and password of a Metered credential
        if (ru.length < 8 || rp.length < 6 || /\s/.test(ru + rp)) return { ok: false, error: "Copy the username and the password of the Metered credential (use the copy buttons)." };
        var h = "global.relay.metered.ca";
        rs = JSON.stringify([{ urls: "stun:stun.relay.metered.ca:80" },
          { urls: ["turn:" + h + ":80", "turn:" + h + ":80?transport=tcp", "turn:" + h + ":443", "turns:" + h + ":443?transport=tcp"], username: ru, credential: rp }]);
      }
      if (rs && !/^https:\/\/[\w.-]+\/.+/.test(rs) && rs.charAt(0) !== "[") return { ok: false, error: "Paste the credentials link from Metered (it starts with https://) or the iceServers list." };
      setSetting_("turn", rs);
      CacheService.getScriptCache().remove("turnIce");
      if (rs) {
        var got = relayIce_(true);
        if (!got.some(function (x) { return x.urls.some(function (u) { return /^turns?:/.test(u); }); })) { setSetting_("turn", ""); return { ok: false, error: "The relay did not answer with a TURN server. Check the link (API key) and try again." }; }
      }
      log_(user.nm, rs ? "Call relay switched on" : "Call relay switched off", "", "", "");
    } else if (q.a === "adminClose") {
      setSetting_("opens", JSON.stringify(st.opens.filter(function (o) { return o.until >= t && !(o.k === q.k && o.d === q.d); })));
      log_(user.nm, "Closed", q.k === "all" ? "" : q.k, q.d);
    } else if (q.a === "adminRemind") {             // v20: reminder settings
      var c = { on: !!q.on, from: String(q.from || ""), to: String(q.to || ""), every: Number(q.every) || 2, esc: Number(q.esc), sun: !!q.sun };
      if (!/^\d\d:\d\d$/.test(c.from) || !/^\d\d:\d\d$/.test(c.to) || c.from >= c.to) return { ok: false, error: "Choose the working hours (from before to)." };
      setSetting_("remind", JSON.stringify(c));
      log_(user.nm, c.on ? "Reminders on" : "Reminders off", "", "", c.from + "-" + c.to + ", every " + c.every + " h" + (c.esc ? ", escalate after " + c.esc : ""));
    } else if (q.a === "adminServerUpdate") {       // online update of this server from GitHub, now (also runs hourly by itself)
      var su = serverUpdate_(!!q.force);
      log_(user.nm, "Server update", "", "", su.ok ? su.note + " (" + (su.to || "") + ")" : su.error);
    } else if (q.a === "adminBriefUsers") {         // who may open the private briefings
      var bu = String(q.users || "").toLowerCase().split(/[\s,;]+/).filter(function (x) { return users_().some(function (u) { return u.u === x; }); });
      if (!bu.length) return { ok: false, error: "Choose at least one person." };
      setSetting_("briefUsers", bu.join(","));
      log_(user.nm, "Briefing access", "", "", bu.join(", "));
    } else if (q.a === "adminPrices") {             // 22.7: the price list of the MD briefing
      var keys = L.PRICE_ROWS().map(function (r) { return r[0]; }), pv = {}, src = q.v || {};
      for (var pk in src) { if (keys.indexOf(pk) < 0) continue; var x = src[pk]; if (x === null || x === "") pv[pk] = null; else if (typeof x === "number" && isFinite(x) && x >= 0 && x < 1e9) pv[pk] = x; else return { ok: false, error: "Check the price for " + pk + "." }; }
      setSetting_("prices", JSON.stringify({ v: pv, at: now_(), by: user.nm }));
      log_(user.nm, "Prices", "", "", Object.keys(pv).length + " prices saved");
    } else if (q.a === "adminMail") {               // 22.7: sender name, reply-to, provider and the MD briefing switches
      var mc = mailCfg_();
      if (q.name != null) { var nm1 = String(q.name).replace(/[<>"\r\n]/g, "").trim(); if (!nm1 || nm1.length > 40) return { ok: false, error: "The sender name must be 1 to 40 characters." }; mc.name = nm1; }
      if (q.replyTo != null) { var rt = String(q.replyTo).trim(); if (rt && !okEmail_(rt)) return { ok: false, error: "Check the reply-to address." }; mc.replyTo = rt; }
      if (q.from != null) { var fr = String(q.from).trim(); if (fr && !okEmail_(fr)) return { ok: false, error: "Check the sender address." }; mc.from = fr; }
      if (q.key) setSetting_("mailKey", String(q.key).trim());
      if (q.clearKey) setSetting_("mailKey", "");
      if (q.prov) mc.prov = q.prov === "brevo" ? "brevo" : q.prov === "relay" ? "relay" : "google";
      if (mc.prov === "relay" || q.relayUrl != null) {          // 33.1: the key is made here and never typed into a chat
        var rc = relayCfg_(), ru = q.relayUrl == null ? rc.url : String(q.relayUrl).trim();
        if (ru && !RELAY_RX_.test(ru)) return { ok: false, error: "The sender web app address starts with https://script.google.com/ and ends with /exec." };
        setSetting_("mailRelay", JSON.stringify({ url: ru, key: rc.key.length >= 20 ? rc.key : (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "") }));
      }
      if (mc.prov === "brevo" && (!okEmail_(mc.from) || !settingsRaw_("mailKey"))) return { ok: false, error: "For Brevo, enter the sender address and the API key first." };
      ["d", "w", "m"].forEach(function (k) { if (q[k] != null) mc[k] = !!q[k]; });
      if (q.mdUsers != null) setSetting_("mdUsers", String(q.mdUsers).toLowerCase().split(/[\s,;]+/).filter(function (x) { return users_().some(function (u) { return u.u === x; }); }).join(","));
      setSetting_("mail", JSON.stringify(mc));
      mdTriggers_();
      log_(user.nm, "Email settings", "", "", mc.prov + " · " + mc.name + " · daily " + (mc.d ? "on" : "off") + ", weekly " + (mc.w ? "on" : "off") + ", monthly " + (mc.m ? "on" : "off"));
    } else if (q.a === "adminMdNow") {               // 36.4 (Tadele): send a day's Managing Director briefing to the MD now, nothing else
      if (!L.isISO(q.d) || q.d > t) return { ok: false, error: "Choose a date up to today." };
      if (!prodDone_(q.d)) return { ok: false, error: "Production for " + L.dLong(q.d) + " is not entered yet, so nothing was sent." };   // 36.6 (Tadele): no email without the day's data
      var toM = mails_(mdRecipients_()); if (!toM.length) return { ok: false, error: "No Managing Director has an email in the Users sheet." };
      var A0 = dailyAtCfg_(); if (A0 && A0.d === q.d) setSetting_("dailyAt", "");     // the set-time send of that day is then not needed
      var smM = mdSend_("day", q.d, toM);
      log_(user.nm, "MD briefing sent now", "prod", q.d, smM.ok ? toM.length + " recipient(s), sent through " + smM.via : "not sent: " + (smM.error || "unknown"));
      if (!smM.ok) return { ok: false, error: "Nothing was sent. " + (smM.error || "") };
    } else if (q.a === "adminMailTest") {           // 22.7: send an MD briefing to the admin's own email, to see it
      if (!okEmail_(user.email)) return { ok: false, error: "Add your email in the Users sheet (column I) first." };
      var own = canBrief_(user) && !isMd_(user), sm = mdSend_(q.w === "week" || q.w === "month" ? q.w : "day", t, [user.email], own, own);   // 26.0: the daily one as received: the Daily Management Briefing
      log_(user.nm, "Email test", "", "", sm.ok ? "sent through " + sm.via : "not sent: " + (sm.error || "unknown"));
      if (!sm.ok) return { ok: false, error: sm.error || "The test email was not sent." };
    } else if (q.a === "adminFlags") {              // v21: switches for new behaviour
      var fl = flags_(); if (q.reasons != null) fl.reasons = !!q.reasons;
      setSetting_("flags", JSON.stringify(fl));
      log_(user.nm, "Switches", "", "", "reasons for warnings " + (fl.reasons ? "on" : "off"));
    } else if (q.a === "adminApk") {                // v21: in-app updates of the Android app
      var ac = apkCfg_();
      if (q.on != null) ac.on = !!q.on;
      if (q.min === "latest") { var lt = apkLatest_(); if (!lt) return { ok: false, error: "Cannot read the latest app build. Try again." }; ac.min = lt.code; ac.minName = lt.name; }
      else if (q.min === 0 || q.min === "0") { ac.min = 0; ac.minName = ""; }
      setSetting_("apk", JSON.stringify(ac));
      log_(user.nm, "App updates", "", "", (ac.on ? "on" : "off") + (ac.min ? ", minimum version " + ac.minName : ", no minimum"));
    } else if (q.a === "adminRemindNow") {          // send the reminders now (to test), whatever the hour
      var rr = remindTick(true);
      log_(user.nm, "Reminders sent now", "", "", (rr.sent || []).map(function (x) { return x[0] + " " + x[1]; }).join("; ") || "nothing outstanding");
      return { ok: true, sent: rr.sent || [] };
    } else if (q.a === "adminDayClose") {           // v20: daily closing: check what is missing, then close the day
      if (!L.isISO(q.d) || q.d > t) return { ok: false, error: "Choose a date up to today." };
      var mp = loadData_(), miss = ["lv", "am", "order", "prod", "stock", "offal", "pack"].concat(mp["sl|" + q.d] ? ["pm"] : []).filter(function (k) { return !mp[k + "|" + q.d]; }).map(function (k) { return L.KINDS[k]; });
      if (miss.length && !q.force) return { ok: false, miss: miss, error: "Not entered for " + q.d + ": " + miss.join(", ") + "." };
      if (!st.cut || q.d > st.cut) setSetting_("cutoff", q.d);
      log_(user.nm, "Day closed", "", q.d, miss.length ? "Closed with missing: " + miss.join(", ") : "All forms entered");
    } else if (q.a === "adminErase") {
      var ks = (q.kinds || []).filter(function (k) { return L.KINDS[k]; });
      if (ks.indexOf("prod") >= 0) ks.push("sl");
      if (ks.indexOf("lv") >= 0) ks.push("rcv");
      if (ks.indexOf("pm") >= 0) ks.push("liv");
      if (Object.keys(L.KINDS).every(function (k) { return ks.indexOf(k) >= 0; })) ks.push("rm");    // the remarks go only when every form of the days goes
      if (!ks.length || !L.isISO(q.d1) || !L.isISO(q.d2) || q.d2 < q.d1) return { ok: false, error: "Choose the forms and the dates." };
      if (q.confirm !== "ERASE") return { ok: false, error: "Type ERASE to confirm." };
      var sh = sheet_("Data"), v = sh.getDataRange().getValues(), at = now_(), gone = [];
      for (var i = v.length - 1; i >= 1; i--) {
        var k = String(v[i][0]), d = iso_(v[i][1]);
        if (ks.indexOf(k) < 0 || d < q.d1 || d > q.d2) continue;
        sheet_("History").appendRow([k, d, v[i][2], v[i][3], at_(v[i][4]), "ERASED " + at + " by " + user.nm]);
        sh.deleteRow(i + 1);
        writeEntries_(k, d, [], "", "");
        if (!SIDE_[k]) gone.push(k + " " + d);
      }
      log_(user.nm, "Erased", "", q.d1 + " to " + q.d2, ks.map(function (k) { return L.KINDS[k]; }).join(", ") + ": " + gone.length + " entries");
      var r = admin_({ a: "admin" }, user); r.erased = gone.length; r.gone = gone; r.ctx = ctx_(user, loadData_());
      return r;
    } else return { ok: false, error: "Unknown request." };
  } finally {
    lock.releaseLock();
  }
  var res = admin_({ a: "admin" }, user); res.ctx = ctx_(user, loadData_());
  return res;
}

// ---------------------------------------------------------------- team messages: voice, photo, video, text
function mediaFolder_() {
  var id = settingsRaw_("mediaFolder"), f = null;
  if (id) { try { f = DriveApp.getFolderById(id); } catch (e) { f = null; } }
  if (!f) { f = DriveApp.createFolder("LUNA Media"); setSetting_("mediaFolder", f.getId()); }
  return f;
}
// ---------------------------------------------------------------- v21: in-app updates of the Android app
// Settings "apk" = {on, min, minName}: on = offer updates (the kill switch), min = oldest build allowed to keep working.
function apkCfg_() {
  var c = {}; try { c = JSON.parse(settingsRaw_("apk") || "{}"); } catch (e) { c = {}; }
  return { on: c.on !== false, min: Number(c.min) || 0, minName: String(c.minName || "") };
}
// The latest build, as published next to the APK by the build.
function apkLatest_() {
  try {
    var r = UrlFetchApp.fetch("https://github.com/tadele184/luna-ops/releases/download/app/apk.json", { muteHttpExceptions: true, followRedirects: true });
    if (r.getResponseCode() !== 200) return null;
    var j = JSON.parse(r.getContentText()); return j && j.code ? j : null;
  } catch (e) { return null; }
}
// Which app build each person last opened (written only when it changes).
function apkSeenAll_() { try { return JSON.parse(settingsRaw_("apkseen") || "{}"); } catch (e) { return {}; } }
function apkSeen_(user, av) {
  var p = av.split("|"), code = Number(p[0]) || 0; if (!code) return;
  var all = apkSeenAll_(), cur = all[user.nm];
  if (cur && cur[0] === code) return;
  all[user.nm] = [code, String(p[1] || "").slice(0, 20), now_()];
  try { setSetting_("apkseen", JSON.stringify(all)); } catch (e) { /* not important */ }
}
// ---------------------------------------------------------------- v21: switches, audit trail, data quality
// Settings "flags" = {reasons: a save with warnings needs a reason}. New behaviour stays off until the admin switches it on.
function flags_() { var f = {}; try { f = JSON.parse(settingsRaw_("flags") || "{}"); } catch (e) { f = {}; } return { reasons: !!f.reasons }; }
// Every correction is written field by field (old -> new) to the Audit sheet, with the reason when one was given.
function audit_(by, k, d, oldRows, rows, why, warn, at) {
  var out = [];
  if (oldRows) L.diffRows(oldRows, rows).forEach(function (x) { out.push([at, by, L.KINDS[k] || k, d, String(x[0]), String(x[1]), String(x[2]), String(x[3]), why]); });
  if (why) out.push([at, by, L.KINDS[k] || k, d, "", "warnings", "", (warn || []).join(" | ").slice(0, 1000), why]);
  if (out.length) { var sh = sheet_("Audit"); sh.getRange(sh.getLastRow() + 1, 1, out.length, 9).setValues(out); }
  return oldRows ? out.length - (why ? 1 : 0) : 0;
}
// Data quality: re-checks the saved data of the last days. Each check is "pass" or an issue (high, medium, low).
function dq_(map, days) {
  var t = today_(), get = getter_(map), issues = [], checks = 0, from = L.addDays(t, -(days || 14));
  var add = function (sev, d, what, msg) { issues.push({ sev: sev, d: d, k: what, msg: msg }); };
  var KS = ["lv", "am", "order", "prod", "stock", "offal", "pack"];
  for (var d = from; d <= t; d = L.addDays(d, 1)) {
    var have = KS.filter(function (k) { return map[k + "|" + d]; });
    if (!have.length) continue;
    checks++;
    var miss = KS.filter(function (k) { return have.indexOf(k) < 0; });
    if (miss.length && d < t) add("medium", d, "Missing", "Not entered: " + miss.map(function (k) { return L.KINDS[k]; }).join(", ") + ".");
    (get("offal", d) || []).forEach(function (r) {
      checks++;
      var x = L.offalLine(r);
      if (x.kg > 0 && !x.pcs) add("high", d, "Offal Yield", x.nm + ": " + x.kg + " " + (L.UNITS[x.u] || "kg") + " with no animals.");
      else if (x.y !== null && x.kg > 0 && (x.y < 0.5 || x.y > 2.5)) add("medium", d, "Offal Yield", x.nm + ": yield " + Math.round(x.y * 100) + "% of the standard (" + x.sv + "). Check the animals and the weight.");
      if (x.dmg > x.kg) add("high", d, "Offal Yield", x.nm + ": damage is more than the actual quantity.");
    });
  }
  // stock: no balance may go below zero
  var sd = stockDays_(map);
  if (sd.length) {
    var led = L.ledger(sd, get, sd.slice().sort().pop());
    Object.keys(led.byDay || {}).forEach(function (d) {
      if (d < from) return;
      var day = led.byDay[d]; checks++;
      Object.keys(day).forEach(function (sp) { var x = day[sp]; if (x.bal[0] < 0 || x.bal[1] < -0.05) add("high", d, "Stock", x.nm + ": balance below zero (" + x.bal[0] + " pcs, " + x.bal[1] + " kg)."); });
    });
  }
  // v22: old packing lines that could not be split per item (any date), until they are entered again
  Object.keys(map).forEach(function (key) {
    var p = key.split("|"); if (p[0] !== "pack") return;
    (map[key].rows || []).forEach(function (r) { var x = L.packNorm(r); checks++; if (x && x.quar) add("high", p[1], "Packing held for review", (L.PACK()[x.c] || { nm: x.c }).nm + ": " + x.quar + ". Open Packing Material for this day and enter each item again."); });
  });
  // reconciliation: the saved forms and the entry sheets agree
  var oe = sheet_("offal_entry").getDataRange().getValues().slice(1), cnt = {};
  oe.forEach(function (r) { var d = iso_(r[0]); if (d >= from) cnt[d] = (cnt[d] || 0) + 1; });
  Object.keys(map).forEach(function (key) {
    var p = key.split("|"); if (p[0] !== "offal" || p[1] < from) return;
    checks++;
    var n = (map[key].rows || []).length;
    if ((cnt[p[1]] || 0) !== n) add("high", p[1], "Reconciliation", "Offal Yield: " + n + " lines saved but " + (cnt[p[1]] || 0) + " rows in offal_entry. Save the day again to rewrite them.");
  });
  var de = sheet_("daily_entry").getDataRange().getValues().slice(1), seen = {};
  de.forEach(function (r) {
    var d = iso_(r[0]); if (d < from) return;
    var key = d + "|" + r[1] + "|" + r[2] + "|" + r[3];
    if (seen[key]) add("high", d, "Duplicates", "daily_entry has " + r[1] + (r[3] ? " " + r[3] : "") + " twice for this day.");
    seen[key] = 1;
  });
  checks++;
  var w = { high: 3, medium: 1, low: 0.5 }, pen = issues.reduce(function (s, x) { return s + w[x.sev]; }, 0);
  return { from: from, to: t, checks: checks, issues: issues.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }).slice(0, 80), n: issues.length,
    score: checks ? Math.max(0, Math.round(100 - pen / checks * 100)) : 100, flags: flags_() };
}
// ---------------------------------------------------------------- v21: Training Center (which lessons each person finished)
function trainAll_() { try { return JSON.parse(settingsRaw_("training") || "{}"); } catch (e) { return {}; } }
function trainDone_(q, user) {
  var id = String(q.id || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 30); if (!id) return { ok: false, error: "Unknown lesson." };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var all = trainAll_(), mine = all[user.nm] = all[user.nm] || {};
    if (!mine[id]) { mine[id] = now_(); setSetting_("training", JSON.stringify(all)); }
    return { ok: true, trained: mine };
  } finally { lock.releaseLock(); }
}
// 27.0: the Settings sheet is read once per request (it was read up to 10 times for one ctx). setSetting_ is the only
// writer and clears the copy, so a value written in this request is read back fresh.
var SETV_ = null;
function setRows_() { if (!SETV_) SETV_ = sheet_("Settings").getDataRange().getValues(); return SETV_; }
function settingsRaw_(key) {
  var v = setRows_();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === key) return Object.prototype.toString.call(v[i][1]) === "[object Date]" ? Utilities.formatDate(v[i][1], TZ, "yyyy-MM-dd") : String(v[i][1] || "");   // 34.1: a date-like value comes back as a Date
  return "";
}
function messages_() {
  var v = sheet_("Messages").getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    out.push({ id: String(v[i][0]), at: at_(v[i][1]), from: String(v[i][2]), to: String(v[i][3] || "all"), kind: String(v[i][4]), text: String(v[i][5] || ""),
      file: String(v[i][6] || ""), mime: String(v[i][7] || ""), topic: String(v[i][8] || ""), re: String(v[i][9] || ""),
      heard: String(v[i][10] || "").split(",").filter(String), done: String(v[i][11] || "").split(",").filter(String), sec: Number(v[i][12]) || 0, row: i + 1 });
  }
  return out;
}
function visible_(m, user) { return m.to === "all" || m.to === user.u || m.from === user.u || (m.to === "managers" && user.mgr); }
function unread_(user) { try { return messages_().filter(function (m) { return visible_(m, user) && m.from !== user.u && m.heard.indexOf(user.u) < 0; }).length; } catch (e) { return 0; } }
function msg_(q, user) {
  if (q.a === "msgList") {
    var names = {}; users_().forEach(function (u) { names[u.u] = u.nm; });
    var list = messages_().filter(function (m) { return visible_(m, user); }).slice(-150).reverse().map(function (m) {
      return { id: m.id, at: m.at, from: m.from, fromNm: names[m.from] || m.from, to: m.to, toNm: m.to === "all" ? "Everyone" : m.to === "managers" ? "Management" : names[m.to] || m.to,
        kind: m.kind, text: m.text, mime: m.mime, has: !!m.file, topic: m.topic, re: m.re, sec: m.sec,
        heard: m.heard.map(function (u) { return names[u] || u; }), done: m.done.map(function (u) { return names[u] || u; }),
        iHeard: m.heard.indexOf(user.u) >= 0 || m.from === user.u, iDone: m.done.indexOf(user.u) >= 0 };
    });
    return { ok: true, list: list, team: people_(), unread: unread_(user) };
  }
  if (q.a === "msgMedia") {
    var m = messages_().filter(function (x) { return x.id === q.id; })[0];
    if (!m || !visible_(m, user) || !m.file) return { ok: false, error: "This message cannot be opened." };
    var blob = DriveApp.getFileById(m.file).getBlob();
    return { ok: true, mime: m.mime, b64: Utilities.base64Encode(blob.getBytes()) };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_("Messages");
    if (q.a === "msgSend") {
      var kind = q.kind, to = String(q.to || "all"), text = L.txt(q.text, 1000), file = "", mime = "";
      if (["text", "voice", "photo", "video"].indexOf(kind) < 0) return { ok: false, error: "Unknown message type." };
      if (to !== "all" && to !== "managers" && !users_().some(function (u) { return u.u === to && u.active; })) return { ok: false, error: "Choose who receives it." };
      if (kind === "text" && !text) return { ok: false, error: "Write the message." };
      if (kind !== "text") {
        if (!q.b64 || !/^(audio|image|video)\//.test(String(q.mime))) return { ok: false, error: "The recording is missing." };
        if (q.b64.length > 36000000) return { ok: false, error: "The file is too large (more than 25 MB). Record a shorter clip." };
        mime = String(q.mime).split(";")[0];
        var ext = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/webm": "webm", "video/mp4": "mp4", "video/3gpp": "3gp" }[mime] || "bin";
        var name = now_().replace(/[: ]/g, "-") + "_" + user.u + "_" + kind + "." + ext;
        file = mediaFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(q.b64), mime, name)).getId();
      }
      var id = String(Date.now()) + Math.floor(Math.random() * 1000);
      sh.appendRow([id, now_(), user.u, to, kind, text, file, mime, L.txt(q.topic, 60), L.txt(q.re, 30), "", "", Number(q.sec) || 0]);
      log_(user.nm, "Sent " + kind, "", "", to === "all" ? "to everyone" : "to " + to);
      notify_(recipients_(to, user), { t: "msg", id: id, from: user.u, fromNm: user.nm, kind: kind, text: text.slice(0, 120), to: to });
    } else if (q.a === "msgMark") {
      var mm = messages_().filter(function (x) { return x.id === q.id; })[0];
      if (!mm || !visible_(mm, user)) return { ok: false, error: "Message not found." };
      var col = q.what === "done" ? 12 : 11, list = q.what === "done" ? mm.done : mm.heard;
      if (list.indexOf(user.u) < 0) { list.push(user.u); sh.getRange(mm.row, col).setValue(list.join(",")); }
      if (q.what === "done" && mm.heard.indexOf(user.u) < 0) { mm.heard.push(user.u); sh.getRange(mm.row, 11).setValue(mm.heard.join(",")); }
    } else if (q.a === "msgDelete") {
      var md = messages_().filter(function (x) { return x.id === q.id; })[0];
      if (!md) return { ok: false, error: "Message not found." };
      if (!user.admin && (md.from !== user.u || md.kind !== "text")) return { ok: false, error: md.kind === "text" ? "You can delete only your own messages." : "Only the super admin can delete voice notes, photos, videos and calls." };
      if (md.file) { try { DriveApp.getFileById(md.file).setTrashed(true); } catch (e) { /* already gone */ } }
      sh.deleteRow(md.row);
    } else return { ok: false, error: "Unknown request." };
  } finally {
    lock.releaseLock();
  }
  return msg_({ a: "msgList" }, user);
}

// ---------------------------------------------------------------- the daily summary email (runs at 18:00)
// ---------------------------------------------------------------- 22.7: Managing Director briefings by email, prices, sender
// Who gets the MD briefings: active people with an email whose role reads like Managing Director / General Manager /
// CEO, plus the user names in Settings "mdUsers". The admin switches each briefing on in Admin (all off at first).
var MD_ROLE_ = /managing director|general manager|\bceo\b|\bm\.?d\.?\b/i;
function mdUsers_() { return (settingsRaw_("mdUsers") || "").toLowerCase().split(/[\s,;]+/).filter(String); }
function isMd_(user) { return !!user && (MD_ROLE_.test(String(user.r || "")) || mdUsers_().indexOf(String(user.u).toLowerCase()) >= 0); }
// 35.0 (Tadele): the Managing Director briefing email goes to the Managing Director alone (the role), not to anyone added
function mdRecipients_() { return users_().filter(function (u) { return u.active && u.email && MD_ROLE_.test(String(u.r || "")); }); }
// 22.10: the same report as a private daily and weekly briefing for the briefing users (Tadele, Dr. Henok), without
// the Managing Director title. Somebody who already gets the Managing Director briefing does not get it twice.
function briefRecipients_() { return users_().filter(function (u) { return u.active && u.email && canBrief_(u) && !MD_ROLE_.test(String(u.r || "")); }); }
function pricesSaved_() { try { return JSON.parse(settingsRaw_("prices") || "null"); } catch (e) { return null; } }
// The sender. Google (default): the email goes from the account that runs this server, with the name and reply-to
// address set here. Brevo: the email goes from your own address (for example reports@lunafarmexport.com) once that
// domain is verified in Brevo; the API key is kept on the server only and never sent to the app.
// 36.5 (Tadele): every email subject ends with the app's name, the sender name: "Daily briefing · <date> · LUNA Slaughterhouse App"
function subj_(t) { return t + " · " + mailCfg_().name; }
function mailCfg_() {
  var c = {}; try { c = JSON.parse(settingsRaw_("mail") || "{}") || {}; } catch (e) { c = {}; }
  return { hold: !!c.hold, name: c.name && c.name !== "LUNA Ops" ? c.name : "LUNA Slaughterhouse App", replyTo: c.replyTo || "", prov: c.prov === "brevo" ? "brevo" : c.prov === "relay" ? "relay" : "google", from: c.from || "", d: !!c.d, w: !!c.w, m: !!c.m };
}
function okEmail_(x) { return /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/i.test(String(x || "")); }
// 33.1: the relay. Every email goes out from the admin's own Google Workspace address (tadele@tadelegroup.org) through
// a small web app that runs in that account; the server sends it the email with a shared key. With the relay chosen,
// nothing ever goes out from the account that runs this server: while the relay is not set up, or does not answer,
// the email is held (logged, not sent).
// 34.1: a Google Workspace account gives a web app address with /a/macros/<domain>/ in it
var RELAY_RX_ = /^https:\/\/script\.google\.com\/(a\/macros\/[a-z0-9.-]+\/|macros\/)s\/[\w-]+\/exec$/i;
// 35.0: the service economics rates (daily minimum heads, by-product revenue per head), kept in Settings "srvEcon"
function srvEconCfg_() { try { return JSON.parse(settingsRaw_("srvEcon") || "{}") || {}; } catch (e) { return {}; } }
function relayCfg_() { var r = {}; try { r = JSON.parse(settingsRaw_("mailRelay") || "{}") || {}; } catch (e) { r = {}; } return { url: RELAY_RX_.test(String(r.url || "")) ? String(r.url) : "", key: String(r.key || "") }; }
function sendMail_(to, subject, html) {
  // 36.8 (Tadele, Dec 21): "hold" in the email settings stops every email the app sends until he lifts it
  if (mailCfg_().hold) { log_("Server", "Email held", "", "", "On hold: " + String(subject).slice(0, 80)); return { ok: false, error: "Emails are on hold." }; }
  to = (to || []).filter(okEmail_); if (!to.length) return { ok: false, error: "No email address." };
  var c = mailCfg_(), key = settingsRaw_("mailKey");
  if (c.prov === "relay") {
    var R = relayCfg_();
    if (!R.url || R.key.length < 20) { log_("Server", "Email held", "", "", subject + " · the sender address is not set up yet"); return { ok: false, held: true, error: "Emails are held until the sender address is set up." }; }
    try {
      var rr = UrlFetchApp.fetch(R.url, { method: "post", contentType: "application/json", muteHttpExceptions: true, followRedirects: true,
        payload: JSON.stringify({ key: R.key, to: to, subject: subject, html: html, name: c.name, replyTo: okEmail_(c.replyTo) ? c.replyTo : "" }) });
      var jr = {}; try { jr = JSON.parse(rr.getContentText()); } catch (e2) { jr = {}; }
      if (rr.getResponseCode() === 200 && jr.ok) return { ok: true, via: "relay", from: jr.from || "" };
      var why = rr.getResponseCode() === 401 || rr.getResponseCode() === 403 ? "the sender web app is not open to Anyone" : jr.error ? String(jr.error).slice(0, 120) : "answer " + rr.getResponseCode();
      log_("Server", "Email held", "", "", subject + " · the sender did not accept it (" + rr.getResponseCode() + ", " + why + ")");
      return { ok: false, held: true, error: "Nothing was sent. The sender said: " + why + "." };   // 34.2: the reason shows in the app
    } catch (e) { log_("Server", "Email held", "", "", subject + " · the sender could not be reached"); }
    return { ok: false, held: true, error: "Nothing was sent. The sender web app could not be reached." };
  }
  if (c.prov === "brevo" && key && okEmail_(c.from)) {
    try {
      var r = UrlFetchApp.fetch("https://api.brevo.com/v3/smtp/email", { method: "post", contentType: "application/json", muteHttpExceptions: true, headers: { "api-key": key, accept: "application/json" },
        payload: JSON.stringify({ sender: { name: c.name, email: c.from }, to: to.map(function (e) { return { email: e }; }), replyTo: okEmail_(c.replyTo) ? { email: c.replyTo } : undefined, subject: subject, htmlContent: html }) });
      var code = r.getResponseCode();
      if (code >= 200 && code < 300) return { ok: true, via: "brevo" };
      log_("Server", "Email", "", "", "Brevo refused (" + code + "), sent through Google instead");
    } catch (e) { log_("Server", "Email", "", "", "Brevo not reached, sent through Google instead"); }
  }
  var o = { to: to.join(","), subject: subject, htmlBody: html, name: c.name };
  if (okEmail_(c.replyTo)) o.replyTo = c.replyTo;
  MailApp.sendEmail(o);
  return { ok: true, via: "google" };
}
// One MD briefing as an email. w: day (the given day against the average of the 7 days before), week (42.0: the company
// week, Friday to Thursday, that holds the day before d, against the week before) or month (the calendar month before d's month).
// 39.0 (Tadele): the weekly production entry, one total per company week (Friday to Thursday), doc "wk". Production
// saves it; the admin, management and the Managing Director can read it.
function canWk_(user) { return !!user && (user.admin || user.k.indexOf("prod") >= 0); }
function canWkSee_(user) { return canWk_(user) || canBrief_(user) || isMd_(user); }
function wk_(q, user) {
  if (q.a === "wkGet") {
    if (!canWkSee_(user)) return { ok: false, error: "You cannot open the weekly production entry." };
    var map = loadData_(), weeks = {};
    Object.keys(map).forEach(function (k) { var p = k.split("|"); if (p[0] === "wk") weeks[p[1]] = { rows: map[k].rows, by: map[k].by, at: map[k].at }; });
    return { ok: true, weeks: weeks, edit: canWk_(user), customers: cusRows_(), prices: pricesSaved_(), econ: srvEconCfg_(), t: today_() };
  }
  if (q.a === "wkSave") {
    if (!canWk_(user)) return { ok: false, error: "Only Production can save the weekly entry." };
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var map2 = loadData_(), c = L.cleanWk(q, today_());
      if (c.err) { log_(user.nm, "Blocked", "Weekly production", q.d, c.err); return { ok: false, error: c.err }; }
      var off = activeMaster_(), gone = c.rows.filter(function (r) { return r.cu !== "OWN" && off[r.cu]; })[0];
      if (gone) return { ok: false, error: L.cuName(gone.cu) + " is switched off (active = N) in the master sheet." };
      var old = map2["wk|" + c.d], at = now_();
      saveSide_(sheet_("Data"), map2, "wk", c.d, c.rows, old, user, at, "");
      log_(user.nm, old ? "Corrected" : "Saved", "Weekly production", c.d, c.rows.length + " lines");
      return { ok: true, d: c.d, rows: c.rows, by: user.nm, at: at, warn: c.warn };
    } finally { lock.releaseLock(); }
  }
  return { ok: false, error: "Unknown request." };
}
// 39.0: the latest complete company week (Friday to Thursday) on or before a date, with its weekly entry, in the
// weekly email: plan against actual per animal, the customers ranked by revenue, and the week's financials
function wkMailPart_(map, c2, F) {
  var f = L.wkFri(c2); if (L.addDays(f, 6) > c2) f = L.addDays(f, -7);
  var doc = map["wk|" + f]; if (!doc) return "";
  var W = L.wkCalc({ d: f, rows: doc.rows }, L.priceMap(pricesSaved_()), srvEconCfg_()), n = F.n, pt = F.pt, e = F.e;
  var per = L.dShort(W.d) + " to " + L.dShort(W.d2);
  var rows = W.secs.map(function (s) {
    return '<tr><td colspan="6" style="font:700 13px Arial;background:#f7f8fa;padding:6px 8px">' + e(s.nm) + "</td></tr>" + s.rows.map(function (o) {
      return F.td(["&nbsp;&nbsp;&nbsp;&nbsp;" + e(o.nm), n(o.ph), "<b>" + n(o.ah) + "</b>", n(o.pk), "<b>" + n(o.ak) + "</b>", o.att === null ? "-" : pt(o.att)]).replace(/^<tr>/, "<tr>"); }).join("");
  }).join("");
  var h = F.tbl(F.th(["Weekly production", "Plan, heads", "Actual, heads", "Plan, kg", "Actual, kg", "Attainment"]) + rows);
  var cu = W.cus.length ? F.tbl(F.th(["Customer", "Plan, heads", "Actual, heads", "Revenue, ETB", "Rank"]) + W.cus.map(function (c) {
    var pl = c.ph.SHG + c.ph.CAT, ac = c.ah.SHG + c.ah.CAT;
    return F.td([e(c.nm), n(pl), "<b>" + n(ac) + "</b>", c.priced ? n(c.rev) : "-", String(c.rank)]); }).join("")) : "";
  var E = W.E, fin = F.tbl(
    F.td(["Service fee revenue", n(E.feeV)]) + F.td(["Service by-product revenue", n(E.bypV)]) +
    (W.hasOwn ? F.td(["Own meat at transfer prices", n(W.own.val)]) + F.td(["Own livestock cost", W.own.cst ? "-" + n(W.own.cst) : "0"]) + F.td(["Own net margin", n(W.own.net)]) : "") +
    F.td(["Processing and fixed cost, 7 days", W.cost === null ? "-" : "-" + n(W.cost)]) + F.td(["Weekly net revenue", W.net === null ? "-" : "<b>" + n(W.net) + "</b>"], true));
  return F.bar("Weekly production entry", e(per)) + h + (cu ? F.bar("Customers, week", "ranked by revenue") + cu : "") + F.bar("Financials, week", "ETB") + fin +
    (W.own.left.length ? '<p style="font:12px Arial;color:#6e8592;margin:6px 0">Not valued: ' + e(W.own.left.map(function (x) { return x.nm + " (" + x.why + ")"; }).join(", ")) + ".</p>" : "");
}
function mdMail_(w, d, own, ops, noFin) {
  var map = loadData_(), get = getter_(map);
  var c1, c2, b1, b2, f1, by, vs, nm;
  if (w === "day") { c1 = c2 = d; b1 = L.addDays(d, -7); b2 = L.addDays(d, -1); f1 = L.addDays(d, -13); by = "d"; vs = "the average day of the week before"; nm = "Daily"; }
  else if (w === "week") { c2 = L.addDays(d, -1); c1 = L.wkFri(c2); b1 = L.addDays(c1, -7); b2 = L.addDays(c1, -1); f1 = L.addDays(c1, -49); by = "w"; vs = "last week"; nm = "Weekly"; }
  else { c2 = L.addDays(d.slice(0, 8) + "01", -1); c1 = c2.slice(0, 8) + "01"; b2 = L.addDays(c1, -1); b1 = b2.slice(0, 8) + "01"; f1 = c1; for (var i = 0; i < 5; i++) f1 = L.addDays(f1, -1).slice(0, 8) + "01"; by = "m"; vs = "last month"; nm = "Monthly"; }
  var led = L.ledger(stockDays_(map).concat(L.range(f1, c2)), get, c2).byDay;
  var days = L.mdDays(f1, c2, get, led), inR = function (a, b) { return days.filter(function (x) { return x.d >= a && x.d <= b; }); };
  var cur = L.mdSum(inR(c1, c2)), base = L.mdSum(inR(b1, b2)), PM = L.priceMap(pricesSaved_()), nd = function (a, b) { return L.diff(b, a) + 1; };
  L.svcTarget(cur, srvEconCfg_(), nd(c1, c2)); L.svcTarget(base, srvEconCfg_(), nd(b1, b2));   // 42.1: no service reservation, the daily target is the plan
  var fc = L.mdFin(cur, PM, nd(c1, c2)), fb = base.op ? L.mdFin(base, PM, nd(b1, b2)) : null;
  var B = L.mdBrief(cur, base.op ? base : null, { avg: w === "day", vs: vs, when: w === "day" ? "on this day" : w === "week" ? "this week" : "this month", fc: fc, fb: fb });
  var period = c1 === c2 ? L.dLong(c1) : L.dShort(c1) + " to " + L.dShort(c2);
  var e = function (x) { return String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var n = function (x, dp) { return x === null || x === undefined ? "-" : (dp ? (+x).toFixed(dp) : Math.round(x).toLocaleString("en-US")); };
  var pt = function (x) { return x === null || x === undefined ? "-" : Math.round(x * 100) + "%"; };
  var navy = "#1B2A4A", grey = "#6e8592", line = "#e3e7eb", col = { SHG: "#3DAA35", CAT: "#C8102E" }, vsS = w === "day" ? "avg day" : vs;
  var chg = function (c) { return c === null || c === undefined ? "" : '<span style="color:' + (c >= 0 ? "#276C32" : "#A4431F") + '">' + (c >= 0 ? "▲ " : "▼ ") + Math.abs(Math.round(c * 100)) + "%</span>"; };
  var bar = function (t, sub) { return '<div style="background:' + navy + ';color:#fff;padding:8px 12px;border-radius:8px;margin:22px 0 6px;font:700 12px Arial;letter-spacing:1px;text-transform:uppercase">' + t + (sub ? '<span style="float:right;font:11px Arial;letter-spacing:0;text-transform:none;opacity:.8">' + sub + "</span>" : "") + "</div>"; };
  var th = function (cells) { return "<tr>" + cells.map(function (c, i) { return '<th style="font:700 11px Arial;color:' + grey + ";background:#f1f3f5;padding:6px 8px;text-align:" + (i ? "right" : "left") + '">' + c + "</th>"; }).join("") + "</tr>"; };
  var td = function (cells, b) { return "<tr>" + cells.map(function (c, i) { return '<td style="font:' + (b && i ? "700 " : "") + "13px Arial;padding:6px 8px;border-bottom:1px solid " + line + ";text-align:" + (i ? "right" : "left") + '">' + c + "</td>"; }).join("") + "</tr>"; };
  var tbl = function (rows) { return '<table style="width:100%;border-collapse:collapse">' + rows + "</table>"; };
  var dot = function (g) { return '<span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:' + col[g] + ';margin-right:6px"></span>'; };
  // plan against actual, per species
  var md = !own && !ops;     // 27.0: the Managing Director's own briefing leaves out yield and ante mortem rejections
  var grp = function (x, t) { return '<tr><td colspan="5" style="font:700 13px Arial;color:' + navy + ';background:#f7f8fa;padding:6px 8px;border-bottom:1px solid ' + line + '">' + dot(x.g) + x.l + (t || "") + "</td></tr>"; };
  var paS = function (v) { return v === null || v === undefined ? "-" : '<span style="color:' + (v >= 0.95 ? "#276C32" : "#A4431F") + '">' + pt(v) + "</span>"; };
  var vrS = function (a, p, t) { if (!cur.plDays && !t) return "-"; var v = (+a || 0) - (+p || 0); return '<span style="color:' + (v >= 0 ? "#276C32" : "#A4431F") + '">' + (v > 0 ? "+" : "") + n(v) + "</span>"; };
  // 34.0 (Tadele): the plan is the confirmed plan Production enters, the actual the heads Production slaughtered; ante mortem is not reported
  var h1 = tbl(th([md ? "Service slaughter" : "Slaughter", "Plan", "Slaughtered", "Variance", "Attainment"]) + B.sp.map(function (x) {
    if (md && !x.srv && !x.plS) return td([dot(x.g) + x.l, "-", "<b>0</b>", "-", "-"]);
    if (!x.heads && !x.plan) return grp(x, ": none");
    // 36.0 (Tadele): the Managing Director sees service slaughter only
    var tS = cur.tgt[x.g];
    if (md) return td([dot(x.g) + x.l, cur.plDays || tS ? n(x.plS) : "-", "<b>" + n(x.srv) + "</b>", vrS(x.srv, x.plS, tS), cur.plDays || tS ? paS(x.paS) : "-"]);
    return grp(x) + td(["&nbsp;&nbsp;&nbsp;&nbsp;Own", cur.plDays ? n(x.plO) : "-", "<b>" + n(x.own) + "</b>", vrS(x.own, x.plO), cur.plDays ? paS(x.paO) : "-"]) +
      td(["&nbsp;&nbsp;&nbsp;&nbsp;Service", cur.plDays || tS ? n(x.plS) : "-", "<b>" + n(x.srv) + "</b>", vrS(x.srv, x.plS, tS), cur.plDays || tS ? paS(x.paS) : "-"]);
  }).join("")) + (cur.tgtAny ? '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">Service plan = the daily target, ' + n(srvEconCfg_().min.SHG) + " goat &amp; sheep and " + n(srvEconCfg_().min.CAT) + " cattle a day, where no service reservation was entered.</p>" : "") + (cur.plDays || md ? "" : '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">Production saved no confirmed plan for these days, so there is nothing to compare with.</p>');
  // per species: animals, meat produced, dispatched, stock, each with its change
  var spT = '<table style="width:100%;border-spacing:8px 0;margin:8px -8px 0"><tr>' + B.sp.map(function (x) {
    var r = function (l, v, u, c, s) { return '<tr><td style="font:12px Arial;color:' + grey + ';padding:5px 0;border-top:1px solid ' + line + '">' + l + '</td><td style="font:700 15px Arial;color:' + navy + ';text-align:right;padding:5px 0;border-top:1px solid ' + line + '">' + n(v) + ' <span style="font:11px Arial;color:' + grey + '">' + u + '</span><div style="font:11px Arial;color:' + grey + '">' + (c !== null && c !== undefined ? chg(c) + " vs " + vsS : s || "") + "</div></td></tr>"; };
    return '<td style="width:50%;vertical-align:top;border:1px solid ' + line + ";border-top:4px solid " + col[x.g] + ';padding:8px 10px"><div style="font:700 14px Arial;color:' + navy + ';margin-bottom:4px">' + x.l + '</div><table style="width:100%;border-collapse:collapse">' +
      r("Animals slaughtered", x.heads, "head", x.hc) + r("Meat produced", x.ak, "kg", x.akc) + r("Meat dispatched", x.dk, "kg", x.dkc) + r("Stock at the end", x.st, "kg", null, x.st && x.cover !== null ? n(x.cover, 1) + " days of dispatch" : "") + "</table></td>";
  }).join("") + "</tr></table>";
  // meat produced per period, one row of bars per species (never stacked)
  var bk = L.mdBuckets(days, by); while (bk.length > 1 && !bk[0].s.heads && !bk[0].s.ak) bk.shift();
  var bars = ["SHG", "CAT"].map(function (g) {
    var mx = 0; bk.forEach(function (b) { if (b.s.kg[g] > mx) mx = b.s.kg[g]; }); if (!mx) return "";
    return '<div style="font:700 12px Arial;color:' + navy + ';margin:12px 0 4px">' + (g === "SHG" ? "Goat & sheep" : "Cattle") + ', meat produced (kg)</div><table style="width:100%;border-collapse:collapse">' + bk.map(function (b, i) {
      var on = i === bk.length - 1, p = Math.max(1, Math.round(b.s.kg[g] / mx * 100));
      return '<tr><td style="font:11px Arial;color:' + grey + ';padding:2px 8px 2px 0;white-space:nowrap;width:1%">' + b.l + '</td><td style="padding:2px 0"><div style="height:13px;border-radius:0 3px 3px 0;width:' + (b.s.kg[g] ? p : 0) + "%;background:" + (on ? col[g] : g === "SHG" ? "#b5dcb1" : "#e8a3ae") + '"></div></td><td style="font:' + (on ? "700 " : "") + "11px Arial;color:" + navy + ';padding:2px 0 2px 8px;white-space:nowrap;width:1%;text-align:right">' + n(b.s.kg[g]) + "</td></tr>";
    }).join("") + "</table>";
  }).join("");
  // 34.0: service performance. Per species and per customer: the confirmed plan against the heads slaughtered, and the
  // service fee revenue at the saved fees per head. By-product sales come from Modjo local sales, entered weekly.
  var cs = L.mdCustomers(cur), FS0 = L.svcFees(cur.sh, PM), feeP = function (g) { var o = PM["SRV|" + g]; return o && o.p !== null && o.p !== undefined ? +o.p : null; };
  var att = function (a, pl) { return pl ? paS(a / pl) : "-"; }, fv = function (v) { return v === null || v === undefined ? "-" : n(v); };
  var byp = []; try { byp = L.bypWeeks(fsLines_(), fsProd_(), c1, c2); } catch (eB) { byp = []; }
  var bypT = 0, bypAny = false; byp.forEach(function (w) { if (w.has) { bypT += w.t; bypAny = true; } });
  var h2 = (md ? "" : tbl(th(["Service", "Plan (reservation)", "Slaughtered", "Attainment", "kg a head", "Fee revenue, ETB"]) + ["SHG", "CAT"].map(function (g) {
      return td([dot(g) + (g === "SHG" ? "Goat & sheep" : "Cattle"), n(cur.pl.SRV[g]), "<b>" + n(cur.sh[g]) + "</b>", att(cur.sh[g], cur.pl.SRV[g]), n(cur.cws[g], 1), fv(FS0[g])]); }).join("") +
    td(["<b>Service fee revenue</b>", "", "", "", "", "<b>" + (FS0.any ? n(FS0.t) : "-") + "</b>"]) +
    td(["By-product sales" + (byp.length ? " (" + byp.map(function (w) { return "W" + L.cwOf(w.w).n; }).join(", ") + ")" : ""), "", "", "", "", bypAny ? n(bypT) : "not entered"]) +
    td(["<b>Service and by-product revenue</b>", "", "", "", "", "<b>" + (FS0.any || bypAny ? n((FS0.any ? FS0.t : 0) + bypT) : "-") + "</b>"])) +
    (FS0.any ? "" : '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">No service fee is saved on the price list, so the fee revenue is not worked out.</p>') +
    (byp.length && !md ? '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">By-product sales (offal, hides, heads, tripe, dog food) are entered weekly in Modjo local sales, so they are for the whole company week' + (byp.length > 1 ? "s" : "") + ", not for these days only.</p>" : "")) +
    (md && cs.length ? (function () {   // 36.0 (Tadele): customers ranked by revenue (fee and by-products per head), plan and actual, Shoat for goat & sheep
      var E0 = L.svcEcon(cur.sh, nd(c1, c2), PM, srvEconCfg_(), L.range(c1, c2)), rv = function (c) { var t = null; ["SHG", "CAT"].forEach(function (g) { var pr = E0.ok ? E0.sp[g].per : null; if (c[g].ok && pr !== null) t = (t || 0) + c[g].ok * pr; }); return t; };
      var hs = function (c, k) { var a = []; if (c.SHG[k]) a.push(n(c.SHG[k]) + " shoat"); if (c.CAT[k]) a.push(n(c.CAT[k]) + " cattle"); return a.join("<br>") || (k === "ok" ? "0" : "-"); };
      var at = function (c) { return ["SHG", "CAT"].filter(function (g) { return c[g].pl || c[g].ok; }).map(function (g) { return c[g].pl ? paS(c[g].ok / c[g].pl) : "-"; }).join("<br>") || "-"; };   // 36.3 (Tadele)
      return tbl(th(["#", "Customer", "Plan", "Actual", "Attainment", "Revenue, ETB"]) + cs.map(function (c) { return { c: c, r: rv(c) }; }).sort(function (a, b) { return (b.r || 0) - (a.r || 0); }).map(function (o, i) {
        return td([String(i + 1), e(o.c.nm), hs(o.c, "pl"), "<b>" + hs(o.c, "ok") + "</b>", at(o.c), "<b>" + fv(o.r) + "</b>"]); }).join("")) + '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">Revenue = fee and by-products per head × heads slaughtered. Plan = the reservation of the day.' +
        (function () { var F = L.mdFulfil(cs.map(function (c) { return { nm: L.cuTitle ? L.cuTitle(c.nm) : c.nm, SHG: c.SHG, CAT: c.CAT }; }), null); return F.text ? " " + e(F.text) : ""; })() + "</p>";   // 38.0
    })() : "") +
    (!md && cs.length ? '<div style="font:700 12px Arial;color:' + navy + ';margin:12px 0 4px">Per customer</div>' + tbl(th(["Customer", "Goat & sheep", "Confirmed", "Cattle", "Confirmed", "Fee revenue, ETB"]) + cs.map(function (c) {
      var fr = (feeP("SHG") === null && c.SHG.ok) || (feeP("CAT") === null && c.CAT.ok) ? null : (c.SHG.ok * (feeP("SHG") || 0)) + (c.CAT.ok * (feeP("CAT") || 0));
      return td([e(c.nm), "<b>" + n(c.SHG.ok) + "</b>", c.SHG.pl ? n(c.SHG.pl) + " (" + att(c.SHG.ok, c.SHG.pl) + ")" : "-", "<b>" + n(c.CAT.ok) + "</b>", c.CAT.pl ? n(c.CAT.pl) + " (" + att(c.CAT.ok, c.CAT.pl) + ")" : "-", fv(fr)]); }).join("")) : "");
  // yield: carcass weight and rejection per species, offal item by item
  var of = L.mdOffal(cur), GC = { Excellent: "#276C32", Good: "#0076A8", Fair: "#B26A00", Poor: "#A4431F" };
  var h3a = tbl(th(["Indicator", "Now", "Before"]) + B.unit.filter(function (u) { return u.v !== null || u.b !== null; }).map(function (u) { var f = function (v) { return v === null || v === undefined ? "-" : u.u === "%" ? (v * 100).toFixed(u.low ? 1 : 0) + "%" : (+v).toFixed(u.d || 0); }; return td([u.l + (u.u !== "%" ? " (" + u.u + ")" : ""), "<b>" + f(u.v) + "</b>", f(u.b)]); }).join(""));
  var h3b = (of.length ? '<div style="font:700 12px Arial;color:' + navy + ';margin:12px 0 4px">Offal and by-products, each item against its own standard; liver on actual figures only</div>' + tbl(th(["Item", "Animals", "Standard", "Actual", "Yield"]) + of.map(function (o) { var dp = o.u === "ST" ? 0 : 1, u = o.u === "L" ? " L" : o.u === "ST" ? " pcs" : " kg"; return td([dot(o.g || "SHG").replace(col.SHG, o.g ? col[o.g] : "#9AA6B2") + e(o.nm), n(o.pcs), o.liv ? "actual only" : n(o.sk, dp) + u, n(o.kg, dp) + u + (o.liv && o.dmg ? " (" + n(o.dmg, dp) + u + " rejected)" : ""), o.liv ? (o.ar === null ? "-" : pt(o.ar) + " accepted") : '<b style="color:' + (GC[o.st] || navy) + '">' + pt(o.y) + "</b>"]); }).join("")) : "");   // 38.0: liver on actual figures
  var h3 = h3a + h3b;
  var fbT = fb && fb.tot ? fb.tot * (w === "day" ? 1 / base.op : 1) : null;
  var h4 = tbl(th(["Financials", "ETB"]) + fc.lines.slice().sort(function (a, z) { return a.g < z.g ? -1 : a.g > z.g ? 1 : z.v - a.v; }).map(function (x) { return td([L.mdPName(x.p) + (x.sg === "EXP" ? " (export)" : "") + ", " + n(x.kg) + " kg", n(x.v)]); }).join("") +
    [["Service fees, goat & sheep, " + n(fc.srvG.SHG) + " head", fc.srvV.SHG], ["Service fees, cattle, " + n(fc.srvG.CAT) + " head", fc.srvV.CAT]].map(function (r) { return td([r[0], n(r[1])]); }).join("") +
    fc.offI.slice().sort(function (a, z) { return z.v - a.v; }).map(function (x) { return td([x.nm + ", " + n(x.q) + " " + (x.u === "ST" ? "pcs" : x.u === "L" ? "L" : "kg"), n(x.v)]); }).join("") +
    td(["<b>Value of output</b>" + (fbT ? " " + chg((fc.tot - fbT) / fbT) + " vs " + vsS : ""), "<b>" + n(fc.tot) + "</b>"]) + td(["Processing and fixed cost", "-" + n(fc.cost.conv + fc.cost.fix)]) + (fc.liveMiss || !fc.cost.live ? "" : td(["Own livestock" + (fc.liveKg ? ", purchase cost per kg carcass" : ""), "-" + n(fc.cost.live)])) +
    (md && fc.liveMiss ? "" : td(["<b>" + (fc.liveMiss ? "Contribution before own livestock cost" : "Contribution") + "</b>", "<b>" + n(fc.margin) + "</b>"]))) +
    (fc.liveLeft && fc.liveLeft.length ? '<p style="font:11px Arial;color:' + grey + ';margin:6px 0">No livestock purchase cost saved for ' + e(fc.liveLeft.join(", ")) + ", so the contribution carries its full value.</p>" : "");   // 37.1
  var lvc = { g: "#3DAA35", a: "#F39200", r: "#E6332A" };
  var finds = noFin ? B.find.filter(function (f) { return !/ETB|value of output|contribution|financ/i.test(f.t); }) : B.find;     // 26.0: no money figures without the financials
  var NOYLD_ = /reject|yield|offal|condemn|kg a head|carcass weight|dressing/i;
  if (md) finds = finds.filter(function (f) { return !NOYLD_.test(f.t) && !/post mortem|expected forms|of reserved .*kg was produced/i.test(f.t) && !(fc.liveMiss && /contribution/i.test(f.t)); });   // 35.0, 36.0
  var headT = B.head, hi1 = headT.indexOf(". "); if (md && hi1 > 0 && NOYLD_.test(headT.slice(hi1))) headT = headT.slice(0, hi1 + 1);
  // 27.0: carcass produced per species and production type, then dispatch and the stock at the end
  var PT = L.mdProdTypes(cur), hCar = tbl(th(["Carcass, kg", "Own local", "Export", "Service", "Produced"].concat(md ? [] : ["Dispatched", "Stock at the end"])) + B.sp.map(function (x) {
    var t = PT[x.g] || { OWN: 0, EXP: 0, SRV: 0 }, all = t.OWN + t.EXP + t.SRV;
    return td([dot(x.g) + x.l, t.OWN ? n(t.OWN) : "-", t.EXP ? n(t.EXP) : "-", t.SRV ? n(t.SRV) : "-", "<b>" + n(all) + "</b>"].concat(md ? [] : [n(x.dk), n(x.st)]));
  }).join("")) + (md ? "" : '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">Produced is split by the production type on the Production form. Dispatch and stock come from the chiller ledger, which keeps them per product, not per production type.</p>');
  // 27.0: the stock reconciliation, per species, from the chiller ledger
  var SK = L.mdStock(led, c1, c2), hStk = tbl(th(["Stock, kg", "Opening", "Into stock", "Dispatched", "Damaged", "Shrinkage", "Count corrections", "Closing"]) + B.sp.map(function (x) {
    var o = SK[x.g]; if (!o) return "";
    return td([dot(x.g) + x.l, n(o.open), n(o.inn), n(o.sold), o.dmg ? n(o.dmg) : "-", o.shr ? n(o.shr) : "-", o.corr ? (o.corr > 0 ? "+" : "") + n(o.corr) : "-", "<b>" + n(o.close) + "</b>" + (Math.abs(o.diff) > 0.5 ? '<div style="font:11px Arial;color:#A4431F">ledger ' + n(o.ledger) + "</div>" : "")]);
  }).join("")) + '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">Closing = opening + into stock − dispatched − damaged − shrinkage ± corrections from stock counts. Opening is the ledger balance the day before the period starts.' +
    (B.sp.some(function (x) { return SK[x.g] && Math.abs(SK[x.g].diff) > 0.5; }) ? " A red figure under the closing stock means the ledger does not agree, and the stock lines need checking." : " It agrees with the chiller ledger.") + "</p>";
  // 27.0: service slaughter economics, forecast against actual, from the model kept in Admin > Service forecast
  var SA = srvModelCfg_(), SM = L.srvModel(SA, c1, c2, { heads: cur.sh, kg: (cur.kgs || {}).SRV }), cu0 = SM.cur ? e(SM.cur) : "currency not set";
  var mv = function (v) { return v === null || v === undefined ? '<span style="color:' + grey + '">missing</span>' : n(v, 2); };
  var hSrv = tbl(th(["Line", "Basis", "Forecast", "Forecast value", "Actual", "Actual value"]) + SM.lines.map(function (l) {
      return td([e(l.nm) + '<div style="font:11px Arial;color:' + grey + '">' + e(l.note) + "</div>", l.kind === "by" ? e(l.basis || "-") + (l.sh !== null && l.sh !== undefined ? ", LUNA share " + Math.round(l.sh * 100) + "%" : "") : (l.basis ? "per " + l.basis : "-") + (l.p !== null ? " at " + n(l.p, 2) : ""),
        l.fq === null ? "-" : n(l.fq, l.basis === "kg" ? 1 : 0), mv(l.fv), l.aq === null ? "not recorded" : n(l.aq, l.basis === "kg" ? 1 : 0), l.kind === "by" ? "not recorded" : mv(l.av)]);
    }).join("") +
    td(["<b>Service revenue</b>", "", "", "<b>" + mv(SM.tot.feeF) + "</b>", "", "<b>" + mv(SM.tot.feeA) + "</b>"]) +
    td(["<b>By-product revenue</b>", "", "", "<b>" + (SA.by && SA.by.length ? mv(SM.tot.byF) : "no rules set") + "</b>", "", "not recorded"]) +
    td(["<b>Total</b>", "", "", "<b>" + mv(SM.tot.allF) + (SM.tot.allF !== null && SM.tot.part ? " (partial)" : "") + "</b>", "", "<b>" + mv(SM.tot.feeA) + (SM.tot.feeA !== null && SM.lines.some(function (l) { return l.kind === "fee" && l.av === null; }) ? " (partial)" : "") + "</b>"])) +
    '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">Values in ' + cu0 + ". Planned heads " + (SM.per ? "a " + e(SM.per) : "(period not set)") + ": " + n(+SA.heads.SHG) + " goat & sheep, " + n(+SA.heads.CAT) + " cattle" +
    (SM.f !== null ? ", so " + n(SM.fh.SHG) + " and " + n(SM.fh.CAT) + " for this period" : "") + ". Actuals are the service heads and kg recorded on the Production form. " + e(SA.src || "") + "</p>" +
    (SM.miss.length ? '<p style="font:12px/1.45 Arial;margin:6px 0;padding:6px 8px;background:#fff7e6;border-left:3px solid #F39200"><b>Missing inputs:</b> ' + e(SM.miss.join("; ")) + ". The admin or the Managing Director sets them in the app (Admin, Service forecast).</p>" : "") +
    (function () { var sf = srvSavedFees_(), ln = ["SHG", "CAT"].filter(function (g) { return sf[g] && !(SA.fee && SA.fee[g] && SA.fee[g].p !== "" && SA.fee[g].p !== null && SA.fee[g].p !== undefined); }).map(function (g) { return (g === "CAT" ? "cattle " : "goat & sheep ") + n(sf[g].p) + " " + sf[g].u + (sf[g].src ? " (" + sf[g].src + (sf[g].d ? ", " + sf[g].d : "") + ")" : ""); });
      return ln.length ? '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">For reference, the saved price list has ' + e(ln.join("; ")) + ". It is used in Financials, not in this forecast, until the fee is set here.</p>" : ""; })();
  // 35.0 (Tadele): service economics against the daily minimum volume (heads a day per species), with the fee and
  // the by-product revenue per head; the rates live in Settings ("srvEcon"), never in the code
  var EC = L.svcEcon(cur.sh, nd(c1, c2), PM, srvEconCfg_(), L.range(c1, c2)); EC.pcs = cur.shPcs || null; var ecT = L.svcEconText(EC, w === "day" ? "today" : w === "week" ? "this week" : "this month");
  var mnS = ["SHG", "CAT"].filter(function (g) { return EC.sp[g].min; }).map(function (g) { return n(EC.sp[g].min / nd(c1, c2)) + (g === "CAT" ? " cattle" : " goat & sheep"); }).join(" and ");
  var hEcon = !EC.ok ? '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">The daily target and the by-product rates are not set yet.</p>' :
    tbl(th(["Service", "Slaughtered", "Target", "Of target", "Fee", "By-products", "Total, ETB"]) + ["SHG", "CAT"].map(function (g) { var x = EC.sp[g];
      return td([dot(g) + (g === "SHG" ? "Goat & sheep" : "Cattle"), "<b>" + n(x.h) + "</b>", n(x.min), x.pct === null ? "-" : paS(x.pct), fv(x.feeV), fv(x.bypV), "<b>" + fv(x.tot) + "</b>"]); }).join("") +
      td(["<b>Earned</b>", "", "", "", fv(EC.feeV), fv(EC.bypV), "<b>" + fv(EC.tot) + "</b>"]) +
      td(["At target", "", "", "", "", "", n(EC.atMin)]) +
      td(["<b>" + (EC.gap > 0 ? "Shortfall" : "Above target") + "</b>", "", "", "", "", "", '<b style="color:' + (EC.gap > 0 ? "#A4431F" : "#276C32") + '">' + n(Math.abs(EC.gap)) + "</b>"])) +
    (ecT.length ? '<div style="font:14px/1.5 Arial;margin:10px 0 0;padding:8px 12px;background:#f7f8fa;border-left:3px solid #0076A8">' + ecT.map(e).join(" ") + "</div>" : "") +
    (EC.ok ? '<p style="font:11px Arial;color:' + grey + ';margin:6px 0">Target ' + e(mnS) + " a day. By-products at the revenue per head of " + e(EC.src || "the latest service slaughter update") + ".</p>" : "");
  // 35.0 (Tadele): the Managing Director's financials are the service slaughter's: fees and by-products against the
  // admin & overhead and manufacturing costs a day; own meat is not in them
  var neg = function (v) { return v === null || v === undefined ? "-" : "-" + n(v); };
  var h4md0 = tbl(th(["Financials", "ETB"]) + td(["Service fee revenue", fv(EC.feeV)]) + td(["Service by-product revenue", fv(EC.bypV)]) + td(["<b>Revenue</b>", "<b>" + fv(EC.tot) + "</b>"]) +
      (EC.actual ? "" : td(["Admin &amp; overhead costs", neg(EC.adm)]) + td(["Manufacturing costs", neg(EC.mfg)])) + td(["<b>Processing and fixed cost</b>", "<b>" + neg(EC.cost) + "</b>"]) +
      td(["<b>Daily net revenue</b>" + (w === "day" ? "" : " (" + nd(c1, c2) + " days)"), '<b style="color:' + (EC.perf === null ? navy : EC.perf >= 0 ? "#276C32" : "#A4431F") + '">' + fv(EC.perf) + "</b>"])) +
    '<p style="font:11px Arial;color:' + grey + ';margin:6px 0">Service slaughter only; own meat is not included.</p>';
  var NET = L.mdNet(L.mdOwn(cur, PM), EC), gr = function (v) { return '<b style="color:' + (v === null ? navy : v >= 0 ? "#276C32" : "#A4431F") + '">' + fv(v) + "</b>"; };
  // 37.1 (Tadele): the financials of the MD and the management briefings cover service and own slaughter: service revenue as it was, the
  // own net margin, then the admin & overhead and manufacturing costs as they were
  var h4net = !NET || !EC.ok || NET.ownMar === null ? null : tbl(th(["Financials", "ETB"]) + td(["Service fee revenue", fv(EC.feeV)]) + td(["Service by-product revenue", fv(EC.bypV)]) + td(["<b>Service revenue</b>", "<b>" + fv(EC.tot) + "</b>"]) +
      (NET.ownMar === null ? "" : td(["Own meat revenue", fv(NET.ownRev)]) + td(["Own livestock purchase cost", neg(NET.ownCst)]) + td(["<b>Own net margin</b>", gr(NET.ownMar)])) +
      td(["<b>Service revenue and own margin</b>", "<b>" + fv(NET.contr) + "</b>"]) +
      (EC.actual ? "" : td(["Admin &amp; overhead costs", neg(EC.adm)]) + td(["Manufacturing costs", neg(EC.mfg)])) + td(["<b>Processing and fixed cost</b>", "<b>" + neg(EC.cost) + "</b>"]) +
      td(["<b>Daily net revenue</b>" + (w === "day" ? "" : " (" + nd(c1, c2) + " days)"), gr(NET.net)])) +
    '<p style="font:11px Arial;color:' + grey + ';margin:6px 0">' + (NET.ownMar === null ? "Own meat has no purchase cost saved, so only service slaughter is in the net revenue." : "Own meat at the transfer prices, less the livestock purchase cost per kg carcass" + (NET.left.length ? "; " + NET.left.map(function (x) { return e(x.nm); }).join(", ") + " left out (" + NET.left.map(function (x) { return x.why; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(", ") + ")" : "") + ". Own by-products are not counted.") + "</p>";
  var h4md = h4net || h4md0;
  if (md) finds = finds.filter(function (f) { return !/value of output|contribution/i.test(f.t); });
  var findT = '<table style="width:100%;margin-top:6px">' + finds.map(function (f) { return '<tr><td style="vertical-align:top;padding:4px 8px 4px 0;width:1%"><div style="width:9px;height:9px;border-radius:5px;margin-top:4px;background:' + lvc[f.lv] + '"></div></td><td style="font:14px/1.45 Arial;padding:3px 0">' + e(f.t) + "</td></tr>"; }).join("") + "</table>";
  if (ops && w === "day") return opsMail_(d, map, get, { B: B, e: e, n: n, pt: pt, bar: bar, th: th, td: td, tbl: tbl, dot: dot, navy: navy, grey: grey, line: line, lvc: lvc, col: col,
    period: period, h1: h1, h2: h2, spT: spT, bars: bars, h3a: h3a, h3b: h3b, h4: noFin ? "" : h4net || h4, h4net: !!h4net, findT: findT, srv: cur.srv || cs.length, vs: vs });
  // 32.0: the briefing opens like a report cover: a navy headline panel, one card per species with the plan
  // attainment as a bar, the money in two cards, then "What this means". Every section below stays as it was.
  var pill = function (c, inv) { if (c === null || c === undefined) return ""; var up = c >= 0, good = inv ? !up : up;
    return '<span style="display:inline-block;font:700 11px Arial;padding:2px 7px;border-radius:9px;background:' + (good ? "#E7F4E8" : "#FBE9E4") + ";color:" + (good ? "#276C32" : "#A4431F") + '">' + (up ? "▲ " : "▼ ") + Math.abs(Math.round(c * 100)) + "%</span>"; };
  var spCard = function (x) {
    var pa = x.plan ? x.pa : null, pw = pa === null ? 0 : Math.max(2, Math.min(100, Math.round(pa * 100)));
    var st = function (l, v, u, c) { return '<td style="width:50%;padding:8px 0 0;vertical-align:top"><div style="font:10px Arial;letter-spacing:.6px;text-transform:uppercase;color:' + grey + '">' + l + '</div><div style="font:700 16px Arial;color:' + navy + '">' + n(v) + (v === null || v === undefined ? "" : ' <span style="font:11px Arial;color:' + grey + '">' + u + "</span>") + "</div>" + (c !== null && c !== undefined ? '<div style="margin-top:2px">' + pill(c) + "</div>" : "") + "</td>"; };
    return '<td style="width:50%;vertical-align:top;padding:0 6px"><div style="border:1px solid ' + line + ";border-top:4px solid " + col[x.g] + ';border-radius:12px;padding:12px 14px;background:#fff">' +
      '<div style="font:700 13px Arial;color:' + navy + '">' + dot(x.g) + x.l + "</div>" +
      '<div style="font:700 30px Arial;color:' + navy + ';margin:6px 0 0;letter-spacing:-.5px">' + n(x.heads) + ' <span style="font:12px Arial;color:' + grey + ';letter-spacing:0">head slaughtered</span></div>' +
      '<div style="margin:2px 0 8px">' + pill(x.hc) + (x.hc !== null && x.hc !== undefined ? ' <span style="font:11px Arial;color:' + grey + '">vs ' + e(vsS) + "</span>" : "") + "</div>" +
      (pa === null ? '<div style="font:11px Arial;color:' + grey + '">No plan saved for this period</div>' :
        '<div style="height:8px;border-radius:4px;background:#EEF1F4;overflow:hidden"><div style="height:8px;border-radius:4px;width:' + pw + "%;background:" + (pa >= 0.95 ? "#3DAA35" : pa >= 0.8 ? "#F39200" : "#E6332A") + '"></div></div>' +
        '<div style="font:11px Arial;color:' + grey + ';margin-top:4px"><b style="color:' + (pa >= 0.95 ? "#276C32" : "#A4431F") + '">' + pt(pa) + "</b> of the plan of " + n(x.plan) + "</div>") +
      (md ? '<table style="width:100%;border-collapse:collapse;margin-top:4px"><tr>' + st("Carcass produced", x.ak, "kg", x.akc) + st("Of which service", x.srv, "head", null) + "</tr></table></div></td>" :   // 35.0: no dispatch or stock for the Managing Director
      '<table style="width:100%;border-collapse:collapse;margin-top:4px"><tr>' + st("Meat produced", x.ak, "kg", x.akc) + st("Dispatched", x.dk, "kg", x.dkc) + "</tr><tr>" +
      st("Stock at the end", x.st, "kg", null) + '<td style="width:50%;padding:8px 0 0;vertical-align:top"><div style="font:10px Arial;letter-spacing:.6px;text-transform:uppercase;color:' + grey + '">Stock cover</div><div style="font:700 16px Arial;color:' + navy + '">' + (x.st && x.cover !== null && x.cover !== undefined ? n(x.cover, 1) + ' <span style="font:11px Arial;color:' + grey + '">days of dispatch</span>' : "-") + "</div></td></tr></table></div></td>");
  };
  var money = noFin ? "" : '<table style="width:100%;border-spacing:0;margin:12px 0 0"><tr>' + [
      ["Value of output", fc.tot, fbT ? (fc.tot - fbT) / fbT : null, "#0076A8", "at the saved prices"],
      [fc.liveMiss ? "Contribution before own livestock" : "Contribution", fc.margin, null, fc.margin >= 0 ? "#3DAA35" : "#E6332A", "after processing and fixed cost" + (fc.liveMiss || !fc.cost.live ? "" : " and own livestock")]
    ].map(function (k) { return '<td style="width:50%;vertical-align:top;padding:0 6px"><div style="border:1px solid ' + line + ";border-left:4px solid " + k[3] + ';border-radius:12px;padding:12px 14px;background:#fff"><div style="font:10px Arial;letter-spacing:.6px;text-transform:uppercase;color:' + grey + '">' + k[0] + '</div><div style="font:700 24px Arial;color:' + navy + ';margin-top:4px;letter-spacing:-.3px">' + n(k[1]) + ' <span style="font:12px Arial;color:' + grey + '">ETB</span></div><div style="font:11px Arial;color:' + grey + ';margin-top:3px">' + (k[2] !== null ? pill(k[2]) + " vs " + e(vsS) + " · " : "") + k[4] + "</div></div></td>"; }).join("") + "</tr></table>";
  // 37.0 (Tadele): the Managing Director's briefing reports own and service slaughter apart: one top line each, an own
  // section (reserved against produced per product, valued at the saved prices) and the service sections
  var TOP = md ? L.mdTop(cur, PM) : null, OWN = md ? L.mdOwn(cur, PM) : null;
  var hOwn = "";
  if (md && OWN.rows.length) {
    var pk = function (p, k) { var a = []; if (p) a.push(n(p) + " pcs"); if (k) a.push(n(k, k % 1 ? 1 : 0) + " kg"); return a.join(" · ") || "-"; };
    // 37.1 (Tadele): revenue at the transfer price and the net margin after the livestock purchase cost, per product
    var mg = function (v) { return v === null ? "-" : '<b style="color:' + (v >= 0 ? "#276C32" : "#A4431F") + '">' + n(v) + "</b>"; };
    hOwn = tbl(th(["Product", "Reserved", "Produced", "Attainment", "Revenue, ETB", "Net margin, ETB"]) + OWN.rows.map(function (r) {
      return td([(r.g ? dot(r.g) : "") + e(r.nm), pk(r.rp, r.rk), "<b>" + pk(r.ap, r.ak) + "</b>", r.att === null ? "-" : paS(r.att), r.val === null ? "no price" : n(r.val), r.val === null ? "-" : r.cst === null ? "no cost" : mg(r.net)]); }).join("") +
      td(["<b>Own total</b>", OWN.t.rk ? n(OWN.t.rk) + " kg" : "-", "<b>" + n(OWN.t.ak) + " kg</b>", OWN.t.rk ? paS(OWN.t.ak / OWN.t.rk) : "-", "<b>" + n(OWN.t.val) + "</b>", OWN.t.akC ? mg(OWN.t.net) : "-"])) +
      '<p style="font:12px Arial;color:' + grey + ';margin:6px 0">' + (OWN.heads.SHG || OWN.heads.CAT ? "Own heads slaughtered: " + [OWN.heads.SHG ? n(OWN.heads.SHG) + " shoat" : "", OWN.heads.CAT ? n(OWN.heads.CAT) + " cattle" : ""].filter(String).join(" and ") + ". " : "") +
      "Revenue = produced kg × the transfer price; net margin = revenue less the livestock purchase cost per kg carcass." +
      (OWN.t.left.length ? " Not in the net margin: " + OWN.t.left.map(function (x) { return e(x.nm) + " (" + x.why + ")"; }).join(", ") + "." : "") +
      (function () { var F = L.mdFulfil(null, OWN); return F.text ? " " + e(F.text) : ""; })() + "</p>";   // 38.0
  }
  var hero = '<div style="background:' + navy + ';border-radius:16px;padding:20px 22px;margin:14px 0 0">' +
    '<div style="font:700 10px Arial;letter-spacing:1.4px;text-transform:uppercase;color:#9FB3C8">' + e(period) + (md ? "" : " · against " + e(vs)) + "</div>" +
    '<div style="font:700 28px/1.15 Arial;color:#fff;margin:8px 0 0;letter-spacing:-.5px">' + nm + " briefing</div>" +
    (md && TOP.t ? [TOP.own, TOP.srv].filter(String).map(function (t, i) { return '<div style="font:700 17px/1.4 Arial;color:#fff;margin:' + (i ? 8 : 12) + 'px 0 0;padding-left:12px;border-left:3px solid ' + (i || !TOP.own ? "#0076A8" : "#3DAA35") + '">' + e(t) + "</div>"; }).join("") :   // 37.0
    '<div style="font:15px/1.5 Arial;color:#DCE5EF;margin:10px 0 0;padding-left:12px;border-left:3px solid #F39200">' + e(headT) + "</div>") + "</div>";
  var html = '<div style="background:#F5F5F7;padding:16px 8px"><div style="max-width:660px;margin:0 auto;font-family:Arial;color:#1c2730;background:#fff;border-radius:18px;overflow:hidden;padding:0 0 16px">' +
    '<div style="height:5px;background:#E6332A;background:linear-gradient(90deg,#E6332A 25%,#F39200 25% 50%,#3DAA35 50% 75%,#0076A8 75%)"></div><div style="padding:0 18px">' +
    '<table style="width:100%;margin:14px 0 0"><tr><td><img src="https://tadele184.github.io/luna-ops/logo.png" alt="LUNA" height="34" style="height:34px"></td><td style="text-align:right;font:700 10px Arial;letter-spacing:1.5px;color:' + grey + '">' + (own ? nm.toUpperCase() + " BRIEFING" : "MANAGING DIRECTOR BRIEFING") + "</td></tr></table>" +
    hero +
    (md ? "" : '<table style="width:100%;border-spacing:0;margin:14px -6px 0;width:calc(100% + 12px)"><tr>' + B.sp.map(spCard).join("") + "</tr></table>" + money) +
    '<div style="font:700 15px Arial;color:' + navy + ';margin:20px 0 2px">What this means</div>' + findT +
    (md && hOwn ? bar("Own slaughter", "reserved against produced, " + e(period)) + hOwn : "") +
    (md ? bar("Service performance", "against the daily target") + hEcon : "") +
    bar(md ? "Service slaughter: planned against actual" : "Slaughter: planned against actual", e(period)) + h1 +
    ((cur.srv || cs.length) ? bar(md ? "Customers" : "Service slaughter", md ? "ranked by revenue" : "heads per species and customer") + h2 : "") +
    (md ? "" : bar("Service performance", "against the daily target") + hEcon) +
    bar(md ? "Daily volume" : "Meat produced, period by period", md ? "carcass kg" : "against " + e(vs)) + bars +
    bar(md ? "Carcass production" : "Carcass production and dispatch", md ? "kg, by production type" : "by species and production type") + hCar +
    (md ? "" : bar("Stock reconciliation", "chiller ledger, kg") + hStk) +
    (md ? "" : bar("Yield and performance", "") + h3) +
    (md ? "" : bar("Service slaughter economics", "forecast against actual") + hSrv) +
    (md ? bar("Financials", (NET && NET.ownMar !== null ? "service and own slaughter" : "service slaughter") + ", ETB") + h4md : (h4net ? bar("Financials", "service and own slaughter, ETB") + h4net : bar("Financials", "at the saved prices, ETB") + h4)) +
    (w === "week" ? wkMailPart_(map, c2, { bar: bar, th: th, td: td, tbl: tbl, e: e, n: n, pt: pt }) : "") +
    (w === "week" && !noFin ? fsMailPart_(c2, true, { bar: bar, th: th, td: td, tbl: tbl, e: e, n: n, chg: chg }) : "") +
    (w === "day" ? (function () { var d1 = L.addDays(d, 1); return bar("Next plan", e(L.dLong(d1))) + '<p style="font:14px/1.5 Arial;margin:8px 0">' + e(L.nextPlanText(L.nextPlan(d1, get))) + "</p>"; })() : "") +   // 35.2 (Tadele)
    mailFoot_(e(period)) + '</div></div></div>';
  return { subject: subj_(nm + " briefing · " + period), html: html, find: B.find };
}
// 35.0 (Tadele): an email footer holds the company on the left and the date on the right, nothing else
function mailFoot_(per) { return '<table style="width:100%;border-top:1px solid #e3e7eb;margin-top:18px;padding-top:8px"><tr><td style="font:700 10px Arial;letter-spacing:1.5px;color:#6e8592">LUNA EXPORT SLAUGHTERHOUSE PLC</td><td style="text-align:right;font:11px Arial;color:#6e8592">' + per + "</td></tr></table>"; }
function mdSend_(w, d, to, own, ops, noFin) { var m = mdMail_(w, d, own, ops, noFin); return sendMail_(to, m.subject, m.html); }
// 26.0: the Daily Management Briefing, the one routine daily email (it replaces the old daily summary). Sections in the
// order management reads them: overview, species performance, inspection and food safety (ante mortem, post mortem,
// livers, vet observations), offal, the Production Manager's observations, critical observations, management attention.
// Only saved figures are shown; what is not entered is shown as missing, never estimated.
function opsMail_(d, map, get, H) {
  var e = H.e, n = H.n, td = H.td, th = H.th, tbl = H.tbl, bar = H.bar, navy = H.navy, grey = H.grey, line = H.line;
  var sub = function (t) { return '<div style="font:700 12px Arial;color:' + navy + ';margin:12px 0 4px">' + t + "</div>"; };
  var p1 = function (t) { return '<p style="font:13px/1.45 Arial;color:' + grey + ';margin:6px 0">' + t + "</p>"; };
  var pc = function (a, b) { return b ? (a / b * 100).toFixed(1) + "%" : "-"; };
  // inspection: per lot line (species and customer apart), from ante mortem to post mortem
  var rc = L.recon(d, d, get), am = get("am", d), pm = get("pm", d);
  // 34.0 (Tadele): ante mortem is collected as data only and is not reported; post mortem stays
  var rcP = rc.filter(function (x) { return x.sl || x.hasPm; });
  var hIns = rcP.length ? tbl(th(["Line", "Slaughtered", "PM passed", "PM condemned"]) + rcP.map(function (x) {
    return td([e(x.nm), x.sl === null ? "-" : n(x.sl), x.hasPm ? n(x.pmok) : "-", x.hasPm ? n(x.pmcc) + (x.pmpc ? " (+" + n(x.pmpc) + " part)" : "") : "-"]);
  }).join("")) : p1("No slaughter or post mortem entered for this day.");
  // livers: actual counts per species, the 7 days before for comparison (no standard)
  var lp = L.livPerf(d, d, get), lw = L.livPerf(L.addDays(d, -7), L.addDays(d, -1), get), lrows = L.LIVER_SP.filter(function (s) { return lp.sp[s[0]].n || lw.sp[s[0]].n; });
  var hLiv = lrows.length ? tbl(th(["Livers", "Inspected", "Approved", "of which trimmed", "Rejected", "Rejected %", "7 days before"]) + lrows.map(function (s) {
    var x = lp.sp[s[0]], b = lw.sp[s[0]], hi = x.n && x.rr >= 0.3;
    return td([H.dot(s[2]) + s[1], x.n ? n(x.n) : "-", x.n ? n(x.ok) : "-", x.n ? n(x.tr) : "-", x.n ? n(x.rj) : "-", x.n ? '<b style="color:' + (hi ? "#A4431F" : navy) + '">' + pc(x.rj, x.n) + "</b>" : "not entered", b.n ? pc(b.rj, b.n) : "-"]);
  }).join("")) : p1("No liver inspection entered for this day.");
  var lr = []; L.LIVER_SP.forEach(function (s) { lp.sp[s[0]].list.forEach(function (c) { lr.push(s[1] + ": " + c[0] + " " + c[1]); }); });
  var obs = [];
  (get("liv", d) || []).forEach(function (r) { if (r.ob) obs.push(["Livers, " + L.livName(r.lsp), r.ob]); });
  var rm = get("rm", d) || [];
  rm.forEach(function (r) { if (r.fm === "pm") obs.push([L.rmName(r.fm) + " remarks (" + r.by + ")", r.t]); });
  var hObs = obs.length ? tbl(obs.map(function (o) { return td([e(o[0]), e(o[1])]); }).join("")) : p1("No observations recorded.");
  // the Production Manager's remarks first, then the other remarks
  var pmr = L.rmOf(rm, "pmr"), oth = rm.filter(function (r) { return r.fm !== "pmr" && r.fm !== "am" && r.fm !== "pm"; });
  var hPm = (pmr ? '<p style="font:15px/1.45 Arial;margin:10px 0;padding:8px 10px;background:#f7f8fa;border-left:3px solid #0076A8">' + e(pmr.t).replace(/\n/g, "<br>") + '<br><span style="font:11px Arial;color:' + grey + '">' + e(pmr.by) + ", " + e(String(pmr.at).slice(11, 16)) + "</span></p>" : p1("The Production Manager did not add remarks for this day.")) +
    (oth.length ? sub("Other remarks") + tbl(oth.map(function (r) { return td([e(L.rmName(r.fm)) + '<div style="font:11px Arial;color:' + grey + '">' + e(r.by) + "</div>", e(r.t)]); }).join("")) : "");
  // critical observations: reconciliation differences, high liver rejection, forms not entered, the plan's alerts
  var crit = [];
  rc.forEach(function (x) { x.iss.forEach(function (i) { crit.push([i[0], x.nm + ": " + i[1]]); }); });
  L.livPerf(d, d, get).flags.forEach(function (f) { crit.push(["r", f.t]); });
  var us = users_().filter(function (u) { return u.active && !u.admin; });
  ["lv", "order", "prod", "pm", "stock", "offal", "pack"].forEach(function (k) {     // 34.0: ante mortem is data only
    if (k === "pm" && !get("sl", d)) return;
    var dd = k === "lv" ? L.addDays(d, 1) : d; if (map[k + "|" + dd] || (k === "lv" && map["lv|" + d])) return;
    var who = us.filter(function (u) { return u.k.indexOf(k) >= 0; }).map(function (u) { return u.nm; });
    crit.push(["a", L.KINDS[k] + " not entered" + (who.length ? " (" + who.join(", ") + ")" : "")]);
  });
  L.alerts(L.plan(d, get)).forEach(function (a) { crit.push([a[0] === "r" ? "r" : "a", a[1]]); });
  crit.sort(function (a, b) { return a[0] === b[0] ? 0 : a[0] === "r" ? -1 : 1; });
  var hCrit = crit.length ? '<table style="width:100%;margin-top:6px">' + crit.slice(0, 25).map(function (c) { return '<tr><td style="vertical-align:top;padding:4px 8px 4px 0;width:1%"><div style="width:9px;height:9px;border-radius:5px;margin-top:4px;background:' + H.lvc[c[0]] + '"></div></td><td style="font:13px/1.45 Arial;padding:3px 0">' + e(c[1]) + "</td></tr>"; }).join("") + "</table>" + (crit.length > 25 ? p1((crit.length - 25) + " more in the app.") : "") : p1("Nothing critical: every line reconciles and every form is in.");
  // management attention: open corrective actions, the late ones first
  var ca = actions_().filter(function (a) { return a.st !== "Closed"; }).map(function (a) { a.late = a.st !== "Resolved" && a.tg && a.tg < d; return a; })
    .sort(function (a, b) { return a.late !== b.late ? (a.late ? -1 : 1) : a.tg < b.tg ? -1 : 1; });
  var hCa = ca.length ? tbl(th(["Problem", "Responsible", "Corrective action", "Target", "Status"]) + ca.slice(0, 20).map(function (a) {
    return td([e(a.pb), e(a.rn), e(a.ac), (a.late ? '<b style="color:#A4431F">' : "") + e(a.tg) + (a.late ? " late</b>" : ""), e(a.st) + (a.rs ? '<div style="font:11px Arial;color:' + grey + '">' + e(a.rs) + "</div>" : "")]);
  }).join("")) : p1("No open corrective actions. Management records them in the app under Reports.");
  var nR = crit.filter(function (c) { return c[0] === "r"; }).length, nLate = ca.filter(function (a) { return a.late; }).length;
  var html = '<div style="max-width:660px;margin:0 auto;font-family:Arial;color:#1c2730">' +
    '<div style="height:5px;background:#E6332A;background:linear-gradient(90deg,#E6332A 25%,#F39200 25% 50%,#3DAA35 50% 75%,#0076A8 75%)"></div>' +
    '<table style="width:100%;margin:12px 0 4px"><tr><td><img src="https://tadele184.github.io/luna-ops/logo.png" alt="LUNA" height="34" style="height:34px"></td><td style="text-align:right;font:700 10px Arial;letter-spacing:1px;color:' + grey + '">DAILY MANAGEMENT BRIEFING<br>' + e(H.period.toUpperCase()) + "</td></tr></table>" +
    '<h2 style="margin:10px 0 2px;color:' + navy + '">Daily management briefing</h2><div style="font:13px Arial;color:' + grey + '">' + nR + " critical point" + (nR === 1 ? "" : "s") + ", " + ca.length + " open corrective action" + (ca.length === 1 ? "" : "s") + (nLate ? " (" + nLate + " late)" : "") + "</div>" +
    bar("1. Executive overview", e(H.period)) + '<p style="font:15px/1.45 Arial;margin:12px 0;padding-left:10px;border-left:3px solid #E6332A">' + e(H.B.head) + "</p>" + sub("Key findings") + H.findT +
    bar("2. Species performance", "planned against actual") + H.h1 + (H.srv ? sub("Service slaughter") + H.h2 : "") + sub("Output, dispatch and stock") + H.spT + H.bars + sub("Yield") + H.h3a +
    bar("3. Inspection and food safety", "actual results") + sub("Slaughter to post mortem, per line") + hIns + sub("Liver inspection, per species") + hLiv + (lr.length ? p1("Rejection reasons: " + e(lr.join("; ")) + ".") : "") + sub("Veterinary observations") + hObs +
    bar("4. Offal", "each item against its own standard") + (H.h3b || p1("No offal yield entered for this day.")) +
    bar("5. Production management observations", "") + hPm +
    bar("6. Critical observations", "") + hCrit +
    bar("7. Management attention", "corrective actions") + hCa +
    bar("8. Material management", "stores and consumables") + (function () { try { H.noMoney = !H.h4; return mmHtml_(mmReport_(d), H); } catch (err) { return p1("The material figures could not be read: " + e(String(err && err.message || err))); } })() +
    (H.h4 ? bar("Financials", H.h4net ? "service and own slaughter, ETB" : "at the saved prices, ETB") + H.h4 : "") +
    bar("Next plan", e(L.dLong(L.addDays(d, 1)))) + p1(e(L.nextPlanText(L.nextPlan(L.addDays(d, 1), get)))) +   // 35.2 (Tadele)
    mailFoot_(e(H.period)) + '</div>';
  return { subject: subj_("Daily management briefing · " + H.period), html: html, find: H.B.find };
}
function mails_(list) { return list.map(function (u) { return u.email; }); }
// Triggers: 18:00 every day (daily briefing of today) and 07:00 every day (weekly on Fridays, monthly on the 1st).
// 34.0 (Tadele): no daily report goes out until Production (Dr. Robel) has entered the day: the production with the
// heads slaughtered. Until then the daily emails wait ("dailyWait" in Settings), and the hourly job sends them as soon as
// the day is entered, up to 23:00; a day that is never entered sends nothing.
function prodDone_(d, map) { map = map || loadData_(); return !!(map["prod|" + d] || map["sl|" + d]); }
function mdEvening() {
  stdMasters_();     // 27.1: products added in the app (e.g. Goat Carcass); without them the reservation and production that use them read as not entered
  var c = mailCfg_(), t = today_(); if (!c.d) return;
  var A0 = dailyAtCfg_(); if (A0 && A0.d === t) return;     // 35.1: this day goes out at its set time
  // 36.6 (Tadele, Dec 21): no email without the day's data; the reports wait for Production (see dailyWaitTick_)
  if (!prodDone_(t)) { setSetting_("dailyWait", t); log_("Server", "Daily report waiting", "prod", t, "Production is not entered yet, so the daily report is not sent"); return; }
  mdEveningSend_(t);
}
function mdEveningSend_(t) {
  var to = mails_(mdRecipients_()), br = mails_(briefRecipients_());
  if (to.length) mdSend_("day", t, to);
  if (br.length) mdSend_("day", t, br, true, true);       // 26.0: the briefing people get the Daily Management Briefing (with the financials)
}
// called every hour: the daily reports that waited for Production go out once the day is entered (until 23:00)
// 35.1 (Tadele): a day's reports sent at a set time instead of as soon as Production is entered. Settings "dailyAt" =
// {"d": the day, "at": "yyyy-MM-dd HH:mm", "until": "yyyy-MM-dd HH:mm"}. From "at" the hourly job sends that day's
// reports (the Managing Director's own email and the management briefing) once Production is entered; at "until"
// with Production still not entered, nothing is sent.
function dailyAtCfg_() { try { var o = JSON.parse(settingsRaw_("dailyAt") || "{}") || {}; return /^\d{4}-\d{2}-\d{2}$/.test(String(o.d || "")) ? o : null; } catch (e) { return null; } }
function dailyAtTick_() {
  var A = dailyAtCfg_(); if (!A) return null;
  var nw = now_(); if (A.at && nw < String(A.at)) return A;
  // 36.6 (Tadele): at the set time the reports go out only once the day's Production is entered; at "until" without it, nothing goes
  if (!prodDone_(A.d)) { if (A.until && nw >= String(A.until)) { setSetting_("dailyAt", ""); log_("Server", "Daily report not sent", "prod", A.d, "Production was not entered by " + A.until); return null; } return A; }
  setSetting_("dailyAt", "");
  // 36.2 (Tadele): "only": "md" sends the Managing Director's own email alone; the management briefing stays unsent
  if (A.only === "md") { var to = mails_(mdRecipients_()); if (to.length) mdSend_("day", A.d, to); log_("Server", "MD briefing sent at the set time", "prod", A.d, String(A.at || "") + " · " + to.length + " recipient(s)"); return null; }
  if (mailCfg_().d) mdEveningSend_(A.d); dailyDigestSend_(A.d);
  log_("Server", "Daily report sent at the set time", "prod", A.d, String(A.at || ""));
  return null;
}
function dailyWaitTick_() {
  var A = dailyAtTick_();
  var t = today_(), w = settingsRaw_("dailyWait"); if (!w) return;
  if (A && A.d === w) return;     // 35.1: that day goes out at its set time
  if (w !== t || now_().slice(11, 13) >= "23") { setSetting_("dailyWait", ""); if (w !== t) log_("Server", "Daily report not sent", "prod", w, "Production was not entered that day"); return; }
  var map = loadData_(); if (!prodDone_(t, map)) return;
  setSetting_("dailyWait", "");
  if (mailCfg_().d) mdEveningSend_(t);
  dailyDigestSend_(t);
}
function mdMorning() {
  stdMasters_();     // 27.1: same as mdEvening
  var c = mailCfg_(), t = today_(), to = mails_(mdRecipients_()), br = mails_(briefRecipients_());
  if (c.w && new Date(t + "T00:00:00Z").getUTCDay() === 5) {   // 42.0: Fridays, for the week Friday to Thursday just ended
  if (to.length) mdSend_("week", t, to); if (br.length) mdSend_("week", t, br, true); }
  if (c.m && t.slice(8) === "01" && to.length) mdSend_("month", t, to);   // monthly: Managing Director only
}
function mdTriggers_() {
  var tr = ScriptApp.getProjectTriggers().map(function (x) { return x.getHandlerFunction(); });
  if (tr.indexOf("mdEvening") < 0) ScriptApp.newTrigger("mdEvening").timeBased().atHour(18).everyDays(1).inTimezone(TZ).create();
  if (tr.indexOf("mdMorning") < 0) ScriptApp.newTrigger("mdMorning").timeBased().atHour(7).everyDays(1).inTimezone(TZ).create();
}
// 26.0: the routine daily email at 18:00 is the Daily Management Briefing (it replaces the old "daily summary"). It goes
// to the managers who do not already get a daily briefing that evening (the Managing Director and the briefing people
// get theirs from mdEvening when the daily briefing is on), so nobody gets two daily emails. Without the financials.
function dailyDigest() {
  stdMasters_();
  var t = today_(), c = mailCfg_(), have = {};
  if (c.d) mdRecipients_().concat(briefRecipients_()).forEach(function (u) { have[u.email.toLowerCase()] = 1; });
  var to = users_().filter(function (u) { return u.active && u.email && u.mgr && !have[u.email.toLowerCase()]; }).map(function (u) { return u.email; });
  if (!to.length) return;
  if (settingsRaw_("opsSent") === t) return;                      // sent once a day only
  if (!prodDone_(t)) { setSetting_("dailyWait", t); return; }    // 36.6 (Tadele): waits for Production again, see dailyWaitTick_
  setSetting_("opsSent", t);
  mdSend_("day", t, to, true, true, true);
}
function dailyDigestSend_(t) {
  var c = mailCfg_(), have = {};
  if (c.d) mdRecipients_().concat(briefRecipients_()).forEach(function (u) { have[u.email.toLowerCase()] = 1; });
  var to = users_().filter(function (u) { return u.active && u.email && u.mgr && !have[u.email.toLowerCase()]; }).map(function (u) { return u.email; });
  if (!to.length || settingsRaw_("opsSent") === t) return;
  setSetting_("opsSent", t);
  mdSend_("day", t, to, true, true, true);
}

// ---------------------------------------------------------------- calls and notifications (Firebase Realtime Database)
// Each person has a secret channel key. The server drops a note in the person's inbox (inbox/<key>) for a new message or
// a call; the Luna app (and its background service on Android) listens to that inbox and rings or notifies. Voice goes
// straight between the phones (WebRTC); the database only carries the call set-up (calls/<id>).
function fbUrl_() { return settingsRaw_("firebase").replace(/\/+$/, ""); }
function fbFetch_(db, path, method, body) {
  try {
    var r = UrlFetchApp.fetch(db + "/" + path + ".json", { method: method, contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true });
    return r.getResponseCode();
  } catch (e) { return 0; }
}
// ---------------------------------------------------------------- v20: voice reminders (server side, every hour)
// Only the person responsible for a form that is still missing gets a reminder, at most every N hours, in working hours.
// The note goes to the person's Luna inbox; the Android app speaks it aloud (Text-to-Speech) and shows a notification.
var RNAME = { lv: "Livestock Availability", am: "Ante-mortem", order: "Order Management", prod: "Production", pack: "Packing Materials Usage", offal: "Offal Yield", stock: "Livestock Dispatch" };
function remindCfg_() {
  var c = {}; try { c = JSON.parse(settingsRaw_("remind") || "{}"); } catch (e) { c = {}; }
  return { on: !!c.on, from: /^\d\d:\d\d$/.test(c.from) ? c.from : "08:00", to: /^\d\d:\d\d$/.test(c.to) ? c.to : "18:00",
    every: Math.max(1, Math.min(8, Number(c.every) || 2)), esc: Math.max(0, Math.min(10, c.esc == null ? 3 : Number(c.esc))), sun: !!c.sun };
}
function remindText_(nm, ks) {
  var list = ["lv", "am", "order", "prod", "pack", "offal", "stock"].filter(function (k) { return ks.indexOf(k) >= 0; }).map(function (k) { return RNAME[k]; });
  var txt = list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0];
  return "Dear " + nm + ", please update the required data for " + txt + ". Thank you.";
}
function outstanding_(u, map, t) { return u.k.filter(function (k) { return !map[k + "|" + L.defaultDate(k, t)]; }); }
function remindLog_() {
  return sheet_("Reminders").getDataRange().getValues().slice(1).map(function (r) { return { at: at_(r[0]), u: String(r[1]), nm: String(r[2]), ks: String(r[3]), msg: String(r[4]), res: String(r[5]), kind: String(r[6]) }; });
}
function remindTick(force) {
  stdMasters_();
  try { mmTick_(); } catch (e) { log_("Server", "MM report not sent", "", "", String(e && e.message || e)); }
  try { supTick_(); } catch (e) { log_("Server", "Support escalation failed", "", "", String(e && e.message || e)); }
  try { dailyWaitTick_(); } catch (e) { log_("Server", "Daily report not sent", "", "", String(e && e.message || e)); }                                    // products, species and customers added in the app
  var cfg = remindCfg_(), t = today_(), hm = now_().slice(11), wd = new Date(t + "T00:00:00Z").getUTCDay();
  if (!force && (!cfg.on || hm < cfg.from || hm >= cfg.to || (wd === 0 && !cfg.sun))) return { skipped: true };
  var map = loadData_(), us = users_().filter(function (u) { return u.active; }), log = remindLog_().filter(function (r) { return r.at.slice(0, 10) === t; });
  var db = fbUrl_(), sh = sheet_("Reminders"), out = [], mgrs = us.filter(function (u) { return u.mgr; });
  var send = function (u, text) { if (!db) return "failed: calls and notifications are off (Admin)"; var c = fbFetch_(db, "inbox/" + pushKey_(u.u), "post", { t: "remind", text: text, at: Date.now(), pri: text.indexOf("Reminder: ") === 0 ? "high" : "normal" }); return c === 200 ? "sent" : "failed (code " + c + ")"; };
  us.filter(function (u) { return !u.admin && u.k.length; }).forEach(function (u) {
    var ks = outstanding_(u, map, t); if (!ks.length) return;
    var mine = log.filter(function (r) { return r.u === u.u && r.kind === "reminder"; }), last = mine.length ? mine[mine.length - 1].at : "";
    if (!force && last) { var mins = (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))) - (Number(last.slice(11, 13)) * 60 + Number(last.slice(14, 16))); if (mins < cfg.every * 60 - 10) return; }
    var text = remindText_(u.nm, ks), res = send(u, text);
    sh.appendRow([now_(), u.u, u.nm, ks.map(function (k) { return RNAME[k]; }).join(", "), text, res, "reminder"]);
    out.push([u.nm, res]);
    if (cfg.esc && mine.length + 1 >= cfg.esc && !log.some(function (r) { return r.u === u.u && r.kind === "escalation"; })) {
      var et = "Reminder: " + u.nm + " has not updated " + ks.map(function (k) { return RNAME[k]; }).join(", ") + " after " + (mine.length + 1) + " reminders today.";
      var er = mgrs.filter(function (m) { return m.u !== u.u; }).map(function (m) { return m.nm + ": " + send(m, et); }).join("; ") || "no manager";
      sh.appendRow([now_(), u.u, u.nm, ks.map(function (k) { return RNAME[k]; }).join(", "), et, er, "escalation"]);
    }
  });
  return { sent: out };
}
// the compliance dashboard in Admin: one row per responsible person
function compliance_(map) {
  var t = today_(), log = remindLog_(), us = users_().filter(function (u) { return u.active && !u.admin && u.k.length; });
  return us.map(function (u) {
    var last = "", done = 0, due = 0;
    Object.keys(map).forEach(function (key) { var p = key.split("|"); if (u.k.indexOf(p[0]) >= 0 && map[key].at && String(map[key].at) > last) last = String(map[key].at); });
    for (var i = 0; i < 7; i++) { var d = L.addDays(t, -i); u.k.forEach(function (k) { due++; if (map[k + "|" + d]) done++; }); }
    var mine = log.filter(function (r) { return r.u === u.u && r.kind === "reminder"; }), today = mine.filter(function (r) { return r.at.slice(0, 10) === t; });
    return { nm: u.nm, ks: u.k.map(function (k) { return RNAME[k]; }), out: outstanding_(u, map, t).map(function (k) { return RNAME[k]; }), last: at_(last),
      lr: mine.length ? mine[mine.length - 1].at : "", n: today.length, fail: today.filter(function (r) { return r.res !== "sent"; }).length, rate: due ? Math.round(done / due * 100) : null };
  });
}
function pushKey_(u) {
  var sh = sheet_("Push"), v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === u && String(v[i][1]).length >= 32) return String(v[i][1]);
  var key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  sh.appendRow([u, key]);
  return key;
}
function pushCtx_(user) {
  var db = fbUrl_();
  if (!db) return null;
  var ice = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }].concat(relayIce_());
  return { db: db, key: pushKey_(user.u), ice: ice, relay: ice.length > 1 };
}
// The call relay (TURN): when the two phones cannot reach each other directly (mobile data, company Wi-Fi), the
// voice goes through the relay. The admin pastes the credentials link from Metered (Open Relay, free 20 GB a month),
// or the iceServers list itself. The answer is kept for 6 hours.
function relayIce_(fresh) {
  var src = settingsRaw_("turn");
  if (!src) return [];
  var cache = CacheService.getScriptCache(), c = fresh ? null : cache.get("turnIce");
  if (c) { try { return JSON.parse(c); } catch (e) { /* fetch again */ } }
  var list = [];
  try {
    if (/^https:\/\//.test(src)) { var r = UrlFetchApp.fetch(src, { muteHttpExceptions: true }); if (r.getResponseCode() === 200) list = JSON.parse(r.getContentText()); }
    else list = JSON.parse(src);
  } catch (e) { list = []; }
  if (list && !Array.isArray(list)) list = list.iceServers || [];
  list = (list || []).filter(function (x) { return x && x.urls; }).map(function (x) {
    var urls = [].concat(x.urls).filter(function (u) { return /^(turns?|stun):/.test(u) && !/:53(\?|$)/.test(u); });
    var o = { urls: urls }; if (x.username) o.username = x.username; if (x.credential) o.credential = x.credential;
    return o;
  }).filter(function (x) { return x.urls.length; });
  if (list.length) cache.put("turnIce", JSON.stringify(list), 21600);
  return list;
}
// who receives something sent "to": everyone, management, or one person (never the sender)
function recipients_(to, user) {
  return users_().filter(function (u) { return u.active && u.u !== user.u && (to === "all" || u.u === to || (to === "managers" && u.mgr)); });
}
function notify_(list, note) {
  var db = fbUrl_();
  if (!db || !list.length) return;
  note.at = Date.now();
  var reqs = list.map(function (u) { return { url: db + "/inbox/" + pushKey_(u.u) + ".json", method: "post", contentType: "application/json", payload: JSON.stringify(note), muteHttpExceptions: true }; });
  try { UrlFetchApp.fetchAll(reqs); } catch (e) { /* the message is saved; only the alert is lost */ }
}
function call_(q, user) {
  var db = fbUrl_();
  if (!db) return { ok: false, error: "Calls are not switched on yet. Admin: open Admin > Calls and notifications." };
  var sh = sheet_("Messages");
  if (q.a === "callStart") {
    var to = String(q.to || "all"), list = recipients_(to, user);
    if (!list.length) return { ok: false, error: "Nobody to call." };
    var id = "c" + Date.now() + Math.floor(Math.random() * 1e6), names = {};
    users_().forEach(function (u) { names[u.u] = u.nm; });
    var toNm = to === "all" ? "Everyone" : to === "managers" ? "Management" : names[to] || to;
    var info = { from: user.u, fromNm: user.nm, to: to, toNm: toNm, at: Date.now(), members: [user.u].concat(list.map(function (u) { return u.u; })), state: "ringing" };
    if (fbFetch_(db, "calls/" + id + "/info", "put", info) !== 200) return { ok: false, error: "Could not reach Firebase. Check the internet and try again." };
    notify_(list, { t: "call", id: id, from: user.u, fromNm: user.nm, to: to, toNm: toNm });
    sh.appendRow([id, now_(), user.u, to, "call", "Voice call", "", "", "call", "", "", "", 0]);
    log_(user.nm, "Called", "", "", toNm);
    return { ok: true, id: id, toNm: toNm, info: info, ice: pushCtx_(user).ice };
  }
  if (q.a === "callEnd") {          // the caller reports how it ended: answered (with the length) or not answered
    var m = messages_().filter(function (x) { return x.id === q.id && x.kind === "call"; })[0];
    if (!m || m.from !== user.u) return { ok: true };
    var sec = Math.max(0, Math.min(36000, Math.round(Number(q.sec) || 0)));
    sh.getRange(m.row, 6).setValue(q.answered ? "Voice call" : "Missed call");
    sh.getRange(m.row, 13).setValue(sec);
    if (!q.answered) notify_(recipients_(m.to, user), { t: "missed", id: m.id, from: user.u, fromNm: user.nm });
    return { ok: true };
  }
  return { ok: false, error: "Unknown request." };
}
