// Тести тестового бекенду (backend/Code.gs) на моках Apps Script.
// Запуск: node tests/backend-test.js   (з кореня репо)
const fs = require("fs"), path = require("path"), vm = require("vm"), nodeCrypto = require("crypto");
const M = require("./mock.js");
const { ctx, SS, props, triggers } = M;
ctx.Utilities.computeDigest = (alg, s) => Array.from(nodeCrypto.createHash("sha256").update(String(s), "utf8").digest()).map((b) => (b > 127 ? b - 256 : b));
ctx.Utilities.DigestAlgorithm = { SHA_256: "sha256" }; ctx.Utilities.Charset = { UTF_8: "utf8" };
const baseCache = ctx.CacheService.getScriptCache;
ctx.CacheService.getScriptCache = () => Object.assign(baseCache(), { remove: (k) => delete M.cacheStore[k] });
const sent = [];
ctx.UrlFetchApp = { fetch: (u, o) => { sent.push({ u, o }); return { getResponseCode: () => 200, getContentText: () => "ok" }; } };

const ss = new SS("УАЛ App · ТЕСТ"); ctx.__lib = ss;
const RangeProto = Object.getPrototypeOf(ss.sheets[0].getRange(1, 1));
["merge", "setBackground", "setFontColor", "setFontSize", "setNote"].forEach((m) => { RangeProto[m] = function () { return this; }; });
const c = M.load(fs.readFileSync(path.join(__dirname, "../backend/Code.gs"), "utf8") + "\n" + fs.readFileSync(path.join(__dirname, "../backend/Live.gs"), "utf8")
  + "\n" + fs.readFileSync(path.join(__dirname, "../backend/Records.gs"), "utf8")
  + "\n" + fs.readFileSync(path.join(__dirname, "../backend/Push.gs"), "utf8")
  + "\n" + fs.readFileSync(path.join(__dirname, "../backend/Import.gs"), "utf8")
  + "\n" + fs.readFileSync(path.join(__dirname, "../backend/Panel.gs"), "utf8"));
const out = (o) => JSON.parse(o.t);
const post = (d) => out(c.doPost({ postData: { contents: JSON.stringify(Object.assign({ device: "dev1", ua: "Mac · Chrome" }, d)) } }));
const get = (p) => out(c.doGet({ parameter: p }));
const drop = () => Object.keys(M.cacheStore).forEach((k) => delete M.cacheStore[k]);
const fresh = () => vm.runInContext("for (const k in memo_) delete memo_[k];", c);
const edit = (sh, r, col) => { fresh(); c.onAppEdit({ range: sh.getRange(r, col) }); fresh(); };
let fails = 0;
const ok = (cond, m) => { console.log((cond ? "✅ " : "❌ ") + m); if (!cond) { fails++; process.exitCode = 1; } };
const login = (l, p, dev) => post({ action: "login", login: l, password: p, device: dev || "dev1" });

// --- setup: аркуші й квадрати
c.setup();
const P = ss.getSheetByName("Люди"), dv = ss.getSheetByName("Пристрої"), K1 = ss.getSheetByName("Каденція I");
ok(P && dv && ss.getSheetByName("Логи") && ss.getSheetByName("Налаштування") && K1 && ss.getSheetByName("Каденція II") && ss.getSheetByName("Каденція III") && !ss.getSheetByName("Купки"),
  "setup: Люди, Каденція I/II/III, Пристрої, Логи, Налаштування (окремого аркуша «Купки» немає)");
ok(!ss.getSheetByName("Аркуш1"), "порожній «Аркуш1» прибрано");
ok(K1._get(3, 2) === "Рада осередку" && K1._get(4, 2) === "Голова ради осередку" && K1._get(5, 2) === "Студадмін тижня" && K1._get(6, 2) === "Капітанка · Купка 1" && K1._get(8, 2) === "Капітанка · Купка 3" && K1._get(9, 2) === "",
  "Рада осередку: голова, студадмін тижня, 3 капітанки купок");
ok(K1._get(6, 3) === "=F5" && K1._get(7, 3) === "=I5" && K1._get(8, 3) === "=L5" && !K1.dv["6:3"] && !!K1.dv["4:3"] && !!K1.dv["5:3"],
  "капітанки в Раді — формули з купок цієї ж каденції, без випадного списку; голова й студадмін — зі списку");
ok(K1._get(3, 5) === "Купка 1" && K1._get(3, 11) === "Купка 3" && K1._get(4, 5) === "Ментор купки" && K1._get(5, 5) === "Капітанка" && K1._get(20, 5) === "Учасник 15" && K1._get(21, 5) === "",
  "купки в кожній каденції: ментор, капітанка, 15 учасників");
ok(K1._get(23, 2) === "Департамент освіти" && K1._get(24, 2) === "Ментор депу" && K1._get(25, 2) === "Голова депу" && K1._get(33, 2) === "Працівник 8" && K1._get(34, 2) === "",
  "квадрат депу: ментор, голова, 8 працівників");
ok(K1._get(23, 5) === "Департамент комунікацій" && K1._get(36, 2) === "Департамент експедицій і традицій" && K1._get(38, 2) === "Менеджер/ка депу" && K1._get(36, 8) === "Департамент комфорту і затишку",
  "7 департаментів сіткою 4 + 3 під купками; в експедицій — менеджер/ка");
