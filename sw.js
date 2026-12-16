// Service worker тестового застосунку. Scope — лише папка застосунку (/ual-app/), робочий сайт не чіпає.
// Оболонка (HTML, CSS, JS, іконки) — в кеші, щоб застосунок відкривався й без інтернету.
// Запити до серверів (Apps Script, Worker) не кешуємо: дані зберігає сам застосунок.
const CACHE = "ualapp-shell-v3";
const SHELL = ["./", "index.html", "app/config.js", "app/core.js", "app/app.js", "app/style.css", "manifest.webmanifest", "icons/logo.svg", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("ualapp-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Свої файли: спершу мережа (щоб оновлення приходили одразу), без мережі — з кешу
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(new URL("./", location).pathname)) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
