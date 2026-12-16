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
const c = M.load(fs.readFileSync(path.join(__dirname, "../backend/Code.gs"), "utf8"));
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
const P = ss.getSheetByName("Люди"), dv = ss.getSheetByName("Пристрої"), K1 = ss.getSheetByName("Каденція I"), KU = ss.getSheetByName("Купки");
ok(P && dv && ss.getSheetByName("Логи") && ss.getSheetByName("Налаштування") && K1 && ss.getSheetByName("Каденція II") && ss.getSheetByName("Каденція III") && KU,
  "setup: Люди, Каденція I/II/III, Купки, Пристрої, Логи, Налаштування");
ok(!ss.getSheetByName("Аркуш1"), "порожній «Аркуш1» прибрано");
ok(K1._get(3, 2) === "Рада осередку" && K1._get(4, 2) === "Голова ради осередку" && K1._get(5, 2) === "Капітанка · Купка 1" && K1._get(7, 2) === "Капітанка · Купка 3" && K1._get(8, 2) === "",
  "Рада осередку: голова + 3 капітанки купок");
ok(K1._get(5, 3) === "='Купки'!C5" && K1._get(6, 3) === "='Купки'!F5" && K1._get(7, 3) === "='Купки'!I5" && !K1.dv["5:3"] && !!K1.dv["4:3"],
  "капітанки в Раді — формули з «Купок», без випадного списку; голова — зі списку");
ok(K1._get(10, 2) === "Департамент освіти" && K1._get(11, 2) === "Ментор депу" && K1._get(12, 2) === "Голова депу" && K1._get(20, 2) === "Працівник 8" && K1._get(21, 2) === "",
  "квадрат депу: ментор, голова, 8 працівників");
ok(K1._get(10, 5) === "Департамент комунікацій" && K1._get(23, 2) === "Департамент експедицій і традицій" && K1._get(25, 2) === "Менеджер/ка депу" && K1._get(23, 8) === "Департамент комфорту і затишку",
  "7 департаментів сіткою 4 + 3; в експедицій — менеджер/ка");
ok(KU._get(3, 2) === "Купка 1" && KU._get(3, 8) === "Купка 3" && KU._get(4, 2) === "Ментор купки" && KU._get(5, 2) === "Капітанка" && KU._get(20, 2) === "Учасник 15" && KU._get(21, 2) === "",
  "Купки: 3 колонки — ментор, капітанка, 15 учасників");
ok(K1.dv["11:3"] && K1.dv["4:3"] && KU.dv["6:3"], "у клітинках імен — випадний список з «Люди»");
K1._set(11, 3, "Хтось Вписаний");
c.setup();
ok(K1._get(11, 3) === "Хтось Вписаний" && triggers.filter((x) => x.fn === "onAppEdit").length === 1, "повторний setup не стирає склад і не дублює тригери");
K1._set(11, 3, "");

