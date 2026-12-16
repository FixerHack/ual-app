// Мінімальна імітація Apps Script для перевірки Code.gs
const fs = require("fs"), vm = require("vm");
let idc = 0;
const chain = new Proxy({}, { get: () => () => chain });
class Sheet {
  constructor(ss, name) { this.ss = ss; this.name = name; this.cells = []; this.dv = {}; this.width = {}; }
  getName() { return this.name; } getParent() { return this.ss; } setName(n) { this.name = n; return this; }
  getLastRow() { let l = 0; this.cells.forEach((r, i) => { if (r && r.some((v) => v !== "" && v !== undefined && v !== null)) l = i + 1; }); return l; }
  getLastColumn() { let l = 0; this.cells.forEach((r) => r && r.forEach((v, j) => { if (v !== "" && v !== undefined) l = Math.max(l, j + 1); })); return l; }
  _get(r, c) { return (this.cells[r - 1] || [])[c - 1] ?? ""; }
  _set(r, c, v) { (this.cells[r - 1] = this.cells[r - 1] || [])[c - 1] = v; }
  getRange(a, b, nr = 1, nc = 1) {
    if (typeof a === "string") { const m = a.match(/^([A-Z])(\d*):?([A-Z])?/); const c = m[1].charCodeAt(0) - 64; return new Range(this, Number(m[2]) || 2, c, 1000, 1); }
    return new Range(this, a, b, nr, nc);
  }
  appendRow(row) { const r = this.getLastRow() + 1; row.forEach((v, j) => this._set(r, j + 1, v)); return this; }
  deleteRows(r, n) { this.cells.splice(r - 1, n); }
  deleteRow(r) { this.cells.splice(r - 1, 1); }
  getMaxRows() { return Math.max(1000, this.cells.length); } setRowHeight(r, h) { (this.rh = this.rh || {})[r] = h; return this; } setHiddenGridlines() { return this; }
  hideSheet() { this.hidden = true; return this; } isSheetHidden() { return !!this.hidden; }
  getFilter() { return this.filter || null; } getProtections() { return this.prot || []; }
  setFrozenRows() { return this; } setFrozenColumns() { return this; } setColumnWidth(c, w) { this.width[c] = w; return this; } setColumnWidths() { return this; }
  getColumnWidth(c) { return this.width[c] || 100; } hideColumns() { return this; } setConditionalFormatRules(r) { this.cf = r; return this; } getConditionalFormatRules() { return this.cf || []; }
  clearContents() { this.cells = []; return this; } setTabColor() { return this; } getIndex() { return this.ss.sheets.indexOf(this) + 1; }
  copyTo(ss) { const s = ss.insertSheet("Копія " + this.name); s.cells = this.cells.map((r) => (r ? r.slice() : r)); s.dv = { ...this.dv }; return s; }
}
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(this.sh._get(this.r + i, this.c + j)); out.push(row); } return out; }
  getValue() { return this.sh._get(this.r, this.c); }
  setValues(v) { v.forEach((row, i) => row.forEach((x, j) => this.sh._set(this.r + i, this.c + j, x))); return this; }
  setValue(v) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) { this.sh._set(this.r + i, this.c + j, v); if (this.sh.rich) delete this.sh.rich[(this.r + i) + ':' + (this.c + j)]; } return this; }
  clearContent() { return this.setValue(""); } removeCheckboxes() { for (let i = 0; i < this.nr; i++) delete this.sh.dv[(this.r + i) + ":" + this.c]; return this; }
  insertCheckboxes() { for (let i = 0; i < this.nr; i++) { this.sh.dv[(this.r + i) + ":" + this.c] = "cb"; if (this.sh._get(this.r + i, this.c) === "") this.sh._set(this.r + i, this.c, false); } return this; }
  getDataValidation() { return this.sh.dv[this.r + ":" + this.c] || null; }
  setDataValidation(v) { for (let i = 0; i < Math.min(this.nr, 50); i++) this.sh.dv[(this.r + i) + ":" + this.c] = v; return this; }
  getRow() { return this.r; } getColumn() { return this.c; } getLastRow() { return this.r + this.nr - 1; } getLastColumn() { return this.c + this.nc - 1; }
  getSheet() { return this.sh; } getRichTextValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push((this.sh.rich || {})[(this.r + i) + ':' + (this.c + j)] || null); out.push(row); } return out; } getRichTextValue() { const k = this.r + ':' + this.c; return (this.sh.rich || {})[k] || null; } setRichTextValue(v) { (this.sh.rich = this.sh.rich || {})[this.r + ':' + this.c] = v; this.sh._set(this.r, this.c, v.getText()); return this; } protect() { const sh = this.sh, p = { d: "", w: false, setDescription(x) { p.d = x; return p; }, getDescription() { return p.d; }, setWarningOnly(x) { p.w = x; return p; } }; (sh.prot = sh.prot || []).push(p); return p; } getDisplayValue() { return String(this.getValue()); } setFormula(f) { return this.setValue(f); } createFilter() { const sh = this.sh, crit = {}; sh.filter = { crit, sets: 0, getColumnFilterCriteria: (c) => crit[c] || null, setColumnFilterCriteria: (c, v) => { crit[c] = v; sh.filter.sets++; return sh.filter; } }; return sh.filter; } clearNote() { this.sh.notes = {}; return this; } setNotes(v) { this.sh.notes = this.sh.notes || {}; v.forEach((row, i) => row.forEach((x, j) => { if (x) this.sh.notes[(this.r + i) + ":" + (this.c + j)] = x; })); return this; } getNumRows() { return this.nr; } getNumColumns() { return this.nc; }
  setDataValidations(v) { v.forEach((row, i) => row.forEach((x, j) => { const k = (this.r + i) + ":" + (this.c + j); if (x) this.sh.dv[k] = x; else delete this.sh.dv[k]; })); return this; }
  clearDataValidations() { for (const k of Object.keys(this.sh.dv)) { const [r, c] = k.split(":").map(Number); if (r >= this.r && r < this.r + this.nr && c >= this.c && c < this.c + this.nc) delete this.sh.dv[k]; } return this; }
  setBackgrounds(v) { this.sh.bg = v; return this; } setFontColors() { return this; } setFontWeights() { return this; } setBorder() { return this; } clear() { return this.setValue(""); }
  setFontWeight() { return this; } setNumberFormat() { return this; } setWrap() { return this; } setVerticalAlignment() { return this; } setHorizontalAlignment() { return this; }
}
class SS {
  constructor(name) { this.id = "ss" + (++idc); this.name = name; this.sheets = [new Sheet(this, "Аркуш1")]; SS.all[this.id] = this; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n, i) { const s = new Sheet(this, n); i === 0 ? this.sheets.unshift(s) : this.sheets.push(s); return s; }
  getSheets() { return this.sheets; } deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
  getId() { return this.id; } getUrl() { return "https://docs.google.com/spreadsheets/d/" + this.id + "/edit"; }
}
SS.all = {};
const props = {}, triggers = [], logs = [], cacheStore = {};
const builder = () => new Proxy({}, { get: (t, k) => (k === "build" ? () => "DV" : () => builder()) });
const ctx = {
  SpreadsheetApp: { getActive: () => ctx.__lib, create: (n) => new SS(n), openById: (id) => { if (!SS.all[id]) throw new Error("nope"); return SS.all[id]; },
    newDataValidation: builder, newRichTextValue: () => { const o = { links: [], setText(t) { o.text = t; return o; }, setLinkUrl(a, b, u) { o.links.push([a, b, u]); return o; }, build() { return { getText: () => o.text, links: o.links, getRuns: () => { const runs = []; let pos = 0; o.links.sort((x, y) => x[0] - y[0]).forEach(([a, b, u]) => { if (a > pos) runs.push({ getText: () => o.text.slice(pos, a), getLinkUrl: () => null }); runs.push({ getText: () => o.text.slice(a, b), getLinkUrl: () => u }); pos = b; }); if (pos < o.text.length) runs.push({ getText: () => o.text.slice(pos), getLinkUrl: () => null }); return runs; } }; } }; return o; }, ProtectionType: { RANGE: 1 }, flush() {}, newFilterCriteria: () => { const mk = (d) => ({ type: "after", d, copy: () => ({ build: () => mk(d) }) }); const o = { whenDateAfter: (d) => { o.d = d; return o; }, whenFormulaSatisfied: (f) => { o.d = f; return o; }, build: () => mk(o.d) }; return o; }, BorderStyle: { SOLID: 1 }, newConditionalFormatRule: builder },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
  Utilities: { base64Decode: (d) => Array.from(Buffer.from(d, 'base64')), newBlob: (bytes, mime, name) => ({ bytes, mime, name }), getUuid: () => require("crypto").randomUUID(), formatDate: (d, tz, f) => { const x = new Date(d); const p = (n) => String(n).padStart(2, "0"); return f === "yyyy-MM-dd" ? `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` : x.toISOString(); } },
  DriveApp: (() => { const folders = {}; let n = 0; const mk = (name) => { const id = "fold" + (++n); const f = { id, name, files: [], viewers: [], getViewers() { return f.viewers.map((e) => ({ getEmail: () => e })); }, getEditors: () => [], addViewers(l) { f.viewers.push(...l); return f; }, removeViewer(e) { f.viewers = f.viewers.filter((x) => x !== e); return f; }, getId: () => id, createFile(b) { const fid = "F".repeat(20) + String(++n).padStart(8, "0"); const file = { fid, name: b.name, size: b.bytes.length, created: new Date(), trashed: false, getId: () => fid, getDateCreated: () => file.created, setTrashed(x) { file.trashed = x; return file; }, setName(x) { file.name = x; return file; }, getUrl: () => "https://drive.google.com/file/d/" + fid + "/view" }; f.files.push(file); return file; },
      getFiles() { let i = 0; const l = f.files.filter((x) => !x.trashed); return { hasNext: () => i < l.length, next: () => l[i++] }; } }; folders[id] = f; return f; };
    return { createFolder: mk, getFileById: () => ({ setTrashed() {}, getOwner: () => ({ getEmail: () => 'owner@x' }), getEditors: () => [{ getEmail: () => 'mentor@x' }], getViewers: () => [] }), getFolderById: (id) => { if (!folders[id]) throw new Error("no"); return folders[id]; }, _folders: folders }; })(),
  Session: { getScriptTimeZone: () => "Europe/Kyiv" },
  Logger: { log: (m) => logs.push(m) },
  ScriptApp: { getProjectTriggers: () => triggers.map((t) => ({ getHandlerFunction: () => t.fn, getTriggerSourceId: () => t.id, _t: t })), deleteTrigger: (x) => { const i = triggers.indexOf(x._t); if (i >= 0) triggers.splice(i, 1); },
    newTrigger: (fn) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => triggers.push({ fn, id: null }) }), everyHours: () => ({ create: () => triggers.push({ fn, id: null }) }), everyDays: () => ({ atHour: () => ({ nearMinute: () => ({ create: () => triggers.push({ fn, id: null }) }) }) }) }), forSpreadsheet: (id) => ({ onEdit: () => ({ create: () => triggers.push({ fn, id }) }), onChange: () => ({ create: () => triggers.push({ fn, id }) }) }) }) },
  CacheService: { getScriptCache: () => ({ get: (k) => (cacheStore.hasOwnProperty(k) ? cacheStore[k] : null), put: (k, v) => { cacheStore[k] = v; }, removeAll: (ks) => ks.forEach((k) => delete cacheStore[k]) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
  ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 1 } },
  console,
};
module.exports = { ctx, SS, props, triggers, logs, cacheStore, load(code) { const c = Object.assign({}, ctx); vm.createContext(c); vm.runInContext(code, c); return c; } };
