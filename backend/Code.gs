// УАЛ App — ТЕСТОВА версія. Бекенд (Google Apps Script), прив'язаний до таблиці «УАЛ App · ТЕСТ».
//
// ⚠️ Це ОКРЕМИЙ проєкт Apps Script, не робочий (ual-infodb/google-apps-script/Code.gs).
//
// Аркуші:
//   Люди            — хто може входити. Ти вписуєш ім'я й логін; пароль з'являється сам (або впиши свій).
//                     Пароль видно, доки людина вперше не ввійде, потім — «✅ видано». Забула — галочка «Новий пароль».
//   Каденція I/II/III — склад на кожну каденцію: Рада осередку (голова, студадмін тижня, 3 капітанки — самі з купок),
//                     3 менторські купки (ментор, капітанка, 15 учасників) і 7 квадратів департаментів
//                     (ментор, голова, 8 місць для працівників). Імена — зі списку «Люди».
//   Пристрої        — сесії по пристроях; галочка «Вийти» закриває сесію
//   Логи            — входи, помилки, нові паролі
//   Налаштування    — поточна каденція («авто» — за датами старту I/II/III), швидкий сервер
//
// Пароль на сервері: сіль + 500 раундів SHA-256; у таблиці — лише хеш (прихована колонка).
// Запуск: setup() один раз → Ввести в дію → Веб-додаток (від мене, доступ: усі).

// ============================================================================
// Константи
// ============================================================================
const SH_PEOPLE = "Люди", SH_DEVICES = "Пристрої", SH_LOG = "Логи", SH_SETTINGS = "Налаштування";
const CADS = ["I", "II", "III"];
const cadSheet_ = (c) => "Каденція " + c;
const P_HEAD = ["Ім'я", "Роль", "Логін", "Пароль", "Новий пароль", "Доступ", "Адмін", "Бан F4", "Бан F4 до", "Ліміт пристроїв", "Пристроїв", "Де зараз", "Стан", "Хеш", "Відбиток"];
const P_NAME = 1, P_ROLE = 2, P_LOGIN = 3, P_PASS = 4, P_NEWPASS = 5, P_ACCESS = 6, P_ADMIN = 7, P_F4BAN = 8, P_F4UNTIL = 9, P_LIMIT = 10, P_DEVS = 11, P_WHERE = 12, P_STATE = 13, P_HASH = 14, P_FP = 15;
const ROLES = ["Студент", "Ментор", "Керівник осередку", "Пішов(ла) з УАЛ"];
// Стара розкладка «Людей» (до ролей і бану F4): колонка → нова колонка
const P_OLD_HEAD = ["Ім'я", "Логін", "Пароль", "Новий пароль", "Доступ", "Адмін", "Ліміт пристроїв", "Пристроїв", "Де зараз", "Стан", "Хеш", "Відбиток"];
const P_OLD_TO_NEW = [P_NAME, P_LOGIN, P_PASS, P_NEWPASS, P_ACCESS, P_ADMIN, P_LIMIT, P_DEVS, P_WHERE, P_STATE, P_HASH, P_FP];
const D_HEAD = ["Логін", "Тип", "Браузер", "Додано", "Востаннє", "Вийти", "Код пристрою", "Сесія"];
const D_LOGIN = 1, D_TYPE = 2, D_UA = 3, D_ADDED = 4, D_SEEN = 5, D_LOGOUT = 6, D_DEV = 7, D_SESSION = 8;
const L_HEAD = ["Час", "Подія", "Логін", "Пристрій", "Тип", "Деталі"];
const SET_CAD = "Поточна каденція", SET_START = (c) => "Старт каденції " + c, CAD_AUTO = "авто";
const CAD_DEFAULT_START = { I: "25.09", II: "25.11", III: "25.02" };   // день.місяць — щороку
const SET_EDGE_URL = "Швидкий сервер: адреса", SET_EDGE_STATE = "Швидкий сервер: стан";
const ISSUED = "✅ видано";
const PW_MIN = 8, PW_ROUNDS = 500;
const PHONE = "Телефон", LAPTOP = "Ноутбук";
const DEFAULT_LIMIT = 3;
const SESSION_IDLE_DAYS = 90;            // пристрій, з якого стільки днів не заходили, входить знову
const SEEN_EVERY_MS = 60 * 60 * 1000;    // «Востаннє» оновлюємо не частіше ніж раз на годину
const MAX_LOG = 5000;
const LOGIN_FAILS = 5, LOGIN_LOCK_S = 15 * 60;   // 5 невдалих спроб на логін → 15 хв паузи

// Склад. Розміри квадратів фіксовані — сервер читає імена за місцями.
const DEPS = [
  ["Департамент освіти"], ["Департамент комунікацій"], ["Департамент фізичного розвитку та безпеки"], ["Суспільний департамент"],
  ["Департамент експедицій і традицій", "Менеджер/ка депу"], ["Департамент партнерств"], ["Департамент комфорту і затишку"],
];
const DEP_WORKERS = 8, CAPTAINS = 3, KUPKY = 3, KUPKA_MEMBERS = 15;
const GRID_COLS = 4;                                   // квадратів департаментів у ряду
// Кожна каденція — свій аркуш: Рада + 3 купки вгорі, 7 департаментів нижче. Склад купок теж міняється по каденціях.
const COUNCIL = { r: 3, c: 2 };
const C_HEAD = 0, C_ADMIN = 1, C_CAP0 = 2;            // рядки Ради: голова РО, студадмін тижня, 3 капітанки
const kupkaOrigin_ = (k) => ({ r: 3, c: 2 + (k + 1) * 3 });
const KUPKA_H = 3 + KUPKA_MEMBERS;
const DEP_R0 = 3 + KUPKA_H + 2, DEP_H = 3 + DEP_WORKERS;            // назва + ментор + голова + працівники
const depOrigin_ = (i) => ({ r: DEP_R0 + Math.floor(i / GRID_COLS) * (DEP_H + 2), c: 2 + (i % GRID_COLS) * 3 });
const COLOR = { council: "#17182c", dep: "#6c6fe0", kupka: "#3f8f5a", label: "#f1f1f8", lead: "#f7f9d4", line: "#c9cbe6" };

