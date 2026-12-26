"use client";

import { useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  SkipForward,
  UserCheck,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useQueueStream } from "@/hooks/useQueueStream";
import type { DoctorStatus } from "@/lib/types";
import {
  DOCTOR_STATUS_META,
  formatTime,
  minutesSince,
  PRIORITY_META,
} from "@/lib/utils";

export default function ConsolePage() {
  const { snapshot, connected, refresh } = useQueueStream();
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const doctors = snapshot?.doctors ?? [];
  const activeDoctor =
    doctors.find((d) => d.id === selectedDoctorId) ?? doctors[0] ?? null;

  const currentToken = activeDoctor?.currentToken ?? null;

  const queueForDoctor = useMemo(() => {
    if (!snapshot || !activeDoctor) return [];
    return snapshot.waitingTokens.filter(
      (t) =>
        t.departmentId === activeDoctor.departmentId &&
        (t.doctorId === activeDoctor.id || t.doctorId === null)
    );
  }, [snapshot, activeDoctor]);

  const heldForDoctor = useMemo(() => {
    if (!snapshot || !activeDoctor) return [];
    return snapshot.heldTokens.filter(
      (t) => t.departmentId === activeDoctor.departmentId
    );
  }, [snapshot, activeDoctor]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleCallNext = async () => {
    if (!activeDoctor) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/doctors/${activeDoctor.id}/call-next`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completeCurrent: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not call next patient");
      if (data.token) {
        showNotice(`Calling ${data.token.tokenNumber} to ${activeDoctor.cabin}`);
      } else {
        showNotice("No patients waiting in this queue.");
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleTokenAction = async (
    tokenId: number,
    action: "call" | "serve" | "recall" | "hold" | "resume" | "complete" | "skip",
    label: string
  ) => {
    if (!activeDoctor) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tokens/${tokenId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, doctorId: activeDoctor.id }),
      });
      if (res.ok) {
        showNotice(label);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDoctorStatus = async (status: DoctorStatus) => {
    if (!activeDoctor) return;
    setBusy(true);
    try {
      await fetch("/api/doctors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorId: activeDoctor.id, status }),
      });
      showNotice(`${activeDoctor.name} marked ${DOCTOR_STATUS_META[status].label.toLowerCase()}.`);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <AppHeader connected={connected} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Doctor &amp; Staff Console
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              Call next patient in priority order and announce live to the TV display.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeDoctor?.id || ""}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--accent-primary)]"
            >
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.cabin} · {doc.name} ({doc.departmentCode})
                </option>
              ))}
            </select>

            {activeDoctor && (
              <div className="flex rounded-xl border border-[var(--border-subtle)] bg-white p-1">
                {(["active", "break", "offline"] as DoctorStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busy}
                    onClick={() => handleDoctorStatus(st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeDoctor.status === st
                        ? "bg-[var(--ink-primary)] text-white"
                        : "text-[var(--ink-muted)] hover:bg-slate-100"
                    }`}
                  >
                    {DOCTOR_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {notice && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-900">
            {notice}
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          {/* Active Patient Control Card */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <p className="text-xs font-medium text-[var(--ink-muted)]">
                  {activeDoctor ? `${activeDoctor.cabin} · ${activeDoctor.departmentName}` : "Loading cabin"}
                </p>
                <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                  {currentToken
                    ? currentToken.status === "calling"
                      ? "Calling patient"
                      : "Currently serving"
                    : "Cabin ready"}
                </h2>
              </div>
              {activeDoctor && (
                <div className="text-right text-xs text-[var(--ink-muted)] tabular-nums">
                  <p className="font-semibold text-[var(--ink-primary)]">
                    {activeDoctor.completedToday ?? 0} completed
                  </p>
                  <p>{queueForDoctor.length} waiting</p>
                </div>
              )}
            </div>

            {currentToken ? (
              <div className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`text-5xl font-extrabold tracking-tight tabular-nums sm:text-6xl ${
                      currentToken.priority === "emergency"
                        ? "text-[var(--accent-urgent)]"
                        : "text-[var(--ink-primary)]"
                    }`}
                  >
                    {currentToken.tokenNumber}
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      PRIORITY_META[currentToken.priority].bg
                    } ${PRIORITY_META[currentToken.priority].text}`}
                  >
                    {PRIORITY_META[currentToken.priority].label}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-[var(--bg-canvas)] p-4 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-[var(--ink-muted)]">Patient</p>
                    <p className="font-semibold text-[var(--ink-primary)]">
                      {currentToken.patientName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--ink-muted)]">Called at</p>
                    <p className="font-semibold text-[var(--ink-primary)] tabular-nums">
                      {formatTime(currentToken.calledAt)}
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-xs text-[var(--ink-muted)]">Reason</p>
                    <p className="font-semibold text-[var(--ink-primary)]">
                      {currentToken.reason || "General visit"}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleTokenAction(
                        currentToken.id,
                        "recall",
                        `Recalled ${currentToken.tokenNumber} on TV display.`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-slate-50 cursor-pointer"
                  >
                    <BellRing className="h-4 w-4 text-[var(--accent-primary)]" />
                    Recall
                  </button>

                  {currentToken.status === "calling" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleTokenAction(
                          currentToken.id,
                          "serve",
                          `${currentToken.tokenNumber} marked in cabin.`
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                    >
                      <UserCheck className="h-4 w-4" />
                      In cabin
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleTokenAction(
                          currentToken.id,
                          "complete",
                          `Completed ${currentToken.tokenNumber}.`
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Complete
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleTokenAction(
                        currentToken.id,
                        "hold",
                        `Placed ${currentToken.tokenNumber} on hold.`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-slate-50 cursor-pointer"
                  >
                    <PauseCircle className="h-4 w-4 text-amber-600" />
                    Hold
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleTokenAction(
                        currentToken.id,
                        "skip",
                        `Skipped ${currentToken.tokenNumber}.`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" />
                    No-show
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-base font-semibold text-[var(--ink-primary)]">
                  No patient currently in {activeDoctor?.cabin || "this cabin"}
                </p>
                <p className="mt-1 text-sm text-[var(--ink-muted)]">
                  {queueForDoctor.length > 0
                    ? `${queueForDoctor.length} waiting in queue. Call the next token when ready.`
                    : "The queue for this cabin is clear."}
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={busy || !activeDoctor}
              onClick={handleCallNext}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3.5 text-base font-bold text-white transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              <PlayCircle className="h-5 w-5" />
              {currentToken ? "Complete & Call Next Patient" : "Call Next Patient"}
            </button>
          </section>

          {/* Queue & Held Lists */}
          <section className="space-y-5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Waiting queue
                </h2>
                <span className="rounded-full bg-[var(--bg-canvas)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  {queueForDoctor.length}
                </span>
              </div>

              {queueForDoctor.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--ink-muted)]">
                  No waiting tokens for this department.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {queueForDoctor.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-extrabold tabular-nums ${
                              t.priority === "emergency"
                                ? "text-[var(--accent-urgent)]"
                                : "text-[var(--ink-primary)]"
                            }`}
                          >
                            {t.tokenNumber}
                          </span>
                          {t.priority !== "normal" && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                PRIORITY_META[t.priority].bg
                              } ${PRIORITY_META[t.priority].text}`}
                            >
                              {PRIORITY_META[t.priority].label}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                          {t.patientName}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                          Waiting {minutesSince(t.createdAt)} min
                          {t.reason ? ` · ${t.reason}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleTokenAction(
                            t.id,
                            "call",
                            `Calling ${t.tokenNumber} directly.`
                          )
                        }
                        className="shrink-0 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:bg-teal-50 cursor-pointer"
                      >
                        Call now
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {heldForDoctor.length > 0 && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-5">
                <h2 className="text-base font-bold text-[var(--ink-primary)] pb-3 border-b border-[var(--border-subtle)]">
                  On hold ({heldForDoctor.length})
                </h2>
                <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {heldForDoctor.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-[var(--ink-primary)] tabular-nums">
                          {t.tokenNumber} · {t.patientName}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {t.reason || "Temporarily paused"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleTokenAction(
                            t.id,
                            "resume",
                            `Returned ${t.tokenNumber} to waiting queue.`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-slate-200 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