// --- люди: логін свій, пароль генерується
P.appendRow(["Мельник Аріна", "Arina.M", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 2, 2);
const pw1 = P._get(2, 3);
ok(P._get(2, 2) === "arina.m", "логін — як вписав (малими літерами)");
ok(/^[a-z]{4}-[a-z]{4}-\d{4}$/.test(pw1), "пароль згенеровано: " + pw1);
ok(/^s2\$[0-9a-f]{16}\$[0-9a-f]{64}$/.test(P._get(2, 11)) && P._get(2, 11).indexOf(pw1) < 0, "у прихованій колонці — солений хеш, не пароль");
ok(P._get(2, 5) === true && P._get(2, 6) === false && P._get(2, 7) === 3 && P._get(2, 4) === false, "доступ ✓, адмін ✗, ліміт 3, «Новий пароль» ✗");
ok(/передай пароль/.test(P._get(2, 10)), "«Стан»: передай пароль людині");

P.appendRow(["Коваль Назар", "", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 3, 1);
ok(P._get(3, 3) === "" && /впиши логін/.test(P._get(3, 10)), "без логіна пароль не створюється — «впиши логін»");
P._set(3, 2, "Nazar Koval!"); edit(P, 3, 2);
ok(P._get(3, 2) === "nazarkoval" && /логін виправлено/.test(P._get(3, 10)) && P._get(3, 3), "логін з недозволеними символами — виправлено");
P.appendRow(["Гнатюк Софія", "ARINA.M", "", "", "", "", "", "", "", "", "", ""]);
edit(P, 4, 2);
ok(/уже є в рядку 2/.test(P._get(4, 10)) && !P._get(4, 11), "логін-дублікат — попередження, рядок не діє");
P._set(4, 2, "sofia"); P._set(4, 3, "MySecret99"); edit(P, 4, 2);
ok(P._get(4, 3) === "MySecret99" && P._get(4, 11), "свій пароль — вписав у клітинку, і він діє");
P.appendRow(["Бойко Олег", "oleh", "short", "", "", "", "", "", "", "", "", ""]);
edit(P, 5, 3);
ok(P._get(5, 3) !== "short" && /закороткий/.test(P._get(5, 10)), "закороткий власний пароль — згенеровано інший, попередження");
P.appendRow(["=HYPERLINK(\"x\")", "evil", "", "", "", "", "", "", "", "", "", ""]);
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
ok(P._get(2, 3) === "✅ видано" && P._get(2, 12) === "" && !/передай пароль/.test(P._get(2, 10)), "після першого входу пароль у таблиці сховано");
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
KU._set(5, 6, "Мельник Аріна");                  // Купка 2 · Капітанка (вона ж у Раді)
K1._set(12, 3, "Мельник Аріна");                // Голова депу освіти
K1._set(13, 3, "Коваль Назар");                 // Працівник 1 освіти
K2._set(11, 3, "Коваль Назар");                 // Каденція II: ментор депу освіти (не поточна)
KU._set(5, 3, "Гнатюк Софія");                   // Купка 1 · Капітанка
edit(KU, 5, 6);
ok(P._get(2, 9) === "Купка 2 · Капітанка; Департамент освіти · Голова депу", "«Де зараз» (Аріна): " + P._get(2, 9));
ok(P._get(3, 9) === "Департамент освіти · Працівник", "«Де зараз» (Назар) — лише поточна каденція");
r = get({ all: "1", token: s1 });
ok(r.role === "Капітанка" && r.cad === "I" && r.data.home.pos.length === 2 && r.data.home.pos[0] === "Купка 2 · Капітанка", "у застосунку: головна посада — Капітанка, усі посади, каденція I");
const st = ss.getSheetByName("Налаштування"), srow = (k) => st.cells.findIndex((x) => x && x[0] === k) + 1;
st._set(srow("Поточна каденція"), 2, "II"); edit(st, srow("Поточна каденція"), 2);
ok(P._get(3, 9) === "Департамент освіти · Ментор депу" && P._get(2, 9) === "Купка 2 · Капітанка", "перемкнули на каденцію II — посади змінились, купки ті самі");
ok(get({ all: "1", token: s1 }).role === "Капітанка", "капітанка купки лишається нею в будь-якій каденції");
st._set(srow("Поточна каденція"), 2, "I"); edit(st, srow("Поточна каденція"), 2);
K1._set(10, 2, "Деп освіти (новий)"); edit(K1, 10, 2);
ok(/Деп освіти \(новий\) · Голова депу/.test(P._get(2, 9)), "назву депу можна перейменувати в заголовку квадрата");

// --- ліміт пристроїв: arina — dev1, dev2
login("arina.m", pw1, "dev3"); fresh();
r = login("arina.m", pw1, "dev4");
ok(!r.ok && r.limit, "4-й пристрій — ліміт");
r = login("arina.m", pw1, "dev1");
ok(r.ok && r.token !== s1 && get({ check: "1", token: s1 }).who === "none", "той самий пристрій — новий код сесії, старий не діє");
const s1b = r.token;
post({ action: "logout", token: s1b }); fresh();
ok(get({ check: "1", token: s1b }).who === "none" && P._get(2, 8) === 2, "вихід закриває сесію; «Пристроїв» = 2");

// --- новий пароль галочкою / вручну
r = login("arina.m", pw1, "dev5"); const s5 = r.token; fresh();
P._set(2, 4, true); edit(P, 2, 4);
const pw2 = P._get(2, 3);
ok(/^[a-z]{4}-[a-z]{4}-\d{4}$/.test(pw2) && pw2 !== pw1 && P._get(2, 4) === false, "галочка «Новий пароль» → новий пароль видно, галочка знята");
ok(get({ check: "1", token: s5 }).who === "none" && !dv.cells.some((x) => x && x[0] === "arina.m"), "новий пароль — усі пристрої вийшли");
ok(!login("arina.m", pw1, "dev5").ok && login("arina.m", pw2, "dev5").ok, "старий пароль не діє, новий — діє");
fresh();
P._set(2, 3, "Власний-пароль-1"); edit(P, 2, 3);
ok(login("arina.m", "Власний-пароль-1", "dev6").ok, "пароль вписано вручну поверх «✅ видано» — діє");
fresh();
const hashBefore = P._get(2, 11);
P._set(2, 3, "abc"); edit(P, 2, 3);
ok(P._get(2, 11) === hashBefore && /закороткий/.test(P._get(2, 10)), "закороткий новий пароль — діє попередній");
edit(P, 2, 1);
ok(P._get(2, 11) === hashBefore, "інші правки рядка пароль не чіпають");

// --- доступ, «Вийти», 90 днів
r = login("arina.m", "Власний-пароль-1", "dev7"); const s7 = r.token; fresh();
P._set(2, 5, false); edit(P, 2, 5); drop();
ok(get({ check: "1", token: s7 }).who === "none" && /закрито/.test(login("arina.m", "Власний-пароль-1", "dev7").error), "зняли «Доступ» — сесії й вхід не діють");
P._set(2, 5, true); edit(P, 2, 5); drop();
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
ok(snap.people["arina.m"].r === "Капітанка" && snap.people["arina.m"].p.length === 2 && snap.people["arina.m"].c === "I", "у знімку — посади людини");
ns._set(nrow("Швидкий сервер: адреса"), 2, "https://evil.example"); fresh();
c.edgePush_(true);
ok(sent[sent.length - 1].u === "https://ual-app-edge.test/snapshot" && /⚠️/.test(ns._get(nrow("Швидкий сервер: стан"), 2)), "адресу змінили в таблиці — знімок іде на стару, попередження");

fs.writeFileSync(path.join(__dirname, ".edge-fixture.json"), JSON.stringify({ snap, token: s9, login: "arina.m", name: "Мельник Аріна", secret }));
console.log(fails ? `\n❌ Провалено: ${fails}` : "\n✅ Усі тести бекенду пройдено");
