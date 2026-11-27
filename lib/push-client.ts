type PushConfiguration = {
  configured: boolean;
  publicKey: string | null;
};

async function responseMessage(response: Response, fallback: string) {
  const result = await response.json().catch(() => ({})) as { message?: string };
  return result.message ?? fallback;
}

function applicationServerKey(publicKey: string) {
  const padding = "=".repeat((4 - publicKey.length % 4) % 4);
  const base64 = (publicKey + padding).replace(/-/g, "+").replace(/_/g, "/");
  const decoded = window.atob(base64);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) {
    bytes[index] = decoded.charCodeAt(index);
  }
  return bytes;
}

async function registration() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

async function configuration() {
  const response = await fetch("/api/push/subscriptions", { cache: "no-store" });
  if (!response.ok) throw new Error(await responseMessage(response, "Unable to load comment alerts."));
  return await response.json() as PushConfiguration;
}

async function saveSubscription(subscription: PushSubscription) {
  const response = await fetch("/api/push/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  if (!response.ok) throw new Error(await responseMessage(response, "Unable to enable comment alerts."));
}

export function supportsPushNotifications() {
  return typeof window !== "undefined"
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

export async function currentPushSubscription() {
  if (!supportsPushNotifications()) return null;
  const serviceWorker = await registration();
  return serviceWorker.pushManager.getSubscription();
}

export async function syncPushSubscription() {
  const settings = await configuration();
  if (!settings.configured || !settings.publicKey) {
    return { configured: false, subscribed: false };
  }

  const subscription = await currentPushSubscription();
  if (subscription) await saveSubscription(subscription);
  return { configured: true, subscribed: Boolean(subscription) };
}

export async function enablePushNotifications() {
  // Mobile browsers require the permission request to begin directly from the tap.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  const settings = await configuration();
  if (!settings.configured || !settings.publicKey) {
    throw new Error("Comment alerts are not configured.");
  }

  const serviceWorker = await registration();
  const existing = await serviceWorker.pushManager.getSubscription();
  const subscription = existing ?? await serviceWorker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(settings.publicKey),
  });

  try {
    await saveSubscription(subscription);
  } catch (error) {
    if (!existing) await subscription.unsubscribe();
    throw error;
  }
}

export async function disablePushNotifications() {
  const subscription = await currentPushSubscription();
  if (!subscription) return;

  const response = await fetch("/api/push/subscriptions", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  if (!response.ok) throw new Error(await responseMessage(response, "Unable to disable comment alerts."));
  await subscription.unsubscribe();
}
