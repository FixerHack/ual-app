// УАЛ App — ТЕСТ. Запис F4 і книжок.
//   • F4 — в ОКРЕМУ таблицю «УАЛ App · F4 (тест)»: аркуші «Заявки», «Причини», «Заборонені дні». Доступ до неї дають тим,
//     хто працює з F4, не відкриваючи таблицю застосунку (люди, паролі, пристрої). Посилання — в «Налаштуваннях» (SET_F4_BOOK),
//     setup() створює таблицю сам. Рішення про заявку — у колонці «Рішення» аркуша «Заявки».
//   • книжки — аркуш «Бібліотека» таблиці застосунку (хто що взяв / повернув).
// Правила F4 — ті самі, що на сайті: дата наперед, не на заборонені дні, проміжок між F4, бан, режим тестування.

const TW_F4 = "Заявки", TW_LOG = "Бібліотека";
const TW_F4_OLD = "F4 · заявки (тест)", TW_LOG_OLD = "Книжки · журнал (тест)";   // старі назви — перейменовуються
const TW_REASONS = "Причини", TW_CLOSED = "Заборонені дні";
const TW_F4_HEAD = ["ID", "Подано", "Студент", "Дата", "Причина", "Рішення", "Коментар", "Звіт за день", "Звіт подано"];
const TW_LOG_HEAD = ["Дата", "ID книжки", "Назва", "Студент", "Дія", "Пристрій", "Примітка"];
const TW_PREFIX = "t-";                                // ID тестових заявок — щоб не сплутати з робочими
const TW_CANCEL_HOUR = 22;
const SET_F4_BOOK = "Таблиця F4 застосунку (окрема, тестові заявки)";

// Окрема таблиця F4: за посиланням / ID з «Налаштувань»
function twF4Book_() {
  if (memo_.twF4Book !== undefined) return memo_.twF4Book;
  const v = str_(settings_()[SET_F4_BOOK]), m = v.match(/\/d\/([a-zA-Z0-9_-]+)/), id = m ? m[1] : /^[a-zA-Z0-9_-]+$/.test(v) ? v : "";
  let b = null;
  try { b = id ? SpreadsheetApp.openById(id) : null; } catch (e) { b = null; }
  return (memo_.twF4Book = b);
}
const twF4Sheet_ = () => { const b = twF4Book_(); return b ? b.getSheetByName(TW_F4) : null; };
// Правка в таблиці F4 (рішення менторів) — застосунок оновить дані за хвилину
function onF4Edit() { delete memo_.twF4; delete memo_.lvF4; edgeDirty_(); }

function setupRecords_() {
  const ss = ss_();
  if (!settings_().hasOwnProperty(SET_F4_BOOK)) setSetting_(SET_F4_BOOK, "");
  delete memo_.twF4Book;
  let book = twF4Book_();
  if (!book) {
    book = SpreadsheetApp.create("УАЛ App · F4 (тест)");
    setSetting_(SET_F4_BOOK, book.getUrl());
    memo_.twF4Book = book;
  }
  const oldF = book.getSheetByName(TW_F4_OLD);
  if (oldF && !book.getSheetByName(TW_F4)) oldF.setName(TW_F4);
  let f = book.getSheetByName(TW_F4);
  if (!f) {
    f = book.insertSheet(TW_F4);
    f.getRange(1, 1, 1, TW_F4_HEAD.length).setValues([TW_F4_HEAD]).setFontWeight("bold");
    f.setFrozenRows(1);
    f.getRange("B2:B").setNumberFormat("dd.MM.yyyy HH:mm");
    f.getRange("D2:D").setNumberFormat("dd.MM.yyyy (ddd)");
    f.getRange("I2:I").setNumberFormat("dd.MM.yyyy HH:mm");
    f.getRange(2, 6, 999, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList([LV_F4.wait, LV_F4.yes, LV_F4.no, LV_F4.cancel], true).setAllowInvalid(false).build());
    f.hideColumns(1);
    f.setColumnWidth(3, 200); f.setColumnWidth(5, 280); f.setColumnWidth(7, 220); f.setColumnWidth(8, 320);
    f.getRange(1, TW_F4_HEAD.length + 2).setValue("Заявки F4 із застосунку. Ця таблиця — лише для F4: доступ до неї не відкриває таблицю застосунку.\n"
      + "Рішення — у колонці «Рішення»: застосунок побачить його за хвилину.").setWrap(true);
    f.setColumnWidth(TW_F4_HEAD.length + 2, 360);
    ["Аркуш1", "Sheet1"].forEach((n) => { const x = book.getSheetByName(n); if (x && x.getLastRow() === 0) book.deleteSheet(x); });
  }
  [[TW_REASONS, ["Причина"], 260], [TW_CLOSED, ["З", "По", "Причина"], 160]].forEach(([n, head, w]) => {
    if (book.getSheetByName(n)) return;
    const x = book.insertSheet(n);
    x.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
    x.setFrozenRows(1);
    head.forEach((h, j) => x.setColumnWidth(j + 1, j === head.length - 1 ? 300 : w));
    if (n === TW_CLOSED) x.getRange("A2:B").setNumberFormat("dd.MM.yyyy (ddd)");
  });
  // заявки, що раніше лежали в таблиці застосунку, — переносимо в окрему таблицю F4
  const old = ss.getSheetByName(TW_F4_OLD) || ss.getSheetByName(TW_F4);
  if (old) {
    if (old.getLastRow() > 1) {
      const rows = old.getRange(2, 1, old.getLastRow() - 1, TW_F4_HEAD.length).getValues();
      f.getRange(f.getLastRow() + 1, 1, rows.length, TW_F4_HEAD.length).setValues(rows);
    }
    ss.deleteSheet(old);
  }
  const have = ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "onF4Edit");
  if (!have.some((t) => t.getTriggerSourceId() === book.getId())) {
    have.forEach((t) => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger("onF4Edit").forSpreadsheet(book.getId()).onEdit().create();
  }
  const oldL = ss.getSheetByName(TW_LOG_OLD);
  if (oldL && !ss.getSheetByName(TW_LOG)) oldL.setName(TW_LOG);
  let l = ss.getSheetByName(TW_LOG);
  if (!l) {
    l = ss.insertSheet(TW_LOG);
    l.getRange(1, 1, 1, TW_LOG_HEAD.length).setValues([TW_LOG_HEAD]).setFontWeight("bold");
    l.setFrozenRows(1);
    l.getRange("A2:A").setNumberFormat("dd.MM.yyyy HH:mm");
    l.setColumnWidth(3, 260); l.setColumnWidth(4, 200);
    l.getRange(1, TW_LOG_HEAD.length + 2).setValue("Хто взяв і повернув книжки (пише застосунок). Каталог книжок — на сайті.").setWrap(true);
    l.setColumnWidth(TW_LOG_HEAD.length + 2, 360);
  }
}

