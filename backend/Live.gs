// УАЛ App — ТЕСТ. Дані з РОБОЧИХ таблиць сайту — ЛИШЕ ЧИТАННЯ.
//
// ⚠️ Цей файл НІЧОГО не пише в робочі таблиці. Увесь доступ до них — через одну функцію lvRows_ (getValues),
//    у ній немає жодного setValue / insertSheet / appendRow. Тест tests/backend-test.js це перевіряє.
//    Записи застосунку (книжки) — лише в тестову таблицю: Records.gs.
//    F4 у застосунку НЕМАЄ: воно лишається на основному сайті (своя таблиця, свої люди). Таблицю F4 цей скрипт не відкриває.
//
// Які таблиці — посилання (або ID) в «Налаштуваннях» тестової таблиці, рядки LV_SET нижче.
// Розклад — з аркуша «Розклад» робочої «УАЛ · Сайт»: туди його щопівгодини кладе робочий скрипт зі «Стежини».
// Токени «Стежини» тестовому скрипту НЕ потрібні (і не можна: токен одноразовий — спільний зламав би робочий сайт).
//
// Відповіді — того самого формату, що в робочого сайту (?all=1): сторінки сайту працюють у застосунку без змін.

const LV_SET = {
  lib: "Робоча таблиця «Бібліотека» (лише читання)",
  site: "Робоча таблиця «УАЛ · Сайт» (лише читання)",
};
const LV_TTL = 300;                                      // кеш читань, секунд
const LV_ROLE = { head: "Керівник осередку", mentor: "Ментор", admin: "Адмін", left: "Пішов(ла) з УАЛ", student: "Студент" };
const LV_TEST_ACCOUNT = "Тестовий акаунт";
const LV_SC_ITEM = "Пункт", LV_SC_DAYTITLE = "Назва дня", LV_SC_DAYS = 14;
const LV_DUTY = ["Черговий ментор", "Студ. адмін", "Чергові", "Нічний ментор", "Вихідний ментор"];
const LV_TAKEN = "Взято", LV_RETURNED = "Повернено";
const LV_C_DEPTS = ["Освіти", "Комунікацій", "Фізичного розвитку та безпеки", "Суспільний", "Експедицій і традицій", "Партнерств", "Комфорту і затишку"];
const LV_D_MENTOR = "Ментор департаменту", LV_D_MEMBER = "Учасник/ця", LV_D_LEADS = ["Голова департаменту", "Менеджер/ка департаменту"];
const LV_CAD_ROWS = DEP_R0 + Math.ceil(LV_C_DEPTS.length / GRID_COLS) * (DEP_H + 2), LV_CAD_COLS = 1 + GRID_COLS * 3;

