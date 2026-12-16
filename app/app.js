// Екрани застосунку: вхід і головна. Маршрут — у хеші адреси (#login, #home).
const $ = (id) => document.getElementById(id);
const view = $("view");

// Розділи застосунку (етап 3 перенесе їх з робочого сайту; поки — «скоро»)
const SECTIONS = [
  { id: "schedule", ico: "🗓", t: "Розклад", d: "Сьогодні й тиждень, хто черговий" },
  { id: "f4", ico: "🌿", t: "F4", d: "Заявка на вільний день і звіт" },
  { id: "library", ico: "📚", t: "Бібліотека", d: "Взяти й повернути книжку" },
  { id: "docs", ico: "📖", t: "Документація", d: "Правила, модель, матеріали року" },
];

function route() {
  if (!App.token) return showLogin();
  return showHome();
}
window.addEventListener("hashchange", route);

function busy(btn, on, text) {
  btn.disabled = on;
  if (on) { btn.dataset.t = btn.textContent; btn.textContent = text; } else if (btn.dataset.t) btn.textContent = btn.dataset.t;
}
const warn = (msg) => (msg ? `<div class="warn" role="alert">⚠️ ${esc(msg)}</div>` : "");

// --- Вхід ---
function showLogin(error, typed) {
  const login = typed || (App.me ? App.me.login : "");
  document.title = "УАЛ · ТЕСТ | Вхід";
  view.innerHTML = `<section class="card auth">
    <img class="auth-logo" src="icons/logo.svg" alt="" width="48" height="54">
    <h1>Вхід</h1>
    <p class="muted">Тестова версія застосунку УАЛ — лише для тестерів.</p>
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

// --- Головна ---
async function showHome() {
  document.title = "УАЛ · ТЕСТ";
  const draw = (state) => {
    const me = App.me || {};
    const first = (me.name || "").split(" ")[1] || me.name || "";
    view.innerHTML = `<section class="hello">
        <span class="eyebrow">${esc(me.role || "Учасник")}</span>
        <h1>Привіт, ${esc(first)}!</h1>
        ${(me.pos || []).length ? `<ul class="pos" aria-label="Де ти зараз">${me.pos.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
        ${me.cad ? `<p class="muted cad">Каденція ${esc(me.cad)}${me.admin ? " · адмін" : ""}</p>` : ""}
        ${state && state.offline ? `<div class="warn">📴 Немає зв'язку — показуємо збережене${state.at ? " станом на " + new Date(state.at).toLocaleString("uk-UA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : ""}.</div>` : ""}
      </section>
      <section class="grid">${SECTIONS.map((s) => `<article class="card sec" data-sec="${s.id}">
        <span class="ico" aria-hidden="true">${s.ico}</span><h2>${esc(s.t)}</h2><p>${esc(s.d)}</p><span class="soon">скоро</span></article>`).join("")}</section>
      <section class="card me">
        <div><b>${esc(me.name || "")}</b><span class="muted">логін ${esc(me.login || "")} · цей пристрій: ${esc(App.device.slice(0, 6))}…</span></div>
        <button class="btn ghost" type="button" id="out">Вийти</button>
      </section>`;
    $("out").addEventListener("click", async (e) => { busy(e.target, true, "Виходимо…"); await App.logout(); location.hash = "#login"; route(); });
  };
  draw();
  const r = await App.refresh();
  if (r.who === "none") { location.hash = "#login"; return showLogin("Сесія завершилась — увійди знову"); }
  draw(r);
}

// Service worker — лише в межах папки застосунку (scope ./), не для робочого сайту
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});
}
route();
