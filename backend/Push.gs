// УАЛ App — ТЕСТ. Розсилки й загальна збірка (push через тестовий Worker ual-app-edge).
//
// Аркуш «Розсилки»: Кому · Заголовок · Текст · ☐ Загальна збірка · ☐ Надіслати · Стан · Відповіли «я йду».
//   Кому: «Усім» або імена / логіни через кому (з «Людей»).
//   Постав галочку «Надіслати» — повідомлення піде всім підписаним пристроям; у «Стані» — скільки дійшло.
//   «Загальна збірка» — гучне сповіщення: у відкритому застосунку — тривожний екран зі звуком і кнопкою «Я йду».
// Нагадування про лекції шле сам Worker (щохвилини дивиться розклад): налаштування в «Налаштуваннях».

const SH_PUSH = "Розсилки";
const PU_HEAD = ["Створено", "Кому", "Заголовок", "Текст", "Загальна збірка", "Надіслати", "Стан", "Відповіли «я йду»", "ID"];
const PU_AT = 1, PU_TO = 2, PU_TITLE = 3, PU_BODY = 4, PU_URGENT = 5, PU_SEND = 6, PU_STATE = 7, PU_ACK = 8, PU_ID = 9;
const PU_ALL = "Усім";
const SET_REMIND_MIN = "Нагадування про лекції: за скільки хв (0 — вимкнено)", SET_REMIND_WORDS = "Нагадування: слова в назві пункту (через кому)";

function setupPush_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SH_PUSH);
  if (!sh) {
    sh = ss.insertSheet(SH_PUSH);
    sh.getRange(1, 1, 1, PU_HEAD.length).setValues([PU_HEAD]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange("A2:A").setNumberFormat("dd.MM.yyyy HH:mm");
    sh.getRange(2, PU_URGENT, 999, 2).insertCheckboxes();
    sh.hideColumns(PU_ID);
    [[PU_TO, 180], [PU_TITLE, 220], [PU_BODY, 340], [PU_STATE, 260], [PU_ACK, 300]].forEach(([c, w]) => sh.setColumnWidth(c, w));
    sh.getRange(1, PU_HEAD.length + 2).setValue("Нове повідомлення: заповни «Кому» (Усім або імена через кому), «Заголовок», «Текст» і постав ☑ «Надіслати».\n"
      + "☑ «Загальна збірка» — гучна тривога з кнопкою «Я йду»; хто натиснув — з'явиться в останній колонці.\n"
      + "Сповіщення отримують лише ті, хто в застосунку натиснув «Увімкнути сповіщення».").setWrap(true);
    sh.setColumnWidth(PU_HEAD.length + 2, 380);
  }
  if (!settings_().hasOwnProperty(SET_REMIND_MIN)) setSetting_(SET_REMIND_MIN, 3);
  if (!settings_().hasOwnProperty(SET_REMIND_WORDS)) setSetting_(SET_REMIND_WORDS, "лекці, лектор");
}
// Для знімка Worker'а: { min, words }
function remindConf_() {
  const st = settings_(), n = Number(st[SET_REMIND_MIN]);
  return { min: isNaN(n) ? 3 : Math.max(0, Math.min(120, Math.floor(n))), words: str_(st[SET_REMIND_WORDS] || "лекці").slice(0, 200) };
}

// «Кому» → "all" або [логіни]. Імена шукаємо в «Людях» (ім'я або логін), невідомі — у відповідь
function pushTargets_(text) {
  const t = str_(text);
  if (!t || t.toLowerCase() === PU_ALL.toLowerCase()) return { to: "all", unknown: [] };
  const p = people_(), to = [], unknown = [];
  t.split(/\s*[,;\n]\s*/).filter(Boolean).forEach((x) => {
    const byLogin = p.byLogin[cleanLogin_(x)], byName = p.list.find((r) => r.name.toLowerCase() === x.toLowerCase());
    const rec = byLogin || byName;
    if (rec) { if (to.indexOf(rec.login) < 0) to.push(rec.login); } else unknown.push(x);
  });
  return { to, unknown };
}

