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
    lastContacted: r.lastContacted, lastActivity: r.lastActivity, closeDate: r.closeDate,
  };
}
function find(id) {
  const r = store.find((d) => d.id === String(id));
  if (!r) throw Object.assign(new Error("No such deal"), { status: 404 });
  return r;
}

module.exports = {
  deals: () => store.map(plain),
  dueTasks: (until) => tasks.filter((t) => !t.done && new Date(t.due) <= until),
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
