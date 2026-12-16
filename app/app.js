// Екрани застосунку. Маршрут — у хеші адреси: #login, #home, #p/<сторінка>, #me (#s/<розділ> → перша сторінка розділу).
(() => {
const $ = (id) => document.getElementById(id);
const view = $("view");
const SITE = (typeof UALAPP_CONFIG !== "undefined" && UALAPP_CONFIG.site) || "https://fixerhack.github.io/ual-infodb/";

// Розділи — ті самі, що на сайті (ual-infodb/assets/site.js).
// in: true — сторінка з текстом, застосунок показує її в себе (текст береться з сайту, правиться там).
// Решта поки відкривається на сайті: їм потрібні дані з таблиць — переносимо на етапі 3.
const SECTIONS = [
  { id: "rozklad", t: "Розклад", ico: "🗓️", acc: "#3d8bfd", d: "Розклад дня й тижня: що, коли й хто черговий", pages: [["rozklad", "Розклад"]] },
  { id: "f4", t: "F4", ico: "📝", acc: "#e07a5f", d: "Заявка на вільний день, звіт і розклад F4", pages: [["f4", "Заявка на вільний день"], ["f4-rozklad", "Розклад F4"]] },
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

function header(section, page) {
  const me = App.me;
  // Підменю розділу — пігулки під шапкою, як на сайті (лише якщо в розділі кілька сторінок)
  const sub = $("sub"), list = page ? shown(page.sec) : [];
  if (list.length > 1) {
    sub.hidden = false;
    sub.innerHTML = `<div class="wrap">${list.map(([slug, t, ext]) => ext
      ? `<a href="${esc(extUrl(slug))}" target="_blank" rel="noopener">${esc(t)} ↗</a>`
      : `<a href="#p/${encodeURIComponent(slug)}"${slug === page.slug ? ' class="active" aria-current="page"' : ""}>${esc(t)}</a>`).join("")}</div>`;
    const row = sub.firstElementChild, act = row.querySelector("a.active");
    if (act) row.scrollLeft = act.offsetLeft - (row.clientWidth - act.offsetWidth) / 2;
  } else { sub.hidden = true; sub.innerHTML = ""; }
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
  if (h.startsWith("s/")) { const s = SECTIONS.find((x) => x.id === h.slice(2)); location.replace("#" + (s ? "p/" + shown(s)[0][0] : "home")); return; }
  if (!h.startsWith("p/") && location.search) history.replaceState(null, "", location.pathname + location.hash);
  if (h.startsWith("p/")) { const [slug, q] = decodeURIComponent(h.slice(2)).split("?"); return showPage(slug, q || ""); }
  SiteRun.stop();
  if (h === "me") return showMe();
  if (h === "panel" || h.startsWith("panel/")) return showPanel(h.split("/")[1]);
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
const tile = (s) => `<a class="cat" href="#p/${shown(s)[0][0]}" style="--acc:${s.acc}">
    <span class="cat-ico" aria-hidden="true">${s.ico}</span><h3>${esc(s.t).replace("Самоврядування", "Само\u00ADврядування").replace("Партнерства", "Партнер\u00ADства")}</h3><p>${esc(s.d)}</p></a>`;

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
      ${isStaff(me) ? `<a class="card panel-card" href="#panel"><span class="cat-ico" aria-hidden="true">🛠️</span>
        <div><b>Панель ${me.admin ? "адміна" : "ментора"}</b><small>Заявки F4 · оголошення і збірка · люди</small></div>
        <span class="pn-badge" id="pn-badge"${PD && pending(PD) ? "" : " hidden"}>${PD ? pending(PD) : ""}</span><span class="pn-go" aria-hidden="true">→</span></a>` : ""}
      <div id="push-card"></div>
      <section><div class="section-title"><span class="num">${(me.pos || []).length ? "02" : "01"}</span><h2>Розділи</h2></div>
        <div class="cats">${SECTIONS.map(tile).join("")}</div></section>`;
  };
  draw();
  pushCard();
  if (isStaff(App.me) && !PD) panelLoad().then(() => { const b = $("pn-badge"); if (b && PD) { b.textContent = pending(PD); b.hidden = !pending(PD); } });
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
// --- Сторінка сайту: <main> і скрипти сторінки беремо з робочого сайту (лише читання), дані дає UAL (site-run.js).
// Посилання між сторінками — всередині застосунку; ?параметри сторінки (knyha?id=…) кладемо в адресу застосунку.
const pageCache = {};
async function showPage(slug, query) {
  const p = PAGES[slug];
  if (!p) { location.hash = "#home"; return; }
  if (!p.inApp) { window.open(extUrl(slug), "_blank", "noopener"); location.replace("#home"); return; }
  const want = location.hash;
  document.title = "УАЛ · " + p.t;
  header(p.sec.t, p);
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
    <p class="sk-more"><a href="#home">← Головна</a></p>`;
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
      ${isStaff(me) ? `<div class="out-row"><small>🛠️ Панель ${me.admin ? "адміна" : "ментора"}</small><a class="btn ghost" href="#panel">Відкрити</a></div>` : ""}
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

// ===========================================================================
// Панель менторів і адмінів: заявки F4, оголошення / загальна збірка, люди (backend/Panel.gs)
// ===========================================================================
const STAFF = ["Ментор", "Керівник осередку"];
const isStaff = (me) => !!me && (me.admin || STAFF.indexOf(me.kind) >= 0);
const PN_TABS = [["f4", "Заявки F4"], ["send", "Оголошення"], ["people", "Люди"]];
let PD = null;                                         // останні дані панелі
const pn = { tab: "f4", open: "", q: "", filter: "all", to: [], pickTo: false, pass: null, form: {} };
const pending = (d) => d.f4.filter((x) => x.status === "На розгляді").length;
const dayText = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d, 12).toLocaleDateString("uk-UA", { weekday: "short", day: "numeric", month: "long" }); };
const dayRel = (k) => { const t = new Date(); t.setHours(12, 0, 0, 0); const [y, m, d] = k.split("-").map(Number); const n = Math.round((new Date(y, m - 1, d, 12) - t) / 864e5); return n === 0 ? "сьогодні" : n === 1 ? "завтра" : n > 1 ? "через " + n + " дн." : ""; };

async function panelLoad() {
  const r = await App.post({ action: "panel", token: App.token });
  if (r.ok) PD = r;
  return r;
}
function toast(msg, bad) {
  let t = $("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.className = "toast" + (bad ? " bad" : ""); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, bad ? 5000 : 2600);
}
async function pnAct(body, btn, okMsg) {
  if (btn) busy(btn, true, "…");
  const r = await App.post(Object.assign({ token: App.token }, body));
  if (btn && btn.isConnected) busy(btn, false);
  if (r.auth === false) { location.hash = "#login"; return null; }
  if (!r.ok) { toast(r.error || "Не вдалося", true); return null; }
  PD = r;
  if (okMsg) toast(okMsg);
  return r;
}

async function showPanel(tab) {
  const me = App.me;
  if (!isStaff(me)) { location.replace("#home"); return; }
  pn.tab = PN_TABS.some((t) => t[0] === tab) ? tab : "f4";
  document.title = "УАЛ · Панель";
  header("Панель");
  const sub = $("sub");
  sub.hidden = false;
  sub.innerHTML = `<div class="wrap">${PN_TABS.map(([id, t]) => `<a href="#panel/${id}"${id === pn.tab ? ' class="active" aria-current="page"' : ""}>${t}${id === "f4" && PD && pending(PD) ? ` <span class="pill-n">${pending(PD)}</span>` : ""}</a>`).join("")}</div>`;
  view.innerHTML = `<section class="home-hero pn-hero"><span class="eyebrow">Панель ${me.admin ? "адміна" : "ментора"}</span>
      <h1>${PN_TABS.find((t) => t[0] === pn.tab)[1]}</h1></section><div id="pn">${PD ? "" : `<p class="note">Завантажуємо…</p>`}</div>`;
  if (PD) drawPanel();
  const r = await panelLoad();
  if (!location.hash.startsWith("#panel")) return;
  if (r.auth === false) { location.hash = "#login"; return; }
  if (!r.ok) { $("pn").innerHTML = warn(r.error); return; }
  if (!pn.typing) drawPanel();
  const n = sub.querySelector('a[href="#panel/f4"]');
  if (n) n.innerHTML = "Заявки F4" + (pending(PD) ? ` <span class="pill-n">${pending(PD)}</span>` : "");
}
function drawPanel() {
  const box = $("pn");
  if (!box || !PD) return;
  if (pn.tab === "f4") return drawF4(box);
  if (pn.tab === "send") return drawSend(box);
  return drawPeople(box);
}

// --- Заявки F4
function drawF4(box) {
  const wait = PD.f4.filter((x) => x.status === "На розгляді"), yes = PD.f4.filter((x) => x.status === "Дозволено");
  const byDay = {};
  yes.forEach((x) => { (byDay[x.date] = byDay[x.date] || []).push(x.name); });
  box.innerHTML = `<section><div class="section-title"><span class="num">${wait.length}</span><h2>На розгляді</h2></div>
      ${wait.length ? wait.map((x) => `<article class="card pn-req" data-id="${esc(x.id)}">
        <div class="pn-req-top"><span class="ava">${esc(initials(x.name))}</span><div><b>${esc(x.name)}</b><small>${esc(dayText(x.date))} · ${esc(dayRel(x.date))}</small></div></div>
        <p class="pn-reason">${esc(x.reason || "Без причини")}</p>
        <textarea class="field pn-com" rows="2" maxlength="300" placeholder="Коментар студенту (для відмови — обов'язково)"></textarea>
        <div class="pn-btns"><button class="btn pn-yes" type="button">✅ Дозволити</button><button class="btn ghost pn-no" type="button">Відмовити</button></div>
      </article>`).join("") : `<div class="card pn-empty">🎉 Нових заявок немає</div>`}</section>
    <section><div class="section-title"><span class="num">14</span><h2>Дозволено на 2 тижні</h2></div>
      ${Object.keys(byDay).length ? `<div class="card pn-list">${Object.keys(byDay).sort().map((k) => `<div class="pn-li"><b>${esc(dayText(k))}</b><span>${byDay[k].map(esc).join(", ")}</span></div>`).join("")}</div>`
        : `<div class="card pn-empty">Поки нікого</div>`}</section>`;
  box.querySelectorAll(".pn-req").forEach((card) => {
    const com = card.querySelector(".pn-com"), id = card.dataset.id;
    const go = async (status, btn) => {
      if (status === "no" && com.value.trim().length < 3) { com.classList.add("need"); com.focus(); toast("Напиши причину відмови — студент її побачить", true); return; }
      const x = PD.f4.find((y) => y.id === id);
      if (await pnAct({ action: "pF4", id, status, comment: com.value.trim() }, btn, status === "yes" ? "✅ Дозволено: " + x.name : "Відмовлено: " + x.name)) showPanel("f4");
    };
    card.querySelector(".pn-yes").addEventListener("click", (e) => go("yes", e.currentTarget));
    card.querySelector(".pn-no").addEventListener("click", (e) => go("no", e.currentTarget));
    com.addEventListener("input", () => com.classList.remove("need"));
  });
}

// --- Оголошення й загальна збірка
function drawSend(box) {
  const f = pn.form, active = PD.people.filter((x) => x.ok && x.role !== "Пішов(ла) з УАЛ");
  box.innerHTML = `<form class="card pn-form" id="pnf" novalidate>
      <div class="pn-seg" role="radiogroup" aria-label="Кому">
        <button type="button" role="radio" aria-checked="${!pn.pickTo}" data-to="all">Усім</button>
        <button type="button" role="radio" aria-checked="${pn.pickTo}" data-to="pick">Вибраним${pn.to.length ? " · " + pn.to.length : ""}</button></div>
      ${pn.pickTo ? `<div class="pn-pick">${active.map((x) => `<label class="pn-chk"><input type="checkbox" value="${esc(x.login)}"${pn.to.indexOf(x.login) >= 0 ? " checked" : ""}><span>${esc(x.name)}</span><small>${esc(x.role)}</small></label>`).join("")}</div>` : ""}
      <label>Заголовок<input class="field" id="pnt" maxlength="80" value="${esc(f.title || "")}" placeholder="Напр.: Лекція о 15:00 у залі"></label>
      <label><span>Текст <small class="opt">(необов'язково)</small></span><textarea class="field" id="pnb" rows="3" maxlength="600">${esc(f.body || "")}</textarea></label>
      <label class="pn-urgent"><input type="checkbox" id="pnu"${f.urgent ? " checked" : ""}><span><b>🚨 Загальна збірка</b><small>Гучна тривога на телефоні й кнопка «Я йду» — ти побачиш, хто йде</small></span></label>
      <button class="btn" type="submit" id="pns">${f.urgent ? "🚨 Оголосити збірку" : "Надіслати"}</button>
      <p class="note">Отримують ті, хто ввімкнув сповіщення в застосунку.</p>
    </form>
    <section><div class="section-title"><span class="num">↺</span><h2>Останні</h2><button class="btn ghost pn-ref" type="button" id="pnr">Оновити</button></div>
      ${PD.sends.length ? PD.sends.map((m) => `<article class="card pn-sent${m.urgent ? " urgent" : ""}">
        <div class="pn-sent-top"><b>${m.urgent ? "🚨 " : ""}${esc(m.title)}</b><small>${esc(m.at)}</small></div>
        ${m.body ? `<p>${esc(m.body)}</p>` : ""}<small class="pn-meta">Кому: ${esc(m.to)} · ${esc(m.state.replace(/^✅\s*[\d.]+\s[\d:]+\s·\s/, "✅ "))}</small>
        ${m.urgent ? `<div class="pn-ack"><b>Я йду: ${m.ack.length}</b>${m.ack.length ? `<span>${m.ack.map(esc).join(", ")}</span>` : ""}</div>` : ""}
      </article>`).join("") : `<div class="card pn-empty">Ще нічого не надсилали</div>`}</section>`;
  const keep = () => { f.title = $("pnt").value; f.body = $("pnb").value; f.urgent = $("pnu").checked; };
  box.querySelectorAll(".pn-seg button").forEach((b) => b.addEventListener("click", () => { keep(); pn.pickTo = b.dataset.to === "pick"; drawSend(box); }));
  box.querySelectorAll(".pn-pick input").forEach((c) => c.addEventListener("change", () => {
    pn.to = [...box.querySelectorAll(".pn-pick input:checked")].map((x) => x.value);
    box.querySelector('[data-to="pick"]').textContent = "Вибраним" + (pn.to.length ? " · " + pn.to.length : "");
  }));
  $("pnu").addEventListener("change", () => { $("pns").textContent = $("pnu").checked ? "🚨 Оголосити збірку" : "Надіслати"; });
  ["pnt", "pnb"].forEach((id) => { $(id).addEventListener("focus", () => { pn.typing = true; }); $(id).addEventListener("blur", () => { pn.typing = false; }); });
  $("pnr").addEventListener("click", async (e) => { busy(e.currentTarget, true, "…"); await panelLoad(); drawSend(box); });
  $("pnf").addEventListener("submit", async (e) => {
    e.preventDefault(); keep();
    if (f.title.trim().length < 2) { $("pnt").focus(); return toast("Напиши заголовок", true); }
    if (pn.pickTo && !pn.to.length) return toast("Обери, кому надіслати", true);
    const who = pn.pickTo ? pn.to.length + " люд." : "усім";
    if (f.urgent && !confirm("Оголосити загальну збірку " + who + "? Телефони гучно задзвонять.")) return;
    const r = await pnAct({ action: "pSend", title: f.title.trim(), body: f.body.trim(), urgent: f.urgent, to: pn.pickTo ? pn.to : [] }, $("pns"), f.urgent ? "🚨 Збірку оголошено" : "✅ Надіслано");
    if (r) { pn.form = {}; pn.to = []; pn.pickTo = false; drawSend(box); }
  });
}

// --- Люди
const PN_FILTERS = [["all", "Усі"], ["Студент", "Студенти"], ["Ментор", "Ментори"], ["ban", "Бан F4"], ["closed", "Без доступу"]];
function drawPeople(box) {
  const q = pn.q.trim().toLowerCase();
  const list = PD.people.filter((x) => (pn.filter === "all" ? x.role !== "Пішов(ла) з УАЛ" : pn.filter === "ban" ? x.f4ban : pn.filter === "closed" ? !x.ok : x.role === pn.filter)
    && (!q || x.name.toLowerCase().indexOf(q) >= 0 || x.login.indexOf(q) >= 0));
  box.innerHTML = `${pn.pass ? `<div class="card pn-pass" role="alert"><small>Новий пароль · ${esc(pn.pass.name)}</small>
        <div class="pn-pass-row"><small>логін</small><code>${esc(pn.pass.login)}</code><small>пароль</small><code class="big">${esc(pn.pass.password)}</code></div>
        <small>Передай людині особисто. Старі входи на її пристроях скинуто.</small>
        <div class="pn-btns"><button class="btn" type="button" id="pcopy">Скопіювати</button><button class="btn ghost" type="button" id="pclose">Готово</button></div></div>` : ""}
    <div class="pn-tools"><input class="field" id="pq" type="search" placeholder="Пошук за іменем" value="${esc(pn.q)}" autocomplete="off">
      <div class="pn-chips">${PN_FILTERS.map(([id, t]) => `<button type="button" data-f="${id}"${pn.filter === id ? ' class="on"' : ""}>${t}</button>`).join("")}</div></div>
    <div class="pn-people">${list.length ? list.map((x) => personRow(x)).join("") : `<div class="card pn-empty">Нікого не знайдено</div>`}</div>`;
  const qi = $("pq");
  qi.addEventListener("input", () => { pn.q = qi.value; const at = qi.selectionStart; drawPeople(box); const n = $("pq"); n.focus(); n.setSelectionRange(at, at); });
  box.querySelectorAll(".pn-chips button").forEach((b) => b.addEventListener("click", () => { pn.filter = b.dataset.f; drawPeople(box); }));
  if (pn.pass) {
    $("pcopy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(pn.pass.login + " / " + pn.pass.password); toast("Скопійовано"); } catch (e) { toast("Не вдалося скопіювати — перепиши вручну", true); } });
    $("pclose").addEventListener("click", () => { pn.pass = null; drawPeople(box); });
  }
  box.querySelectorAll(".pn-person").forEach((row) => {
    const login = row.dataset.login, x = PD.people.find((y) => y.login === login);
    row.querySelector(".pn-person-head").addEventListener("click", () => { pn.open = pn.open === login ? "" : login; drawPeople(box); });
    const act = async (body, btn, msg) => { if (await pnAct(Object.assign({ action: "pPerson", login }, body), btn, msg)) { if (PD.password) { pn.pass = { login: PD.login, name: PD.name, password: PD.password }; delete PD.password; } drawPeople(box); scrollTo(0, pn.pass && body.op === "pass" ? 0 : scrollY); } };
    row.querySelectorAll("[data-ban]").forEach((b) => b.addEventListener("click", () => act({ op: "f4ban", value: b.dataset.ban !== "off", days: Number(b.dataset.ban) || 0 }, b, b.dataset.ban === "off" ? "Бан F4 знято" : "Бан F4 поставлено")));
    const role = row.querySelector(".pn-role");
    if (role) role.addEventListener("change", () => act({ op: "role", value: role.value }, null, "Роль: " + role.value));
    const pass = row.querySelector(".pn-passbtn");
    if (pass) pass.addEventListener("click", () => { if (confirm("Видати новий пароль для «" + x.name + "»? Старий перестане діяти, входи на пристроях скинуться.")) act({ op: "pass" }, pass, ""); });
    const acc = row.querySelector(".pn-acc");
    if (acc) acc.addEventListener("click", () => { if (x.ok && !confirm("Закрити доступ для «" + x.name + "»? Людину буде виведено з усіх пристроїв.")) return; act({ op: "access", value: !x.ok }, acc, x.ok ? "Доступ закрито" : "Доступ відкрито"); });
  });
}
function personRow(x) {
  const open = pn.open === x.login, admin = PD.admin, mine = x.name === PD.me;
  const tags = [x.admin ? `<span class="tag">адмін</span>` : "", x.f4ban ? `<span class="tag warn-t">бан F4${x.f4until ? " до " + esc(dayText(x.f4until)) : ""}</span>` : "", !x.ok ? `<span class="tag bad-t">без доступу</span>` : ""].join("");
  return `<div class="card pn-person${open ? " open" : ""}" data-login="${esc(x.login)}">
    <button class="pn-person-head" type="button" aria-expanded="${open}"><span class="ava">${esc(initials(x.name))}</span>
      <span class="pn-pn"><b>${esc(x.name)}</b><small>${esc(x.role)}${admin && x.devs !== undefined ? " · пристроїв " + x.devs : ""}</small>${tags ? `<span class="pn-tags">${tags}</span>` : ""}</span><span class="pn-chev" aria-hidden="true">›</span></button>
    ${open ? `<div class="pn-acts">
      <div class="pn-act"><span>F4</span><div class="pn-btns">${x.f4ban ? `<button class="btn ghost" type="button" data-ban="off">Зняти бан F4</button>`
        : `<button class="btn ghost" type="button" data-ban="7">Бан на 7 днів</button><button class="btn ghost" type="button" data-ban="30">На 30 днів</button><button class="btn ghost" type="button" data-ban="0">До зняття</button>`}</div></div>
      ${admin ? `<div class="pn-act"><span>Роль</span><select class="field pn-role">${PD.roles.map((r) => `<option${r === x.role ? " selected" : ""}>${esc(r)}</option>`).join("")}</select></div>
      <div class="pn-act"><span>Вхід</span><div class="pn-btns"><button class="btn ghost pn-passbtn" type="button">🔑 Новий пароль</button>
        ${mine ? "" : `<button class="btn ghost pn-acc${x.ok ? " danger" : ""}" type="button">${x.ok ? "Закрити доступ" : "Відкрити доступ"}</button>`}</div></div>` : ""}
    </div>` : ""}</div>`;
}

// Service worker — лише в межах папки застосунку (scope ./), не для робочого сайту
if (App.token && !Install.must) App.pushRefresh().catch(() => {});
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});
}
route();
})();
