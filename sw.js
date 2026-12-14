// Watchtower service worker — push, notification taps, offline shell, and updates.
// Release checklist: bump VERSION here AND APP_VERSION in index.html, then deploy both.
const VERSION = "2026.12.14-3";
const CACHE = "watchtower-" + VERSION;
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png", "/favicon.svg", "/favicon-32.png"];

self.addEventListener("install", (e) => {
  // Wait for the page to say SKIP_WAITING, so an update never swaps in under you.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "GET_VERSION" && e.ports && e.ports[0]) e.ports[0].postMessage(VERSION);
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

// Only cache static same-origin assets. Never touch navigations or /.auth/* —
// intercepting those breaks the Entra sign-in cookie flow and causes login loops.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") return;
  if (url.pathname.startsWith("/.auth") || url.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});

// A push arrived — show the notification.
self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch (_) {
    data = { title: "Watchtower", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(Promise.all([
    // tell any open Watchtower page so it refreshes right away
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: "push", alertId: data.alertId || null }))),
    self.registration.showNotification(data.title || "Watchtower", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.alertId || "watchtower",
      data: { alertId: data.alertId || null },
    }),
  ]));
});

// Tapped a notification — focus the app (or open it).
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) return c.focus();
      if (clients.openWindow) return clients.openWindow("/");
    })
  );
});