const PROPS = PropertiesService.getScriptProperties();
const memo_ = {};

// ============================================================================
// Дрібниці
// ============================================================================
const ss_ = () => SpreadsheetApp.getActive();
const sheet_ = (n) => ss_().getSheetByName(n);
const cache_ = () => CacheService.getScriptCache();
const stamp_ = (d, f) => Utilities.formatDate(d, Session.getScriptTimeZone(), f || "dd.MM.yyyy HH:mm");
const newToken_ = () => (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").slice(0, 32);
const cleanToken_ = (t) => String(t || "").replace(/[^a-z0-9]/gi, "").slice(0, 64);
const cleanDev_ = (d) => String(d || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);
const cleanLogin_ = (l) => String(l || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").replace(/^[^a-z0-9]+/, "").slice(0, 32);
const str_ = (v) => String(v == null ? "" : v).trim();
// Текст у клітинку: = + - @ на початку Таблиця сприйняла б як формулу
const safe_ = (v) => { const s = String(v == null ? "" : v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
const hex_ = (bytes) => bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
const sha_ = (s) => hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8));
// порівняння без раннього виходу — час відповіді не підказує, скільки символів збіглося
function same_(a, b) {
  a = String(a); b = String(b);
  let x = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) x |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return x === 0;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function throttle_(key, max, sec) {
  try {
    const c = cache_(), k = ("t:" + key).slice(0, 240), n = Number(c.get(k)) || 0;
    if (n >= max) return true;
    c.put(k, String(n + 1), sec);
  } catch (e) {}
  return false;
}
const fails_ = (k) => { try { return Number(cache_().get("f:" + k)) || 0; } catch (e) { return 0; } };
function failInc_(k) { try { cache_().put("f:" + k, String(fails_(k) + 1), LOGIN_LOCK_S); } catch (e) {} }
function failClear_(k) { try { cache_().remove("f:" + k); } catch (e) {} }
const typeOf_ = (d) => (d.type === PHONE || d.type === LAPTOP ? d.type : /iPhone|iPad|Android/.test(String(d.ua)) ? PHONE : LAPTOP);

// Паролі
function rnd_(n) { return parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 8), 16) % n; }
// «ruvo-keda-4821»: легко продиктувати, без схожих літер (l/1, o/0 — лише голосна o)
function genPass_() {
  const C = "bdfghkmnprstvzc", V = "aeiou";
  const part = () => C[rnd_(C.length)] + V[rnd_(V.length)] + C[rnd_(C.length)] + V[rnd_(V.length)];
  return part() + "-" + part() + "-" + String(1000 + rnd_(9000));
}
function pwHash_(salt, pw) {
  pw = String(pw).normalize ? String(pw).normalize("NFC") : String(pw);
  let h = sha_(salt + ":" + pw);
  for (let i = 1; i < PW_ROUNDS; i++) h = sha_(h + salt);
  return h;
}
const makeHash_ = (pw) => { const salt = newToken_().slice(0, 16); return "s2$" + salt + "$" + pwHash_(salt, pw); };
// Відбиток видимого пароля: поки пароль не видано, так видно, чи його змінили в клітинці
const fp_ = (hash, pw) => sha_(hash + "|" + pw).slice(0, 16);
const isStatus_ = (v) => !v || v.charAt(0) === "✅" || v.charAt(0) === "⚠";

function settings_() {
  if (memo_.settings) return memo_.settings;
  const sh = sheet_(SH_SETTINGS), out = {};
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach((r) => { out[str_(r[0])] = r[1]; });
  return (memo_.settings = out);
}
function setSetting_(name, value) {
  const sh = sheet_(SH_SETTINGS);
  if (!sh) return;
  const v = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() : [];
  const i = v.findIndex((r) => str_(r[0]) === name);
  if (i >= 0) sh.getRange(i + 2, 2).setValue(value); else sh.appendRow([name, value]);
  delete memo_.settings;
}
// Поточна каденція: «авто» — за датами старту (навч. рік вересень → червень), або вручну I / II / III
const dayMonth_ = (v) => {
  if (v instanceof Date) return { d: v.getDate(), m: v.getMonth() + 1 };
  const x = str_(v).match(/^(\d{1,2})[.\/-](\d{1,2})/);
  return x ? { d: +x[1], m: +x[2] } : null;
};
const yearPos_ = (d, m) => ((m + 4) % 12) * 100 + d;  // вересень = 0 … серпень = 11
function cadByDate_(now) {
  const st = settings_(), t = now || new Date(), today = yearPos_(t.getDate(), t.getMonth() + 1);
  let cur = CADS[0];
  CADS.forEach((c) => {
    const dm = dayMonth_(st[SET_START(c)]) || dayMonth_(CAD_DEFAULT_START[c]);
    if (yearPos_(dm.d, dm.m) <= today) cur = c;
  });
  return cur;
}
const curCad_ = () => {
  const c = str_(settings_()[SET_CAD]).toUpperCase();
  return CADS.indexOf(c) >= 0 ? c : cadByDate_();
};

