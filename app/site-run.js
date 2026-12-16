// Сторінки сайту всередині застосунку.
// Сторінку беремо з робочого сайту (лише HTML і його скрипти — читання), а замість core.js сайту даємо свій UAL:
// дані — з ТЕСТОВОГО бекенду застосунку (він читає робочі таблиці), запис (F4, книжки) — теж у тестовий бекенд.
// Ключі localStorage сайту («ual-…») не чіпаємо: усе своє — в «ualapp-…».

// ⚠️ Застосунок на тому ж домені, що й робочий сайт, тож localStorage спільний. Скрипти сторінок сайту пишуть ключі «ual-…»
// (кеш бібліотеки тощо) — тут вони потрапляють у «ualapp-site-…», і кеш робочого сайту лишається недоторканим.
(() => {
  const S = Storage.prototype, ren = (k) => (/^ual-/.test(String(k)) ? "ualapp-site-" + String(k).slice(4) : k);
  const g = S.getItem, st = S.setItem, rm = S.removeItem;
  S.getItem = function (k) { return g.call(this, ren(k)); };
  S.setItem = function (k, v) { return st.call(this, ren(k), v); };
  S.removeItem = function (k) { return rm.call(this, ren(k)); };
})();

// Адреса, куди сторінки сайту шлють запити (f4.html, library.js) — ТЕСТОВИЙ Apps Script, не робочий
var UAL_API_URL = (typeof UALAPP_CONFIG !== "undefined" && UALAPP_CONFIG.api) || "";

const UAL = (() => {
  const listeners = [];
  let fresh = null;              // свіжі дані цього запуску застосунку
  function data(key, cb) {
    const now = fresh || App.cachedData();
    if (now && now[key]) cb(now[key]);
    if (fresh) { if (!now[key]) cb(null); return; }
    listeners.push([key, cb, !!(now && now[key])]);
  }
  // app.js кличе після кожного App.refresh()
  function fed(d) {
    fresh = d || {};
    listeners.splice(0).forEach(([key, cb, had]) => { if (fresh[key] || !had) cb(fresh[key] || null); });
  }
  function putData(key, part) {
    const all = App.cachedData();
    all[key] = Object.assign({}, all[key] || {}, part);
    try { localStorage.setItem("ualapp-data", JSON.stringify(all)); } catch (e) {}
    if (fresh) fresh[key] = all[key];
  }
  function birthdays(cb) {
    if (!App.token) return cb(null);
    data("bdays", (r) => cb(r && r.ok && Array.isArray(r.people) ? r.people : []));
  }
  const noop = () => {};
  return {
    data, fed, putData, birthdays,
    reset() { fresh = null; listeners.length = 0; },
    get token() { return App.token; }, get me() { return App.me ? App.me.name : ""; },
    // роль для сторінок сайту: «Адмін» (галочка в «Людях») або роль з «Людей»: Студент / Ментор / Керівник осередку
    get role() { const m = App.me; return !m ? "Студент" : m.admin ? "Адмін" : m.kind || "Студент"; },
    get device() { return App.device; }, get ua() { return App.ua; }, get type() { return App.type; },
    clearIdentity: noop, setIdentity: noop, logView: noop, checkBlock: noop, rememberName: noop, noticeSeen: noop,
    notices: () => [], maint: () => ({}), hidden: () => [], lastName: () => "",
    logout: () => App.logout().then(() => { location.hash = "#login"; }),
  };
})();

const SiteRun = (() => {
  const loaded = {};            // зовнішні скрипти сайту (дані, бібліотеки) вантажимо один раз
  let timers = [];
  const SKIP = /\/(core|site|xmas)\.js(\?|$)/;
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    return (loaded[src] = new Promise((res) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = res;
      document.body.appendChild(s);
    }));
  }
  // Вбудований скрипт сторінки: у власній функції (щоб змінні сторінок не конфліктували між собою),
  // таймери сторінки зупиняємо, коли з неї йдемо
  function runInline(code) {
    return new Promise((res) => {
      const wrapped = "(function (setInterval) {\n" + code + "\n})(function (f, ms) { const id = window.setInterval(f, ms); SiteRun.timer(id); return id; });";
      const url = URL.createObjectURL(new Blob([wrapped], { type: "text/javascript" }));
      const s = document.createElement("script");
      s.src = url;
      s.onload = s.onerror = () => { URL.revokeObjectURL(url); s.remove(); res(); };
      document.body.appendChild(s);
    });
  }
  function stop() { timers.forEach((id) => clearInterval(id)); timers = []; }
  // doc — розібрана сторінка сайту, base — її адреса
  async function run(doc, base) {
    stop();
    const scripts = [...doc.querySelectorAll("script")];
    for (const sc of scripts) {
      const src = sc.getAttribute("src");
      if (src && !SKIP.test(src)) await loadScript(new URL(src, base).href);
    }
    const inline = scripts.filter((sc) => !sc.getAttribute("src")).map((sc) => sc.textContent).join("\n;\n");
    if (inline.trim()) await runInline(inline);
  }
  return { run, stop, timer: (id) => timers.push(id) };
})();
