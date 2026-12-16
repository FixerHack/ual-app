// Екрани застосунку. Маршрут — у хеші адреси: #login, #home, #s/<розділ>, #p/<сторінка>, #me.
(() => {
const $ = (id) => document.getElementById(id);
const view = $("view");
const SITE = (typeof UALAPP_CONFIG !== "undefined" && UALAPP_CONFIG.site) || "https://fixerhack.github.io/ual-infodb/";

// Розділи — ті самі, що на сайті (ual-infodb/assets/site.js).
// in: true — сторінка з текстом, застосунок показує її в себе (текст береться з сайту, правиться там).
// Решта поки відкривається на сайті: їм потрібні дані з таблиць — переносимо на етапі 3.
const SECTIONS = [
  { id: "rozklad", t: "Розклад", ico: "🗓️", acc: "#3d8bfd", d: "Розклад дня й тижня: що, коли й хто черговий", pages: [["rozklad", "Розклад"]] },
  // F4 — лише на основному сайті (своя таблиця, свої люди): у застосунку тільки посилання туди
  { id: "f4", t: "F4", ico: "📝", acc: "#e07a5f", d: "Заявка на вільний день і розклад F4 — на основному сайті", pages: [["f4", "Заявка на вільний день", 1], ["f4-rozklad", "Розклад F4", 1]] },
  { id: "timeline", t: "Таймлайн", ico: "📅", acc: "#f7aa3a", d: "Модулі року, вишколи, канікули та спорядження", pages: [["timeline", "Таймлайн року"], ["sporyadzhennia", "Спорядження на вишкіл"]] },
  { id: "biblioteka", t: "Бібліотека", ico: "📚", acc: "#4fb8a8", d: "Книжки осередку: каталог, пошук і журнал", pages: [["biblioteka", "Каталог"], ["knyha", "Книжка", 0, 1]] },
  { id: "navchannia", t: "Навчання", ico: "🎓", acc: "#8b86d9", d: "Стратегічні теми, кейси, книжки, карта влади",
    pages: [["temy", "Стратегічні теми"], ["keysy", "Кейси"], ["knyzhky", "Книжки до прочитання"], ["derzhava/", "Як працює держава", 1]] },
  { id: "genom", t: "«ГЕНОМ» Лідера", ico: "🧬", acc: "#d8a24a", d: "Десять генів особистого лідерства", pages: [["genom", "Усі гени"], ["gen-d", "D · Decision Making"]] },
  { id: "samovr", t: "Самоврядування", ico: "🏛️", acc: "#6c6fe0", d: "Рада осередку, капітани, департаменти, студадмін",
    pages: [["samovryaduvannya", "Огляд"], ["sklad", "Склад і зала РО"], ["depy", "Склад департаментів"], ["model", "Освітня модель"], ["rada", "Рада осередку"],
      ["kapitany", "Капітани"], ["departamenty", "Департаменти"], ["studadmin", "Студадмін і чергові"], ["porushennia", "Порушення правил"]] },
  { id: "partnerstva", t: "Партнерства", ico: "🤝", acc: "#f08da0", d: "Як осередок шукає партнерів і співпрацює", pages: [["partnerstva", "Партнерства"]] },
  { id: "uchasnyky", t: "Учасники", ico: "👥", acc: "#5b8def", d: "Студенти й ментори осередку", pages: [["uchasnyky", "Учасники УАЛ"]] },
  { id: "dn", t: "Дні народження", ico: "🎂", acc: "#c9d52a", d: "Календар днів народження осередку", pages: [["dni-narodzhennia", "Дні народження"]] },
];
// [slug, назва, ext (1 — лише на сайті: окремий інтерактив), hidden (1 — не в списку розділу)]
const PAGES = {};
SECTIONS.forEach((s) => s.pages.forEach(([slug, t, ext]) => { PAGES[slug] = { slug, t, inApp: !ext, sec: s }; }));
const shown = (s) => s.pages.filter((p) => !p[3]);
const siteUrl = (slug) => new URL(slug, SITE).href;
const extUrl = (slug) => siteUrl(/\/$/.test(slug) ? slug : slug + ".html");   // сторінка, що відкривається на сайті

// «Зараз триває» — модуль року за місяцем (як на головній сайту)
const NOW_MODULES = { 8: [1, "Становлення", "m1"], 9: [1, "Становлення", "m1"], 10: [2, "Воїн", "m2"], 11: [2, "Воїн", "m2"], 0: [3, "Дослідник", "m3"],
  1: [3, "Дослідник", "m3"], 2: [3, "Дослідник", "m3"], 3: [4, "Мандрівник", "m4"], 4: [4, "Мандрівник", "m4"], 5: [4, "Мандрівник", "m4"] };

const initials = (n) => String(n || "").split(" ").slice(0, 2).map((w) => w[0] || "").join("").toUpperCase();
const firstName = (n) => String(n || "").split(" ")[1] || n || "";

function header(section) {
  const me = App.me;
  $("hdr").innerHTML = `<div class="wrap">
    <a class="brand" href="#home"><span class="brand-logo">A</span><span class="brand-ual">УАЛ</span>${section ? `<span class="brand-sep">|</span><span class="brand-section">${esc(section)}</span>` : ""}</a>
    ${me && App.token ? `<a class="who-btn" href="#me" aria-label="Мій профіль"><span class="ava">${esc(initials(me.name))}</span><span>${esc(firstName(me.name))}</span></a>` : ""}
  </div>`;
}

function route() {
  if (Install.must) return showInstall();
  if (!App.token) return showLogin();
  const h = location.hash.slice(1);
  scrollTo(0, 0);
  if (h.startsWith("s/")) return showSection(h.slice(2));
  if (!h.startsWith("p/") && location.search) history.replaceState(null, "", location.pathname + location.hash);
  if (h.startsWith("p/")) { const [slug, q] = decodeURIComponent(h.slice(2)).split("?"); return showPage(slug, q || ""); }
  SiteRun.stop();
  if (h === "me") return showMe();
  if (h.startsWith("zbirka/")) { const [id, go] = h.slice(7).split("/"); showHome(); return urgent({ id: decodeURIComponent(id), go: go === "go" }); }
  return showHome();
}
window.addEventListener("hashchange", route);

function busy(btn, on, text) {
  btn.disabled = on;
  if (on) { btn.dataset.t = btn.textContent; btn.textContent = text; } else if (btn.dataset.t) btn.textContent = btn.dataset.t;
}
const warn = (msg) => (msg ? `<div class="warn" role="alert">⚠️ ${esc(msg)}</div>` : "");

// --- Лише встановлений застосунок: у браузері — екран встановлення ---
function showInstall() {
  document.title = "УАЛ · Встанови застосунок";
  header();
  document.querySelector("#hdr .who-btn")?.remove();
  const step = (n, t) => `<li><span class="st-n">${n}</span><span>${t}</span></li>`;
  let how;
  if (Install.done) how = `<div class="card inst-card ok"><h3>✅ Встановлено</h3><p>Закрий браузер і відкрий <b>УАЛ ТЕСТ</b> зі значка на головному екрані.</p></div>`;
  else if (Install.inApp) how = `<div class="card inst-card"><h3>Відкрий у браузері</h3><p>Із цього вікна (Instagram, Telegram…) застосунок не встановлюється.</p>
      <ol class="inst-steps">${step(1, "Натисни <b>⋯</b> або <b>⋮</b> угорі")}${step(2, Install.ios ? "Вибери «Відкрити в Safari»" : "Вибери «Відкрити в Chrome» / «у браузері»")}${step(3, "Там встанови застосунок")}</ol></div>`;
  else if (Install.ios && Install.iosOther) how = `<div class="card inst-card"><h3>Відкрий у Safari</h3><p>На iPhone застосунок встановлюється лише через <b>Safari</b>. Скопіюй адресу й відкрий її там.</p></div>`;
  else if (Install.ios) how = `<div class="card inst-card"><h3>Як встановити на iPhone</h3>
      <ol class="inst-steps">${step(1, "Натисни <b>Поділитися</b> <span class=\"ios-share\">⬆︎</span> внизу екрана")}${step(2, "Прокрути й вибери <b>«На початковий екран»</b>")}${step(3, "Натисни <b>«Додати»</b>")}${step(4, "Відкрий <b>УАЛ ТЕСТ</b> зі значка на головному екрані")}</ol></div>`;
  else if (Install.canPrompt) how = `<div class="card inst-card"><h3>Один дотик</h3><p>Застосунок з'явиться на головному екрані, як звичайна апка.</p>
      <button class="btn inst-btn" type="button" id="inst">Встановити застосунок</button></div>`;
  else how = `<div class="card inst-card"><h3>Як встановити</h3>
      <ol class="inst-steps">${step(1, Install.android ? "Відкрий цю сторінку в <b>Chrome</b>" : "Відкрий цю сторінку в <b>Chrome</b> або <b>Edge</b>")}${step(2, "Меню <b>⋮</b> → <b>«Встановити застосунок»</b> / «Додати на головний екран»")}${step(3, "Відкрий <b>УАЛ ТЕСТ</b> зі значка")}</ol>
      <p class="note">Вже встановлено? Відкрий значок <b>УАЛ ТЕСТ</b> на головному екрані.</p></div>`;
  view.innerHTML = `<section class="auth-hero">
      <span class="eyebrow">Лише для студентів УАЛ Львів</span>
      <h1>Встанови <span>застосунок</span></h1>
      <p class="lead">УАЛ працює лише як застосунок на телефоні — у браузері ним користуватися не можна.</p>
    </section>${how}`;
  const b = $("inst");
  if (b) b.addEventListener("click", async () => { busy(b, true, "Встановлюємо…"); await Install.prompt(); busy(b, false); showInstall(); });
}
Install.watch(() => { if (Install.must) showInstall(); });

// --- Вхід ---
function showLogin(error, typed) {
  const login = typed || (App.me ? App.me.login : "");
  document.title = "УАЛ · ТЕСТ | Вхід";
  header();
  view.innerHTML = `<section class="auth-hero">
      <span class="eyebrow">Лише для студентів УАЛ Львів</span>
      <h1>Хто ти <span>воїн?</span></h1>
      <p class="lead">Тестова версія застосунку — лише для тестерів.</p>
    </section>
    <section class="card auth">
      ${warn(error)}
      <form id="f" novalidate>
        <label>Логін<input class="field" id="l" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" value="${esc(login)}" required></label>
        <label>Пароль<input class="field" id="p" type="password" autocomplete="current-password" maxlength="128" required></label>
        <button class="btn" type="submit">Увійти</button>
      </form>
      <p class="note">Логін і пароль дає адміністратор. Забув пароль — попроси в нього новий.</p>
      ${App.demo ? `<p class="note demo">🧪 Демо: логін <b>demo</b>, пароль <b>demo12345</b>.</p>` : ""}
    </section>`;
  const f = $("f");
  (login ? $("p") : $("l")).focus();
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = f.querySelector("button");
    busy(btn, true, "Перевіряємо…");
    const r = await App.login($("l").value, $("p").value);
    busy(btn, false);
    if (!r.ok) return showLogin(r.error, $("l").value);
    location.hash = "#home"; route();
  });
}