const lvId_ = (v) => { const s = str_(v), m = s.match(/\/d\/([a-zA-Z0-9_-]{20,})/); return m ? m[1] : /^[a-zA-Z0-9_-]{20,}$/.test(s) ? s : ""; };
const lvDay_ = (d) => stamp_(d, "yyyy-MM-dd");
const lvDayObj_ = (k) => { const p = k.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
const lvNames_ = (v) => String(v == null ? "" : v).replace(/[ \t]+/g, " ").trim().split(/\s*[,;\n]\s*/).map((n) => n.trim()).filter(Boolean);
const lvDate_ = (v) => (v && typeof v === "object" && v.t ? new Date(v.t) : v);

// Які робочі таблиці підключено: { lib, site } → ID або ""
function lvIds_() {
  const st = settings_(), out = {};
  Object.keys(LV_SET).forEach((k) => { out[k] = lvId_(st[LV_SET[k]]); });
  return out;
}
const lvOn_ = () => !!lvIds_().site;

// ЄДИНИЙ доступ до робочих таблиць: значення рядків 2…(або firstRow…) аркуша. Лише getValues.
// Дати повертаються як { t: мс } (так їх можна покласти в кеш), читай через lvDate_.
function lvRows_(key, sheetName, cols, firstRow) {
  const id = lvIds_()[key];
  if (!id) return [];
  const ck = "lv:" + key + ":" + sheetName + ":" + cols + ":" + (firstRow || 2);
  if (memo_[ck]) return memo_[ck];
  try { const hit = cache_().get(ck); if (hit) return (memo_[ck] = JSON.parse(hit)); } catch (e) {}
  let rows = [];
  try {
    const ss = memo_["lvss:" + key] || (memo_["lvss:" + key] = SpreadsheetApp.openById(id));
    const sh = ss.getSheetByName(sheetName), r0 = firstRow || 2;
    if (sh && sh.getLastRow() >= r0) rows = sh.getRange(r0, 1, sh.getLastRow() - r0 + 1, cols).getValues()
      .map((r) => r.map((v) => (v instanceof Date ? { t: v.getTime() } : v)));
  } catch (err) {
    console.warn("Робоча таблиця " + key + " · " + sheetName + ": " + err.message);
    return [];
  }
  try { const s = JSON.stringify(rows); if (s.length < 95000) cache_().put(ck, s, LV_TTL); } catch (e) {}
  return (memo_[ck] = rows);
}
// Скинути кеш читань (функція для редактора скрипта: «дані з робочих таблиць — негайно»)
function liveRefresh() {
  const keys = [];
  [["site", "Налаштування", 2], ["site", "Люди", 2], ["site", "Розклад", 13], ["site", "Дні народження", 3],
   ["lib", "Журнал", 5]].forEach(([k, n, c]) => keys.push("lv:" + k + ":" + n + ":" + c + ":2"));
  ["I", "II", "III"].forEach((c) => keys.push("lv:site:Каденція " + c + ":" + LV_CAD_COLS + ":1"));
  try { cache_().removeAll(keys); } catch (e) {}
  edgeDirty_();
  Logger.log(lvOn_() ? "✅ Кеш скинуто — наступний знімок візьме свіжі дані з робочих таблиць" : "⚠️ Робочі таблиці не підключено: встав посилання в «Налаштування»");
}
// Перевірка підключення: запусти в редакторі скрипта
function liveCheck() {
  const ids = lvIds_();
  Object.keys(LV_SET).forEach((k) => {
    if (!ids[k]) { Logger.log("⚪ " + LV_SET[k] + ": не вказано"); return; }
    try { const ss = SpreadsheetApp.openById(ids[k]); Logger.log("✅ " + LV_SET[k] + ": «" + ss.getName() + "», аркушів " + ss.getSheets().length); }
    catch (e) { Logger.log("❌ " + LV_SET[k] + ": " + e.message); }
  });
}

// --- налаштування робочого сайту
function lvSettings_() {
  if (memo_.lvSet) return memo_.lvSet;
  const out = {};
  lvRows_("site", "Налаштування", 2).forEach((r) => { out[str_(r[0])] = r[1]; });
  return (memo_.lvSet = out);
}

// --- люди робочого сайту: ім'я → роль
function lvPeople_() {
  if (memo_.lvPeople) return memo_.lvPeople;
  const byName = {}, heads = [], mentors = [], students = [], left = [];
  lvRows_("site", "Люди", 2).forEach((r) => {
    const name = str_(r[0]);
    if (!name || byName[name]) return;
    const role0 = str_(r[1]), role = [LV_ROLE.mentor, LV_ROLE.head, LV_ROLE.admin, LV_ROLE.left].indexOf(role0) >= 0 ? role0 : LV_ROLE.student;
    byName[name] = { role };
    if (name === LV_TEST_ACCOUNT) return;
    if (role === LV_ROLE.left) left.push(name);
    else (role === LV_ROLE.head ? heads : role === LV_ROLE.mentor ? mentors : students).push(name);
  });
  return (memo_.lvPeople = { byName, heads, mentors, students, left });
}

// --- розклад: цей і наступний тиждень з аркуша «Розклад» (той самий формат, що на сайті)
function lvSchedule_() {
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12);
  const from = lvDay_(mon), to = lvDay_(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + LV_SC_DAYS - 1, 12)), days = {};
  const time = (v) => {
    v = lvDate_(v);
    if (v instanceof Date) return stamp_(v, "HH:mm");
    const m = str_(v).match(/^(\d{1,2})[:.\s](\d{2})/);
    return m ? (m[1].length === 1 ? "0" : "") + m[1] + ":" + m[2] : "";
  };
  const date = (v) => {
    v = lvDate_(v);
    if (v instanceof Date) return lvDay_(v);
    const m = str_(v).match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return m ? m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2) : "";
  };
  lvRows_("site", "Розклад", 13).map((r) => ({ d: date(r[0]), type: str_(r[1]) || LV_SC_ITEM, s: time(r[2]), e: time(r[3]), t: str_(r[4]), m: str_(r[5]), th: str_(r[6]),
    loc: str_(r[7]), who: str_(r[8]), n: str_(r[9]), out: r[10] === true }))
    .filter((x) => x.d >= from && x.d <= to && x.t)
    .sort((a, b) => a.d.localeCompare(b.d) || a.s.localeCompare(b.s))
    .forEach((x) => {
      const day = days[x.d] = days[x.d] || { title: "", duty: [], items: [] };
      if (x.type === LV_SC_DAYTITLE) day.title = x.t;
      else if (LV_DUTY.indexOf(x.type) >= 0) day.duty.push({ r: x.type, p: lvNames_(x.t) });
      else {
        const o = { s: x.s, t: x.t };
        if (x.e && x.e !== x.s) o.e = x.e;
        ["m", "th", "loc", "who", "n"].forEach((f) => { if (x[f]) o[f] = x[f]; });
        if (x.out) o.out = true;
        day.items.push(o);
      }
    });
  Object.keys(days).forEach((k) => days[k].duty.sort((a, b) => LV_DUTY.indexOf(a.r) - LV_DUTY.indexOf(b.r)));
  return { ok: true, today: lvDay_(now), from, to, days, markers: {}, at: "", f4: {} };   // хто на F4 — не показуємо: F4 на основному сайті
}

