"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Info,
  LayoutGrid,
  Lock,
  LogOut,
  MonitorPlay,
  Pause,
  Play,
  ShieldCheck,
  Stethoscope,
  User,
  Users,
  X,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { getLocalDateIso } from "@/lib/dateUtils";
import { deriveDoctorPrefix } from "@/lib/utils";
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import { PortalToast } from "@/components/portal/PortalToast";
import type { DoctorStatus, Token } from "@/lib/types";
import {
  DEFAULT_PORTAL_DOCTORS,
  downloadPdfReport,
  getDoctorSessionId,
  loadPortalDoctors,
  setDoctorSessionId,
  type PatientReportRow,
  type PortalDoctorAccount,
} from "@/lib/portalAuth";

interface DoctorProfile {
  id: string;
  name: string;
  cabin: string;
  prefix: string;
  departmentName: string;
  status: DoctorStatus;
}

interface DoctorQueueItem {
  id: number;
  tokenNumber: string;
  patientName: string;
  ageLabel: string;
  genderLabel: string;
  tagLabel: "Senior Priority" | "Routine" | "Follow-up";
  reason: string;
  startedAt: string;
  note?: string;
  completedAt?: string;
  dateIso?: string;
}

const DEMO_DOCTORS: DoctorProfile[] = [
  {
    id: "doc-kumar",
    name: "Dr. Kumar",
    cabin: "Cabin 2",
    prefix: "D",
    departmentName: "Dental OPD",
    status: "active",
  },
  {
    id: "doc-priya",
    name: "Dr. Priya Nair",
    cabin: "Cabin 4",
    prefix: "P",
    departmentName: "Dental OPD",
    status: "active",
  },
  {
    id: "doc-arjun",
    name: "Dr. Arjun Rao",
    cabin: "Cabin 7",
    prefix: "R",
    departmentName: "Ortho OPD",
    status: "active",
  },
];

const INITIAL_CURRENT: DoctorQueueItem = {
  id: 18,
  tokenNumber: "D-018",
  patientName: "Karthik R.",
  ageLabel: "34 years",
  genderLabel: "Male",
  tagLabel: "Routine",
  reason: "Tooth pain & sensitivity",
  startedAt: "11:18 AM",
};

const INITIAL_UP_NEXT: DoctorQueueItem[] = [
  {
    id: 19,
    tokenNumber: "D-019",
    patientName: "Meena S.",
    ageLabel: "62 years",
    genderLabel: "Female",
    tagLabel: "Senior Priority",
    reason: "Severe molar ache & gum swelling",
    startedAt: "11:24 AM",
  },
  {
    id: 20,
    tokenNumber: "D-020",
    patientName: "Vijay Anand",
    ageLabel: "28 years",
    genderLabel: "Male",
    tagLabel: "Routine",
    reason: "Routine dental scaling & check-up",
    startedAt: "11:30 AM",
  },
  {
    id: 21,
    tokenNumber: "D-021",
    patientName: "Lakshmi R.",
    ageLabel: "45 years",
    genderLabel: "Female",
    tagLabel: "Follow-up",
    reason: "Post-filling sensitivity follow-up",
    startedAt: "11:36 AM",
  },
];

const INITIAL_COMPLETED: DoctorQueueItem[] = [
  {
    id: 17,
    tokenNumber: "D-017",
    patientName: "Suresh K.",
    ageLabel: "41 years",
    genderLabel: "Male",
    tagLabel: "Routine",
    reason: "Upper jaw soreness",
    startedAt: "10:45 AM",
    completedAt: "11:02 AM",
    dateIso: "2026-12-27",
    note: "Prescribed warm saline rinse and analgesic; review in 5 days.",
  },
  {
    id: 16,
    tokenNumber: "D-016",
    patientName: "Divya S.",
    ageLabel: "29 years",
    genderLabel: "Female",
    tagLabel: "Follow-up",
    reason: "Crown placement review",
    startedAt: "10:20 AM",
    completedAt: "10:38 AM",
    dateIso: "2026-12-27",
    note: "Occlusion checked and adjusted; patient comfortable.",
  },
  {
    id: 15,
    tokenNumber: "D-015",
    patientName: "Ramesh V.",
    ageLabel: "52 years",
    genderLabel: "Male",
    tagLabel: "Routine",
    reason: "Routine dental check-up & cleaning",
    startedAt: "04:15 PM",
    completedAt: "04:32 PM",
    dateIso: "2026-12-26",
    note: "Full scaling completed; advised 6-month follow-up.",
  },
];

function mapTokenToDoctorItem(token: Token): DoctorQueueItem {
  const ageLabel = token.patientAge ? `${token.patientAge} years` : "32 years";
  const genderLabel = token.patientGender || "Patient";
  const tagLabel: DoctorQueueItem["tagLabel"] =
    token.priority === "priority" || token.priority === "emergency"
      ? "Senior Priority"
      : token.patientType === "existing"
        ? "Follow-up"
        : "Routine";
  const startedAt = token.servingAt || token.calledAt
    ? new Date(token.servingAt || token.calledAt || Date.now()).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
  return {
    id: token.id,
    tokenNumber: token.tokenNumber,
    patientName: token.patientName,
    ageLabel,
    genderLabel,
    tagLabel,
    reason: token.reason || "General consultation",
    startedAt,
  };
}