// Надіслати рядок «Розсилок» (з onAppEdit, коли поставили галочку «Надіслати»)
function pushRow_(row) {
  const sh = sheet_(SH_PUSH), v = sh.getRange(row, 1, 1, PU_HEAD.length).getValues()[0];
  const state = (s) => sh.getRange(row, PU_STATE).setValue(s);
  const title = str_(v[PU_TITLE - 1]);
  if (!title) { sh.getRange(row, PU_SEND).setValue(false); return state("⚠️ Немає заголовка"); }
  if (/^✅/.test(str_(v[PU_STATE - 1]))) return;                       // уже надіслано — вдруге не шлемо
  const conf = edgeConf_();
  if (!conf) return state("❌ Швидкий сервер не налаштовано (адреса й EDGE_SECRET)");
  const tg = pushTargets_(v[PU_TO - 1]);
  if (tg.to !== "all" && !tg.to.length) { sh.getRange(row, PU_SEND).setValue(false); return state("⚠️ Нікого не знайдено: " + tg.unknown.join(", ")); }
  const id = str_(v[PU_ID - 1]) || newToken_().slice(0, 12);
  sh.getRange(row, PU_ID).setValue(id);
  if (!(v[PU_AT - 1] instanceof Date)) sh.getRange(row, PU_AT).setValue(new Date());
  const urgent = v[PU_URGENT - 1] === true;
  const msg = { title: (urgent ? "🚨 " : "") + title, body: str_(v[PU_BODY - 1]), urgent, id, url: "./#home", tag: urgent ? "zbirka-" + id : "msg-" + id };
  state("⏳ Надсилаємо…");
  let sent, total, failed;
  try { ({ sent, total, failed } = pushSend_(tg.to, msg, conf)); }
  catch (err) { return state("❌ " + stamp_(new Date()) + " · " + err.message); }
  state("✅ " + stamp_(new Date()) + " · дійшло на " + sent + " з " + total + " пристроїв" + (failed ? " · не вдалося " + failed : "")
    + (tg.unknown.length ? " · не знайдено: " + tg.unknown.join(", ") : "") + (total ? "" : " (ще ніхто не ввімкнув сповіщення)"));
  log_(urgent ? "Загальна збірка" : "Розсилка", "", "", "", title + " · " + sent + "/" + total);
}

// Надіслати повідомлення через Worker: to — "all" або [логіни]. Кидає помилку, якщо сервер не відповів
function pushSend_(to, msg, conf) {
  conf = conf || edgeConf_();
  if (!conf) throw new Error("швидкий сервер не налаштовано");
  let from = 0, sent = 0, total = 0, failed = 0, guard = 0;
  do {
    const r = UrlFetchApp.fetch(conf.url + "/push/send", { method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { Authorization: "Bearer " + conf.key }, payload: JSON.stringify({ to, msg, from }) });
    if (r.getResponseCode() !== 200) throw new Error("сервер: " + r.getResponseCode());
    const j = JSON.parse(r.getContentText());
    sent += j.sent; failed += j.failed; total = j.total; from = j.next;
  } while (from !== null && ++guard < 50);
  return { sent, total, failed };
}

// «Я йду» на загальну збірку: ім'я в останню колонку рядка
function pushAck_(rec, d) {
  const sh = sheet_(SH_PUSH), id = str_(d.id);
  if (!sh || !id || sh.getLastRow() < 2) return { ok: false, error: "Збірку не знайдено" };
  const ids = sh.getRange(2, PU_ID, sh.getLastRow() - 1, 1).getValues(), i = ids.findIndex((r) => str_(r[0]) === id);
  if (i < 0) return { ok: false, error: "Збірку не знайдено" };
  const cell = sh.getRange(i + 2, PU_ACK), have = str_(cell.getValue()).split(/\s*,\s*/).filter(Boolean);
  if (have.indexOf(rec.name) < 0) { have.push(rec.name); cell.setValue(have.join(", ")); }
  return { ok: true };
}
