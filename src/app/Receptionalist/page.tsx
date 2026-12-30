"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Filter,
  Footprints,
  Hash,
  LayoutGrid,
  Lock,
  LogOut,
  MonitorPlay,
  Phone,
  RotateCcw,
  Search,
  Stethoscope,
  Ticket,
  User,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { deriveDoctorPrefix } from "@/lib/utils";
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import { PortalToast } from "@/components/portal/PortalToast";
import type { PriorityRequestStatus, Token, TokenPriority, TokenStatus } from "@/lib/types";

type ConsoleTab = "overview" | "live" | "completed" | "patients";

interface ConsoleDoctor {
  id: string;
  name: string;
  cabin: string;
  departmentId: string;
  departmentName: string;
  prefix: string;
  status: "active" | "break" | "offline";
}

interface ConsoleRow {
  id: number;
  tokenNumber: string;
  patientName: string;
  patientPhone: string | null;
  opNumber?: string | null;
  doctorId: string;
  doctorName: string;
  cabin: string;
  priority: TokenPriority;
  requestedPriority?: TokenPriority | null;
  urgencyNote?: string | null;
  priorityStatus?: PriorityRequestStatus;
  status: TokenStatus;
  completedAtLabel?: string;
}

interface ActivityEntry {
  id: string;
  message: string;
  time: string;
}

const DEMO_DOCTORS: ConsoleDoctor[] = [
  {
    id: "doc-kumar",
    name: "Dr. Kumar",
    cabin: "Cabin 2",
    departmentId: "dept-gen",
    departmentName: "General OPD",
    prefix: "D",
    status: "active",
  },
  {
    id: "doc-priya",
    name: "Dr. Priya Nair",
    cabin: "Cabin 4",
    departmentId: "dept-den",
    departmentName: "Dental OPD",
    prefix: "P",
    status: "active",
  },
  {
    id: "doc-arjun",
    name: "Dr. Arjun Rao",
    cabin: "Cabin 7",
    departmentId: "dept-ort",
    departmentName: "Ortho OPD",
    prefix: "R",
    status: "active",
  },
];

const DEMO_ACTIVE_ROWS: ConsoleRow[] = [
  {
    id: 19,
    tokenNumber: "D-019",
    patientName: "Meena S.",
    patientPhone: "+91 98765 43211",
    doctorId: "doc-kumar",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    priority: "normal",
    status: "waiting",
  },
  {
    id: 20,
    tokenNumber: "D-020",
    patientName: "Vijay Anand",
    patientPhone: "+91 98765 43212",
    doctorId: "doc-kumar",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    priority: "normal",
    status: "calling",
  },
  {
    id: 21,
    tokenNumber: "D-021",
    patientName: "Lakshmi R.",
    patientPhone: "+91 98765 43213",
    doctorId: "doc-kumar",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    priority: "normal",
    status: "waiting",
  },
  {
    id: 22,
    tokenNumber: "D-022",
    patientName: "Suresh K.",
    patientPhone: "+91 98765 43214",
    doctorId: "doc-kumar",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    priority: "normal",
    status: "hold",
  },
  {
    id: 7,
    tokenNumber: "P-007",
    patientName: "Fathima A.",
    patientPhone: "+91 98765 43215",
    doctorId: "doc-priya",
    doctorName: "Dr. Priya Nair",
    cabin: "Cabin 4",
    priority: "normal",
    status: "waiting",
  },
];

const DEMO_COMPLETED_ROWS: ConsoleRow[] = [
  {
    id: 18,
    tokenNumber: "D-018",
    patientName: "Priya K.",
    patientPhone: "+91 98765 43101",
    doctorId: "doc-kumar",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    priority: "normal",
    status: "completed",
    completedAtLabel: "10:52 AM",
  },
  {
    id: 17,
    tokenNumber: "D-017",
    patientName: "Arjun R.",
    patientPhone: "+91 98765 43102",
    doctorId: "doc-priya",
    doctorName: "Dr. Priya Nair",
    cabin: "Cabin 4",
    priority: "normal",
    status: "completed",
    completedAtLabel: "10:47 AM",
  },
  {
    id: 16,
    tokenNumber: "D-016",
    patientName: "Divya S.",
    patientPhone: "+91 98765 43103",
    doctorId: "doc-kumar",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    priority: "normal",
    status: "completed",
    completedAtLabel: "10:45 AM",
  },
];

const REASON_CHIPS = ["Fever", "Follow-up", "Pain", "Check-up"] as const;

