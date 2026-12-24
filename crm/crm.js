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
  var place = { area: "", sec: "", swipe: false };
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

  // Answers to Ask questions. Which ones he has seen is kept on this device, so a new
  // answer shows a badge on Home, a dot on the person's row and a count on the app icon.
  var SEEN = "cdf-crm-seen-answers";
  var answers = [], answersAt = 0;
  function seenList() { try { var v = localStorage.getItem(SEEN); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function saveSeen(list) { try { localStorage.setItem(SEEN, JSON.stringify(list.slice(-300))); } catch (e) {} }
  function unread() { var s = seenList() || []; return answers.filter(function (a) { return s.indexOf(a.id) < 0; }); }
  function unreadFor(dealId) { return unread().filter(function (a) { return a.dealId === String(dealId); }).length; }
  function refreshAnswers() {
    return api("answers").then(function (r) {
      answers = r.answers || [];
      answersAt = Date.now();
      // First time on this device: anything answered over two days ago counts as seen.
      if (seenList() === null) {
        var cut = Date.now() - 2 * 864e5;
        saveSeen(answers.filter(function (a) { return a.at && Date.parse(a.at) < cut; }).map(function (a) { return a.id; }));
      }
      iconBadge();
      return answers;
    }).catch(function (e) { if (e && e.message === "signed out") throw e; return answers; });
  }
  function markSeen(ids) {
    if (!ids.length) return;
    var s = seenList() || [];
    ids.forEach(function (id) { if (s.indexOf(id) < 0) s.push(id); });
    saveSeen(s);
    iconBadge();
  }
  // The number on the Home Screen icon (iPhone 16.4 and later, once notifications are allowed).
  function iconBadge() {
    var n = unread().length;
    try {
      var p = null;
      if (navigator.setAppBadge) p = n ? navigator.setAppBadge(n) : navigator.clearAppBadge();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
    // Keep the alert worker's count in step, so the next alert adds to the right number.
    if (swReg && swReg.active) swReg.active.postMessage({ type: "badge", count: n });
  }

  // Push alerts: the phone gets an alert when an answer lands, even with the app closed.
  // On iPhone this needs the CRM added to the Home Screen and opened from there.
  var pushCfg = {}, swReg = null, pushSub = null;
  var IS_STANDALONE = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  function pushSupported() { return "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined"; }
  function keyBytes(s) {
    var b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    var out = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }
  function deviceLabel() {
    var u = navigator.userAgent;
    return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "Device";
  }
  function startPush() {
    if (!pushCfg.configured || !pushSupported()) return Promise.resolve();
    return navigator.serviceWorker.register("/crm-sw.js", { scope: "/crm" }).then(function (reg) {
      swReg = reg;
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      pushSub = sub;
      // The phone can swap its subscription quietly; tell the server the current one.
      if (sub && Notification.permission === "granted") api("push-subscribe", { body: { subscription: sub.toJSON(), label: deviceLabel() } }).catch(function () {});
      iconBadge();
    }).catch(function () {});
  }
  function turnOnAlerts() {
    return Notification.requestPermission().then(function (r) {
      if (r !== "granted") throw new Error("Alerts stay off. You can allow them later in Settings.");
      return (swReg ? Promise.resolve(swReg) : navigator.serviceWorker.register("/crm-sw.js", { scope: "/crm" })).then(function (reg) {
        swReg = reg;
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushCfg.publicKey) });
      });
    }).then(function (sub) {
      pushSub = sub;
      return api("push-subscribe", { body: { subscription: sub.toJSON(), label: deviceLabel() } });
    }).then(function () { iconBadge(); });
  }
  function alertsHtml() {
    if (pushCfg.configured && pushSupported() && !pushSub && Notification.permission !== "denied") {
      return '<button class="ghost alerts-on" id="alertson" type="button"><span class="pulse" aria-hidden="true"></span>Turn on alerts for new answers</button>';
    }
    if (pushCfg.configured && !IS_STANDALONE && /iPhone|iPad/.test(navigator.userAgent)) {
      return '<p class="from alerts-note">For alerts on this iPhone, tap Share, then Add to Home Screen, and open the CRM from that icon.</p>';
    }
    if (!pushCfg.configured && canAskForIconBadge()) return '<button class="link" id="iconb" type="button">Show new answers on the app icon</button>';
    return "";
  }
  // Home was drawn before the alert check finished: refresh just its alerts button.
  function drawAlerts() {
    var old = app.querySelector("#alertson, #iconb, .alerts-note");
    var html = alertsHtml();
    if (old) { old.outerHTML = html || ""; wireAlerts(); }
  }
  function wireAlerts() {
    var on = document.getElementById("alertson");
    if (on) on.onclick = function () {
      on.disabled = true;
      turnOnAlerts().then(function () {
        on.remove();
        toast("Alerts are on for this " + deviceLabel(), { ok: true });
      }).catch(function (e) { on.disabled = false; if (e.message !== "signed out") toast(e.message); });
    };
    var iconb = document.getElementById("iconb");
    if (iconb) iconb.onclick = function () {
      Notification.requestPermission().then(function (r) {
        iconb.remove();
        iconBadge();
        toast(r === "granted" ? "The app icon will show new answers" : "Okay, no icon badge", { ok: r === "granted" });
      }).catch(function () { iconb.remove(); });
    };
  }
  function canAskForIconBadge() {
    var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
    return standalone && "setAppBadge" in navigator && typeof Notification !== "undefined" && Notification.permission === "default";
  }
  var NEW_DOT = '<i class="newdot" aria-label="New answer"></i>';
  function newsHtml() {
    var n = unread().length;
    if (!n) return "";
    var first = unread()[0];
    var who = first.name ? shortName(first.name) : "your research question";
    return '<a class="news" href="#answers"><span class="pulse" aria-hidden="true"></span><span><b>' + (n === 1 ? "1 new answer" : n + " new answers") +
      '</b><span class="why">' + esc(n === 1 ? "About " + who : "Newest is about " + who) + '</span></span><span class="big-go" aria-hidden="true">›</span></a>';
  }
  function drawNews() {
    var el = document.getElementById("news");
    if (el) el.innerHTML = newsHtml();
    var ab = document.getElementById("askn");
    if (ab) { var g = unread().filter(function (a) { return !a.dealId; }).length; ab.textContent = g || ""; ab.hidden = !g; }
  }
  // Which way the next screen slides in: deeper screens from the right, back from the left.
  var navDir = "", lastDepth = 0;
  function depthOf(h) {
    if (!h) return 0;
    if (h === "ask" || h === "answers") return 1;
    var m = /^(artists|sponsors|events)(\/[a-z]+)?(\/swipe)?$/.exec(h);
    return m ? 1 + (m[2] ? 1 : 0) + (m[3] ? 1 : 0) : 3;
  }
  function show(html) {
    app.innerHTML = html;
    app.classList.remove("enter", "fwd", "bk");
    void app.offsetWidth;
    app.classList.add("enter");
    if (navDir) app.classList.add(navDir);
    navDir = "";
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
  var CHECK = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#2D8FFF"></circle><path d="M5.5 10.5 L8.5 13.5 L14.5 7" fill="none" stroke="#0A0A0A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
  // opts.ok adds a check that draws itself; opts.undo adds an Undo button.
  function toast(msg, opts) {
    opts = opts || {};
    toastEl.classList.remove("show", "act");
    void toastEl.offsetWidth;
    toastEl.innerHTML = (opts.ok ? CHECK : "") + "<span>" + esc(msg) + "</span>" + (opts.undo ? '<button type="button">Undo</button>' : "");
    if (opts.undo) {
      toastEl.classList.add("act");
      toastEl.querySelector("button").onclick = function () { toastEl.classList.remove("show", "act"); opts.undo(); };
    }
    toastEl.classList.add("show");
    clearTimeout(t);
    t = setTimeout(function () { toastEl.classList.remove("show", "act"); }, opts.ms || 2400);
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
    return '<li data-id="' + esc(d.id) + '"><a href="#' + encodeURIComponent(d.id) + '"><span class="name">' + esc(shortName(d.name)) + (unreadFor(d.id) ? NEW_DOT : "") +
      '</span><span class="why">' + esc(d.stageName + (it ? " · " + it.reason : "")) + "</span></a></li>";
  }
  function dealRow(it) {
    return '<li data-id="' + esc(it.deal.id) + '"><a href="#' + encodeURIComponent(it.deal.id) + '"><span class="name">' + esc(shortName(it.deal.name)) + (unreadFor(it.deal.id) ? NEW_DOT : "") +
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
  function lineFor(s) {
    var sec = place.sec;
    return sec === "inbox" || sec === "pitched" || sec === "bench" ? inboxLine(s) : sec === "nearby"
      ? [s.playing, s.sound].filter(Boolean).join(" · ")
      : (s.kind === "Sponsor" ? "Sponsor" : "Artist") + (s.why ? " · " + s.why : "");
  }
  function suggestionRow(s) {
    var sec = place.sec;
    var line = lineFor(s);
    var q = quick(s, false);
    return '<li data-id="' + esc(s.id) + '" class="' + (q.length ? "has-quick" : "") + '"><a href="#' + encodeURIComponent(s.id) + '"><span class="name">' + esc(shortName(s.name)) + (unreadFor(s.id) ? NEW_DOT : "") +
      '</span><span class="why clamp' + (sec === "pitched" && s.replied ? " hot" : "") + '">' + esc(line) + "</span></a>" + (q.length ? '<p class="links quick">' + q.map(chip).join("") + "</p>" : "") + "</li>";
  }
  var DONE_CHECK = '<svg class="done-check" width="56" height="56" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30"></circle><path d="M20 33 L28 41 L45 24"></path></svg>';
  function clear(head, line, ok) {
    return '<div class="clear">' + (ok ? DONE_CHECK : "") + "<b>" + esc(head) + '</b><span class="why">' + esc(line) + "</span>" + sampleNote() + "</div>";
  }
  // The row just handled slides away, its gap folds shut, then the count ticks down.
  function slideOut(gone, stillThere, after) {
    if (!gone || stillThere) return;
    var li = app.querySelector('li[data-id="' + CSS.escape(gone.id) + '"]');
    if (!li) return;
    setTimeout(function () {
      li.style.height = li.offsetHeight + "px";
      void li.offsetWidth;
      li.classList.add("out");
      li.style.height = "0px";
      setTimeout(function () { li.remove(); if (after) after(); }, 460);
    }, 250);
  }
  function bump(el, n) {
    if (!el) return;
    el.textContent = n;
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
  }

  // Ask Claude: research requests saved in HubSpot and answered by the research run.
  var STATUS = { queued: "Queued", working: "Researching", done: "Done" };
  function askRow(a) {
    return '<li class="ask' + (a.fresh ? " fresh" : "") + '" data-id="' + esc(a.id) + '"><p class="q">' + esc(a.ask) + '</p><p class="why">' + (a.fresh ? '<span class="chip new">New</span>' : "") + '<span class="chip ' + esc(a.status) + '">' + STATUS[a.status] + "</span>" +
      (a.answer ? " " + esc(a.answer) : a.status === "queued" ? " Waiting for the next research run." : "") + "</p>" +
      (a.leads.length ? '<p class="leads">' + a.leads.map(function (l) { return '<a href="#' + encodeURIComponent(l.id) + '">' + esc(shortName(l.name)) + "</a>"; }).join("") + "</p>" : "") + "</li>";
  }
  // A question about one person, asked from their screen.
  function talkRow(a, n) {
    return '<li class="ask' + (a.fresh ? " fresh" : "") + '"><p class="q">' + esc(a.ask) + '</p><p class="why">' + (a.fresh ? '<span class="chip new">New</span>' : "") + '<span class="chip ' + esc(a.status) + '">' + STATUS[a.status] + "</span>" +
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
  // Marks answers on screen as seen, keeping a "New" chip on them for this visit.
  function freshen(list) {
    var s = seenList() || [];
    list.forEach(function (a) { a.fresh = a.status === "done" && s.indexOf(a.id) < 0; });
    markSeen(list.filter(function (a) { return a.fresh; }).map(function (a) { return a.id; }));
    return list;
  }
  function drawAsks(asks, fresh) {
    var ul = document.getElementById("asks");
    if (!ul) return;
    freshen(asks);
    ul.innerHTML = asks.length ? asks.map(askRow).join("") : '<li class="why">Nothing asked yet.</li>';
    if (fresh && ul.firstChild && ul.firstChild.classList) ul.firstChild.classList.add("enter");
  }

  // Home: two big buttons, with what's waiting on each side.
  function home() {
    if (app.getAttribute("data-tab") !== "home") show('<h1 class="hello">CDF CRM</h1><p class="sub">Loading…</p>');
    app.setAttribute("data-tab", "home");
    Promise.all([load(), refreshAnswers()]).then(function (all) {
      var data = all[0];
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
        meter(done, left) + sampleNote() + '<div id="news">' + newsHtml() + "</div>" +
        '<nav class="bigs" aria-label="Sides">' + big("artists") + big("sponsors") + big("events") + "</nav>" +
        '<a class="ask-link" href="#ask"><span>Ask Claude</span><span class="why">Research a venue, a tour or a brand</span><b class="pop" id="askn" hidden></b></a>' +
        '<a class="link" href="#answers">All answers</a>' + alertsHtml());
      fillMeter();
      drawNews();
      wireAlerts();
    }).catch(failed);
  }

  // Every answered question, newest first, new ones marked.
  function answersScreen() {
    if (app.getAttribute("data-tab") !== "answers") show('<a class="back" href="#">‹ Home</a><h1>Answers</h1><p class="sub">Loading…</p>');
    app.setAttribute("data-tab", "answers");
    refreshAnswers().then(function (list) {
      var s = seenList() || [];
      var rows = list.map(function (a) {
        var fresh = s.indexOf(a.id) < 0;
        var href = a.dealId ? "#" + encodeURIComponent(a.dealId) : "#ask";
        var extra = a.rewrite ? " · New draft ready" : a.leads ? " · " + a.leads + (a.leads === 1 ? " new lead" : " new leads") : "";
        return '<li class="' + (fresh ? "fresh" : "") + '"><a href="' + href + '"><span class="name">' + esc(a.name ? shortName(a.name) : "Research") + (fresh ? NEW_DOT : "") +
          '</span><span class="why">' + esc(a.ask) + '</span><span class="ans clamp">' + esc((a.answer || "Answered") + extra) + "</span></a></li>";
      });
      var n = list.filter(function (a) { return s.indexOf(a.id) < 0; }).length;
      show('<a class="back" href="#">‹ Home</a><h1>Answers</h1><p class="sub">' + (n ? (n === 1 ? "1 new" : n + " new") + " · tap one to open it" : "Answers to your questions land here") + "</p>" +
        (rows.length ? '<ul class="list answers">' + rows.join("") + "</ul>" : clear("Nothing answered yet", "New answers come in a few times a day.", false)));
      markSeen(list.map(function (a) { return a.id; }));
      var foot = document.createElement("div");
      foot.className = "alerts";
      if (pushSub) {
        foot.innerHTML = '<p class="from">Alerts are on for this ' + esc(deviceLabel()) + '.</p><div class="pick"><button class="ghost" id="ptest" type="button">Send a test alert</button><button class="ghost" id="poff" type="button">Turn alerts off</button></div>';
      } else {
        foot.innerHTML = alertsHtml();
      }
      app.appendChild(foot);
      wireAlerts();
      var pt = document.getElementById("ptest"), po = document.getElementById("poff");
      if (pt) pt.onclick = function () {
        pt.disabled = true;
        api("push-test", { body: { subscription: pushSub.toJSON() } }).then(function () { pt.disabled = false; toast("Test alert sent", { ok: true }); })
          .catch(function (e) { pt.disabled = false; if (e.message !== "signed out") toast(e.message); });
      };
      if (po) po.onclick = function () {
        po.disabled = true;
        var sub = pushSub;
        api("push-unsubscribe", { body: { subscription: sub.toJSON() } }).then(function () { return sub.unsubscribe(); }).then(function () {
          pushSub = null; toast("Alerts are off on this device", { ok: true }); answersScreen();
        }).catch(function (e) { po.disabled = false; if (e.message !== "signed out") toast(e.message); });
      };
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
    Promise.all([load(place.sec === "open"), answersAt ? null : refreshAnswers()]).then(function (all) {
      var data = all[0];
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
        html += '<p class="sub">' + (done ? done + " done today" : "&nbsp;") + "</p>" + clear(EMPTY[place.sec][0], EMPTY[place.sec][1], true);
      } else {
        var SUB = {
          today: " to go",
          open: " open",
          inbox: " new · add, bench or archive",
          pitched: " pitched · replies first",
          bench: " on the bench",
          nearby: " new · pick what happens next",
          prospects: " new · pick what happens next",
        };
        // While the row just handled slides away, the count still includes it, then ticks down.
        var shown = rows.length !== found.length ? rows.length : found.length;
        html += '<p class="sub"><span class="num" id="count">' + shown + "</span>" + esc(SUB[place.sec]) + "</p>" + sampleNote() +
          (SWIPEABLE[place.sec] ? swipeLink(found.length) : "") +
          '<ul class="list">' + rows.map(place.sec === "open" ? openRow : isToday ? dealRow : suggestionRow).join("") + "</ul>";
      }
      show(html);
      slideOut(gone, still, function () { bump(document.getElementById("count"), found.length); var sw = document.getElementById("swn"); if (sw) sw.textContent = swipeCount(found.length); });
    }).catch(failed);
  }

  // Swipe deck: the same list, one card at a time. Right adds to deals, left archives,
  // up benches. Each choice waits a few seconds (Undo) before it is saved to HubSpot.
  var SWIPEABLE = { inbox: true, pitched: true, nearby: true, prospects: true };
  function swipeCount(n) { return n === 1 ? "1 card" : n + " cards"; }
  function swipeLink(n) {
    return '<a class="swipe" href="#' + curHash() + '/swipe"><span class="stack" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span><b>Swipe through them</b><span class="why" id="swn">' + swipeCount(n) + "</span></span>" +
      '<span class="big-go" style="position:static;font-size:28px" aria-hidden="true">›</span></a>';
  }
  var ACTS = {
    r: { op: "add", label: "Add to deals", hint: "ADD", toast: "Added to deals", fly: "fly-r" },
    l: { op: "archive", label: "Archive", hint: "ARCHIVE", toast: "Archived", fly: "fly-l" },
    u: { op: "bench", label: "Bench", hint: "BENCH", toast: "On the bench", fly: "fly-u" },
  };
  var pending = null; // { s, act, timer } waiting out its Undo time
  function commit(p) {
    clearTimeout(p.timer);
    if (pending === p) pending = null;
    var body = { dealId: p.s.id };
    if (p.act.op === "archive") body.confirmed = true;
    return fetch("/api/crm?op=" + p.act.op, { method: "POST", credentials: "same-origin", keepalive: true,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) return r.json().catch(function () { return {}; }).then(function (d) { throw new Error(friendly(d.error)); }); })
      .catch(function (e) {
        toast(shortName(p.s.name) + ": " + e.message);
        if (p.onFail) p.onFail();
      });
  }
  function flush() { return pending ? commit(pending) : Promise.resolve(); }
  window.addEventListener("pagehide", function () { if (pending) commit(pending); });

  var deckKeys = null;
  function deck() {
    var a = AREAS[place.area], x = sectionOf(place.area, place.sec);
    var head = '<a class="back" href="#' + curHash() + '">‹ ' + esc(x.label) + "</a><h1>" + esc(x.label) + "</h1>";
    var tab = curHash() + "/swipe";
    if (app.getAttribute("data-tab") !== tab) show(head + '<p class="sub">Loading…</p>');
    app.setAttribute("data-tab", tab);
    load().then(function (data) {
      var cards = pick(data, place.area, place.sec).slice();
      var total = cards.length, counts = { r: 0, l: 0, u: 0 }, busy = false;
      show(head + '<p class="sub" id="dleft"></p>' + sampleNote() +
        '<div class="dmeter" aria-hidden="true"><span><i></i></span><span><i></i></span><span><i></i></span><span><i></i></span></div>' +
        '<div class="deck" id="deck"></div><div id="dctl"></div>');
      var deckEl = document.getElementById("deck"), ctl = document.getElementById("dctl");

      function cardHtml(s, under) {
        var q = quick(s, false);
        return '<div class="card ' + place.area + (under ? " under" : "") + '"' + (under ? ' aria-hidden="true"' : "") + ">" +
          '<span class="kind">' + esc(x.label) + '</span><span class="hint"></span>' +
          '<span class="cname">' + esc(shortName(s.name)) + '</span><span class="cline">' + esc(lineFor(s)) + "</span>" +
          (q.length && !under ? '<p class="links quick">' + q.map(chip).join("") + "</p>" : "") + "</div>";
      }
      function progress() {
        var done = total - cards.length;
        document.getElementById("dleft").textContent = cards.length ? cards.length + " of " + total + " left" : "All " + total + " done";
        var frac = total ? done / total : 1;
        Array.prototype.forEach.call(app.querySelectorAll(".dmeter i"), function (b, k) {
          b.style.width = Math.max(0, Math.min(1, frac * 4 - k)) * 100 + "%";
        });
      }
      function finish() {
        var colors = ["#2D8FFF", "#9B5CFF", "#FF3DAE", "#E82424"], dots = "";
        for (var k = 0; k < 16; k++) {
          var ang = (k / 16) * Math.PI * 2, r = 110 + (k % 3) * 34;
          dots += '<i style="background:' + colors[k % 4] + ";--x:" + Math.round(Math.cos(ang) * r) + "px;--y:" + Math.round(Math.sin(ang) * r) + "px;animation-delay:" + (k % 4) * 0.04 + 's"></i>';
        }
        var parts = [counts.r ? counts.r + " added" : "", counts.u ? counts.u + " benched" : "", counts.l ? counts.l + " archived" : ""].filter(Boolean);
        deckEl.outerHTML = '<div class="fin"><div class="burst" aria-hidden="true">' + dots + "</div><b>" + (total ? "That's all of them" : "Nothing to swipe") + '</b><span class="why">' +
          esc(parts.length ? parts.join(", ") : x.sub) + '</span><a class="btn" href="#' + curHash() + '">Back to ' + esc(x.label) + "</a></div>";
        ctl.innerHTML = "";
        if (navigator.vibrate) navigator.vibrate([10, 40, 10]);
      }
      function draw(promoted) {
        progress();
        if (!cards.length) return finish();
        deckEl.innerHTML = (cards[1] ? cardHtml(cards[1], true) : "") + cardHtml(cards[0], false);
        ctl.innerHTML = '<div class="dpick"><button class="ghost" type="button" data-k="l">Archive</button><button class="ghost" type="button" data-k="u">Bench</button>' +
          '<button class="btn" type="button" data-k="r">Add to deals</button></div>' +
          '<a class="link dopen" href="#' + encodeURIComponent(cards[0].id) + '">Open ' + esc(shortName(cards[0].name)) + " to write to them</a>";
        Array.prototype.forEach.call(ctl.querySelectorAll("[data-k]"), function (b) { b.onclick = function () { go(b.getAttribute("data-k")); }; });
        var top = deckEl.querySelector(".card:not(.under)");
        if (promoted) top.classList.add("promote");
        drag(top);
      }
      function go(k) {
        if (busy || !cards.length) return;
        busy = true;
        var act = ACTS[k], s = cards[0], top = deckEl.querySelector(".card:not(.under)");
        if (pending) commit(pending);
        if (navigator.vibrate) navigator.vibrate(8);
        top.classList.remove("drag");
        top.classList.add(act.fly);
        counts[k]++;
        var p = { s: s, act: act };
        p.onFail = function () { putBack(p, k); };
        p.timer = setTimeout(function () { commit(p); }, 4000);
        pending = p;
        toast(act.toast + ": " + shortName(s.name), { ok: true, ms: 4000, undo: function () {
          if (pending !== p) return;
          clearTimeout(p.timer); pending = null; putBack(p, k);
        } });
        setTimeout(function () { cards.shift(); busy = false; draw(true); }, 280);
      }
      function putBack(p, k) {
        if (app.getAttribute("data-tab") !== tab) return;
        if (!deckEl.isConnected) { deckEl = document.createElement("div"); deckEl.className = "deck"; deckEl.id = "deck"; var fin = app.querySelector(".fin"); if (fin) fin.replaceWith(deckEl); }
        counts[k] = Math.max(0, counts[k] - 1);
        cards.unshift(p.s);
        draw();
        var top = deckEl.querySelector(".card:not(.under)");
        if (top) top.classList.add("back-in");
      }
      function drag(card) {
        if (!card) return;
        var hint = card.querySelector(".hint"), sx = 0, sy = 0, dx = 0, dy = 0, down = false, moving = false;
        card.addEventListener("pointerdown", function (e) { if (busy) return; down = true; moving = false; sx = e.clientX; sy = e.clientY; dx = dy = 0; });
        card.addEventListener("pointermove", function (e) {
          if (!down) return;
          dx = e.clientX - sx; dy = e.clientY - sy;
          if (!moving && Math.abs(dx) + Math.abs(dy) > 8) {
            moving = true; card.classList.add("drag");
            try { card.setPointerCapture(e.pointerId); } catch (err) {}
          }
          if (!moving) return;
          var up = dy < -40 && Math.abs(dy) > Math.abs(dx);
          card.style.transform = "translate(" + dx + "px," + Math.min(0, dy) * (up ? 1 : 0.25) + "px) rotate(" + dx / 18 + "deg)";
          var k = up ? "u" : dx > 40 ? "r" : dx < -40 ? "l" : "";
          hint.textContent = k ? ACTS[k].hint : "";
          hint.style.opacity = k ? Math.min(1, Math.max(Math.abs(dx), -dy) / 110) : 0;
        });
        function end() {
          if (!down) return;
          down = false;
          if (!moving) return;
          var up = dy < -90 && Math.abs(dy) > Math.abs(dx);
          var k = up ? "u" : dx > 100 ? "r" : dx < -100 ? "l" : "";
          if (k) { go(k); return; }
          card.classList.remove("drag");
          card.style.transform = "";
          hint.style.opacity = 0;
        }
        card.addEventListener("pointerup", end);
        card.addEventListener("pointercancel", end);
        // A drag that ends on a link doesn't open it.
        card.addEventListener("click", function (e) { if (moving) { e.preventDefault(); e.stopPropagation(); } }, true);
      }
      if (deckKeys) document.removeEventListener("keydown", deckKeys);
      deckKeys = function (e) {
        if (app.getAttribute("data-tab") !== tab || /INPUT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
        var k = { ArrowRight: "r", ArrowLeft: "l", ArrowUp: "u" }[e.key];
        if (k) { e.preventDefault(); go(k); }
      };
      document.addEventListener("keydown", deckKeys);
      draw();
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
  function backHash() { return curHash() + (place.swipe ? "/swipe" : ""); }
  function backLink() {
    var x = place.area && place.sec ? sectionOf(place.area, place.sec) : null;
    return x ? '<a class="back" href="#' + backHash() + '">‹ ' + esc(x.label) + "</a>" : '<a class="back" href="#">‹ Home</a>';
  }
  function goBack() { location.hash = backHash(); }

  function talk0(d) {
    var s = seenList() || [];
    return (d.asks || []).filter(function (a) { return a.status === "done" && s.indexOf(a.id) < 0; });
  }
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

      var newHere = talk0(d).length;
      var top = backLink() + "<h1>" + esc(shortName(deal.name)) + "</h1>" +
        (newHere ? '<a class="news slim" href="#" id="tonew"><span class="pulse" aria-hidden="true"></span><span><b>' + (newHere === 1 ? "New answer below" : newHere + " new answers below") + "</b></span></a>" : "") +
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
        justDone = place.swipe ? null : { hash: curHash(), id: deal.id, row: row };
        toast(msg, { ok: true });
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
      var talk = freshen(d.asks || []);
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
      var tonew = document.getElementById("tonew");
      if (tonew) tonew.onclick = function (ev) { ev.preventDefault(); var f = document.querySelector("#talk .fresh"); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); };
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
      place = { area: "", sec: "", swipe: false };
      return api("me").then(function (me) { gm = me.gmail || gm; home(); }).catch(failed);
    }
    if (OLD[h]) { location.replace("#" + OLD[h]); return; }
    var depth = depthOf(h);
    navDir = depth > lastDepth ? "fwd" : depth < lastDepth ? "bk" : "";
    lastDepth = depth;
    if (!h) { place = { area: "", sec: "", swipe: false }; return home(); }
    if (h === "ask") return askTab();
    if (h === "answers") return answersScreen();
    var m = /^(artists|sponsors|events)(?:\/([a-z]+))?(?:\/(swipe))?$/.exec(h);
    if (m) {
      if (m[2] && !sectionOf(m[1], m[2])) { location.replace("#" + m[1]); return; }
      if (m[3] && !SWIPEABLE[m[2]]) { location.replace("#" + m[1] + "/" + m[2]); return; }
      place = { area: m[1], sec: m[2] || "", swipe: !!m[3] };
      return place.swipe ? deck() : place.sec ? section() : area();
    }
    return person(h);
  }

  // Check for new answers when the app comes back to the front, and every few minutes while open.
  function recheck() {
    if (document.hidden || !answersAt || Date.now() - answersAt < 60000) return;
    refreshAnswers().then(function () { drawNews(); }).catch(function () {});
  }
  document.addEventListener("visibilitychange", recheck);
  setInterval(recheck, 5 * 60000);

  // A swipe still inside its Undo time is saved before the next screen loads.
  window.addEventListener("hashchange", function () { if (pending) flush().then(route); else route(); });
  api("me").then(function (me) {
    demo = me.demo;
    gm = me.gmail || gm;
    sig = me.signature || null;
    pushCfg = me.push || {};
    if (!me.configured) return signIn(true);
    if (!me.signedIn) return signIn(false);
    startPush().then(function () { if (!location.hash.replace("#", "")) drawAlerts(); });
    route();
  }).catch(failed);
})();
