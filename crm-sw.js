// CDF CRM service worker: shows push alerts for new answers and keeps the app icon count.
// Lives at the site root so it can cover /crm. It caches no pages.
"use strict";

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

var COUNT = "/crm-badge-count";
function getCount() {
  return caches.open("crm-badge").then(function (c) { return c.match(COUNT); })
    .then(function (r) { return r ? r.text() : "0"; }).then(function (t) { return Number(t) || 0; });
}
function setCount(n) {
  return caches.open("crm-badge").then(function (c) { return c.put(COUNT, new Response(String(n))); }).then(function () {
    var nav = self.navigator;
    if (!nav || !nav.setAppBadge) return;
    return (n ? nav.setAppBadge(n) : nav.clearAppBadge()).catch(function () {});
  });
}

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(getCount().then(function (n) {
    return setCount(n + (Number(d.count) || 0));
  }).then(function () {
    return self.registration.showNotification(d.title || "CDF CRM", {
      body: d.body || "",
      tag: d.tag || "crm-answer",
      icon: "/favicon-192.png",
      data: { url: d.url || "/crm#answers" },
    });
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || "/crm#answers", self.location.origin);
  if (url.origin !== self.location.origin || url.pathname.indexOf("/crm") !== 0) url = new URL("/crm#answers", self.location.origin);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (new URL(c.url).pathname.indexOf("/crm") === 0) {
        return c.focus().then(function (w) { return (w || c).navigate ? (w || c).navigate(url.href) : null; }).catch(function () { return self.clients.openWindow(url.href); });
      }
    }
    return self.clients.openWindow(url.href);
  }));
});

// The app tells the worker the real number of unread answers whenever it opens.
self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "badge") e.waitUntil(setCount(Number(e.data.count) || 0));
});