function log_(event, login, dev, type, details) {
  const sh = sheet_(SH_LOG);
  if (!sh) return;
  sh.appendRow([new Date(), event, safe_(login || ""), safe_(dev || ""), safe_(type || ""), safe_(String(details || "").slice(0, 300))]);
  const extra = sh.getLastRow() - 1 - MAX_LOG;
  if (extra > 50) sh.deleteRows(2, extra);
}

// ============================================================================
// Налаштування таблиці
// ============================================================================
function setup() {
  const ss = ss_();
  const make = (name, head) => {
    let sh = ss.getSheetByName(name);
    if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold"); sh.setFrozenRows(1); }
    return sh;
  };
  const p = make(SH_PEOPLE, P_HEAD);
  migratePeople_(p);
  p.hideColumns(P_HASH, 2);                                // хеш і відбиток — службові
  p.setColumnWidth(P_NAME, 220); p.setColumnWidth(P_ROLE, 150); p.setColumnWidth(P_LOGIN, 150); p.setColumnWidth(P_PASS, 170); p.setColumnWidth(P_WHERE, 320); p.setColumnWidth(P_STATE, 280);
  p.getRange(2, P_ROLE, 999, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ROLES, true).setAllowInvalid(false).build());
  p.getRange(2, P_F4UNTIL, 999, 1).setNumberFormat("dd.MM.yyyy HH:mm");
  p.setFrozenColumns(1);
  make(SH_DEVICES, D_HEAD).hideColumns(D_SESSION);
  make(SH_LOG, L_HEAD);
  const s = make(SH_SETTINGS, ["Параметр", "Значення"]);
  const was = str_(settings_()[SET_CAD]);
  if (!was || was === CADS[0] && !settings_().hasOwnProperty(SET_START(CADS[0]))) setSetting_(SET_CAD, CAD_AUTO);
  CADS.forEach((c) => { if (!settings_().hasOwnProperty(SET_START(c))) setSetting_(SET_START(c), "'" + CAD_DEFAULT_START[c]); });
  [SET_EDGE_URL, SET_EDGE_STATE].forEach((k) => { if (!settings_().hasOwnProperty(k)) setSetting_(k, ""); });
  Object.keys(LV_SET).forEach((k) => { if (!settings_().hasOwnProperty(LV_SET[k])) setSetting_(LV_SET[k], ""); });   // Live.gs
  setupRecords_();                                                                                                      // Records.gs
  setupPush_();                                                                                                         // Push.gs
  setupImport_();                                                                                                       // Import.gs
  const cadRow = s.getRange(2, 1, Math.max(1, s.getLastRow() - 1), 1).getValues().findIndex((r) => str_(r[0]) === SET_CAD) + 2;
  s.getRange(cadRow, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([CAD_AUTO].concat(CADS), true).setHelpText("авто — за датами старту нижче; I / II / III — вручну").build());
  s.setColumnWidth(1, 260); s.setColumnWidth(2, 420);
  CADS.forEach(buildCad_);
  PROPS.setProperty("cad", curCad_());
  ["Аркуш1", "Sheet1"].forEach((n) => { const sh = ss.getSheetByName(n); if (sh && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh); });
  const have = ScriptApp.getProjectTriggers().map((x) => x.getHandlerFunction());
  if (have.indexOf("onAppEdit") < 0) ScriptApp.newTrigger("onAppEdit").forSpreadsheet(ss.getId()).onEdit().create();
  if (have.indexOf("onEdgeTick") < 0) ScriptApp.newTrigger("onEdgeTick").timeBased().everyMinutes(1).create();
  ensurePeople_();
  if (!str_(settings_()[SET_IMPORTED]) && lvIds_().site) importFromSite();                                             // дані сайту — один раз
}

// Випадний список імен з «Люди» — щоб у складі не було описок
const nameRule_ = () => SpreadsheetApp.newDataValidation().requireValueInRange(sheet_(SH_PEOPLE).getRange("A2:A"), true)
  .setAllowInvalid(false).setHelpText("Вибери людину з аркуша «Люди»").build();

// Квадрат: заголовок на дві клітинки, ліворуч — місце, праворуч — ім'я
function block_(sh, r, c, title, labels, color, leads) {
  sh.getRange(r, c, 1, 2).merge().setValue(title).setBackground(color).setFontColor("#ffffff").setFontWeight("bold").setHorizontalAlignment("center");
  sh.getRange(r + 1, c, labels.length, 1).setValues(labels.map((x) => [x])).setBackground(COLOR.label).setFontColor("#5f6280");
  sh.getRange(r + 1, c + 1, labels.length, 1).setDataValidation(nameRule_());
  if (leads) sh.getRange(r + 1, c + 1, leads, 1).setBackground(COLOR.lead);
  sh.getRange(r, c, labels.length + 1, 2).setBorder(true, true, true, true, true, true, COLOR.line, SpreadsheetApp.BorderStyle.SOLID);
}
function widths_(sh, blocks) {
  sh.setColumnWidth(1, 24);
  for (let k = 0; k < blocks; k++) { sh.setColumnWidth(2 + k * 3, 150); sh.setColumnWidth(3 + k * 3, 200); sh.setColumnWidth(4 + k * 3, 24); }
}
// Капітани в Раді — ті самі люди, що й капітанки купок цієї каденції: клітинки лише показують купку
function linkCaptains_(sh) {
  for (let k = 0; k < CAPTAINS; k++) {
    const o = kupkaOrigin_(k), r = COUNCIL.r + 1 + C_CAP0 + k;
    sh.getRange(r, COUNCIL.c + 1).clearDataValidations().setFormula("=" + String.fromCharCode(64 + o.c + 1) + (o.r + 2))
      .setBackground(COLOR.label).setFontColor("#5f6280").setNote("Береться з купки праворуч — міняй капітанку там");
  }
}
// Аркуш каденції має нинішню розкладку? (старі версії — Рада без студадміна, купки окремим аркушем)
const isLayout_ = (sh) => str_(sh.getRange(COUNCIL.r + 1 + C_ADMIN, COUNCIL.c).getValue()) === "Студадмін тижня"
  && str_(sh.getRange(kupkaOrigin_(0).r + 1, kupkaOrigin_(0).c).getValue()) === "Ментор купки";
