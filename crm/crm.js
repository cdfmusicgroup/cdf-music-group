// CDF CRM. Three lists (current deals, new prospects, artists near you) and one
// screen per person with a ready draft. Plain JavaScript, no build step.
// Talks only to /api/crm; HubSpot stays the database. Nothing here sends email.
(function () {
  "use strict";

  var app = document.getElementById("app");
  var toastEl = document.getElementById("toast");
  var IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  var demo = false;
  var gm = { configured: false, connected: null }; // Gmail sending on this device
  var sig = null; // Jason's email signature, from the server
  // Whether Open in Gmail adds the signature to the text (Gmail may add its own).
  // Off by default: Gmail adds his own signature to the draft, exactly as he set it up.
  function sigInGmail() { try { return localStorage.getItem("cdf-crm-sig-text") === "on"; } catch (e) { return false; } }
  function setSigInGmail(on) { try { localStorage.setItem("cdf-crm-sig-text", on ? "on" : "off"); } catch (e) {} }
  function sigCard() {
    if (!sig) return "";
    return '<div class="sig" aria-label="Signature"><b>' + esc(sig.name) + "</b><span>" + esc(sig.title) + "</span><span>" + esc(sig.company) + "</span>" +
      '<span class="gap">' + esc(sig.email) + "</span><span>" + esc(sig.site.label) + '</span><span class="gap">' +
      sig.social.map(function (x) { return esc(x.label); }).join(" · ") + "</span></div>";
  }
  var tab = "deals"; // the list you were last on
  var reasons = {}; // deal id -> today's reason, so the deal page opens the right draft
  var counts = { deals: null, prospects: null, nearby: null };
  var justDone = null; // { tab, id, row } handled a moment ago, slides out of its list

  var TABS = [
    { key: "deals", label: "Deals", title: "Current deals" },
    { key: "prospects", label: "Prospects", title: "New prospects" },
    { key: "nearby", label: "Nearby", title: "Artists near you" },
    { key: "ask", label: "Ask", title: "Ask Claude" },
  ];

  // How many people were handled today, kept on this phone only, for the level meter.
  function dayKey() { return "cdf-crm-done-" + new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); }
  function doneToday() { try { return Number(localStorage.getItem(dayKey())) || 0; } catch (e) { return 0; } }
  function addDone() { try { localStorage.setItem(dayKey(), String(doneToday() + 1)); } catch (e) {} }
  function show(html) {
    app.innerHTML = html;
    app.classList.remove("enter");
    void app.offsetWidth;
    app.classList.add("enter");
  }
  function meter(done, left) {
    var pct = done + left ? Math.round((done / (done + left)) * 100) : 100;
    return '<div class="meter' + (left === 0 ? " peak" : "") + '" data-pct="' + pct + '" role="img" aria-label="' + done + " done, " + left + ' to go"><span><i></i></span><span><i></i></span><span><i></i></span><span><i></i></span></div>';
  }
  var lastPct = 0;
  function fillMeter() {
    var tag = app.querySelector("[data-pct]");
    if (!tag) return;
    var pct = Number(tag.getAttribute("data-pct"));
    var bars = app.querySelectorAll(".meter i");
    Array.prototype.forEach.call(bars, function (b) { b.style.width = lastPct + "%"; });
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      Array.prototype.forEach.call(bars, function (b) { b.style.width = pct + "%"; });
    }); });
    lastPct = pct;
  }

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

  // The three lists
  function tabs() {
    return '<nav class="tabs" aria-label="Lists">' + TABS.map(function (x) {
      var n = counts[x.key];
      var fresh = (x.key === "prospects" || x.key === "nearby") && n > 0;
      return '<a href="#' + (x.key === "deals" ? "" : x.key) + '"' + (x.key === tab ? ' class="on" aria-current="page"' : "") + ">" +
        esc(x.label) + (n ? ' <b class="' + (fresh ? "new" : "") + '">' + n + "</b>" : "") + "</a>";
    }).join("") + "</nav>";
  }
  function title() { return TABS.filter(function (x) { return x.key === tab; })[0].title; }

  function dealRow(it) {
    return '<li data-id="' + esc(it.deal.id) + '"><a href="#' + encodeURIComponent(it.deal.id) + '"><span class="name">' + esc(shortName(it.deal.name)) +
      '</span><span class="why">' + esc(it.reason) + (it.deal.kind === "Sponsor" ? " · Sponsor" : "") + "</span></a></li>";
  }
  // Instagram and Spotify for an artist, so streams are one tap away. With no Spotify
  // link from the research, Spotify's own search for the name stands in.
  function quick(s, long) {
    if (s.kind === "Sponsor") return [];
    var links = s.links || [];
    var ig = links.filter(function (u) { return host(u) === "Instagram"; })[0];
    var sp = links.filter(function (u) { return host(u) === "Spotify"; })[0];
    var out = [];
    if (ig) out.push({ url: ig, label: "Instagram" });
    out.push(sp ? { url: sp, label: "Spotify" } : { url: "https://open.spotify.com/search/" + encodeURIComponent(shortName(s.name)), label: long ? "Search Spotify" : "Spotify", search: true });
    return out;
  }
  function chip(x) {
    return '<a class="' + (x.search ? "search" : "") + '" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.label) + (x.search ? " ⌕" : " ↗") + "</a>";
  }
  function suggestionRow(s) {
    var line = tab === "nearby"
      ? [s.playing, s.sound].filter(Boolean).join(" · ")
      : (s.kind === "Sponsor" ? "Sponsor" : "Artist") + (s.why ? " · " + s.why : "");
    var q = quick(s, false);
    return '<li data-id="' + esc(s.id) + '" class="' + (q.length ? "has-quick" : "") + '"><a href="#' + encodeURIComponent(s.id) + '"><span class="name">' + esc(shortName(s.name)) +
      '</span><span class="why clamp">' + esc(line) + "</span></a>" + (q.length ? '<p class="links quick">' + q.map(chip).join("") + "</p>" : "") + "</li>";
  }
  function clear(head, line) {
    return '<div class="clear"><b>' + esc(head) + '</b><span class="why">' + esc(line) + "</span>" + sampleNote() + "</div>";
  }
  function slideOut(gone, stillThere) {
    if (!gone || stillThere) return;
    var li = app.querySelector('li[data-id="' + CSS.escape(gone.id) + '"]');
    if (li) setTimeout(function () { li.classList.add("out"); setTimeout(function () { li.remove(); }, 360); }, 250);
  }

  // Ask Claude: research requests saved in HubSpot and answered by the research run.
  var STATUS = { queued: "Queued", working: "Researching", done: "Done" };
  function askRow(a) {
    return '<li class="ask" data-id="' + esc(a.id) + '"><p class="q">' + esc(a.ask) + '</p><p class="why"><span class="chip ' + esc(a.status) + '">' + STATUS[a.status] + "</span>" +
      (a.answer ? " " + esc(a.answer) : a.status === "queued" ? " Waiting for the next research run." : "") + "</p>" +
      (a.leads.length ? '<p class="leads">' + a.leads.map(function (l) { return '<a href="#' + encodeURIComponent(l.id) + '">' + esc(shortName(l.name)) + "</a>"; }).join("") + "</p>" : "") + "</li>";
  }
  // A question about one person, asked from their screen.
  function talkRow(a, n) {
    return '<li class="ask"><p class="q">' + esc(a.ask) + '</p><p class="why"><span class="chip ' + esc(a.status) + '">' + STATUS[a.status] + "</span>" +
      (a.answer ? " " + esc(a.answer) : a.status === "queued" ? " I'll answer here on the next run." : "") + "</p>" +
      (a.rewrite ? '<button class="ghost use" type="button" data-n="' + n + '">Use this draft</button>' : "") + "</li>";
  }
  function askTab() {
    if (app.getAttribute("data-tab") !== tab) {
      show(tabs() + "<h1>Ask Claude</h1>" +
        '<p class="sub">Ask for research. New leads land in Prospects and Nearby.</p>' +
        '<form id="askf"><label for="askq" class="sr">What should I research?</label>' +
        '<textarea id="askq" rows="3" maxlength="1500" placeholder="Find artists playing The Venue from March to July 2027 with open dates nearby"></textarea>' +
        '<button class="btn" type="submit">Ask</button></form><ul class="list asks" id="asks"><li class="why">Loading…</li></ul>');
      app.setAttribute("data-tab", tab);
      var f = document.getElementById("askf");
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var q = document.getElementById("askq"), b = f.querySelector("button");
        if (q.value.trim().length < 8) { toast("Say a bit more about what to research"); return; }
        b.disabled = true;
        api("ask", { body: { text: q.value } }).then(function (out) {
          b.disabled = false; q.value = "";
          toast("Queued. It's on the research list.");
          drawAsks(out.asks, true);
        }).catch(function (e) { b.disabled = false; if (e.message !== "signed out") toast(e.message); });
      };
    }
    api("asks").then(function (out) { drawAsks(out.asks); }).catch(failed);
  }
  function drawAsks(asks, fresh) {
    var ul = document.getElementById("asks");
    if (!ul) return;
    ul.innerHTML = asks.length ? asks.map(askRow).join("") : '<li class="why">Nothing asked yet.</li>';
    if (fresh && ul.firstChild && ul.firstChild.classList) ul.firstChild.classList.add("enter");
  }

  function list() {
    if (tab === "ask") return askTab();
    if (app.getAttribute("data-tab") !== tab) show(tabs() + "<h1>" + esc(title()) + '</h1><p class="sub">Loading…</p>');
    app.setAttribute("data-tab", tab);
    var sugg = api("suggestions").catch(function (e) { if (e.message === "signed out") throw e; return { ready: false, prospects: [], nearby: [], error: true }; });
    Promise.all([api("today"), sugg]).then(function (r) {
      var items = r[0].items || [], s = r[1];
      reasons = {};
      items.forEach(function (it) { reasons[it.deal.id] = it; });
      counts = { deals: items.length, prospects: s.prospects.length, nearby: s.nearby.length };
      var gone = justDone && justDone.tab === tab ? justDone : null;
      justDone = null;
      var html = tabs() + "<h1>" + esc(title()) + "</h1>";

      if (tab === "deals") {
        var rows = items.slice();
        var still = gone && reasons[gone.id];
        if (gone && !still && gone.row.deal) rows.unshift(gone.row);
        var left = items.length, done = doneToday();
        if (left) {
          html += '<p class="sub">' + (left === 1 ? "1 to go" : left + " to go") + (done ? " · " + done + " done" : "") + "</p>" + meter(done, left) + sampleNote() +
            '<ul class="list">' + rows.map(dealRow).join("") + "</ul>";
        } else {
          html += '<p class="sub">' + (done ? done + " done" : "&nbsp;") + "</p>" + meter(done, 0) +
            clear("All clear", done ? "That's everyone for today." : "Nobody to contact today.");
        }
        show(html);
        fillMeter();
        slideOut(gone, still);
        return;
      }

      var found = s[tab] || [];
      var ids = {};
      found.forEach(function (x) { ids[x.id] = true; });
      var shown = found.slice();
      if (gone && !ids[gone.id] && found.length) shown.unshift(gone.row);
      if (!s.ready) {
        html += '<p class="sub">&nbsp;</p>' + clear(s.error ? "Couldn't load research" : "Almost ready",
          s.error ? "Try again in a minute." : "Research shows up here once HubSpot has a Suggested stage.");
      } else if (!found.length) {
        html += '<p class="sub">&nbsp;</p>' + clear("All caught up", "New research shows up here.");
      } else {
        html += '<p class="sub">' + found.length + " new · pick what happens next</p>" + sampleNote() +
          '<ul class="list">' + shown.map(suggestionRow).join("") + "</ul>";
      }
      show(html);
      slideOut(gone, gone && ids[gone.id]);
    }).catch(failed);
  }

  // One person: a deal or a research suggestion, with a draft ready for Gmail
  var DRAFT_FOR = { followup: "nudge", quiet: "nudge", renewal: "renewal", pitch: "pitch", show: "agenda" };
  function gmail(to, subject, body) {
    var q = encodeURIComponent;
    return IOS
      ? "googlegmail:///co?to=" + q(to) + "&subject=" + q(subject) + "&body=" + q(body)
      : "https://mail.google.com/mail/?view=cm&fs=1&to=" + q(to) + "&su=" + q(subject) + "&body=" + q(body);
  }
  var SITES = { "instagram.com": "Instagram", "open.spotify.com": "Spotify", "spotify.com": "Spotify", "youtube.com": "YouTube", "youtu.be": "YouTube",
    "bandcamp.com": "Bandcamp", "tiktok.com": "TikTok", "facebook.com": "Facebook", "soundcloud.com": "SoundCloud", "linktr.ee": "Linktree" };
  function host(u) {
    try {
      var h = new URL(u).hostname.replace(/^(www|m)\./, "");
      return SITES[h] || (/\.bandcamp\.com$/.test(h) ? "Bandcamp" : h);
    } catch (e) { return u; }
  }
  function backLink() {
    var x = TABS.filter(function (x) { return x.key === tab; })[0];
    return '<a class="back" href="#' + (tab === "deals" ? "" : tab) + '">‹ ' + esc(x.label) + "</a>";
  }
  function goBack() { location.hash = tab === "deals" ? "" : tab; }

  function person(id) {
    app.setAttribute("data-tab", "");
    show(backLink() + '<p class="sub">Loading…</p>');
    api("deal", { query: "&id=" + encodeURIComponent(id) }).then(function (d) {
      var deal = d.deal, s = d.suggestion;
      var item = reasons[deal.id];
      var c = d.contacts.filter(function (x) { return x.email; })[0];
      var drafts = d.drafts || [];
      var want = item && DRAFT_FOR[item.why];
      var i = Math.max(0, drafts.findIndex(function (x) { return x.key === want; }));
      var who = c ? esc([c.firstName, c.lastName].filter(Boolean).join(" ") || c.email) + " · " + esc(c.email) : "";
      var row = s
        ? { id: deal.id, name: deal.name, kind: deal.kind, why: s.why, playing: s.playing, sound: s.sound }
        : { id: deal.id, deal: deal, reason: item ? item.reason : "" };

      var top = backLink() + "<h1>" + esc(shortName(deal.name)) + "</h1>";
      if (s) {
        var facts = [["Playing", s.playing], ["Sound", s.sound], ["Contact", [s.contactName, s.email].filter(Boolean).join(" · ")]]
          .filter(function (f) { return f[1]; });
        top += '<p class="meta">' + (deal.kind === "Sponsor" ? "Sponsor" : "Artist") + (s.section === "nearby" ? " near you" : " prospect") + "</p>" +
          (s.why ? '<p class="lede">' + esc(s.why) + "</p>" : "") +
          (facts.length ? '<dl class="facts">' + facts.map(function (f) { return "<dt>" + f[0] + "</dt><dd>" + esc(f[1]) + "</dd>"; }).join("") + "</dl>" : "") +
          (function () {
            var q = quick({ kind: deal.kind, name: deal.name, links: s.links }, true);
            var rest = s.links.filter(function (u) { var h = host(u); return h !== "Instagram" && h !== "Spotify"; })
              .map(function (u) { return { url: u, label: host(u) }; });
            var all = q.concat(rest);
            return all.length ? '<p class="links">' + all.map(chip).join("") + "</p>" : "";
          })();
      } else {
        top += '<p class="meta">' + esc(item ? item.reason : d.stageName) + "</p>" + (who ? '<p class="meta">' + who + "</p>" : "");
      }
      var prefill = !c && s && s.email ? s.email : "";
      var firstName = (c && c.firstName) || (s && s.contactName ? s.contactName.split(/\s+/)[0] : "") || shortName(deal.name);

      show(top +
        (c ? "" : '<label for="to">Email</label><input id="to" type="email" value="' + esc(prefill) + '" placeholder="No email yet">') +
        '<label for="subject">Subject</label><input id="subject">' +
        '<label for="body">Message</label><textarea id="body"></textarea>' +
        (sig ? '<p class="siglabel">' + (gm.connected ? "Your signature, added when you send" : "Your signature. Gmail adds it to the draft") + "</p>" + sigCard() : "") +
        (gm.connected
          ? '<button class="btn" id="send" type="button">Send</button><p class="from">From ' + esc(gm.connected) + "</p>" +
            '<a class="link" id="go" href="#">Open in Gmail instead</a>'
          : '<a class="btn" id="go" href="#">Open in Gmail</a>' +
            (sig ? '<label class="check"><input type="checkbox" id="sigon"' + (sigInGmail() ? " checked" : "") + "> Gmail doesn't add it? Put it in as text</label>" : "") +
            (gm.configured ? '<a class="link" href="/api/crm?op=gmail-connect">Connect Gmail to send from here</a>' : "")) +
        (drafts.length > 1 ? '<button class="link" id="other" type="button">Use a different draft</button>' : "") +
        (s
          ? '<div class="pick"><button class="ghost" id="add" type="button">Add to deals</button><button class="ghost" id="skip" type="button">Skip</button></div>'
          : '<button class="link" id="later" type="button">Remind me next week</button>') +
        '<section class="talk"><h2>Ask me about ' + esc(firstName) + "</h2>" +
        '<form id="talkf"><label for="talkq" class="sr">Your question</label>' +
        '<textarea id="talkq" rows="2" maxlength="1500" placeholder="Is this the right email? Can you make the draft shorter?"></textarea>' +
        '<button class="ghost" type="submit">Ask</button></form><ul class="list asks" id="talk"></ul></section>');

      var subject = document.getElementById("subject"), body = document.getElementById("body"), go = document.getElementById("go");
      var toEl = document.getElementById("to");
      var opened = false;
      function to() { return c ? c.email : (toEl.value || "").trim(); }
      function fill() { subject.value = drafts[i] ? drafts[i].subject : ""; body.value = drafts[i] ? drafts[i].body : ""; sync(); }
      var sigOn = document.getElementById("sigon");
      if (sigOn) sigOn.onchange = function () { setSigInGmail(sigOn.checked); sync(); };
      function gmailBody() { return body.value + (sig && (sigOn ? sigOn.checked : sigInGmail()) ? "\n\n" + sig.text : ""); }
      function sync() {
        if (opened) return;
        go.href = gmail(to(), subject.value, gmailBody());
        if (!IOS) go.target = "_blank";
      }
      [subject, body, toEl].forEach(function (el) { if (el) el.addEventListener("input", sync); });
      fill();

      function finished(msg, countIt) {
        if (countIt) addDone();
        justDone = { tab: tab, id: deal.id, row: row };
        toast(msg);
        goBack();
      }
      function busy(el, p) {
        el.disabled = true;
        p.catch(function (e) { el.disabled = false; el.style.pointerEvents = ""; if (e.message !== "signed out") toast(e.message); });
      }

      // Send straight from Gmail: the first press arms it, the second sends exactly what's on screen.
      var sendBtn = document.getElementById("send");
      var armed = null;
      function disarm() { clearTimeout(armed); armed = null; sendBtn.textContent = "Send"; sendBtn.classList.remove("armed"); }
      if (sendBtn) sendBtn.onclick = function () {
        if (!to()) { toast("Add an email first"); return; }
        if (!subject.value.trim() || !body.value.trim()) { toast("Add a subject and a message first"); return; }
        if (!armed) {
          sendBtn.textContent = "Tap again to send to " + to();
          sendBtn.classList.add("armed");
          armed = setTimeout(disarm, 4000);
          return;
        }
        clearTimeout(armed);
        sendBtn.textContent = "Sending…";
        busy(sendBtn, api("send", { body: { dealId: deal.id, to: to(), name: s ? s.contactName : "", subject: subject.value, body: body.value, confirmed: true } })
          .then(function (out) {
            finished(out.warning || (s ? "Sent. It's in your deals now." : "Sent from Gmail and logged."), true);
          })
          .catch(function (e) {
            armed = null; sendBtn.textContent = "Send"; sendBtn.classList.remove("armed");
            if (/connected again|Connect Gmail/.test(e.message)) { gm.connected = null; }
            throw e;
          }));
      };
      [subject, body, toEl].forEach(function (el) { if (el && sendBtn) el.addEventListener("input", function () { if (armed) disarm(); }); });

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
        busy(go, api("sent", { body: { dealId: deal.id, to: to(), name: s ? s.contactName : "", subject: subject.value, body: body.value } })
          .then(function () {
            if (s) return finished("Pitched. It's in your deals now.", true);
            var left = Object.keys(reasons).length - 1;
            finished(left > 0 ? "Sent and logged. " + left + " to go." : "Sent and logged.", true);
          }));
      };
      // Ask me about this person: the question goes with what's on screen, the answer shows here.
      var talk = d.asks || [];
      function drawTalk(fresh) {
        var ul = document.getElementById("talk");
        ul.innerHTML = talk.map(talkRow).join("");
        if (fresh && ul.firstChild) ul.firstChild.classList.add("enter");
        Array.prototype.forEach.call(ul.querySelectorAll(".use"), function (b) {
          b.onclick = function () {
            var r = talk[Number(b.getAttribute("data-n"))].rewrite;
            if (r.subject) subject.value = r.subject;
            body.value = r.body;
            opened = false; go.textContent = gm.connected ? "Open in Gmail instead" : "Open in Gmail";
            sync(); if (sendBtn && armed) disarm();
            toast("Draft updated");
            subject.scrollIntoView({ behavior: "smooth", block: "center" });
          };
        });
      }
      drawTalk(false);
      var talkf = document.getElementById("talkf");
      talkf.onsubmit = function (ev) {
        ev.preventDefault();
        var q = document.getElementById("talkq"), b = talkf.querySelector("button");
        if (q.value.trim().length < 3) { toast("Type your question first"); return; }
        b.disabled = true;
        api("ask", { body: { dealId: deal.id, text: q.value, to: to(), subject: subject.value, body: body.value } }).then(function (out) {
          b.disabled = false; q.value = "";
          talk = out.asks || []; drawTalk(true);
          toast("Got it. I'll answer here.");
        }).catch(function (e) { b.disabled = false; if (e.message !== "signed out") toast(e.message); });
      };
      var other = document.getElementById("other");
      if (other) other.onclick = function () { i = (i + 1) % drafts.length; opened = false; go.textContent = "Open in Gmail"; fill(); };
      var later = document.getElementById("later");
      if (later) later.onclick = function () {
        busy(later, api("followup", { body: { dealId: deal.id, days: 7 } }).then(function () { finished("Okay, next week then.", true); }));
      };
      var add = document.getElementById("add");
      if (add) add.onclick = function () {
        busy(add, api("add", { body: { dealId: deal.id } }).then(function () { finished("Added to your deals.", false); }));
      };
      var skip = document.getElementById("skip");
      if (skip) skip.onclick = function () {
        busy(skip, api("skip", { body: { dealId: deal.id } }).then(function () { finished("Skipped. It won't come back.", false); }));
      };
      window.scrollTo(0, 0);
    }).catch(failed);
  }

  var GMAIL_BACK = {
    "gmail-connected": "Gmail connected. Send is ready.",
    "gmail-cancelled": "Gmail wasn't connected.",
    "gmail-failed": "Gmail didn't connect. Try again.",
  };
  function route() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (GMAIL_BACK[h]) {
      toast(GMAIL_BACK[h]);
      history.replaceState(null, "", location.pathname);
      return api("me").then(function (me) { gm = me.gmail || gm; tab = "deals"; list(); }).catch(failed);
    }
    if (!h || h === "deals" || h === "prospects" || h === "nearby" || h === "ask") {
      tab = h || "deals";
      return list();
    }
    return person(h);
  }

  window.addEventListener("hashchange", route);
  api("me").then(function (me) {
    demo = me.demo;
    gm = me.gmail || gm;
    sig = me.signature || null;
    if (!me.configured) return signIn(true);
    if (!me.signedIn) return signIn(false);
    route();
  }).catch(failed);
})();
