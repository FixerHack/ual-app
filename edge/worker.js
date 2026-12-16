// УАЛ App — ТЕСТ. Швидкий сервер (Cloudflare Worker ual-app-edge).
// ⚠️ Окремий від робочого ual-edge: свій KV, свій EDGE_SECRET, своя адреса Apps Script.
//
// Apps Script надсилає сюди знімок (сесії лише як SHA-256, хто є хто, дані розділів), а застосунок питає Worker:
// відповідь за десятки мілісекунд. Вхід, паролі й будь-який запис — лише в Apps Script.
//
//   GET  /all?token=&device=   — хто ти + дані розділів (як Apps Script ?all=1)
//   POST /snapshot             — новий знімок від Apps Script (Authorization: Bearer EDGE_SECRET)
//   GET  /health               — чи є знімок і скільки йому
//   POST /push/subscribe       — підписка пристрою на сповіщення { token, sub }        (людина, що ввійшла)
//   POST /push/unsubscribe     — відписка { token, endpoint }
//   POST /push/send            — розсилка { to: "all" | [логіни], msg, from }       (Apps Script, Bearer EDGE_SECRET)
//   cron щохвилини             — нагадування про лекції за N хв (з розкладу в знімку)
//
// Знімка немає, він застарів або сесія незнайома (людина щойно ввійшла) — запит іде в Apps Script.

import { sendPush, okEndpoint } from "./push.js";

const STALE_MS = 45 * 60 * 1000;
const MEM_MS = 15 * 1000;
const LEARN_S = 600, LEARN_GRACE_MS = 30 * 1000;
const NEED_LOGIN = { ok: false, auth: false };

let mem = null, memAt = 0;
const learned = new Map();

const cleanToken = (t) => String(t || "").replace(/[^a-z0-9]/gi, "").slice(0, 64);
const cleanDev = (d) => String(d || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);

async function sha(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cors(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "X-Edge",
    "Vary": "Origin",
  };
}
const json = (o, req, env, extra) => new Response(JSON.stringify(o), {
  headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, cors(req, env), extra || {}),
});

async function snapshot(env) {
  if (mem && Date.now() - memAt < MEM_MS) return mem;
  const s = await env.SNAP.get("snap", { type: "json", cacheTtl: 30 });
  if (s) { mem = s; memAt = Date.now(); }
  return s;
}

// Сесія, якої ще немає в знімку: один раз питаємо Apps Script ?check і пам'ятаємо LEARN_S секунд.
// Прийшов знімок, зроблений пізніше (LEARN_GRACE_MS), а сесії в ньому немає — її закрили: забуваємо.
const learnKey = (h) => new Request("https://edge.internal/s/" + h);
async function learnSession(h, token, env) {
  const m = learned.get(h);
  if (m && m.until > Date.now()) return m.s;
  try {
    const hit = await caches.default.match(learnKey(h));
    if (hit) { const s = await hit.json(); learned.set(h, { s, until: Date.now() + 60000 }); return s; }
  } catch (e) {}
  let r;
  try { r = await (await fetch(env.APPS_URL + "?" + new URLSearchParams({ check: "1", token }), { redirect: "follow" })).json(); }
  catch (e) { return null; }
  if (!r || r.who !== "ok" || !r.login) return null;
  const s = { l: r.login, at: Date.now() };
  learned.set(h, { s, until: Date.now() + LEARN_S * 1000 });
  try { await caches.default.put(learnKey(h), new Response(JSON.stringify(s), { headers: { "Cache-Control": "max-age=" + LEARN_S } })); } catch (e) {}
  return s;
}
async function forget(h) {
  learned.delete(h);
  try { await caches.default.delete(learnKey(h)); } catch (e) {}
}

// Запасний шлях: той самий запит — в Apps Script
async function proxy(url, req, env, why) {
  const q = new URLSearchParams({ all: "1", token: cleanToken(url.searchParams.get("token")), device: cleanDev(url.searchParams.get("device")) });
  try {
    const r = await fetch(env.APPS_URL + "?" + q.toString(), { redirect: "follow" });
    return new Response(await r.text(), {
      status: r.status,
      headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Edge": "proxy:" + why }, cors(req, env)),
    });
  } catch (e) {
    return json({ ok: false, error: "Сервер недоступний" }, req, env, { "X-Edge": "down" });
  }
}

// Хто це за кодом сесії: зі знімка або (нова сесія) — один раз через Apps Script
async function whoIs(s, token, env) {
  const h = await sha(token);
  let sess = s.sessions[h], how = "hit";
  if (!sess) {
    sess = await learnSession(h, token, env); how = "learned";
    if (sess && s.v > (sess.at || 0) + LEARN_GRACE_MS) { await forget(h); sess = null; }
  }
  return { sess, how };
}