function buildCad_(cad) {
  const old = sheet_(cadSheet_(cad));
  if (old && isLayout_(old)) { linkCaptains_(old); return; }       // уже є — склад не чіпаємо
  if (old) old.setName(cadSheet_(cad) + " (стара розкладка)");     // нічого не видаляємо: перенеси імена й видали сам
  const sh = ss_().insertSheet(cadSheet_(cad));
  sh.getRange(1, 2).setValue("Каденція " + cad + " — склад").setFontWeight("bold").setFontSize(14);
  block_(sh, COUNCIL.r, COUNCIL.c, "Рада осередку", ["Голова ради осередку", "Студадмін тижня"]
    .concat(Array.from({ length: CAPTAINS }, (_, i) => "Капітанка · Купка " + (i + 1))), COLOR.council, 1);
  linkCaptains_(sh);
  for (let k = 0; k < KUPKY; k++) {
    const o = kupkaOrigin_(k);
    block_(sh, o.r, o.c, "Купка " + (k + 1), ["Ментор купки", "Капітанка"].concat(Array.from({ length: KUPKA_MEMBERS }, (_, i) => "Учасник " + (i + 1))), COLOR.kupka, 2);
  }
  DEPS.forEach((d, i) => {
    const o = depOrigin_(i);
    block_(sh, o.r, o.c, d[0], ["Ментор депу", d[1] || "Голова депу"].concat(Array.from({ length: DEP_WORKERS }, (_, k) => "Працівник " + (k + 1))), COLOR.dep, 2);
  });
  widths_(sh, GRID_COLS);
  sh.setHiddenGridlines(true);
}

// ============================================================================
// Склад: хто де в поточній каденції (+ купки)
// rank — щоб головною посадою людини була найвища: голова РО → капітанка купки (вона ж у Раді) → ментор → голова депу → студадмін → працівник → учасник
// ============================================================================
const roleName_ = (label) => str_(label).replace(/\s+\d+$/, "");
function readBlock_(vals, r, c, count, where, kind, rankOf, out) {
  const title = where === null ? "" : str_((vals[r - 1] || [])[c - 1]) || where;
  for (let i = 0; i < count; i++) {
    const row = vals[r + i] || [], name = str_(row[c]);           // r+1+i (1-based) → індекс r+i
    if (!name) continue;
    (out[name] = out[name] || []).push({ kind, where: title, role: roleName_(row[c - 1]) || "—", rank: rankOf(i) });
  }
}
function positions_() {
  if (memo_.pos) return memo_.pos;
  const cad = curCad_(), byName = {};
  const sh = sheet_(cadSheet_(cad));
  if (sh) {
    const rows = DEP_R0 + Math.ceil(DEPS.length / GRID_COLS) * (DEP_H + 2), cols = 1 + GRID_COLS * 3;
    const v = sh.getRange(1, 1, rows, cols).getValues();
    readBlock_(v, COUNCIL.r, COUNCIL.c, 2, null, "council", (i) => (i === C_HEAD ? 1 : 5), byName);   // капітанки — з купок нижче
    for (let k = 0; k < KUPKY; k++) { const o = kupkaOrigin_(k); readBlock_(v, o.r, o.c, 2 + KUPKA_MEMBERS, "Купка " + (k + 1), "kupka", (i) => (i === 0 ? 3 : i === 1 ? 2 : 7), byName); }
    DEPS.forEach((d, i) => { const o = depOrigin_(i); readBlock_(v, o.r, o.c, 2 + DEP_WORKERS, d[0], "dep", (k) => (k === 0 ? 3 : k === 1 ? 4 : 6), byName); });
  }
  Object.keys(byName).forEach((n) => byName[n].sort((a, b) => a.rank - b.rank));
  return (memo_.pos = { cad, byName });
}
const posText_ = (p) => (p.where ? p.where + " · " + p.role : p.role);
const roleOf_ = (rec, pos) => (pos && pos.length ? pos[0].role : rec.admin ? "Адмін" : rec.role || "Учасник");

