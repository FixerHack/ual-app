// УАЛ App — ТЕСТ. Копія даних сайту й бібліотеки в таблиці застосунку (з автооновленням).
//
// Кожні 30 хв аркуші з даними робочих таблиць «УАЛ · Сайт» і «Бібліотека» копіюються в таблицю застосунку
// ЦІЛКОМ — з оформленням, галочками, випадними списками, ширинами колонок, закріпленими рядками й кольорами:
//   «Сайт · Люди», «Сайт · Розклад», «Бібліотека · Журнал»… Застосунок читає вже ці копії (Live.gs → lvRows_).
// Службові аркуші сайту (пристрої, логи, онлайн, запити доступу…) не копіюються — у застосунку свої.
// ⚠️ Копії перезаписуються щоразу — правки робляться в робочих таблицях, як і раніше (на копіях — попередження).
// F4 не копіюється: таблиця F4 окрема (Records.gs), робочі заявки F4 читаються напряму.

const MIRROR = { site: "Сайт · ", lib: "Бібліотека · " };
const MIRROR_MAX_CELLS = 200000;                        // більші аркуші не копіюємо
// Лише аркуші з даними (решта в робочих таблицях — службові: пристрої, логи, онлайн, запити доступу, блокування…)
const MIRROR_SHEETS = {
  site: ["Люди", "Розклад", "Повідомлення", "Бани", "Дні народження", "Каденція I", "Каденція II", "Каденція III", "Налаштування"],
  lib: ["Журнал", "Стан книжок"],
};
const SET_MIRROR_STATE = "Копія сайту й бібліотеки: стан";

const mirrorName_ = (key, sheetName) => MIRROR[key] ? (MIRROR[key] + sheetName).slice(0, 99) : "";
// Аркуш-копія в таблиці застосунку (або null — тоді Live.gs читає робочу таблицю напряму)
const mirrorSheet_ = (key, sheetName) => { const n = mirrorName_(key, sheetName); return n ? sheet_(n) : null; };

// Оновити копії (тригер кожні 30 хв; можна запустити вручну з редактора)
function mirrorRefresh() {
  const ids = lvIds_(), ss = ss_(), done = [], skipped = [];
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    Object.keys(MIRROR).forEach((key) => {
      if (!ids[key]) return;
      let src;
      try { src = SpreadsheetApp.openById(ids[key]); } catch (err) { skipped.push(key + ": " + err.message); return; }
      MIRROR_SHEETS[key].forEach((sheetName) => {
        const s = src.getSheetByName(sheetName);
        if (!s) return;
        const name = mirrorName_(key, sheetName);
        if (s.getLastRow() * s.getLastColumn() > MIRROR_MAX_CELLS) { skipped.push(sheetName + " (завеликий)"); return; }
        // копія аркуша цілком (робоча таблиця лише читається); стару копію — геть, нову — на її місце
        const old = ss.getSheetByName(name), pos = old ? old.getIndex() : 0;
        const copy = s.copyTo(ss);
        if (old) ss.deleteSheet(old);
        copy.setName(name);
        try { copy.setTabColor("#9aa0a6"); } catch (e) {}
        try { if (pos) { ss.setActiveSheet(copy); ss.moveActiveSheet(pos); } } catch (e) {}
        try { copy.protect().setDescription("Копія з робочої таблиці — оновлюється сама кожні 30 хв; правки тут зітруться").setWarningOnly(true); } catch (e) {}
        done.push(name);
      });
    });
    // копії аркушів, яких більше немає в списку (службові з попередніх версій) — прибираємо
    const keep = [];
    Object.keys(MIRROR).forEach((k) => MIRROR_SHEETS[k].forEach((n) => keep.push(mirrorName_(k, n))));
    ss.getSheets().forEach((sh) => {
      const n = sh.getName();
      if (Object.keys(MIRROR).some((k) => n.indexOf(MIRROR[k]) === 0) && keep.indexOf(n) < 0) ss.deleteSheet(sh);
    });
  } finally { lock.releaseLock(); }
  // нові дані — одразу в застосунок
  Object.keys(memo_).forEach((k) => { if (/^lv/.test(k)) delete memo_[k]; });
  try { liveRefresh(); } catch (e) {}
  setSetting_(SET_MIRROR_STATE, (skipped.length ? "⚠️ " : "✅ ") + stamp_(new Date()) + " · аркушів: " + done.length + (skipped.length ? " · пропущено: " + skipped.join(", ") : ""));
}

function setupMirror_() {
  if (!settings_().hasOwnProperty(SET_MIRROR_STATE)) setSetting_(SET_MIRROR_STATE, "");
  const have = ScriptApp.getProjectTriggers().map((x) => x.getHandlerFunction());
  if (have.indexOf("mirrorRefresh") < 0) ScriptApp.newTrigger("mirrorRefresh").timeBased().everyMinutes(30).create();
}
