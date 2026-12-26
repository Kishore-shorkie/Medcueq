"use client";

import { useState } from "react";
import { Building2, Plus, RotateCcw, Stethoscope } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useQueueStream } from "@/hooks/useQueueStream";
import type { DoctorStatus } from "@/lib/types";
import { DOCTOR_STATUS_META, formatMinutes } from "@/lib/utils";

export default function AdminDashboardPage() {
  const { snapshot, connected, refresh } = useQueueStream();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Add department form
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptFloor, setDeptFloor] = useState("");
  const [deptAvg, setDeptAvg] = useState("10");

  // Add doctor form
  const [docName, setDocName] = useState("");
  const [docSpecialty, setDocSpecialty] = useState("");
  const [docDeptId, setDocDeptId] = useState("");
  const [docCabin, setDocCabin] = useState("");

  const flash = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 3500);
  };

  const handleDoctorStatus = async (doctorId: string, status: DoctorStatus) => {
    setBusy(true);
    try {
      await fetch("/api/doctors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorId, status }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: deptName,
          code: deptCode,
          floor: deptFloor || "Ground Floor",
          avgServiceMin: Number(deptAvg) || 10,
          color: "#0B6E69",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add department");
      setDeptName("");
      setDeptCode("");
      setDeptFloor("");
      flash("Department added.");
      await refresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : "Failed to add department.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDept = docDeptId || snapshot?.departments[0]?.id;
    if (!docName.trim() || !docCabin.trim() || !targetDept) return;
    setBusy(true);
    try {
      const res = await fetch("/api/doctors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: docName,
          specialty: docSpecialty || "Consultant",
          departmentId: targetDept,
          cabin: docCabin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add doctor");
      setDocName("");
      setDocSpecialty("");
      setDocCabin("");
      flash("Doctor added to roster.");
      await refresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : "Failed to add doctor.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    if (!confirm("Reset today's queue and restore sample hospital data?")) return;
    setBusy(true);
    try {
      await fetch("/api/admin/reset", { method: "POST" });
      flash("Sample hospital data restored.");
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const stats = snapshot?.stats;
  const maxWaiting = Math.max(
    1,
    ...(snapshot?.departments.map((d) => d.waitingCount ?? 0) ?? [1])
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <AppHeader connected={connected} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              Daily queue throughput, department load, and doctor cabin management.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleResetDemo}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Reset demo data
          </button>
        </div>

        {message && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-900">
            {message}
          </div>
        )}

        {/* KPI Strip */}
        <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            { label: "Issued today", value: stats?.totalToday ?? "—" },
            { label: "Waiting now", value: stats?.waiting ?? "—" },
            { label: "Completed", value: stats?.completed ?? "—" },
            {
              label: "Avg wait time",
              value: stats ? formatMinutes(stats.avgWaitMin).replace("~", "") : "—",
            },
            {
              label: "Active doctors",
              value: stats ? `${stats.activeDoctors}/${stats.totalDoctors}` : "—",
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-[var(--border-subtle)] bg-white p-5"
            >
              <p className="text-xs font-medium text-[var(--ink-muted)]">
                {kpi.label}
              </p>
              <p className="mt-2 text-3xl font-extrabold text-[var(--ink-primary)] tabular-nums">
                {kpi.value}
              </p>
            </div>
          ))}
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {/* Department Load */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              <Building2 className="h-5 w-5 text-[var(--accent-primary)]" />
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Department queue load
              </h2>
            </div>

            <div className="mt-4 space-y-4">
              {snapshot?.departments.map((d) => {
                const pct = Math.round(((d.waitingCount ?? 0) / maxWaiting) * 100);
                return (
                  <div key={d.id}>
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <span className="font-bold text-[var(--ink-primary)]">
                          {d.name}
                        </span>
                        <span className="ml-2 text-xs text-[var(--ink-muted)]">
                          {d.code} · {d.activeDoctors} active
                        </span>
                      </div>
                      <span className="font-semibold text-[var(--ink-primary)] tabular-nums">
                        {d.waitingCount ?? 0} waiting · {d.completedCount ?? 0} done
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, pct)}%`,
                          backgroundColor: d.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddDepartment}
              className="mt-6 grid gap-2 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4"
            >
              <input
                type="text"
                placeholder="Name (e.g. ENT)"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs sm:col-span-2"
                required
              />
              <input
                type="text"
                placeholder="Code"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs uppercase"
                maxLength={5}
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
          </section>

          {/* Doctor Roster */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              <Stethoscope className="h-5 w-5 text-[var(--accent-primary)]" />
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                Doctors &amp; cabins
              </h2>
            </div>

            <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
              {snapshot?.doctors.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--ink-primary)]">
                      {doc.name}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {doc.cabin} · {doc.departmentName} · {doc.completedToday ?? 0} served
                    </p>
                  </div>
                  <div className="flex rounded-lg border border-[var(--border-subtle)] p-0.5">
                    {(["active", "break", "offline"] as DoctorStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={busy}
                        onClick={() => handleDoctorStatus(doc.id, st)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          doc.status === st
                            ? "bg-[var(--ink-primary)] text-white"
                            : "text-[var(--ink-muted)] hover:bg-slate-100"
                        }`}
                      >
                        {DOCTOR_STATUS_META[st].label}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            <form
              onSubmit={handleAddDoctor}
              className="mt-5 grid gap-2 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2"
            >
              <input
                type="text"
                placeholder="Doctor name"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Cabin (e.g. Cabin 205)"
                value={docCabin}
                onChange={(e) => setDocCabin(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                required
              />
              <select
                value={docDeptId}
                onChange={(e) => setDocDeptId(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
              >
                {snapshot?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add doctor
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
