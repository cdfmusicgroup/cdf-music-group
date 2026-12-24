// CDF private CRM: HubSpot reads and writes, sign-in, and the "who to contact next" rules.
// Secrets live only in Vercel > Project > Settings > Environment Variables:
//   HUBSPOT_TOKEN   HubSpot private app token
//   CRM_PASSCODE    passcode for signing in
//   CRM_SECRET      random text, 32+ characters, signs the sign-in cookie
//   CRM_SUGGESTED_STAGE  optional: id of the "Suggested" deal stage (found by name otherwise)
// Files in api/ that start with "_" are helpers, not web endpoints.
"use strict";

const crypto = require("node:crypto");
const demo = require("./crm-demo");

const DAY = 86400000;
const HS = "https://api.hubapi.com";
const PORTAL_ID = "245925121";

// ---------- sign-in ----------
const COOKIE = "cdf_crm";
const SESSION_DAYS = 60;

function secret() {
  const s = process.env.CRM_SECRET || "";
  if (s.length < 32) throw httpError(500, "CRM_SECRET is not set.");
  return s;
}
function sign(v) {
  return crypto.createHmac("sha256", secret()).update(v).digest("hex");
}
function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function configured() {
  return Boolean(process.env.CRM_PASSCODE && (process.env.CRM_SECRET || "").length >= 32);
}
// Vercel preview links are already behind Vercel's own login, so a preview
// with no settings yet shows made-up demo data instead of a sign-in screen.
function previewDemo() {
  return process.env.VERCEL_ENV === "preview" && !process.env.HUBSPOT_TOKEN && !configured();
}
function demoMode() {
  return !process.env.HUBSPOT_TOKEN;
}
function passcodeOk(code) {
  return configured() && same(sign("pc:" + code), sign("pc:" + process.env.CRM_PASSCODE));
}
function sessionCookie() {
  const until = Date.now() + SESSION_DAYS * DAY;
  return `${COOKIE}=${until}.${sign(String(until))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}
function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
function signedIn(req) {
  if (previewDemo()) return true;
  if (!configured()) return false;
  const raw = String(req.headers.cookie || "")
    .split(/;\s*/)
    .find((c) => c.startsWith(COOKIE + "="));
  if (!raw) return false;
  const [until, sig] = raw.slice(COOKIE.length + 1).split(".");
  return Boolean(until && sig && Number(until) > Date.now() && same(sig, sign(until)));
}

// ---------- stages ----------
const ARTIST_STAGES = [
  { id: "3510901469", label: "Inquiry Received", open: true },
  { id: "3510901470", label: "Initial Discussion", open: true },
  { id: "3510901471", label: "In Progress", open: true },
  { id: "3510901473", label: "Confirmed", open: true },
  { id: "4887497415", label: "Revisit later", open: true },
  { id: "3512349427", label: "Completed", open: false },
  { id: "closedlost", label: "Closed Lost", open: false },
];
const REVISIT_LATER = "4887497415";
const CONFIRMED = "3510901473";
const SPONSOR_STAGES = [
  { label: "Prospect", dealStage: "3510901469", open: true },
  { label: "Pitched", dealStage: "3510901469", open: true },
  { label: "Talking", dealStage: "3510901470", open: true },
  { label: "Renewal due", dealStage: "4887497415", open: true },
  { label: "Not now", dealStage: "4887497415", open: true },
  { label: "Won", dealStage: "3510901473", open: true },
  { label: "Delivered", dealStage: "3512349427", open: false },
  { label: "Closed lost", dealStage: "closedlost", open: false },
];
const SPONSOR_RE = /^\s*Sponsor stage:\s*([^.(]+?)\s*(\([^)]*\))?\s*\./i;

function parseSponsorStage(text) {
  const m = SPONSOR_RE.exec(text || "");
  return m ? m[1].trim() : null;
}
function sponsorGroup(stage) {
  if (!stage) return "No stage yet";
  const hit = SPONSOR_STAGES.find((s) => stage.toLowerCase().startsWith(s.label.toLowerCase()));
  return hit ? hit.label : stage;
}
function sponsorOpen(stage) {
  const hit = SPONSOR_STAGES.find((s) => s.label === sponsorGroup(stage));
  return hit ? hit.open : true;
}
function withSponsorStage(text, stage) {
  const rest = (text || "").replace(SPONSOR_RE, "").trim();
  return `Sponsor stage: ${stage}.${rest ? " " + rest : ""}`;
}
function stageLabel(id) {
  return (ARTIST_STAGES.find((s) => s.id === id) || {}).label || "Unknown stage";
}
function artistOpen(id) {
  return (ARTIST_STAGES.find((s) => s.id === id) || {}).open || false;
}

// ---------- HubSpot ----------
function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// HubSpot allows only a few search calls per second on the Free plan, and a burst of
// them comes back as 429. So searches go out one at a time with a short gap, every call
// retries a 429 after the wait HubSpot asks for, and Jason never sees HubSpot's raw text.
const SEARCH_GAP_MS = 260;
let searchChain = Promise.resolve();
function nextSearchSlot() {
  const slot = searchChain.then(() => wait(SEARCH_GAP_MS));
  searchChain = slot.catch(() => {});
  return searchChain;
}
function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
const BUSY = "HubSpot is busy for a moment. Try again in a few seconds.";
const DOWN = "HubSpot didn't answer just now. Try again in a moment.";

async function hs(path, init = {}) {
  const isSearch = /\/search(\?|$)/.test(path);
  for (let attempt = 0; ; attempt++) {
    if (isSearch) await nextSearchSlot();
    let res;
    try {
      res = await fetch(HS + path, {
        ...init,
        headers: {
          Authorization: `Bearer ${process.env.HUBSPOT_TOKEN}`,
          "Content-Type": "application/json",
          ...(init.headers || {}),
        },
      });
    } catch (e) {
      if (attempt < 2) { await wait(400 * (attempt + 1)); continue; }
      console.error("crm: HubSpot unreachable", path, e.message);
      throw httpError(503, DOWN);
    }
    if (res.status === 429 && attempt < 4) {
      const after = Number(res.headers.get("retry-after"));
      await wait(after > 0 ? Math.min(after * 1000, 5000) : 600 * 2 ** attempt + Math.floor(Math.random() * 200));
      continue;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("crm: HubSpot", res.status, path, text.slice(0, 300));
      if (res.status === 404) throw httpError(404, "That record isn't in HubSpot anymore.");
      throw httpError(res.status === 429 ? 503 : 502, res.status === 429 ? BUSY : DOWN);
    }
    return res.status === 204 ? null : res.json();
  }
}

const DEAL_PROPS = [
  "dealname",
  "dealstage",
  "deal_type2",
  "description",
  "closedate",
  "notes_last_contacted",
  "notes_last_updated",
  "num_associated_contacts",
  "createdate",
];

function toDeal(o) {
  const p = o.properties || {};
  const description = p.description || "";
  // Deal Type2 sorts deals into three sides: Sponsor, Event (festivals, conferences,
  // media passes) and everything else as Artist.
  const type = String(p.deal_type2 || "").toLowerCase();
  const kind = type === "sponsor" ? "Sponsor" : /^(event|media)/.test(type) ? "Event" : "Artist";
  return {
    id: String(o.id),
    name: p.dealname || "(no name)",
    stageId: p.dealstage || "",
    kind,
    description,
    sponsorStage: kind === "Sponsor" ? parseSponsorStage(description) : null,
    lastContacted: p.notes_last_contacted || null,
    lastActivity: p.notes_last_updated || null,
    closeDate: p.closedate || null,
    created: p.createdate || null,
  };
}

// One read of every deal is shared by all the lists on a screen, and kept for a short
// while so that moving between screens doesn't search HubSpot again. Any change clears it.
const DEALS_TTL_MS = 20000;
let dealsCache = null; // { at, promise }
function clearDealCache() {
  dealsCache = null;
}
async function listDeals() {
  if (demoMode()) return demo.deals();
  if (dealsCache && Date.now() - dealsCache.at < DEALS_TTL_MS) return dealsCache.promise;
  const promise = readAllDeals();
  dealsCache = { at: Date.now(), promise };
  promise.catch(() => { if (dealsCache && dealsCache.promise === promise) dealsCache = null; });
  return promise;
}
async function readAllDeals() {
  const out = [];
  let after;
  for (let page = 0; page < 20; page++) {
    const r = await hs("/crm/v3/objects/deals/search", {
      method: "POST",
      body: JSON.stringify({
        filterGroups: [{ filters: [{ propertyName: "pipeline", operator: "EQ", value: "default" }] }],
        properties: DEAL_PROPS,
        sorts: [{ propertyName: "hs_lastmodifieddate", direction: "DESCENDING" }],
        limit: 100,
        ...(after ? { after } : {}),
      }),
    });
    out.push(...r.results.map(toDeal));
    after = r.paging && r.paging.next && r.paging.next.after;
    if (!after) break;
  }
  return out;
}

// All open tasks with their deals. Due ones put a deal on Today; future ones mean it's snoozed.
async function openTasks() {
  if (demoMode()) return demo.openTasks();
  const r = await hs("/crm/v3/objects/tasks/search", {
    method: "POST",
    body: JSON.stringify({
      filterGroups: [
        {
          filters: [
            { propertyName: "hs_task_status", operator: "NEQ", value: "COMPLETED" },
          ],
        },
      ],
      properties: ["hs_task_subject", "hs_timestamp"],
      sorts: [{ propertyName: "hs_timestamp", direction: "ASCENDING" }],
      limit: 100,
    }),
  });
  if (!r.results.length) return [];
  const links = await hs("/crm/v4/associations/tasks/deals/batch/read", {
    method: "POST",
    body: JSON.stringify({ inputs: r.results.map((t) => ({ id: t.id })) }),
  });
  const byTask = new Map(links.results.map((l) => [String(l.from.id), l.to.map((t) => String(t.toObjectId))]));
  return r.results.map((t) => ({
    id: String(t.id),
    subject: t.properties.hs_task_subject || "Follow up",
    due: t.properties.hs_timestamp,
    dealIds: byTask.get(String(t.id)) || [],
  }));
}

async function batchRead(type, ids, properties) {
  if (!ids.length) return [];
  const r = await hs(`/crm/v3/objects/${type}/batch/read`, {
    method: "POST",
    body: JSON.stringify({ inputs: ids.slice(0, 100).map((id) => ({ id })), properties }),
  });
  return r.results;
}

function strip(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

async function getDeal(id) {
  if (!/^[\w-]{1,40}$/.test(String(id))) return null;
  if (demoMode()) return demo.detail(id);
  let d;
  try {
    d = await hs(
      `/crm/v3/objects/deals/${id}?properties=${DEAL_PROPS.join(",")}&associations=contacts,companies,notes,tasks,emails`,
    );
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  const ids = (k) => [...new Set(((d.associations && d.associations[k] && d.associations[k].results) || []).map((x) => String(x.id)))];
  const [contacts, companies, notes, tasks, emails] = await Promise.all([
    batchRead("contacts", ids("contacts"), ["firstname", "lastname", "email", "role_in_music"]),
    batchRead("companies", ids("companies"), ["name", "company_category"]),
    batchRead("notes", ids("notes"), ["hs_note_body", "hs_timestamp"]),
    batchRead("tasks", ids("tasks"), ["hs_task_subject", "hs_timestamp", "hs_task_status"]),
    batchRead("emails", ids("emails"), ["hs_email_subject", "hs_email_text", "hs_timestamp", "hs_email_direction"]),
  ]);
  const timeline = [
    ...notes.map((n) => ({ id: n.id, type: "note", at: n.properties.hs_timestamp, title: "Note", body: strip(n.properties.hs_note_body) })),
    ...tasks.map((t) => ({
      id: t.id,
      type: "task",
      at: t.properties.hs_timestamp,
      title: t.properties.hs_task_subject || "Task",
      body: "",
      done: t.properties.hs_task_status === "COMPLETED",
    })),
    ...emails.map((m) => ({
      id: m.id,
      type: "email",
      at: m.properties.hs_timestamp,
      title: (m.properties.hs_email_direction === "INCOMING_EMAIL" ? "Received: " : "Sent: ") + (m.properties.hs_email_subject || "(no subject)"),
      body: String(m.properties.hs_email_text || "").slice(0, 600),
    })),
  ].sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1));
  return {
    deal: toDeal(d),
    contacts: contacts.map((c) => ({
      id: String(c.id),
      firstName: c.properties.firstname || "",
      lastName: c.properties.lastname || "",
      email: c.properties.email || "",
      role: c.properties.role_in_music || "",
    })),
    companies: companies.map((c) => ({ id: String(c.id), name: c.properties.name || "", category: c.properties.company_category || "" })),
    timeline,
  };
}

// HubSpot defined association type ids.
const ASSOC = { note: [214, 202], task: [216, 204], email: [210, 198] };
function assoc(kind, dealId, contactIds) {
  const [toDealType, toContactType] = ASSOC[kind];
  return [
    { to: { id: dealId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: toDealType }] },
    ...contactIds.map((cid) => ({ to: { id: cid }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: toContactType }] })),
  ];
}

async function addNote(dealId, contactIds, text) {
  if (demoMode()) return demo.addNote(dealId, text);
  await hs("/crm/v3/objects/notes", {
    method: "POST",
    body: JSON.stringify({ properties: { hs_timestamp: new Date().toISOString(), hs_note_body: text }, associations: assoc("note", dealId, contactIds) }),
  });
}

async function addFollowUp(dealId, contactIds, subject, due) {
  if (demoMode()) return demo.addTask(dealId, subject, due);
  await hs("/crm/v3/objects/tasks", {
    method: "POST",
    body: JSON.stringify({
      properties: { hs_timestamp: due.toISOString(), hs_task_subject: subject, hs_task_status: "NOT_STARTED", hs_task_type: "EMAIL" },
      associations: assoc("task", dealId, contactIds),
    }),
  });
}

async function completeTask(taskId) {
  if (demoMode()) return demo.completeTask(taskId);
  await hs(`/crm/v3/objects/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    body: JSON.stringify({ properties: { hs_task_status: "COMPLETED" } }),
  });
}