// ============================================================================
// Люди
// ============================================================================
function people_() {
  if (memo_.people) return memo_.people;
  const sh = sheet_(SH_PEOPLE), byLogin = {}, list = [];
  const n = sh ? sh.getLastRow() - 1 : 0;
  if (n > 0) sh.getRange(2, 1, n, P_HEAD.length).getValues().forEach((r, i) => {
    const login = cleanLogin_(r[P_LOGIN - 1]), name = str_(r[P_NAME - 1]), hash = str_(r[P_HASH - 1]);
    if (!login || !name || !hash || byLogin[login]) return;          // перший рядок з логіном — справжній, дублікати не діють
    const lim = Number(r[P_LIMIT - 1]);
    const until = r[P_F4UNTIL - 1], ban = r[P_F4BAN - 1] === true && (!(until instanceof Date) || until.getTime() > Date.now());
    const rec = { row: i + 2, login, name, hash, fp: str_(r[P_FP - 1]), ok: r[P_ACCESS - 1] === true, admin: r[P_ADMIN - 1] === true,
                  role: ROLES.indexOf(str_(r[P_ROLE - 1])) >= 0 ? str_(r[P_ROLE - 1]) : ROLES[0], f4ban: ban, f4banUntil: ban && until instanceof Date ? until : null,
                  limit: lim > 0 ? Math.floor(lim) : DEFAULT_LIMIT };
    byLogin[login] = rec; list.push(rec);
  });
  return (memo_.people = { sheet: sh, byLogin, list });
}
const peopleChanged_ = () => { delete memo_.people; edgeDirty_(); };

// «Люди» старої розкладки (без «Ролі» й бану F4) — переставляємо колонки на нові місця, дані не губляться
function migratePeople_(sh) {
  const head = sh.getRange(1, 1, 1, P_OLD_HEAD.length).getValues()[0].map(str_);
  if (head.join("|") !== P_OLD_HEAD.join("|")) return false;
  const n = Math.max(0, sh.getLastRow() - 1);
  const rows = n ? sh.getRange(2, 1, n, P_OLD_HEAD.length).getValues() : [];
  const out = rows.map((r) => { const x = P_HEAD.map(() => ""); r.forEach((v, j) => { x[P_OLD_TO_NEW[j] - 1] = v; }); x[P_ROLE - 1] = ROLES[0]; x[P_F4BAN - 1] = false; return x; });
  sh.getRange(1, 1, 1, P_HEAD.length).setValues([P_HEAD]).setFontWeight("bold");
  if (n) { sh.getRange(2, 1, n, P_HEAD.length).clearDataValidations(); sh.getRange(2, 1, n, P_HEAD.length).setValues(out); }
  return true;
}

// Після кожної правки в «Люди»: логін, пароль, галочки, «Де зараз», «Стан»
function ensurePeople_() {
  const sh = sheet_(SH_PEOPLE);
  const n = sh ? sh.getLastRow() - 1 : 0;
  if (n < 1) return;
  const rows = sh.getRange(2, 1, n, P_HEAD.length).getValues();
  const seenLogin = {}, seenName = {}, dropped = [], live = {}, pos = positions_().byName;
  rows.forEach((r, i) => {
    const row = i + 2, name = str_(r[P_NAME - 1]), raw = str_(r[P_LOGIN - 1]), state = [];
    if (!name && !raw) { r[P_STATE - 1] = r[P_WHERE - 1] = ""; return; }
    const login = cleanLogin_(raw);
    r[P_LOGIN - 1] = login;
    if (raw && raw.toLowerCase() !== login) state.push("логін виправлено: лише латиниця, цифри, . _ -");
    if (!name) state.push("впиши ім'я");
    else if (seenName[name]) state.push("⚠️ таке ім'я вже є в рядку " + seenName[name] + " — у складі їх не розрізнити");
    else seenName[name] = row;
    if (!login) { state.push("впиши логін — тоді з'явиться пароль"); r[P_STATE - 1] = state.join(" · "); r[P_WHERE - 1] = ""; return; }
    if (seenLogin[login]) { state.push("⚠️ логін «" + login + "» уже є в рядку " + seenLogin[login] + " — цей рядок не діє"); r[P_STATE - 1] = state.join(" · "); return; }
    seenLogin[login] = row; live[row] = true;
    // новий обліковий запис (ще без пароля) — доступ відкрито; далі галочку ставиш і знімаєш ти
    if (typeof r[P_ACCESS - 1] !== "boolean" || !str_(r[P_HASH - 1])) r[P_ACCESS - 1] = true;
    if (typeof r[P_ADMIN - 1] !== "boolean") r[P_ADMIN - 1] = false;
    if (!(Number(r[P_LIMIT - 1]) > 0)) r[P_LIMIT - 1] = DEFAULT_LIMIT;
    if (ROLES.indexOf(str_(r[P_ROLE - 1])) < 0) r[P_ROLE - 1] = ROLES[0];
    if (typeof r[P_F4BAN - 1] !== "boolean") r[P_F4BAN - 1] = false;

    // Пароль
    const vis = str_(r[P_PASS - 1]), hash = str_(r[P_HASH - 1]), fp = str_(r[P_FP - 1]);
    let pw = null, why = "";
    if (r[P_NEWPASS - 1] === true) { pw = genPass_(); why = "новий (галочка)"; }
    else if (!hash) { pw = !isStatus_(vis) ? vis : genPass_(); why = !isStatus_(vis) ? "заданий вручну" : "згенеровано"; }
    else if (!isStatus_(vis) && fp_(hash, vis) !== fp) { pw = vis; why = "змінено вручну"; }
    else if (!vis) { r[P_PASS - 1] = fp ? "⚠️ очищено — постав галочку «Новий пароль»" : ISSUED; }
    if (pw !== null && pw.length < PW_MIN && why !== "згенеровано" && why !== "новий (галочка)") {
      state.push("⚠️ пароль закороткий (мін. " + PW_MIN + ")" + (hash ? " — діє попередній" : " — згенеровано інший"));
      if (hash) { r[P_PASS - 1] = fp ? "⚠️ закороткий — діє попередній" : ISSUED; pw = null; }
      else { pw = genPass_(); why = "згенеровано"; }
    }
    if (pw !== null) {
      pw = pw.slice(0, 64);
      const h = makeHash_(pw);
      r[P_HASH - 1] = h; r[P_FP - 1] = fp_(h, pw); r[P_PASS - 1] = pw;
      if (hash) dropped.push(login);
      log_("Пароль: " + why, login, "", "", "");
    }
    r[P_NEWPASS - 1] = false;
    if (r[P_FP - 1]) state.push("передай пароль людині — після першого входу він сховається");
    if (r[P_ACCESS - 1] === false) state.push("доступ закрито");
    r[P_STATE - 1] = state.join(" · ");
    r[P_WHERE - 1] = (pos[name] || []).map(posText_).join("; ");
  });
  sh.getRange(2, 1, n, P_HEAD.length).setValues(rows.map((r) => r.map((v, j) => (typeof v === "string" ? safe_(v) : v))));
  rows.forEach((r, i) => {
    if (live[i + 2]) [P_NEWPASS, P_ACCESS, P_ADMIN, P_F4BAN].forEach((c) => sh.getRange(i + 2, c).insertCheckboxes());
  });
  peopleChanged_();
  if (dropped.length) dropDevices_((d) => dropped.indexOf(d.login) >= 0, "новий пароль");
  countDevices_();
}
// Лише «Де зараз» — після правок складу або зміни каденції
function writeWhere_() {
  delete memo_.pos;
  const sh = sheet_(SH_PEOPLE), n = sh ? sh.getLastRow() - 1 : 0;
  if (n < 1) return;
  const pos = positions_().byName;
  const names = sh.getRange(2, P_NAME, n, 1).getValues();
  sh.getRange(2, P_WHERE, n, 1).setValues(names.map((r) => [str_(r[0]) ? (pos[str_(r[0])] || []).map(posText_).join("; ") : ""]));
  edgeDirty_();
}