export default function DoctorPortalPage() {
  const prefersReduced = useReducedMotion();
  const { snapshot, connected, refresh } = useQueueStream();

  // Doctor Auth Gate
  const [hydrated, setHydrated] = useState(false);
  const [portalDoctors, setPortalDoctors] = useState<PortalDoctorAccount[]>(
    DEFAULT_PORTAL_DOCTORS
  );
  const [loggedInDoctorId, setLoggedInDoctorId] = useState<string | null>(null);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("doc-kumar");
  const [activeTab, setActiveTab] = useState<"doctor" | "queue">("doctor");
  const [queueSearch, setQueueSearch] = useState("");
  const [doctorMenuOpen, setDoctorMenuOpen] = useState(false);
  const [selectedClinic, setSelectedClinic] = useState({
    name: "ABC Dental Clinic",
    location: "Suchindrum, TN",
  });
  const [clinicMenuOpen, setClinicMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [currentPatient, setCurrentPatient] = useState<DoctorQueueItem | null>(INITIAL_CURRENT);
  const [upNextList, setUpNextList] = useState<DoctorQueueItem[]>(INITIAL_UP_NEXT);
  const [completedList, setCompletedList] = useState<DoctorQueueItem[]>(INITIAL_COMPLETED);
  const [clinicalNote, setClinicalNote] = useState("");
  const [isPaused, setIsPaused] = useState(false);
  const [fromDate, setFromDate] = useState(() => getLocalDateIso());
  const [toDate, setToDate] = useState(() => getLocalDateIso());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastCompleted, setLastCompleted] = useState<{ id: number; tokenNumber: string } | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);
  const [callError, setCallError] = useState<string | null>(null);

  // Auto-hide the Undo button after a 10-second countdown
  useEffect(() => {
    if (!lastCompleted) {
      setUndoSecondsLeft(0);
      return;
    }
    setUndoSecondsLeft(10);
    const interval = window.setInterval(() => {
      setUndoSecondsLeft((prev) => {
        if (prev <= 1) {
          setLastCompleted(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [lastCompleted]);
  const [toast, setToast] = useState<string | null>(null);

  const { data: session, isPending: sessionPending } = useSession();

  useEffect(() => {
    const storedDoctors = loadPortalDoctors();
    setPortalDoctors(storedDoctors);
    fetch("/api/clinic-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.status?.clinicName) {
          setSelectedClinic({
            name: data.status.clinicName,
            location: data.status.clinicLocation || "Chennai",
          });
        }
      })
      .catch(() => {});
    setHydrated(true);
  }, []);

  useEffect(() => {
    const user = session?.user as { role?: string; doctorId?: string | null; id?: string; name?: string } | undefined;
    if (user && (user.role === "doctor" || user.role === "admin")) {
      let targetId = user.doctorId || "";
      if (!targetId && snapshot?.doctors?.length && user.name) {
        const matched = snapshot.doctors.find(
          (d) => d.name.trim().toLowerCase() === user.name!.trim().toLowerCase()
        );
        if (matched) targetId = matched.id;
      }
      if (!targetId && snapshot?.doctors?.length && user.role === "doctor") {
        const lastToken = (user.name || "").split(/\s+/).pop()?.toLowerCase() || "";
        const partial = lastToken
          ? snapshot.doctors.find((d) => d.name.toLowerCase().includes(lastToken))
          : undefined;
        if (partial) targetId = partial.id;
      }
      if (!targetId) {
        targetId = user.doctorId || user.id || "";
      }
      setLoggedInDoctorId(targetId || "session");
      if (targetId) setSelectedDoctorId(targetId);
    } else if (!sessionPending) {
      setLoggedInDoctorId(null);
    }
  }, [session, sessionPending, snapshot?.doctors]);

  const handleDoctorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const result = await signIn.email({
        email: loginUsername.trim().toLowerCase(),
        password: loginPassword,
      });
      if (result.error) {
        setLoginError(result.error.message || "Invalid doctor email or password.");
        return;
      }
      const nextSession = await authClient.getSession();
      const user = nextSession?.data?.user as { role?: string; doctorId?: string | null; id?: string } | undefined;
      if (!user || (user.role !== "doctor" && user.role !== "admin")) {
        await signOut();
        setLoginError("This account does not have doctor portal access.");
        return;
      }
      const targetId = user.doctorId || user.id || "doc-kumar";
      setDoctorSessionId(targetId);
      setLoggedInDoctorId(targetId);
      setSelectedDoctorId(targetId);
      setLoginPassword("");
    } catch {
      setLoginError("Unable to sign in right now. Please try again.");
    }
  };

  const handleDoctorLogout = async () => {
    await signOut().catch(() => {});
    setDoctorSessionId(null);
    setLoggedInDoctorId(null);
    setLoginUsername("");
    setLoginPassword("");
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const doctors: DoctorProfile[] = useMemo(() => {
    if (snapshot?.doctors && snapshot.doctors.length > 0) {
      return snapshot.doctors.map((d) => ({
        id: d.id,
        name: d.name,
        cabin: d.cabin,
        prefix: deriveDoctorPrefix(d.name, d.prefix),
        departmentName: d.departmentName || "OPD",
        status: d.status,
      }));
    }
    return portalDoctors.map((d) => ({
      id: d.id,
      name: d.name,
      cabin: d.cabin,
      prefix: d.prefix.replace("-", "") || "D",
      departmentName: d.role,
      status: d.status,
    }));
  }, [snapshot, portalDoctors]);

  const matchedDoctor = useMemo(
    () => doctors.find((d) => d.id === selectedDoctorId) ?? null,
    [doctors, selectedDoctorId]
  );

  const isLiveBackend = Boolean(snapshot && snapshot.doctors.length > 0);
  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const activeDoctor = matchedDoctor ?? doctors[0];
  const unlinkedDoctorAccount = Boolean(
    isLiveBackend && userRole === "doctor" && loggedInDoctorId && !matchedDoctor
  );

  const liveCurrent = useMemo(() => {
    if (snapshot?.activeCalls && snapshot.activeCalls.length > 0) {
      const match = snapshot.activeCalls.find((t) => t.doctorId === activeDoctor.id);
      if (match) return mapTokenToDoctorItem(match);
    }
    if (isLiveBackend) return null;
    return currentPatient;
  }, [snapshot, isLiveBackend, activeDoctor.id, currentPatient]);

  const liveUpNext = useMemo(() => {
    if (snapshot?.waitingTokens && snapshot.waitingTokens.length > 0) {
      const filtered = snapshot.waitingTokens.filter(
        (t) => !t.doctorId || t.doctorId === activeDoctor.id
      );
      return filtered.slice(0, 4).map(mapTokenToDoctorItem);
    }
    if (isLiveBackend) return [];
    return upNextList;
  }, [snapshot, isLiveBackend, activeDoctor.id, upNextList]);

  const pausedState = snapshot?.doctors
    ? activeDoctor.status === "break"
    : isPaused;

  const syncDemoQueueToDisplay = (
    nextCurrent: DoctorQueueItem | null,
    nextQueue: DoctorQueueItem[],
    paused: boolean
  ) => {
    const payload = {
      nowServing: nextCurrent
        ? {
            tokenNumber: nextCurrent.tokenNumber,
            patientName: nextCurrent.patientName,
            doctorName: activeDoctor.name,
            cabin: activeDoctor.cabin,
          }
        : {
            tokenNumber: "—",
            patientName: "Waiting",
            doctorName: activeDoctor.name,
            cabin: activeDoctor.cabin,
          },
      upNext: nextQueue.map((q, idx) => ({
        tokenNumber: q.tokenNumber,
        patientName: q.patientName,
        cabin: activeDoctor.cabin,
        doctorName: activeDoctor.name,
        status: paused ? ("paused" as const) : idx === 0 ? ("next" as const) : ("waiting" as const),
      })),
    };
    fetch("/api/live-demo-queue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
    try {
      const ch = new BroadcastChannel("medcueq-queue");
      ch.postMessage(payload);
      ch.close();
    } catch {
      // ignore if BroadcastChannel unavailable
    }
  };

  const handleCompleteAndCallNext = async () => {
    if (busy) return;
    setBusy(true);
    setCallError(null);
    const prevCurrent = liveCurrent
      ? { id: liveCurrent.id, tokenNumber: liveCurrent.tokenNumber }
      : null;
    try {
      if (isLiveBackend) {
        const res = await fetch(`/api/doctors/${encodeURIComponent(activeDoctor.id)}/call-next`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ completeCurrent: true, note: clinicalNote.trim() || undefined }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not call the next patient. Please try again.");
        }
        if (prevCurrent) setLastCompleted(prevCurrent);
        await refresh();
      } else {
        if (currentPatient) {
          const finished: DoctorQueueItem = {
            ...currentPatient,
            note: clinicalNote.trim() || "Consultation completed.",
            completedAt: new Date().toLocaleTimeString("en-US", {
              hour: "numeric",
              minute: "2-digit",
            }),
          };
          setCompletedList((prev) => [finished, ...prev]);
        }
        const [next, ...rest] = upNextList;
        const nextCurrent = next
          ? {
              ...next,
              startedAt: new Date().toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              }),
            }
          : null;
        setCurrentPatient(nextCurrent);
        setUpNextList(rest);
        syncDemoQueueToDisplay(nextCurrent, rest, isPaused);
      }
      setClinicalNote("");
      showToast(
        liveUpNext[0]
          ? `Visit saved. Called ${liveUpNext[0].tokenNumber} to ${activeDoctor.cabin}.`
          : "Current consultation completed."
      );
    } catch (err) {
      setCallError(err instanceof Error ? err.message : "Action failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleCallSpecific = async (item: DoctorQueueItem) => {
    if (busy) return;
    setBusy(true);
    setCallError(null);
    try {
      if (isLiveBackend) {
        const res = await fetch(`/api/tokens/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "call", doctorId: activeDoctor.id }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not call this patient. Please try again.");
        }
        await refresh();
      } else {
        if (currentPatient) {
          const finished: DoctorQueueItem = {
            ...currentPatient,
            note: clinicalNote.trim() || "Consultation completed.",
            completedAt: new Date().toLocaleTimeString("en-US", {
              hour: "numeric",
              minute: "2-digit",
            }),
          };
          setCompletedList((prev) => [finished, ...prev]);
        }
        const nextCurrent = {
          ...item,
          startedAt: new Date().toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          }),
        };
        const nextQueue = upNextList.filter((x) => x.id !== item.id);
        setCurrentPatient(nextCurrent);
        setUpNextList(nextQueue);
        setClinicalNote("");
        syncDemoQueueToDisplay(nextCurrent, nextQueue, isPaused);
      }
      showToast(`Called ${item.tokenNumber} (${item.patientName}) to ${activeDoctor.cabin}.`);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : "Action failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePause = async () => {
    const nextStatus: DoctorStatus = pausedState ? "active" : "break";
    if (snapshot?.doctors && snapshot.doctors.length > 0) {
      await fetch("/api/doctors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorId: activeDoctor.id, status: nextStatus }),
      });
      await refresh();
    } else {
      const nextPaused = !isPaused;
      setIsPaused(nextPaused);
      syncDemoQueueToDisplay(currentPatient, upNextList, nextPaused);
    }
    showToast(
      nextStatus === "break"
        ? `Queue paused for ${activeDoctor.name}. Lobby display updated.`
        : `Queue resumed for ${activeDoctor.name}.`
    );
  };

  const handleRecallCurrent = async () => {
    if (!liveCurrent || busy) return;
    setBusy(true);
    setCallError(null);
    try {
      if (isLiveBackend) {
        const res = await fetch(`/api/tokens/${liveCurrent.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "recall", doctorId: activeDoctor.id }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not recall patient.");
        }
        await refresh();
      }
      showToast(`Recalled ${liveCurrent.tokenNumber} to ${activeDoctor.cabin}.`);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : "Recall failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleUndoLastComplete = async () => {
    if (!lastCompleted || busy) return;
    setBusy(true);
    setCallError(null);
    try {
      if (isLiveBackend) {
        const res = await fetch(`/api/tokens/${lastCompleted.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "call", doctorId: activeDoctor.id }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not undo last completion.");
        }
        await refresh();
      }
      showToast(`Restored ${lastCompleted.tokenNumber} back into ${activeDoctor.cabin}.`);
      setLastCompleted(null);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : "Undo failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = (mode: "daily" | "monthly", format: "csv" | "pdf" = "csv") => {
    const sourceRows =
      isLiveBackend && snapshot
        ? snapshot.tokens
            .filter((t) => t.doctorId === activeDoctor.id && t.status === "completed")
            .map((t) => ({
              tokenNumber: t.tokenNumber,
              patientName: t.patientName,
              ageLabel: t.patientAge ? `${t.patientAge} years` : "—",
              genderLabel: t.patientGender || "—",
              reason: t.reason || "General consultation",
              dateIso: (t.completedAt || t.createdAt).slice(0, 10),
              startedAt:
                t.servingAt || t.calledAt
                  ? new Date(t.servingAt || t.calledAt!).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : "—",
              completedAt: t.completedAt
                ? new Date(t.completedAt).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : "—",
              note: t.note || "",
              waitMin: t.completedAt
                ? Math.max(
                    1,
                    Math.round(
                      (new Date(t.completedAt).getTime() - new Date(t.createdAt).getTime()) /
                        60_000
                    )
                  )
                : 0,
            }))
        : completedList.map((r) => ({ ...r, dateIso: r.dateIso || "2026-12-27", waitMin: 12 }));

    const filtered = sourceRows.filter((r) => {
      if (mode === "monthly") return true;
      return r.dateIso >= fromDate && r.dateIso <= toDate;
    });

    if (format === "pdf") {
      const pdfRows: PatientReportRow[] = filtered.map((r) => ({
        token: r.tokenNumber,
        patientName: r.patientName,
        doctorName: activeDoctor.name,
        cabin: activeDoctor.cabin,
        reason: r.reason,
        note: r.note || "",
        dateIso: r.dateIso,
        completedAt: r.completedAt || "—",
        status: "Completed",
        waitMin: r.waitMin,
      }));
      downloadPdfReport(
        `medcueq-${activeDoctor.prefix.toLowerCase()}-${mode}-${fromDate}`,
        `${activeDoctor.name} — ${mode === "daily" ? "Daily" : "Monthly"} Report`,
        `Period: ${fromDate} to ${toDate} | Records: ${pdfRows.length}`,
        pdfRows
      );
      showToast(`PDF report downloaded (${pdfRows.length} records).`);
      return;
    }

    const rows = [
      ["Token", "Patient", "Age/Gender", "Reason", "Date", "Started", "Completed", "Quick Doctor Note"],
      ...filtered.map((r) => [
        r.tokenNumber,
        r.patientName,
        `${r.ageLabel} · ${r.genderLabel}`,
        r.reason,
        r.dateIso,
        r.startedAt,
        r.completedAt || "-",
        (r.note || "").replaceAll('"', '""'),
      ]),
    ];
    const csv = rows.map((row) => row.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `medcueq-${activeDoctor.prefix.toLowerCase()}-series-${mode}-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      `${mode === "daily" ? "Daily List" : "Monthly Report"} CSV downloaded (${filtered.length} records).`
    );
  };

  const formattedDateRange =
    fromDate === toDate
      ? new Date(`${fromDate}T00:00:00`).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : `${fromDate.slice(5)} to ${toDate.slice(5)}`;

  if (!hydrated) {
    return null;
  }

  if (!loggedInDoctorId) {
    return (
      <div
        className="min-h-dvh w-full text-[var(--text-primary)] flex items-center justify-center p-4"
        style={{
          backgroundImage:
            "linear-gradient(135deg, rgba(244,251,252,0.92) 0%, rgba(235,248,247,0.90) 100%), url('/images/mint-healthcare-bg.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_20px_50px_rgba(23,54,93,0.10)] p-7 space-y-6">
          <div className="flex flex-col items-center text-center gap-2">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[44px] w-auto object-contain"
            />
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D8F4EE] text-[#0E5B52] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mt-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Doctor Portal Security</span>
            </div>
            <h1 className="text-[22px] font-extrabold text-[var(--text-primary)] mt-1">
              Doctor Sign In
            </h1>
            <p className="text-[13px] text-[#5B7493]">
              Sign in with your unique Doctor ID and password to open your isolated queue.
            </p>
          </div>

          <form onSubmit={handleDoctorLogin} className="space-y-4">
            <label className="block">
              <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                Doctor Username
              </span>
              <input
                type="email"
                autoComplete="username"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="dr.kumar@medcueq.com"
                className="mt-1.5 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
              />
            </label>

            <label className="block">
              <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                Password
              </span>
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter doctor password"
                  className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 pe-10 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B7493]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {loginError && (
              <p className="text-[12.5px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3 py-2">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full h-[46px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] font-bold text-[14.5px] shadow-[0_8px_20px_rgba(14,116,232,0.25)] transition-colors flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>Sign In to Doctor Portal</span>
            </button>
          </form>

          <div className="rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] px-3.5 py-2.5 text-[12px] text-[#476485] flex items-center justify-between gap-2">
            <div>
              <p className="font-bold text-[var(--text-primary)]">Demo Doctor Credentials</p>
              <p>dr.kumar@abcare.com · Doctor@123</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoginUsername("dr.kumar@abcare.com");
                setLoginPassword("Doctor@123");
              }}
              className="rounded-lg bg-[var(--bg-surface)] border border-[#C5DCF3] px-2.5 py-1 text-[11.5px] font-bold text-[var(--text-brand)] hover:bg-[#EAF4FF]"
            >
              Fill
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (unlinkedDoctorAccount) {
    return (
      <div
        className="min-h-dvh w-full text-[var(--text-primary)] flex items-center justify-center p-4"
        style={{
          backgroundImage:
            "linear-gradient(135deg, rgba(244,251,252,0.92) 0%, rgba(235,248,247,0.90) 100%), url('/images/mint-healthcare-bg.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_20px_50px_rgba(23,54,93,0.10)] p-7 text-center space-y-4">
          <h1 className="text-[20px] font-extrabold text-[var(--text-primary)]">
            No Doctor Profile Linked
          </h1>
          <p className="text-[13.5px] text-[#5B7493]">
            This login account is not linked to an active doctor in the database yet. Ask your administrator to recreate or link your doctor profile in <strong>/admin</strong>.
          </p>
          <button
            type="button"
            onClick={handleDoctorLogout}
            className="w-full h-[46px] rounded-xl bg-[var(--bg-primary)] text-[var(--text-on-primary)] font-bold text-[14px] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-dvh w-full text-[var(--text-primary)] flex overflow-x-hidden"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(244,251,252,0.92) 0%, rgba(235,248,247,0.90) 100%), url('/images/mint-healthcare-bg.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {/* Left Sidebar */}
      <aside className="hidden md:flex w-[196px] xl:w-[224px] shrink-0 bg-white/92 backdrop-blur-md border-r border-[#DCEAF7] flex-col justify-between px-3 xl:px-3.5 py-4 select-none">
        <div className="space-y-4">
          {/* Brand */}
          <div className="px-1">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[38px] w-auto object-contain"
            />
            <p className="text-[11px] font-semibold text-[#4B6B8F] mt-0.5 ps-1">
              Doctor Portal
            </p>
          </div>

          {/* Single Clinic Card */}
          <div className="w-full rounded-xl bg-[#EEF6FF] border border-[#D4E6FA] px-2.5 py-2 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[var(--bg-primary)] text-[var(--text-on-primary)] flex items-center justify-center shrink-0 shadow-sm">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-[var(--text-primary)] truncate leading-tight">
                {selectedClinic.name}
              </p>
              <p className="text-[10.5px] text-[#5B7493] truncate">
                {selectedClinic.location}
              </p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="space-y-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("queue")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors ${
                activeTab === "queue"
                  ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.25)]"
                  : "text-[#2E4D70] hover:bg-[#F0F7FF]"
              }`}
            >
              <LayoutGrid
                className={`w-4 h-4 shrink-0 ${
                  activeTab === "queue" ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                }`}
              />
              <span>Queue Console</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("doctor")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors ${
                activeTab === "doctor"
                  ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.25)]"
                  : "text-[#2E4D70] hover:bg-[#F0F7FF]"
              }`}
            >
              <Stethoscope
                className={`w-4 h-4 shrink-0 ${
                  activeTab === "doctor" ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                }`}
              />
              <span>Doctor View</span>
            </button>

            <Link
              href="/display"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#2E4D70] hover:bg-[#F0F7FF] font-semibold text-[13px] transition-colors"
            >
              <MonitorPlay className="w-4 h-4 shrink-0 text-[#4B6B8F]" />
              <span>TV Display</span>
            </Link>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-2 pt-3 border-t border-[#E6F0FA]">
          <div className="rounded-xl bg-[#D8F7EE] border border-[#B8ECDD] px-3 py-1.5 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#13A47B] animate-pulse" />
            <span className="text-[12px] font-semibold text-[#0F5D48]">
              Clinic Open · {connected ? "Live" : "Live"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[12.5px] font-medium text-[#476485] hover:bg-[#F2F8FF] transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-[#5B7493]" />
            <span>Help &amp; Support</span>
          </button>

          <button
            type="button"
            onClick={handleDoctorLogout}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#F5FAFF] border border-[#DCEAF7] hover:bg-[#FFF1F2] hover:border-[#FECDD3] transition-colors text-start"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-full bg-[#E1EEFF] text-[var(--text-brand)] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5" />
              </div>
              <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                {activeDoctor.name} · Sign Out
              </span>
            </div>
            <LogOut className="w-3.5 h-3.5 text-[#5B7493] shrink-0" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 xl:px-6 py-4 flex flex-col justify-between gap-3.5">
        {/* Tablet Portrait & Mobile Navigation Pill Bar (< md) */}
        <nav
          aria-label="Doctor mobile navigation"
          className="md:hidden flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              { key: "queue", label: "Queue Console" },
              { key: "doctor", label: "Doctor View" },
            ] as const
          ).map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={`mob-${item.key}`}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                  active
                    ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)]"
                    : "border border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <Link
            href="/display"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-4 text-[13px] font-semibold text-[var(--text-secondary)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
          >
            TV Display
          </Link>
        </nav>

        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#D7ECFF] to-[#BFEFE4] border-2 border-white shadow-sm flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5 text-[var(--text-brand)]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[23px] font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
                {activeTab === "queue" ? "Doctor Queue Console" : "Doctor Consultation"}
              </h1>
              <p className="text-[13px] text-[#5B7493] font-medium">
                {activeTab === "queue"
                  ? `Live queue overview for ${activeDoctor.name} · ${activeDoctor.cabin}.`
                  : "A focused workspace for the patient in front of you."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 relative">
            {liveCurrent && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRecallCurrent}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#C4DFFD] bg-[#EEF6FF] px-3.5 text-[12px] font-bold text-[var(--text-brand)] hover:bg-[#DCEEFF] cursor-pointer whitespace-nowrap"
              >
                <Bell aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Recall</span>
              </button>
            )}
            {lastCompleted && (
              <button
                type="button"
                disabled={busy}
                onClick={handleUndoLastComplete}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#F5DFA1] bg-[#FEF7E2] px-3.5 text-[12px] font-bold text-[#9A6500] hover:bg-[#FCEEC5] cursor-pointer whitespace-nowrap"
              >
                <span className="tabular-nums">
                  Undo {lastCompleted.tokenNumber} · {undoSecondsLeft}s
                </span>
              </button>
            )}
            <div className="flex items-center gap-2 rounded-full bg-white/95 border border-[#DCEAF7] px-3 py-1.5 shadow-sm text-[12.5px] font-semibold text-[var(--text-primary)]">
              <ConnectionStatusPill connected={connected || !isLiveBackend} />
              <span aria-hidden="true" className="text-[#C4D6EA]">|</span>
              <span className="tabular-nums text-[#355273]">
                Today: {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setNotificationsOpen((o) => !o)}
              aria-label="Notifications"
              className="w-9 h-9 rounded-full bg-white/95 border border-[#DCEAF7] shadow-sm flex items-center justify-center text-[#355273] hover:bg-[#F3F9FF] transition-colors relative"
            >
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full bg-[var(--bg-primary)] absolute top-1.5 right-1.5" />
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-xl p-3.5 z-40">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] font-bold text-[var(--text-primary)]">Queue Alerts</span>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-[11px] font-semibold text-[var(--text-brand)]"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-2 text-[12px]">
                  <div className="rounded-xl bg-[#E6F8F4] border border-[#BDECE2] px-3 py-2 text-[#0D5B4E]">
                    <strong>D-019 (Meena S.)</strong> is marked Senior Priority in your queue.
                  </div>
                  <div className="rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] px-3 py-2 text-[#355273]">
                    Lobby TV display is synced for {activeDoctor.cabin}.
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {callError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-[13px] font-semibold text-[#BE123C]"
          >
            <span>{callError}</span>
            <button
              type="button"
              onClick={() => setCallError(null)}
              aria-label="Dismiss error"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/60 cursor-pointer"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Center Workspace: Doctor View vs Queue Console */}
        {activeTab === "queue" ? (
          <section className="flex-1 flex flex-col gap-4">
            {/* Queue KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-4 py-3.5 shadow-sm">
                <p className="text-[12px] font-semibold text-[#5B7493]">In Consultation</p>
                <p className="text-[24px] font-extrabold text-[var(--text-brand)] tabular-nums mt-0.5">
                  {liveCurrent ? liveCurrent.tokenNumber : "None"}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-4 py-3.5 shadow-sm">
                <p className="text-[12px] font-semibold text-[#5B7493]">Waiting in Queue</p>
                <p className="text-[24px] font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                  {liveUpNext.length}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-4 py-3.5 shadow-sm">
                <p className="text-[12px] font-semibold text-[#5B7493]">Completed Today</p>
                <p className="text-[24px] font-extrabold text-[#13A47B] tabular-nums mt-0.5">
                  {completedList.length}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-4 py-3.5 shadow-sm flex items-center justify-between gap-2">
                <div>
                  <p className="text-[12px] font-semibold text-[#5B7493]">Queue Status</p>
                  <p className="text-[16px] font-extrabold text-[#135D4E] mt-1">
                    {pausedState ? "Paused" : "Running"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="h-[36px] px-3 rounded-xl bg-[#E7F8F3] border border-[#BDECE2] text-[#0D5B4E] text-[12.5px] font-bold"
                >
                  {pausedState ? "Resume" : "Pause"}
                </button>
              </div>
            </div>

            {/* Full Queue Table */}
            <div className="flex-1 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_12px_30px_rgba(23,54,93,0.06)] p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                    {activeDoctor.name} — Live Patient Queue
                  </h2>
                  <p className="text-[12.5px] text-[#5B7493]">
                    Call any waiting patient directly or switch back to Doctor View.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Search token or patient..."
                    className="rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[#7E94B0] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab("doctor")}
                    className="rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] text-[13px] font-bold px-4 py-2 transition-colors"
                  >
                    Open Doctor View
                  </button>
                </div>
              </div>

              {/* Mobile stacked queue cards (< sm) */}
              <div className="sm:hidden space-y-2.5">
                {liveCurrent &&
                  (!queueSearch.trim() ||
                    liveCurrent.tokenNumber.toLowerCase().includes(queueSearch.toLowerCase()) ||
                    liveCurrent.patientName.toLowerCase().includes(queueSearch.toLowerCase())) && (
                    <div className="rounded-2xl border border-[var(--border-info)] bg-[#EEF6FF]/70 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-extrabold text-[var(--text-brand)] tabular-nums">
                          {liveCurrent.tokenNumber}
                        </span>
                        <span className="rounded-full bg-[#9EF2DA] text-[#0A5344] px-2.5 py-0.5 text-[11px] font-bold">
                          In Consultation
                        </span>
                      </div>
                      <p className="text-[14px] font-bold text-[var(--text-primary)]">
                        {liveCurrent.patientName}
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)]">
                        {liveCurrent.ageLabel} · {liveCurrent.genderLabel} · {liveCurrent.reason}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("doctor")}
                        className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--text-primary)] text-[var(--text-on-primary)] px-4 py-2 text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                      >
                        Consult
                      </button>
                    </div>
                  )}

                {liveUpNext
                  .filter(
                    (item) =>
                      !queueSearch.trim() ||
                      item.tokenNumber.toLowerCase().includes(queueSearch.toLowerCase()) ||
                      item.patientName.toLowerCase().includes(queueSearch.toLowerCase())
                  )
                  .map((item) => (
                    <div
                      key={`mob-${item.id}`}
                      className="rounded-2xl border border-[#E8F1FA] bg-[var(--bg-surface)] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-extrabold text-[var(--text-primary)] tabular-nums">
                          {item.tokenNumber}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.tagLabel === "Senior Priority"
                              ? "bg-[#BFEFE4] text-[#0D5B4E]"
                              : "bg-[#EBF4FE] text-[#17559E]"
                          }`}
                        >
                          {item.tagLabel}
                        </span>
                      </div>
                      <p className="text-[14px] font-bold text-[var(--text-primary)]">
                        {item.patientName}
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)]">
                        {item.ageLabel} · {item.genderLabel} · {item.reason}
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          handleCallSpecific(item);
                          setActiveTab("doctor");
                        }}
                        className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-primary-hover)] text-[var(--text-on-primary)] px-4 py-2 text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                      >
                        Call {item.tokenNumber}
                      </button>
                    </div>
                  ))}
              </div>

              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[#E8F1FA] text-[11.5px] font-bold uppercase tracking-wider text-[#5B7493]">
                      <th className="py-2.5 pe-3">Token</th>
                      <th className="py-2.5 px-3">Patient</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Priority</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 ps-3 text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F6FC] text-[13.5px]">
                    {liveCurrent &&
                      (!queueSearch.trim() ||
                        liveCurrent.tokenNumber.toLowerCase().includes(queueSearch.toLowerCase()) ||
                        liveCurrent.patientName.toLowerCase().includes(queueSearch.toLowerCase())) && (
                        <tr className="bg-[#EEF6FF]/60">
                          <td className="py-3 pe-3 font-extrabold text-[var(--text-brand)] tabular-nums">
                            {liveCurrent.tokenNumber}
                          </td>
                          <td className="py-3 px-3 font-bold text-[var(--text-primary)]">
                            {liveCurrent.patientName}
                            <span className="block text-[11.5px] font-normal text-[#5B7493]">
                              {liveCurrent.ageLabel} · {liveCurrent.genderLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[#3C5878]">{liveCurrent.reason}</td>
                          <td className="py-3 px-3">
                            <span className="rounded-full bg-[#EBF4FE] text-[#17559E] px-2.5 py-0.5 text-[11px] font-bold">
                              {liveCurrent.tagLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="rounded-full bg-[#9EF2DA] text-[#0A5344] px-2.5 py-0.5 text-[11px] font-bold">
                              In Consultation
                            </span>
                          </td>
                          <td className="py-3 ps-3 text-end">
                            <button
                              type="button"
                              onClick={() => setActiveTab("doctor")}
                              className="min-h-[44px] rounded-xl bg-[var(--text-primary)] text-[var(--text-on-primary)] px-4 py-2 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                            >
                              Consult
                            </button>
                          </td>
                        </tr>
                      )}

                    {liveUpNext
                      .filter(
                        (item) =>
                          !queueSearch.trim() ||
                          item.tokenNumber.toLowerCase().includes(queueSearch.toLowerCase()) ||
                          item.patientName.toLowerCase().includes(queueSearch.toLowerCase())
                      )
                      .map((item) => (
                        <tr key={item.id} className="hover:bg-[#F8FBFE]">
                          <td className="py-3 pe-3 font-extrabold text-[var(--text-primary)] tabular-nums">
                            {item.tokenNumber}
                          </td>
                          <td className="py-3 px-3 font-bold text-[var(--text-primary)]">
                            {item.patientName}
                            <span className="block text-[11.5px] font-normal text-[#5B7493]">
                              {item.ageLabel} · {item.genderLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[#3C5878]">{item.reason}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                item.tagLabel === "Senior Priority"
                                  ? "bg-[#BFEFE4] text-[#0D5B4E]"
                                  : "bg-[#EBF4FE] text-[#17559E]"
                              }`}
                            >
                              {item.tagLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="rounded-full bg-[#EEF4FA] text-[#476485] px-2.5 py-0.5 text-[11px] font-bold">
                              Waiting
                            </span>
                          </td>
                          <td className="py-3 ps-3 text-end">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                handleCallSpecific(item);
                                setActiveTab("doctor");
                              }}
                              className="min-h-[44px] rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-primary-hover)] text-[var(--text-on-primary)] px-4 py-2 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                            >
                              Call
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] gap-4 items-stretch flex-1">
          {/* Left: Current Patient Consultation Card */}
          <motion.section
            role="status"
            aria-live="polite"
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="min-w-0 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_12px_30px_rgba(23,54,93,0.06)] overflow-hidden flex flex-col justify-between"
          >
            {/* Gradient Banner */}
            <div
              className="px-4 xl:px-5 py-4 text-[var(--text-on-primary)] flex flex-wrap xl:flex-nowrap items-center justify-between gap-3"
              style={{
                background:
                  "linear-gradient(100deg, #0A67DB 0%, #0E74E8 52%, #1EC6B6 100%)",
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5 text-[var(--text-on-primary)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[20px] font-extrabold tracking-tight tabular-nums">
                      {liveCurrent
                        ? `Current Patient — ${liveCurrent.tokenNumber}`
                        : "No Active Patient"}
                    </h2>
                    {liveCurrent && (
                      <span className="inline-flex items-center rounded-full bg-[#9EF2DA] text-[#0A5344] px-2.5 py-0.5 text-[11.5px] font-bold">
                        In Consultation
                      </span>
                    )}
                  </div>
                  <p className="text-[13.5px] text-white/95 font-semibold mt-0.5">
                    {liveCurrent
                      ? `${liveCurrent.patientName} · ${liveCurrent.ageLabel} · ${liveCurrent.genderLabel}`
                      : "Call the next patient from the queue on the right."}
                  </p>
                </div>
              </div>

              <div className="space-y-0.5 text-[12.5px] font-semibold text-white/95 shrink-0">
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-3.5 h-3.5 text-white/85" />
                  <span>{activeDoctor.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-white/85" />
                  <span>{activeDoctor.cabin}</span>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-white/85" />
                  <span>Started {liveCurrent?.startedAt || "—"}</span>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                {/* Reason for Visit */}
                <div>
                  <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#3C5878]">
                    <Stethoscope className="w-4 h-4 text-[var(--text-brand)]" />
                    <span>Reason for Visit</span>
                  </div>
                  <p className="text-[20px] font-extrabold text-[var(--text-primary)] mt-1 leading-snug">
                    {liveCurrent ? liveCurrent.reason : "Ready for next patient"}
                  </p>
                  <p className="text-[12.5px] text-[#6A82A0] mt-0.5">
                    Patient-reported concern at token registration.
                  </p>
                </div>

                <div className="border-t border-[#E8F1FA]" />

                {/* Quick Clinical Note */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="clinical-note"
                      className="flex items-center gap-2 text-[13.5px] font-bold text-[var(--text-primary)]"
                    >
                      <FileText className="w-4 h-4 text-[var(--text-brand)]" />
                      <span>Quick Clinical Note</span>
                    </label>
                    <span className="text-[11.5px] text-[#6A82A0] font-medium">
                      Optional · Visible only to clinic staff
                    </span>
                  </div>
                  <textarea
                    id="clinical-note"
                    value={clinicalNote}
                    onChange={(e) => setClinicalNote(e.target.value)}
                    placeholder="Add findings, treatment, or follow-up instructions..."
                    rows={3}
                    className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] placeholder:text-[#7E94B0] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:border-[var(--bg-primary)] resize-none"
                  />
                </div>
              </div>

              {/* Primary CTA */}
              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  disabled={busy || (!liveCurrent && liveUpNext.length === 0)}
                  onClick={handleCompleteAndCallNext}
                  className="w-full h-[48px] rounded-2xl text-[var(--text-on-primary)] font-bold text-[15px] shadow-[0_10px_24px_rgba(14,116,232,0.28)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50"
                  style={{
                    background:
                      "linear-gradient(95deg, #0A67DB 0%, #0E74E8 52%, #12B8A6 100%)",
                  }}
                >
                  <Check className="w-5 h-5 stroke-[2.6]" />
                  <span className="tabular-nums">
                    {liveUpNext[0]
                      ? `Complete & Call Next (${liveUpNext[0].tokenNumber})`
                      : "Complete Consultation"}
                  </span>
                  <ChevronRight className="w-5 h-5" />
                </button>

                <p className="text-center text-[12px] text-[#5B7493] flex items-center justify-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                  <span>Saves this visit and updates the lobby display automatically.</span>
                </p>
              </div>
            </div>
          </motion.section>

          {/* Right: Up Next in Queue */}
          <motion.section
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.05 }}
            className="min-w-0 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_12px_30px_rgba(23,54,93,0.06)] p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Users className="w-5 h-5 text-[var(--text-brand)]" />
                <h2 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                  Up Next in Queue
                </h2>
              </div>

              <div className="space-y-2.5">
                {liveUpNext.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#CFE2F5] bg-[#F7FBFF] p-5 text-center text-[13px] text-[#5B7493]">
                    No patients waiting in queue right now.
                  </div>
                ) : (
                  liveUpNext.slice(0, 3).map((item, idx) => {
                    const isFirst = idx === 0;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl px-3.5 py-3 border transition-colors ${
                          isFirst
                            ? "bg-[#E6F8F4] border-[#BDECE2]"
                            : "bg-[var(--bg-surface)] border-[#E2EEF9]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[18px] font-extrabold text-[var(--text-primary)] tabular-nums">
                            {item.tokenNumber}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              item.tagLabel === "Senior Priority"
                                ? "bg-[#BFEFE4] text-[#0D5B4E]"
                                : "bg-[#EBF4FE] text-[#17559E]"
                            }`}
                          >
                            {item.tagLabel}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                              {item.patientName}
                            </p>
                            <p className="text-[11.5px] text-[#5B7493]">
                              {item.ageLabel} · {item.genderLabel}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleCallSpecific(item)}
                            className="h-[34px] px-4 rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] font-semibold text-[12.5px] shadow-sm transition-colors shrink-0 disabled:opacity-50"
                          >
                            Call
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Pause / Resume Queue Control */}
            <div className="rounded-2xl bg-[#E7F8F3] border border-[#C6EDE3] px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#135D4E]">
                  <Clock className="w-4 h-4 text-[#13A47B] shrink-0" />
                  <span>{pausedState ? "Queue is paused" : "Queue is running"}</span>
                </div>
                <p className="text-[11px] text-[#4C7A70] leading-snug mt-0.5">
                  Taking a break? Pause once above. Patients will see a queue-paused notice.
                </p>
              </div>

              <button
                type="button"
                onClick={handleTogglePause}
                className="shrink-0 inline-flex items-center gap-1.5 h-[36px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[#BFE3D8] text-[var(--text-primary)] font-bold text-[12.5px] shadow-sm hover:bg-[#F4FBF9] transition-colors"
              >
                {pausedState ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-[#13A47B]" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                    <span>Pause</span>
                  </>
                )}
              </button>
            </div>
          </motion.section>
        </div>
        )}

        {/* Bottom Reports Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.28fr)_minmax(0,1fr)] gap-4 items-center">
          <div className="min-w-0 rounded-[18px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_20px_rgba(23,54,93,0.05)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#EAF4FF] text-[var(--text-brand)] flex items-center justify-center shrink-0">
                <BarChart3 className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                  My Patient Reports ({activeDoctor.name} Only)
                </p>
                <p className="text-[12px] text-[#5B7493] truncate">
                  Export attended {activeDoctor.prefix}-series patient list with visit notes
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReportsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C5DCF3] bg-[#F3F9FF] hover:bg-[#E6F2FF] text-[#1458A8] font-bold text-[13px] px-3.5 py-2 transition-colors shrink-0"
            >
              <span>View Reports</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="min-w-0 rounded-[18px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_20px_rgba(23,54,93,0.05)] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => setDatePickerOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E6F7] bg-[#F7FBFF] hover:bg-[#EAF4FF] px-2.5 py-2 text-[12px] font-semibold text-[var(--text-primary)] shrink-0 transition-colors"
              >
                <Calendar className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                <span className="tabular-nums">Date: {formattedDateRange}</span>
                <ChevronDown className="w-3 h-3 text-[#5B7493]" />
              </button>

              {datePickerOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-xl p-3.5 z-40 space-y-2.5">
                  <p className="text-[12px] font-bold text-[var(--text-primary)]">Custom Report Date Range</p>
                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-[#5B7493]">
                      From Date
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCEAF7] bg-[#F8FBFE] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-[#5B7493]">
                      To Date
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#DCEAF7] bg-[#F8FBFE] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)]"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDatePickerOpen(false)}
                    className="w-full rounded-xl bg-[var(--bg-primary)] text-[var(--text-on-primary)] text-[12px] font-bold py-1.5 hover:bg-[#0A63C9]"
                  >
                    Apply Range
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleExportCsv("daily")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E6F7] bg-[var(--bg-surface)] hover:bg-[#F4F9FF] text-[var(--text-primary)] px-3 py-2 text-[12px] font-semibold transition-colors shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[var(--text-brand)]" />
              <span>Daily List (CSV)</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportCsv("monthly", "pdf")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F8B7E] to-[#12A394] text-[var(--text-on-primary)] px-3 py-2 text-[12px] font-semibold shadow-sm hover:brightness-105 transition-all shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Monthly Report (CSV)</span>
            </button>
          </div>
        </div>
      </main>

      {/* Reports Modal */}
      {reportsOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8F1FA] flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                  Attended Patients — {activeDoctor.name}
                </h3>
                <p className="text-[12.5px] text-[#5B7493]">
                  {formattedDateRange} · {completedList.length} completed consultations
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportsOpen(false)}
                className="w-9 h-9 rounded-xl bg-[#F3F8FE] text-[#355273] flex items-center justify-center hover:bg-[#E5F0FC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 max-h-[60vh] overflow-y-auto space-y-3">
              {completedList.map((row) => (
                <div
                  key={`${row.id}-${row.tokenNumber}`}
                  className="rounded-xl border border-[#E2EEF9] bg-[#F9FCFF] p-4 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                      {row.tokenNumber} · {row.patientName}
                    </span>
                    <span className="text-[12px] font-semibold text-[#13A47B] tabular-nums">
                      Completed {row.completedAt || "Today"}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#3C5878] font-medium">{row.reason}</p>
                  {row.note && (
                    <p className="text-[12.5px] text-[#5B7493] bg-[var(--bg-surface)] border border-[#E8F1FA] rounded-lg px-3 py-2 mt-1">
                      Note: {row.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Help & Support Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">Help &amp; Support</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-[13px] text-[#3C5878]">
              <p><strong>Reception Front Desk:</strong> Extension 101</p>
              <p><strong>IT / Queue Display Support:</strong> Extension 204</p>
              <p className="text-[12px] text-[#5B7493]">
                Use <strong>Complete &amp; Call Next</strong> to save notes and call the next patient automatically, or <strong>Pause</strong> when stepping away from {activeDoctor.cabin}.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      <PortalToast message={toast} />
    </div>
  );
}