// Records an email Jason already sent himself from Gmail. Sends nothing.
async function logSentEmail(dealId, contactIds, to, subject, text, from) {
  if (demoMode()) return demo.logEmail(dealId, subject, text);
  await hs("/crm/v3/objects/emails", {
    method: "POST",
    body: JSON.stringify({
      properties: {
        hs_timestamp: new Date().toISOString(),
        hs_email_direction: "EMAIL",
        hs_email_status: "SENT",
        hs_email_subject: subject,
        hs_email_text: text,
        hs_email_headers: JSON.stringify({ ...(from ? { from: { email: from } } : {}), to: [{ email: to }] }),
      },
      associations: assoc("email", dealId, contactIds),
    }),
  });
}

async function updateDeal(dealId, props) {
  if (demoMode()) return demo.updateDeal(dealId, props);
  await hs(`/crm/v3/objects/deals/${encodeURIComponent(dealId)}`, { method: "PATCH", body: JSON.stringify({ properties: props }) });
}


// ---------- suggestions (new prospects and artists near Shannon) ----------
// Research lands in HubSpot as deals in a "Suggested" stage of the same pipeline,
// with the findings in the deal description, one "Key: value" per line:
//   Suggestion: Prospect | Nearby artist
//   Why: one or two sentences on why they fit CDF
//   Playing: Some Venue in Rockford IL on Mar 4 (60 miles)  (nearby artists)
//   Sound: indie folk
//   Contact: Sam Lee, booking@example.com
//   Hook: a personal first line for the email, written to them
//   Links: https://their-site.example https://instagram.example/them
// Jason picks what happens next: pitch it, add it to his deals, or skip it.
//
// The Inbox uses the same stage. A sweep of his HubSpot artist form and his Gmail
// adds one deal per artist, with these lines (plus Contact, Sound, Links as above):
//   Suggestion: Inbox            an artist who reached out (form or email)
//   Source: Form | Email
//   Received: 2026-12-20         date of their form entry or newest email to him
//   Where: Madison WI            their home base
//   Message: one or two sentences, in your own words, on what they asked for
// or, for a bigger artist he emailed first:
//   Suggestion: Pitched
//   Last emailed: 2026-12-10     his newest email to them
//   Replied: no | 2026-12-12     date of their newest reply, if any
// Inbox and Pitched get Archive (Closed Lost), Bench ("Revisit later") or Add to deals.
// The Bench list is every deal in "Revisit later".
const SUGGESTED_STAGE = "4887499486"; // "Suggested" in the Artist Booking Pipeline
let suggestedCache;
let suggestedChecked = false;
async function suggestedStageId() {
  if (process.env.CRM_SUGGESTED_STAGE) return process.env.CRM_SUGGESTED_STAGE;
  if (demoMode()) return demo.SUGGESTED;
  if (!suggestedCache) suggestedCache = SUGGESTED_STAGE; // known id; the lookup below confirms it
  if (suggestedChecked) return suggestedCache;
  suggestedChecked = true;
  try {
    const p = await hs("/crm/v3/pipelines/deals/default");
    const hit = (p.stages || []).find((s) => /^suggest/i.test(String(s.label || "").trim()));
    if (hit) suggestedCache = String(hit.id);
  } catch (e) {
    console.error("crm: could not read deal stages", e.message);
  }
  return suggestedCache || null;
}

