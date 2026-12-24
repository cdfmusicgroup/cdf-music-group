// Made-up sample data for trying the CRM before the HubSpot token is set.
// Every name and address here is fictional.
"use strict";

const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const ahead = (d) => new Date(Date.now() + d * DAY).toISOString();

const store = [
  {
    id: "1001", name: "The Example Ramblers — Artist Session", stageId: "3510901470", kind: "Artist",
    description: "Playing a club in Madison on a Friday in February with the Saturday off.",
    lastContacted: ago(19), lastActivity: ago(19), closeDate: null,
    contacts: [{ id: "c1", firstName: "Dana", lastName: "Sample", email: "dana@example.com", role: "Agent" }],
    companies: [{ id: "co1", name: "Sample Touring", category: "Agency" }],
    timeline: [{ id: "e1", type: "email", at: ago(19), title: "Sent: Session at CDF in February?", body: "Hi Dana,\n\nI run CDF Music Group in Shannon, IL..." }],
  },
  {
    id: "1002", name: "Placeholder Pines — Interview", stageId: "3510901469", kind: "Artist",
    description: "Inbound from their publicist. Remote interview possible in March.",
    lastContacted: ago(3), lastActivity: ago(3), closeDate: null,
    contacts: [{ id: "c2", firstName: "Robin", lastName: "Test", email: "robin@example.org", role: "Publicist" }],
    companies: [], timeline: [],
  },
  {
    id: "1003", name: "Sample Guitar Co.", stageId: "4887497415", kind: "Sponsor",
    description: "Sponsor stage: Renewal due. Product partner in 2026; 2027 pitch not sent.",
    lastContacted: ago(42), lastActivity: ago(42), closeDate: null,
    contacts: [{ id: "c3", firstName: "Lee", lastName: "Demo", email: "lee@example.net", role: "Sponsor contact" }],
    companies: [{ id: "co3", name: "Sample Guitar Co.", category: "Sponsor" }],
    timeline: [{ id: "n3", type: "note", at: ago(42), title: "Note", body: "Happy with the 2026 posts. Budget opens in January." }],
  },
  {
    id: "1004", name: "Midwest Example Tourism", stageId: "3510901469", kind: "Sponsor",
    description: "Sponsor stage: Prospect (researched, not contacted). Regional budget that fits the audience.",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "1005", name: "Demo Strings", stageId: "3510901470", kind: "Sponsor",
    description: "Sponsor stage: Talking. Sent options Dec 1, waiting on budget.",
    lastContacted: ago(21), lastActivity: ago(21), closeDate: null,
    contacts: [{ id: "c5", firstName: "Sam", lastName: "Example", email: "sam@example.com", role: "Sponsor contact" }],
    companies: [], timeline: [],
  },
  {
    id: "1006", name: "Fictional Band — Artist Session", stageId: "4887497415", kind: "Artist",
    description: "Said to revisit when the new record is out.",
    lastContacted: ago(120), lastActivity: ago(120), closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "1007", name: "Test Pattern — Artist Session", stageId: "3510901473", kind: "Artist",
    description: "Studio session confirmed.", lastContacted: ago(6), lastActivity: ago(6), closeDate: ahead(4),
    contacts: [{ id: "c7", firstName: "Alex", lastName: "Sample", email: "alex@example.org", role: "Artist" }],
    companies: [], timeline: [],
  },
  {
    id: "1008", name: "Old Example — Artist Session", stageId: "3512349427", kind: "Artist",
    description: "Session done in October.", lastContacted: ago(70), lastActivity: ago(70), closeDate: ago(70),
    contacts: [], companies: [], timeline: [],
  },  {
    id: "1009", name: "Example Folk Conference 2027 — Media pass", stageId: "3510901470", kind: "Event",
    description: "Asked for a media pass in November. They said applications open in January.", lastContacted: ago(30), lastActivity: ago(30), closeDate: null,
    contacts: [{ id: "c9", firstName: "Lee", lastName: "Example", email: "press@example.org", role: "media" }], companies: [], timeline: [],
  },
  {
    id: "1010", name: "Sample Summer Fest 2027 — Media credentials", stageId: "3510901473", kind: "Event",
    description: "Credentials approved.", lastContacted: ago(5), lastActivity: ago(5), closeDate: null,
    contacts: [], companies: [], timeline: [],
  },
];

