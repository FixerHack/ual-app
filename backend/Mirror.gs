// УАЛ App — ТЕСТ. Копія даних сайту й бібліотеки в таблиці застосунку (з автооновленням).
//
// Кожні 30 хв усі аркуші робочих таблиць «УАЛ · Сайт» і «Бібліотека» копіюються (лише значення) в таблицю застосунку:
//   «Сайт · Розклад», «Сайт · Люди», «Бібліотека · Журнал»… — рядок у рядок, як в оригіналі.
// Застосунок читає вже ці копії (Live.gs → lvRows_), а робочі таблиці лише відкриває на читання раз на 30 хв.
// ⚠️ Копії перезаписуються щоразу — правити їх немає сенсу: правки робляться в робочих таблицях, як і раніше.
// F4 не копіюється: таблиця F4 окрема (Records.gs), робочі заявки F4 читаються напряму.

const MIRROR = { site: "Сайт · ", lib: "Бібліотека · " };
const MIRROR_MAX_CELLS = 200000;                        // більші аркуші не копіюємо (обмеження Apps Script на запис)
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
      src.getSheets().forEach((s) => {
        const name = mirrorName_(key, s.getName()), rows = s.getLastRow(), cols = s.getLastColumn();
        if (rows * cols > MIRROR_MAX_CELLS) { skipped.push(s.getName() + " (завеликий)"); return; }
        const values = rows && cols ? s.getRange(1, 1, rows, cols).getValues() : [];   // лише читання робочої таблиці
        let dst = ss.getSheetByName(name);
        if (!dst) {
          dst = ss.insertSheet(name);
          try { dst.setTabColor("#9aa0a6"); } catch (e) {}
        }
        dst.clearContents();
        if (values.length) dst.getRange(1, 1, values.length, cols).setValues(values);
        done.push(name);
      });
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