ok(K1.dv["24:3"] && K1.dv["4:3"] && K1.dv["6:6"], "у клітинках імен — випадний список з «Люди»");
K1._set(24, 3, "Хтось Вписаний");
c.setup();
ok(K1._get(24, 3) === "Хтось Вписаний" && triggers.filter((x) => x.fn === "onAppEdit").length === 1, "повторний setup не стирає склад і не дублює тригери");
K1._set(24, 3, "");
// каденція за датами (типово 25.09 / 25.11 / 25.02)
const byDate = (y, m, d) => vm.runInContext("cadByDate_(new Date(" + y + "," + (m - 1) + "," + d + "))", c);
ok(byDate(2026, 10, 1) === "I" && byDate(2026, 11, 24) === "I" && byDate(2026, 11, 25) === "II" && byDate(2027, 1, 10) === "II" && byDate(2027, 2, 25) === "III" && byDate(2027, 6, 1) === "III" && byDate(2026, 9, 1) === "I",
  "каденція за датами: I з 25.09, II з 25.11, III з 25.02; до старту року — I");

// --- люди: логін свій, пароль генерується
P.appendRow(["Мельник Аріна", "", "Arina.M", "", "", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 2, 3);
const pw1 = P._get(2, 4);
ok(P._get(2, 3) === "arina.m", "логін — як вписав (малими літерами)");
ok(/^[a-z]{4}-[a-z]{4}-\d{4}$/.test(pw1), "пароль згенеровано: " + pw1);
ok(/^s2\$[0-9a-f]{16}\$[0-9a-f]{64}$/.test(P._get(2, 14)) && P._get(2, 14).indexOf(pw1) < 0, "у прихованій колонці — солений хеш, не пароль");
ok(P._get(2, 6) === true && P._get(2, 7) === false && P._get(2, 10) === 3 && P._get(2, 5) === false, "доступ ✓, адмін ✗, ліміт 3, «Новий пароль» ✗");
ok(/передай пароль/.test(P._get(2, 13)), "«Стан»: передай пароль людині");

P.appendRow(["Коваль Назар", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 3, 1);
ok(P._get(3, 4) === "" && /впиши логін/.test(P._get(3, 13)), "без логіна пароль не створюється — «впиши логін»");
P._set(3, 3, "Nazar Koval!"); edit(P, 3, 3);
ok(P._get(3, 3) === "nazarkoval" && /логін виправлено/.test(P._get(3, 13)) && P._get(3, 4), "логін з недозволеними символами — виправлено");
P.appendRow(["Гнатюк Софія", "", "ARINA.M", "", "", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 4, 3);
ok(/уже є в рядку 2/.test(P._get(4, 13)) && !P._get(4, 14), "логін-дублікат — попередження, рядок не діє");
P._set(4, 3, "sofia"); P._set(4, 4, "MySecret99"); edit(P, 4, 3);
ok(P._get(4, 4) === "MySecret99" && P._get(4, 14), "свій пароль — вписав у клітинку, і він діє");
P.appendRow(["Бойко Олег", "", "oleh", "short", "", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 5, 4);
ok(P._get(5, 4) !== "short" && /закороткий/.test(P._get(5, 13)), "закороткий власний пароль — згенеровано інший, попередження");
P.appendRow(["=HYPERLINK(\"x\")", "", "evil", "", "", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 6, 1);
ok(String(P._get(6, 1)).startsWith("'="), "формула в імені не виконується");

// --- вхід
let r = login("arina.m", "wrong-pass");
ok(!r.ok && r.error === "Невірний логін або пароль", "невірний пароль");
ok(login("nobody", "x").error === "Невірний логін або пароль", "немає логіна — та сама відповідь");
drop();
r = login("Arina.M", pw1);
ok(r.ok && r.token && r.login === "arina.m" && r.name === "Мельник Аріна", "вхід логін+пароль (регістр логіна неважливий)");
fresh();
ok(P._get(2, 4) === "✅ видано" && P._get(2, 15) === "" && !/передай пароль/.test(P._get(2, 13)), "після першого входу пароль у таблиці сховано");
ok(login("arina.m", pw1, "dev2").ok, "той самий пароль діє і далі (другий пристрій)");
const s1 = r.token;
ok(get({ all: "1", token: s1 }).who === "ok", "?all: впізнано");
ok(get({ all: "1", token: "zzz" }).who === "none", "?all з чужим кодом — нічого");
drop();
for (let i = 0; i < 5; i++) login("sofia", "bad" + i, "dev9");
ok(/Забагато невдалих/.test(login("sofia", "MySecret99", "dev9").error), "5 невдалих спроб → пауза навіть з правильним паролем");
drop();
ok(login("sofia", "MySecret99", "dev9").ok, "пауза минула — вхід");
drop();
for (let i = 0; i < 20; i++) login("x" + i, "y", "spam");
ok(/з цього пристрою/.test(login("arina.m", pw1, "spam").error), "ліміт спроб з одного пристрою");
drop();

// --- склад → посади
const K2 = ss.getSheetByName("Каденція II");
const st = ss.getSheetByName("Налаштування"), srow = (k) => st.cells.findIndex((x) => x && x[0] === k) + 1;
ok(st._get(srow("Поточна каденція"), 2) === "авто" && st._get(srow("Старт каденції II"), 2) === "'25.11", "налаштування: «авто» і дати старту");
st._set(srow("Поточна каденція"), 2, "I"); edit(st, srow("Поточна каденція"), 2);   // вручну I
K1._set(5, 9, "Мельник Аріна");                  // Купка 2 · Капітанка (вона ж у Раді)
K1._set(25, 3, "Мельник Аріна");                 // Голова депу освіти
K1._set(26, 3, "Коваль Назар");                  // Працівник 1 освіти
K1._set(5, 3, "Коваль Назар");                   // Студадмін тижня
K2._set(24, 3, "Коваль Назар");                  // Каденція II: ментор депу освіти (не поточна)
K2._set(6, 6, "Мельник Аріна");                  // Каденція II: Купка 1 · Учасник
K1._set(5, 6, "Гнатюк Софія");                   // Купка 1 · Капітанка
edit(K1, 5, 9);
ok(P._get(2, 12) === "Купка 2 · Капітанка; Департамент освіти · Голова депу", "«Де зараз» (Аріна): " + P._get(2, 12));
ok(P._get(3, 12) === "Студадмін тижня; Департамент освіти · Працівник", "«Де зараз» (Назар) — лише поточна каденція: " + P._get(3, 12));
r = get({ all: "1", token: s1 });
ok(r.role === "Капітанка" && r.cad === "I" && r.data.home.pos.length === 2 && r.data.home.pos[0] === "Купка 2 · Капітанка", "у застосунку: головна посада — Капітанка, усі посади, каденція I");
st._set(srow("Поточна каденція"), 2, "II"); edit(st, srow("Поточна каденція"), 2);
ok(P._get(3, 12) === "Департамент освіти · Ментор депу" && P._get(2, 12) === "Купка 1 · Учасник", "перемкнули на каденцію II — і депи, і купки свої");
ok(get({ all: "1", token: s1 }).role === "Учасник", "у II Аріна — просто учасниця купки");
st._set(srow("Поточна каденція"), 2, "I"); edit(st, srow("Поточна каденція"), 2);
K1._set(23, 2, "Деп освіти (новий)"); edit(K1, 23, 2);
ok(/Деп освіти \(новий\) · Голова депу/.test(P._get(2, 12)), "назву депу можна перейменувати в заголовку квадрата");
// стара розкладка не стирається, а відкладається
K2.setName("Каденція II"); const K3 = ss.getSheetByName("Каденція III"); K3._set(5, 2, "щось старе"); c.setup();
ok(ss.getSheetByName("Каденція III (стара розкладка)") && ss.getSheetByName("Каденція III")._get(5, 2) === "Студадмін тижня" && ss.getSheetByName("Каденція II")._get(24, 3) === "Коваль Назар",
  "аркуш старої розкладки перейменовано, створено новий; заповнені нові аркуші не чіпаються");

// --- ліміт пристроїв: arina — dev1, dev2
login("arina.m", pw1, "dev3"); fresh();
r = login("arina.m", pw1, "dev4");
ok(!r.ok && r.limit, "4-й пристрій — ліміт");
r = login("arina.m", pw1, "dev1");
ok(r.ok && r.token !== s1 && get({ check: "1", token: s1 }).who === "none", "той самий пристрій — новий код сесії, старий не діє");
const s1b = r.token;
post({ action: "logout", token: s1b }); fresh();
ok(get({ check: "1", token: s1b }).who === "none" && P._get(2, 11) === 2, "вихід закриває сесію; «Пристроїв» = 2");

// --- новий пароль галочкою / вручну
r = login("arina.m", pw1, "dev5"); const s5 = r.token; fresh();
P._set(2, 5, true); edit(P, 2, 5);
const pw2 = P._get(2, 4);
ok(/^[a-z]{4}-[a-z]{4}-\d{4}$/.test(pw2) && pw2 !== pw1 && P._get(2, 5) === false, "галочка «Новий пароль» → новий пароль видно, галочка знята");
ok(get({ check: "1", token: s5 }).who === "none" && !dv.cells.some((x) => x && x[0] === "arina.m"), "новий пароль — усі пристрої вийшли");
ok(!login("arina.m", pw1, "dev5").ok && login("arina.m", pw2, "dev5").ok, "старий пароль не діє, новий — діє");
fresh();
P._set(2, 4, "Власний-пароль-1"); edit(P, 2, 4);
ok(login("arina.m", "Власний-пароль-1", "dev6").ok, "пароль вписано вручну поверх «✅ видано» — діє");
fresh();
const hashBefore = P._get(2, 14);
P._set(2, 4, "abc"); edit(P, 2, 4);
ok(P._get(2, 14) === hashBefore && /закороткий/.test(P._get(2, 13)), "закороткий новий пароль — діє попередній");
edit(P, 2, 1);
ok(P._get(2, 14) === hashBefore, "інші правки рядка пароль не чіпають");

// --- доступ, «Вийти», 90 днів
r = login("arina.m", "Власний-пароль-1", "dev7"); const s7 = r.token; fresh();
P._set(2, 6, false); edit(P, 2, 6); drop();
ok(get({ check: "1", token: s7 }).who === "none" && /закрито/.test(login("arina.m", "Власний-пароль-1", "dev7").error), "зняли «Доступ» — сесії й вхід не діють");
P._set(2, 6, true); edit(P, 2, 6); drop();
r = login("arina.m", "Власний-пароль-1", "dev8"); const s8 = r.token; fresh();
const drow = dv.cells.findIndex((x) => x && x[7] === s8) + 1;
dv._set(drow, 6, true); edit(dv, drow, 6);
ok(get({ check: "1", token: s8 }).who === "none", "галочка «Вийти» в «Пристроях» закриває сесію");
r = login("arina.m", "Власний-пароль-1", "dev8"); const s9 = r.token; fresh();
const r9 = dv.cells.findIndex((x) => x && x[7] === s9) + 1;
dv._set(r9, 5, new (vm.runInContext("Date", c))(Date.now() - 91 * 864e5)); fresh();
ok(get({ check: "1", token: s9 }).who === "none", "сесія без активності 91 день — не діє");
dv._set(r9, 5, new (vm.runInContext("Date", c))()); fresh();
ok(get({ check: "1", token: s9 }).who === "ok", "активна сесія — діє");

// --- знімок для Worker'а
const ns = ss.getSheetByName("Налаштування"), nrow = (k) => ns.cells.findIndex((x) => x && x[0] === k) + 1;
ok(c.edgePush_(true) === "off", "без адреси й секрету знімок не шлеться");
const secret = c.edgeSecret();
ok(secret.length === 64 && props.EDGE_SECRET === secret, "edgeSecret() створює секрет");
ns._set(nrow("Швидкий сервер: адреса"), 2, "https://ual-app-edge.test"); fresh();
ok(c.edgePush_(true) === "sent" && sent[sent.length - 1].u === "https://ual-app-edge.test/snapshot", "знімок надіслано");
const snap = JSON.parse(sent[sent.length - 1].o.payload), body = JSON.stringify(snap);
const shaHex = (s) => nodeCrypto.createHash("sha256").update(s).digest("hex");
ok(snap.sessions[shaHex(s9)] && snap.sessions[shaHex(s9)].l === "arina.m" && !body.includes(s9), "сесії в знімку — лише як SHA-256");
ok(!body.includes("s2$") && !body.includes(pw2) && !body.includes("MySecret99") && !body.includes("Власний"), "у знімку немає паролів і хешів");
ok(snap.people["arina.m"].r === "Капітанка" && snap.people["arina.m"].p.length === 2 && snap.people["arina.m"].c === "I" && snap.people["arina.m"].c === "I", "у знімку — посади людини");
ns._set(nrow("Швидкий сервер: адреса"), 2, "https://evil.example"); fresh();
c.edgePush_(true);
ok(sent[sent.length - 1].u === "https://ual-app-edge.test/snapshot" && /⚠️/.test(ns._get(nrow("Швидкий сервер: стан"), 2)), "адресу змінили в таблиці — знімок іде на стару, попередження");

// --- Live.gs: дані з робочих таблиць — лише читання
const mkLive = (name, id) => { const x = new SS(name); delete SS.all[x.id]; x.id = id; SS.all[id] = x; return x; };
const LS = mkLive("УАЛ · Сайт", "LIVE_SITE_0123456789abcdef"), LF = mkLive("УАЛ · F4", "LIVE_F4_0123456789abcdefgh"), LB = mkLive("Бібліотека", "LIVE_LIB_0123456789abcdefg");
const CDate = vm.runInContext("Date", c);   // дати з «таблиці» — того ж світу, що й скрипт (instanceof Date)
const day = (n) => { const t = new Date(); return new CDate(t.getFullYear(), t.getMonth(), t.getDate() + n, 12); };
const lp = LS.insertSheet("Люди");
lp.appendRow(["Ім'я", "Роль"]); lp.appendRow(["Мельник Аріна", "Студент"]); lp.appendRow(["Ментор Приклад", "Ментор"]); lp.appendRow(["Тестовий акаунт", "Адмін"]);
lp.appendRow(["Пішла Людина", "Пішов(ла) з УАЛ"]);
const lr = LS.insertSheet("Розклад");
lr.appendRow(["Дата", "Тип"]);
lr.appendRow([day(0), "Назва дня", "", "", "День тесту"]);
lr.appendRow([day(0), "Черговий ментор", "", "", "Ментор Приклад"]);
lr.appendRow([day(0), "Пункт", "09:00", "10:00", "Сніданок", "", "", "Кухня", "", "", false, false, "Стежина"]);
lr.appendRow([day(0), "Пункт", "11:00", "", "", "", "", "", "", "", false, true, "вручну"]);   // порожня назва — сховано
lr.appendRow([day(-40), "Пункт", "09:00", "", "Давно", "", "", "", "", "", false, false, ""]);
LS.insertSheet("Дні народження").appendRow(["ПІБ"]); LS.getSheetByName("Дні народження").appendRow(["Мельник Аріна", 5, 3]);
LS.getSheetByName("Дні народження").appendRow(["Без Дати", "", ""]);
LS.insertSheet("Налаштування").appendRow(["Параметр", "Значення"]); LS.getSheetByName("Налаштування").appendRow(["F4 — режим тестування", "Ні"]);
const lk = LS.insertSheet("Каденція I");
lk._set(4, 3, "Голова Приклад"); lk._set(5, 3, "Студадмін Приклад"); lk._set(3, 5, "Купка Вовки"); lk._set(4, 6, "Ментор Приклад"); lk._set(5, 6, "Мельник Аріна");
lk._set(6, 6, "Учасник Один"); lk._set(24, 3, "Ментор Освіти"); lk._set(25, 3, "Голова Освіти"); lk._set(26, 3, "Працівник Освіти");
const lq = LF.insertSheet("Запити");
lq.appendRow(["ID"]);
lq.appendRow(["a1", day(-1), "Мельник Аріна", day(1), "Сім'я", "Дозволено", "", "", "", "", "", "", ""]);
lq.appendRow(["a2", day(-1), "Ментор Приклад", day(1), "Справи", "", "", "", "", "", "", "", ""]);
lq.appendRow(["a3", day(-1), "Тестовий акаунт", day(2), "Тест", "Дозволено", "ТЕСТ", "", "", "", "", "", ""]);
LF.insertSheet("Причини").appendRow(["Причина"]); LF.getSheetByName("Причини").appendRow(["Сім'я"]); LF.getSheetByName("Причини").appendRow(["Інше"]);
LF.insertSheet("Заборонені дні").appendRow(["З"]); LF.getSheetByName("Заборонені дні").appendRow([day(3), "", "Вишкіл"]);
const lj = LB.insertSheet("Журнал");
lj.appendRow(["Дата"]); lj.appendRow([day(-5), "b1", "Книга", "Мельник Аріна", "Взято"]); lj.appendRow([day(-4), "b2", "Друга", "Мельник Аріна", "Взято"]);
lj.appendRow([day(-3), "b2", "Друга", "Мельник Аріна", "Повернено"]);
let before = JSON.stringify([LS, LF, LB].map((x) => x.sheets.map((sh) => [sh.name, sh.cells])));

const lvDay = (d) => vm.runInContext("lvDay_", c)(d);
// --- Import.gs: дані сайту переносяться ОДИН раз у власні аркуші застосунку; далі — лише свої
fresh(); c.setup();
ok(nrow("Робоча таблиця «УАЛ · Сайт» (лише читання)") > 0 && /^$/.test(String(ns._get(nrow("Дані з сайту перенесено"), 2))), "setup: рядки для посилань на таблиці сайту; без посилань нічого не переноситься");
ok(c.lvShared_().schedule.ok && Object.keys(c.lvShared_().schedule.days).length === 0, "без даних — розділи порожні, нічого не ламається");
ns._set(nrow("Робоча таблиця «УАЛ · Сайт» (лише читання)"), 2, "https://docs.google.com/spreadsheets/d/LIVE_SITE_0123456789abcdef/edit#gid=0");
ns._set(nrow("Робоча таблиця «УАЛ · F4» (лише читання)"), 2, "LIVE_F4_0123456789abcdefgh");
ns._set(nrow("Робоча таблиця «Бібліотека» (лише читання)"), 2, "https://docs.google.com/spreadsheets/d/LIVE_LIB_0123456789abcdefg/edit");
fresh(); drop(); c.setup(); fresh(); drop();
ok(/^✅/.test(String(ns._get(nrow("Дані з сайту перенесено"), 2))), "setup з посиланнями — переносить дані сайту (раз)");
const pRow = (n) => { for (let r = 2; r <= P.getLastRow(); r++) if (P._get(r, 1) === n) return r; return 0; };
const mp = pRow("Ментор Приклад");
ok(mp && P._get(mp, 2) === "Ментор" && P._get(mp, 3) === "pryklad.mentor" && P._get(mp, 14) && !pRow("Тестовий акаунт"), "люди сайту — у «Людях»: роль, логін, пароль створено; тестовий акаунт — ні");
ok(P._get(pRow("Мельник Аріна"), 3) === "arina.m" && P._get(pRow("Мельник Аріна"), 2) === "Студент", "наявна людина — та сама (логін не змінено)");
const ml = login("pryklad.mentor", P._get(mp, 4), "devM");
ok(ml.ok && ml.kind === "Ментор" && ml.admin === false, "ментор входить; апка знає, що він ментор (для сторінок сайту)");
const nPeople = P.getLastRow(); fresh(); c.importFromSite(); fresh();
ok(P.getLastRow() === nPeople, "повторне перенесення нікого не дублює");
ok(!ss.sheets.some((x) => /^(Сайт|Бібліотека) · /.test(x.name)), "жодних «Сайт · …» аркушів");
const sh0 = c.lvShared_(), sc = sh0.schedule, k0 = lvDay(day(0));
ok(ss.getSheetByName("Розклад") && sc.ok && sc.days[k0] && sc.days[k0].title === "День тесту" && sc.days[k0].items.length === 1 && sc.days[k0].items[0].loc === "Кухня", "«Розклад» застосунку: назва дня, пункти, сховане не видно");
ok(sc.days[k0].duty[0].r === "Черговий ментор" && sc.days[k0].duty[0].p[0] === "Ментор Приклад" && !Object.values(sc.days).some((d) => d.items.some((i) => i.t === "Давно")), "чергові; старі дні не потрапляють");
ok(triggers.some((t) => t.fn === "scheduleRefresh") && !triggers.some((t) => t.fn === "mirrorRefresh"), "розклад зі «Стежини» оновлюється кожні 30 хв");
LS.getSheetByName("Розклад")._set(4, 5, "Сніданок о новій"); fresh(); c.scheduleRefresh(); fresh();
ok(Object.values(c.lvShared_().schedule.days).some((d) => d.items.some((i) => i.t === "Сніданок о новій")), "оновлення розкладу підтягує зміни «Стежини»");
LS.getSheetByName("Розклад")._set(4, 5, "Сніданок"); fresh(); c.scheduleRefresh(); fresh();
ok(sh0.bdays.people.some((x) => x.n === "Мельник Аріна" && x.d === 5) && sh0.bdays.people.some((x) => x.n === "Без Дати" && x.d === 0), "дні народження — в аркуші застосунку");
const cc = sh0.council, row = (role, where) => cc.rows.find((x) => x.role === role && x.where === where);
ok(cc.rows.length && cc.depts.length && cc.depts[13].role === "Менеджер/ка департаменту", "склад — з «Каденцій» застосунку");
const pers = c.lvPersonal_("Мельник Аріна");
ok(pers.members.students.indexOf("Мельник Аріна") >= 0 && pers.members.mentors.indexOf("Ментор Приклад") >= 0 && pers.members.left.indexOf("Пішла Людина") >= 0 && pers.members.students.indexOf("Тестовий акаунт") < 0, "учасники: студенти, ментори, пішли — за «Роллю»");
const F4B = c.twF4Book_(), TF = F4B && F4B.getSheetByName("Заявки"), TL = ss.getSheetByName("Бібліотека");
ok(TF && TL && F4B !== ss && F4B.getSheetByName("Причини")._get(2, 1) === "Сім'я" && F4B.getSheetByName("Заборонені дні")._get(2, 3) === "Вишкіл", "окрема таблиця F4: «Заявки», причини й заборонені дні перенесено");
ok(/\/d\/ss\d+/.test(String(ns._get(nrow("Таблиця F4 застосунку (окрема, тестові заявки)"), 2))) && triggers.some((t) => t.fn === "onF4Edit" && t.id === F4B.getId()), "посилання на таблицю F4 — у «Налаштуваннях»; правки в ній оновлюють застосунок");
ok(pers.f4.allowed && pers.f4.mine.length === 0 && pers.f4.reasons.join() === "Сім'я" && sh0.f4cal.closed[0].why === "Вишкіл", "F4: заявки сайту не переносяться; причини й заборонені дні — так");
ok(TL._get(2, 2) === "b1" && TL._get(2, 7) === "з сайту", "бібліотека: історія з сайту — в аркуші «Бібліотека»");
const lib = get({ token: s9 });
ok(lib.ok && lib.loans.b1 && lib.loans.b1.name === "Мельник Аріна" && !lib.loans.b2 && lib.students.indexOf("Ментор Приклад") >= 0, "бібліотека: хто що взяв — лише тим, хто ввійшов");
ok(JSON.stringify(get({ token: "nope" }).loans) === "{}", "без входу — без імен у бібліотеці");
const all = get({ all: "1", token: s9 });
ok(all.data.schedule && all.data.schedule.ok && all.data.f4 && all.data.members && all.data.home.ok, "?all=1 віддає розділи");
// --- F4 у застосунку
TF.appendRow(["t-a1", day(-1), "Мельник Аріна", day(1), "Сім'я", "Дозволено", "", "", ""]);
TF.appendRow(["t-a2", day(-1), "Ментор Приклад", day(1), "Справи", "На розгляді", "", "", ""]);
fresh(); drop();
const sh1 = c.lvShared_(), cal = sh1.f4cal.days[lvDay(day(1))];
ok(cal.length === 2 && cal[0].s === "yes" && cal[1].s === "wait" && sh1.schedule.f4[lvDay(day(1))].join() === "Мельник Аріна", "F4-календар і «хто на F4» у розкладі");
const f4 = (o) => { fresh(); return post(Object.assign({ action: "f4", token: s9 }, o)); };
ok(f4({ date: lvDay(day(1)), reasonType: "Сім'я" }).error === "На цей день у тебе вже є заявка", "F4: на день, де вже є заявка, — ні");
ok(/щонайменше 7 днів/.test(f4({ date: lvDay(day(4)), reasonType: "Сім'я" }).error), "F4: проміжок між F4");
ok(/не можна: Вишкіл/.test(f4({ date: lvDay(day(3)), reasonType: "Сім'я" }).error), "F4: заборонені дні");
ok(/уже не взяти/.test(f4({ date: lvDay(day(0)), reasonType: "Сім'я" }).error) && f4({ date: lvDay(day(-2)) }).error === "Дата вже минула", "F4: не на сьогодні й не в минуле");
ok(/докладніше/.test(f4({ date: lvDay(day(10)), reasonType: "Інше", reason: "ой" }).error), "F4: «Інше» — потрібен опис");
const fr = f4({ date: lvDay(day(10)), reasonType: "Сім'я", reason: "весілля" });
const fRow = TF.getLastRow();
ok(fr.ok && TF._get(fRow, 3) === "Мельник Аріна" && TF._get(fRow, 6) === "На розгляді" && /^t-/.test(TF._get(fRow, 1)), "F4: заявка записана в «Заявки» окремої таблиці");
const tmine = fr.mine.find((m) => m.date === lvDay(day(10)));
ok(tmine && tmine.cancelUntil && fr.mine.length === 2, "«Мої заявки»: обидві, нову можна скасувати");
TF._set(fRow, 4, day(0)); TF._set(fRow, 6, "Дозволено"); fresh();
ok(post({ action: "f4report", token: s9, id: TF._get(fRow, 1), report: "коротко" }).error.includes("докладніше"), "звіт: закороткий — ні");
const rr = post({ action: "f4report", token: s9, id: TF._get(fRow, 1), report: "Був удома, допоміг батькам." });
ok(rr.ok && TF._get(fRow, 8) === "Був удома, допоміг батькам.", "звіт у день F4");
TF._set(fRow, 4, day(10)); TF._set(fRow, 6, "На розгляді"); fresh();
const cr = post({ action: "f4cancel", token: s9, id: TF._get(fRow, 1) });
ok(cr.ok && TF._get(fRow, 6) === "Скасовано" && /скасовано людиною/.test(TF._get(fRow, 7)), "скасування заявки");
ok(post({ action: "f4", date: lvDay(day(12)) }).auth === false, "без входу — ні");
P._set(pRow("Мельник Аріна"), 8, true); edit(P, pRow("Мельник Аріна"), 8);
ok(/тимчасово заборонено/.test(f4({ date: lvDay(day(30)), reasonType: "Сім'я" }).error), "☑ «Бан F4» у «Людях» — подати не можна");
P._set(pRow("Мельник Аріна"), 8, false); edit(P, pRow("Мельник Аріна"), 8);
// стара вкладка F4 у таблиці застосунку — переноситься в окрему таблицю
const oldF = ss.insertSheet("F4 · заявки (тест)"); oldF.appendRow(["ID"]); oldF.appendRow(["t-old", day(-1), "Мельник Аріна", day(20), "Сім'я", "На розгляді", "", "", ""]);
const nF = TF.getLastRow(); fresh(); c.setup(); fresh();
ok(!ss.getSheetByName("F4 · заявки (тест)") && TF.getLastRow() === nF + 1 && TF._get(nF + 1, 1) === "t-old" && c.twF4Book_().getId() === F4B.getId() && triggers.filter((t) => t.fn === "onF4Edit").length === 1, "повторний setup: стара вкладка перенесена, таблиця й тригер — ті самі");
// книжки
const take = (o) => { fresh(); return post(Object.assign({ action: "take", token: s9, title: "Книга" }, o)); };
ok(take({ bookId: "b1" }).error === "Книжку вже взяли: Мельник Аріна", "взяту книжку не взяти");
const tk = take({ bookId: "b2", title: "Друга" });
ok(tk.ok && tk.loans.b2.name === "Мельник Аріна" && TL._get(TL.getLastRow(), 2) === "b2" && TL._get(TL.getLastRow(), 5) === "Взято", "взяти книжку — запис у «Бібліотеку»");
ok(take({ bookId: "b3", name: "Ментор Приклад" }).name === "Мельник Аріна", "не адмін записує лише на себе");
const rt = post({ action: "return", token: s9, bookId: "b1", title: "Книга" });
ok(rt.ok && !rt.loans.b1 && TL._get(TL.getLastRow(), 5) === "Повернено", "повернути книжку");
ok(post({ action: "return", token: s9, bookId: "b1" }).error === "Цю книжку ніхто не брав", "двічі не повернути");
ok(take({ bookId: "../x" }).error === "Не вказано книжку", "дивний ID книжки — ні");
ok(post({ action: "sync", token: s9, books: [{ id: "zz" }] }).ok, "sync — без запису каталогу");
ok(JSON.stringify([LS, LF, LB].map((x) => x.sheets.map((sh) => [sh.name, sh.cells]))) === before, "таблиці сайту НЕ змінилися (лише читання)");
const liveSrc = fs.readFileSync(path.join(__dirname, "../backend/Live.gs"), "utf8").replace(/\/\/.*$/gm, "");
ok(!/\.(setValue|setValues|appendRow|insertSheet|deleteRow|deleteRows|clear|setName|deleteSheet|insertRow)/.test(liveSrc) && !/openById/.test(liveSrc.replace(/function liveCheck[\s\S]*?\n}\n/, "")), "Live.gs лише читає й не ходить у таблиці сайту");
fresh(); drop();
c.edgePush_(true);
const snap2 = JSON.parse(sent[sent.length - 1].o.payload);
ok(snap2.shared.schedule.ok && snap2.people["arina.m"].x.f4.mine.length === 3 && snap2.people["arina.m"].k === "Студент" && snap2.people["pryklad.mentor"].k === "Ментор", "знімок для Worker'а: спільні розділи + особисті + роль");
fs.writeFileSync(path.join(__dirname, ".edge-fixture.json"), JSON.stringify({ snap: snap2, token: s9, login: "arina.m", name: "Мельник Аріна", secret }));

// --- Push.gs: розсилки
const PS = ss.getSheetByName("Розсилки");
ok(PS && nrow("Нагадування про лекції: за скільки хв (0 — вимкнено)") > 0, "setup: аркуш «Розсилки» й налаштування нагадувань");
ok(snap2.remind && snap2.remind.min === 3 && /лекці/.test(snap2.remind.words), "у знімку — налаштування нагадувань");
const nSent = sent.length;
const putRow = (r, v) => v.forEach((x, j) => PS._set(r, j + 1, x));
putRow(2, ["", "Мельник Аріна, Хтось Невідомий", "Загальна збірка", "Усі в лекторій", true, true, "", "", ""]);
sent.push = function (x) { Array.prototype.push.call(this, x); };
ctx.UrlFetchApp.fetch = (u, o) => { sent.push({ u, o }); return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ sent: 1, failed: 0, total: 1, next: null }) }; };
edit(PS, 2, 6);
const pu = sent[sent.length - 1], pb = JSON.parse(pu.o.payload);
ok(sent.length === nSent + 1 && pu.u.endsWith("/push/send") && pb.to.join() === "arina.m" && pb.msg.urgent && pb.msg.title === "🚨 Загальна збірка", "☑ «Надіслати» — розсилка через Worker, лише знайденим людям");
ok(/^✅/.test(PS._get(2, 7)) && /не знайдено: Хтось Невідомий/.test(PS._get(2, 7)) && PS._get(2, 9), "у «Стані» — скільки дійшло і кого не знайдено");
edit(PS, 2, 6);
ok(sent.length === nSent + 1, "уже надіслане вдруге не йде");
const ack = post({ action: "ack", token: s9, id: PS._get(2, 9) });
post({ action: "ack", token: s9, id: PS._get(2, 9) });
ok(ack.ok && PS._get(2, 8) === "Мельник Аріна", "«Я йду» — ім'я у «Відповіли» (один раз)");
ok(post({ action: "ack", token: "nope", id: PS._get(2, 9) }).ok === false, "«Я йду» без входу — ні");
putRow(3, ["", "Усім", "", "", false, true, "", "", ""]);
edit(PS, 3, 6);
ok(/Немає заголовка/.test(PS._get(3, 7)) && PS._get(3, 6) === false, "без заголовка — не надсилаємо");

// --- Panel.gs: панель менторів і адмінів
const mt = ml.token, pp = (o, t) => { fresh(); return post(Object.assign({ token: t || mt }, o)); };
ok(pp({ action: "panel" }, s9).ok === false && /менторів/.test(pp({ action: "panel" }, s9).error), "студентові панель недоступна");
ok(pp({ action: "panel" }, "nope").auth === false, "без входу — ні");
TF.appendRow(["t-p1", day(-1), "Мельник Аріна", day(5), "Сім'я · весілля", "На розгляді", "", "", ""]);
let pd = pp({ action: "panel" });
ok(pd.ok && pd.admin === false && pd.f4.some((x) => x.id === "t-p1" && x.status === "На розгляді") && pd.people.some((x) => x.login === "arina.m" && x.devs === undefined) && !pd.people.some((x) => x.name === "Тестовий акаунт"), "ментор бачить заявки F4 і людей (без пристроїв)");
ok(/причину/.test(pp({ action: "pF4", id: "t-p1", status: "no", comment: "" }).error), "відмова без причини — ні");
const nS = sent.length;
const dec = pp({ action: "pF4", id: "t-p1", status: "yes", comment: "Гарного дня" });
const tp = TF.getLastRow();
ok(dec.ok && TF._get(tp, 6) === "Дозволено" && TF._get(tp, 7) === "Гарного дня" && dec.f4.find((x) => x.id === "t-p1").status === "Дозволено", "ментор дозволяє F4 — у таблиці F4 «Рішення»");
const dp = JSON.parse(sent[sent.length - 1].o.payload);
ok(sent.length === nS + 1 && dp.to.join() === "arina.m" && /F4 на .* дозволено/.test(dp.msg.title), "студент отримує сповіщення про рішення");
ok(c.lvPersonal_("Мельник Аріна").f4.mine.some((m) => m.status === "Дозволено" && m.comment === "Гарного дня"), "студент бачить рішення в «Моїх заявках»");
const ps = pp({ action: "pSend", title: "Збір о 18:00", body: "У лекторії", urgent: true, to: ["arina.m"] });
const lr2 = c.lastFilled_(PS, 3);
ok(ps.ok && PS._get(lr2, 3) === "Збір о 18:00" && PS._get(lr2, 2) === "Мельник Аріна" && PS._get(lr2, 5) === true && /^✅/.test(PS._get(lr2, 7)) && ps.sends[0].title === "Збір о 18:00", "оголошення / збірка з панелі — рядок у «Розсилках», надіслано");
post({ action: "ack", token: s9, id: PS._get(lr2, 9) });
ok(pp({ action: "panel" }).sends[0].ack.join() === "Мельник Аріна", "у панелі видно, хто відповів «Я йду»");
ok(pp({ action: "pSend", title: "" }).error === "Напиши заголовок", "без заголовка — ні");
ok(/лише адмін/.test(pp({ action: "pPerson", login: "arina.m", op: "pass" }).error), "ментор не скидає паролі");
const bn = pp({ action: "pPerson", login: "arina.m", op: "f4ban", value: true, days: 7 });
ok(bn.ok && P._get(pRow("Мельник Аріна"), 8) === true && P._get(pRow("Мельник Аріна"), 9) instanceof CDate && bn.people.find((x) => x.login === "arina.m").f4ban, "ментор ставить бан F4 на 7 днів");
ok(/тимчасово заборонено/.test(f4({ date: lvDay(day(40)), reasonType: "Сім'я" }).error), "з баном F4 подати не можна");
pp({ action: "pPerson", login: "arina.m", op: "f4ban", value: false });
ok(P._get(pRow("Мельник Аріна"), 8) === false, "бан знято");
// адмін
P._set(mp, 7, true); edit(P, mp, 7);
pd = pp({ action: "panel" });
ok(pd.admin && typeof pd.people[0].devs === "number", "адмін бачить і пристрої");
const np = pp({ action: "pPerson", login: "arina.m", op: "pass" });
ok(np.ok && np.password && np.password !== "" && !/⚠️/.test(np.password) && login("arina.m", np.password, "devX").ok, "адмін видає новий пароль — він одразу діє");
fresh(); ok(c.who_(s9) === null, "старі сесії після нового пароля скинуто");
const ar = pp({ action: "pPerson", login: "arina.m", op: "role", value: "Ментор" });
ok(ar.ok && P._get(pRow("Мельник Аріна"), 2) === "Ментор", "адмін змінює роль");
pp({ action: "pPerson", login: "arina.m", op: "role", value: "Студент" });
const cl = pp({ action: "pPerson", login: "arina.m", op: "access", value: false });
ok(cl.ok && P._get(pRow("Мельник Аріна"), 6) === false && login("arina.m", np.password, "devY").ok === false, "адмін закриває доступ — увійти не можна");
pp({ action: "pPerson", login: "arina.m", op: "access", value: true });
ok(/Собі/.test(pp({ action: "pPerson", login: "pryklad.mentor", op: "access", value: false }).error), "собі доступ не закрити");

if (false) fs.writeFileSync(path.join(__dirname, ".edge-fixture.json"), JSON.stringify({ snap, token: s9, login: "arina.m", name: "Мельник Аріна", secret }));
console.log(fails ? `\n❌ Провалено: ${fails}` : "\n✅ Усі тести бекенду пройдено");
