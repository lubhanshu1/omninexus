"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";

type Health = {
  state: "checking" | "online" | "offline";
  message: string;
  latency: number | null;
  payload: Record<string, unknown> | null;
};

const initial: Health = {
  state: "checking",
  message: "Checking the server connection…",
  latency: null,
  payload: null,
};

export function useApiHealth(endpoint: "health" | "system/status" = "health") {
  const [health, setHealth] = useState<Health>(initial);
  const [busy, setBusy] = useState(false);
  const run = useRef<() => Promise<void>>(async () => {});
  const recheck = useCallback(() => run.current(), []);

  useEffect(() => {
    let active: AbortController | null = null;
    let timer: number | undefined;
    let failures = 0;
    let stopped = false;

    function schedule(ms: number) {
      window.clearTimeout(timer);
      if (!stopped && navigator.onLine && !document.hidden) {
        timer = window.setTimeout(check, ms);
      }
    }

    function pause() {
      window.clearTimeout(timer);
      active?.abort();
      active = null;
      setBusy(false);
    }

    function disconnected() {
      pause();
      setHealth({ ...initial, state: "offline", message: "Your device is offline. Reconnecting when the network returns." });
    }

    async function check() {
      if (active || stopped || document.hidden) return;
      if (!navigator.onLine) return disconnected();
      window.clearTimeout(timer);
      const controller = new AbortController();
      active = controller;
      const start = performance.now();
      setBusy(true);
      const slow = window.setTimeout(() => {
        if (active !== controller) return;
        setHealth(previous => previous.state === "checking"
          ? { ...initial, message: "Server is taking longer than usual. We’ll retry automatically." }
          : previous);
      }, 4000);
      const timeout = window.setTimeout(() => controller.abort(), 25000);
      let delay = 60000;
      let problem = "Can’t reach the server.";
      try {
        const response = await fetch(apiUrl("/api/v1/" + endpoint), {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 503) {
          const error = await response.json().catch(() => null);
          problem = error?.status === "starting"
            ? "The database is starting."
            : error?.detail === "Database unavailable." ? "Database unavailable." : "Service temporarily unavailable.";
          throw new Error(problem);
        }
        if (!response.ok) {
          problem = "Server returned HTTP " + response.status + ".";
          throw new Error(problem);
        }
        problem = "The server did not return a valid health check.";
        const data = await response.json();
        const ready = endpoint === "health"
          ? ["healthy", "ok"].includes(data?.status) && (!data.database || data.database === "online")
          : data?.status === "online" && data?.checks?.database_query === true;
        if (!ready) {
          if (data?.status === "degraded" || data?.database === "offline") problem = "Database unavailable.";
          throw new Error(problem);
        }
        if (active !== controller || controller.signal.aborted) return;
        failures = 0;
        setHealth({
          state: "online", message: "OmniNexus API connected",
          latency: Math.round(performance.now() - start), payload: data,
        });
      } catch {
        if (active !== controller) return;
        failures += 1;
        delay = Math.min(30000, 3000 * 2 ** Math.min(failures - 1, 4));
        if (controller.signal.aborted) problem = "The server is slow to respond.";
        setHealth({
          ...initial,
          state: failures < (controller.signal.aborted ? 3 : 2) ? "checking" : "offline",
          message: problem + " Retrying automatically.",
        });
      } finally {
        window.clearTimeout(slow);
        window.clearTimeout(timeout);
        if (active === controller) {
          active = null;
          setBusy(false);
          schedule(delay);
        }
      }
    }

    function visibility() {
      if (document.hidden) pause();
      else void check();
    }

    run.current = check;
    window.addEventListener("online", check);
    window.addEventListener("offline", disconnected);
    document.addEventListener("visibilitychange", visibility);
    void check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      active?.abort();
      active = null;
      window.removeEventListener("online", check);
      window.removeEventListener("offline", disconnected);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [endpoint]);

  return { ...health, busy, recheck };
}