function KpiSparkline({ variant }: { variant: "blue" | "mint" }) {
  const stroke = variant === "blue" ? "#1d7cf2" : "#22c5a6";
  const fill = variant === "blue" ? "rgba(29, 124, 242, 0.14)" : "rgba(34, 197, 166, 0.16)";
  return (
    <svg width="64" height="28" viewBox="0 0 78 32" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M2 28C11 26 16 17 24 19C32 21 38 12 47 14C56 16 64 5 76 4V30H2V28Z"
        fill={fill}
      />
      <path
        d="M2 28C11 26 16 17 24 19C32 21 38 12 47 14C56 16 64 5 76 4"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function getStatusPill(row: ConsoleRow) {
  if (row.status === "calling" || row.status === "serving") {
    return {
      label: row.status === "calling" ? "Called" : "In consult",
      className: "bg-[#d5f5e8] text-[#117a5b]",
    };
  }
  if (row.status === "hold") {
    return {
      label: "On hold",
      className: "bg-[#fef2cf] text-[#b45309]",
    };
  }
  if (row.status === "skipped") {
    return {
      label: "Skipped",
      className: "bg-[#f1f5f9] text-[#475569]",
    };
  }
  if (row.status === "waiting" && row.priorityStatus === "pending") {
    return row.requestedPriority === "emergency"
      ? {
          label: "Verify Emergency",
          className: "bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3]",
        }
      : {
          label: "Verify Priority",
          className: "bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]",
        };
  }
  if (row.priority === "emergency") {
    return {
      label: "Emergency",
      className: "bg-[#FEE2E2] text-[#B91C1C]",
    };
  }
  if (row.priority === "priority") {
    return {
      label: "High Priority",
      className: "bg-[#FEF3C7] text-[#92400E]",
    };
  }
  return {
    label: "Waiting",
    className: "bg-[#e5f1ff] text-[#1868db]",
  };
}

export default function ConsolePage() {
  const prefersReduced = useReducedMotion();
  const { data: session, isPending: sessionPending } = useSession();
  const { snapshot, loading, connected, refresh } = useQueueStream();
  const isLiveBackend = Boolean(snapshot && snapshot.doctors.length > 0);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [liveNow, setLiveNow] = useState<Date | null>(null);

  useEffect(() => {
    setLiveNow(new Date());
    const id = window.setInterval(() => setLiveNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const [clinicInfo, setClinicInfo] = useState({
    clinicName: "Apollo City OPD",
    clinicLocation: "Chennai",
    isOpen: true,
    reason: "",
  });

  useEffect(() => {
    fetch("/api/clinic-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.status) {
          setClinicInfo({
            clinicName: data.status.clinicName || "Apollo City OPD",
            clinicLocation: data.status.clinicLocation || "Chennai",
            isOpen: typeof data.status.isOpen === "boolean" ? data.status.isOpen : true,
            reason: data.status.reason || "Clinic Closed",
          });
        }
      })
      .catch(() => {});
  }, []);

  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const isAuthorized = Boolean(
    session?.user && (userRole === "receptionist" || userRole === "admin")
  );

  const handleReceptionLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setSigningIn(true);
    try {
      const result = await signIn.email({
        email: loginEmail.trim().toLowerCase(),
        password: loginPassword,
      });
      if (result.error) {
        setLoginError(result.error.message || "Invalid email or password.");
        return;
      }
      const next = await authClient.getSession();
      const role = (next?.data?.user as { role?: string } | undefined)?.role;
      if (role !== "receptionist" && role !== "admin") {
        await signOut();
        setLoginError("This account does not have reception desk access.");
        return;
      }
      setLoginPassword("");
    } catch {
      setLoginError("Unable to sign in right now. Please try again.");
    } finally {
      setSigningIn(false);
    }
  };

  const [activeTab, setActiveTab] = useState<ConsoleTab>("overview");
  const [showActivity, setShowActivity] = useState(false);

  // Quick Walk-in Form (New / Existing Patient matching Customer page)
  const [walkInType, setWalkInType] = useState<"new" | "existing">("new");
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [walkInAge, setWalkInAge] = useState("");
  const [walkInGender, setWalkInGender] = useState("");
  const [walkInOpNumber, setWalkInOpNumber] = useState("");
  const [walkInReason, setWalkInReason] = useState("");
  const [walkInDoctorId, setWalkInDoctorId] = useState("doc-kumar");
  const [walkInPriority, setWalkInPriority] = useState(false);
  const [walkInError, setWalkInError] = useState<string | null>(null);
  const [submittingWalkIn, setSubmittingWalkIn] = useState(false);

  // Filters & Row Menus
  const [doctorFilter, setDoctorFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openMoreId, setOpenMoreId] = useState<number | null>(null);
  const [busyRowId, setBusyRowId] = useState<number | null>(null);

  // Demo state + Activity history
  const [demoActive, setDemoActive] = useState<ConsoleRow[]>(DEMO_ACTIVE_ROWS);
  const [demoCompleted, setDemoCompleted] = useState<ConsoleRow[]>(DEMO_COMPLETED_ROWS);
  const [demoNextSeq, setDemoNextSeq] = useState(23);
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([
    { id: "a1", message: "Completed D-018 (Priya K.)", time: "10:52 AM" },
    { id: "a2", message: "Completed D-017 (Arjun R.)", time: "10:47 AM" },
  ]);
  const [notice, setNotice] = useState<string | null>(null);

  const tapSpring = prefersReduced ? undefined : { scale: 0.97 };

  const pushActivity = (message: string) => {
    const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setActivityLog((prev) => [{ id: `${Date.now()}`, message, time }, ...prev.slice(0, 9)]);
    setNotice(message);
    setTimeout(() => {
      setNotice((curr) => (curr === message ? null : curr));
    }, 3200);
  };

  const doctors: ConsoleDoctor[] = useMemo(() => {
    if (!isLiveBackend || !snapshot) return DEMO_DOCTORS;
    return snapshot.doctors.map((d) => ({
      id: d.id,
      name: d.name,
      cabin: d.cabin,
      departmentId: d.departmentId,
      departmentName: d.departmentName || "General OPD",
      prefix: deriveDoctorPrefix(d.name, d.prefix),
      status: d.status,
    }));
  }, [isLiveBackend, snapshot]);

  const activeWalkInDoctor =
    doctors.find((d) => d.id === walkInDoctorId) ?? doctors[0];

  const liveQueueRows: ConsoleRow[] = useMemo(() => {
    if (!isLiveBackend || !snapshot) return demoActive;
    return snapshot.tokens
      .filter((t) => t.status !== "completed")
      .map((t: Token) => ({
        id: t.id,
        tokenNumber: t.tokenNumber,
        patientName: t.patientName,
        patientPhone: t.patientPhone,
        opNumber: t.opNumber ?? null,
        doctorId: t.doctorId || "",
        doctorName: t.doctorName || "Assigned Doctor",
        cabin: t.cabin || "",
        priority: t.priority,
        requestedPriority: t.requestedPriority ?? null,
        urgencyNote: t.urgencyNote ?? null,
        priorityStatus: t.priorityStatus ?? "none",
        status: t.status,
      }));
  }, [isLiveBackend, snapshot, demoActive]);

  const completedRows: ConsoleRow[] = useMemo(() => {
    if (!isLiveBackend || !snapshot) return demoCompleted;
    return snapshot.tokens
      .filter((t) => t.status === "completed")
      .map((t: Token) => ({
        id: t.id,
        tokenNumber: t.tokenNumber,
        patientName: t.patientName,
        patientPhone: t.patientPhone,
        opNumber: t.opNumber ?? null,
        doctorId: t.doctorId || "",
        doctorName: t.doctorName || "Assigned Doctor",
        cabin: t.cabin || "",
        priority: t.priority,
        requestedPriority: t.requestedPriority ?? null,
        urgencyNote: t.urgencyNote ?? null,
        priorityStatus: t.priorityStatus ?? "none",
        status: t.status,
        completedAtLabel: t.completedAt
          ? new Date(t.completedAt).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })
          : "Just now",
      }));
  }, [isLiveBackend, snapshot, demoCompleted]);

  const filteredLiveRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rowRank = (r: ConsoleRow) => {
      if (r.priorityStatus === "pending") return 0;
      if (r.status === "calling" || r.status === "serving") return 1;
      if (r.status === "waiting" && r.priority === "emergency") return 2;
      if (r.status === "waiting" && r.priority === "priority") return 3;
      if (r.status === "waiting") return 4;
      if (r.status === "hold") return 5;
      return 6;
    };
    return liveQueueRows
      .filter((row) => {
        const matchesDoc = doctorFilter === "all" || row.doctorId === doctorFilter;
        const matchesQ =
          !q ||
          row.tokenNumber.toLowerCase().includes(q) ||
          row.patientName.toLowerCase().includes(q) ||
          row.doctorName.toLowerCase().includes(q);
        return matchesDoc && matchesQ;
      })
      .sort((a, b) => rowRank(a) - rowRank(b));
  }, [liveQueueRows, doctorFilter, searchQuery]);

  const pendingPriorityRows = useMemo(
    () => liveQueueRows.filter((row) => row.priorityStatus === "pending"),
    [liveQueueRows]
  );

  // KPIs matching reference
  const completedCount = isLiveBackend
    ? snapshot?.stats.completed ?? completedRows.length
    : 35 + demoCompleted.length;
  const waitingCount = isLiveBackend
    ? snapshot?.stats.waiting ?? 0
    : liveQueueRows.filter((r) => r.status === "waiting").length;
  const tokensTodayCount = isLiveBackend
    ? snapshot?.stats.totalToday ?? 0
    : completedCount + liveQueueRows.length - 1;
  const avgWaitMin = isLiveBackend ? snapshot?.stats.avgWaitMin ?? 24 : 24;

  const handleIssueWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalkInError(null);

    const phoneDigits = walkInPhone.replace(/\D/g, "");
    if (!walkInName.trim()) {
      setWalkInError("Enter the patient's full name.");
      return;
    }
    if (walkInType === "existing" && !walkInOpNumber.trim()) {
      setWalkInError("Enter the patient's OP number.");
      return;
    }
    if (!walkInPhone.trim() || phoneDigits.length < 10) {
      setWalkInError("Enter a valid 10-digit phone number.");
      return;
    }
    if (!walkInAge.trim()) {
      setWalkInError("Enter the patient's age.");
      return;
    }
    if (!walkInReason.trim()) {
      setWalkInError("Select or enter the reason for visit.");
      return;
    }
    if (!activeWalkInDoctor) return;

    setSubmittingWalkIn(true);
    try {
      if (isLiveBackend) {
        const res = await fetch("/api/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            departmentId: activeWalkInDoctor.departmentId,
            doctorId: activeWalkInDoctor.id,
            patientName: walkInName.trim(),
            patientPhone: walkInPhone.trim(),
            patientType: walkInType,
            patientAge: Number(walkInAge),
            patientGender: walkInGender || null,
            opNumber: walkInType === "existing" ? walkInOpNumber.trim() : null,
            reason: walkInReason.trim(),
            priority: walkInPriority ? "priority" : "normal",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not issue token");
        pushActivity(`Issued ${data.token.tokenNumber} for ${walkInName.trim()}.`);
        await refresh();
      } else {
        const tokNum = `${activeWalkInDoctor.prefix}-${String(demoNextSeq).padStart(3, "0")}`;
        const newRow: ConsoleRow = {
          id: Date.now(),
          tokenNumber: tokNum,
          patientName: walkInName.trim(),
          patientPhone: walkInPhone.trim(),
          doctorId: activeWalkInDoctor.id,
          doctorName: activeWalkInDoctor.name,
          cabin: activeWalkInDoctor.cabin,
          priority: walkInPriority ? "priority" : "normal",
          status: "waiting",
        };
        setDemoActive((prev) => [...prev, newRow]);
        setDemoNextSeq((n) => n + 1);
        pushActivity(`Issued ${tokNum} for ${newRow.patientName} (${activeWalkInDoctor.cabin}).`);
      }
      setWalkInName("");
      setWalkInPhone("");
      setWalkInAge("");
      setWalkInGender("");
      setWalkInOpNumber("");
      setWalkInReason("");
      setWalkInPriority(false);
    } catch (err) {
      setWalkInError(err instanceof Error ? err.message : "Could not issue token");
    } finally {
      setSubmittingWalkIn(false);
    }
  };

  const handleRowAction = async (
    row: ConsoleRow,
    action: "call" | "hold" | "resume" | "skip" | "complete"
  ) => {
    setBusyRowId(row.id);
    setOpenMoreId(null);

    const messages: Record<typeof action, string> = {
      call: `Called ${row.tokenNumber} (${row.patientName}) to ${row.cabin}.`,
      hold: `Put ${row.tokenNumber} (${row.patientName}) on hold.`,
      resume: `Reopened ${row.tokenNumber} (${row.patientName}) into active queue.`,
      skip: `Skipped ${row.tokenNumber} (${row.patientName}).`,
      complete: `Completed visit for ${row.tokenNumber} (${row.patientName}).`,
    };
    // Instant optimistic feedback (< 100ms Doherty Threshold)
    pushActivity(messages[action]);

    try {
      if (isLiveBackend) {
        const res = await fetch(`/api/tokens/${row.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, doctorId: row.doctorId }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setNotice(data.error || `Could not ${action} ${row.tokenNumber}.`);
          return;
        }
        await refresh();
      } else {
        if (action === "complete") {
          const timeStr = new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          });
          setDemoActive((prev) => prev.filter((r) => r.id !== row.id));
          setDemoCompleted((prev) => [
            { ...row, status: "completed", completedAtLabel: timeStr },
            ...prev,
          ]);
        } else if (action === "resume" && row.status === "completed") {
          setDemoCompleted((prev) => prev.filter((r) => r.id !== row.id));
          setDemoActive((prev) => [{ ...row, status: "waiting" }, ...prev]);
        } else {
          setDemoActive((prev) =>
            prev.map((r) => {
              if (r.id !== row.id) return r;
              if (action === "call") return { ...r, status: "calling" };
              if (action === "hold") return { ...r, status: "hold" };
              if (action === "resume") return { ...r, status: "waiting" };
              if (action === "skip") return { ...r, status: "skipped" };
              return r;
            })
          );
        }
      }
    } catch {
      setNotice(`Network error while updating ${row.tokenNumber}.`);
    } finally {
      setBusyRowId(null);
    }
  };

  const handlePriorityChange = async (
    row: ConsoleRow,
    nextPriority: TokenPriority,
    explicitStatus?: PriorityRequestStatus
  ) => {
    setBusyRowId(row.id);
    setOpenMoreId(null);
    const resolvedStatus: PriorityRequestStatus =
      explicitStatus ?? (nextPriority === "normal" ? "none" : "approved");
    const label =
      nextPriority === "emergency"
        ? "Emergency (Severe)"
        : nextPriority === "priority"
          ? "High Priority"
          : "Normal";
    pushActivity(
      resolvedStatus === "declined"
        ? `Declined priority request for ${row.tokenNumber} (${row.patientName}); kept Normal.`
        : `Updated ${row.tokenNumber} (${row.patientName}) to ${label} — Doctor notified.`
    );

    try {
      if (isLiveBackend) {
        const res = await fetch(`/api/tokens/${row.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "set_priority",
            priority: nextPriority,
            priorityStatus: resolvedStatus,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setNotice(data.error || `Could not update priority for ${row.tokenNumber}.`);
          return;
        }
        await refresh();
      } else {
        setDemoActive((prev) =>
          prev.map((r) =>
            r.id === row.id
              ? { ...r, priority: nextPriority, priorityStatus: resolvedStatus }
              : r
          )
        );
      }
    } catch {
      setNotice(`Network error while updating priority for ${row.tokenNumber}.`);
    } finally {
      setBusyRowId(null);
    }
  };

  const handleReopenLatest = () => {
    const latest = completedRows[0];
    if (!latest) {
      pushActivity("No completed visits available to reopen.");
      return;
    }
    handleRowAction(latest, "resume");
  };

  const todayLabel = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const navItems: { key: ConsoleTab; label: string; icon: typeof LayoutGrid; badge?: number }[] = [
    { key: "overview", label: "Queue Overview", icon: LayoutGrid },
    { key: "live", label: "Live Queue", icon: MonitorPlay },
    { key: "completed", label: "Completed Visits", icon: CheckCircle2, badge: completedCount },
    { key: "patients", label: "Patients", icon: Users },
  ];

  if (sessionPending) {
    return null;
  }

  if (!isAuthorized) {
    return (
      <div
        style={{
          backgroundImage: "url('/images/mint-healthcare-bg-desktop.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        className="flex min-h-dvh items-center justify-center p-4 text-[var(--text-primary)]"
      >
        <div className="w-full max-w-md rounded-[24px] border border-[#dce8f0] bg-[var(--bg-surface)] p-7 shadow-[0_20px_50px_rgba(23,54,93,0.10)] space-y-5">
          <div className="flex flex-col items-center text-center gap-2">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[52px] w-auto object-contain"
            />
            <h1 className="text-[22px] font-extrabold text-[var(--text-primary)]">
              Reception Sign In
            </h1>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Sign in with your reception or admin account to manage today&apos;s queue.
            </p>
          </div>
          <form onSubmit={handleReceptionLogin} className="space-y-4">
            <label className="block">
              <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                Staff Email
              </span>
              <input
                type="email"
                autoComplete="username"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="reception@medcueq.com"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#dce8f0] bg-[#f7fafc] px-3.5 text-[14px] outline-none focus:ring-2 focus:ring-[#0e74e8]/30"
              />
            </label>
            <label className="block">
              <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                Password
              </span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#dce8f0] bg-[#f7fafc] px-3.5 text-[14px] outline-none focus:ring-2 focus:ring-[#0e74e8]/30"
              />
            </label>
            {loginError && (
              <p
                key={loginError}
                role="alert"
                className="animate-soft-shake rounded-xl border border-[#fecdd3] bg-[#fff1f2] px-3 py-2 text-[12.5px] font-semibold text-[#be123c]"
              >
                {loginError}
              </p>
            )}
            <button
              type="submit"
              disabled={signingIn}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--bg-primary)] text-[14.5px] font-bold text-[var(--text-on-primary)] hover:bg-[var(--bg-primary-hover)] cursor-pointer disabled:opacity-60"
            >
              <Lock aria-hidden="true" className="h-4 w-4" />
              <span>{signingIn ? "Signing in..." : "Sign In to Reception"}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundImage: "url('/images/mint-healthcare-bg-desktop.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      className="flex min-h-dvh text-[var(--text-primary)]"
    >
      {/* Left White Sidebar */}
      <aside className="hidden lg:flex sticky top-0 h-dvh w-[240px] shrink-0 overflow-y-auto no-scrollbar flex-col justify-between border-r border-[#e3edf2] bg-white/95 p-[18px] backdrop-blur-xs">
        <div className="flex flex-col gap-[18px]">
          {/* MedcueQ Logo */}
          <Link href="/" className="flex items-center px-1">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[50px] w-auto object-contain"
            />
          </Link>

          {/* Single Clinic Card (matches Admin & Doctor sidebars) */}
          <div className="w-full rounded-xl bg-[#EEF6FF] border border-[#D4E6FA] px-2.5 py-2 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[var(--bg-primary)] text-[var(--text-on-primary)] flex items-center justify-center shrink-0 shadow-sm">
              <Building2 aria-hidden="true" className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-[var(--text-primary)] truncate leading-tight">
                {clinicInfo.clinicName}
              </p>
              <p className="text-[10.5px] text-[#5B7493] truncate">
                {clinicInfo.clinicLocation}
              </p>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="relative flex flex-col gap-1" aria-label="Receptionist Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative flex w-full items-center justify-between px-3 py-2.5 rounded-xl font-semibold text-[13px] text-start transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]/40 ${
                    active
                      ? "text-[var(--text-on-primary)]"
                      : "text-[#2E4D70] hover:bg-[#F0F7FF]/80"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="receptionist-sidebar-active-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 36, mass: 0.8 }
                      }
                      className="absolute inset-0 rounded-xl bg-[var(--bg-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.24)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5">
                    <Icon
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                        active ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === "number" && (
                    <span
                      className={`relative z-10 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                        active ? "bg-[var(--bg-surface)] text-[#0e74e8]" : "bg-[#0e74e8] text-[var(--text-on-primary)]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <Link
              href="/display"
              className="flex w-full items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-[#2E4D70] transition-colors duration-150 hover:bg-[#F0F7FF]/80"
            >
              <MonitorPlay aria-hidden="true" className="h-4 w-4 shrink-0 text-[#4B6B8F]" />
              <span>TV Display</span>
            </Link>
          </nav>

          {/* Uniform Sign Out Button (matches Admin & Doctor sidebars) */}
          <div className="pt-3 mt-3 border-t border-[#E6F0FA]">
            <button
              type="button"
              onClick={() => signOut().catch(() => {})}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] hover:bg-[#FFE4E6] hover:border-[#FDA4AF] transition-colors text-start cursor-pointer shadow-2xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-full bg-[#FFE4E6] text-[#BE123C] flex items-center justify-center shrink-0">
                  <LogOut aria-hidden="true" className="w-3.5 h-3.5" />
                </div>
                <span className="text-[12.5px] font-bold text-[#BE123C]">
                  Sign Out
                </span>
              </div>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Dashboard Workspace */}
      <main className="flex-1 min-w-0 px-4 sm:px-5 xl:px-7 py-6">
        <div className="mx-auto flex max-w-[1220px] flex-col gap-6">
          {/* Tablet & Mobile Navigation Pill Bar (< lg) */}
          <nav
            aria-label="Receptionist mobile navigation"
            className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={`mob-${item.key}`}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                    active
                      ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)]"
                      : "border border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums ${
                        active
                          ? "bg-[var(--bg-surface)] text-[var(--text-brand)]"
                          : "bg-[var(--bg-selected-card)] text-[var(--text-brand)]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
            <Link
              href="/display"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-4 text-[13px] font-semibold text-[var(--text-secondary)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
            >
              <MonitorPlay aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>TV Display</span>
            </Link>
          </nav>

          {/* Header Row */}
          <header className="flex flex-col gap-4 py-1.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[24px] font-extrabold tracking-tight text-[#17365d] sm:text-[26px]">
                Reception Dashboard
              </h1>
              <p className="text-[13px] font-medium text-[#47627e]">
                Manage today&apos;s queue. Keep every visit moving.
              </p>
            </div>

            <div className="relative flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center rounded-full bg-white/95 border border-[#DCEAF7] px-2.5 py-1.5 shadow-sm">
                <ConnectionStatusPill connected={connected || !isLiveBackend} />
              </div>

              <div className="flex items-center gap-2 rounded-full bg-white/95 border border-[#DCEAF7] px-3.5 py-1.5 shadow-sm text-[12.5px] font-semibold">
                <Clock className="w-3.5 h-3.5 text-[var(--text-brand)] shrink-0" />
                {liveNow && (
                  <>
                    <span className="tabular-nums text-[var(--text-brand)] font-bold min-w-[82px] whitespace-nowrap">
                      {liveNow.toLocaleTimeString("en-US", {
                        timeZone: "Asia/Kolkata",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                    <span aria-hidden="true" className="text-[#C4D6EA]">|</span>
                  </>
                )}
                <span className="tabular-nums text-[#355273] whitespace-nowrap">
                  {(liveNow ?? new Date()).toLocaleDateString("en-GB", {
                    timeZone: "Asia/Kolkata",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>

              <button
                type="button"
                aria-label="Activity history"
                onClick={() => setShowActivity((v) => !v)}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[#dce8f0] bg-[var(--bg-surface)] text-[#17365d] shadow-xs hover:bg-[#f2f7fb] cursor-pointer"
              >
                <Bell aria-hidden="true" className="h-[17px] w-[17px]" />
              </button>

              {showActivity && (
                <div className="absolute right-0 top-[46px] z-40 w-[300px] rounded-[16px] border border-[#dce8f0] bg-[var(--bg-surface)] p-3 shadow-lg">
                  <p className="text-[12px] font-bold text-[#17365d]">
                    Recent Activity History
                  </p>
                  <div className="mt-2 flex flex-col gap-2">
                    {activityLog.map((a) => (
                      <div key={a.id} className="flex items-start justify-between gap-2 text-[11.5px]">
                        <span className="font-medium text-[#47627e]">{a.message}</span>
                        <span className="shrink-0 text-[#6b8299] tabular-nums">{a.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </header>

          {!clinicInfo.isOpen && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[12px] border border-[#fecdd3] bg-[#fff1f2] px-4 py-2.5 text-[12.5px] font-bold text-[#be123c]"
            >
              <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>
                Online patient booking is currently CLOSED ({clinicInfo.reason}). Walk-ins can still be managed here.
              </span>
            </div>
          )}

          {/* 4 KPI Cards with Sparkline Waves (exact-size skeleton while loading) */}
          {loading && !snapshot ? (
            <section
              className="grid grid-cols-2 gap-[14px] lg:grid-cols-4 animate-pulse"
              aria-hidden="true"
            >
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-[108px] rounded-[18px] border border-[#DCEAF7] bg-[var(--bg-surface)] p-[16px] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 w-20 rounded-full bg-[#E6F0FA]" />
                    <div className="h-8 w-8 rounded-xl bg-[#E6F0FA]" />
                  </div>
                  <div className="h-7 w-14 rounded-lg bg-[#E0ECF8]" />
                </div>
              ))}
            </section>
          ) : (
            <>
              <section className="grid grid-cols-2 gap-[14px] lg:grid-cols-4">
            {[
              {
                label: "Tokens Today",
                value: String(tokensTodayCount),
                icon: Ticket,
                iconBg: "bg-[#e3f0ff] text-[#0e74e8]",
                spark: "blue" as const,
              },
              {
                label: "Waiting",
                value: String(waitingCount),
                icon: Users,
                iconBg: "bg-[#e3f0ff] text-[#0e74e8]",
                spark: "mint" as const,
              },
              {
                label: "Avg. Wait",
                value: `${avgWaitMin}m`,
                icon: Clock,
                iconBg: "bg-[#e3f0ff] text-[#0e74e8]",
                spark: "blue" as const,
              },
              {
                label: "Completed Today",
                value: String(completedCount),
                icon: CheckCircle2,
                iconBg: "bg-[#d7f3ea] text-[#159978]",
                spark: "mint" as const,
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="medicueq-card flex items-center justify-between gap-2 px-[16px] py-[14px]"
                >
                  <div className="flex items-center gap-[12px]">
                    <span
                      className={`flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full ${kpi.iconBg}`}
                    >
                      <Icon aria-hidden="true" className="h-[19px] w-[19px]" />
                    </span>
                    <div>
                      <p className="text-[12px] font-semibold text-[#47627e] whitespace-nowrap">
                        {kpi.label}
                      </p>
                      <p className="text-[24px] font-extrabold leading-tight text-[#17365d] tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                  </div>
                  <KpiSparkline variant={kpi.spark} />
                </div>
              );
            })}
          </section>

              {(() => {
                const longWaiting = (snapshot?.waitingTokens ?? []).filter((t) => {
                  const created = new Date(t.createdAt).getTime();
                  return Number.isFinite(created) && (Date.now() - created) / 60000 > 20;
                });
                if (longWaiting.length === 0) return null;
                return (
                  <div
                    role="status"
                    className="relative overflow-hidden flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#F5DFA1] bg-[#FFFBEB]/95 px-4 py-3 pl-5 shadow-[0_6px_18px_rgba(217,119,6,0.08)]"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-[#D97706]"
                    />
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                        <AlertTriangle aria-hidden="true" className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-extrabold text-[#78350F] leading-tight">
                          Long Wait Alert ·{" "}
                          <span className="tabular-nums">
                            {longWaiting.length} patient{longWaiting.length === 1 ? "" : "s"}
                          </span>{" "}
                          waiting over 20 min
                        </p>
                        <p className="text-[11.5px] font-medium text-[#92400E]/85 mt-0.5">
                          Check queue priority or update wait estimates for these tokens.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {longWaiting.slice(0, 4).map((t) => (
                        <span
                          key={t.tokenNumber}
                          className="inline-flex items-center rounded-lg border border-[#F5DFA1] bg-white px-2.5 py-1 text-[12px] font-extrabold text-[#92400E] tabular-nums shadow-2xs"
                        >
                          {t.tokenNumber}
                        </span>
                      ))}
                      {longWaiting.length > 4 && (
                        <span className="inline-flex items-center rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11.5px] font-bold text-[#92400E] tabular-nums">
                          +{longWaiting.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </>
          )}

          {/* Main Grid: Quick Walk-in (Left) + Live Queue & Completed (Right) */}
          {activeTab === "completed" ? (
            <section className="medicueq-card flex flex-col gap-[14px] p-[20px]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-[#159978]" />
                  <h2 className="text-[18px] font-bold text-[#17365d]">
                    All Completed Visits ({completedRows.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className="text-[13px] font-bold text-[#0e74e8] hover:underline cursor-pointer"
                >
                  ← Back to Overview
                </button>
              </div>
              <div className="flex flex-col divide-y divide-[#ebf2f6]">
                {completedRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13.5px]"
                  >
                    <div className="flex items-center gap-6">
                      <span className="w-[64px] font-extrabold text-[#17365d] tabular-nums">
                        {row.tokenNumber}
                      </span>
                      <span className="w-[140px] font-bold text-[#17365d]">
                        {row.patientName}
                      </span>
                      <span className="text-[#47627e]">
                        {row.doctorName} · {row.cabin}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-[12px] font-medium text-[#6b8299] tabular-nums">
                        Completed at {row.completedAtLabel || "—"}
                      </span>
                      <motion.button
                        type="button"
                        whileTap={tapSpring}
                        onClick={() => handleRowAction(row, "resume")}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[#dce8f0] bg-[var(--bg-surface)] px-3 text-[12px] font-bold text-[#0e74e8] hover:bg-[#eaf4fb] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen Visit
                      </motion.button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : activeTab === "patients" ? (
            <section className="medicueq-card flex flex-col gap-[14px] p-[20px]">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-bold text-[#17365d]">
                  Today&apos;s Patients ({liveQueueRows.length + completedRows.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className="text-[13px] font-bold text-[#0e74e8] hover:underline cursor-pointer"
                >
                  ← Back to Overview
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[...liveQueueRows, ...completedRows].map((row) => {
                  const st = getStatusPill(row);
                  return (
                    <div
                      key={`${row.id}-${row.tokenNumber}`}
                      className="rounded-[14px] border border-[#e2edf3] bg-[#f8fbfd] p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[15px] font-extrabold text-[#17365d] tabular-nums">
                          {row.tokenNumber}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.className}`}>
                          {row.status === "completed" ? "Completed" : st.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[14px] font-bold text-[#17365d]">{row.patientName}</p>
                      <p className="text-[12px] text-[#47627e]">
                        {row.doctorName} · {row.cabin}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            <div className="grid gap-[18px] lg:grid-cols-[330px_1fr]">
              {/* Left: Quick Walk-in Token (New / Existing Patient) */}
              {activeTab === "overview" && (
                <section className="medicueq-card flex flex-col justify-between p-[16px]">
                  <form noValidate onSubmit={handleIssueWalkIn} className="flex flex-col gap-[10px]">
                    <div>
                      <h2 className="inline-flex items-center gap-[8px] text-[16px] font-bold text-[#17365d]">
                        <Footprints aria-hidden="true" className="h-[18px] w-[18px] text-[#0e74e8]" />
                        <span>Quick Walk-in Token</span>
                      </h2>
                      <p className="mt-0.5 text-[11.5px] font-medium text-[#6b8299]">
                        Select patient type to issue a walk-in token.
                      </p>
                    </div>

                    {/* New / Existing Patient Toggle */}
                    <div className="grid grid-cols-2 rounded-[14px] border border-[#dce8f0] bg-[#f4f8fb] p-[3px]">
                      {(
                        [
                          { key: "new", label: "New Patient", icon: UserPlus },
                          { key: "existing", label: "Existing Patient", icon: UserCheck },
                        ] as const
                      ).map((tab) => {
                        const Icon = tab.icon;
                        const active = walkInType === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => {
                              setWalkInType(tab.key);
                              setWalkInError(null);
                            }}
                            className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-[11px] text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? "border border-[#79cfb9] bg-[#c9f0e6] text-[#17365d] shadow-2xs"
                                : "text-[#47627e] hover:text-[#17365d]"
                            }`}
                          >
                            <Icon aria-hidden="true" className="h-[14px] w-[14px]" />
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Patient Name */}
                    <div className="flex flex-col gap-[4px]">
                      <label htmlFor="walkin-name" className="text-[11.5px] font-bold text-[#17365d]">
                        Patient Name *
                      </label>
                      <div className="relative">
                        <User aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                        <input
                          id="walkin-name"
                          type="text"
                          value={walkInName}
                          onChange={(e) => {
                            setWalkInName(e.target.value);
                            setWalkInError(null);
                          }}
                          placeholder="Enter full name"
                          className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8.5 pe-3 text-[12.5px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                        />
                      </div>
                    </div>

                    {walkInType === "new" ? (
                      <>
                        {/* New Patient: Phone + Age & Gender */}
                        <div className="flex flex-col gap-[4px]">
                          <label htmlFor="walkin-phone" className="text-[11.5px] font-bold text-[#17365d]">
                            Phone Number *
                          </label>
                          <div className="relative">
                            <Phone aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                            <input
                              id="walkin-phone"
                              type="tel"
                              value={walkInPhone}
                              onChange={(e) => {
                                setWalkInPhone(e.target.value);
                                setWalkInError(null);
                              }}
                              placeholder="+91 98765 43210"
                              className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8.5 pe-3 text-[12.5px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-[8px]">
                          <div className="flex flex-col gap-[4px]">
                            <label htmlFor="walkin-age" className="text-[11.5px] font-bold text-[#17365d]">
                              Age *
                            </label>
                            <div className="relative">
                              <Calendar aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                              <input
                                id="walkin-age"
                                type="number"
                                min={0}
                                max={120}
                                value={walkInAge}
                                onChange={(e) => {
                                  setWalkInAge(e.target.value);
                                  setWalkInError(null);
                                }}
                                placeholder="28"
                                className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8 pe-2 text-[12.5px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-[4px]">
                            <label htmlFor="walkin-gender" className="text-[11.5px] font-bold text-[#17365d]">
                              Gender
                            </label>
                            <select
                              id="walkin-gender"
                              value={walkInGender}
                              onChange={(e) => setWalkInGender(e.target.value)}
                              className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] px-2.5 text-[12.5px] font-medium text-[#17365d] outline-none focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                            >
                              <option value="">Select</option>
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Existing Patient: OP Number + Age, then Phone */}
                        <div className="grid grid-cols-2 gap-[8px]">
                          <div className="flex flex-col gap-[4px]">
                            <label htmlFor="walkin-op" className="text-[11.5px] font-bold text-[#17365d]">
                              OP Number *
                            </label>
                            <div className="relative">
                              <Hash aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                              <input
                                id="walkin-op"
                                type="text"
                                value={walkInOpNumber}
                                onChange={(e) => {
                                  setWalkInOpNumber(e.target.value);
                                  setWalkInError(null);
                                }}
                                placeholder="OP-2026-4418"
                                className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8 pe-2 text-[12px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-[4px]">
                            <label htmlFor="walkin-age-ex" className="text-[11.5px] font-bold text-[#17365d]">
                              Age *
                            </label>
                            <div className="relative">
                              <Calendar aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                              <input
                                id="walkin-age-ex"
                                type="number"
                                min={0}
                                max={120}
                                value={walkInAge}
                                onChange={(e) => {
                                  setWalkInAge(e.target.value);
                                  setWalkInError(null);
                                }}
                                placeholder="28"
                                className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8 pe-2 text-[12.5px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-[4px]">
                          <label htmlFor="walkin-phone-ex" className="text-[11.5px] font-bold text-[#17365d]">
                            Phone Number *
                          </label>
                          <div className="relative">
                            <Phone aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                            <input
                              id="walkin-phone-ex"
                              type="tel"
                              value={walkInPhone}
                              onChange={(e) => {
                                setWalkInPhone(e.target.value);
                                setWalkInError(null);
                              }}
                              placeholder="+91 98765 43210"
                              className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8.5 pe-3 text-[12.5px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Doctor */}
                    <div className="flex flex-col gap-[4px]">
                      <label htmlFor="walkin-doctor" className="text-[11.5px] font-bold text-[#17365d]">
                        Doctor *
                      </label>
                      <div className="relative">
                        <Stethoscope aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                        <select
                          id="walkin-doctor"
                          value={activeWalkInDoctor?.id || ""}
                          onChange={(e) => setWalkInDoctorId(e.target.value)}
                          className="min-h-[40px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8.5 pe-3 text-[12.5px] font-semibold text-[#17365d] outline-none focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                        >
                          {doctors.map((doc) => (
                            <option key={doc.id} value={doc.id}>
                              {doc.name} · {doc.cabin}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Reason for Visit */}
                    <div className="flex flex-col gap-[5px]">
                      <label htmlFor="walkin-reason" className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#17365d]">
                        <ClipboardList aria-hidden="true" className="h-[13px] w-[13px] text-[#0e74e8]" />
                        <span>Reason for Visit *</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {REASON_CHIPS.map((chip) => {
                          const active = walkInReason.trim().toLowerCase() === chip.toLowerCase();
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => {
                                setWalkInReason(active ? "" : chip);
                                setWalkInError(null);
                              }}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                active
                                  ? "border-[#79cfb9] bg-[#c9f0e6] text-[#144a42]"
                                  : "border-[#dce8f0] bg-[var(--bg-surface)] text-[#47627e] hover:bg-[#f4f8fb]"
                              }`}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        id="walkin-reason"
                        type="text"
                        value={walkInReason}
                        onChange={(e) => {
                          setWalkInReason(e.target.value);
                          setWalkInError(null);
                        }}
                        placeholder="Or type briefly (e.g. fever, check-up)"
                        className="min-h-[38px] w-full rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] px-3 text-[12px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                      />
                    </div>

                    {/* Priority Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={walkInPriority}
                      onClick={() => setWalkInPriority((v) => !v)}
                      className={`flex min-h-[48px] w-full items-center justify-between rounded-[11px] border px-[12px] py-[6px] text-start transition-colors cursor-pointer ${
                        walkInPriority
                          ? "border-[#0e74e8] bg-[#eaf4fb]"
                          : "border-[#e2edf3] bg-[#f8fbfd]"
                      }`}
                    >
                      <div>
                        <p className="text-[12px] font-bold text-[#17365d]">Priority</p>
                        <p className="text-[10.5px] font-medium text-[#6b8299]">
                          Senior or urgent care
                        </p>
                      </div>
                      <span
                        className={`relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full transition-colors ${
                          walkInPriority ? "bg-[#0e74e8]" : "bg-[#cbd5e1]"
                        }`}
                      >
                        <span
                          className={`inline-block h-[16px] w-[16px] transform rounded-full bg-[var(--bg-surface)] shadow-xs transition-transform ${
                            walkInPriority ? "translate-x-[20px]" : "translate-x-[3px]"
                          }`}
                        />
                      </span>
                    </button>

                    {walkInError && (
                      <p role="alert" className="rounded-[9px] border border-[#fecdd3] bg-[#fff1f2] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#be123c]">
                        {walkInError}
                      </p>
                    )}

                    <motion.button
                      type="submit"
                      disabled={submittingWalkIn}
                      whileTap={tapSpring}
                      className="medicueq-cta-primary flex min-h-[44px] w-full items-center justify-center gap-2 px-[16px] text-[13.5px] font-bold disabled:opacity-60 cursor-pointer"
                    >
                      <Ticket aria-hidden="true" className="h-[16px] w-[16px]" />
                      <span>{submittingWalkIn ? "Issuing..." : "Issue Token"}</span>
                      <ArrowRight aria-hidden="true" className="h-[16px] w-[16px]" />
                    </motion.button>
                  </form>
                </section>
              )}

              {/* Right Column: Live Queue + Recently Completed */}
              <div className={`flex flex-col gap-[16px] ${activeTab === "live" ? "lg:col-span-2" : ""}`}>
                {/* Live Queue Card */}
                <section className="medicueq-card flex flex-col gap-[12px] p-[18px]">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="inline-flex items-center gap-[8px] text-[17px] font-bold text-[#17365d]">
                      <Users aria-hidden="true" className="h-[18px] w-[18px] text-[#0e74e8]" />
                      <span>Live Queue</span>
                    </h2>

                    <div className="flex flex-wrap items-center gap-[8px]">
                      <div className="relative">
                        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#6b8299]" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search token or patient"
                          className="min-h-[38px] w-[185px] rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-8 pe-3 text-[12px] text-[#17365d] outline-none placeholder:text-[#8296aa] focus:border-[#0e74e8] focus:bg-[var(--bg-surface)]"
                        />
                      </div>

                      <div className="relative flex items-center">
                        <Filter aria-hidden="true" className="pointer-events-none absolute left-2.5 h-[13px] w-[13px] text-[#6b8299]" />
                        <select
                          value={doctorFilter}
                          onChange={(e) => setDoctorFilter(e.target.value)}
                          className="min-h-[38px] rounded-[10px] border border-[#dce8f0] bg-[#f4f8fb] ps-7 pe-3 text-[12px] font-semibold text-[#17365d] outline-none focus:border-[#0e74e8]"
                        >
                          <option value="all">All Doctors</option>
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setDoctorFilter("all");
                        }}
                        className="min-h-[38px] rounded-[10px] border border-[#0e74e8] bg-[var(--bg-surface)] px-3.5 text-[12px] font-bold text-[#0e74e8] hover:bg-[#eaf4fb] cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {pendingPriorityRows.length > 0 && (
                    <div className="mb-3 rounded-[14px] border border-[#FECDD3] bg-[#FFF7F7] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-extrabold text-[#9F1239]">
                          Priority Verification Queue ({pendingPriorityRows.length})
                        </span>
                        <span className="text-[11px] font-medium text-[#BE123C]">
                          Verify urgent patient request before advancing queue
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {pendingPriorityRows.map((row) => {
                          const isPendingBusy = busyRowId === row.id;
                          const isEmerg = row.requestedPriority === "emergency";
                          const detail =
                            row.urgencyNote ||
                            (isEmerg ? "Accident / Emergency" : "Aged / Priority Case");
                          return (
                            <div
                              key={`pending-${row.id}`}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#FDE2E7] bg-white px-3 py-2 shadow-2xs"
                            >
                              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                <span className="rounded-md bg-[#FFF1F2] border border-[#FECDD3] px-2 py-0.5 text-[12px] font-extrabold text-[#9F1239] tabular-nums">
                                  {row.tokenNumber}
                                </span>
                                <span className="text-[13px] font-bold text-[#17365d]">
                                  {row.patientName}
                                </span>
                                <span className="text-[12px] font-medium text-[#5B7493]">
                                  {row.doctorName} · {row.cabin}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                    isEmerg
                                      ? "bg-[#FFE4E6] text-[#BE123C]"
                                      : "bg-[#FEF3C7] text-[#92400E]"
                                  }`}
                                >
                                  {detail}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isPendingBusy}
                                  onClick={() =>
                                    handlePriorityChange(
                                      row,
                                      isEmerg ? "emergency" : "priority",
                                      "approved"
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-[8px] bg-[#13A47B] hover:bg-[#0F8B69] px-3 py-1.5 text-[11.5px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isPendingBusy}
                                  onClick={() =>
                                    handlePriorityChange(row, "normal", "declined")
                                  }
                                  className="inline-flex items-center rounded-[8px] border border-[#DCEAF7] bg-white hover:bg-[#F4F8FB] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#47627e] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Table Header */}
                  <div className="hidden md:grid grid-cols-[72px_1.1fr_1.1fr_132px_215px] items-center border-b border-[#ebf2f6] px-[8px] pb-[8px] text-[10.5px] font-bold tracking-wider text-[#6b8299]">
                    <span>TOKEN</span>
                    <span>PATIENT</span>
                    <span>DOCTOR / CABIN</span>
                    <span>QUEUE STATUS</span>
                    <span className="text-end">ACTIONS</span>
                  </div>

                  {/* Table Rows */}
                  <div className="flex flex-col divide-y divide-[#eef4f8]">
                    {loading && !snapshot ? (
                      <div aria-busy="true" aria-label="Loading live queue" className="flex flex-col gap-2 py-2 animate-pulse">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="h-[46px] w-full rounded-[10px] bg-[#edf4fa]" />
                        ))}
                      </div>
                    ) : filteredLiveRows.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                        <CheckCircle2 aria-hidden="true" className="h-7 w-7 text-[#159978]" />
                        <p className="text-[13.5px] font-bold text-[#17365d]">
                          No active patients in the queue
                        </p>
                        <p className="text-[12px] font-medium text-[#6b8299]">
                          {searchQuery || doctorFilter !== "all"
                            ? "Try clearing your search or doctor filter."
                            : "Issue a walk-in token to add a patient."}
                        </p>
                      </div>
                    ) : (
                      filteredLiveRows.map((row) => {
                        const pill = getStatusPill(row);
                        const isCalled = row.status === "calling" || row.status === "serving";
                        const isBusy = busyRowId === row.id;
                        const rowHighlight =
                          row.priorityStatus === "pending"
                            ? "bg-[#FFF9FA]"
                            : row.priority === "emergency"
                              ? "bg-[#FFFDFD]"
                              : row.priority === "priority"
                                ? "bg-[#FFFDF5]"
                                : "";

                        return (
                          <div
                            key={row.id}
                            className={`relative flex flex-col gap-2.5 px-[8px] py-[10px] md:grid md:grid-cols-[72px_1.1fr_1.1fr_132px_215px] md:items-center ${rowHighlight}`}
                          >
                            <span className="text-[14px] font-extrabold text-[#17365d] tabular-nums">
                              {row.tokenNumber}
                            </span>

                            <div className="min-w-0">
                              <span className="block truncate text-[13.5px] font-bold text-[#17365d]">
                                {row.patientName}
                              </span>
                              {row.opNumber && (
                                <span className="inline-block text-[11px] font-semibold text-[var(--text-brand)] tabular-nums">
                                  OP: {row.opNumber}
                                </span>
                              )}
                              {row.priorityStatus === "pending" && (
                                <span className="block truncate text-[11px] font-semibold text-[#BE123C]">
                                  {row.urgencyNote ||
                                    (row.requestedPriority === "emergency"
                                      ? "Accident / Emergency"
                                      : "Aged / Priority Case")}
                                </span>
                              )}
                              {row.priorityStatus === "approved" && row.urgencyNote && (
                                <span className="block truncate text-[11px] font-semibold text-[#0D5B4E]">
                                  {row.urgencyNote}
                                </span>
                              )}
                            </div>

                            <span className="truncate text-[12.5px] font-medium text-[#47627e]">
                              {row.doctorName} · {row.cabin}
                            </span>

                            <div>
                              <span
                                className={`inline-flex items-center rounded-full px-[11px] py-[4px] text-[11.5px] font-bold whitespace-nowrap ${pill.className}`}
                              >
                                {pill.label}
                              </span>
                            </div>

                            <div className="relative flex items-center justify-end gap-[6px]">
                              {isCalled ? (
                                <motion.button
                                  type="button"
                                  disabled={isBusy}
                                  whileTap={tapSpring}
                                  onClick={() => handleRowAction(row, "complete")}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-[8px] bg-[#0f294d] px-3 text-[11.5px] font-bold text-[var(--text-on-primary)] hover:bg-[#17365d] cursor-pointer whitespace-nowrap"
                                >
                                  <Check aria-hidden="true" className="h-3.5 w-3.5" />
                                  <span>Complete</span>
                                </motion.button>
                              ) : (
                                <>
                                  <motion.button
                                    type="button"
                                    disabled={isBusy}
                                    whileTap={tapSpring}
                                    onClick={() => handleRowAction(row, "call")}
                                    className="min-h-[32px] rounded-[8px] bg-[#0e74e8] px-3 text-[11.5px] font-bold text-[var(--text-on-primary)] hover:bg-[#095ec0] cursor-pointer whitespace-nowrap"
                                  >
                                    Call
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    disabled={isBusy}
                                    whileTap={tapSpring}
                                    onClick={() =>
                                      handleRowAction(
                                        row,
                                        row.status === "hold" ? "resume" : "hold"
                                      )
                                    }
                                    className="min-h-[32px] rounded-[8px] border border-[#dce8f0] bg-[var(--bg-surface)] px-2.5 text-[11.5px] font-semibold text-[#17365d] hover:bg-[#f4f8fb] cursor-pointer whitespace-nowrap"
                                  >
                                    {row.status === "hold" ? "Resume" : "Hold"}
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    disabled={isBusy}
                                    whileTap={tapSpring}
                                    onClick={() => handleRowAction(row, "skip")}
                                    className="min-h-[32px] rounded-[8px] border border-[#dce8f0] bg-[var(--bg-surface)] px-2.5 text-[11.5px] font-semibold text-[#47627e] hover:bg-[#f4f8fb] cursor-pointer whitespace-nowrap"
                                  >
                                    Skip
                                  </motion.button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMoreId((curr) => (curr === row.id ? null : row.id))
                                }
                                className="inline-flex min-h-[32px] items-center gap-0.5 rounded-[8px] border border-[#dce8f0] bg-[var(--bg-surface)] px-2 text-[11.5px] font-semibold text-[#47627e] hover:bg-[#f4f8fb] cursor-pointer whitespace-nowrap"
                              >
                                <span>More</span>
                                <ChevronDown aria-hidden="true" className="h-3 w-3" />
                              </button>

                              {openMoreId === row.id && (
                                <div className="absolute right-0 top-[36px] z-30 w-[210px] rounded-[10px] border border-[#dce8f0] bg-[var(--bg-surface)] p-1 shadow-md">
                                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6b8299]">
                                    Queue Priority
                                  </div>
                                  {(
                                    [
                                      { value: "priority", label: "Priority (Aged / Urgent)" },
                                      { value: "emergency", label: "Emergency (Severe)" },
                                      { value: "normal", label: "Normal (Routine)" },
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      disabled={isBusy || row.priority === opt.value}
                                      onClick={() => handlePriorityChange(row, opt.value)}
                                      className={`w-full flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-start text-[12px] font-semibold cursor-pointer disabled:cursor-default ${
                                        row.priority === opt.value
                                          ? "bg-[#EAF4FB] text-[#0E74E8]"
                                          : opt.value === "emergency"
                                            ? "text-[#BE123C] hover:bg-[#FFF1F2]"
                                            : "text-[#17365d] hover:bg-[#f4f8fb]"
                                      }`}
                                    >
                                      <span>{opt.label}</span>
                                      {row.priority === opt.value && (
                                        <Check className="h-3 w-3 shrink-0" />
                                      )}
                                    </button>
                                  ))}
                                  <div className="my-1 border-t border-[#eef4f8]" />
                                  {isCalled ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleRowAction(row, "hold")}
                                        className="w-full rounded-[6px] px-2.5 py-1.5 text-start text-[12px] font-semibold text-[#17365d] hover:bg-[#f4f8fb] cursor-pointer"
                                      >
                                        Put on Hold
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRowAction(row, "skip")}
                                        className="w-full rounded-[6px] px-2.5 py-1.5 text-start text-[12px] font-semibold text-[#47627e] hover:bg-[#f4f8fb] cursor-pointer"
                                      >
                                        Skip Patient
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleRowAction(row, "complete")}
                                      className="w-full rounded-[6px] px-2.5 py-1.5 text-start text-[12px] font-semibold text-[#17365d] hover:bg-[#f4f8fb] cursor-pointer"
                                    >
                                      Mark Complete
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Compact Reopen Latest Action */}
                  {completedRows.length > 0 && (
                    <div className="mt-1 flex justify-end">
                      <motion.button
                        type="button"
                        whileTap={tapSpring}
                        onClick={handleReopenLatest}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[9px] border border-[#0e74e8] bg-[var(--bg-surface)] px-3 text-[12px] font-bold text-[#0e74e8] hover:bg-[#eaf4fb] cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Reopen Visit</span>
                      </motion.button>
                    </div>
                  )}
                </section>

                {/* Recently Completed Card */}
                {activeTab === "overview" && (
                  <section className="medicueq-card flex flex-col gap-[10px] px-[18px] py-[14px]">
                    <div className="flex items-center justify-between">
                      <h2 className="inline-flex items-center gap-[8px] text-[15.5px] font-bold text-[#17365d]">
                        <UserCheck aria-hidden="true" className="h-[18px] w-[18px] text-[#159978]" />
                        <span>Recently Completed</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab("completed")}
                        className="inline-flex items-center gap-1 text-[12.5px] font-bold text-[#0e74e8] hover:underline cursor-pointer"
                      >
                        <span>View all completed visits</span>
                        <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-col divide-y divide-[#eef4f8]">
                      {completedRows.slice(0, 3).map((row) => (
                        <div
                          key={row.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-[8px] text-[13px]"
                        >
                          <div className="flex items-center gap-[20px]">
                            <span className="w-[58px] font-extrabold text-[#17365d] tabular-nums">
                              {row.tokenNumber}
                            </span>
                            <span className="w-[110px] font-bold text-[#17365d]">
                              {row.patientName}
                            </span>
                            <span className="text-[#47627e]">
                              {row.doctorName} · {row.cabin}
                            </span>
                          </div>
                          <span className="text-[12px] font-medium text-[#6b8299] tabular-nums">
                            Completed at {row.completedAtLabel || "Just now"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      <PortalToast message={notice} />
    </div>
  );
}