// ============================================================================
// Пристрої й сесії
// ============================================================================
function devices_() {
  if (memo_.devices) return memo_.devices;
  const sh = sheet_(SH_DEVICES), rows = [], bySession = {};
  const n = sh ? sh.getLastRow() - 1 : 0;
  if (n > 0) sh.getRange(2, 1, n, D_HEAD.length).getValues().forEach((r, i) => {
    const d = { row: i + 2, login: cleanLogin_(r[D_LOGIN - 1]), type: r[D_TYPE - 1], seen: r[D_SEEN - 1], dev: str_(r[D_DEV - 1]), session: str_(r[D_SESSION - 1]) };
    if (!d.login || !d.session) return;
    rows.push(d); bySession[d.session] = d;
  });
  return (memo_.devices = { sheet: sh, rows, bySession });
}
const devicesChanged_ = () => { delete memo_.devices; edgeDirty_(); };
const stale_ = (d) => d.seen instanceof Date && Date.now() - d.seen.getTime() > SESSION_IDLE_DAYS * 864e5;

// Новий вхід із пристрою: той самий логін + пристрій — старий код сесії замінюється новим
function openSession_(rec, dev, type, ua, why) {
  const devs = devices_(), sh = devs.sheet;
  const same = dev && devs.rows.find((d) => d.login === rec.login && d.dev === dev);
  if (!same && devs.rows.filter((d) => d.login === rec.login).length >= rec.limit) return null;
  const session = newToken_(), now = new Date();
  if (same) sh.getRange(same.row, D_SEEN, 1, 4).setValues([[now, false, safe_(dev), session]]);
  else { sh.appendRow([rec.login, safe_(type), safe_(ua), now, now, false, safe_(dev), session]); sh.getRange(sh.getLastRow(), D_LOGOUT).insertCheckboxes(); }
  devicesChanged_();
  countDevices_();
  log_(same ? "Вхід" : "Вхід · новий пристрій", rec.login, dev, type, why);
  return session;
}
function dropDevices_(test, why) {
  const devs = devices_(), sh = devs.sheet;
  devs.rows.filter(test).sort((a, b) => b.row - a.row).forEach((d) => { sh.deleteRow(d.row); log_("Вихід з пристрою", d.login, d.dev, d.type, why); });
  devicesChanged_();
}
function countDevices_() {
  const p = people_(), cnt = {};
  devices_().rows.forEach((d) => { cnt[d.login] = (cnt[d.login] || 0) + 1; });
  p.list.forEach((r) => p.sheet.getRange(r.row, P_DEVS).setValue(cnt[r.login] || 0));
}
function who_(token) {
  token = cleanToken_(token);
  if (!token) return null;
  const d = devices_().bySession[token];
  if (!d || stale_(d)) return null;
  const rec = people_().byLogin[d.login];
  if (!rec || !rec.ok) return null;
  if (!(d.seen instanceof Date) || Date.now() - d.seen.getTime() > SEEN_EVERY_MS) {
    try { devices_().sheet.getRange(d.row, D_SEEN).setValue(new Date()); } catch (e) {}
  }
  return rec;
}
// Хто людина: ім'я, головна посада, усі посади поточної каденції й купка
function profile_(rec) {
  const p = positions_(), mine = p.byName[rec.name] || [];
  return { login: rec.login, name: rec.name, role: roleOf_(rec, mine), kind: rec.role, admin: rec.admin, cad: p.cad, pos: mine.map(posText_) };
}
const whoJson_ = (rec) => (rec ? Object.assign({ who: "ok" }, profile_(rec)) : { who: "none" });

// Дані застосунку: «home» (хто ти) + розділи сайту з робочих таблиць (Live.gs, лише читання)
function data_(rec) {
  if (!rec) return { home: { ok: false, auth: false } };
  return Object.assign({ home: Object.assign({ ok: true }, profile_(rec)) }, lvShared_(), lvPersonal_(rec.name));
}

