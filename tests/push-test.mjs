// Тести push-сповіщень Worker'а: шифрування (розшифровуємо як браузер), підпис VAPID, підписки, розсилка пакетами, нагадування.
// Запуск: node tests/backend-test.js && node tests/push-test.mjs
import fs from "fs";
import { fileURLToPath } from "url";
const here = fileURLToPath(new URL(".", import.meta.url));
const fx = JSON.parse(fs.readFileSync(here + ".edge-fixture.json", "utf8"));
const W = await import(here + "../edge/worker.js"), worker = W.default;
const { b64u } = await import(here + "../edge/push.js");
const subtle = crypto.subtle, te = (s) => new TextEncoder().encode(s);
let fails = 0;
const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) { fails++; process.exitCode = 1; } };

// --- KV з list / metadata / delete
const kv = new Map();
const SNAP = {
  get: async (k, o) => { const v = kv.get(k); return v == null ? null : (o && o.type === "json") || o === "json" ? JSON.parse(v.v) : v.v; },
  put: async (k, v, o) => { kv.set(k, { v, m: o && o.metadata }); },
  delete: async (k) => { kv.delete(k); },
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).sort().map((k) => ({ name: k, metadata: kv.get(k).m })), list_complete: true }),
};
// --- ключі VAPID (як згенерує скрипт) і ключі «браузера»
const vk = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const VAPID_PUBLIC = b64u.enc(await subtle.exportKey("raw", vk.publicKey)), VAPID_PRIVATE = (await subtle.exportKey("jwk", vk.privateKey)).d;
const env = { APPS_URL: "https://apps.test/exec", ALLOWED_ORIGINS: "https://fixerhack.github.io", EDGE_SECRET: fx.secret, SNAP, VAPID_PUBLIC, VAPID_PRIVATE };
globalThis.caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => {} } };
const browser = async () => {
  const k = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  return { k, p256dh: b64u.enc(await subtle.exportKey("raw", k.publicKey)), auth: b64u.enc(crypto.getRandomValues(new Uint8Array(16))) };
};
let pushes = [], status = () => 201;
globalThis.fetch = async (u, init) => {
  u = String(u);
  if (u.startsWith("https://fcm.googleapis.com/")) { pushes.push({ u, init }); return new Response("", { status: status(u) }); }
  return new Response(JSON.stringify({ ok: false }));
};
const call = (p, init) => worker.fetch(new Request("https://edge.test" + p, init), env);
const post = (p, b, h) => call(p, { method: "POST", body: JSON.stringify(b), headers: Object.assign({ "Content-Type": "application/json" }, h || {}) });
const hkdf = async (salt, ikm, info, len) => new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), len * 8));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; a.forEach((x) => { o.set(x, i); i += x.length; }); return o; };
async function decrypt(body, b) {
  body = new Uint8Array(body);
  const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  const ua = b64u.dec(b.p256dh);
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: await subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []) }, b.k.privateKey, 256));
  const ikm = await hkdf(b64u.dec(b.auth), shared, cat(te("WebPush: info\0"), ua, asPub), 32);
  const cek = await hkdf(salt, ikm, te("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, te("Content-Encoding: nonce\0"), 12);
  const pt = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce }, await subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ct));
  ok(pt[pt.length - 1] === 2, "розшифровано: роздільник останнього запису 0x02");
  return JSON.parse(new TextDecoder().decode(pt.slice(0, -1)));
}

// знімок: розклад сьогодні з лекцією через 5 хв (київський час) + нагадування за 10 хв
const kyiv = W.reminders && (() => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { day: p.year + "-" + p.month + "-" + p.day, min: +p.hour * 60 + +p.minute }; })();
const hhmm = (m) => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const snap = JSON.parse(JSON.stringify(fx.snap));
snap.v = Date.now();
snap.remind = { min: 10, words: "лекці, лектор" };
snap.shared.schedule.days = { [kyiv.day]: { title: "", duty: [], items: [{ s: hhmm(kyiv.min + 5), t: "Лекція: як працює громада", loc: "Лекторій" }, { s: hhmm(kyiv.min + 5), t: "Обід" }, { s: hhmm(kyiv.min + 30), t: "Лекція пізніше" }] } };
ok((await post("/snapshot", snap, { Authorization: "Bearer " + fx.secret })).status === 200, "знімок прийнято");

