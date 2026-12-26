"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { formatMinutes, playCallChime } from "@/lib/utils";

export default function DisplayBoardPage() {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastAnnouncement, setLastAnnouncement] = useState<{
    tokenNumber: string;
    cabin: string;
    departmentName: string;
    priority: string;
  } | null>(null);
  const [clock, setClock] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { snapshot, connected } = useQueueStream({
    onEvent: (event) => {
      if (event.type === "token_called" && event.tokenNumber) {
        const urgent = event.priority === "emergency";
        setLastAnnouncement({
          tokenNumber: event.tokenNumber,
          cabin: event.cabin || "Reception",
          departmentName: event.departmentName || "",
          priority: event.priority || "normal",
        });
        if (soundEnabled) {
          playCallChime(urgent);
        }
      }
    },
  });

  useEffect(() => {
    const updateClock = () => {
      setClock(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!lastAnnouncement) return;
    const t = setTimeout(() => setLastAnnouncement(null), 9000);
    return () => clearTimeout(t);
  }, [lastAnnouncement]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const activeCalls = snapshot?.activeCalls ?? [];
  const waitingUpNext = (snapshot?.waitingTokens ?? []).slice(0, 8);
  const emergencyActive = activeCalls.some((t) => t.priority === "emergency");

  return (
    <div className="min-h-screen bg-[var(--display-bg)] text-white flex flex-col">
      {/* Top Signage Bar */}
      <header className="flex items-center justify-between border-b border-teal-900/70 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300 hover:bg-teal-500/30"
            title="Back to hub"
          >
            <Activity className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              MediCueQ Live Queue Board
            </h1>
            <p className="text-xs text-teal-200/70">
              City Care Outpatient Hospital
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playCallChime(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-800 bg-[var(--display-surface)] px-3 py-2 text-xs font-semibold text-teal-100 hover:bg-teal-900/60 cursor-pointer"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-4 w-4 text-teal-300" />
                Chime on
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4 text-slate-400" />
                Muted
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-800 bg-[var(--display-surface)] px-3 py-2 text-xs font-semibold text-teal-100 hover:bg-teal-900/60 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? "Exit" : "Fullscreen"}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-2 rounded-lg bg-[var(--display-surface)] px-3.5 py-2 text-sm font-bold text-teal-50 tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {clock}
          </div>
        </div>
      </header>

      {/* Emergency Banner */}
      {emergencyActive && (
        <div className="flex items-center justify-center gap-2 bg-orange-600 px-4 py-2 text-sm font-bold text-white">
          <AlertTriangle className="h-4 w-4" />
          <span>Emergency triage is active — urgent tokens are prioritized first.</span>
        </div>
      )}

      {/* Fresh Call Announcement Banner */}
      {lastAnnouncement && (
        <div
          className={`mx-6 mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-6 py-4 ${
            lastAnnouncement.priority === "emergency"
              ? "border-orange-400 bg-orange-500/20 animate-urgent-pulse"
              : "border-teal-400 bg-teal-500/20 animate-call-pulse"
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-teal-200">
              Now calling
            </p>
            <p className="text-4xl font-extrabold tracking-tight tabular-nums text-white sm:text-5xl">
              {lastAnnouncement.tokenNumber}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-teal-100 sm:text-2xl">
              Please proceed to {lastAnnouncement.cabin}
            </p>
            <p className="text-sm text-teal-200/80">
              {lastAnnouncement.departmentName}
            </p>
          </div>
        </div>
      )}

      {/* Main Board Grid */}
      <main className="flex-1 grid gap-6 p-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Now Serving / Calling */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-teal-100">
              Now calling &amp; serving
            </h2>
            <span className="text-xs font-medium text-teal-300/80 tabular-nums">
              {activeCalls.length} active cabins
            </span>
          </div>

          {activeCalls.length === 0 ? (
            <div className="rounded-2xl border border-teal-900 bg-[var(--display-surface)] p-16 text-center">
              <p className="text-xl font-semibold text-teal-100">
                Waiting for the next cabin call
              </p>
              <p className="mt-2 text-sm text-teal-200/70">
                Open the Doctor Console to call the next patient in queue.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {activeCalls.map((t) => {
                const isFresh = lastAnnouncement?.tokenNumber === t.tokenNumber;
                const isEmergency = t.priority === "emergency";
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-6 transition-all ${
                      isEmergency
                        ? "border-orange-400/70 bg-orange-950/40"
                        : t.status === "calling"
                        ? "border-teal-400/70 bg-[var(--display-surface)]"
                        : "border-teal-900/90 bg-[var(--display-surface)]/80"
                    } ${isFresh ? "animate-call-pulse" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="rounded-md px-2.5 py-0.5 text-xs font-bold text-white"
                        style={{ backgroundColor: t.departmentColor }}
                      >
                        {t.departmentName}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          isEmergency
                            ? "text-orange-300"
                            : t.status === "calling"
                            ? "text-teal-300"
                            : "text-emerald-300"
                        }`}
                      >
                        {isEmergency
                          ? "Emergency"
                          : t.status === "calling"
                          ? "Calling now"
                          : "In cabin"}
                      </span>
                    </div>

                    <p className="mt-5 text-6xl font-extrabold tracking-tight text-white tabular-nums xl:text-7xl">
                      {t.tokenNumber}
                    </p>

                    <div className="mt-5 flex items-end justify-between border-t border-teal-900/80 pt-4">
                      <div>
                        <p className="text-lg font-bold text-teal-100">
                          {t.cabin || "Counter"}
                        </p>
                        <p className="text-xs text-teal-200/70">
                          {t.doctorName || "Assigned doctor"}
                        </p>
                      </div>
                      <p className="text-xs text-teal-300/70">{t.floor}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Up Next Queue */}
        <section className="rounded-2xl border border-teal-900/80 bg-[var(--display-surface)]/80 p-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-teal-900/80 pb-3.5">
            <h2 className="text-base font-bold text-teal-100">Up next</h2>
            <span className="text-xs font-medium text-teal-300/80 tabular-nums">
              {snapshot?.stats.waiting ?? 0} total waiting
            </span>
          </div>

          {waitingUpNext.length === 0 ? (
            <p className="py-12 text-center text-sm text-teal-200/70">
              No patients currently waiting.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-teal-900/60 flex-1">
              {waitingUpNext.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-2xl font-extrabold tabular-nums ${
                          t.priority === "emergency"
                            ? "text-orange-400"
                            : "text-white"
                        }`}
                      >
                        {t.tokenNumber}
                      </span>
                      {t.priority !== "normal" && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            t.priority === "emergency"
                              ? "bg-orange-500/25 text-orange-200"
                              : "bg-amber-500/25 text-amber-200"
                          }`}
                        >
                          {t.priority === "emergency" ? "Emergency" : "Priority"}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-teal-200/70">
                      {t.departmentName} · {t.cabin || "Next cabin"}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-teal-300 tabular-nums">
                    {t.priority === "emergency"
                      ? "Next"
                      : formatMinutes(t.estimatedWaitMin)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-teal-900/80 pt-3 text-xs text-teal-200/70">
            <span>Track on phone: /track</span>
            <Link
              href="/"
              className="inline-flex items-center gap-1 font-semibold text-teal-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Exit board
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
