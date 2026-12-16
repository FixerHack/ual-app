// УАЛ App — ТЕСТ. Перенесення даних із таблиць сайту в таблицю застосунку.
//
// Сайт і застосунок керуються окремо: кожен своєю таблицею. importFromSite() один раз переносить дані сайту
// у ВЛАСНІ аркуші застосунку (без «Сайт · …» і без дублів), далі адміни працюють лише в таблиці застосунку:
//   «Люди»            — хто є в сайті, а тут ще ні: ім'я, роль, бан F4 (+ логін — пароль створиться сам);
//   «Каденція I/II/III» — склад: порожні клітинки заповнюються зі складу сайту (заповнене тут не чіпаємо);
//   «Дні народження»  — кого ще немає;
//   «Бібліотека»      — історія «взяв / повернув»;
//   таблиця F4        — «Причини» і «Заборонені дні» (заявки сайту не переносяться: їх ведуть на сайті);
//   «Налаштування»    — режим тестування F4 і проміжок між F4.
// Повторний запуск нічого не дублює. Таблиці сайту лише читаються.
//
// «Розклад» — виняток: його джерело «Стежина» (її токени — лише в скрипта сайту), тож поки в застосунку немає
// власного підключення, аркуш «Розклад» оновлюється з сайту кожні 30 хв (scheduleRefresh).

const SET_IMPORTED = "Дані з сайту перенесено";
const SET_SCHED_STATE = "Розклад зі «Стежини» (через сайт): стан";
const SH_SCHED = "Розклад", SH_BDAYS = "Дні народження", BD_HEAD = ["ПІБ", "День", "Місяць"];

// Таблиця сайту за ключем з LV_SET (Live.gs) — лише для читання
function imSrc_(key) {
  const id = lvIds_()[key];
  if (!id) return null;
  try { return SpreadsheetApp.openById(id); } catch (e) { return null; }
}
const imVals_ = (sh, r0, cols) => (sh && sh.getLastRow() >= r0 ? sh.getRange(r0, 1, sh.getLastRow() - r0 + 1, cols || sh.getLastColumn()).getValues() : []);

// Логін з імені «Прізвище Ім'я» → «imia.prizvyshche»
const IM_TR = { а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "ie", ж: "zh", з: "z", и: "y", і: "i", ї: "i", й: "i", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "", ю: "iu", я: "ia", "'": "", "’": "" };
function imLogin_(name, taken) {
  const tr = (w) => w.toLowerCase().split("").map((ch) => (IM_TR[ch] !== undefined ? IM_TR[ch] : /[a-z0-9]/.test(ch) ? ch : "")).join("");
  const parts = str_(name).split(/\s+/).filter(Boolean);
  const base = cleanLogin_(parts.length > 1 ? tr(parts[1]) + "." + tr(parts[0]) : tr(parts[0] || "user")).slice(0, 28) || "user";
  let l = base, i = 2;
  while (taken[l]) l = base + i++;
  taken[l] = true;
  return l;
}

