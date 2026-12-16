// Service worker тестового застосунку. Scope — лише папка застосунку (/ual-app/), робочий сайт не чіпає.
// Оболонка (HTML, CSS, JS, іконки) — в кеші, щоб застосунок відкривався й без інтернету.
// Запити до серверів (Apps Script, Worker) не кешуємо: дані зберігає сам застосунок.
const CACHE = "ualapp-shell-v16";
const SHELL = ["./", "index.html", "app/config.js", "app/core.js", "app/site-run.js", "app/app.js", "app/install.js", "app/style.css", "manifest.webmanifest", "icons/logo.svg", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("ualapp-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Свої файли й тексти сторінок сайту (/ual-infodb/ — лише читаємо): спершу мережа, без мережі — з кешу
const SITE_PATH = "/ual-infodb/";
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  const mine = url.pathname.startsWith(new URL("./", location).pathname), site = url.pathname.startsWith(SITE_PATH) && /(\.html|\.css|\.js)$/.test(url.pathname);
  if (e.request.method !== "GET" || url.origin !== location.origin || !(mine || site)) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});

// --- Push-сповіщення (тестовий Worker ual-app-edge): розсилки, загальна збірка, нагадування про лекції
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { title: "УАЛ", body: e.data ? e.data.text() : "" }; }
  const title = m.title || "УАЛ";
  const opts = { body: m.body || "", icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: m.tag || undefined, renotify: !!m.tag,
                 data: { url: m.url || "./#home", urgent: !!m.urgent, id: m.id || "", title, body: m.body || "" }, lang: "uk" };
  if (m.urgent) { opts.requireInteraction = true; opts.vibrate = [400, 150, 400, 150, 800]; opts.actions = [{ action: "go", title: "Я йду" }]; }
  e.waitUntil((async () => {
    await self.registration.showNotification(title, opts);
    // застосунок відкритий — тривожний екран зі звуком (у сповіщенні звук лише системний)
    if (m.urgent) (await self.clients.matchAll({ type: "window" })).forEach((c) => c.postMessage({ type: "urgent", id: m.id || "", title, body: m.body || "" }));
  })());
});
self.addEventListener("notificationclick", (e) => {
  const d = e.notification.data || {};
  e.notification.close();
  const url = new URL(d.urgent ? "./#zbirka/" + encodeURIComponent(d.id) + (e.action === "go" ? "/go" : "") : d.url || "./#home", self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = wins.find((c) => c.url.indexOf(self.registration.scope) === 0);
    if (w) { await w.focus(); return w.navigate ? w.navigate(url).catch(() => w.postMessage({ type: "go", url })) : w.postMessage({ type: "go", url }); }
    return self.clients.openWindow(url);
  })());
});