// Research suggestions waiting for a pick. Fictional too.
const SUGGESTED = "demo-suggested";
store.push(
  {
    id: "2001", name: "The Sample Lanterns", stageId: SUGGESTED, kind: "Artist", created: ago(1),
    description: "Suggestion: Nearby artist\nWhy: Four piece folk band on a club run through the Midwest, with a free night after Rockford.\nPlaying: Example Hall in Rockford IL on Feb 12 (40 miles)\nSound: harmony heavy indie folk\nContact: Jo Example, booking@example.com\nHook: Your live take of the new single is great.\nLinks: https://example.com/lanterns https://www.instagram.com/example https://open.spotify.com/artist/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2002", name: "Demo Delta", stageId: SUGGESTED, kind: "Artist", created: ago(1),
    description: "Suggestion: Nearby artist\nWhy: Blues duo playing two Illinois dates on the same weekend.\nPlaying: Placeholder Tavern in Dubuque IA on Feb 20 (45 miles)\nSound: raw delta blues\nLinks: https://example.org/delta",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2003", name: "Example Audio Works", stageId: SUGGESTED, kind: "Sponsor", created: ago(2),
    description: "Suggestion: Prospect\nWhy: Makes affordable interfaces for home studios and sponsors small creator series.\nContact: Partnerships team, partners@example.net\nLinks: https://example.net",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2004", name: "Sample Coffee Roasters", stageId: SUGGESTED, kind: "Sponsor", created: ago(2),
    description: "Suggestion: Prospect\nWhy: Midwest roaster with a music themed blend and a history of backing local shows.\nLinks: https://example.com/coffee",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2005", name: "Placeholder Parade", stageId: SUGGESTED, kind: "Artist", created: ago(3),
    description: "Suggestion: Prospect\nWhy: Rising alt country songwriter with a new record in March, not touring here yet.\nSound: alt country\nContact: Riley Test, riley@example.org",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2006", name: "June Example", stageId: SUGGESTED, kind: "Artist", created: ago(1),
    description: "Suggestion: Inbox\nSource: Form\nReceived: " + new Date(Date.now() - 1 * 864e5).toISOString().slice(0, 10) + "\nWhere: Madison WI\nMessage: Singer songwriter asking about a studio session while she's touring the Midwest next spring.\nSound: folk pop\nContact: June Example, june@example.com\nLinks: https://www.instagram.com/example https://open.spotify.com/artist/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2007", name: "The Sample Static", stageId: SUGGESTED, kind: "Artist", created: ago(2),
    description: "Suggestion: Inbox\nSource: Email\nReceived: " + new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10) + "\nWhere: Chicago IL\nMessage: Four piece rock band sent their new single and asked how to get on a CDF session.\nSound: garage rock\nContact: Alex Sample, band@example.org\nLinks: https://www.instagram.com/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2008", name: "Big Example Band", stageId: SUGGESTED, kind: "Artist", created: ago(9),
    description: "Suggestion: Pitched\nLast emailed: " + new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10) + "\nReplied: " + new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10) + "\nWhy: Touring Americana act with a growing following.\nContact: Pat Manager, mgmt@example.net\nLinks: https://www.instagram.com/example https://open.spotify.com/artist/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2009", name: "Example Heights", stageId: SUGGESTED, kind: "Artist", created: ago(12),
    description: "Suggestion: Pitched\nLast emailed: " + new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10) + "\nReplied: no\nWhy: Indie rock band with a fall tour through the Midwest.\nContact: Sam Booker, booking@example.com",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2010", name: "Placeholder Pines Trio", stageId: SUGGESTED, kind: "Artist", created: ago(4),
    description: "Suggestion: Inbox\nSource: Email\nReceived: " + new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10) + "\nWhere: Rockford IL\nMessage: Bluegrass trio with a new EP, asking for a session date in February.\nSound: bluegrass\nContact: Casey Sample, pines@example.com\nLinks: https://www.instagram.com/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2011", name: "Demo Daylight", stageId: SUGGESTED, kind: "Artist", created: ago(5),
    description: "Suggestion: Inbox\nSource: Form\nReceived: " + new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10) + "\nWhere: Iowa City IA\nMessage: Indie pop duo who saw a CDF session online and want to book one this spring.\nSound: indie pop\nContact: Morgan Test, hello@example.net\nLinks: https://www.instagram.com/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2012", name: "The Example Orchard", stageId: SUGGESTED, kind: "Artist", created: ago(6),
    description: "Suggestion: Inbox\nSource: Form\nReceived: " + new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10) + "\nWhere: Milwaukee WI\nMessage: Six piece Americana band touring Illinois in April, asking about an interview too.\nSound: Americana\nContact: Taylor Example, orchard@example.org\nLinks: https://www.instagram.com/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
  {
    id: "2013", name: "Sample Kid", stageId: SUGGESTED, kind: "Artist", created: ago(8),
    description: "Suggestion: Inbox\nSource: Email\nReceived: " + new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10) + "\nWhere: Dubuque IA\nMessage: Solo songwriter sent a demo and asked if CDF films acoustic sets.\nSound: acoustic folk\nContact: Sample Kid, kid@example.com\nLinks: https://www.instagram.com/example",
    lastContacted: null, lastActivity: null, closeDate: null, contacts: [], companies: [], timeline: [],
  },
);

