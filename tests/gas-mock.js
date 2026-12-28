// Minimal in-memory Google Apps Script mock, so the automatic tests can run Code.gs in Node (no Google account needed).
const vm = require("vm"), fs = require("fs");
function colNum(s) { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
function parseA1(a) { const m = a.match(/^([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/); return [m[2] ? +m[2] : 1, colNum(m[1]), m[4] ? +m[4] : (m[3] ? 1000 : (m[2] ? +m[2] : 1000)), m[3] ? colNum(m[3]) : colNum(m[1])]; }
class Range {
  constructor(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) { const v = (this.sh.data[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? "" : v); } out.push(row); } return out; }
  setValues(v) { for (let i = 0; i < v.length; i++) for (let j = 0; j < v[i].length; j++) this.sh.set(this.r + i, this.c + j, v[i][j]); return this; }
  setValue(v) { this.sh.set(this.r, this.c, v); return this; }
  clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) { const row = this.sh.data[this.r - 1 + i]; if (row) row[this.c - 1 + j] = ""; } this.sh.trim(); return this; }
  clearContents() { return this.clearContent(); }
}
["setFontWeight", "setBackground", "setFontColor", "setNumberFormat", "setDataValidation", "setFontSize", "setHorizontalAlignment", "setWrap", "setBorder", "setNote"].forEach(m => Range.prototype[m] = function () { return this; });
class Sheet {
  constructor(name) { this.name = name; this.data = []; }
  set(r, c, v) { while (this.data.length < r) this.data.push([]); const row = this.data[r - 1]; while (row.length < c) row.push(""); row[c - 1] = v; }
  trim() { while (this.data.length && this.data[this.data.length - 1].every(x => x === "" || x === undefined)) this.data.pop(); }
  getLastRow() { this.trim(); return this.data.length; }
  getLastColumn() { return Math.max(0, ...this.data.map(r => r.length)); }
  getMaxRows() { return 1000; }
  getName() { return this.name; }
  setName(n) { const m = Sheet.all; if (m) { delete m[this.name]; m[n] = this; } this.name = n; return this; }
  getRange(a, b, c, d) { if (typeof a === "string") { const p = parseA1(a); return new Range(this, p[0], p[1], p[2] - p[0] + 1, p[3] - p[1] + 1); } return new Range(this, a, b, c || 1, d || 1); }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(v) { this.data.push(v.slice()); return this; }
  deleteRow(i) { this.data.splice(i - 1, 1); }
  clearContents() { this.data = []; return this; }
  clear() { this.data = []; return this; }
}
["setFrozenRows", "setColumnWidths", "setColumnWidth", "autoResizeColumns", "setTabColor", "hideSheet", "protect", "setConditionalFormatRules"].forEach(m => Sheet.prototype[m] = function () { return this; });
function makeEnv(file, state) {
  const sheets = state.sheets;
  Sheet.all = sheets;
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)), getSheets: () => Object.values(sheets), deleteSheet: s => { delete sheets[s.name]; }, setActiveSheet() {}, getId: () => "ss1" };
  const fmt = (d, tz, f) => { const z = new Date(d.getTime() + 3 * 3600e3), p = n => String(n).padStart(2, "0");
    return f.replace("yyyy", z.getUTCFullYear()).replace("MM", p(z.getUTCMonth() + 1)).replace("dd", p(z.getUTCDate())).replace("HH", p(z.getUTCHours())).replace("mm", p(z.getUTCMinutes())); };
  const cache = state.cache = state.cache || {};                     // the script cache and properties last between requests, as on Google
  const props = state.props = state.props || (process.env.RC_FORCE ? { rcon: "1" } : {});   // RC_FORCE=1: run every test with the ready copy on
  const gz = require("zlib");
  const blob = (bytes, type) => ({ bytes: Buffer.from(bytes), type, getBytes() { return [...this.bytes]; }, getDataAsString() { return this.bytes.toString("utf8"); }, setName() { return this; }, getContentType() { return this.type; } });
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {}, newDataValidation: () => ({ requireValueInList() { return this; }, build() { return {}; } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { if (String(v).length > 100000) throw new Error("Argument too large"); cache[k] = String(v); }, remove: k => { delete cache[k]; },
      getAll: ks => { const o = {}; ks.forEach(k => { if (k in cache) o[k] = cache[k]; }); return o; }, putAll: o => { Object.keys(o).forEach(k => { if (String(o[k]).length > 100000) throw new Error("Argument too large"); cache[k] = String(o[k]); }); } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); return this; }, getProperties: () => Object.assign({}, props), deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
    Utilities: { formatDate: (d, tz, f) => fmt(state.now ? new Date(state.now) : d, tz, f), getUuid: () => (Math.random().toString(36).slice(2) + "0000000000000000").slice(0, 16), base64Encode: s => Buffer.from(s).toString("base64"), base64Decode: s => [...Buffer.from(s, "base64")],
      newBlob: (d, type) => blob(typeof d === "string" ? Buffer.from(d, "utf8") : Buffer.from(d || []), type), gzip: b => blob(gz.gzipSync(b.bytes), "application/x-gzip"), ungzip: b => blob(gz.gunzipSync(b.bytes), "application/octet-stream") },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    ScriptApp: { getScriptId: () => "SCRIPT1", getOAuthToken: () => "tok", getProjectTriggers: () => (state.triggers || []).map(h => ({ getHandlerFunction: () => h })), newTrigger: (h) => ({ timeBased() { return this; }, atHour() { return this; }, everyDays() { return this; }, everyHours() { return this; }, inTimezone() { return this; }, create() { (state.triggers = state.triggers || []).push(h); } }) },
    DriveApp: { createFolder: () => ({ getId: () => "f1" }), getFolderById: () => ({}), getFileById: () => ({}) },
    UrlFetchApp: { fetch: (u, o) => state.fetch ? state.fetch(u, o || {}) : /apk\.json/.test(u) ? ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ code: 29440000, name: "21.40", size: 120000, sha256: "ab", built: "2026-12-11T13:00Z" }) }) : ({ getResponseCode: () => 500, getContentText: () => "" }), fetchAll: () => [] },
    MailApp: { sendEmail(o) { (state.mail = state.mail || []).push(o); } }, Logger: { log() {} }, console
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: "Code.gs" });
  // 41.2: with global.RC_WATCH (the tests), every request is checked: if it changed one of the seven sheets of the
  // ready copy, it must have marked the copy old (a new "rcgen"), or the next open could show old numbers.
  if (global.RC_WATCH && ctx.doPost && ctx.RC_SHEETS_) {
    const orig = ctx.doPost, look = () => JSON.stringify(ctx.RC_SHEETS_.map(n => sheets[n] ? sheets[n].data : null));
    ctx.doPost = function (e) {
      let a = "?"; try { a = JSON.parse(e.postData.contents).a; } catch (x) {}
      const on = props.rcon === "1", before = look(), g0 = props.rcgen, out = orig.call(this, e);
      if (on && props.rcon === "1" && look() !== before && props.rcgen === g0) {
        const b = JSON.parse(before), now = JSON.parse(look()), which = ctx.RC_SHEETS_.filter((n, i) => JSON.stringify(b[i]) !== JSON.stringify(now[i]));
        global.RC_WATCH.push(a + ":" + which.join("+") + (process.env.RC_WHY ? " " + which.map(n => JSON.stringify(b[ctx.RC_SHEETS_.indexOf(n)]).slice(0, 80) + " -> " + JSON.stringify(now[ctx.RC_SHEETS_.indexOf(n)]).slice(0, 160)).join(" ") : ""));
      }
      return out;
    };
  }
  return ctx;
}
module.exports = { makeEnv, Sheet };