// ============================================================================
// Веб-застосунок
// ============================================================================
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.check || p.all) {
    const rec = who_(p.token), res = Object.assign({ ok: true, v: Date.now() }, whoJson_(rec));
    if (p.all) res.data = data_(rec);
    return json_(res);
  }
  // бібліотека (assets/library.js сайту): хто що взяв — лише тим, хто ввійшов
  if (p.token) {
    const rec = who_(p.token);
    if (!rec) return json_({ ok: true, loans: {}, students: [], catalog: null });
    const pp = lvPeople_();
    return json_({ ok: true, loans: twLoans_(), students: pp.heads.concat(pp.mentors, pp.students), catalog: null });
  }
  return json_({ ok: true, app: "ual-app", test: true });
}

function doPost(e) {
  let d = {};
  try { d = JSON.parse(e.postData.contents || "{}"); } catch (err) { return json_({ ok: false, error: "Некоректний запит" }); }
  const dev = cleanDev_(d.device), ua = String(d.ua || "").slice(0, 60), type = typeOf_(d);
  if (!dev) return json_({ ok: false, error: "Немає коду пристрою — онови сторінку" });

  if (d.action === "logout") {
    const s = devices_().bySession[cleanToken_(d.token)];
    if (s) { const lock = LockService.getScriptLock(); if (lock.tryLock(15000)) { try { dropDevices_((x) => x.session === s.session, "людина вийшла"); countDevices_(); } finally { lock.releaseLock(); } } }
    return json_({ ok: true });
  }
  if (d.action === "login") {
    if (throttle_("dev:" + dev, 20, 900)) return json_({ ok: false, error: "Забагато спроб з цього пристрою — зачекай 15 хвилин" });
    const pw = typeof d.password === "string" ? d.password.slice(0, 128) : "";
    if (!pw) return json_({ ok: false, error: BAD_LOGIN });
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return json_({ ok: false, error: "Сервер зайнятий — спробуй ще раз за хвилинку" });
    try { return json_(login_(d, pw, dev, type, ua)); }
    catch (err) { log_("Помилка", "", dev, type, err.message); return json_({ ok: false, error: "Помилка сервера, спробуй ще раз" }); }
    finally { lock.releaseLock(); }
  }
  if (d.action === "view") return json_({ ok: true });
  if (d.action === "ack") { const rec = who_(d.token); return json_(rec ? pushAck_(rec, d) : { ok: false, auth: false, error: "Спершу увійди" }); }
  const pn = panelPost_(d, dev);                       // панель менторів і адмінів (Panel.gs)
  if (pn) return json_(pn);
  // Запис F4 і книжок — лише в тестові таблиці (Records.gs). У робочі таблиці — ніколи.
  const tw = twPost_(d, dev);
  if (tw) return json_(tw);
  return json_({ ok: false, error: "Невідома дія" });
}

const BAD_LOGIN = "Невірний логін або пароль";
function login_(d, pw, dev, type, ua) {
  const login = cleanLogin_(d.login);
  if (!login) return { ok: false, error: BAD_LOGIN };
  if (fails_("l:" + login) >= LOGIN_FAILS) return { ok: false, error: "Забагато невдалих спроб для цього логіна — зачекай 15 хвилин" };
  const rec = people_().byLogin[login];
  const stored = rec ? rec.hash.split("$") : ["s2", "0000000000000000", "x"];     // і для неіснуючого логіна рахуємо хеш — час той самий
  const good = !!rec && stored.length === 3 && same_(pwHash_(stored[1], pw), stored[2]);
  if (!good || !rec.ok) {
    failInc_("l:" + login);
    log_("Невдалий вхід", login, dev, type, !rec ? "немає такого логіна" : !rec.ok ? "доступ закрито" : "невірний пароль");
    return { ok: false, error: rec && good && !rec.ok ? "Доступ закрито. Звернись до адміністратора." : BAD_LOGIN };
  }
  failClear_("l:" + login);
  const token = openSession_(rec, dev, type, ua, "логін і пароль");
  if (!token) return { ok: false, limit: true, error: "У тебе вже " + rec.limit + " пристр. — це ліміт. Вийди на одному з них або попроси адміністратора." };
  if (rec.fp) {                                                          // перший вхід — пароль у таблиці ховаємо
    people_().sheet.getRange(rec.row, P_PASS).setValue(ISSUED);
    people_().sheet.getRange(rec.row, P_FP).setValue("");
    const st = people_().sheet.getRange(rec.row, P_STATE);
    st.setValue(str_(st.getValue()).replace(/ ?·? ?передай пароль людині[^·]*/, "").replace(/^ · /, ""));
    peopleChanged_();
  }
  return Object.assign({ ok: true, token }, profile_(rec));
}

// ============================================================================
// Ручні правки в таблиці (встановлюваний тригер onAppEdit)
// ============================================================================
function onAppEdit(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet(), name = sh.getName();
  delete memo_.settings; delete memo_.people; delete memo_.devices; delete memo_.pos;
  if (name === SH_PEOPLE) ensurePeople_();
  else if (CADS.some((c) => cadSheet_(c) === name) || name === SH_SETTINGS) writeWhere_();
  if (name === SH_PUSH && e.range.getColumn() <= PU_SEND && e.range.getLastColumn() >= PU_SEND) {   // ☑ «Надіслати» — розсилка
    for (let r = Math.max(2, e.range.getRow()); r <= e.range.getLastRow(); r++) if (sh.getRange(r, PU_SEND).getValue() === true) pushRow_(r);
    return;
  }
  if (name === SH_DEVICES && e.range.getColumn() <= D_LOGOUT && e.range.getLastColumn() >= D_LOGOUT) {
    dropDevices_((d) => sh.getRange(d.row, D_LOGOUT).getValue() === true, "адміністратор");
    countDevices_();
  }
  edgeDirty_();
}