async function all(url, req, env) {
  const s = await snapshot(env);
  if (!s || Date.now() - s.v > STALE_MS) return proxy(url, req, env, s ? "stale" : "empty");
  const token = cleanToken(url.searchParams.get("token"));
  if (!token) return json({ ok: true, who: "none", v: s.v, edge: true, data: { home: NEED_LOGIN } }, req, env, { "X-Edge": "hit" });
  const { sess, how } = await whoIs(s, token, env);
  const person = sess && s.people[sess.l];
  if (!person) return proxy(url, req, env, "session");
  const prof = { login: sess.l, name: person.n, role: person.r, kind: person.k || "Студент", admin: !!person.a, cad: person.c || "", pos: Array.isArray(person.p) ? person.p : [] };
  // розділи сайту: спільні (розклад, F4-календар, дні народження, склад) + особисті (учасники, свої F4)
  const data = Object.assign({}, s.shared || {}, person.x || {}, { home: Object.assign({ ok: true }, prof) });
  return json(Object.assign({ ok: true, who: "ok", v: s.v, edge: true, data }, prof), req, env, { "X-Edge": how });
}

async function putSnapshot(req, env) {
  const auth = req.headers.get("Authorization") || "";
  if (!env.EDGE_SECRET || (await sha(auth)) !== (await sha("Bearer " + env.EDGE_SECRET))) return new Response("forbidden", { status: 403 });
  let s;
  try { s = await req.json(); } catch (e) { return new Response("bad json", { status: 400 }); }
  if (!s || typeof s.v !== "number" || !s.sessions || !s.people) return new Response("bad snapshot", { status: 400 });
  await env.SNAP.put("snap", JSON.stringify(s));
  mem = s; memAt = Date.now();
  return new Response("ok");
}

// ---------------------------------------------------------------------------
// Push-сповіщення. Підписки — у KV: ключ «sub:<логін>:<хеш адреси>», сама підписка — у метаданих ключа
// (так список читається одним запитом). За один запит шлемо не більше PUSH_BATCH (ліміт підзапитів Cloudflare).
// ---------------------------------------------------------------------------
const PUSH_BATCH = 40, SUBS_PER_LOGIN = 5;
const cleanLogin = (l) => String(l || "").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 32);
async function body(req) { try { return await req.json(); } catch (e) { return null; } }
const authed = async (req, env) => !!env.EDGE_SECRET && (await sha(req.headers.get("Authorization") || "")) === (await sha("Bearer " + env.EDGE_SECRET));