// --- читання тестових аркушів (без кешу: вони малі, а свіжість після запису важлива)
function twF4Rows_() {
  if (memo_.twF4) return memo_.twF4;
  const sh = twF4Sheet_(), st = [LV_F4.yes, LV_F4.no, LV_F4.cancel];
  const raw = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, TW_F4_HEAD.length).getValues() : [];
  return (memo_.twF4 = raw.map((r, i) => ({
    row: i + 2, id: str_(r[0]), name: str_(r[2]), date: r[3], reason: str_(r[4]),
    status: st.indexOf(str_(r[5])) >= 0 ? str_(r[5]) : LV_F4.wait, comment: str_(r[6]), report: str_(r[7]), reportAt: r[8], test: true,
  })).filter((r) => r.name && r.date instanceof Date && r.id.indexOf(TW_PREFIX) === 0));
}
function twLog_() {
  const sh = sheet_(TW_LOG);
  return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues() : [];
}
const twChanged_ = () => { delete memo_.twF4; delete memo_.lvF4; edgeDirty_(); };

// До коли можна скасувати (лише тестові): на розгляді — до кінця дня F4; дозволену — до 22:00 напередодні
function twCancelUntil_(r) {
  if (!r.test || (r.status !== LV_F4.wait && r.status !== LV_F4.yes)) return null;
  const d = r.date, until = r.status === LV_F4.yes
    ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, TW_CANCEL_HOUR, 0, 0)
    : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
  return Date.now() < until.getTime() ? until : null;
}
// Звіт: з дня F4 до 23:59 наступного дня
function twReportState_(r) {
  if (r.status !== LV_F4.yes) return "";
  const today = lvDay_(new Date()), day = lvDay_(r.date), last = lvDay_(new Date(r.date.getFullYear(), r.date.getMonth(), r.date.getDate() + 1, 12));
  if (today < day) return "soon";
  if (today <= last) return "open";
  return r.report ? "closed" : "missed";
}
const twParseDay_ = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return isNaN(d) ? null : d;
};