const askList = [
  {
    id: "a2", properties: { hs_task_subject: "CRM ask: Who is playing Example Hall in March?", hs_task_status: "COMPLETED", hs_createdate: ago(2),
      hs_task_body: "Who is playing Example Hall in March with a free night nearby?\n\nAnswer: Two touring acts have open nights near Shannon.\nLeads: 2001, 2002" },
  },
  {
    id: "a3", properties: { hs_task_subject: "CRM ask: The Example Ramblers: Is this the right email?", hs_task_status: "COMPLETED", hs_createdate: ago(1),
      hs_task_body: "Is this the right email for booking?\n\nAbout deal: 1001 (The Example Ramblers)\nTo: dana@example.com\nDraft subject: Session\nDraft:\nHi Dana\n\nAnswer: Yes. Their site lists Dana as the booking contact at that address. I made the draft a little shorter.\nNew subject: A studio day off near northern Illinois?\nNew draft:\nHi Dana,\n\nIf The Example Ramblers has a day off near northern Illinois, we'd love to film a live session at our studio in Shannon.\n\nWould a date on this run work?\n\nJason" },
  },
];

const tasks = [{ id: "t1", subject: "Check back on the session date", due: ago(1), dealIds: ["1006"], done: false }];

function parse(text) {
  const m = /^\s*Sponsor stage:\s*([^.(]+?)\s*(\([^)]*\))?\s*\./i.exec(text || "");
  return m ? m[1].trim() : null;
}
function plain(r) {
  return {
    id: r.id, name: r.name, stageId: r.stageId, kind: r.kind, description: r.description,
    sponsorStage: r.kind === "Sponsor" ? parse(r.description) : null,
    lastContacted: r.lastContacted, lastActivity: r.lastActivity, closeDate: r.closeDate, created: r.created || null,
  };
}
function find(id) {
  const r = store.find((d) => d.id === String(id));
  if (!r) throw Object.assign(new Error("No such deal"), { status: 404 });
  return r;
}

module.exports = {
  SUGGESTED,
  asks: () => askList.slice().reverse(),
  addAsk(subject, text) {
    askList.push({ id: "a" + Date.now(), properties: { hs_task_subject: subject, hs_task_body: text, hs_task_status: "NOT_STARTED", hs_createdate: new Date().toISOString() } });
  },
  attachContact(id, email, name) {
    const r = find(id);
    const [firstName, ...last] = String(name || "").split(/\s+/).filter(Boolean);
    const c = { id: "c" + Date.now(), firstName: firstName || "", lastName: last.join(" "), email, role: "" };
    r.contacts.push(c);
    return c.id;
  },
  deals: () => store.map(plain),
  openTasks: () => tasks.filter((t) => !t.done),
  detail(id) {
    const r = store.find((d) => d.id === String(id));
    if (!r) return null;
    const t = tasks.filter((x) => x.dealIds.includes(r.id)).map((x) => ({ id: x.id, type: "task", at: x.due, title: x.subject, body: "", done: x.done }));
    return {
      deal: plain(r),
      contacts: r.contacts,
      companies: r.companies,
      timeline: [...r.timeline, ...t].sort((a, b) => (a.at < b.at ? 1 : -1)),
    };
  },
  addNote(id, text) {
    const r = find(id);
    r.timeline.push({ id: "n" + Date.now(), type: "note", at: new Date().toISOString(), title: "Note", body: text });
    r.lastActivity = new Date().toISOString();
  },
  addTask(id, subject, due) {
    find(id);
    tasks.push({ id: "t" + Date.now(), subject, due: due.toISOString(), dealIds: [String(id)], done: false });
  },
  completeTask(taskId) {
    const t = tasks.find((x) => x.id === taskId);
    if (t) t.done = true;
  },
  logEmail(id, subject, text) {
    const r = find(id);
    const now = new Date().toISOString();
    r.timeline.push({ id: "e" + Date.now(), type: "email", at: now, title: "Sent: " + subject, body: text });
    r.lastContacted = now;
    r.lastActivity = now;
  },
  updateDeal(id, props) {
    const r = find(id);
    if (props.dealstage) r.stageId = props.dealstage;
    if (props.description !== undefined) r.description = props.description;
  },
};
