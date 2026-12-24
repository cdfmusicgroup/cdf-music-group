// Push alerts for the CRM: standard Web Push (RFC 8291 encryption, RFC 8292 VAPID),
// written with Node's own crypto so there is nothing to install and nothing to pay for.
//   CRM_VAPID_KEY  the private key that signs alerts (one line, made once).
// The phone's push service (Apple, Google or Mozilla) delivers the alert; it can't read it.
"use strict";

const crypto = require("node:crypto");

const b64u = (b) => Buffer.from(b).toString("base64url");
const unb64u = (s) => Buffer.from(String(s || ""), "base64url");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();
// Who the alerts come from, for the push services. A web address, not an email.
const CONTACT = "https://www.cdfmusicgroup.com";
// Only real push services, so a subscription can't point the server anywhere else.
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

let cached;
function vapid() {
  if (cached !== undefined) return cached;
  cached = null;
  const raw = (process.env.CRM_VAPID_KEY || "").trim();
  if (!raw) return cached;
  try {
    const priv = crypto.createPrivateKey({ key: unb64u(raw), format: "der", type: "pkcs8" });
    const jwk = crypto.createPublicKey(priv).export({ format: "jwk" });
    cached = { priv, pub: Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)]) };
  } catch (e) {
    console.error("crm push: CRM_VAPID_KEY can't be read");
  }
  return cached;
}
function configured() { return Boolean(vapid()); }
function publicKey() { const k = vapid(); return k ? b64u(k.pub) : null; }

// A new key for CRM_VAPID_KEY (run once, by hand).
function makeKey() {
  const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  return b64u(privateKey.export({ format: "der", type: "pkcs8" }));
}

function okSubscription(sub) {
  if (!sub || typeof sub !== "object" || !sub.keys) return false;
  let u;
  try { u = new URL(String(sub.endpoint)); } catch (e) { return false; }
  if (u.protocol !== "https:" || !PUSH_HOSTS.some((re) => re.test(u.hostname))) return false;
  return unb64u(sub.keys.p256dh).length === 65 && unb64u(sub.keys.auth).length === 16 && String(sub.endpoint).length < 1000;
}

function vapidHeader(endpoint, k) {
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT }));
  const sig = crypto.sign("sha256", Buffer.from(head + "." + body), { key: k.priv, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${b64u(k.pub)}`;
}

// RFC 8291: encrypt one message for one subscription, as a single aes128gcm record.
// (salt and ecdh are only passed in by tests, to check against known values.)
function encrypt(sub, text, salt, ecdh) {
  const uaPub = unb64u(sub.keys.p256dh);
  const auth = unb64u(sub.keys.auth);
  if (!ecdh) { ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys(); }
  const asPub = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPub);
  salt = salt || crypto.randomBytes(16);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const sealed = Buffer.concat([c.update(Buffer.concat([Buffer.from(text, "utf8"), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0);
  head.writeUInt32BE(4096, 16);
  head[20] = asPub.length;
  return Buffer.concat([head, asPub, sealed]);
}

// Sends one alert. Returns the push service's status: 201 delivered, 404 or 410 means the
// phone turned alerts off or the app was removed, so that subscription should be dropped.
async function send(sub, message) {
  const k = vapid();
  if (!k) throw new Error("push not set up");
  if (!okSubscription(sub)) return 410;
  const body = encrypt(sub, JSON.stringify(message).slice(0, 3000));
  try {
    const r = await fetch(sub.endpoint, {
      method: "POST",
      headers: { TTL: "86400", Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: vapidHeader(sub.endpoint, k) },
      body,
    });
    if (r.status >= 400) console.error("crm push: service said", r.status, (await r.text().catch(() => "")).slice(0, 200));
    return r.status;
  } catch (e) {
    console.error("crm push: service unreachable", e.message);
    return 0;
  }
}

// The scheduled GitHub Action proves who it is with GitHub's own signed token, so no
// password has to be shared between GitHub and Vercel.
const GH_ISS = "https://token.actions.githubusercontent.com";
const GH_AUD = "cdf-crm-push";
const GH_WORKFLOW = "cdfmusicgroup/cdf-music-group/.github/workflows/crm-push.yml@refs/heads/main";
let jwks = null, jwksAt = 0;
async function fromGithub(req) {
  const m = /^Bearer\s+([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(String(req.headers.authorization || ""));
  if (!m) return false;
  try {
    const head = JSON.parse(unb64u(m[1]).toString("utf8"));
    const claims = JSON.parse(unb64u(m[2]).toString("utf8"));
    if (head.alg !== "RS256") return false;
    if (!jwks || Date.now() - jwksAt > 3600e3 || !jwks.keys.some((k) => k.kid === head.kid)) {
      const r = await fetch(GH_ISS + "/.well-known/jwks");
      if (!r.ok) return false;
      jwks = await r.json();
      jwksAt = Date.now();
    }
    const jwk = jwks.keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const good = crypto.verify("sha256", Buffer.from(m[1] + "." + m[2]), crypto.createPublicKey({ key: jwk, format: "jwk" }), unb64u(m[3]));
    const now = Date.now() / 1000;
    return good && claims.iss === GH_ISS && claims.aud === GH_AUD && claims.repository === "cdfmusicgroup/cdf-music-group" &&
      claims.ref === "refs/heads/main" && claims.job_workflow_ref === GH_WORKFLOW && claims.exp > now && (!claims.nbf || claims.nbf <= now + 60);
  } catch (e) {
    return false;
  }
}

module.exports = { configured, publicKey, makeKey, okSubscription, encrypt, send, fromGithub, vapidHeader };
