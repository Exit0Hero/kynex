/*
 * Kynex background file for notifications. The browser runs it even when Kynex is closed.
 * It only shows messages and opens the app when one is tapped. It keeps no copies of pages and does not touch
 * any request, so it can never show an old version of the app.
 *
 * The words come from the server and are written for a locked screen (artifacts/api-server/src/notify/templates.ts).
 */
/* global self, clients */

const FALLBACK = { title: "Kynex", body: "Open Kynex to see what is new.", link: "/" };

/** Pages of our own only. */
const ownPage = (link) => (typeof link === "string" && /^\/(?![/\\])/.test(link) ? link : "/");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = FALLBACK;
  try {
    if (event.data) message = { ...FALLBACK, ...event.data.json() };
  } catch {
    // Unreadable: still show something. A push that shows nothing can make the browser take the permission away.
  }
  const badge = self.navigator.setAppBadge && Number.isInteger(message.count) ? self.navigator.setAppBadge(message.count).catch(() => {}) : undefined;
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(String(message.title), {
        body: String(message.body),
        icon: "/icon-192.png",
        lang: message.lang === "hi" ? "hi" : "en",
        // The same message sent twice replaces itself instead of showing twice.
        tag: String(message.id ?? "kynex"),
        data: { id: message.id, link: ownPage(message.link) },
      }),
      badge,
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  const { id, link } = event.notification.data ?? {};
  event.notification.close();
  event.waitUntil(
    (async () => {
      if (id) {
        await fetch("/api/me/notifications/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: [id] }) }).catch(() => {});
      }
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const page = open.find((c) => new URL(c.url).origin === self.location.origin);
      // Kynex is already open: bring it forward and let the app decide. It never leaves an exercise session by itself.
      if (page) {
        page.postMessage({ type: "kynex-open", link: ownPage(link) });
        return page.focus();
      }
      return self.clients.openWindow(ownPage(link));
    })(),
  );
});

/** The browser changed this device's address: save the new one, if someone is still signed in. */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const key = event.oldSubscription?.options?.applicationServerKey;
      const next = event.newSubscription ?? (key ? await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }) : null);
      if (!next) return;
      const { endpoint, keys } = next.toJSON();
      await fetch("/api/me/notification-devices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint, p256dh: keys.p256dh, auth: keys.auth }) });
    })().catch(() => {}),
  );
});
