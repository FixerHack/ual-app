// Ядро застосунку: сховище (лише ключі «ualapp-»), код пристрою, вхід, запити до сервера, кеш даних.
//
// ⚠️ Застосунок живе на тому ж домені fixerhack.github.io, що й робочий сайт, тож localStorage спільний.
// Робочий сайт пише ключі «ual-…». Тут — ТІЛЬКИ «ualapp-…», щоб не зіпсувати вхід на робочому сайті.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const App = (() => {
  const P = "ualapp-";
  const get = (k) => { try { return localStorage.getItem(P + k) || ""; } catch (e) { return ""; } };
  const set = (k, v) => { try { v === "" || v == null ? localStorage.removeItem(P + k) : localStorage.setItem(P + k, v); } catch (e) {} };
  const API = (typeof UALAPP_CONFIG !== "undefined" && UALAPP_CONFIG.api) || "";
  const EDGE = (typeof UALAPP_CONFIG !== "undefined" && UALAPP_CONFIG.edge) || "";
  const demo = !API;

  // Код пристрою — випадковий, живе лише в цьому браузері
  let device = get("device");
  if (!device) {
    device = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => (x % 36).toString(36)).join("");
    set("device", device);
  }
  const u = navigator.userAgent;
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac OS X/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "Інше";
  const br = /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung" : /OPR\//.test(u) ? "Opera" : /Firefox|FxiOS/.test(u) ? "Firefox" : /Chrome|CriOS/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "Браузер";
  const ua = os + " · " + br, type = /iPhone|iPad|Android/.test(u) ? "Телефон" : "Ноутбук";

  let me = null;
  try { me = JSON.parse(get("me") || "null"); } catch (e) {}
  const token = () => get("token");
  function remember(r) {
    set("token", r.token);
    me = prof(r);
    set("me", JSON.stringify(me));
  }
  const prof = (r) => ({ login: r.login, name: r.name, role: r.role, admin: !!r.admin, cad: r.cad || "", pos: Array.isArray(r.pos) ? r.pos : [] });
  function forget() {
    me = null;
    ["token", "me", "data", "data-at"].forEach((k) => set(k, ""));
  }

  const cleanLogin = (l) => String(l || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").replace(/^[^a-z0-9]+/, "").slice(0, 32);

  const OFFLINE = { ok: false, offline: true, error: "Немає зв'язку з сервером. Перевір інтернет і спробуй ще раз." };
  async function post(body) {
    if (demo) return Demo.post(body);
    try {
      const r = await fetch(API, { method: "POST", body: JSON.stringify(Object.assign(body, { device, ua, type })), headers: { "Content-Type": "text/plain;charset=utf-8" } });
      return await r.json();
    } catch (e) { return OFFLINE; }
  }
  async function getApi(q) {
    if (demo) return Demo.get(q);
    try { return await (await fetch(API + "?" + new URLSearchParams(q) + "&t=" + Date.now())).json(); }
    catch (e) { return OFFLINE; }
  }

  async function login(loginName, password) {
    const l = cleanLogin(loginName);
    if (!l || !password) return { ok: false, error: "Впиши логін і пароль" };
    // пароль іде на сервер по HTTPS; там зберігається лише його хеш
    const r = await post({ action: "login", login: l, password: password.normalize("NFC") });
    if (r.ok && r.token) remember(r);
    return r;
  }
  async function logout() {
    await pushOff().catch(() => {});
    const t = token();
    forget();
    if (t) await post({ action: "logout", token: t });
  }

  // Хто я й дані розділів: спершу швидкий сервер, якщо він не відповів — Apps Script. Відповідь кешуємо.
  async function refresh() {
    let r = null;
    if (demo) r = Demo.all(token());
    else {
      const q = new URLSearchParams({ token: token(), device, t: Date.now() });
      const direct = () => fetch(API + "?all=1&" + q).then((x) => x.json());
      try {
        r = EDGE ? await fetch(EDGE + "/all?" + q, { signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined }).then((x) => (x.ok ? x.json() : Promise.reject())).then((x) => (x && x.ok ? x : direct())).catch(direct)
                 : await direct();
      } catch (e) { r = null; }
    }
    if (!r || !r.ok) return { offline: true, data: cachedData(), at: Number(get("data-at")) || 0 };
    if (r.who !== "ok") { if (token()) forget(); return { who: "none" }; }
    me = prof(r); set("me", JSON.stringify(me));
    set("data", JSON.stringify(r.data || {})); set("data-at", String(Date.now()));
    return { who: "ok", data: r.data || {} };
  }
  const cachedData = () => { try { return JSON.parse(get("data") || "{}"); } catch (e) { return {}; } };

  // --- Push-сповіщення: підписка пристрою (дозвіл — лише після натискання кнопки)
  const VAPID = (typeof UALAPP_CONFIG !== "undefined" && UALAPP_CONFIG.vapid) || "";
  const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!VAPID && !!EDGE;
  const keyBytes = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  async function pushState() {
    if (!pushSupported()) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    return sub && Notification.permission === "granted" ? "on" : "off";
  }
  async function pushOn() {
    if (!pushSupported()) return { ok: false, error: "Цей телефон / браузер не підтримує сповіщення" };
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return { ok: false, error: "Сповіщення заборонено — дозволь їх у налаштуваннях телефона для «УАЛ ТЕСТ»" };
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) });
    try {
      const r = await (await fetch(EDGE + "/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token(), sub: sub.toJSON() }) })).json();
      if (!r.ok) return r;
    } catch (e) { return OFFLINE; }
    set("push", "1");
    return { ok: true };
  }
  async function pushOff() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
      try { await fetch(EDGE + "/push/unsubscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token(), endpoint: sub.endpoint }) }); } catch (e) {}
      await sub.unsubscribe().catch(() => {});
    }
    set("push", "");
    return { ok: true };
  }
  // Підписка жива, але сервер міг її забути (новий вхід, новий Worker) — тихо оновлюємо раз за запуск
  async function pushRefresh() { if ((await pushState()) === "on") pushOn().catch(() => {}); }

  return { demo, device, ua, type, get me() { return me; }, get token() { return token(); }, login, logout, refresh, cachedData, cleanLogin, post, pushState, pushOn, pushOff, pushRefresh };
})();