const RESEARCH_KEYS = {
  suggestion: "section", why: "why", playing: "playing", sound: "sound", contact: "contact", hook: "hook", links: "links", where: "where",
  source: "source", received: "received", message: "message", "last emailed": "emailed", replied: "replied",
};
const MARK_RE = /^\s*(Sponsor stage:|Skipped suggestion|Archived \d|Benched \d)/i;
function sectionOf(v) {
  if (/inbox|inbound|reached out|form/i.test(v)) return "inbox";
  if (/pitch/i.test(v)) return "pitched";
  if (/near|area|local|tour/i.test(v)) return "nearby";
  return "prospects";
}
function isoDay(v) {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(String(v || ""));
  return m ? m[1] : "";
}
function parseResearch(text) {
  const out = {};
  const rest = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z ]{2,20}):\s*(.+?)\s*$/.exec(line);
    const key = m && RESEARCH_KEYS[m[1].trim().toLowerCase()];
    if (key) out[key] = m[2];
    else if (line.trim() && !MARK_RE.test(line)) rest.push(line.trim());
  }
  const contact = out.contact || "";
  const email = (/[^\s<>()"',;:]+@[^\s<>()"',;:]+\.[a-z]{2,}/i.exec(contact) || [])[0] || "";
  const contactName = contact.replace(email, "").replace(/[<>(),;]/g, " ").replace(/\s+/g, " ").trim();
  return {
    section: sectionOf(out.section || ""),
    source: /form/i.test(out.source || "") ? "form" : /mail/i.test(out.source || "") ? "email" : "",
    received: isoDay(out.received),
    message: String(out.message || "").slice(0, 600),
    emailed: isoDay(out.emailed),
    replied: isoDay(out.replied),
    why: out.why || rest.join(" ").slice(0, 400),
    playing: out.playing || "",
    where: out.where || "",
    sound: out.sound || "",
    hook: out.hook || "",
    contactName,
    email,
    links: String(out.links || "")
      .split(/[\s,]+/)
      .filter((u) => /^https:\/\/[^\s<>"'`]+$/i.test(u))
      .slice(0, 5),
  };
}

async function listSuggestions(deals) {
  const stage = await suggestedStageId();
  const out = { ready: Boolean(stage), prospects: [], nearby: [], inbox: [], pitched: [], bench: [] };
  const row = (d, r) => ({
    id: d.id, name: d.name, kind: d.kind, why: r.why, playing: r.playing, where: r.where, sound: r.sound, links: r.links,
    source: r.source, received: r.received, message: r.message, emailed: r.emailed, replied: r.replied,
  });
  if (stage)
    deals
      .filter((d) => d.stageId === stage)
      .sort((a, b) => String(b.created || "").localeCompare(String(a.created || "")))
      .forEach((d) => {
        const r = parseResearch(d.description);
        out[r.section].push(row(d, r));
      });
  // Newest reach outs first; pitched artists who replied go to the top.
  out.inbox.sort((a, b) => String(b.received).localeCompare(String(a.received)));
  out.pitched.sort((a, b) => Boolean(b.replied) - Boolean(a.replied) || String(b.replied || b.emailed).localeCompare(String(a.replied || a.emailed)));
  deals
    .filter((d) => d.stageId === REVISIT_LATER)
    .forEach((d) => {
      const r = parseResearch(d.description);
      const benched = isoDay(benchedOn(d.description));
      out.bench.push({ ...row(d, r), benched, at: benched || isoDay(d.lastActivity) || isoDay(d.created) });
    });
  out.bench.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return out;
}

// Moves a suggestion into Jason's working deals, as pitched or just added.
function movedIn(d, pitched) {
  if (d.deal.kind === "Sponsor") {
    const label = pitched ? "Pitched" : "Prospect";
    const hit = SPONSOR_STAGES.find((s) => s.label === label);
    return { dealstage: hit.dealStage, description: withSponsorStage(d.deal.description, label) };
  }
  return { dealstage: pitched ? "3510901470" : "3510901469" };
}
function skipped(d) {
  return { dealstage: "closedlost", description: ("Skipped suggestion " + new Date().toISOString().slice(0, 10) + ".\n" + d.deal.description).slice(0, 60000) };
}
// Archive: out of the Inbox for good. The deal and contact stay in HubSpot as Closed Lost.
function archived(d) {
  return { dealstage: "closedlost", description: ("Archived " + new Date().toISOString().slice(0, 10) + ".\n" + d.deal.description).slice(0, 60000) };
}
// Bench: kept in "Revisit later" so it's one tap away in the Bench list.
function benched(d) {
  return { dealstage: REVISIT_LATER, description: ("Benched " + new Date().toISOString().slice(0, 10) + ".\n" + d.deal.description).slice(0, 60000) };
}

// Bench a deal he's already working: "Revisit later", with a note of where it was so
// "Back to deals" can put it back. Sponsors keep "Sponsor stage:" first, now "Not now".
const BENCH_NOTE_RE = /Benched (\d{4}-\d{2}-\d{2})\.(?: Was: ([^.\n]+)\.)?[ \t]*\n?/;
function benchedDeal(d) {
  const today = new Date().toISOString().slice(0, 10);
  const desc = d.deal.description || "";
  if (d.deal.kind === "Sponsor") {
    const was = sponsorGroup(parseSponsorStage(desc));
    const rest = desc.replace(SPONSOR_RE, "").trim();
    return { dealstage: REVISIT_LATER, description: withSponsorStage(`Benched ${today}. Was: ${was}.\n${rest}`, "Not now").slice(0, 60000) };
  }
  return { dealstage: REVISIT_LATER, description: (`Benched ${today}. Was: ${stageLabel(d.deal.stageId)}.\n${desc}`).slice(0, 60000) };
}
function unbenched(d) {
  const desc = d.deal.description || "";
  const m = BENCH_NOTE_RE.exec(desc);
  const was = m && m[2] ? m[2].trim() : "";
  const clean = m ? (desc.slice(0, m.index) + desc.slice(m.index + m[0].length)).trim() : desc;
  if (d.deal.kind === "Sponsor") {
    const hit = SPONSOR_STAGES.find((s) => s.label === was && s.open && s.dealStage !== REVISIT_LATER) || SPONSOR_STAGES[0];
    return { dealstage: hit.dealStage, description: withSponsorStage(clean, hit.label) };
  }
  const hit = ARTIST_STAGES.find((s) => s.label === was && s.open && s.id !== REVISIT_LATER) || ARTIST_STAGES[0];
  return { dealstage: hit.id, description: clean };
}
// Archive a deal he's working or has benched: Closed Lost, with a note of where it was.
// It leaves every list and stays in HubSpot.
function archivedDeal(d) {
  const today = new Date().toISOString().slice(0, 10);
  const desc = d.deal.description || "";
  if (d.deal.kind === "Sponsor") {
    const was = sponsorGroup(parseSponsorStage(desc));
    const rest = desc.replace(SPONSOR_RE, "").trim();
    return { dealstage: "closedlost", description: withSponsorStage(`Archived ${today}. Was: ${was}.\n${rest}`, "Closed lost").slice(0, 60000) };
  }
  return { dealstage: "closedlost", description: (`Archived ${today}. Was: ${stageLabel(d.deal.stageId)}.\n${desc}`).slice(0, 60000) };
}
function benchedOn(desc) {
  const m = BENCH_NOTE_RE.exec(desc || "");
  return m ? m[1] : null;
}

// Adds the researched contact to HubSpot (or finds them) and links them to the deal.
async function attachContact(dealId, email, name) {
  if (demoMode()) return demo.attachContact(dealId, email, name);
  const [firstname, ...last] = String(name || "").split(/\s+/).filter(Boolean);
  let id;
  try {
    const c = await hs("/crm/v3/objects/contacts", {
      method: "POST",
      body: JSON.stringify({ properties: { email, ...(firstname ? { firstname } : {}), ...(last.length ? { lastname: last.join(" ") } : {}) } }),
    });
    id = c.id;
  } catch (e) {
    const m = /Existing ID:\s*(\d+)/i.exec(e.message);
    if (!m) throw e;
    id = m[1];
  }
  await hs(`/crm/v4/objects/contact/${encodeURIComponent(id)}/associations/default/deal/${encodeURIComponent(dealId)}`, { method: "PUT" });
  return String(id);
}


// ---------- research requests ("Ask Claude" box) ----------
// Each ask is a HubSpot task, not tied to any deal, so it never shows on the Deals list.
//   Subject: "CRM ask: <first words>"     Body: the full ask
//   Status:  NOT_STARTED = queued, IN_PROGRESS = being researched, COMPLETED = answered
// A research run answers by adding Suggested deals (with a "Request: <task id>" line)
// and then completing the task with this added to the end of its body:
//   Answer: one or two sentences
//   Leads: <deal id>, <deal id>
// An ask about one person (from their screen) has its question first, then the
// context the run needs, starting with an "About deal:" line:
//   About deal: <deal id> (<deal name>)
//   To: <email on screen>
//   Draft subject: ...
//   Draft:
//   <message on screen>
// Its answer may end with a rewrite that the screen offers to use:
//   New subject: ...
//   New draft:
//   <message>
const ASK_PREFIX = "CRM ask:";
const ABOUT_RE = /\n\s*About deal:\s*(\d{1,20})/i;
function parseAsk(t) {
  const p = t.properties || {};
  const body = strip(p.hs_task_body || "");
  const at = body.search(/\n\s*Answer:/i);
  const head = at >= 0 ? body.slice(0, at) : body;
  const about = ABOUT_RE.exec(head);
  const ask = (about ? head.slice(0, about.index) : head).trim() || String(p.hs_task_subject || "").slice(ASK_PREFIX.length).trim();
  const tail = at >= 0 ? body.slice(at) : "";
  const answer = ((/Answer:\s*([\s\S]*?)(?:\n\s*(?:Leads|New subject|New draft):|$)/i.exec(tail) || [])[1] || "").trim();
  const newSubject = ((/\n\s*New subject:\s*(.*)/i.exec(tail) || [])[1] || "").trim().slice(0, 300);
  const newDraft = ((/\n\s*New draft:\s*\n?([\s\S]*?)(?:\n\s*Leads:|$)/i.exec(tail) || [])[1] || "").trim().slice(0, 20000);
  const leads = ((/Leads:\s*(.*)/i.exec(tail) || [])[1] || "").split(/[\s,]+/).filter((x) => /^\d{1,20}$/.test(x)).slice(0, 30);
  const status = p.hs_task_status === "COMPLETED" ? "done" : p.hs_task_status === "IN_PROGRESS" ? "working" : "queued";
  return {
    id: String(t.id), ask, status, answer, leads, dealId: about ? about[1] : null,
    rewrite: newDraft ? { subject: newSubject, body: newDraft } : null,
    at: p.hs_createdate || p.hs_timestamp || null,
  };
}
async function listAsks() {
  if (demoMode()) return demo.asks().map(parseAsk);
  const r = await hs("/crm/v3/objects/tasks/search", {
    method: "POST",
    body: JSON.stringify({
      properties: ["hs_task_subject", "hs_task_body", "hs_task_status", "hs_createdate", "hs_timestamp"],
      sorts: [{ propertyName: "hs_createdate", direction: "DESCENDING" }],
      limit: 100,
    }),
  });
  return r.results.filter((t) => String((t.properties || {}).hs_task_subject || "").startsWith(ASK_PREFIX)).map(parseAsk);
}
// about: { dealId, name, to, subject, draft } when the ask is about one person.
async function addAsk(question, about) {
  const q = question.replace(/\s+/g, " ").trim();
  const subject = (ASK_PREFIX + " " + (about ? about.name + ": " : "") + q).slice(0, 120);
  const text = about
    ? [question.trim(), "", `About deal: ${about.dealId} (${about.name})`, `To: ${about.to || "none yet"}`, `Draft subject: ${about.subject || ""}`, "Draft:", about.draft || ""].join("\n")
    : question;
  if (demoMode()) return demo.addAsk(subject, text);
  await hs("/crm/v3/objects/tasks", {
    method: "POST",
    body: JSON.stringify({
      properties: { hs_timestamp: new Date().toISOString(), hs_task_subject: subject, hs_task_body: text, hs_task_status: "NOT_STARTED", hs_task_type: "TODO" },
    }),
  });
}

// ---------- push alerts: this phone's subscriptions, and which answers were sent ----------
// Kept in one completed HubSpot task, "CRM push devices", so nothing else needs a database.
// Its body is a short note plus the state as base64 JSON: { devices: [...], sent: [ask ids] }.
const PUSH_SUBJECT = "CRM push devices";
const PUSH_NOTE = "Used by the CRM to send push alerts for new answers. Please leave this task as it is.\n\n";
let demoPush = { id: null, state: { devices: [], sent: null } };
async function readPushState() {
  if (demoMode()) return demoPush;
  const r = await hs("/crm/v3/objects/tasks/search", {
    method: "POST",
    body: JSON.stringify({
      filterGroups: [{ filters: [{ propertyName: "hs_task_subject", operator: "EQ", value: PUSH_SUBJECT }] }],
      properties: ["hs_task_subject", "hs_task_body"],
      sorts: [{ propertyName: "hs_createdate", direction: "ASCENDING" }],
      limit: 1,
    }),
  });
  const t = r.results[0];
  const state = { devices: [], sent: null };
  if (t) {
    const m = /([A-Za-z0-9_-]{20,})\s*$/.exec(strip(t.properties.hs_task_body || ""));
    try {
      const v = JSON.parse(Buffer.from(m ? m[1] : "", "base64url").toString("utf8"));
      if (Array.isArray(v.devices)) state.devices = v.devices;
      if (Array.isArray(v.sent)) state.sent = v.sent;
    } catch (e) {
      console.error("crm push: state unreadable");
    }
  }
  return { id: t ? String(t.id) : null, state };
}
async function savePushState(id, state) {
  const body = PUSH_NOTE + Buffer.from(JSON.stringify(state)).toString("base64url");
  if (demoMode()) { demoPush = { id: "demo", state }; return "demo"; }
  if (id) {
    await hs(`/crm/v3/objects/tasks/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ properties: { hs_task_body: body } }) });
    return id;
  }
  const t = await hs("/crm/v3/objects/tasks", {
    method: "POST",
    body: JSON.stringify({
      properties: { hs_timestamp: new Date().toISOString(), hs_task_subject: PUSH_SUBJECT, hs_task_body: body, hs_task_status: "COMPLETED", hs_task_type: "TODO" },
    }),
  });
  return String(t.id);
}

// ---------- who to contact next ----------
const QUIET_DAYS = 14;
const MAX_ITEMS = 15;

function daysSince(iso, now) {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.floor((now - t) / DAY);
}

function buildToday(deals, tasks, now = Date.now()) {
  const items = new Map();
  const add = (it) => {
    const had = items.get(it.deal.id);
    if (!had || it.rank < had.rank) items.set(it.deal.id, it);
  };
  const byId = new Map(deals.map((d) => [d.id, d]));
  const snoozed = new Set();
  for (const t of tasks) {
    const due = Date.parse(t.due);
    for (const id of t.dealIds) {
      const d = byId.get(id);
      if (!d) continue;
      if (due > now) { snoozed.add(id); continue; }
      const late = daysSince(t.due, now) || 0;
      add({
        deal: d,
        why: "followup",
        reason: late > 0 ? `Follow up was due ${late} day${late === 1 ? "" : "s"} ago` : "Follow up due today",
        rank: 0,
      });
    }
  }
  for (const d of deals) {
    if (snoozed.has(d.id) && !items.has(d.id)) continue;
    const quiet = daysSince(d.lastContacted || d.lastActivity, now);
    const stale = quiet === null || quiet >= QUIET_DAYS;
    const quietText = quiet === null ? "No touch logged yet" : `No touch in ${quiet} days`;
    if (d.kind === "Sponsor") {
      if (!sponsorOpen(d.sponsorStage)) continue;
      const g = sponsorGroup(d.sponsorStage);
      if (!stale) continue;
      if (g === "Renewal due") add({ deal: d, why: "renewal", reason: "Renewal due for 2027", rank: 1 });
      else if (g === "Prospect") add({ deal: d, why: "pitch", reason: "Researched, not pitched yet", rank: 3 });
      else if (g === "Pitched" || g === "Talking") add({ deal: d, why: "quiet", reason: quietText, rank: 2 });
    } else {
      if (!artistOpen(d.stageId) || d.stageId === REVISIT_LATER) continue;
      if (d.stageId === CONFIRMED) {
        if (d.kind === "Event") continue; // confirmed passes need nothing from him
        const until = d.closeDate ? Math.ceil((Date.parse(d.closeDate) - now) / DAY) : null;
        const touchedRecently = quiet !== null && quiet < 3;
        if (until !== null && until >= 0 && until <= 7 && !touchedRecently)
          add({ deal: d, why: "show", reason: `Session in ${until} day${until === 1 ? "" : "s"}: send the agenda`, rank: 1 });
        continue;
      }
      if (stale) add({ deal: d, why: "quiet", reason: quietText, rank: 2 });
    }
  }
  return [...items.values()].sort((a, b) => a.rank - b.rank || a.deal.name.localeCompare(b.deal.name)).slice(0, MAX_ITEMS);
}

// ---------- starting drafts in Jason's voice ----------
function act(name) {
  return String(name).split(/\s+[—–-]\s+/)[0].trim();
}
function draftsFor(d, research) {
  const first = (d.contacts[0] && d.contacts[0].firstName) || (research && research.contactName.split(" ")[0]) || "there";
  const hi = `Hi ${first},`;
  const sign = "Jason"; // the full signature is added when it goes out
  if (research) return suggestionDrafts(d, research, hi, sign);
  if (d.deal.kind === "Event") {
    const event = act(d.deal.name);
    return [
      {
        key: "nudge",
        label: "Follow up",
        subject: `Media credentials: ${event}`,
        body: `${hi}\n\nChecking back on my media credential request for ${event}. CDF Music Group films live sessions and interviews with independent artists, and we'd love to cover it this year.\n\nIs there anything else you need from me?\n\n${sign}`,
      },
    ];
  }
  if (d.deal.kind === "Sponsor") {
    const brand = act(d.deal.name);
    const list = [
      {
        key: "pitch",
        label: "First pitch",
        subject: `${brand} x CDF Music Group`,
        body: `${hi}\n\nI run CDF Music Group, a live session and interview series with touring independent artists, filmed at our studio in northern Illinois. I think ${brand} would be a great fit as a 2027 partner.\n\nCould I send a short media kit with a few options?\n\n${sign}`,
      },
      {
        key: "nudge",
        label: "Follow up",
        subject: `Following up: ${brand} x CDF`,
        body: `${hi}\n\nChecking back on my last note about partnering on CDF sessions in 2027. Is this worth a quick call in January?\n\n${sign}`,
      },
    ];
    if (sponsorGroup(d.deal.sponsorStage) === "Renewal due")
      list.unshift({
        key: "renewal",
        label: "Renewal",
        subject: `CDF 2027 with ${brand}`,
        body: `${hi}\n\nThanks again for supporting CDF this year. I'm lining up 2027 partners now and would love to have ${brand} back. Can I send the new options?\n\n${sign}`,
      });
    return list;
  }
  const artist = act(d.deal.name);
  return [
    {
      key: "session",
      label: "Session pitch",
      subject: `${artist} session at CDF?`,
      body: `${hi}\n\nI run CDF Music Group in Shannon, IL. We film live sessions and interviews with touring artists. If ${artist} has a day off near northern Illinois, we'd love to host a session at our studio.\n\nPast sessions are on our YouTube. Would a date on this run work?\n\n${sign}`,
    },
    {
      key: "nudge",
      label: "Follow up",
      subject: `Re: ${artist} session at CDF`,
      body: `${hi}\n\nChecking back on a session at CDF. If the timing doesn't work this run, I'd be glad to plan around the next one.\n\n${sign}`,
    },
    {
      key: "agenda",
      label: "Session agenda",
      subject: `${artist} at CDF: plan for the day`,
      body: `${hi}\n\nLooking forward to the session. Here's the plan:\n\n• Arrival and load in: [time]\n• Sound check: [time]\n• Songs: [titles]\n• Interview: about 20 minutes\n\nAddress: [studio address]. Text me with any questions.\n\n${sign}`,
    },
  ];
}

function suggestionDrafts(d, r, hi, sign) {
  const name = act(d.deal.name);
  const hook = r.hook ? r.hook + "\n\n" : "";
  if (d.deal.kind === "Event")
    return [
      {
        key: "pitch",
        label: "Credential request",
        subject: `Media credentials: CDF Music Group at ${name}`,
        body: `${hi}\n\n${hook}I run CDF Music Group, a live session and interview series with independent artists, based in northern Illinois. We'd love to cover ${name} this year with interviews and short performance clips.\n\nCould you tell me how to apply for media credentials?\n\n${sign}`,
      },
    ];
  if (d.deal.kind === "Sponsor")
    return [
      {
        key: "pitch",
        label: "First pitch",
        subject: `${name} x CDF Music Group`,
        body: `${hi}\n\n${hook}I run CDF Music Group, a live session and interview series with touring independent artists, filmed at our studio in northern Illinois. I think ${name} would be a great fit as a 2027 partner.\n\nCould I send a short media kit with a few options?\n\n${sign}`,
      },
    ];
  if (r.section === "inbox")
    return [
      {
        key: "reply",
        label: "Reply",
        subject: r.source === "form" ? "Your CDF session submission" : `${name} and CDF Music Group`,
        body: `${hi}\n\n${hook}Thanks for reaching out about a session with CDF Music Group. I'd love to hear where you're headed in 2027. Will you be playing anywhere near northern Illinois?\n\n${sign}`,
      },
    ];
  if (r.section === "pitched")
    return [
      {
        key: "followup",
        label: "Follow up",
        subject: `${name} session at CDF?`,
        body: `${hi}\n\n${hook}Following up on my last note${r.emailed ? " from " + shortDay(r.emailed) : ""}. We'd still love to film a live session with ${name} at our studio in Shannon, IL, whenever a tour brings you near northern Illinois.\n\nWould a date in 2027 work?\n\n${sign}`,
      },
    ];
  const show = r.playing ? `I saw you're playing ${r.playing.replace(/\s*\([^)]*\)\s*$/, "")}. ` : "";
  return [
    {
      key: "session",
      label: "Session pitch",
      subject: r.playing ? `${name}: a session at CDF while you're in the area?` : `${name} session at CDF?`,
      body: `${hi}\n\n${hook}I run CDF Music Group in Shannon, IL. We film live sessions and interviews with touring independent artists. ${show}If you have a free day near northern Illinois, we'd love to host you at our studio.\n\nPast sessions are on our YouTube. Would that work?\n\n${sign}`,
    },
  ];
}

function shortDay(iso) {
  const d = new Date(iso + "T12:00:00Z");
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function hubspotDealUrl(id) {
  return demoMode() ? null : `https://app.hubspot.com/contacts/${PORTAL_ID}/record/0-3/${id}`;
}

module.exports = {
  DAY,
  clearDealCache,
  ARTIST_STAGES,
  SPONSOR_STAGES,
  configured,
  previewDemo,
  demoMode,
  passcodeOk,
  sessionCookie,
  clearCookie,
  signedIn,
  httpError,
  listDeals,
  openTasks,
  getDeal,
  addNote,
  addFollowUp,
  completeTask,
  logSentEmail,
  updateDeal,
  buildToday,
  draftsFor,
  sponsorGroup,
  sponsorOpen,
  stageLabel,
  withSponsorStage,
  hubspotDealUrl,
  suggestedStageId,
  parseResearch,
  listSuggestions,
  movedIn,
  archived,
  benched,
  benchedDeal,
  unbenched,
  archivedDeal,
  REVISIT_LATER,
  skipped,
  attachContact,
  listAsks,
  addAsk,
  parseAsk,
  readPushState,
  savePushState,
};
