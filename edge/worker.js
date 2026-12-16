// УАЛ App — ТЕСТ. Швидкий сервер (Cloudflare Worker ual-app-edge).
// ⚠️ Окремий від робочого ual-edge: свій KV, свій EDGE_SECRET, своя адреса Apps Script.
//
// Apps Script надсилає сюди знімок (сесії лише як SHA-256, хто є хто, дані розділів), а застосунок питає Worker:
// відповідь за десятки мілісекунд. Вхід, паролі й будь-який запис — лише в Apps Script.
//
//   GET  /all?token=&device=   — хто ти + дані розділів (як Apps Script ?all=1)
//   POST /snapshot             — новий знімок від Apps Script (Authorization: Bearer EDGE_SECRET)
//   GET  /health               — чи є знімок і скільки йому
//
// Знімка немає, він застарів або сесія незнайома (людина щойно ввійшла) — запит іде в Apps Script.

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

async function all(url, req, env) {
  const s = await snapshot(env);
  if (!s || Date.now() - s.v > STALE_MS) return proxy(url, req, env, s ? "stale" : "empty");
  const token = cleanToken(url.searchParams.get("token"));
  if (!token) return json({ ok: true, who: "none", v: s.v, edge: true, data: { home: NEED_LOGIN } }, req, env, { "X-Edge": "hit" });
  const h = await sha(token);
  let sess = s.sessions[h], how = "hit";
  if (!sess) {
    sess = await learnSession(h, token, env); how = "learned";
    if (sess && s.v > (sess.at || 0) + LEARN_GRACE_MS) { await forget(h); sess = null; }
  }
  const person = sess && s.people[sess.l];
  if (!person) return proxy(url, req, env, "session");
  const prof = { login: sess.l, name: person.n, role: person.r, admin: !!person.a, cad: person.c || "", pos: Array.isArray(person.p) ? person.p : [] };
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

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(req, env) });
    if (url.pathname === "/snapshot" && req.method === "POST") return putSnapshot(req, env);
    if (url.pathname === "/all" && req.method === "GET") return all(url, req, env);
    if (url.pathname === "/health") {
      const s = await snapshot(env);
      return json({ ok: !!s, age: s ? Math.round((Date.now() - s.v) / 1000) : null }, req, env);
    }
    return new Response("not found", { status: 404 });
  },
};