// --- Головна: привітання, посади, плитки розділів по 2 в ряд ---
const tile = (s) => `<a class="cat" href="${shown(s).length > 1 ? "#s/" + s.id : "#p/" + s.pages[0][0]}" style="--acc:${s.acc}">
    <span class="cat-ico" aria-hidden="true">${s.ico}</span><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p></a>`;

async function showHome() {
  document.title = "УАЛ · ТЕСТ";
  header();
  const draw = (state) => {
    const me = App.me || {}, mod = NOW_MODULES[new Date().getMonth()];
    view.innerHTML = `<section class="home-hero">
        <span class="eyebrow">${esc(me.role || "Учасник")}${me.cad ? " · каденція " + esc(me.cad) : ""}</span>
        <h1>Привіт, <span>${esc(firstName(me.name))}</span>!</h1>
        ${mod ? `<div class="now-card ${mod[2]}"><span>Зараз триває</span><b>Модуль ${mod[0]} · ${mod[1]}</b></div>` : ""}
        ${state && state.offline ? `<div class="warn">📴 Немає зв'язку — показуємо збережене${state.at ? " станом на " + new Date(state.at).toLocaleString("uk-UA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : ""}.</div>` : ""}
      </section>
      ${(me.pos || []).length ? `<section><div class="section-title"><span class="num">01</span><h2>Де ти зараз</h2></div>
        <ul class="pos" aria-label="Твої посади">${me.pos.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></section>` : ""}
      <div id="push-card"></div>
      <section><div class="section-title"><span class="num">${(me.pos || []).length ? "02" : "01"}</span><h2>Розділи</h2></div>
        <div class="cats">${SECTIONS.map(tile).join("")}</div></section>`;
  };
  draw();
  pushCard();
  const r = await App.refresh();
  if (r.who === "none") { location.hash = "#login"; return showLogin("Сесія завершилась — увійди знову"); }
  if (location.hash.slice(1) === "home" || !location.hash) { draw(r); pushCard(); }
}

// --- Сповіщення: картка на головній, доки не ввімкнено
async function pushCard() {
  const box = $("push-card");
  if (!box) return;
  const st = await App.pushState();
  if (st === "on" || st === "unsupported") { box.innerHTML = ""; return; }
  box.innerHTML = `<section class="card push-card">
      <span class="cat-ico" aria-hidden="true">🔔</span>
      <div><b>Увімкни сповіщення</b><small>${st === "denied" ? "Сповіщення заборонено. Дозволь їх у налаштуваннях телефона: Налаштування → Сповіщення → УАЛ ТЕСТ." : "Нагадування про лекції, повідомлення від менторів і загальна збірка."}</small></div>
      ${st === "denied" ? "" : `<button class="btn" type="button" id="push-on">Увімкнути</button>`}
    </section>`;
  const b = $("push-on");
  if (b) b.addEventListener("click", async () => {
    busy(b, true, "Вмикаємо…");
    const r = await App.pushOn();
    busy(b, false);
    if (!r.ok) { box.insertAdjacentHTML("beforeend", warn(r.error)); return; }
    box.innerHTML = `<div class="note ok-note">✅ Сповіщення ввімкнено</div>`;
  });
}

// --- Загальна збірка: тривожний екран зі звуком і кнопкою «Я йду»
let alarm = null;
function siren(on) {
  if (alarm) { alarm.stop(); alarm = null; }
  if (!on) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain();
    o.type = "square"; g.gain.value = 0.12; o.connect(g); g.connect(ac.destination);
    let hi = false;
    const t = setInterval(() => { hi = !hi; o.frequency.setValueAtTime(hi ? 880 : 660, ac.currentTime); }, 350);
    o.start();
    const stopAt = setTimeout(() => siren(false), 12000);
    alarm = { stop() { clearInterval(t); clearTimeout(stopAt); try { o.stop(); ac.close(); } catch (e) {} } };
    if (ac.state === "suspended") ac.resume().catch(() => {});
  } catch (e) {}
  try { const u = new SpeechSynthesisUtterance("Увага! Загальна збірка!"); u.lang = "uk-UA"; speechSynthesis.speak(u); } catch (e) {}
  if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 800]);
}
async function ackZbirka(id, btn) {
  if (btn) busy(btn, true, "Надсилаємо…");
  const r = await App.post({ action: "ack", token: App.token, id });
  if (btn) busy(btn, false);
  return r;
}
async function urgent(m) {
  document.querySelector(".zbirka")?.remove();
  const el = document.createElement("div");
  el.className = "zbirka"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", "Загальна збірка");
  el.innerHTML = `<div class="zb-in"><div class="zb-ico" aria-hidden="true">🚨</div><h1>${esc(m.title || "Загальна збірка")}</h1>
    ${m.body ? `<p>${esc(m.body)}</p>` : ""}<button class="btn zb-go" type="button">Я йду</button>
    <button class="btn ghost zb-sound" type="button">🔊 Звук</button><div class="zb-msg"></div></div>`;
  document.body.appendChild(el);
  siren(true);
  const msg = el.querySelector(".zb-msg"), go = el.querySelector(".zb-go");
  el.querySelector(".zb-sound").addEventListener("click", () => siren(true));
  const done = async () => {
    siren(false);
    const r = await ackZbirka(m.id, go);
    if (r && r.ok) { msg.textContent = "✅ Ментори бачать, що ти йдеш"; setTimeout(() => { el.remove(); if (location.hash.indexOf("#zbirka") === 0) location.hash = "#home"; }, 1500); }
    else msg.textContent = "⚠️ " + ((r && r.error) || "Не вдалося — спробуй ще раз");
  };
  go.addEventListener("click", done);
  if (m.go) done();
}
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type === "urgent") urgent(d);
  if (d.type === "go" && d.url) location.href = d.url;
});

// --- Розділ: список сторінок ---
function showSection(id) {
  const s = SECTIONS.find((x) => x.id === id);
  if (!s) { location.hash = "#home"; return; }
  document.title = "УАЛ · " + s.t;
  header(s.t);
  view.innerHTML = `<section class="home-hero sec-hero" style="--acc:${s.acc}">
      <span class="cat-ico big" aria-hidden="true">${s.ico}</span>
      <h1>${esc(s.t)}</h1><p class="lead">${esc(s.d)}</p></section>
    <section><div class="pages">${shown(s).map(([slug, t, ext]) => !ext
      ? `<a class="page-row" href="#p/${encodeURIComponent(slug)}" style="--acc:${s.acc}"><b>${esc(t)}</b><span aria-hidden="true">→</span></a>`
      : `<a class="page-row ext" href="${esc(extUrl(slug))}" target="_blank" rel="noopener" style="--acc:${s.acc}"><b>${esc(t)}</b><small>на сайті ↗</small></a>`).join("")}</div></section>`;
}

// --- Сторінка сайту: <main> і скрипти сторінки беремо з робочого сайту (лише читання), дані дає UAL (site-run.js).
// Посилання між сторінками — всередині застосунку; ?параметри сторінки (knyha?id=…) кладемо в адресу застосунку.
const pageCache = {};
async function showPage(slug, query) {
  const p = PAGES[slug];
  if (!p) { location.hash = "#home"; return; }
  if (!p.inApp) { window.open(extUrl(slug), "_blank", "noopener"); location.replace("#home"); return; }
  const want = location.hash;
  document.title = "УАЛ · " + p.t;
  header(p.sec.t);
  view.innerHTML = `<p class="muted loading">Завантажуємо…</p>`;
  let html = pageCache[slug];
  if (!html) {
    try {
      const r = await fetch(siteUrl(slug + ".html"), { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      html = pageCache[slug] = await r.text();
    } catch (e) {
      view.innerHTML = `<div class="warn">📴 Не вдалося завантажити сторінку. Перевір зв'язок і спробуй ще раз.</div>`;
      return;
    }
  }
  if (location.hash !== want) return;
  history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const main = doc.querySelector("main");
  if (!main) { view.innerHTML = `<div class="warn">Сторінка порожня.</div>`; return; }
  main.querySelectorAll("script, iframe, object, embed").forEach((x) => x.remove());
  main.querySelectorAll("*").forEach((el) => [...el.attributes].forEach((a) => { if (/^on/i.test(a.name)) el.removeAttribute(a.name); }));
  fixLinks(main);
  fixImgs(main);
  view.innerHTML = `<div class="site-page">${main.innerHTML}</div>
    <p class="sk-more"><a href="${shown(p.sec).length > 1 ? "#s/" + p.sec.id : "#home"}">← ${esc(shown(p.sec).length > 1 ? p.sec.t : "Головна")}</a></p>`;
  UAL.reset();
  await SiteRun.run(doc, siteUrl(slug));
  App.refresh().then((r) => UAL.fed(r && r.data ? r.data : App.cachedData()));
}
// Посилання сторінок сайту: свої сторінки → #p/…, головна → #home, решта — у новій вкладці
function fixLinks(root) {
  root.querySelectorAll("a[href]").forEach((a) => {
    const href = a.getAttribute("href");
    if (/^(#|mailto:|tel:|javascript:)/i.test(href)) return;
    const u = new URL(href, SITE), path = u.pathname.replace(/^.*\/ual-infodb\//, "").replace(/\.html$/, "");
    const mine = u.origin === new URL(SITE).origin && u.pathname.indexOf("/ual-infodb/") === 0;
    if (mine && (path === "" || path === "index")) a.setAttribute("href", "#home");
    else if (mine && PAGES[path] && PAGES[path].inApp) a.setAttribute("href", "#p/" + path + (u.search || ""));
    else { a.setAttribute("href", u.href); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener"); }
  });
}
// Картинки сторінок сайту з відносними адресами (обкладинки assets/…) — з сайту, не з застосунку
function fixImgs(root) {
  root.querySelectorAll("img[src]").forEach((im) => {
    const v = im.getAttribute("src");
    if (!/^(https?:|data:|blob:|\/\/)/i.test(v)) im.setAttribute("src", new URL(v, SITE).href);
  });
}
// Сторінки сайту дописують посилання й картинки самі (картки книжок тощо) — виправляємо й ці, на льоту
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
  if (n.nodeType !== 1 || !n.closest || !n.closest(".site-page")) return;
  const root = n.parentNode || n;
  fixLinks(root); fixImgs(root);
}))).observe(document.getElementById("view"), { childList: true, subtree: true });