// --- підписка
const b1 = await browser();
const sub = (b, ep) => ({ endpoint: ep || "https://fcm.googleapis.com/fcm/send/abc" + Math.random().toString(36).slice(2), keys: { p256dh: b.p256dh, auth: b.auth } });
let r = await (await post("/push/subscribe", { token: "nope", sub: sub(b1) })).json();
ok(!r.ok, "підписка без входу — ні");
r = await (await post("/push/subscribe", { token: fx.token, sub: sub(b1, "https://evil.example/x") })).json();
ok(!r.ok && [...kv.keys()].filter((k) => k.startsWith("sub:")).length === 0, "підписка на чужу адресу (не сервіс push) — ні");
const s1 = sub(b1);
r = await (await post("/push/subscribe", { token: fx.token, sub: s1 })).json();
const subKeys = () => [...kv.keys()].filter((k) => k.startsWith("sub:"));
ok(r.ok && subKeys().length === 1 && subKeys()[0].startsWith("sub:" + fx.login + ":"), "підписка збережена за логіном");
await post("/push/subscribe", { token: fx.token, sub: s1 });
ok(subKeys().length === 1, "та сама підписка двічі — один запис");

// --- розсилка
ok((await post("/push/send", { to: "all", msg: { title: "x" } })).status === 403, "розсилка без секрету — 403");
pushes = [];
r = await (await post("/push/send", { to: "all", msg: { title: "Загальна збірка!", body: "Усі в лекторій", urgent: true, id: "r7" } }, { Authorization: "Bearer " + fx.secret })).json();
ok(r.ok && r.sent === 1 && r.next === null && pushes.length === 1 && pushes[0].u === s1.endpoint, "розсилка всім: надіслано");
const h = pushes[0].init.headers;
ok(h["Content-Encoding"] === "aes128gcm" && h.Urgency === "high" && /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/.test(h.Authorization), "заголовки Web Push і VAPID");
const msg = await decrypt(pushes[0].init.body, b1);
ok(msg.title === "Загальна збірка!" && msg.urgent === true && msg.id === "r7", "браузер розшифрує повідомлення");
const [hd, pl, sg] = h.Authorization.slice(8).split(", k=")[0].split(".");
const claims = JSON.parse(new TextDecoder().decode(b64u.dec(pl)));
const vOk = await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vk.publicKey, b64u.dec(sg), te(hd + "." + pl));
ok(vOk && claims.aud === "https://fcm.googleapis.com" && claims.exp > Date.now() / 1000, "підпис VAPID справжній, aud — сервіс push");
pushes = [];
r = await (await post("/push/send", { to: ["інший"], msg: { title: "x" } }, { Authorization: "Bearer " + fx.secret })).json();
ok(r.sent === 0 && pushes.length === 0, "розсилка іншим людям — цьому пристрою нічого");

// пакети по 40 і мертві підписки
for (let i = 0; i < 45; i++) await SNAP.put("sub:bulk" + String(i).padStart(2, "0") + ":x", "1", { metadata: { e: "https://fcm.googleapis.com/fcm/send/b" + i, p: b1.p256dh, a: b1.auth, l: "bulk" + i } });
status = (u) => (u.endsWith("/b3") ? 410 : 201);
pushes = [];
r = await (await post("/push/send", { to: "all", msg: { title: "Пакети" } }, { Authorization: "Bearer " + fx.secret })).json();
ok(pushes.length === 40 && r.next === 40 && r.total === 46 && r.gone === 1, "не більше 40 за раз; мертва підписка (410) прибрана");
r = await (await post("/push/send", { to: "all", msg: { title: "Пакети" }, from: 40 }, { Authorization: "Bearer " + fx.secret })).json();
ok(r.next === null && pushes.length === 45, "другий пакет — решта");
status = () => 201;
for (const k of subKeys()) if (k.startsWith("sub:bulk")) kv.delete(k);

// --- нагадування про лекції
pushes = [];
let done = await W.reminders(env);
ok(done.length === 1 && pushes.length === 1, "нагадування: лише лекція, що почнеться в межах 10 хв (не обід, не пізніша)");
const rm = await decrypt(pushes[0].init.body, b1);
ok(/За 5 хв: Лекція: як працює громада/.test(rm.title) && /Лекторій/.test(rm.body), "текст нагадування: за скільки хв, назва, місце");
pushes = [];
done = await W.reminders(env);
ok(done.length === 0 && pushes.length === 0, "те саме нагадування вдруге не йде");

// --- відписка
await post("/push/unsubscribe", { token: fx.token, endpoint: s1.endpoint });
ok(subKeys().length === 0, "відписка прибирає підписку");

console.log(fails ? `\n❌ Провалено: ${fails}` : "\n✅ Усі тести push пройдено");