// --- учасники, дні народження
function lvMembers_(name) {
  const p = lvPeople_(), me = p.byName[name];
  return { ok: true, name, role: me ? me.role : LV_ROLE.student, heads: p.heads, mentors: p.mentors, students: p.students, left: p.left };
}
function lvBdays_() {
  const people = lvRows_("site", "Дні народження", 3).map((r) => ({ n: String(r[0]).replace(/\s+/g, " ").trim(), d: Number(r[1]) || 0, m: Number(r[2]) || 0 }))
    .filter((x) => x.n).map((x) => (x.d >= 1 && x.d <= 31 && x.m >= 1 && x.m <= 12 ? x : { n: x.n, d: 0, m: 0 }));
  return { ok: true, people };
}

// --- склад самоврядування з робочих аркушів «Каденція I/II/III» (розкладка та сама, що й тут)
function lvCouncil_() {
  const grids = CADS.map((c) => { const v = lvRows_("site", "Каденція " + c, LV_CAD_COLS, 1); return v.length ? v : null; });
  const cell = (v, r, c) => ((v && v[r - 1]) || [])[c - 1];
  const rows = [], at = {};
  const add = (role, where, i, names) => {
    const k = role + "|" + where;
    if (!at[k]) { at[k] = { role, where, c: [[], [], []] }; rows.push(at[k]); }
    names.forEach((n) => { if (at[k].c[i].indexOf(n) < 0) at[k].c[i].push(n); });
  };
  grids.forEach((v, i) => {
    add("Голова РО", "", i, v ? lvNames_(cell(v, COUNCIL.r + 1 + C_HEAD, COUNCIL.c + 1)) : []);
    add("Студадмін", "цього тижня", i, v ? lvNames_(cell(v, COUNCIL.r + 1 + C_ADMIN, COUNCIL.c + 1)) : []);
  });
  grids.forEach((v, i) => {
    if (!v) return;
    for (let k = 0; k < KUPKY; k++) {
      const o = kupkaOrigin_(k), title = str_(cell(v, o.r, o.c)) || "Купка " + (k + 1);
      add("Капітан", title, i, lvNames_(cell(v, o.r + 2, o.c + 1)));
      add("Ментор купки", title, i, lvNames_(cell(v, o.r + 1, o.c + 1)));
      let m = [];
      for (let j = 0; j < KUPKA_MEMBERS; j++) m = m.concat(lvNames_(cell(v, o.r + 3 + j, o.c + 1)));
      add("Склад купки", title, i, m);
    }
  });
  const depts = [];
  LV_C_DEPTS.forEach((d, k) => {
    const o = depOrigin_(k), lead = d === "Експедицій і традицій" ? LV_D_LEADS[1] : LV_D_LEADS[0];
    const r3 = [{ dept: d, role: LV_D_MENTOR, c: [[], [], []] }, { dept: d, role: lead, c: [[], [], []] }, { dept: d, role: LV_D_MEMBER, c: [[], [], []] }];
    grids.forEach((v, i) => {
      if (!v) return;
      r3[0].c[i] = lvNames_(cell(v, o.r + 1, o.c + 1));
      r3[1].c[i] = lvNames_(cell(v, o.r + 2, o.c + 1));
      for (let j = 0; j < DEP_WORKERS; j++) r3[2].c[i] = r3[2].c[i].concat(lvNames_(cell(v, o.r + 3 + j, o.c + 1)));
    });
    depts.push(...r3);
  });
  // поточна каденція — як на робочому сайті (вручну або за датами з його «Налаштувань»)
  const st = lvSettings_(), manual = str_(st["Поточна каденція"]).toUpperCase();
  let cur = CADS.indexOf(manual);
  if (cur < 0) {
    const t = new Date(), today = yearPos_(t.getDate(), t.getMonth() + 1);
    cur = 0;
    CADS.forEach((c, i) => { const dm = dayMonth_(st["Старт каденції " + c]) || dayMonth_(CAD_DEFAULT_START[c]); if (yearPos_(dm.d, dm.m) <= today) cur = i; });
  }
  return { ok: true, rows, depts, leads: LV_D_LEADS, member: LV_D_MEMBER, mentor: LV_D_MENTOR, cur };
}

// Спільні розділи (однакові для всіх) і особисті (за іменем) — для ?all=1 і знімка Worker'а
function lvShared_() {
  if (!lvOn_()) return {};
  const out = {};
  [["schedule", lvSchedule_], ["bdays", lvBdays_], ["council", lvCouncil_]].forEach(([k, fn]) => {
    try { out[k] = fn(); } catch (err) { out[k] = { ok: false, error: "Помилка: " + err.message }; }
  });
  return out;
}
function lvPersonal_(name) {
  if (!lvOn_()) return {};
  const out = {};
  [["members", lvMembers_]].forEach(([k, fn]) => {
    try { out[k] = fn(name); } catch (err) { out[k] = { ok: false, error: "Помилка: " + err.message }; }
  });
  return out;
}
