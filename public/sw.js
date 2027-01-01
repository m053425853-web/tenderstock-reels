// Shows push alerts, and a short notice when a page is opened offline.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || "TenderStock Reels", { body: d.body, data: { url: d.url }, icon: "/icons/icon-192.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data.url || "/"));
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TenderStock Reels</title><body style="background:#121110;color:#f6f2ea;font:18px system-ui;display:grid;place-content:center;min-height:90vh;text-align:center"><p dir="rtl">אין חיבור לאינטרנט</p><p>You are offline</p><p dir="rtl">لا يوجد اتصال بالإنترنت</p><p><a style="color:#ff8a54" href="">↻</a></p>',
    { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
