const cacheName = "homedue-shell-1";
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.add("/offline.html"))),
);
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate" && e.request.method === "GET")
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
self.addEventListener("push", (event) => {
  const id = event.data?.text() ?? "";
  event.waitUntil(
    self.registration.showNotification("HomeDue", {
      body: "You have a reminder. Open HomeDue to review it.",
      tag: /^[0-9a-f-]{36}$/i.test(id) ? "due-" + id : "homedue",
      icon: "/home-192.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/"));
});