// --- Профіль ---
function showMe() {
  const me = App.me || {};
  document.title = "УАЛ · Профіль";
  header("Профіль");
  view.innerHTML = `<section class="home-hero"><span class="eyebrow">${esc(me.role || "Учасник")}</span><h1>${esc(me.name || "")}</h1></section>
    <section class="card me-card">
      <div class="me-top"><span class="ava">${esc(initials(me.name))}</span><div><b>${esc(me.name || "")}</b>
        <small>логін ${esc(me.login || "")}${me.cad ? " · каденція " + esc(me.cad) : ""}${me.admin ? " · адмін" : ""}</small></div></div>
      ${(me.pos || []).length ? `<ul class="pos">${me.pos.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : `<p class="pos-empty">У поточній каденції посад немає.</p>`}
      <div class="out-row"><small>🔔 Сповіщення на цьому пристрої: <b id="pst">…</b></small><button class="btn ghost" type="button" id="ptog" hidden></button></div>
      <div class="out-row"><small>Цей пристрій: ${esc(App.device.slice(0, 6))}…</small><button class="btn ghost" type="button" id="out">Вийти</button></div>
    </section>`;
  (async () => {
    const st = await App.pushState(), t = $("ptog"), lab = { on: "увімкнено", off: "вимкнено", denied: "заборонено в налаштуваннях телефона", unsupported: "не підтримуються" };
    if (!$("pst")) return;
    $("pst").textContent = lab[st];
    if (st === "on" || st === "off") {
      t.hidden = false; t.textContent = st === "on" ? "Вимкнути" : "Увімкнути";
      t.addEventListener("click", async () => { busy(t, true, "…"); const r = st === "on" ? await App.pushOff() : await App.pushOn(); busy(t, false); if (!r.ok) t.insertAdjacentHTML("afterend", warn(r.error)); else showMe(); });
    }
  })();
  $("out").addEventListener("click", async (e) => { busy(e.target, true, "Виходимо…"); await App.logout(); location.hash = "#login"; route(); });
}

// Service worker — лише в межах папки застосунку (scope ./), не для робочого сайту
if (App.token && !Install.must) App.pushRefresh().catch(() => {});
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});
}
route();
})();
