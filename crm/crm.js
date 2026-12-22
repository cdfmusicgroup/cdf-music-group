// CDF CRM. Two screens: who to contact today, and one person with a ready draft.
// Plain JavaScript, no build step. Talks only to /api/crm; HubSpot stays the database.
(function () {
  "use strict";

  var app = document.getElementById("app");
  var toastEl = document.getElementById("toast");
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  var demo = false;
  var reasons = {}; // deal id -> today's reason, so the deal page opens the right draft

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function shortName(n) { return String(n).split(/\s+[—–-]\s+/)[0]; }
  function api(op, opts) {
    opts = opts || {};
    var init = { credentials: "same-origin", headers: {} };
    if (opts.body) {
      init.method = "POST";
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    return fetch("/api/crm?op=" + op + (opts.query || ""), init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && op !== "login") { signIn(); throw new Error("signed out"); }
        if (!r.ok) throw new Error(data.error || "Something went wrong.");
        return data;
      });
    });
  }
  var t;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(t);
    t = setTimeout(function () { toastEl.classList.remove("show"); }, 2400);
  }
  function failed(e) {
    if (e && e.message === "signed out") return;
    app.innerHTML = '<p class="empty">' + esc(e && e.message) + '</p><button class="btn" id="retry">Try again</button>';
    document.getElementById("retry").onclick = route;
  }
  function sampleNote() { return demo ? '<p class="note">Sample data. Your HubSpot deals show once the token is added.</p>' : ""; }

  // Sign in
  function signIn(notReady) {
    app.innerHTML = '<div class="signin"><h1>CDF CRM</h1>' +
      (notReady
        ? '<p class="sub">Sign in isn\'t set up yet. Add CRM_PASSCODE and CRM_SECRET in Vercel, then redeploy.</p>'
        : '<form id="f"><label for="code">Passcode</label><input id="code" type="password" autocomplete="current-password" required>' +
          '<button class="btn" type="submit">Sign in</button><p class="err" id="err" hidden></p></form>') +
      "</div>";
    var f = document.getElementById("f");
    if (!f) return;
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var b = f.querySelector("button");
      b.disabled = true;
      api("login", { body: { code: document.getElementById("code").value } })
        .then(function () { location.hash = ""; route(); })
        .catch(function (e) { b.disabled = false; var el = document.getElementById("err"); el.hidden = false; el.textContent = e.message; });
    };
  }

  // Today
  function today() {
    app.innerHTML = '<h1>Today</h1><p class="sub">Loading…</p>';
    api("today").then(function (data) {
      var items = data.items || [];
      reasons = {};
      items.forEach(function (it) { reasons[it.deal.id] = it; });
      var count = items.length === 1 ? "1 person to contact" : items.length + " people to contact";
      app.innerHTML = '<h1>Today</h1>' +
        (items.length
          ? '<p class="sub">' + count + "</p>" + sampleNote() + '<ul class="list">' + items.map(function (it) {
              return '<li><a href="#' + encodeURIComponent(it.deal.id) + '"><span class="name">' + esc(shortName(it.deal.name)) +
                '</span><span class="why">' + esc(it.reason) + (it.deal.kind === "Sponsor" ? " · Sponsor" : "") + "</span></a></li>";
            }).join("") + "</ul>"
          : '<p class="sub">Nobody to contact today.</p>' + sampleNote());
    }).catch(failed);
  }

  // One person
  var DRAFT_FOR = { followup: "nudge", quiet: "nudge", renewal: "renewal", pitch: "pitch", show: "agenda" };
  function gmail(to, subject, body) {
    var q = encodeURIComponent;
    return IOS
      ? "googlegmail:///co?to=" + q(to) + "&subject=" + q(subject) + "&body=" + q(body)
      : "https://mail.google.com/mail/?view=cm&fs=1&to=" + q(to) + "&su=" + q(subject) + "&body=" + q(body);
  }

  function person(id) {
    app.innerHTML = '<a class="back" href="#">‹ Today</a><p class="sub">Loading…</p>';
    api("deal", { query: "&id=" + encodeURIComponent(id) }).then(function (d) {
      var deal = d.deal;
      var item = reasons[deal.id];
      var c = d.contacts.filter(function (x) { return x.email; })[0];
      var drafts = d.drafts || [];
      var want = item && DRAFT_FOR[item.why];
      var i = Math.max(0, drafts.findIndex(function (x) { return x.key === want; }));
      var who = c ? esc([c.firstName, c.lastName].filter(Boolean).join(" ") || c.email) + " · " + esc(c.email) : "";

      app.innerHTML = '<a class="back" href="#">‹ Today</a>' +
        "<h1>" + esc(shortName(deal.name)) + "</h1>" +
        '<p class="meta">' + esc(item ? item.reason : d.stageName) + "</p>" +
        (who ? '<p class="meta">' + who + "</p>" : "") +
        (c ? "" : '<label for="to">Email</label><input id="to" type="email" placeholder="No email in HubSpot yet">') +
        '<label for="subject">Subject</label><input id="subject">' +
        '<label for="body">Message</label><textarea id="body"></textarea>' +
        '<a class="btn" id="go" href="#">Open in Gmail</a>' +
        (drafts.length > 1 ? '<button class="link" id="other" type="button">Use a different draft</button>' : "") +
        '<button class="link" id="later" type="button">Remind me next week</button>';

      var subject = document.getElementById("subject"), body = document.getElementById("body"), go = document.getElementById("go");
      var toEl = document.getElementById("to");
      var opened = false;
      function to() { return c ? c.email : (toEl.value || "").trim(); }
      function fill() { subject.value = drafts[i] ? drafts[i].subject : ""; body.value = drafts[i] ? drafts[i].body : ""; sync(); }
      function sync() {
        if (opened) return;
        go.href = gmail(to(), subject.value, body.value);
        if (!IOS) go.target = "_blank";
      }
      [subject, body, toEl].forEach(function (el) { if (el) el.addEventListener("input", sync); });
      fill();

      go.onclick = function (ev) {
        if (!opened) {
          if (!to()) { ev.preventDefault(); toast("Add an email first"); return; }
          // Gmail opens; the button turns into the next step.
          opened = true;
          setTimeout(function () { go.textContent = "I sent it"; go.removeAttribute("href"); go.removeAttribute("target"); }, 300);
          return;
        }
        ev.preventDefault();
        go.style.pointerEvents = "none";
        api("sent", { body: { dealId: deal.id, to: to(), subject: subject.value, body: body.value } })
          .then(function () { toast("Logged. Follow up set for next week."); location.hash = ""; })
          .catch(function (e) { go.style.pointerEvents = ""; if (e.message !== "signed out") toast(e.message); });
      };
      var other = document.getElementById("other");
      if (other) other.onclick = function () { i = (i + 1) % drafts.length; opened = false; go.textContent = "Open in Gmail"; fill(); };
      document.getElementById("later").onclick = function () {
        this.disabled = true;
        api("followup", { body: { dealId: deal.id, days: 7 } })
          .then(function () { toast("Reminder set for next week"); location.hash = ""; })
          .catch(function (e) { if (e.message !== "signed out") toast(e.message); });
      };
      window.scrollTo(0, 0);
    }).catch(failed);
  }

  function route() {
    var id = decodeURIComponent(location.hash.replace(/^#/, ""));
    return id ? person(id) : today();
  }

  window.addEventListener("hashchange", route);
  api("me").then(function (me) {
    demo = me.demo;
    if (!me.configured) return signIn(true);
    if (!me.signedIn) return signIn(false);
    route();
  }).catch(failed);
})();
