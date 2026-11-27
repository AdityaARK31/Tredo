"use client";

import { useCallback, useEffect, useState } from "react";
import { FiBell } from "react-icons/fi";
import { toast } from "react-toastify";
import {
  disablePushNotifications,
  enablePushNotifications,
  supportsPushNotifications,
  syncPushSubscription,
} from "@/lib/push-client";

type AlertStatus = "checking" | "signed-out" | "needs-https" | "needs-home-screen" | "unsupported" | "unavailable" | "blocked" | "disabled" | "enabled" | "working";
type SessionResponse = { user: { email: string } | null };

export default function CommentNotifications() {
  const [status, setStatus] = useState<AlertStatus>("checking");

  const refreshStatus = useCallback(async () => {
    setStatus("checking");
    try {
      const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" });
      const session = await sessionResponse.json() as SessionResponse;
      if (!session.user) {
        setStatus("signed-out");
        return;
      }
      if (!window.isSecureContext) {
        setStatus("needs-https");
        return;
      }
      const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (isAppleMobile && !window.matchMedia("(display-mode: standalone)").matches
          && !(navigator as Navigator & { standalone?: boolean }).standalone) {
        setStatus("needs-home-screen");
        return;
      }
      if (!supportsPushNotifications()) {
        setStatus("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setStatus("blocked");
        return;
      }

      const result = await syncPushSubscription();
      setStatus(result.configured ? (result.subscribed ? "enabled" : "disabled") : "unavailable");
    } catch {
      setStatus("unavailable");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshStatus();
    window.addEventListener("tredo-auth-changed", refreshStatus);
    return () => window.removeEventListener("tredo-auth-changed", refreshStatus);
  }, [refreshStatus]);

  const toggleAlerts = async () => {
    const disabling = status === "enabled";
    setStatus("working");
    try {
      if (disabling) {
        await disablePushNotifications();
        setStatus("disabled");
        toast.success("Comment alerts disabled.");
      } else {
        await enablePushNotifications();
        setStatus("enabled");
        toast.success("Comment alerts enabled.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update comment alerts.");
      await refreshStatus();
    }
  };

  if (status === "signed-out") {
    return <p className="mt-6 text-sm text-neutral-500">Sign in to enable comment alerts on this phone.</p>;
  }
  if (status === "needs-https") {
    return <p className="mt-6 text-sm text-neutral-500">Open Tredo over HTTPS to enable phone alerts. Your phone needs a secure connection for notifications.</p>;
  }
  if (status === "needs-home-screen") {
    return <p className="mt-6 text-sm text-neutral-500">On iOS or iPadOS 16.4 or later, use Share → Add to Home Screen, then open Tredo from that icon to enable alerts.</p>;
  }
  if (status === "unsupported") {
    return <p className="mt-6 text-sm text-neutral-500">Comment alerts are unavailable in this browser.</p>;
  }
  if (status === "unavailable") {
    return <p className="mt-6 text-sm text-neutral-500">Comment alerts are currently unavailable.</p>;
  }
  if (status === "blocked") {
    return <p className="mt-6 text-sm text-neutral-500">Enable notifications in your phone settings to receive comment alerts.</p>;
  }

  return (
    <div className="mt-6 border-t border-black/10 pt-5">
      <p className="text-sm leading-6 text-neutral-600">
        Get phone alerts when another customer comments on a product you have commented on.
      </p>
      <button
        type="button"
        onClick={() => void toggleAlerts()}
        disabled={status === "checking" || status === "working"}
        className="mt-3 inline-flex items-center gap-2 border border-black px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] transition-colors hover:bg-black hover:text-white disabled:cursor-wait disabled:opacity-50"
      >
        <FiBell aria-hidden="true" />
        {status === "enabled" ? "Disable alerts" : status === "working" ? "Please wait..." : "Enable alerts"}
      </button>
    </div>
  );
}