function importFromSite() {
  const site = imSrc_("site"), lib = imSrc_("lib"), f4 = imSrc_("f4"), ss = ss_(), done = [];
  if (!site) { Logger.log("⚠️ Встав у «Налаштування» посилання на таблицю «УАЛ · Сайт» і запусти ще раз"); return; }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    // --- Люди
    const P = sheet_(SH_PEOPLE), have = {}, taken = {};
    imVals_(P, 2, P_HEAD.length).forEach((r, i) => { have[str_(r[P_NAME - 1])] = i + 2; const l = cleanLogin_(r[P_LOGIN - 1]); if (l) taken[l] = true; });
    let added = 0, updated = 0;
    imVals_(site.getSheetByName("Люди"), 2, 15).forEach((r) => {
      const name = str_(r[0]);
      if (!name || name === LV_TEST_ACCOUNT) return;
      const role0 = str_(r[1]), admin = role0 === "Адмін", role = ROLES.indexOf(role0) >= 0 ? role0 : ROLES[0];
      const ban = r[13] === true, until = r[14] instanceof Date ? r[14] : "";
      if (have[name]) {
        P.getRange(have[name], P_ROLE).setValue(role);
        P.getRange(have[name], P_F4BAN, 1, 2).setValues([[ban, until]]);
        if (admin) P.getRange(have[name], P_ADMIN).setValue(true);
        updated++;
        return;
      }
      const row = P_HEAD.map(() => "");
      row[P_NAME - 1] = safe_(name); row[P_ROLE - 1] = role; row[P_LOGIN - 1] = imLogin_(name, taken);
      row[P_ADMIN - 1] = admin; row[P_F4BAN - 1] = ban; row[P_F4UNTIL - 1] = until;
      P.appendRow(row);
      have[name] = P.getLastRow(); added++;
    });
    done.push("люди: +" + added + (updated ? ", оновлено " + updated : ""));

    // --- Каденції: порожні клітинки складу — зі складу сайту
    let cells = 0;
    CADS.forEach((c) => {
      const src = site.getSheetByName(cadSheet_(c)), dst = sheet_(cadSheet_(c));
      if (!src || !dst) return;
      const a = src.getRange(1, 1, LV_CAD_ROWS, LV_CAD_COLS).getValues(), b = dst.getRange(1, 1, LV_CAD_ROWS, LV_CAD_COLS).getValues();
      a.forEach((row, i) => row.forEach((v, j) => {
        if (str_(v) && !str_(b[i][j])) { dst.getRange(i + 1, j + 1).setValue(v); cells++; }
      }));
    });
    done.push("склад: клітинок " + cells);

    // --- Дні народження
    let bd = sheet_(SH_BDAYS);
    if (!bd) { bd = ss.insertSheet(SH_BDAYS); bd.getRange(1, 1, 1, 3).setValues([BD_HEAD]).setFontWeight("bold"); bd.setFrozenRows(1); bd.setColumnWidth(1, 240); }
    const bdHave = {};
    imVals_(bd, 2, 3).forEach((r) => { bdHave[str_(r[0])] = true; });
    const bdNew = imVals_(site.getSheetByName(SH_BDAYS), 2, 3).filter((r) => str_(r[0]) && !bdHave[str_(r[0])]).map((r) => [safe_(str_(r[0])), r[1], r[2]]);
    if (bdNew.length) bd.getRange(bd.getLastRow() + 1, 1, bdNew.length, 3).setValues(bdNew);
    done.push("дні народження: +" + bdNew.length);

    // --- Бібліотека: історія «взяв / повернув»
    if (lib) {
      if (!sheet_(TW_LOG)) setupRecords_();
      const L = sheet_(TW_LOG), key = (r) => (r[0] instanceof Date ? r[0].getTime() : str_(r[0])) + "|" + str_(r[1]) + "|" + str_(r[4]);
      const lHave = {};
      imVals_(L, 2, 5).forEach((r) => { lHave[key(r)] = true; });
      const lNew = imVals_(lib.getSheetByName("Журнал"), 2, 5).filter((r) => str_(r[1]) && !lHave[key(r)])
        .map((r) => [r[0], str_(r[1]), safe_(str_(r[2])), safe_(str_(r[3])), str_(r[4]), "", "з сайту"]);
      if (lNew.length) L.getRange(L.getLastRow() + 1, 1, lNew.length, TW_LOG_HEAD.length).setValues(lNew);
      done.push("бібліотека: +" + lNew.length);
    }

    // --- F4: причини й заборонені дні (у порожні аркуші окремої таблиці F4); налаштування F4
    const book = twF4Book_();
    if (f4 && book) {
      [[TW_REASONS, 1], [TW_CLOSED, 3]].forEach(([n, cols]) => {
        const dst = book.getSheetByName(n);
        if (!dst || dst.getLastRow() > 1) return;
        const v = imVals_(f4.getSheetByName(n), 2, cols).filter((r) => str_(r[0]));
        if (v.length) dst.getRange(2, 1, v.length, cols).setValues(v);
        done.push(n.toLowerCase() + ": " + v.length);
      });
    }
    const sst = {};
    imVals_(site.getSheetByName("Налаштування"), 2, 2).forEach((r) => { sst[str_(r[0])] = r[1]; });
    ["F4 — режим тестування", "F4: мінімум днів між F4"].forEach((k) => { if (sst[k] !== undefined && sst[k] !== "") setSetting_(k, sst[k]); });
  } finally { lock.releaseLock(); }
  scheduleRefresh();
  delete memo_.settings; delete memo_.people;
  ensurePeople_();
  writeWhere_();
  liveRefresh();
  setSetting_(SET_IMPORTED, "✅ " + stamp_(new Date()) + " · " + done.join(" · "));
  Logger.log("✅ " + done.join("\n"));
}

// «Розклад» зі «Стежини» через сайт: перший раз — аркуш цілком (з оформленням), далі — лише значення
function scheduleRefresh() {
  const site = imSrc_("site"), src = site && site.getSheetByName(SH_SCHED);
  if (!src) return;
  const ss = ss_();
  let dst = ss.getSheetByName(SH_SCHED);
  if (!dst) {
    dst = src.copyTo(ss);
    dst.setName(SH_SCHED);
    try { dst.protect().setDescription("Розклад приходить зі «Стежини» сам кожні 30 хв — правки тут зітруться").setWarningOnly(true); } catch (e) {}
  } else {
    const v = imVals_(src, 1);
    dst.clearContents();
    if (v.length) dst.getRange(1, 1, v.length, v[0].length).setValues(v);
  }
  delete memo_["lv:site:" + SH_SCHED + ":13:2"];
  setSetting_(SET_SCHED_STATE, "✅ " + stamp_(new Date()));
  edgeDirty_();
}

// setup(): тригер розкладу; копії старої версії («Сайт · …», «Бібліотека · …») — прибрати
function setupImport_() {
  [SET_IMPORTED, SET_SCHED_STATE].forEach((k) => { if (!settings_().hasOwnProperty(k)) setSetting_(k, ""); });
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "mirrorRefresh").forEach((t) => ScriptApp.deleteTrigger(t));
  if (!ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === "scheduleRefresh")) ScriptApp.newTrigger("scheduleRefresh").timeBased().everyMinutes(30).create();
  const ss = ss_();
  ss.getSheets().forEach((sh) => { if (/^(Сайт|Бібліотека) · /.test(sh.getName())) ss.deleteSheet(sh); });
  if (!settings_().hasOwnProperty("F4 — режим тестування")) setSetting_("F4 — режим тестування", "Ні");
  if (!settings_().hasOwnProperty("F4: мінімум днів між F4")) setSetting_("F4: мінімум днів між F4", LV_F4.gap);
  if (!sheet_(SH_BDAYS)) { const bd = ss.insertSheet(SH_BDAYS); bd.getRange(1, 1, 1, 3).setValues([BD_HEAD]).setFontWeight("bold"); bd.setFrozenRows(1); bd.setColumnWidth(1, 240); }
}
