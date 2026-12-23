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
  // Where you are: home (two big buttons), one side (Artists or Sponsors), or one list on that side.
  var place = { area: "", sec: "" };
  var reasons = {}; // deal id -> today's reason, so the deal page opens the right draft
  var justDone = null; // { hash, id, row } handled a moment ago, slides out of its list
  var AREAS = {
    artists: {
      label: "Artists",
      kind: "Artist",
      sections: [
        { key: "today", label: "Contact today", sub: "Deals with a next step due" },
        { key: "inbox", label: "Came to you", sub: "Your artist form and emails to you", fresh: true },
        { key: "pitched", label: "You pitched", sub: "Artists you emailed first" },
        { key: "nearby", label: "Near you", sub: "Touring close to Shannon", fresh: true },
        { key: "prospects", label: "Prospects", sub: "Artists I researched for you", fresh: true },
        { key: "bench", label: "Bench", sub: "Artists to revisit later" },
      ],
    },
    sponsors: {
      label: "Sponsors",
      kind: "Sponsor",
      sections: [
        { key: "today", label: "Contact today", sub: "Sponsor deals with a next step due" },
        { key: "prospects", label: "Prospects", sub: "Brands I researched for you", fresh: true },
        { key: "bench", label: "Bench", sub: "Sponsors to revisit later" },
      ],
    },
    events: {
      label: "Events & Media",
      kind: "Event",
      sections: [
        { key: "today", label: "Contact today", sub: "Requests with a next step due" },
        { key: "open", label: "All requests", sub: "Festivals, conferences and media passes" },
        { key: "prospects", label: "Ideas", sub: "Events I found for you", fresh: true },
        { key: "bench", label: "Bench", sub: "Events to revisit later" },
      ],
    },
  };
  function sectionOf(area, key) { return AREAS[area] && AREAS[area].sections.filter(function (x) { return x.key === key; })[0]; }
  function hashOf(area, sec) { return area ? area + (sec ? "/" + sec : "") : ""; }
  function curHash() { return hashOf(place.area, place.sec); }
  function day(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T12:00:00Z");
    return isNaN(d) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
  // One side's share of everything: today's deals and each research list.
  function pick(data, area, key) {
    function mine(kind) { return (kind || "Artist") === AREAS[area].kind; }
    if (key === "open") return (data.deals || []).filter(function (d) { return mine(d.kind) && d.open; });
    if (key === "today") return data.items.filter(function (it) { return mine(it.deal.kind); });
    return (data.s[key] || []).filter(function (x) { return mine(x.kind); });
  }
  function load(withDeals) {
    return api("screen", { query: withDeals ? "&deals=1" : "" }).then(function (r) {
      var data = { items: r.items || [], s: r.suggestions || { ready: false, prospects: [], nearby: [], inbox: [], pitched: [], bench: [], error: true }, deals: r.deals || [] };
      reasons = {};
      data.items.forEach(function (it) { reasons[it.deal.id] = it; });
      return data;
    });
  }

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
        if (!r.ok) throw new Error(friendly(data.error));
        return data;
      });
    });
  }
  // Never show raw server text. Short plain sentences pass through; anything else doesn't.
  function friendly(msg) {
    msg = String(msg || "");
    if (!msg || msg.length > 160 || /[{}<>]|HubSpot \d{3}|error|Error/.test(msg)) return "That didn't load. Give it a few seconds and try again.";
    return msg;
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
    app.innerHTML = '<p class="empty">' + esc(friendly(e && e.message)) + '</p><button class="btn" id="retry">Try again</button>';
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

  // Lists
  function openRow(d) {
    var it = reasons[d.id];
    return '<li data-id="' + esc(d.id) + '"><a href="#' + encodeURIComponent(d.id) + '"><span class="name">' + esc(shortName(d.name)) +
      '</span><span class="why">' + esc(d.stageName + (it ? " · " + it.reason : "")) + "</span></a></li>";
  }
  function dealRow(it) {
    return '<li data-id="' + esc(it.deal.id) + '"><a href="#' + encodeURIComponent(it.deal.id) + '"><span class="name">' + esc(shortName(it.deal.name)) +
      '</span><span class="why">' + esc(it.reason) + "</span></a></li>";
  }
  // Instagram and Spotify for an artist, so streams are one tap away. With no Spotify
  // link from the research, Spotify's own search for the name stands in.
  function quick(s, long) {
    if (s.kind === "Sponsor" || s.kind === "Event") return [];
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
  function inboxLine(s) {
    var view = place.sec;
    if (view === "pitched") return (s.emailed ? "Emailed " + day(s.emailed) : "Emailed") + " · " + (s.replied ? "Replied " + day(s.replied) : "No reply yet");
    if (view === "bench") return [s.benched ? "Benched " + day(s.benched) : "", s.why].filter(Boolean).join(" · ");
    var src = s.source === "form" ? "Your form" : s.source === "email" ? "Emailed you" : "Reached out";
    return [src + (s.received ? " " + day(s.received) : ""), s.where, s.message].filter(Boolean).join(" · ");
  }
  function suggestionRow(s) {
    var sec = place.sec;
    var line = sec === "inbox" || sec === "pitched" || sec === "bench" ? inboxLine(s) : sec === "nearby"
      ? [s.playing, s.sound].filter(Boolean).join(" · ")
      : (s.kind === "Sponsor" ? "Sponsor" : "Artist") + (s.why ? " · " + s.why : "");
    var q = quick(s, false);
    return '<li data-id="' + esc(s.id) + '" class="' + (q.length ? "has-quick" : "") + '"><a href="#' + encodeURIComponent(s.id) + '"><span class="name">' + esc(shortName(s.name)) +
      '</span><span class="why clamp' + (sec === "pitched" && s.replied ? " hot" : "") + '">' + esc(line) + "</span></a>" + (q.length ? '<p class="links quick">' + q.map(chip).join("") + "</p>" : "") + "</li>";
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
    if (app.getAttribute("data-tab") !== "ask") {
      show('<a class="back" href="#">‹ Home</a><h1>Ask Claude</h1>' +
        '<p class="sub">Ask for research. New leads land in Prospects and Nearby.</p>' +
        '<form id="askf"><label for="askq" class="sr">What should I research?</label>' +
        '<textarea id="askq" rows="3" maxlength="1500" placeholder="Find artists playing The Venue from March to July 2027 with open dates nearby"></textarea>' +
        '<button class="btn" type="submit">Ask</button></form><ul class="list asks" id="asks"><li class="why">Loading…</li></ul>');
      app.setAttribute("data-tab", "ask");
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

  // Home: two big buttons, with what's waiting on each side.
  function home() {
    if (app.getAttribute("data-tab") !== "home") show('<h1 class="hello">CDF CRM</h1><p class="sub">Loading…</p>');
    app.setAttribute("data-tab", "home");
    load().then(function (data) {
      var left = data.items.length, done = doneToday();
      function big(area) {
        var today = pick(data, area, "today").length;
        var fresh = AREAS[area].sections.filter(function (x) { return x.fresh; })
          .reduce(function (n, x) { return n + pick(data, area, x.key).length; }, 0);
        var line = [today ? today + " to contact" : "", fresh ? fresh + " new" : ""].filter(Boolean).join(" · ") || "All caught up";
        return '<a class="big ' + area + '" href="#' + area + '"><span class="big-label">' + AREAS[area].label + "</span>" +
          '<span class="big-sub">' + esc(line) + "</span>" + (fresh ? '<b class="pop">' + fresh + "</b>" : "") + '<span class="big-go" aria-hidden="true">›</span></a>';
      }
      show('<h1 class="hello">CDF CRM</h1>' +
        '<p class="sub">' + (left ? (left === 1 ? "1 to contact today" : left + " to contact today") + (done ? " · " + done + " done" : "") : done ? done + " done today" : "Nobody to contact today") + "</p>" +
        meter(done, left) + sampleNote() +
        '<nav class="bigs" aria-label="Sides">' + big("artists") + big("sponsors") + big("events") + "</nav>" +
        '<a class="ask-link" href="#ask"><span>Ask Claude</span><span class="why">Research a venue, a tour or a brand</span></a>');
      fillMeter();
    }).catch(failed);
  }

  // One side: its lists, each with a count.
  function area() {
    var a = AREAS[place.area];
    if (app.getAttribute("data-tab") !== curHash()) show('<a class="back" href="#">‹ Home</a><h1>' + esc(a.label) + '</h1><p class="sub">Loading…</p>');
    app.setAttribute("data-tab", curHash());
    load(place.area === "events").then(function (data) {
      show('<a class="back" href="#">‹ Home</a><h1>' + esc(a.label) + "</h1>" + sampleNote() +
        '<ul class="list secs">' + a.sections.map(function (x) {
          var n = pick(data, place.area, x.key).length;
          return '<li><a href="#' + hashOf(place.area, x.key) + '"><span class="name">' + esc(x.label) +
            (n ? ' <b class="' + (x.fresh || x.key === "today" ? "pop" : "count") + '">' + n + "</b>" : "") +
            '</span><span class="why">' + esc(x.sub) + "</span></a></li>";
        }).join("") + "</ul>");
    }).catch(failed);
  }

  // One list.
  var EMPTY = {
    today: ["All clear", "Nobody to contact today."],
    open: ["Nothing open", "Festival and media pass requests show up here."],
    inbox: ["Inbox zero", "Artists who fill in your form or email you show up here."],
    pitched: ["Nobody waiting", "Artists you've emailed first show up here."],
    nearby: ["All caught up", "Artists touring near you show up here."],
    prospects: ["All caught up", "New research shows up here."],
    bench: ["Bench is empty", "Bench someone to keep them one tap away."],
  };
  function section() {
    var a = AREAS[place.area], x = sectionOf(place.area, place.sec);
    var head = '<a class="back" href="#' + place.area + '">‹ ' + esc(a.label) + "</a><h1>" + esc(x.label) + "</h1>";
    if (app.getAttribute("data-tab") !== curHash()) show(head + '<p class="sub">Loading…</p>');
    app.setAttribute("data-tab", curHash());
    load(place.sec === "open").then(function (data) {
      var found = pick(data, place.area, place.sec);
      var gone = justDone && justDone.hash === curHash() ? justDone : null;
      justDone = null;
      var ids = {};
      found.forEach(function (r) { ids[r.deal ? r.deal.id : r.id] = true; });
      if (place.sec === "open") gone = null;
      var still = gone && ids[gone.id];
      var rows = found.slice();
      var isToday = place.sec === "today" || place.sec === "open";
      if (gone && !still && found.length && (isToday ? gone.row.deal : gone.row.name)) rows.unshift(gone.row);
      var html = head;
      if (!isToday && !data.s.ready && data.s.error) {
        html += '<p class="sub">&nbsp;</p>' + clear("Couldn't load these", "Try again in a minute.");
      } else if (!found.length) {
        var done = isToday ? doneToday() : 0;
        html += '<p class="sub">' + (done ? done + " done today" : "&nbsp;") + "</p>" + clear(EMPTY[place.sec][0], EMPTY[place.sec][1]);
      } else {
        var SUB = {
          today: found.length === 1 ? "1 to go" : found.length + " to go",
          open: found.length + " open",
          inbox: found.length + " new · add, bench or archive",
          pitched: found.length + " pitched · replies first",
          bench: found.length + " on the bench",
          nearby: found.length + " new · pick what happens next",
          prospects: found.length + " new · pick what happens next",
        };
        html += '<p class="sub">' + esc(SUB[place.sec]) + "</p>" + sampleNote() +
          '<ul class="list">' + rows.map(place.sec === "open" ? openRow : isToday ? dealRow : suggestionRow).join("") + "</ul>";
      }
      show(html);
      slideOut(gone, still);
    }).catch(failed);
  }

  // One person: a deal or a research suggestion, with a draft ready for Gmail
  var DRAFT_FOR = { followup: "nudge", quiet: "nudge", renewal: "renewal", pitch: "pitch", show: "agenda" };
  // Mail goes out as CDF. The web link opens Gmail on that account; the iPhone app
  // opens on whichever account is showing, so the screen says to check it.
  var SEND_AS = "jason@cdfmusicgroup.com";
  function gmailWeb(to, subject, body) {
    var q = encodeURIComponent;
    return "https://mail.google.com/mail/u/" + SEND_AS + "/?view=cm&fs=1&to=" + q(to) + "&su=" + q(subject) + "&body=" + q(body);
  }
  function gmail(to, subject, body) {
    var q = encodeURIComponent;
    return IOS
      ? "googlegmail:///co?to=" + q(to) + "&subject=" + q(subject) + "&body=" + q(body)
      : gmailWeb(to, subject, body);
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
    var x = place.area && place.sec ? sectionOf(place.area, place.sec) : null;
    return x ? '<a class="back" href="#' + curHash() + '">‹ ' + esc(x.label) + "</a>" : '<a class="back" href="#">‹ Home</a>';
  }
  function goBack() { location.hash = curHash(); }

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
        ? Object.assign({ id: deal.id, name: deal.name, kind: deal.kind }, s)
        : { id: deal.id, deal: deal, reason: item ? item.reason : "" };

      var top = backLink() + "<h1>" + esc(shortName(deal.name)) + "</h1>" +
        // Until this device is connected, the first thing on every person screen is the way to connect.
        (gm.configured && !gm.connected
          ? '<a class="btn connect" href="/api/crm?op=gmail-connect">Connect Gmail as ' + SEND_AS + "</a>" +
            '<p class="from">One time on this device. Then Send mails straight from here.</p>'
          : "");
      if (s) {
        var facts = [["Playing", s.playing], ["Sound", s.sound], ["Contact", [s.contactName, s.email].filter(Boolean).join(" · ")]]
          .filter(function (f) { return f[1]; });
        var META = {
          inbox: (s.source === "form" ? "Filled in your form" : s.source === "email" ? "Emailed you" : "Reached out") + (s.received ? " on " + day(s.received) : ""),
          pitched: (s.emailed ? "You emailed them " + day(s.emailed) : "You emailed them") + ". " + (s.replied ? "They replied " + day(s.replied) + "." : "No reply yet."),
          nearby: (deal.kind === "Sponsor" ? "Sponsor" : "Artist") + " near you",
          prospects: (deal.kind === "Sponsor" ? "Sponsor" : deal.kind === "Event" ? "Event" : "Artist") + " prospect",
        };
        if (s.message) facts.unshift(["Message", s.message]);
        if (s.where && !s.playing) facts.push(["From", s.where]);
        top += '<p class="meta">' + esc(META[s.section] || META.prospects) + "</p>" +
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
          ? '<button class="btn" id="send" type="button">Send</button><p class="from">Sending as ' + esc(gm.connected) + "</p>" +
            '<a class="link" id="go" href="#">Open in Gmail instead</a>'
          : '<a class="btn" id="go" href="#">Open in Gmail</a>' +
            (IOS
              ? '<p class="from">The Gmail app opens on the account showing. Check From says ' + SEND_AS + ' before you send.</p>' +
                '<a class="link" id="web" href="#" target="_blank" rel="noopener">Write it in Safari as ' + SEND_AS + "</a>"
              : '<p class="from">Opens Gmail as ' + SEND_AS + "</p>") +
            (sig ? '<label class="check"><input type="checkbox" id="sigon"' + (sigInGmail() ? " checked" : "") + "> Gmail doesn't add it? Put it in as text</label>" : "") +
            "") +
        (drafts.length > 1 ? '<button class="link" id="other" type="button">Use a different draft</button>' : "") +
        (s
          ? '<div class="pick three"><button class="ghost" id="add" type="button">Add to deals</button><button class="ghost" id="bench" type="button">Bench</button><button class="ghost" id="archive" type="button">Archive</button></div>'
          : d.onBench
            ? '<div class="pick"><button class="ghost" id="unbench" type="button">Back to deals</button>' +
              (d.canArchive ? '<button class="ghost" id="archive" type="button">Archive</button>' : "") + "</div>"
            : '<div class="pick' + (d.canBench && d.canArchive ? " three" : "") + '"><button class="ghost" id="later" type="button">' + (d.canBench && d.canArchive ? "Next week" : "Remind me next week") + "</button>" +
              (d.canBench ? '<button class="ghost" id="bench" type="button">Bench</button>' : "") +
              (d.canArchive ? '<button class="ghost" id="archive" type="button">Archive</button>' : "") + "</div>") +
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
        var web = document.getElementById("web");
        if (web) web.href = gmailWeb(to(), subject.value, gmailBody());
        if (!IOS) go.target = "_blank";
      }
      [subject, body, toEl].forEach(function (el) { if (el) el.addEventListener("input", sync); });
      fill();

      function finished(msg, countIt) {
        if (countIt) addDone();
        justDone = { hash: curHash(), id: deal.id, row: row };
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
      var webLink = document.getElementById("web");
      if (webLink) webLink.onclick = function (ev) {
        if (!to()) { ev.preventDefault(); toast("Add an email first"); return; }
        opened = true;
        setTimeout(function () { go.textContent = "I sent it"; go.removeAttribute("href"); go.removeAttribute("target"); }, 300);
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
      var bench = document.getElementById("bench");
      if (bench) bench.onclick = function () {
        busy(bench, api("bench", { body: { dealId: deal.id } }).then(function () { finished("On the bench. Find it under Bench.", false); }));
      };
      var unbench = document.getElementById("unbench");
      if (unbench) unbench.onclick = function () {
        busy(unbench, api("unbench", { body: { dealId: deal.id } }).then(function () { finished("Back in your deals.", false); }));
      };
      var archive = document.getElementById("archive");
      // A lead archives in one tap. A deal he's working asks for a second tap first.
      var archiveArmed = false;
      if (archive) archive.onclick = function () {
        if (!s && !archiveArmed) {
          archiveArmed = true; archive.textContent = "Tap again";
          setTimeout(function () { if (archiveArmed && document.body.contains(archive)) { archiveArmed = false; archive.textContent = "Archive"; } }, 4000);
          return;
        }
        busy(archive, api("archive", { body: { dealId: deal.id, confirmed: true } }).then(function () { finished("Archived. It stays in HubSpot.", false); }));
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
    "gmail-wrong-account": "That wasn't jason@cdfmusicgroup.com, so Gmail wasn't connected. Try again with the CDF account.",
  };
  // Old links from before the home screen still land in the right list.
  var OLD = { deals: "artists/today", inbox: "artists/inbox", "inbox/pitched": "artists/pitched", "inbox/bench": "artists/bench", prospects: "artists/prospects", nearby: "artists/nearby" };
  function route() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (GMAIL_BACK[h]) {
      toast(GMAIL_BACK[h]);
      history.replaceState(null, "", location.pathname);
      place = { area: "", sec: "" };
      return api("me").then(function (me) { gm = me.gmail || gm; home(); }).catch(failed);
    }
    if (OLD[h]) { location.replace("#" + OLD[h]); return; }
    if (!h) { place = { area: "", sec: "" }; return home(); }
    if (h === "ask") return askTab();
    var m = /^(artists|sponsors|events)(?:\/([a-z]+))?$/.exec(h);
    if (m) {
      if (m[2] && !sectionOf(m[1], m[2])) { location.replace("#" + m[1]); return; }
      place = { area: m[1], sec: m[2] || "" };
      return place.sec ? section() : area();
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
