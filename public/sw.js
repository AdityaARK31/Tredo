self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  event.waitUntil(self.registration.showNotification(payload.title || "Tredo", {
    body: payload.body || "A new product comment was posted.",
    tag: payload.tag || "tredo-comment",
    data: { url: payload.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || "/", self.location.origin);
  const safeUrl = destination.origin === self.location.origin ? destination.href : self.location.origin;

  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
    const existing = windows.find((client) => client.url === safeUrl);
    if (existing) return existing.focus();
    if (windows[0]) {
      await windows[0].navigate(safeUrl);
      return windows[0].focus();
    }
    return clients.openWindow(safeUrl);
  }));
});