// ============================================================================
// Швидкий сервер (Cloudflare Worker ual-app-edge, папка edge/)
// Знімок: сесії (лише SHA-256), хто є хто, дані розділів. Адреса з «Налаштувань» запам'ятовується при першому
// знімку; змінили в таблиці — знімок іде на стару, доки не запустиш edgeTrustUrl() у редакторі.
// ============================================================================
const EDGE_BEAT_MIN = 20;
function edgeDirty_() { try { cache_().put("edgeDirty", "1", 21600); } catch (e) {} }
function edgeConf_() {
  const url = String(settings_()[SET_EDGE_URL] || "").trim().replace(/\/+$/, ""), key = PROPS.getProperty("EDGE_SECRET");
  if (!/^https:\/\//.test(url) || !key) return null;
  const pinned = PROPS.getProperty("EDGE_URL");
  if (!pinned) { PROPS.setProperty("EDGE_URL", url); return { url, key }; }
  return pinned === url ? { url, key } : { url: pinned, key, changed: url };
}
function edgeTrustUrl() {
  const url = String(settings_()[SET_EDGE_URL] || "").trim().replace(/\/+$/, "");
  if (!/^https:\/\//.test(url)) { Logger.log("У «" + SET_EDGE_URL + "» немає адреси https://…"); return; }
  PROPS.setProperty("EDGE_URL", url);
  Logger.log("✅ Нова адреса прийнята: " + url);
  edgePush_(true);
}
// Секрет показується повністю лише щойно створений (журнал бачать усі редактори проєкту)
function edgeSecret() {
  const key = PROPS.getProperty("EDGE_SECRET");
  if (key) { Logger.log("EDGE_SECRET уже є (" + key.slice(0, 4) + "…). Новий: edgeSecretNew()"); return; }
  return edgeSecretNew();
}
function edgeSecretNew() {
  const key = newToken_() + newToken_();
  PROPS.setProperty("EDGE_SECRET", key);
  Logger.log("EDGE_SECRET = " + key + "\nВстав його в ТЕСТОВИЙ Worker ual-app-edge (не в робочий ual-edge!):\ncd ~/Desktop/projects/ual-app/edge && npx wrangler secret put EDGE_SECRET\nWrangler має написати: Worker \"ual-app-edge\"");
  return key;
}
function edgeSnapshot_() {
  const t = people_(), pos = positions_(), sessions = {}, people = {};
  t.list.forEach((r) => { if (r.ok) { const p = pos.byName[r.name] || []; people[r.login] = { n: r.name, r: roleOf_(r, p), k: r.role, p: p.map(posText_), c: pos.cad, a: r.admin }; } });
  devices_().rows.forEach((d) => { if (people[d.login] && !stale_(d)) sessions[sha_(d.session)] = { l: d.login, d: d.dev }; });
  // розділи сайту: спільні — один раз, особисті (учасники, F4) — у кожної людини
  t.list.forEach((r) => { if (people[r.login]) people[r.login].x = lvPersonal_(r.name); });
  return { v: Date.now(), sessions, people, shared: lvShared_(), remind: remindConf_() };
}
function edgePush_(force) {
  const conf = edgeConf_();
  if (!conf) return "off";
  if (conf.changed) setSetting_(SET_EDGE_STATE, "⚠️ " + stamp_(new Date()) + " · адресу змінено на " + conf.changed.slice(0, 80) + " — знімок і далі йде на " + conf.url + ". Справжня зміна → edgeTrustUrl()");
  const snap = edgeSnapshot_(), body = JSON.stringify(snap);
  const hash = sha_(JSON.stringify(Object.assign({}, snap, { v: 0 })));
  if (!force && hash === PROPS.getProperty("edgeHash") && Date.now() - Number(PROPS.getProperty("edgeAt") || 0) < EDGE_BEAT_MIN * 60000) return "same";
  const r = UrlFetchApp.fetch(conf.url + "/snapshot", { method: "post", contentType: "application/json", payload: body,
    headers: { Authorization: "Bearer " + conf.key }, muteHttpExceptions: true });
  const ok = r.getResponseCode() === 200;
  if (ok) { PROPS.setProperty("edgeHash", hash); PROPS.setProperty("edgeAt", String(Date.now())); }
  if (!conf.changed || !ok) setSetting_(SET_EDGE_STATE, (ok ? "✅ " : "❌ ") + stamp_(new Date()) + (ok ? "" : " · " + r.getResponseCode()));
  return ok ? "sent" : "error";
}
function onEdgeTick() {
  const cad = curCad_();                                         // настала нова каденція — оновлюємо «Де зараз» і знімок
  if (PROPS.getProperty("cad") !== cad) { PROPS.setProperty("cad", cad); writeWhere_(); }
  if (!edgeConf_()) return;
  const c = cache_(), dirty = c.get("edgeDirty");
  if (!dirty && Date.now() - Number(PROPS.getProperty("edgeAt") || 0) < EDGE_BEAT_MIN * 60000) return;
  if (c.get("edgeBusy")) return;
  c.put("edgeBusy", "1", 240);
  try { c.remove("edgeDirty"); edgePush_(false); } finally { c.remove("edgeBusy"); }
}
