// Sending from Jason's Gmail for the CRM's Send button.
// Settings in Vercel > Project > Settings > Environment Variables:
//   GOOGLE_CLIENT_ID      OAuth client id from Google Cloud (Web application)
//   GOOGLE_CLIENT_SECRET  its secret
// The Gmail sign-in (refresh token) is kept encrypted in an HttpOnly cookie on the
// device that connected, so no Google secret is ever copied by hand.
// Scope is gmail.send only: the CRM can send mail but can't read the inbox.
"use strict";

const crypto = require("node:crypto");

const GMAIL_COOKIE = "cdf_gmail";
const STATE_COOKIE = "cdf_gstate";
const SCOPES = "openid email https://www.googleapis.com/auth/gmail.send";
const KEEP_DAYS = 400;
// The one account the CRM sends from. Any other Google sign in is refused.
const SEND_AS = "jason@cdfmusicgroup.com";
function isSendAs(email) {
  return String(email || "").trim().toLowerCase() === SEND_AS;
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
function configured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && (process.env.CRM_SECRET || "").length >= 32);
}
function key() {
  return crypto.createHash("sha256").update("gmail:" + process.env.CRM_SECRET).digest();
}
function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url");
}
function open(token) {
  try {
    const raw = Buffer.from(String(token), "base64url");
    const d = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8"));
  } catch (e) {
    return null;
  }
}
function cookie(req, name) {
  const raw = String(req.headers.cookie || "")
    .split(/;\s*/)
    .find((c) => c.startsWith(name + "="));
  return raw ? raw.slice(name.length + 1) : "";
}
function host(req) {
  const h = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase();
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(h)) throw httpError(400, "Bad host.");
  return h;
}
function redirectUri(req) {
  return `https://${host(req)}/api/gmail-callback`;
}

// Who is connected on this device, or null.
function connection(req) {
  if (!configured()) return null;
  const c = open(cookie(req, GMAIL_COOKIE));
  // An older sign in from another account no longer counts; he connects again as CDF.
  return c && c.rt && isSendAs(c.email) ? c : null;
}

// Step 1: send Jason to Google's consent screen.
function startUrl(req) {
  if (!configured()) throw httpError(400, "Gmail isn't set up yet.");
  const state = crypto.randomBytes(18).toString("base64url");
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    login_hint: SEND_AS,
    state,
  });
  return {
    url: "https://accounts.google.com/o/oauth2/v2/auth?" + q,
    cookie: `${STATE_COOKIE}=${seal({ state, until: Date.now() + 10 * 60000 })}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  };
}

// Step 2: Google sends Jason back with a code. Swap it for a refresh token.
async function finish(req, code, state) {
  const s = open(cookie(req, STATE_COOKIE));
  if (!s || !state || s.state !== state || s.until < Date.now()) throw httpError(400, "That Gmail sign in expired. Try Connect Gmail again.");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: String(code),
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
    }),
  });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.refresh_token) throw httpError(502, "Google didn't finish the Gmail sign in. Try again.");
  if (!String(t.scope || "").includes("gmail.send")) throw httpError(400, "Gmail sending wasn't allowed. Try again and tick the Gmail box.");
  let email = "", verified = false;
  try {
    const id = JSON.parse(Buffer.from(String(t.id_token).split(".")[1], "base64url").toString("utf8"));
    email = id.email || "";
    verified = id.email_verified === true || id.email_verified === "true";
  } catch (e) {}
  if (!isSendAs(email) || !verified) {
    // Wrong account: hand the permission straight back to Google and keep nothing.
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: t.refresh_token }),
    }).catch(() => {});
    const e = httpError(403, `That was ${email || "another account"}. Connect Gmail as ${SEND_AS}.`);
    e.wrongAccount = true;
    throw e;
  }
  return [
    `${GMAIL_COOKIE}=${seal({ rt: t.refresh_token, email })}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${KEEP_DAYS * 86400}`,
    `${STATE_COOKIE}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
  ];
}

function disconnectCookie() {
  return `${GMAIL_COOKIE}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

const EMAIL_RE = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[a-z]{2,}$/i;
function header(v) {
  return /^[\x20-\x7e]*$/.test(v) ? v : "=?UTF-8?B?" + Buffer.from(v, "utf8").toString("base64") + "?=";
}
// The email: his text plus his signature, as plain text and HTML in one message.
// Built so nothing in the fields can add headers or recipients.
function checkMessage(to, subject, body) {
  if (!EMAIL_RE.test(to)) throw httpError(400, "That email address doesn't look right.");
  if (/[\r\n]/.test(subject)) throw httpError(400, "The subject can't have line breaks.");
  if (!subject.trim() || !body.trim()) throw httpError(400, "Add a subject and a message first.");
}
function b64lines(text) {
  return Buffer.from(text.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
}
function buildMessage(from, to, subject, body) {
  checkMessage(to, subject, body);
  const sig = require("./crm-signature");
  const boundary = "cdf_" + crypto.randomBytes(12).toString("hex");
  const lines = [
    from ? `From: ${from}` : null,
    `To: ${to}`,
    `Subject: ${header(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64lines(body + "\n\n" + sig.signatureText()),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64lines(sig.messageHtml(body)),
    `--${boundary}--`,
    "",
  ].filter((l) => l !== null);
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}

async function accessToken(rt) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: rt,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
    }),
  });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.access_token) {
    const e = httpError(409, "Gmail needs to be connected again.");
    e.reconnect = true;
    throw e;
  }
  return t.access_token;
}

// Sends exactly one email from the connected Gmail. Returns Gmail's message id.
async function send(conn, to, subject, body) {
  if (!conn || !isSendAs(conn.email)) throw httpError(409, `Connect Gmail as ${SEND_AS} first. Nothing went out.`);
  const raw = buildMessage(conn.email, to, subject, body);
  const token = await accessToken(conn.rt);
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.id) {
    console.error("crm: gmail send failed", r.status, JSON.stringify(out).slice(0, 300));
    throw httpError(502, "Gmail didn't send it. Nothing went out.");
  }
  return out.id;
}

module.exports = { SEND_AS, isSendAs, configured, connection, startUrl, finish, disconnectCookie, checkMessage, buildMessage, send, EMAIL_RE };