// --- запис F4. rec — людина застосунку (ім'я = ім'я в робочих «Людях»)
function twF4_(rec, d, dev) {
  const f4 = lvF4_(rec.name);
  if (!f4.allowed) return { ok: false, test: f4.test, allowed: false, error: f4.test ? "F4 ще в розробці — скоро запрацює." : "Заявки F4 подають студенти." };
  if (f4.ban) return { ok: false, ban: f4.ban, error: "Подавати F4 тобі тимчасово заборонено" + (f4.ban.until ? " — до " + f4.ban.untilText : "") + "." };
  const day = twParseDay_(d.date), today = new Date(); today.setHours(0, 0, 0, 0);
  if (!day) return { ok: false, error: "Обери дату" };
  if (day < today) return { ok: false, error: "Дата вже минула" };
  const key = lvDay_(day);
  if (key === lvDay_(new Date())) return { ok: false, error: "На сьогодні F4 уже не взяти — день почався. Заявку подають наперед, щонайпізніше напередодні." };
  if (day > lvF4Last_()) return { ok: false, error: "F4 можна подати щонайпізніше на " + stamp_(lvF4Last_(), "dd.MM.yyyy") };
  const closed = lvF4Closed_().find((x) => x.from <= key && key <= x.to);
  if (closed) return { ok: false, error: "На цей день F4 брати не можна" + (closed.why ? ": " + closed.why : "") + "." };
  const list = lvF4Reasons_(), kind = str_(d.reasonType || LV_F4.other), text = String(d.reason || "").trim().slice(0, 600);
  let reason;
  if (kind !== LV_F4.other && list.indexOf(kind) >= 0) reason = kind + (text ? " — " + text : "");
  else {
    if (text.length < 5) return { ok: false, error: "Напиши причину трохи докладніше" };
    reason = list.length ? LV_F4.other + ": " + text : text;
  }
  const all = lvF4Rows_(), live = (s) => s === LV_F4.yes || s === LV_F4.wait;
  if (all.some((r) => r.name === rec.name && lvDay_(r.date) === key && live(r.status))) return { ok: false, error: "На цей день у тебе вже є заявка", mine: lvMyF4_(rec.name) };
  const gap = lvF4Gap_(), dist = (a) => Math.round((lvDayObj_(a) - lvDayObj_(key)) / 864e5);
  const near = gap ? all.filter((r) => r.name === rec.name && live(r.status)).map((r) => ({ day: lvDay_(r.date), status: r.status }))
    .filter((r) => r.day !== key && Math.abs(dist(r.day)) <= gap).sort((a, b) => Math.abs(dist(a.day)) - Math.abs(dist(b.day)))[0] : null;
  if (near) {
    const nd = lvDayObj_(near.day), after = new Date(nd.getTime() + (gap + 1) * 864e5), before = new Date(nd.getTime() - (gap + 1) * 864e5);
    return { ok: false, mine: lvMyF4_(rec.name), error: "Між F4 має минути щонайменше " + gap + " днів: у тебе вже є F4 на " + stamp_(nd, "dd.MM") + " (" + ["нд", "пн", "вт", "ср", "чт", "пт", "сб"][nd.getDay()] + ")" +
      (near.status === LV_F4.wait ? " (на розгляді)" : "") + ". Можна до " + stamp_(before, "dd.MM") + " або з " + stamp_(after, "dd.MM") + "." };
  }
  twF4Sheet_().appendRow([TW_PREFIX + newToken_().slice(0, 16), new Date(), safe_(rec.name), day, safe_(reason), LV_F4.wait, "", "", ""]);
  twChanged_();
  log_("F4: заявка (тест)", rec.login, dev, "", stamp_(day, "dd.MM.yyyy"));
  return { ok: true, mine: lvMyF4_(rec.name) };
}
function twF4Cancel_(rec, d, dev) {
  const r = lvF4Rows_().find((x) => x.id === String(d.id || "") && x.name === rec.name);
  if (!r) return { ok: false, error: "Заявку не знайдено" };
  if (!r.test) return { ok: false, mine: lvMyF4_(rec.name), error: "Цю заявку подано на основному сайті — скасувати її можна лише там" };
  if (r.status === LV_F4.cancel) return { ok: true, mine: lvMyF4_(rec.name) };
  if (!twCancelUntil_(r)) return { ok: false, mine: lvMyF4_(rec.name), error: r.status === LV_F4.yes
    ? "Дозволений F4 можна скасувати лише до " + TW_CANCEL_HOUR + ":00 попереднього дня. Напиши адміністратору." : "Цю заявку вже не можна скасувати" };
  const note = "скасовано людиною " + stamp_(new Date(), "dd.MM HH:mm") + (r.status === LV_F4.yes ? " (було дозволено)" : "");
  twF4Sheet_().getRange(r.row, 6, 1, 2).setValues([[LV_F4.cancel, r.comment ? r.comment + " · " + note : note]]);
  twChanged_();
  log_("F4: скасовано (тест)", rec.login, dev, "", stamp_(r.date, "dd.MM.yyyy"));
  return { ok: true, mine: lvMyF4_(rec.name) };
}
function twF4Report_(rec, d, dev) {
  const r = lvF4Rows_().find((x) => x.id === String(d.id || "") && x.name === rec.name);
  if (!r) return { ok: false, error: "Заявку не знайдено" };
  if (!r.test) return { ok: false, mine: lvMyF4_(rec.name), error: "Цю заявку подано на основному сайті — звіт пиши там" };
  const st = twReportState_(r);
  if (st === "soon") return { ok: false, error: "Звіт можна написати в день F4 або наступного дня" };
  if (st !== "open") return { ok: false, mine: lvMyF4_(rec.name), error: r.status === LV_F4.yes ? "Час на звіт минув (до 23:59 наступного дня)" : "Звіт пишуть лише за дозволений день" };
  const text = String(d.report || "").trim().slice(0, 3000);
  if (text.length < 10) return { ok: false, error: "Напиши звіт трохи докладніше" };
  twF4Sheet_().getRange(r.row, 8, 1, 2).setValues([[safe_(text), new Date()]]);
  twChanged_();
  log_(r.report ? "F4: звіт оновлено (тест)" : "F4: звіт (тест)", rec.login, dev, "", stamp_(r.date, "dd.MM.yyyy"));
  return { ok: true, mine: lvMyF4_(rec.name) };
}

