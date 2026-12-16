// УАЛ App — ТЕСТ. Панель менторів і адмінів у застосунку.
//
// Хто бачить: «Ментор», «Керівник осередку» (колонка «Роль» у «Людях») і всі з галочкою «Адмін».
//   • Заявки F4 — дозволити / відмовити з коментарем (пишеться в «Рішення» таблиці F4; студент отримує сповіщення).
//   • Оголошення — повідомлення або загальна збірка (рядок у «Розсилках», як із таблиці); хто відповів «Я йду».
//   • Люди — бан F4 (ментори й адміни); роль, новий пароль, закрити / відкрити доступ — лише адміни.
// Усе, що робиться з панелі, видно й у таблицях, і навпаки: панель — інший вхід до тих самих аркушів.

const STAFF_ROLES = ["Ментор", "Керівник осередку"];
const isStaff_ = (rec) => !!rec && (rec.admin || STAFF_ROLES.indexOf(rec.role) >= 0);
const PN_ACTS = ["panel", "pSend", "pF4", "pPerson"];

function panelPost_(d, dev) {
  const act = String(d.action || "");
  if (PN_ACTS.indexOf(act) < 0) return null;
  const rec = who_(d.token);
  if (!rec) return { ok: false, auth: false, error: "Спершу увійди" };
  if (!isStaff_(rec)) return { ok: false, error: "Панель — лише для менторів і адмінів" };
  if (act === "panel") return panelData_(rec);
  if (!twF4Sheet_() || !sheet_(TW_LOG)) setupRecords_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: "Сервер зайнятий — спробуй ще раз за хвилинку" };
  try {
    const r = act === "pSend" ? pnSend_(rec, d) : act === "pF4" ? pnF4_(rec, d) : pnPerson_(rec, d);
    if (r.ok) log_("Панель: " + act, rec.login, dev, "", r.log || "");
    delete r.log;
    return r.ok ? Object.assign(panelData_(rec), r) : r;
  } catch (err) {
    log_("Помилка", rec.login, dev, "", act + ": " + err.message);
    return { ok: false, error: "Помилка: " + err.message };
  } finally { lock.releaseLock(); }
}

// Усе для панелі одним запитом
function panelData_(rec) {
  delete memo_.twF4; delete memo_.people;
  const today = lvDay_(new Date()), soon = lvDay_(new Date(Date.now() + 14 * 864e5));
  const f4 = twF4Rows_().map((r) => ({ id: r.id, name: r.name, date: lvDay_(r.date), reason: r.reason, status: r.status, comment: r.comment, report: r.report }))
    .filter((r) => r.status !== LV_F4.cancel && (r.status === LV_F4.wait ? r.date >= today : r.date >= today && r.date <= soon))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const P = sheet_(SH_PEOPLE), n = P ? P.getLastRow() - 1 : 0, raw = n > 0 ? P.getRange(2, 1, n, P_HEAD.length).getValues() : [];
  const people = [];
  raw.forEach((r) => {
    const login = cleanLogin_(r[P_LOGIN - 1]), name = str_(r[P_NAME - 1]);
    if (!login || !name || !str_(r[P_HASH - 1]) || name === LV_TEST_ACCOUNT) return;
    const until = r[P_F4UNTIL - 1], ban = r[P_F4BAN - 1] === true && (!(until instanceof Date) || until.getTime() > Date.now());
    const o = { login, name, role: ROLES.indexOf(str_(r[P_ROLE - 1])) >= 0 ? str_(r[P_ROLE - 1]) : ROLES[0], admin: r[P_ADMIN - 1] === true,
      ok: r[P_ACCESS - 1] === true, f4ban: ban, f4until: ban && until instanceof Date ? lvDay_(until) : "", devs: Number(r[P_DEVS - 1]) || 0 };
    if (!rec.admin) delete o.devs;
    people.push(o);
  });
  people.sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const S = sheet_(SH_PUSH), sends = [];
  const last = S ? lastFilled_(S, PU_TITLE) : 1;          // getLastRow рахує й порожні галочки до 1000-го рядка
  if (last > 1) {
    const from = Math.max(2, last - 7);
    S.getRange(from, 1, last - from + 1, PU_HEAD.length).getValues().reverse().forEach((v) => {
      if (!str_(v[PU_TITLE - 1])) return;
      sends.push({ at: v[PU_AT - 1] instanceof Date ? stamp_(v[PU_AT - 1]) : "", to: str_(v[PU_TO - 1]) || PU_ALL, title: str_(v[PU_TITLE - 1]),
        body: str_(v[PU_BODY - 1]), urgent: v[PU_URGENT - 1] === true, state: str_(v[PU_STATE - 1]), ack: str_(v[PU_ACK - 1]).split(/\s*,\s*/).filter(Boolean) });
    });
  }
  return { ok: true, admin: rec.admin, me: rec.name, roles: ROLES, f4, people, sends };
}

