// УАЛ App — ТЕСТ. Запис книжок — ЛИШЕ в тестову таблицю (аркуш TW_LOG).
//
// Застосунок показує робочі дані (Live.gs, читання) + свої тестові записи поверх них:
//   взяті / повернені книжки — поверх стану робочого «Журналу».
// F4 у застосунку немає — воно лишається на основному сайті.

const TW_LOG = "Книжки · журнал (тест)";
const TW_LOG_HEAD = ["Дата", "ID книжки", "Назва", "Студент", "Дія", "Пристрій", "Примітка"];

function setupRecords_() {
  const ss = ss_();
  let l = ss.getSheetByName(TW_LOG);
  if (!l) {
    l = ss.insertSheet(TW_LOG);
    l.getRange(1, 1, 1, TW_LOG_HEAD.length).setValues([TW_LOG_HEAD]).setFontWeight("bold");
    l.setFrozenRows(1);
    l.getRange("A2:A").setNumberFormat("dd.MM.yyyy HH:mm");
    l.setColumnWidth(3, 260); l.setColumnWidth(4, 200);
    l.getRange(1, TW_LOG_HEAD.length + 2).setValue("ТЕСТОВІ записи книжок із застосунку — поверх робочого «Журналу» (у нього не пишуться).").setWrap(true);
    l.setColumnWidth(TW_LOG_HEAD.length + 2, 360);
  }
}

// --- читання тестових аркушів (без кешу: вони малі, а свіжість після запису важлива)
function twLog_() {
  const sh = sheet_(TW_LOG);
  return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues() : [];
}
const twChanged_ = () => edgeDirty_();

// --- книжки: стан = робочий «Журнал», поверх нього — тестовий журнал (за часом)
function twLoans_() {
  const rows = [];
  lvRows_("lib", "Журнал", 5).forEach((r) => rows.push({ at: lvDate_(r[0]), id: str_(r[1]), name: String(r[3]), act: r[4] }));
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

// Точка входу з doPost: дії сторінки бібліотеки take / return / sync. F4 — лише на основному сайті
function twPost_(d, dev) {
  const act = String(d.action || "");
  if (/^f4/.test(act)) return { ok: false, error: "F4 подають на основному сайті, не в застосунку" };
  if (["take", "return", "sync"].indexOf(act) < 0) return null;
  const rec = who_(d.token);
  if (!rec) return { ok: false, auth: false, error: "Спершу увійди" };
  if (!lvOn_()) return { ok: false, error: "Тестову версію ще не підключено до даних сайту — напиши адміністратору" };
  if (act === "sync") return { ok: true, loans: twLoans_() };
  if (!sheet_(TW_LOG)) setupRecords_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: "Сервер зайнятий — спробуй ще раз за хвилинку" };
  try {
    return twBook_(rec, d, dev);
  } catch (err) {
    log_("Помилка", rec.login, dev, "", act + ": " + err.message);
    return { ok: false, error: "Помилка: " + err.message };
  } finally { lock.releaseLock(); }
}
