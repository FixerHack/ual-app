// Тести Worker'а (edge/worker.js) на знімку з backend-test.js.
// Запуск: node tests/backend-test.js && node tests/edge-test.mjs
import fs from "fs";
import { fileURLToPath } from "url";
const here = fileURLToPath(new URL(".", import.meta.url));
const fx = JSON.parse(fs.readFileSync(here + ".edge-fixture.json", "utf8"));
const worker = (await import(here + "../edge/worker.js")).default;
const kv = {}, cache = {};
const env = { APPS_URL: "https://apps.test/exec", ALLOWED_ORIGINS: "https://fixerhack.github.io", EDGE_SECRET: fx.secret,
  SNAP: { get: async (k) => (kv[k] ? JSON.parse(kv[k]) : null), put: async (k, v) => { kv[k] = v; } } };
globalThis.caches = { default: { match: async (r) => cache[r.url], put: async (r, v) => { cache[r.url] = v; }, delete: async (r) => delete cache[r.url] } };
let calls = [], appsAnswer = { ok: true, proxied: true };
globalThis.fetch = async (u) => { calls.push(String(u)); return new Response(JSON.stringify(appsAnswer)); };
let fails = 0;
const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) { fails++; process.exitCode = 1; } };
const call = (p, init) => worker.fetch(new Request("https://edge.test" + p, init), env);
const push = (s) => call("/snapshot", { method: "POST", body: JSON.stringify(s), headers: { Authorization: "Bearer " + fx.secret } });

let r = await (await call("/all?token=x&device=d")).json();
ok(r.proxied && calls.length === 1, "без знімка — запит іде в Apps Script");
ok((await push(fx.snap)).status === 200, "знімок прийнято");
ok((await call("/snapshot", { method: "POST", body: "{}", headers: { Authorization: "Bearer nope" } })).status === 403, "чужий секрет — 403");
ok((await call("/snapshot", { method: "POST", body: JSON.stringify(fx.snap) })).status === 403, "без секрету — 403");

calls = [];
let res = await call("/all?token=" + fx.token + "&device=dev8", { headers: { Origin: "https://fixerhack.github.io" } });
r = await res.json();
ok(r.who === "ok" && r.login === fx.login && r.name === fx.name && r.data.home.ok && !calls.length && res.headers.get("X-Edge") === "hit", "відома сесія — відповідь зі знімка, без Apps Script");
ok(r.data.schedule && r.data.schedule.ok && r.data.f4cal.ok && r.data.council.ok && r.data.f4.mine.length === 3 && r.data.members.ok, "розділи сайту — зі знімка (спільні й особисті)");
ok(r.role === "Капітанка" && r.kind === "Студент" && r.cad === "I" && r.pos.length === 2 && r.data.home.pos[0] === "Купка 2 · Капітанка", "посади й каденція — зі знімка");
ok(res.headers.get("Access-Control-Allow-Origin") === "https://fixerhack.github.io", "CORS для застосунку");
r = await (await call("/all?device=d")).json();
ok(r.who === "none" && r.data.home.auth === false && !calls.length, "без входу — нічого");

// незнайома сесія: Apps Script каже «не знаю» → проксі
calls = []; appsAnswer = { ok: true, who: "none" };
r = await (await call("/all?token=unknown123&device=d")).json();
ok(calls.length === 2 && /check=1/.test(calls[0]) && /all=1/.test(calls[1]), "незнайома сесія: ?check, потім Apps Script");
ok(!/evil/.test(calls[1]), "у проксі йдуть лише token і device");
calls = [];
await call("/all?token=unknown123&device=d&evil=1&action=x");
ok(calls.every((u) => !/evil|action/.test(u)), "зайві параметри в Apps Script не передаються");

// нова сесія (людина щойно ввійшла) → вивчена → потім закрита
calls = []; appsAnswer = { ok: true, who: "ok", login: fx.login, name: fx.name };
r = await (await call("/all?token=newsession1&device=d")).json();
ok(r.who === "ok" && calls.length === 1, "нова сесія: один ?check, далі зі знімка");
calls = [];
r = await (await call("/all?token=newsession1&device=d")).json();
ok(r.who === "ok" && !calls.length, "удруге — без Apps Script");
appsAnswer = { ok: true, who: "none" };
await push(Object.assign({}, fx.snap, { v: Date.now() + 31000 }));
calls = [];
r = await (await call("/all?token=newsession1&device=d")).json();
ok(calls.length >= 1 && r.who !== "ok", "свіжіший знімок без цієї сесії — її забуто, вирішує Apps Script");

// застарілий знімок
await push(Object.assign({}, fx.snap, { v: Date.now() - 46 * 60000 }));
calls = []; appsAnswer = { ok: true, proxied: true };
r = await (await call("/all?token=" + fx.token)).json();
ok(r.proxied, "знімок старший за 45 хв — Apps Script");

r = await (await call("/health")).json();
ok(r.ok && typeof r.age === "number" && Object.keys(r).length === 2, "/health — лише ok і вік знімка");
console.log(fails ? `\n❌ Провалено: ${fails}` : "\n✅ Усі тести Worker'а пройдено");
