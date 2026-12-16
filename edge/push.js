// Web Push без Firebase: шифрування (RFC 8291, aes128gcm) і підпис VAPID (RFC 8292) — лише WebCrypto.
// Ключі: VAPID_PUBLIC (vars, публічний) і VAPID_PRIVATE (wrangler secret, лише поле «d» ключа P-256).

const te = (s) => new TextEncoder().encode(s);
export const b64u = {
  enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s) => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); },
};
const cat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; a.forEach((x) => { out.set(x, i); i += x.length; }); return out; };

// Куди дозволено слати (адреси підписок дає браузер, але перевіряємо — щоб Worker не ходив куди завгодно)
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/, /^android\.googleapis\.com$/];
export function okEndpoint(u) {
  try { const x = new URL(u); return x.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(x.hostname)); } catch (e) { return false; }
}

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

// Тіло повідомлення, зашифроване для однієї підписки
export async function encrypt(payload, p256dh, auth) {
  const ua = b64u.dec(p256dh), secret = b64u.dec(auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(secret, shared, cat(te("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(te(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);                       // 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

let jwtCache = {};
async function vapid(endpoint, env) {
  const aud = new URL(endpoint).origin, now = Math.floor(Date.now() / 1000);
  const hit = jwtCache[aud];
  if (hit && hit.exp - now > 3600) return hit.v;
  const pub = b64u.dec(env.VAPID_PUBLIC);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)), d: env.VAPID_PRIVATE, ext: true },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const exp = now + 12 * 3600;
  const unsigned = b64u.enc(te(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64u.enc(te(JSON.stringify({ aud, exp, sub: env.VAPID_SUBJECT || "https://fixerhack.github.io/ual-app/" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te(unsigned));
  const v = "vapid t=" + unsigned + "." + b64u.enc(sig) + ", k=" + env.VAPID_PUBLIC;
  jwtCache[aud] = { v, exp };
  return v;
}

// Надіслати одне повідомлення. Повертає статус HTTP (404/410 — підписка мертва, її треба прибрати)
export async function sendPush(sub, msg, env, urgent) {
  if (!okEndpoint(sub.endpoint)) return 400;
  const body = await encrypt(JSON.stringify(msg), sub.keys.p256dh, sub.keys.auth);
  const r = await fetch(sub.endpoint, {
    method: "POST", body,
    headers: { Authorization: await vapid(sub.endpoint, env), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
               TTL: urgent ? "3600" : "86400", Urgency: urgent ? "high" : "normal" },
  });
  return r.status;
}