// --- книжки: стан = робочий «Журнал», поверх нього — тестовий журнал (за часом)
function twLoans_() {
  const rows = [];
  twLog_().forEach((r) => rows.push({ at: r[0], id: str_(r[1]), name: String(r[3]), act: r[4] }));
  const t = (x) => (x.at instanceof Date ? x.at.getTime() : 0), loans = {};
  rows.sort((a, b) => t(a) - t(b)).forEach((x) => {
    if (!x.id) return;
    if (x.act === LV_TAKEN) loans[x.id] = { name: x.name, date: x.at instanceof Date ? x.at.toISOString() : "" };
    else if (x.act === LV_RETURNED) delete loans[x.id];
  });
  return loans;
}
const twBookId_ = (v) => { const s = str_(v); return /^[a-z0-9][a-z0-9_-]{0,99}$/i.test(s) ? s : ""; };
function twBook_(rec, d, dev) {
  const loans = twLoans_(), id = twBookId_(d.bookId), title = String(d.title || "").slice(0, 200);
  if (!id) return { ok: false, error: "Не вказано книжку", loans };
  const log = sheet_(TW_LOG);
  if (d.action === "take") {
    let name = rec.name;
    const asked = str_(d.name), pp = lvPeople_().byName[asked];
    if (rec.admin && asked && pp && pp.role !== LV_ROLE.left) name = asked;     // адмін записує на будь-кого з робочих «Людей»
    if (loans[id]) return { ok: false, error: "Книжку вже взяли: " + loans[id].name, loans };
    const now = new Date(), note = name !== rec.name ? "записав(ла) " + rec.name : "";
    log.appendRow([now, safe_(id), safe_(title), safe_(name), LV_TAKEN, safe_(dev), safe_(note)]);
    loans[id] = { name, date: now.toISOString() };
    edgeDirty_();
    log_("Книжка: взято (тест)", rec.login, dev, "", title + (note ? " · " + note : ""));
    return { ok: true, loans, name };
  }
  if (!loans[id]) return { ok: false, error: "Цю книжку ніхто не брав", loans };
  const holder = loans[id].name, note = holder !== rec.name ? "повернув(ла) " + rec.name : "";
  log.appendRow([new Date(), safe_(id), safe_(title), safe_(holder), LV_RETURNED, safe_(dev), safe_(note)]);
  delete loans[id];
  edgeDirty_();
  log_("Книжка: повернено (тест)", rec.login, dev, "", title + (note ? " · " + note : ""));
  return { ok: true, loans };
}

// Точка входу з doPost: дії сторінок сайту f4 / f4cancel / f4report / take / return / sync
function twPost_(d, dev) {
  const act = String(d.action || "");
  if (["f4", "f4cancel", "f4report", "f4file", "f4fileDel", "take", "return", "sync"].indexOf(act) < 0) return null;
  const rec = who_(d.token);
  if (!rec) return { ok: false, auth: false, error: "Спершу увійди" };
  if (act === "sync") return { ok: true, loans: twLoans_() };
  if (act === "f4file" || act === "f4fileDel") return { ok: false, error: "У тестовій версії файли до звіту не приймаються — напиши звіт текстом" };
  if (!twF4Sheet_() || !sheet_(TW_LOG)) setupRecords_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: "Сервер зайнятий — спробуй ще раз за хвилинку" };
  try {
    if (act === "f4") return twF4_(rec, d, dev);
    if (act === "f4cancel") return twF4Cancel_(rec, d, dev);
    if (act === "f4report") return twF4Report_(rec, d, dev);
    return twBook_(rec, d, dev);
  } catch (err) {
    log_("Помилка", rec.login, dev, "", act + ": " + err.message);
    return { ok: false, error: "Помилка: " + err.message };
  } finally { lock.releaseLock(); }
}
