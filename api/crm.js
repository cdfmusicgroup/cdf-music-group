// Private CRM endpoint for /crm. Thin layer over HubSpot: HubSpot stays the database.
// The app never sends email and never deletes anything in HubSpot.
"use strict";

const core = require("./_lib/crm-core");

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

const text = (v, max = 5000) => String(v == null ? "" : v).trim().slice(0, max);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadDeal(id) {
  const d = await core.getDeal(id);
  if (!d) throw core.httpError(404, "That deal isn't in HubSpot anymore.");
  return d;
}

function dealView(d) {
  const sponsor = d.deal.kind === "Sponsor";
  return {
    ...d,
    stageName: sponsor ? core.sponsorGroup(d.deal.sponsorStage) : core.stageLabel(d.deal.stageId),
    drafts: core.draftsFor(d),
    hubspotUrl: core.hubspotDealUrl(d.deal.id),
  };
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url, "http://local");
  const op = url.searchParams.get("op") || "";
  try {
    if (req.method === "POST" && !String(req.headers["content-type"] || "").includes("application/json"))
      throw core.httpError(415, "Send JSON.");

    // Open ops
    if (op === "me") {
      return send(res, 200, {
        signedIn: core.signedIn(req),
        configured: core.configured() || core.previewDemo(),
        demo: core.demoMode(),
      });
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
      if (op === "today") {
        const [deals, tasks] = await Promise.all([core.listDeals(), core.openTasks()]);
        return send(res, 200, { items: core.buildToday(deals, tasks) });
      }
      if (op === "deals") {
        const deals = await core.listDeals();
        return send(res, 200, {
          deals: deals.map((d) => ({
            ...d,
            stageName: d.kind === "Sponsor" ? core.sponsorGroup(d.sponsorStage) : core.stageLabel(d.stageId),
            open: d.kind === "Sponsor" ? core.sponsorOpen(d.sponsorStage) : core.ARTIST_STAGES.some((s) => s.id === d.stageId && s.open),
          })),
          artistStages: core.ARTIST_STAGES.map((s) => s.label),
          sponsorStages: core.SPONSOR_STAGES.map((s) => s.label),
        });
      }
      if (op === "deal") {
        const d = await loadDeal(text(url.searchParams.get("id"), 40));
        return send(res, 200, {
          ...dealView(d),
          artistStages: core.ARTIST_STAGES,
          sponsorStages: core.SPONSOR_STAGES.map((s) => s.label),
        });
      }
      throw core.httpError(404, "Unknown request.");
    }

    if (req.method !== "POST") throw core.httpError(405, "Not allowed.");
    const body = await readBody(req);
    const id = text(body.dealId, 40);
    const d = await loadDeal(id);
    const contactIds = d.contacts.map((c) => c.id);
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
    } else if (op === "sent") {
      // Jason sent this himself in Gmail. Log it and set the next follow up.
      await closeDueTasks();
      await core.logSentEmail(id, contactIds, text(body.to, 320), text(body.subject, 300), text(body.body, 20000));
      await core.addFollowUp(id, contactIds, `Follow up: ${d.deal.name}`, new Date(Date.now() + 7 * core.DAY));
    } else {
      throw core.httpError(404, "Unknown request.");
    }
    return send(res, 200, dealView(await loadDeal(id)));
  } catch (e) {
    const status = e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error("crm", op, e);
    return send(res, status, { error: status === 500 ? "Something went wrong on the server." : e.message });
  }
};
