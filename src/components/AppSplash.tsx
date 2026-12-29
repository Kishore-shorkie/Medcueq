"use client";

import { useEffect, useState } from "react";

const SPLASH_SESSION_KEY = "medcueq_splash_seen";
const MIN_REVEAL_MS = 2050;
const REDUCED_REVEAL_MS = 250;
const EXIT_DURATION_MS = 520;

export function AppSplash() {
  const [phase, setPhase] = useState<"visible" | "exiting" | "done">("visible");

  useEffect(() => {
    try {
      if (window.self !== window.top) {
        setPhase("done");
        return;
      }
      if (window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1") {
        setPhase("done");
        return;
      }
    } catch {
      // Ignore storage/frame access restrictions
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const minDelay = prefersReduced ? REDUCED_REVEAL_MS : MIN_REVEAL_MS;
    const startTime = performance.now();
    let appReady = document.readyState === "complete";
    let revealElapsed = false;
    let exited = false;
    let exitTimer: number | undefined;
    let unmountTimer: number | undefined;

    const triggerExit = () => {
      if (exited || !appReady || !revealElapsed) return;
      exited = true;
      try {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
      } catch {
        // Ignore storage errors
      }
      setPhase("exiting");
      unmountTimer = window.setTimeout(
        () => setPhase("done"),
        prefersReduced ? 50 : EXIT_DURATION_MS
      );
    };

    const onLoad = () => {
      appReady = true;
      triggerExit();
    };

    if (!appReady) {
      window.addEventListener("load", onLoad, { once: true });
    }

    const remaining = Math.max(0, minDelay - (performance.now() - startTime));
    exitTimer = window.setTimeout(() => {
      revealElapsed = true;
      triggerExit();
    }, remaining);

    return () => {
      window.removeEventListener("load", onLoad);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
      if (unmountTimer !== undefined) window.clearTimeout(unmountTimer);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      role="status"
      aria-label="Loading MedcueQ"
      aria-live="polite"
      className={`medcueq-splash ${
        phase === "exiting" ? "medcueq-splash--exiting" : ""
      }`}
    >
      {/* Pixel-exact 1312×1199 transparent PNG layers extracted directly from original logo */}
      <div className="medcueq-splash__stage">
        {/* Layer 1: Original blue medical cross */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/splash-layer-cross.png"
          alt=""
          aria-hidden="true"
          className="medcueq-splash__layer medcueq-splash__cross"
          draggable={false}
          decoding="sync"
          fetchPriority="high"
        />
        {/* Layer 2: Original navy M + blue-to-cyan Q ring */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/splash-layer-mq.png"
          alt=""
          aria-hidden="true"
          className="medcueq-splash__layer medcueq-splash__mq"
          draggable={false}
          decoding="sync"
          fetchPriority="high"
        />
        {/* Layer 3: Original mint-green token */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/splash-layer-token.png"
          alt="MedcueQ"
          className="medcueq-splash__layer medcueq-splash__token"
          draggable={false}
          decoding="sync"
          fetchPriority="high"
        />
      </div>
    </div>
  );
}
