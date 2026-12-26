"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Clock, Star, Ticket, Users } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { TokenSlip } from "@/components/TokenSlip";
import { useQueueStream } from "@/hooks/useQueueStream";
import type { Token, TokenPriority } from "@/lib/types";
import { formatMinutes } from "@/lib/utils";

const PRIORITY_OPTIONS: Array<{
  value: TokenPriority;
  label: string;
  hint: string;
}> = [
  { value: "normal", label: "Standard", hint: "Regular FIFO queue" },
  { value: "priority", label: "Priority", hint: "Senior, pregnant, or follow-up" },
  { value: "emergency", label: "Emergency", hint: "Jumps ahead immediately" },
];

export default function KioskPage() {
  const { snapshot, connected } = useQueueStream();
  const [selectedDeptId, setSelectedDeptId] = useState<string>("");
  const [doctorId, setDoctorId] = useState<string>("");
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [reason, setReason] = useState("");
  const [priority, setPriority] = useState<TokenPriority>("normal");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [issuedToken, setIssuedToken] = useState<Token | null>(null);

  const departments = snapshot?.departments ?? [];
  const activeDeptId = selectedDeptId || departments[0]?.id || "";
  const activeDept = departments.find((d) => d.id === activeDeptId);

  const deptDoctors = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.doctors.filter((d) => d.departmentId === activeDeptId);
  }, [snapshot, activeDeptId]);

  const handleDeptChange = (id: string) => {
    setSelectedDeptId(id);
    setDoctorId("");
    if (id === "dept-emr") {
      setPriority("emergency");
    } else if (priority === "emergency") {
      setPriority("normal");
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!activeDeptId) {
      setFormError("Select a department first.");
      return;
    }
    if (!patientName.trim()) {
      setFormError("Enter the patient's full name to generate a token.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: activeDeptId,
          doctorId: doctorId || null,
          patientName: patientName.trim(),
          patientPhone: patientPhone.trim(),
          reason: reason.trim(),
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not issue token.");
      setIssuedToken(data.token as Token);
      setPatientName("");
      setPatientPhone("");
      setReason("");
      setDoctorId("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not issue token.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <AppHeader connected={connected} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="no-print mb-7">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Reception &amp; Token Kiosk
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Choose a department, confirm urgency, and issue a live queue token.
          </p>
        </div>

        {issuedToken ? (
          <TokenSlip
            token={issuedToken}
            onNewToken={() => setIssuedToken(null)}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            {/* Department Selection */}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Select department
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {departments.map((dept) => {
                  const selected = dept.id === activeDeptId;
                  const estWait = Math.round(
                    (((dept.waitingCount ?? 0) + 1) * dept.avgServiceMin) /
                      Math.max(1, dept.activeDoctors ?? 1)
                  );
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => handleDeptChange(dept.id)}
                      className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                        selected
                          ? "border-[var(--accent-primary)] bg-white ring-2 ring-teal-100"
                          : "border-[var(--border-subtle)] bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="rounded-lg px-2 py-0.5 text-xs font-bold text-white"
                          style={{ backgroundColor: dept.color }}
                        >
                          {dept.code}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] tabular-nums">
                          <Users className="h-3.5 w-3.5" />
                          {dept.waitingCount ?? 0} waiting
                        </span>
                      </div>
                      <p className="mt-3 text-base font-bold text-[var(--ink-primary)]">
                        {dept.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {dept.floor}
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--ink-muted)]">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          Est. {formatMinutes(estWait)}
                        </span>
                        <span>
                          {dept.activeDoctors ?? 0} active
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Patient Intake Form */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6">
              <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-4">
                <Ticket className="h-5 w-5 text-[var(--accent-primary)]" />
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Patient details
                  {activeDept ? ` · ${activeDept.name}` : ""}
                </h2>
              </div>

              <form onSubmit={handleIssue} className="mt-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--ink-primary)]">
                    Patient name
                  </label>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Anjali Deshmukh"
                    className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-teal-100"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[var(--ink-primary)]">
                      Phone (optional)
                    </label>
                    <input
                      type="tel"
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      placeholder="98201 00000"
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[var(--ink-primary)]">
                      Doctor preference
                    </label>
                    <select
                      value={doctorId}
                      onChange={(e) => setDoctorId(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-teal-100"
                    >
                      <option value="">Auto-assign shortest queue</option>
                      {deptDoctors.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.name} ({doc.cabin} · {doc.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--ink-primary)]">
                    Visit reason (optional)
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Fever, ECG follow-up, prescription renewal"
                    className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-teal-100"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--ink-primary)]">
                    Queue priority
                  </label>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {PRIORITY_OPTIONS.map((opt) => {
                      const active = priority === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setPriority(opt.value)}
                          className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? opt.value === "emergency"
                                ? "border-orange-500 bg-orange-50 text-orange-900"
                                : opt.value === "priority"
                                ? "border-amber-400 bg-amber-50 text-amber-900"
                                : "border-[var(--accent-primary)] bg-teal-50 text-teal-900"
                              : "border-[var(--border-subtle)] bg-white text-[var(--ink-muted)] hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center gap-1 text-xs font-bold">
                            {opt.value === "emergency" && (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            )}
                            {opt.value === "priority" && (
                              <Star className="h-3.5 w-3.5" />
                            )}
                            <span>{opt.label}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] opacity-80 leading-tight">
                            {opt.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {formError && (
                  <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !activeDeptId}
                  className={`w-full rounded-xl px-4 py-3 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60 ${
                    priority === "emergency"
                      ? "bg-[var(--accent-urgent)] hover:bg-orange-800"
                      : "bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)]"
                  }`}
                >
                  {submitting
                    ? "Generating token..."
                    : priority === "emergency"
                    ? "Issue Emergency Token"
                    : "Generate Token Slip"}
                </button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