// ---------------------------------------------------------------------------
// Демо-режим (немає адреси бекенду): вигаданий тестер, усе в localStorage цього браузера.
// Логін: demo · пароль: demo12345
// ---------------------------------------------------------------------------
const Demo = (() => {
  const K = "ualapp-demo";
  const ME = { name: "Тестер Демо", role: "Голова депу", kind: "Ментор", admin: true, cad: "I", pos: ["Департамент освіти · Голова депу", "Купка 2 · Учасник"] };
  const db = () => { try { return JSON.parse(localStorage.getItem(K)) || { sessions: {} }; } catch (e) { return { sessions: {} }; } };
  const save = (d) => localStorage.setItem(K, JSON.stringify(d));
  const sess = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), 350));
  async function post(b) {
    const d = db();
    if (b.action === "login") {
      if (b.login !== "demo" || b.password !== "demo12345") return wait({ ok: false, error: "Невірний логін або пароль" });
      const t = sess(); d.sessions[t] = 1; save(d);
      return wait(Object.assign({ ok: true, token: t, login: "demo" }, ME));
    }
    if (b.action === "logout") { delete d.sessions[b.token]; save(d); return wait({ ok: true }); }
    if (/^(panel|pSend|pF4|pPerson)$/.test(b.action)) return wait(panel(d, b));
    return wait({ ok: false, error: "Невідома дія" });
  }
  // Демо-панель: вигадані заявки, люди й розсилки
  const day = (n) => { const t = new Date(Date.now() + n * 864e5); return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); };
  function panel(d, b) {
    if (!d.sessions[b.token]) return { ok: false, auth: false, error: "Спершу увійди" };
    const P = d.panel = d.panel || {
      f4: [{ id: "t-1", name: "Коваль Марта", date: day(3), reason: "Сім'я · день народження бабусі", status: "На розгляді" },
        { id: "t-2", name: "Бондар Остап", date: day(5), reason: "Здоров'я · лікар", status: "На розгляді" },
        { id: "t-3", name: "Мельник Аріна", date: day(2), reason: "Справи", status: "Дозволено", comment: "" }],
      people: [["Бондар Остап", "Студент"], ["Коваль Марта", "Студент"], ["Мельник Аріна", "Студент"], ["Ментор Олена", "Ментор"], ["Тестер Демо", "Ментор", 1], ["Шевчук Ігор", "Пішов(ла) з УАЛ"]]
        .map(([name, role, admin], i) => ({ login: "u" + i, name, role, admin: !!admin, ok: i !== 5, f4ban: false, f4until: "", devs: i % 3 })),
      sends: [{ at: "16.12.2026 09:00", to: "Усім", title: "Лекція перенесена на 15:00", body: "", urgent: false, state: "✅ дійшло на 14 з 15 пристроїв", ack: [] }],
    };
    let extra = {};
    if (b.action === "pF4") {
      const r = P.f4.find((x) => x.id === b.id);
      if (b.status === "no" && String(b.comment || "").trim().length < 3) return { ok: false, error: "Напиши причину відмови — студент її побачить" };
      r.status = b.status === "yes" ? "Дозволено" : "Відмовлено"; r.comment = b.comment || "";
    }
    if (b.action === "pSend") {
      if (String(b.title || "").trim().length < 2) return { ok: false, error: "Напиши заголовок" };
      P.sends.unshift({ at: new Date().toLocaleString("uk-UA"), to: b.to && b.to.length ? P.people.filter((x) => b.to.indexOf(x.login) >= 0).map((x) => x.name).join(", ") : "Усім",
        title: b.title, body: b.body, urgent: !!b.urgent, state: "✅ дійшло на 12 з 15 пристроїв", ack: b.urgent ? ["Коваль Марта"] : [] });
    }
    if (b.action === "pPerson") {
      const x = P.people.find((y) => y.login === b.login);
      if (b.op === "f4ban") { x.f4ban = !!b.value; x.f4until = b.value && b.days ? day(b.days) : ""; }
      if (b.op === "role") x.role = b.value;
      if (b.op === "access") x.ok = !!b.value;
      if (b.op === "pass") extra = { password: "ruvo-keda-4821", login: x.login, name: x.name };
    }
    save(d);
    return Object.assign({ ok: true, admin: true, me: ME.name, roles: ["Студент", "Ментор", "Керівник осередку", "Пішов(ла) з УАЛ"],
      f4: P.f4.filter((x) => x.status !== "Відмовлено" || x.id === b.id), people: P.people, sends: P.sends }, extra);
  }
  function all(t) {
    if (!db().sessions[t]) return { ok: true, who: "none" };
    const p = Object.assign({ login: "demo" }, ME);
    return Object.assign({ ok: true, who: "ok", data: { home: Object.assign({ ok: true }, p) } }, p);
  }
  return { post, get: async () => ({ ok: false }), all, reset: () => localStorage.removeItem(K) };
})();
