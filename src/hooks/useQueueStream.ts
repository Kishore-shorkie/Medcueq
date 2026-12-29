"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { QueueSnapshot } from "@/lib/types";
import type { QueueEvent } from "@/lib/events";

interface UseQueueStreamOptions {
  onEvent?: (event: QueueEvent) => void;
}

export function useQueueStream(options?: UseQueueStreamOptions) {
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onEventRef = useRef(options?.onEvent);
  onEventRef.current = options?.onEvent;
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }
    refreshInFlightRef.current = true;
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load queue state");
      const data = (await res.json()) as QueueSnapshot;
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection error");
    } finally {
      refreshInFlightRef.current = false;
      setLoading(false);
      if (refreshQueuedRef.current) {
        refreshQueuedRef.current = false;
        void refresh();
      }
    }
  }, []);

  useEffect(() => {
    refresh();

    let source: EventSource | null = null;
    try {
      source = new EventSource("/api/stream");
      source.onopen = () => setConnected(true);
      source.onerror = () => setConnected(false);
      source.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as Omit<Partial<QueueEvent>, "type"> & {
            type: string;
          };
          if (parsed.type === "connected") {
            setConnected(true);
            return;
          }
          refresh();
          if (onEventRef.current) {
            onEventRef.current(parsed as QueueEvent);
          }
        } catch {
          // Ignore malformed event
        }
      };
    } catch {
      setConnected(false);
    }

    // Fallback poll so views stay fresh even if SSE drops
    const interval = setInterval(refresh, 5000);

    return () => {
      source?.close();
      clearInterval(interval);
    };
  }, [refresh]);

  return { snapshot, loading, connected, error, refresh };
}