// --- Оголошення / загальна збірка: новий рядок «Розсилок» і одразу надіслати
function pnSend_(rec, d) {
  const title = str_(d.title).slice(0, 80), body = str_(d.body).slice(0, 600), urgent = d.urgent === true;
  if (title.length < 2) return { ok: false, error: "Напиши заголовок" };
  let to = PU_ALL;
  if (Array.isArray(d.to) && d.to.length) {
    const p = people_(), names = d.to.slice(0, 300).map((l) => p.byLogin[cleanLogin_(l)]).filter(Boolean).map((x) => x.name);
    if (!names.length) return { ok: false, error: "Обери, кому надіслати" };
    to = names.join(", ");
  }
  const sh = sheet_(SH_PUSH) || (setupPush_(), sheet_(SH_PUSH));
  const row = Math.max(2, lastFilled_(sh, PU_TITLE) + 1);
  sh.getRange(row, 1, 1, PU_SEND).setValues([[new Date(), to, safe_(title), safe_(body), urgent, true]]);
  pushRow_(row);
  const state = str_(sh.getRange(row, PU_STATE).getValue());
  if (!/^✅/.test(state)) return { ok: false, error: state.replace(/^[❌⚠️\s]+/, "") || "Не вдалося надіслати" };
  return { ok: true, sent: state, log: (urgent ? "збірка: " : "") + title };
}
// Останній непорожній рядок колонки (галочки «Розсилок» стоять до 1000-го рядка — getLastRow їх рахує)
function lastFilled_(sh, col) {
  const n = sh.getLastRow();
  if (n < 2) return 1;
  const v = sh.getRange(2, col, n - 1, 1).getValues();
  for (let i = v.length - 1; i >= 0; i--) if (str_(v[i][0])) return i + 2;
  return 1;
}

// --- Рішення по заявці F4
function pnF4_(rec, d) {
  const status = d.status === "yes" ? LV_F4.yes : d.status === "no" ? LV_F4.no : "", comment = str_(d.comment).slice(0, 300);
  if (!status) return { ok: false, error: "Обери рішення" };
  if (status === LV_F4.no && comment.length < 3) return { ok: false, error: "Напиши причину відмови — студент її побачить" };
  const r = twF4Rows_().find((x) => x.id === str_(d.id));
  if (!r) return { ok: false, error: "Заявку не знайдено — онови панель" };
  if (r.status === LV_F4.cancel) return { ok: false, error: "Студент уже скасував цю заявку" };
  if (lvDay_(r.date) < lvDay_(new Date())) return { ok: false, error: "День F4 уже минув" };
  twF4Sheet_().getRange(r.row, 6, 1, 2).setValues([[status, safe_(comment)]]);
  twChanged_();
  const who = people_().list.find((x) => x.name === r.name), day = stamp_(r.date, "dd.MM");
  if (who) {
    try { pushSend_([who.login], { title: status === LV_F4.yes ? "✅ F4 на " + day + " дозволено" : "❌ F4 на " + day + " — відмова", body: comment, url: "./#p/f4", tag: "f4-" + r.id }); } catch (e) {}
  }
  return { ok: true, log: r.name + " · " + day + " · " + status };
}

// --- Люди: бан F4 (ментори й адміни); роль, пароль, доступ — адміни
function pnPerson_(rec, d) {
  const op = String(d.op || ""), p = people_().byLogin[cleanLogin_(d.login)];
  if (!p) return { ok: false, error: "Людину не знайдено — онови панель" };
  if (op !== "f4ban" && !rec.admin) return { ok: false, error: "Це може лише адмін" };
  const sh = sheet_(SH_PEOPLE), row = p.row;
  let extra = {}, log = p.login + " · " + op;
  if (op === "f4ban") {
    const on = d.value === true, days = Math.max(0, Math.min(365, Math.floor(Number(d.days) || 0)));
    const until = on && days ? new Date(new Date().setHours(23, 59, 0, 0) + days * 864e5) : "";
    sh.getRange(row, P_F4BAN, 1, 2).setValues([[on, until]]);
    log += on ? " ✓" + (days ? " " + days + " дн." : "") : " ✗";
  } else if (op === "pass") {
    sh.getRange(row, P_NEWPASS).setValue(true);
  } else if (op === "access") {
    if (p.login === rec.login) return { ok: false, error: "Собі доступ закрити не можна" };
    sh.getRange(row, P_ACCESS).setValue(d.value === true);
    log += d.value === true ? " відкрито" : " закрито";
  } else if (op === "role") {
    if (ROLES.indexOf(d.value) < 0) return { ok: false, error: "Невідома роль" };
    sh.getRange(row, P_ROLE).setValue(d.value);
    log += " → " + d.value;
  } else return { ok: false, error: "Невідома дія" };
  delete memo_.people;
  ensurePeople_();
  if (op === "access" && d.value !== true) { dropDevices_((x) => x.login === p.login, "доступ закрито"); countDevices_(); }
  if (op === "pass") extra = { password: str_(sh.getRange(row, P_PASS).getValue()), login: p.login, name: p.name };
  delete memo_.lvPeople;
  return Object.assign({ ok: true, log }, extra);
}