async function subscribe(req, env) {
  const b = await body(req), s = await snapshot(env), token = cleanToken(b && b.token);
  if (!s || !token) return json({ ok: false, error: "Спершу увійди" }, req, env);
  const { sess } = await whoIs(s, token, env);
  if (!sess || !s.people[sess.l]) return json({ ok: false, auth: false, error: "Спершу увійди" }, req, env);
  const sub = b.sub || {}, keys = sub.keys || {};
  if (!okEndpoint(sub.endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(keys.p256dh || "") || !/^[A-Za-z0-9_-]{16,32}$/.test(keys.auth || ""))
    return json({ ok: false, error: "Браузер дав незнайому підписку" }, req, env);
  const mine = await env.SNAP.list({ prefix: "sub:" + sess.l + ":" });
  const key = "sub:" + sess.l + ":" + (await sha(sub.endpoint)).slice(0, 16);
  if (mine.keys.length >= SUBS_PER_LOGIN && !mine.keys.some((k) => k.name === key)) await env.SNAP.delete(mine.keys[0].name);   // найстаріший пристрій
  await env.SNAP.put(key, "1", { metadata: { e: sub.endpoint, p: keys.p256dh, a: keys.auth, l: sess.l } });
  return json({ ok: true }, req, env);
}
async function unsubscribe(req, env) {
  const b = await body(req), s = await snapshot(env), token = cleanToken(b && b.token);
  if (!s || !token || !b.endpoint) return json({ ok: true }, req, env);
  const { sess } = await whoIs(s, token, env);
  if (sess) await env.SNAP.delete("sub:" + sess.l + ":" + (await sha(String(b.endpoint))).slice(0, 16));
  return json({ ok: true }, req, env);
}
async function allSubs(env) {
  const out = [];
  let cursor;
  do {
    const r = await env.SNAP.list({ prefix: "sub:", cursor });
    r.keys.forEach((k) => { if (k.metadata && k.metadata.e) out.push({ key: k.name, l: k.metadata.l, sub: { endpoint: k.metadata.e, keys: { p256dh: k.metadata.p, auth: k.metadata.a } } }); });
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out;
}
// Один «пакет» розсилки: підписки [from, from + PUSH_BATCH). Повертає { sent, gone, next } (next = null — усе)
async function sendBatch(to, msg, from, env) {
  const list = (await allSubs(env)).filter((x) => to === "all" || (Array.isArray(to) && to.indexOf(x.l) >= 0));
  const part = list.slice(from, from + PUSH_BATCH);
  let sent = 0, gone = 0, failed = 0;
  await Promise.all(part.map(async (x) => {
    let st = 0;
    try { st = await sendPush(x.sub, msg, env, !!msg.urgent); } catch (e) { st = 0; }
    if (st >= 200 && st < 300) sent++;
    else if (st === 404 || st === 410) { gone++; await env.SNAP.delete(x.key); }
    else failed++;
  }));
  return { sent, gone, failed, total: list.length, next: from + PUSH_BATCH < list.length ? from + PUSH_BATCH : null };
}
async function pushSend(req, env) {
  if (!(await authed(req, env))) return new Response("forbidden", { status: 403 });
  const b = await body(req);
  if (!b || !b.msg || !b.msg.title) return new Response("bad request", { status: 400 });
  const to = b.to === "all" ? "all" : (Array.isArray(b.to) ? b.to.map(cleanLogin).filter(Boolean) : []);
  const msg = { title: String(b.msg.title).slice(0, 120), body: String(b.msg.body || "").slice(0, 400), url: String(b.msg.url || "./#home").slice(0, 200),
                tag: String(b.msg.tag || "").slice(0, 60), urgent: !!b.msg.urgent, id: String(b.msg.id || "").slice(0, 40) };
  return json(Object.assign({ ok: true }, await sendBatch(to, msg, Math.max(0, Number(b.from) || 0), env)), req, env);
}

// Нагадування про лекції: щохвилини дивимось розклад сьогодні (київський час) у знімку.
// Пункт, у назві якого є слово з s.remind.words, — за s.remind.min хв до початку всім підписаним. Хто вже отримав — у KV «rem:…».
function kyivNow(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d || new Date()).map((x) => [x.type, x.value]));
  return { day: p.year + "-" + p.month + "-" + p.day, min: Number(p.hour) * 60 + Number(p.minute) };
}
export async function reminders(env, now) {
  const s = await snapshot(env), r = s && s.remind;
  if (!s || !r || !(r.min > 0) || !s.shared || !s.shared.schedule || !s.shared.schedule.days) return [];
  const t = kyivNow(now), day = s.shared.schedule.days[t.day];
  if (!day) return [];
  const words = String(r.words || "").split(/\s*,\s*/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  const done = [];
  for (const it of day.items || []) {
    const m = /^(\d{2}):(\d{2})$/.exec(it.s || "");
    if (!m || !words.some((w) => String(it.t).toLowerCase().indexOf(w) >= 0)) continue;
    const start = Number(m[1]) * 60 + Number(m[2]);
    if (t.min < start - r.min || t.min >= start) continue;              // ще рано або вже почалось
    const key = "rem:" + t.day + ":" + it.s + ":" + (await sha(it.t)).slice(0, 8);
    const st = (await env.SNAP.get(key, { type: "json" })) || { from: 0 };
    if (st.from === null) continue;
    const left = start - t.min;
    const msg = { title: "🔔 " + (left <= 1 ? "Зараз" : "За " + left + " хв") + ": " + String(it.t).slice(0, 90),
                  body: "Початок о " + it.s + (it.loc ? " · " + it.loc : "") + ". Збір у лекторії!", url: "./#p/rozklad", tag: key, urgent: false };
    const res = await sendBatch("all", msg, st.from, env);
    await env.SNAP.put(key, JSON.stringify({ from: res.next }), { expirationTtl: 2 * 86400 });
    done.push({ key, sent: res.sent, next: res.next });
  }
  return done;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(req, env) });
    if (url.pathname === "/snapshot" && req.method === "POST") return putSnapshot(req, env);
    if (url.pathname === "/all" && req.method === "GET") return all(url, req, env);
    if (url.pathname === "/push/subscribe" && req.method === "POST") return subscribe(req, env);
    if (url.pathname === "/push/unsubscribe" && req.method === "POST") return unsubscribe(req, env);
    if (url.pathname === "/push/send" && req.method === "POST") return pushSend(req, env);
    if (url.pathname === "/health") {
      const s = await snapshot(env);
      return json({ ok: !!s, age: s ? Math.round((Date.now() - s.v) / 1000) : null }, req, env);
    }
    return new Response("not found", { status: 404 });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(reminders(env).catch(() => null));
  },
};
