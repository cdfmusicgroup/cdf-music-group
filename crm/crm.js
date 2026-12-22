// CDF CRM front end. Plain JavaScript, no build step. Talks only to /api/crm.
(function () {
  "use strict";

  var app = document.getElementById("app");
  var top = document.getElementById("top");
  var toastEl = document.getElementById("toast");
  var state = { demo: false, showClosed: { artists: false, sponsors: false } };
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function api(op, opts) {
    opts = opts || {};
    var url = "/api/crm?op=" + encodeURIComponent(op) + (opts.query || "");
    var init = { credentials: "same-origin", headers: {} };
    if (opts.body) {
      init.method = "POST";
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    return fetch(url, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && op !== "login") { showSignIn(); throw new Error("signed out"); }
        if (!r.ok) throw new Error(data.error || "Something went wrong.");
        return data;
      });
    });
  }
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }
  function fmtDate(iso, withYear) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var o = { month: "short", day: "numeric", timeZone: "America/Chicago" };
    if (withYear) o.year = "numeric";
    return d.toLocaleDateString("en-US", o);
  }
  function touched(iso) {
    if (!iso) return "No touch logged";
    var days = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
    if (days <= 0) return "Touched today";
    if (days === 1) return "Touched yesterday";
    return "Touched " + days + " days ago";
  }
  function kindTag(kind) {
    return '<span class="kind ' + (kind === "Sponsor" ? "sponsor" : "") + '">' + esc(kind) + "</span>";
  }
  function row(deal, line, strong) {
    return (
      '<li><a class="row" href="#/deal/' + encodeURIComponent(deal.id) + '">' +
      '<span class="who"><span class="name">' + esc(deal.name) + '</span><span class="why' + (strong ? " due" : "") + '">' + esc(line) + "</span></span>" +
      kindTag(deal.kind) + "</a></li>"
    );
  }
  function setTab(name) {
    top.hidden = false;
    Array.prototype.forEach.call(document.querySelectorAll(".tabs a"), function (a) {
      if (a.getAttribute("data-tab") === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  function loading() {
    app.innerHTML = '<p class="eyebrow">Loading</p><div style="margin-top:24px">' + '<div class="skeleton"></div>'.repeat(5) + "</div>";
  }
  function failed(e) {
    if (e && e.message === "signed out") return;
    app.innerHTML = '<div class="empty"><strong>Couldn\'t load</strong>' + esc(e && e.message) + '</div><button class="btn" id="retry">Try again</button>';
    document.getElementById("retry").onclick = route;
  }
  function demoBadge() {
    return state.demo ? '<p class="demo">Sample data · real HubSpot deals show once the token is set</p>' : "";
  }

  // ---------- sign in ----------
  function showSignIn(notConfigured) {
    top.hidden = true;
    app.innerHTML =
      '<div class="signin"><span class="mark">CDF</span><div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      (notConfigured
        ? '<p class="lede">Sign in isn\'t set up yet. Add CRM_PASSCODE and CRM_SECRET in Vercel\'s environment settings, then redeploy.</p>'
        : '<form id="signin"><label for="code">Passcode</label><input id="code" type="password" autocomplete="current-password" required>' +
          '<div class="actions"><button class="btn primary" type="submit">Sign in</button></div><p class="err" id="err" hidden></p></form>') +
      "</div>";
    var f = document.getElementById("signin");
    if (!f) return;
    document.getElementById("code").focus();
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var btn = f.querySelector("button");
      btn.disabled = true;
      api("login", { body: { code: document.getElementById("code").value } })
        .then(function () { location.hash = "#/"; route(); })
        .catch(function (e) {
          btn.disabled = false;
          var err = document.getElementById("err");
          err.hidden = false;
          err.textContent = e.message;
        });
    };
  }

  // ---------- today ----------
  var GROUPS = [
    { key: "due", title: "Due now", whys: ["followup", "show"] },
    { key: "renewal", title: "Renewals", whys: ["renewal"] },
    { key: "quiet", title: "Gone quiet", whys: ["quiet"] },
    { key: "pitch", title: "Ready to pitch", whys: ["pitch"] },
  ];
  function today() {
    setTab("today");
    loading();
    api("today").then(function (data) {
      var items = data.items || [];
      var date = new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "America/Chicago" });
      var html = '<p class="eyebrow">' + esc(date) + "</p>";
      if (!items.length) {
        html += '<div class="empty"><strong>All caught up</strong>No follow ups due, and nothing has gone quiet.</div>';
      } else {
        html += '<h1 class="hero"><span class="n">' + items.length + "</span> to contact</h1>";
        html += '<p class="lede">Follow ups first, then renewals, then anyone quiet for two weeks or more.</p>' + demoBadge();
        GROUPS.forEach(function (g) {
          var list = items.filter(function (it) { return g.whys.indexOf(it.why) >= 0; });
          if (!list.length) return;
          html += '<section class="group"><h2><span>' + esc(g.title) + "</span><span>" + list.length + '</span></h2><ul class="rows">' +
            list.map(function (it) { return row(it.deal, it.reason, g.key === "due"); }).join("") + "</ul></section>";
        });
      }
      app.innerHTML = html;
    }).catch(failed);
  }

  // ---------- artists and sponsors ----------
  function board(kind) {
    var tab = kind === "Sponsor" ? "sponsors" : "artists";
    setTab(tab);
    loading();
    api("deals").then(function (data) {
      var all = (data.deals || []).filter(function (d) { return d.kind === kind; });
      var showClosed = state.showClosed[tab];
      var shown = all.filter(function (d) { return showClosed || d.open; });
      var order = kind === "Sponsor" ? data.sponsorStages : data.artistStages;
      var names = [];
      shown.forEach(function (d) { if (names.indexOf(d.stageName) < 0) names.push(d.stageName); });
      names.sort(function (a, b) {
        var ia = order.indexOf(a), ib = order.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      var html = '<p class="eyebrow">' + all.length + " " + (kind === "Sponsor" ? "sponsor" : "artist") + " deals</p>" +
        '<h1 class="hero">' + (kind === "Sponsor" ? "Sponsors" : "Artists") + "</h1>" + demoBadge() +
        '<button class="toggle" id="toggle">' + (showClosed ? "Hide finished and lost" : "Show finished and lost") + "</button>";
      if (!names.length) html += '<div class="empty"><strong>Nothing open</strong>Add a deal in HubSpot and it shows here.</div>';
      names.forEach(function (n) {
        var list = shown.filter(function (d) { return d.stageName === n; });
        html += '<section class="group"><h2><span>' + esc(n) + "</span><span>" + list.length + '</span></h2><ul class="rows">' +
          list.map(function (d) { return row(d, touched(d.lastContacted || d.lastActivity)); }).join("") + "</ul></section>";
      });
      app.innerHTML = html;
      document.getElementById("toggle").onclick = function () {
        state.showClosed[tab] = !showClosed;
        board(kind);
      };
    }).catch(failed);
  }

  // ---------- one deal ----------
  function gmailLink(to, subject, body) {
    var q = encodeURIComponent;
    return IOS
      ? "googlegmail:///co?to=" + q(to) + "&subject=" + q(subject) + "&body=" + q(body)
      : "https://mail.google.com/mail/?view=cm&fs=1&to=" + q(to) + "&su=" + q(subject) + "&body=" + q(body);
  }

  function dealPage(id) {
    top.hidden = false;
    loading();
    api("deal", { query: "&id=" + encodeURIComponent(id) }).then(function (d) { renderDeal(d); }).catch(failed);
  }

  function renderDeal(d) {
    var deal = d.deal;
    var sponsor = deal.kind === "Sponsor";
    setTab(sponsor ? "sponsors" : "artists");
    var emails = d.contacts.map(function (c) { return c.email; }).filter(Boolean);
    var openTasks = d.timeline.filter(function (t) { return t.type === "task" && !t.done; });
    var drafts = d.drafts || [];

    var html =
      '<a class="back" href="#/">← Today</a>' +
      '<p class="eyebrow">' + esc(deal.kind) + " · " + esc(d.stageName) + "</p>" +
      '<h1 class="deal-name">' + esc(deal.name) + "</h1>" + demoBadge() +
      (deal.description ? '<p class="desc">' + esc(deal.description) + "</p>" : "") +
      '<div class="people">' +
      (d.contacts.length
        ? d.contacts.map(function (c) {
            var nm = [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email;
            return '<div class="person"><b>' + esc(nm) + "</b>" + (c.role ? " <span>· " + esc(c.role) + "</span>" : "") +
              (c.email ? '<br><span>' + esc(c.email) + "</span>" : "") + "</div>";
          }).join("")
        : '<div class="person"><span>No contact on this deal yet. Add one in HubSpot to fill the To line.</span></div>') +
      d.companies.map(function (c) { return '<div class="person"><span>' + esc(c.name) + (c.category ? " · " + esc(c.category) : "") + "</span></div>"; }).join("") +
      (d.hubspotUrl ? '<div class="person"><a href="' + esc(d.hubspotUrl) + '" target="_blank" rel="noreferrer">Open in HubSpot</a></div>' : "") +
      "</div>" +

      '<section class="block"><h2>Write</h2>' +
      '<div class="chips" role="group" aria-label="Start from">' +
      drafts.map(function (t, i) { return '<button class="chip" type="button" data-i="' + i + '" aria-pressed="' + (i === 0) + '">' + esc(t.label) + "</button>"; }).join("") +
      "</div>" +
      '<label for="to">To</label><input id="to" type="email" list="known" value="' + esc(emails[0] || "") + '">' +
      '<datalist id="known">' + emails.map(function (e) { return '<option value="' + esc(e) + '">'; }).join("") + "</datalist>" +
      '<label for="subject">Subject</label><input id="subject">' +
      '<label for="body">Message</label><textarea id="body"></textarea>' +
      '<div class="actions"><a class="btn primary" id="gmail" href="#" rel="noreferrer">Open in Gmail</a>' +
      '<button class="btn quiet" type="button" id="copy">Copy</button>' +
      '<button class="btn" type="button" id="sent">Mark sent</button></div>' +
      '<p class="hint">Gmail opens with this draft and you press Send there. Then Mark sent logs it in HubSpot and sets a follow up for a week out.</p>' +
      "</section>" +

      '<section class="block"><h2>Next step</h2>' +
      openTasks.map(function (t) {
        return '<div class="task"><span class="t">' + esc(t.title) + "<small>Due " + esc(fmtDate(t.at)) + '</small></span><button class="btn quiet" type="button" data-task="' + esc(t.id) + '">Done</button></div>';
      }).join("") +
      '<label for="days">Follow up</label><div class="inline"><select id="days">' +
      '<option value="3">In 3 days</option><option value="7" selected>In a week</option><option value="14">In two weeks</option><option value="30">In a month</option>' +
      '</select><button class="btn" type="button" id="follow">Set</button></div>' +
      '<label for="stage">Stage</label><div class="inline"><select id="stage">' +
      (sponsor
        ? d.sponsorStages.map(function (s) { return '<option' + (s === d.stageName ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("")
        : d.artistStages.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === deal.stageId ? " selected" : "") + ">" + esc(s.label) + "</option>"; }).join("")) +
      '</select><button class="btn" type="button" id="move">Move</button></div>' +
      "</section>" +

      '<section class="block"><h2>Note</h2><textarea class="short" id="note" placeholder="What happened, what\'s next"></textarea>' +
      '<div class="actions"><button class="btn" type="button" id="save">Save note</button></div></section>' +

      '<section class="block"><h2>History</h2>' +
      (d.timeline.length
        ? '<ul class="history">' + d.timeline.map(function (t) {
            return '<li><div class="when">' + esc(fmtDate(t.at, true)) + " · " + esc(t.type) + (t.type === "task" ? (t.done ? " · done" : " · open") : "") + "</div>" +
              '<div class="what">' + esc(t.title) + "</div>" + (t.body ? '<div class="body">' + esc(t.body) + "</div>" : "") + "</li>";
          }).join("") + "</ul>"
        : '<p class="hint">Nothing logged yet.</p>') +
      "</section>";

    app.innerHTML = html;
    window.scrollTo(0, 0);

    var to = document.getElementById("to"), subject = document.getElementById("subject"), body = document.getElementById("body");
    var gmail = document.getElementById("gmail");
    function pick(i) {
      var t = drafts[i];
      if (!t) return;
      subject.value = t.subject;
      body.value = t.body;
      Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-i") === String(i))); });
      syncLink();
    }
    function syncLink() {
      gmail.href = gmailLink(to.value.trim(), subject.value, body.value);
      if (!IOS) gmail.target = "_blank";
    }
    [to, subject, body].forEach(function (el) { el.addEventListener("input", syncLink); });
    Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (c) {
      c.onclick = function () { pick(Number(c.getAttribute("data-i"))); };
    });
    pick(0);

    document.getElementById("copy").onclick = function () {
      (navigator.clipboard ? navigator.clipboard.writeText(body.value) : Promise.reject())
        .then(function () { toast("Copied"); })
        .catch(function () { body.select(); toast("Select and copy the text"); });
    };
    function act(op, payload, done, btn) {
      if (btn) btn.disabled = true;
      payload.dealId = deal.id;
      return api(op, { body: payload })
        .then(function (fresh) { renderDeal(Object.assign(fresh, { artistStages: d.artistStages, sponsorStages: d.sponsorStages })); toast(done); })
        .catch(function (e) { if (btn) btn.disabled = false; if (e.message !== "signed out") toast(e.message); });
    }
    document.getElementById("sent").onclick = function () {
      if (!to.value.trim()) return toast("Add who it went to first");
      act("sent", { to: to.value.trim(), subject: subject.value, body: body.value }, "Logged in HubSpot. Follow up set for a week out.", this);
    };
    document.getElementById("follow").onclick = function () {
      act("followup", { days: Number(document.getElementById("days").value) }, "Follow up set", this);
    };
    document.getElementById("move").onclick = function () {
      act("stage", { stage: document.getElementById("stage").value }, "Stage updated", this);
    };
    document.getElementById("save").onclick = function () {
      var t = document.getElementById("note").value.trim();
      if (!t) return toast("Write a note first");
      act("note", { text: t }, "Note saved", this);
    };
    Array.prototype.forEach.call(document.querySelectorAll("[data-task]"), function (b) {
      b.onclick = function () { act("done", { taskId: b.getAttribute("data-task") }, "Marked done", b); };
    });
  }

  // ---------- routing ----------
  function route() {
    var h = location.hash.replace(/^#/, "") || "/";
    var m = /^\/deal\/(.+)$/.exec(h);
    if (m) return dealPage(decodeURIComponent(m[1]));
    if (h === "/artists") return board("Artist");
    if (h === "/sponsors") return board("Sponsor");
    return today();
  }

  window.addEventListener("hashchange", route);
  api("me").then(function (me) {
    state.demo = me.demo;
    if (!me.configured) return showSignIn(true);
    if (!me.signedIn) return showSignIn(false);
    route();
  }).catch(function (e) { failed(e); });
})();
