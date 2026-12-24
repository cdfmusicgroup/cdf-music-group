// Private CRM endpoint for /crm. Thin layer over HubSpot: HubSpot stays the database.
// The app never sends email and never deletes anything in HubSpot.
"use strict";

const core = require("./_lib/crm-core");
const gmail = require("./_lib/crm-gmail");
const signature = require("./_lib/crm-signature");
const push = require("./_lib/crm-push");

const MAX_BODY = 64 * 1024;

function send(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw core.httpError(413, "Too much text.");
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

const text = (v, max = 5000) =>
  String(v == null ? "" : v)
    .trim()
    .slice(0, max);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadDeal(id) {
  const d = await core.getDeal(id);
  if (!d) throw core.httpError(404, "That deal isn't in HubSpot anymore.");
  return d;
}

async function dealView(d) {
  const sponsor = d.deal.kind === "Sponsor";
  const suggestion = d.deal.stageId === (await core.suggestedStageId()) ? core.parseResearch(d.deal.description) : null;
  return {
    ...d,
    suggestion,
    stageName: suggestion ? "Suggestion" : sponsor ? core.sponsorGroup(d.deal.sponsorStage) : core.stageLabel(d.deal.stageId),
    onBench: !suggestion && d.deal.stageId === core.REVISIT_LATER,
    canBench: !suggestion && openDeal(d.deal),
    canArchive: !suggestion && (openDeal(d.deal) || d.deal.stageId === core.REVISIT_LATER),
    drafts: core.draftsFor(d, suggestion),
    asks: await asksAbout(d.deal.id),
    hubspotUrl: core.hubspotDealUrl(d.deal.id),
  };
}

// Gmail state for this device. Sample data pretends to be connected and sends nothing.
function gmailState(req) {
  if (core.demoMode()) return { configured: true, connected: gmail.SEND_AS, sendAs: gmail.SEND_AS, sample: true };
  const c = gmail.connection(req);
  return { configured: gmail.configured(), connected: c ? c.email : null, sendAs: gmail.SEND_AS };
}

// Research requests from the Ask tab, with the names of the leads each one added.
async function asksWithLeads() {
  const [asks, deals] = await Promise.all([core.listAsks(), core.listDeals()]);
  const byId = new Map(deals.map((d) => [d.id, d]));
  return asks
    .filter((a) => !a.dealId)
    .slice(0, 15)
    .map((a) => ({ ...a, leads: a.leads.filter((id) => byId.has(id)).map((id) => ({ id, name: byId.get(id).name })) }));
}
// Questions about one person, asked from their screen, newest first.
async function asksAbout(dealId) {
  return (await core.listAsks()).filter((a) => a.dealId === String(dealId)).slice(0, 5);
}

// Push alerts: sends one alert per batch of new answers to every phone that turned them on.
// The first time it runs, answers already there count as sent, so nothing old arrives.
function shortDealName(n) { return String(n || "").split(/\s+[—–-]\s+/)[0]; }
async function pushNewAnswers() {
  const { id, state } = await core.readPushState();
  if (!state.devices.length) return { ok: true, devices: 0, sent: 0 };
  const done = (await core.listAsks()).filter((a) => a.status === "done");
  if (!Array.isArray(state.sent)) {
    state.sent = done.map((a) => a.id);
    await core.savePushState(id, state);
    return { ok: true, devices: state.devices.length, sent: 0 };
  }
  const fresh = done.filter((a) => !state.sent.includes(a.id));
  if (!fresh.length) return { ok: true, devices: state.devices.length, sent: 0 };
  const byId = new Map((await core.listDeals()).map((d) => [d.id, d]));
  const who = (a) => (a.dealId && byId.has(a.dealId) ? shortDealName(byId.get(a.dealId).name) : "your research question");
  const one = fresh[0];
  const message = fresh.length === 1
    ? { title: "New answer about " + who(one), body: (one.answer || one.ask).slice(0, 160), url: one.dealId ? "/crm#" + one.dealId : "/crm#answers", count: 1, tag: "crm-answer-" + one.id }
    : { title: fresh.length + " new answers", body: fresh.slice(0, 4).map(who).join(", "), url: "/crm#answers", count: fresh.length, tag: "crm-answers-" + one.id };
  const results = await Promise.all(state.devices.map((d) => push.send(d.sub, message)));
  const gone = new Set(state.devices.filter((d, i) => results[i] === 404 || results[i] === 410).map((d) => d.sub.endpoint));
  const delivered = results.some((r) => r >= 200 && r < 300);
  state.devices = state.devices.filter((d) => !gone.has(d.sub.endpoint));
  // Mark them sent once a phone took the alert, or no phone is left to try again later.
  if (delivered || !state.devices.length) state.sent = state.sent.concat(fresh.map((a) => a.id)).slice(-300);
  await core.savePushState(id, state);
  return { ok: true, devices: state.devices.length, sent: delivered ? fresh.length : 0 };
}

// Open and in play. Benched deals wait in the Bench list instead; a sponsor's renewal stays in play.
function openDeal(d) {
  if (d.kind === "Sponsor") {
    const g = core.sponsorGroup(d.sponsorStage);
    return core.sponsorOpen(d.sponsorStage) && g !== "Not now" && !(d.stageId === core.REVISIT_LATER && g !== "Renewal due");
  }
  return d.stageId !== core.REVISIT_LATER && core.ARTIST_STAGES.some((s) => s.id === d.stageId && s.open);
}
function dealRows(deals) {
  return deals.map((d) => ({
    ...d,
    stageName: d.kind === "Sponsor" ? core.sponsorGroup(d.sponsorStage) : core.stageLabel(d.stageId),
    open: openDeal(d),
  }));
}

// Deals Jason is working, without research suggestions waiting for his pick.
async function workingDeals() {
  const [deals, stage] = await Promise.all([core.listDeals(), core.suggestedStageId()]);
  return { all: deals, working: deals.filter((d) => d.stageId !== stage) };
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url, "http://local");
  const op = url.searchParams.get("op") || "";
  try {
    if (req.method === "POST" && !String(req.headers["content-type"] || "").includes("application/json")) throw core.httpError(415, "Send JSON.");

    // Open ops
    if (op === "me") {
      return send(res, 200, {
        signedIn: core.signedIn(req),
        configured: core.configured() || core.previewDemo(),
        demo: core.demoMode(),
        gmail: gmailState(req),
        signature: { ...signature.SIGNATURE, text: signature.signatureText() },
        push: { configured: push.configured(), publicKey: push.publicKey() },
      });
    }
    // Called by the scheduled GitHub Action (crm-push.yml), which signs in with GitHub's own token.
    if (op === "push-check" && req.method === "POST") {
      if (!(await push.fromGithub(req))) return send(res, 401, { error: "Not allowed." });
      if (!push.configured()) return send(res, 200, { ok: true, setUp: false });
      return send(res, 200, await pushNewAnswers());
    }
    if (op === "login" && req.method === "POST") {
      const body = await readBody(req);
      await wait(500); // slows down guessing
      if (!core.passcodeOk(text(body.code, 200))) return send(res, 401, { error: "That passcode didn't match." });
      return send(res, 200, { ok: true }, { "Set-Cookie": core.sessionCookie() });
    }
    if (op === "logout" && req.method === "POST") {
      return send(res, 200, { ok: true }, { "Set-Cookie": core.clearCookie() });
    }

    if (!core.signedIn(req)) return send(res, 401, { error: "Sign in first." });

    if (req.method === "GET") {
      if (op === "gmail-connect") {
        const start = gmail.startUrl(req);
        res.statusCode = 302;
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Set-Cookie", start.cookie);
        res.setHeader("Location", start.url);
        return res.end();
      }
      if (op === "asks") return send(res, 200, { asks: await asksWithLeads() });
      // Answered questions, both kinds, newest first, so the app can show which are new.
      if (op === "answers") {
        const [asks, deals] = await Promise.all([core.listAsks(), core.listDeals()]);
        const byId = new Map(deals.map((d) => [d.id, d]));
        const answers = asks
          .filter((a) => a.status === "done")
          .slice(0, 30)
          .map((a) => ({
            id: a.id, ask: a.ask, answer: a.answer, at: a.at, dealId: a.dealId,
            name: a.dealId && byId.has(a.dealId) ? byId.get(a.dealId).name : null,
            leads: a.leads.length, rewrite: Boolean(a.rewrite),
          }));
        return send(res, 200, { answers, waiting: asks.filter((a) => a.status !== "done").length });
      }
      // Everything a list screen needs in one request, from one read of the deals.
      if (op === "screen") {
        const deals = await workingDeals();
        const tasks = await core.openTasks();
        const out = { items: core.buildToday(deals.working, tasks) };
        try {
          out.suggestions = await core.listSuggestions(deals.all);
        } catch (e) {
          console.error("crm suggestions", e);
          out.suggestions = { ready: false, prospects: [], nearby: [], inbox: [], pitched: [], bench: [], error: true };
        }
        if (url.searchParams.get("deals") === "1") out.deals = dealRows(deals.working);
        return send(res, 200, out);
      }
      if (op === "today") {
        const [deals, tasks] = await Promise.all([workingDeals(), core.openTasks()]);
        return send(res, 200, { items: core.buildToday(deals.working, tasks) });
      }
      if (op === "suggestions") {
        const deals = await workingDeals();
        return send(res, 200, await core.listSuggestions(deals.all));
      }
      if (op === "deals") {
        const deals = (await workingDeals()).working;
        return send(res, 200, {
          deals: dealRows(deals),
          artistStages: core.ARTIST_STAGES.map((s) => s.label),
          sponsorStages: core.SPONSOR_STAGES.map((s) => s.label),
        });
      }
      if (op === "deal") {
        const d = await loadDeal(text(url.searchParams.get("id"), 40));
        return send(res, 200, {
          ...(await dealView(d)),
          artistStages: core.ARTIST_STAGES,
          sponsorStages: core.SPONSOR_STAGES.map((s) => s.label),
        });
      }
      throw core.httpError(404, "Unknown request.");
    }

    if (req.method !== "POST") throw core.httpError(405, "Not allowed.");
    core.clearDealCache(); // any change shows on the next screen
    if (op === "gmail-disconnect") return send(res, 200, { ok: true }, { "Set-Cookie": gmail.disconnectCookie() });
    const body = await readBody(req);
    if (op === "push-subscribe" || op === "push-unsubscribe" || op === "push-test") {
      if (!push.configured()) throw core.httpError(409, "Alerts aren't set up yet.");
      const sub = body.subscription;
      if (!push.okSubscription(sub)) throw core.httpError(400, "That device can't take alerts.");
      const { id, state } = await core.readPushState();
      const known = state.devices.some((d) => d.sub.endpoint === sub.endpoint);
      if (op === "push-test") {
        if (!known) throw core.httpError(404, "Turn on alerts on this device first.");
        const status = await push.send(sub, { title: "Alerts are on", body: "You'll get one like this when an answer is ready.", url: "/crm#answers", count: 0, tag: "crm-test" });
        if (status === 404 || status === 410) {
          state.devices = state.devices.filter((d) => d.sub.endpoint !== sub.endpoint);
          await core.savePushState(id, state);
          throw core.httpError(410, "This device turned alerts off. Turn them on again.");
        }
        if (!(status >= 200 && status < 300)) throw core.httpError(502, "The test alert didn't go through. Try again in a minute.");
        return send(res, 200, { ok: true });
      }
      state.devices = state.devices.filter((d) => d.sub.endpoint !== sub.endpoint);
      if (op === "push-subscribe") {
        state.devices.push({ sub: { endpoint: String(sub.endpoint), keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }, label: text(body.label, 40) || "Device", added: new Date().toISOString() });
        state.devices = state.devices.slice(-6);
        // Answers already there are not news: only ones after this point get an alert.
        if (!Array.isArray(state.sent)) state.sent = (await core.listAsks()).filter((a) => a.status === "done").map((a) => a.id);
      }
      await core.savePushState(id, state);
      return send(res, 200, { ok: true, devices: state.devices.length });
    }
    if (op === "ask") {
      const ask = String(body.text == null ? "" : body.text).trim().slice(0, 1500);
      if (body.dealId) {
        // A question about one person: keep what's on screen with it so the answer fits.
        if (ask.length < 3) throw core.httpError(400, "Type your question first.");
        const d = await loadDeal(text(body.dealId, 40));
        await core.addAsk(ask, {
          dealId: d.deal.id,
          name: d.deal.name,
          to: text(body.to, 320),
          subject: text(body.subject, 300),
          draft: String(body.body == null ? "" : body.body).slice(0, 6000),
        });
        return send(res, 200, { asks: await asksAbout(d.deal.id) });
      }
      if (ask.length < 8) throw core.httpError(400, "Say a bit more about what to research.");
      await core.addAsk(ask);
      return send(res, 200, { asks: await asksWithLeads() });
    }
    const id = text(body.dealId, 40);
    const d = await loadDeal(id);
    const contactIds = d.contacts.map((c) => c.id);
    const isSuggestion = d.deal.stageId === (await core.suggestedStageId());
    // Sending or snoozing handles whatever follow up was already due on this deal.
    const closeDueTasks = async () => {
      for (const t of d.timeline) if (t.type === "task" && !t.done && Date.parse(t.at) <= Date.now()) await core.completeTask(String(t.id));
    };

    if (op === "note") {
      const note = text(body.text);
      if (!note) throw core.httpError(400, "Write something first.");
      await core.addNote(id, contactIds, note);
    } else if (op === "followup") {
      const days = Math.min(90, Math.max(1, Number(body.days) || 7));
      await closeDueTasks();
      await core.addFollowUp(id, contactIds, `Follow up: ${d.deal.name}`, new Date(Date.now() + days * core.DAY));
    } else if (op === "done") {
      const taskId = text(body.taskId, 40);
      if (!d.timeline.some((t) => t.type === "task" && String(t.id) === taskId)) throw core.httpError(400, "That task isn't on this deal.");
      await core.completeTask(taskId);
    } else if (op === "stage") {
      if (d.deal.kind === "Sponsor") {
        const label = text(body.stage, 40);
        const hit = core.SPONSOR_STAGES.find((s) => s.label === label);
        if (!hit) throw core.httpError(400, "Unknown sponsor stage.");
        await core.updateDeal(id, { description: core.withSponsorStage(d.deal.description, label), dealstage: hit.dealStage });
      } else {
        const stage = text(body.stage, 40);
        if (!core.ARTIST_STAGES.some((s) => s.id === stage)) throw core.httpError(400, "Unknown stage.");
        await core.updateDeal(id, { dealstage: stage });
      }
    } else if (op === "bench" && !isSuggestion) {
      // A deal he's working: set it aside in "Revisit later", one tap from the Bench list.
      if (d.deal.stageId === core.REVISIT_LATER) throw core.httpError(400, "That one is already on the bench.");
      if (!openDeal(d.deal)) throw core.httpError(400, "That deal is closed already.");
      await core.updateDeal(id, core.benchedDeal(d));
    } else if (op === "archive" && !isSuggestion) {
      // A deal he's working or benched: out of every list, kept in HubSpot as Closed Lost.
      if (d.deal.stageId !== core.REVISIT_LATER && !openDeal(d.deal)) throw core.httpError(400, "That deal is closed already.");
      if (!body.confirmed) throw core.httpError(400, "Press Archive again to confirm.");
      await core.updateDeal(id, core.archivedDeal(d));
    } else if (op === "unbench") {
      if (d.deal.stageId !== core.REVISIT_LATER) throw core.httpError(400, "That one isn't on the bench.");
      await core.updateDeal(id, core.unbenched(d));
    } else if (op === "add" || op === "skip" || op === "archive" || op === "bench") {
      if (!isSuggestion) throw core.httpError(400, "That one is already in your deals.");
      const r = core.parseResearch(d.deal.description);
      // Keep the person with the deal in HubSpot when it stays around.
      if ((op === "add" || op === "bench") && !contactIds.length && gmail.EMAIL_RE.test(r.email)) {
        try {
          await core.attachContact(id, r.email, r.contactName);
        } catch (e) {
          console.error("crm: could not add contact", e.message);
        }
      }
      const props =
        op === "add" ? core.movedIn(d, r.section === "pitched") : op === "bench" ? core.benched(d) : op === "archive" ? core.archived(d) : core.skipped(d);
      await core.updateDeal(id, props);
    } else if (op === "sent" || op === "send") {
      const to = text(body.to, 320);
      const subject = text(body.subject, 300);
      const message = String(body.body == null ? "" : body.body).slice(0, 20000);
      if (op === "send") {
        // Jason pressed Send: mail exactly what's on screen to the one address shown.
        if (!body.confirmed) throw core.httpError(400, "Press Send again to confirm.");
        const g = gmailState(req);
        if (!g.connected) throw core.httpError(409, "Connect Gmail first.");
        if (!g.sample) await gmail.send(gmail.connection(req), to, subject, message);
        else gmail.checkMessage(to, subject, message); // same checks, nothing sent
      }
      // Log it in HubSpot and set the next follow up.
      try {
        await closeDueTasks();
        if (isSuggestion) {
          if (!contactIds.length && gmail.EMAIL_RE.test(to)) {
            try {
              contactIds.push(await core.attachContact(id, to, text(body.name, 120)));
            } catch (e) {
              console.error("crm: could not add contact", e.message);
            }
          }
          await core.updateDeal(id, core.movedIn(d, true));
        }
        // Only the Send button knows which account mailed it; Open in Gmail can't tell.
        await core.logSentEmail(id, contactIds, to, subject, message, op === "send" ? gmail.SEND_AS : null);
        await core.addFollowUp(id, contactIds, `Follow up: ${d.deal.name}`, new Date(Date.now() + 7 * core.DAY));
      } catch (e) {
        if (op !== "send") throw e;
        // The email already went out, so never report this as a failed send.
        console.error("crm: sent but not logged", e.message);
        return send(res, 200, { ...(await dealView(d)), warning: "Sent. HubSpot didn't log it, so it may show here again." });
      }
    } else {
      throw core.httpError(404, "Unknown request.");
    }
    return send(res, 200, await dealView(await loadDeal(id)));
  } catch (e) {
    const status = e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error("crm", op, e);
    return send(res, status, { error: status === 500 ? "Something went wrong on the server." : e.message, reconnect: Boolean(e.reconnect) });
  }
};
