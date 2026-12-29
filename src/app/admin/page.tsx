"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  MessageSquare,
  MonitorPlay,
  MoreVertical,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  User,
  X,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import {
  formatClinicTime,
  getLocalDateIso,
  getLocalMonthPrefix,
  syncClientClockFromServer,
} from "@/lib/dateUtils";
import { deriveDoctorPrefix } from "@/lib/utils";
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import { PortalToast } from "@/components/portal/PortalToast";
import { StaffAvatar } from "@/components/portal/StaffAvatar";
import type { DoctorStatus, Token } from "@/lib/types";
import {
  ADMIN_CREDENTIALS,
  DEFAULT_CLINIC_BOOKING_STATUS,
  DEFAULT_PATIENT_REPORTS,
  DEFAULT_PORTAL_DOCTORS,
  downloadExcelReport,
  downloadPdfReport,
  getAdminSession,
  loadClinicBookingStatus,
  loadPortalDoctors,
  saveClinicBookingStatus,
  savePortalDoctors,
  setAdminSession,
  type ClinicBookingStatus,
  type PatientReportRow,
  type PortalDoctorAccount,
} from "@/lib/portalAuth";

type AdminTab = "settings" | "reports" | "system";
type ReportMode = "daily" | "monthly" | "custom";

export default function AdminDashboardPage() {
  const prefersReduced = useReducedMotion();
  const { snapshot, connected, refresh } = useQueueStream();
  const isLiveBackend = Boolean(snapshot && snapshot.doctors.length > 0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Admin Auth Gate
  const [hydrated, setHydrated] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Navigation & Shared Roster (synced directly from Neon snapshot.doctors)
  const [activeTab, setActiveTab] = useState<AdminTab>("settings");
  const [localDoctorMeta, setLocalDoctorMeta] = useState<PortalDoctorAccount[]>(DEFAULT_PORTAL_DOCTORS);
  const setDoctors = setLocalDoctorMeta;
  const doctors: PortalDoctorAccount[] = useMemo(() => {
    if (isLiveBackend && snapshot) {
      return snapshot.doctors.map((d) => {
        const meta = localDoctorMeta.find(
          (m) =>
            m.id === d.id ||
            m.name.trim().toLowerCase() === d.name.trim().toLowerCase()
        );
        return {
          id: d.id,
          name: d.name,
          role: d.specialty || meta?.role || "Consultant",
          hours: meta?.hours || "09:00 AM – 05:00 PM",
          cabin: d.cabin,
          username: meta?.username || `${d.id}@medcueq.com`,
          password: meta?.password || "",
          prefix: `${deriveDoctorPrefix(d.name, d.prefix)}-`,
          avatarUrl: d.avatarUrl ?? meta?.avatarUrl ?? null,
          status: d.status,
          attendedCount: d.completedToday ?? 0,
        };
      });
    }
    return localDoctorMeta;
  }, [isLiveBackend, snapshot, localDoctorMeta]);
  const [bookingStatus, setBookingStatus] = useState<ClinicBookingStatus>(
    DEFAULT_CLINIC_BOOKING_STATUS
  );
  const selectedClinic = {
    name: bookingStatus.clinicName || "Apollo City OPD",
    location: bookingStatus.clinicLocation || "Chennai",
  };

  // WhatsApp / SMS Alert Rules
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [alertThreshold, setAlertThreshold] = useState<5 | 3 | 2>(3);
  const [whatsappEnabled, setWhatsappEnabled] = useState(true);
  const [smsFallbackEnabled, setSmsFallbackEnabled] = useState(true);

  // Reports Tab State
  const [reportMode, setReportMode] = useState<ReportMode>("daily");
  const [reportDoctorFilter, setReportDoctorFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState(() => getLocalDateIso());
  const [toDate, setToDate] = useState(() => getLocalDateIso());

  // Add Doctor Modal State
  const [addDoctorOpen, setAddDoctorOpen] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocRole, setNewDocRole] = useState("");
  const [newDocCabin, setNewDocCabin] = useState("Cabin 4");
  const [newDocPrefix, setNewDocPrefix] = useState("R-");
  const [newDocHours, setNewDocHours] = useState("09:00 AM – 01:00 PM");
  const [newDocUsername, setNewDocUsername] = useState("");
  const [newDocPassword, setNewDocPassword] = useState("");
  const [addDocError, setAddDocError] = useState<string | null>(null);

  // Other Modals / Popovers
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [resetModalDoc, setResetModalDoc] = useState<PortalDoctorAccount | null>(null);
  const [newResetPassword, setNewResetPassword] = useState("");
  const [loginPreviewOpen, setLoginPreviewOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const { data: session, isPending: sessionPending } = useSession();

  useEffect(() => {
    setDoctors(loadPortalDoctors());
    setBookingStatus(loadClinicBookingStatus());
    fetch("/api/clinic-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.status) {
          setBookingStatus(data.status);
          saveClinicBookingStatus(data.status);
        }
      })
      .catch(() => {});
    setHydrated(true);
  }, []);

  useEffect(() => {
    syncClientClockFromServer(snapshot?.updatedAt);
  }, [snapshot?.updatedAt]);

  useEffect(() => {
    const role = (session?.user as { role?: string } | undefined)?.role;
    setAuthenticated(Boolean(session?.user && role === "admin"));
  }, [session]);

  const handleSaveBookingStatus = async (next: ClinicBookingStatus) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    setBookingStatus(stamped);
    saveClinicBookingStatus(stamped);
    try {
      await fetch("/api/clinic-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stamped),
      });
    } catch {
      // localStorage already persisted
    }
    showToast(
      stamped.isOpen
        ? "Customer token booking is now OPEN."
        : `Customer token booking CLOSED (${stamped.reason}).`
    );
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const result = await signIn.email({
        email: loginUsername.trim().toLowerCase(),
        password: loginPassword,
      });
      if (result.error) {
        setLoginError(result.error.message || "Invalid admin email or password.");
        return;
      }
      const nextSession = await authClient.getSession();
      const role = (nextSession?.data?.user as { role?: string } | undefined)?.role;
      if (role !== "admin") {
        await signOut();
        setLoginError("This account does not have administrator access.");
        return;
      }
      setAdminSession(true);
      setAuthenticated(true);
      setLoginPassword("");
    } catch {
      setLoginError("Unable to sign in right now. Please try again.");
    }
  };

  const handleAdminLogout = async () => {
    await signOut().catch(() => {});
    setAdminSession(false);
    setAuthenticated(false);
    setLoginUsername("");
    setLoginPassword("");
  };

  const handleToggleDoctorStatus = async (doc: PortalDoctorAccount) => {
    const nextStatus: DoctorStatus = doc.status === "active" ? "break" : "active";
    const updated = doctors.map((d) =>
      d.id === doc.id ? { ...d, status: nextStatus } : d
    );
    setDoctors(updated);
    savePortalDoctors(updated);
    try {
      await fetch("/api/doctors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorId: doc.id, status: nextStatus }),
      });
      await refresh();
    } catch {
      // Fallback to localStorage state when DB is disconnected
    }
    showToast(
      `${doc.name} is now ${nextStatus === "active" ? "Active today" : "On break"}.`
    );
  };

  const handleDoctorFieldChange = (
    id: string,
    field: "hours" | "cabin",
    value: string
  ) => {
    const updated = doctors.map((d) =>
      d.id === id ? { ...d, [field]: value } : d
    );
    setDoctors(updated);
    savePortalDoctors(updated);
    showToast(`Updated ${field === "hours" ? "consultation hours" : "cabin assignment"}.`);
  };

  const handleAddDoctorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !newDocName.trim() ||
      !newDocRole.trim() ||
      !newDocUsername.trim() ||
      newDocPassword.trim().length < 4
    ) {
      setAddDocError("Please fill all fields (password must be at least 4 characters).");
      return;
    }
    if (
      doctors.some(
        (d) => d.username.toLowerCase() === newDocUsername.trim().toLowerCase()
      )
    ) {
      setAddDocError("A doctor with this login username already exists.");
      return;
    }

    const created: PortalDoctorAccount = {
      id: `doc-${Date.now()}`,
      name: newDocName.trim(),
      role: newDocRole.trim(),
      hours: newDocHours,
      cabin: newDocCabin,
      username: newDocUsername.trim().toLowerCase(),
      password: newDocPassword.trim(),
      prefix: newDocPrefix.trim().endsWith("-")
        ? newDocPrefix.trim().toUpperCase()
        : `${newDocPrefix.trim().toUpperCase()}-`,
      status: "active",
      attendedCount: 0,
    };

    const updated = [...doctors, created];
    setDoctors(updated);
    savePortalDoctors(updated);

    try {
      const deptId = snapshot?.departments?.[0]?.id;
      let createdDoctorId: string | undefined;
      if (deptId) {
        const docRes = await fetch("/api/doctors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: created.name,
            specialty: created.role,
            departmentId: deptId,
            cabin: created.cabin,
            prefix: created.prefix.replace(/-$/, ""),
          }),
        });
        if (docRes.ok) {
          const docData = await docRes.json();
          createdDoctorId = docData?.id;
        }
      }

      // Create the real Better Auth login account in Neon linked to this doctor
      await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: created.name,
          email: created.username,
          password: created.password,
          role: "doctor",
          doctorId: createdDoctorId || created.id,
        }),
      });

      await refresh();
    } catch {
      // Surface via toast below
    }

    setAddDoctorOpen(false);
    setAddDocError(null);
    setNewDocName("");
    setNewDocRole("");
    setNewDocUsername("");
    setNewDocPassword("");
    showToast(`${created.name} added with login credentials.`);
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalDoc || newResetPassword.trim().length < 8) {
      showToast("Password must be at least 8 characters.");
      return;
    }
    const email = resetModalDoc.username;
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password: newResetPassword.trim(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || `Could not reset password for ${email}.`);
        return;
      }
    } catch {
      showToast("Network error while resetting password.");
      return;
    }
    const updated = doctors.map((d) =>
      d.id === resetModalDoc.id ? { ...d, password: newResetPassword.trim() } : d
    );
    setDoctors(updated);
    savePortalDoctors(updated);
    setResetModalDoc(null);
    setNewResetPassword("");
    showToast(`Password updated in database for ${email}.`);
  };

  const handleResetDayQueue = async () => {
    try {
      await fetch("/api/admin/reset", { method: "POST" });
      await refresh();
      showToast("Day queue reset to clean demo baseline.");
    } catch {
      showToast("Day queue reset locally.");
    }
  };

  const liveReportRows: PatientReportRow[] = useMemo(() => {
    if (!isLiveBackend || !snapshot) return DEFAULT_PATIENT_REPORTS;
    return snapshot.tokens.map((t: Token) => {
      const created = t.createdAt ? new Date(t.createdAt) : new Date();
      const finished = t.completedAt ? new Date(t.completedAt) : null;
      const dateIso = getLocalDateIso(created);
      const waitMin = finished
        ? Math.max(1, Math.round((finished.getTime() - created.getTime()) / 60_000))
        : 0;
      return {
        token: t.tokenNumber,
        patientName: t.patientName,
        doctorName: t.doctorName || "Assigned Doctor",
        cabin: t.cabin || "Cabin",
        reason: t.reason || "General consultation",
        note: t.note ?? "",
        dateIso,
        completedAt: finished ? formatClinicTime(finished) : "—",
        status:
          t.status === "completed"
            ? "Completed"
            : t.status === "skipped"
              ? "Skipped"
              : "Waiting",
        waitMin,
      };
    });
  }, [isLiveBackend, snapshot]);

  const filteredReportRows = useMemo(() => {
    const todayIso = getLocalDateIso();
    const monthPrefix = getLocalMonthPrefix();
    return liveReportRows.filter((row) => {
      if (reportDoctorFilter !== "all" && row.doctorName !== reportDoctorFilter) {
        return false;
      }
      if (reportMode === "daily") {
        return row.dateIso === todayIso;
      }
      if (reportMode === "monthly") {
        return row.dateIso.startsWith(monthPrefix);
      }
      return row.dateIso >= fromDate && row.dateIso <= toDate;
    });
  }, [liveReportRows, reportDoctorFilter, reportMode, fromDate, toDate]);

  const reportPeriodLabel =
    reportMode === "daily"
      ? "Daily (27 Dec 2026)"
      : reportMode === "monthly"
        ? "Monthly (Dec 2026)"
        : `Custom (${fromDate} to ${toDate})`;

  if (!hydrated || sessionPending) {
    return null;
  }

  // Admin Login Gate
  if (!authenticated) {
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
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4FF] text-[var(--text-brand)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mt-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Portal Security</span>
            </div>
            <h1 className="text-[22px] font-extrabold text-[var(--text-primary)] mt-1">
              Admin Sign In
            </h1>
            <p className="text-[13px] text-[#5B7493]">
              Enter your administrator credentials to manage doctors, alerts, and reports.
            </p>
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <label className="block">
              <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                Admin Username
              </span>
              <input
                type="email"
                autoComplete="username"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="admin@medcueq.com"
                className="mt-1.5 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
              />
            </label>

            <label className="block">
              <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                Password
              </span>
              <div className="relative mt-1.5">
                <input
                  type={showLoginPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 pe-10 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B7493]"
                  aria-label="Toggle password visibility"
                >
                  {showLoginPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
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
              <span>Sign In to Admin Panel</span>
            </button>
          </form>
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
      <aside className="hidden md:flex w-[212px] xl:w-[232px] shrink-0 bg-white/92 backdrop-blur-md border-r border-[#DCEAF7] flex-col justify-between px-3.5 py-4 select-none">
        <div className="space-y-4">
          {/* Brand */}
          <div className="px-1">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[38px] w-auto object-contain"
            />
            <p className="text-[11px] font-semibold text-[#4B6B8F] mt-0.5 ps-1">
              Admin Portal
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

          {/* Navigation (Queue Console and Users & Access removed as requested) */}
          <nav className="space-y-1">
            <Link
              href="/doctor"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#2E4D70] hover:bg-[#F0F7FF] font-semibold text-[13px] transition-colors"
            >
              <Stethoscope className="w-4 h-4 shrink-0 text-[#4B6B8F]" />
              <span>Doctor View</span>
            </Link>

            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors ${
                activeTab === "settings"
                  ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.25)]"
                  : "text-[#2E4D70] hover:bg-[#F0F7FF]"
              }`}
            >
              <Settings
                className={`w-4 h-4 shrink-0 ${
                  activeTab === "settings" ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                }`}
              />
              <span>Admin Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("reports")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors text-start ${
                activeTab === "reports"
                  ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.25)]"
                  : "text-[#2E4D70] hover:bg-[#F0F7FF]"
              }`}
            >
              <FileText
                className={`w-4 h-4 shrink-0 ${
                  activeTab === "reports" ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                }`}
              />
              <span>Reports</span>
            </button>

            <Link
              href="/display"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#2E4D70] hover:bg-[#F0F7FF] font-semibold text-[13px] transition-colors"
            >
              <MonitorPlay className="w-4 h-4 shrink-0 text-[#4B6B8F]" />
              <span>TV Display</span>
            </Link>

            <button
              type="button"
              onClick={() => setActiveTab("system")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors text-start ${
                activeTab === "system"
                  ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.25)]"
                  : "text-[#2E4D70] hover:bg-[#F0F7FF]"
              }`}
            >
              <SlidersHorizontal
                className={`w-4 h-4 shrink-0 ${
                  activeTab === "system" ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                }`}
              />
              <span>System Settings</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-2 pt-3 border-t border-[#E6F0FA]">
          <div
            className={`rounded-xl border px-3 py-1.5 flex items-center gap-2 ${
              bookingStatus.isOpen
                ? "bg-[#D8F7EE] border-[#B8ECDD] text-[#0F5D48]"
                : "bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                bookingStatus.isOpen ? "bg-[#13A47B] animate-pulse" : "bg-[#BE123C]"
              }`}
            />
            <span className="text-[12px] font-semibold">
              {bookingStatus.isOpen ? "Clinic Open · Live" : "Booking Closed"}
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
            onClick={handleAdminLogout}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#F5FAFF] border border-[#DCEAF7] hover:bg-[#FFF1F2] hover:border-[#FECDD3] transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-full bg-[#E1EEFF] text-[var(--text-brand)] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5" />
              </div>
              <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                Admin · Sign Out
              </span>
            </div>
            <LogOut className="w-3.5 h-3.5 text-[#5B7493] shrink-0" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-5 xl:px-7 py-4 flex flex-col gap-4">
        {/* Tablet Portrait & Mobile Navigation Pill Bar (< md) */}
        <nav
          aria-label="Admin mobile navigation"
          className="md:hidden flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              { key: "settings", label: "Admin Settings" },
              { key: "reports", label: "Reports" },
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
            href="/doctor"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-4 text-[13px] font-semibold text-[var(--text-secondary)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
          >
            Doctor View
          </Link>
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
              <ShieldCheck className="w-5 h-5 text-[var(--text-brand)]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[23px] font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
                {activeTab === "reports"
                  ? "Patient & Attendance Reports"
                  : activeTab === "system"
                    ? "System Settings"
                    : "Admin Settings"}
              </h1>
              <p className="text-[13px] text-[#5B7493] font-medium">
                {activeTab === "reports"
                  ? "Filter daily, monthly, or custom date ranges and export as PDF or Excel."
                  : activeTab === "system"
                    ? "Control customer token booking for holidays, closures, and queue maintenance."
                    : "Manage doctors, unique login credentials, and patient alerts."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 relative">
            <div className="flex items-center gap-2 rounded-full bg-white/95 border border-[#DCEAF7] px-3 py-1.5 shadow-sm text-[12.5px] font-semibold text-[var(--text-primary)]">
              <ConnectionStatusPill connected={connected || !isLiveBackend} />
              <span aria-hidden="true" className="text-[#C4D6EA]">|</span>
              <span className="tabular-nums text-[#355273]">
                Today: {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setAddDoctorOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-4 py-2 text-[12.5px] font-bold shadow-[0_6px_16px_rgba(14,116,232,0.25)] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Doctor</span>
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen((o) => !o)}
              aria-label="Notifications"
              className="w-9 h-9 rounded-full bg-white/95 border border-[#DCEAF7] shadow-sm flex items-center justify-center text-[#355273] hover:bg-[#F3F9FF] transition-colors relative"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--bg-primary)] text-[var(--text-on-primary)] text-[10px] font-bold flex items-center justify-center">
                2
              </span>
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-xl p-3.5 z-40">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] font-bold text-[var(--text-primary)]">Admin Alerts</span>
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
                    WhatsApp alerts active: notifying patients <strong>{alertThreshold} ahead</strong>.
                  </div>
                  <div className="rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] px-3 py-2 text-[#355273]">
                    {doctors.length} doctors configured with unique portal logins.
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {activeTab === "system" ? (
          /* System Settings Tab: Holiday / Closure Booking Control & Queue Maintenance */
          <section className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8F1FA]">
                <div>
                  <h2 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                    Customer Token Booking Status
                  </h2>
                  <p className="text-[13px] text-[#5B7493] mt-0.5">
                    Close online patient booking during public holidays or clinic closures.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-3 py-1 text-[12px] font-bold ${
                      bookingStatus.isOpen
                        ? "bg-[#D9F7EE] text-[#0D6B53]"
                        : "bg-[#FFF1F2] text-[#BE123C]"
                    }`}
                  >
                    {bookingStatus.isOpen ? "Booking Open" : "Booking Closed"}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bookingStatus.isOpen}
                    onClick={() =>
                      handleSaveBookingStatus({
                        ...bookingStatus,
                        isOpen: !bookingStatus.isOpen,
                      })
                    }
                    className={`w-12 h-6.5 rounded-full p-0.5 transition-colors ${
                      bookingStatus.isOpen ? "bg-[#13A47B]" : "bg-[#BE123C]"
                    }`}
                  >
                    <span
                      className={`block w-5.5 h-5.5 rounded-full bg-[var(--bg-surface)] shadow transition-transform ${
                        bookingStatus.isOpen ? "translate-x-5.5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Hospital Profile (stored in PostgreSQL ClinicSettings) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b border-[#E8F1FA]">
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    Hospital / Clinic Name
                  </span>
                  <input
                    type="text"
                    value={bookingStatus.clinicName || ""}
                    onChange={(e) =>
                      setBookingStatus((prev) => ({ ...prev, clinicName: e.target.value }))
                    }
                    placeholder="Apollo City OPD"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    Location / Branch
                  </span>
                  <input
                    type="text"
                    value={bookingStatus.clinicLocation || ""}
                    onChange={(e) =>
                      setBookingStatus((prev) => ({ ...prev, clinicLocation: e.target.value }))
                    }
                    placeholder="Chennai"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    TV Display Tagline
                  </span>
                  <input
                    type="text"
                    value={bookingStatus.clinicTagline || ""}
                    onChange={(e) =>
                      setBookingStatus((prev) => ({ ...prev, clinicTagline: e.target.value }))
                    }
                    placeholder="Your health. Our priority."
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                  />
                </label>
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    Reception Desk Phone / Ext
                  </span>
                  <input
                    type="text"
                    value={bookingStatus.supportPhone || ""}
                    onChange={(e) =>
                      setBookingStatus((prev) => ({ ...prev, supportPhone: e.target.value }))
                    }
                    placeholder="Extension 101"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                  />
                </label>
              </div>

              <div>
                <p className="text-[12px] font-bold text-[#5B7493] mb-2">
                  Closure Reason Preset
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    "Public Holiday",
                    "Clinic Closed Today",
                    "Maintenance / Staff Meeting",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setBookingStatus((prev) => ({ ...prev, reason: preset }))
                      }
                      className={`rounded-xl px-3.5 py-2 text-[12.5px] font-bold border transition-colors ${
                        bookingStatus.reason === preset
                          ? "bg-[#EEF6FF] border-[var(--bg-primary)] text-[var(--text-brand)]"
                          : "bg-[#F8FBFE] border-[#DCEAF7] text-[#476485] hover:bg-[#F0F7FF]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                    Message Shown to Customers
                  </span>
                  <textarea
                    rows={3}
                    value={bookingStatus.message}
                    onChange={(e) =>
                      setBookingStatus((prev) => ({ ...prev, message: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 resize-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                    Reopen Schedule
                  </span>
                  <input
                    type="text"
                    value={bookingStatus.reopenInfo}
                    onChange={(e) =>
                      setBookingStatus((prev) => ({
                        ...prev,
                        reopenInfo: e.target.value,
                      }))
                    }
                    placeholder="Reopens tomorrow at 09:00 AM"
                    className="mt-1.5 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-[12px] text-[#5B7493]">
                  When closed, the <strong>Get Your Token</strong> button is locked on the patient portal.
                </p>
                <button
                  type="button"
                  onClick={() => handleSaveBookingStatus(bookingStatus)}
                  className="rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-5 py-2.5 text-[13.5px] font-bold shadow-sm transition-colors"
                >
                  Save Booking Settings
                </button>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 space-y-3">
                <h3 className="text-[15.5px] font-extrabold text-[var(--text-primary)]">
                  Patient Portal Preview
                </h3>
                <div
                  className={`rounded-xl border p-4 space-y-1.5 ${
                    bookingStatus.isOpen
                      ? "bg-[#E8F8F4] border-[#C2ECE1]"
                      : "bg-[#FFF1F2] border-[#FECDD3]"
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      bookingStatus.isOpen
                        ? "bg-[#D9F7EE] text-[#0D6B53]"
                        : "bg-[var(--bg-surface)] text-[#BE123C]"
                    }`}
                  >
                    {bookingStatus.isOpen ? "Open Now" : `Closed · ${bookingStatus.reason}`}
                  </span>
                  <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    {bookingStatus.isOpen
                      ? "Patients can book new OPD tokens normally."
                      : bookingStatus.message}
                  </p>
                  {!bookingStatus.isOpen && (
                    <p className="text-[11.5px] font-bold text-[#BE123C]">
                      {bookingStatus.reopenInfo}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 space-y-3">
                <h3 className="text-[15.5px] font-extrabold text-[var(--text-primary)]">
                  Daily Queue Maintenance
                </h3>
                <p className="text-[12.5px] text-[#5B7493]">
                  Reset today&apos;s demo queue counters back to the initial baseline.
                </p>
                <button
                  type="button"
                  onClick={handleResetDayQueue}
                  className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#EAF4FF] text-[var(--text-primary)] py-2.5 text-[13px] font-bold transition-colors"
                >
                  Reset Day Queue
                </button>
              </div>
            </div>
          </section>
        ) : activeTab === "reports" ? (
          /* Dedicated Reports Tab */
          <section className="flex-1 flex flex-col gap-4">
            {/* Filter & Export Controls */}
            <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                    Export Patient Reports
                  </h2>
                  <p className="text-[12.5px] text-[#5B7493]">
                    Choose Daily, Monthly, or a Custom Date Range and download as PDF or Excel.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadExcelReport(
                        `medcueq-patients-${reportMode}`,
                        `MedcueQ Patient Report — ${reportPeriodLabel}`,
                        filteredReportRows
                      );
                      showToast("Excel report (.xls) downloaded.");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#13A47B] hover:bg-[#0E8A67] text-[var(--text-on-primary)] px-4 py-2.5 text-[13px] font-bold shadow-sm transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Download Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      downloadPdfReport(
                        `medcueq-patients-${reportMode}`,
                        `MedcueQ Patient Report - ${reportPeriodLabel}`,
                        `${selectedClinic.name} (${selectedClinic.location}) | Records: ${filteredReportRows.length}`,
                        filteredReportRows
                      );
                      showToast("PDF report downloaded.");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#10386B] hover:bg-[#0B2B54] text-[var(--text-on-primary)] px-4 py-2.5 text-[13px] font-bold shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>

              {/* Mobile Filter Sheet Trigger */}
              <div className="flex md:hidden pt-2 border-t border-[#E8F1FA]">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-4 text-[13px] font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <SlidersHorizontal aria-hidden="true" className="w-4 h-4 text-[var(--text-brand)]" />
                  <span>Filter Reports ({filteredReportRows.length})</span>
                </button>
              </div>

              <div className="hidden md:grid grid-cols-4 gap-3 pt-2 border-t border-[#E8F1FA]">
                <div>
                  <span className="block text-[11.5px] font-bold text-[#5B7493] mb-1">
                    Report Period
                  </span>
                  <div className="inline-flex w-full rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] p-1">
                    {(["daily", "monthly", "custom"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setReportMode(m)}
                        className={`flex-1 py-1.5 rounded-lg text-[12px] font-bold capitalize transition-colors ${
                          reportMode === m
                            ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)]"
                            : "text-[#476485] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="block text-[11.5px] font-bold text-[#5B7493] mb-1">
                    Doctor Filter
                  </span>
                  <select
                    value={reportDoctorFilter}
                    onChange={(e) => setReportDoctorFilter(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px] font-semibold text-[var(--text-primary)]"
                  >
                    <option value="all">All Doctors</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.cabin})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11.5px] font-bold text-[#5B7493] mb-1">
                    From Date
                  </span>
                  <input
                    type="date"
                    disabled={reportMode !== "custom"}
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px] font-semibold text-[var(--text-primary)] disabled:opacity-50"
                  />
                </label>

                <label className="block">
                  <span className="block text-[11.5px] font-bold text-[#5B7493] mb-1">
                    To Date
                  </span>
                  <input
                    type="date"
                    disabled={reportMode !== "custom"}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px] font-semibold text-[var(--text-primary)] disabled:opacity-50"
                  />
                </label>
              </div>
            </div>

            {/* Report Table */}
            <div className="flex-1 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 overflow-x-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[15.5px] font-extrabold text-[var(--text-primary)]">
                  Patient Visit Records ({filteredReportRows.length})
                </h3>
                <span className="rounded-full bg-[#E8F8F4] text-[#0D6B53] px-3 py-1 text-[12px] font-bold">
                  {reportPeriodLabel}
                </span>
              </div>

              {/* Mobile stacked cards (< sm) */}
              <div className="sm:hidden space-y-2.5">
                {filteredReportRows.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
                    No patient records match this date range.
                  </p>
                ) : (
                  filteredReportRows.map((row) => (
                    <div
                      key={`mob-${row.token}-${row.dateIso}`}
                      className="rounded-2xl border border-[#E8F1FA] bg-[#F8FBFE] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-extrabold text-[var(--text-brand)] tabular-nums">
                          {row.token}
                        </span>
                        <span className="rounded-full bg-[#D9F7EE] text-[#0D6B53] px-2.5 py-0.5 text-[11px] font-bold">
                          {row.status}
                        </span>
                      </div>
                      <p className="text-[14px] font-bold text-[var(--text-primary)]">
                        {row.patientName}
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)]">
                        {row.doctorName} · {row.cabin} · {row.reason}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-[11.5px] text-[var(--text-muted)] tabular-nums">
                        <span>{row.dateIso} · {row.completedAt}</span>
                        <span className="font-semibold text-[var(--text-primary)]">{row.waitMin} min wait</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden sm:table w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[#E8F1FA] text-[11.5px] font-bold uppercase tracking-wider text-[#5B7493]">
                    <th className="py-2.5 pe-3">Token</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Doctor</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Wait</th>
                    <th className="py-2.5 ps-3 text-end">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F6FC] text-[13px]">
                  {filteredReportRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#5B7493]">
                        No patient records match this date range.
                      </td>
                    </tr>
                  ) : (
                    filteredReportRows.map((row) => (
                      <tr key={`${row.token}-${row.dateIso}`} className="hover:bg-[#F8FBFE]">
                        <td className="py-3 pe-3 font-extrabold text-[var(--text-brand)] tabular-nums">
                          {row.token}
                        </td>
                        <td className="py-3 px-3 font-bold text-[var(--text-primary)]">
                          {row.patientName}
                        </td>
                        <td className="py-3 px-3 text-[#3C5878]">
                          {row.doctorName} · {row.cabin}
                        </td>
                        <td className="py-3 px-3 text-[#3C5878]">{row.reason}</td>
                        <td className="py-3 px-3 tabular-nums text-[#5B7493]">
                          {row.dateIso} · {row.completedAt}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-[var(--text-primary)] font-semibold">
                          {row.waitMin} min
                        </td>
                        <td className="py-3 ps-3 text-end">
                          <span className="rounded-full bg-[#D9F7EE] text-[#0D6B53] px-2.5 py-0.5 text-[11px] font-bold">
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          /* Admin Settings View (Report sections removed and moved to Reports tab) */
          <>
            {/* Row 1: Doctor Profile & Schedule Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {doctors.map((doc) => (
                <motion.section
                  key={doc.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <StaffAvatar
                        id={doc.id}
                        name={doc.name}
                        avatarUrl={doc.avatarUrl}
                        size={40}
                        status={doc.status}
                      />
                      <div>
                        <h2 className="text-[18px] font-extrabold text-[var(--text-primary)] leading-tight">
                          {doc.name}
                        </h2>
                        <p className="text-[12.5px] text-[#5B7493] font-medium">{doc.role}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleDoctorStatus(doc)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold transition-colors ${
                        doc.status === "active"
                          ? "bg-[#D9F7EE] text-[#0D6B53]"
                          : "bg-[#FEF3C7] text-[#92400E]"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          doc.status === "active" ? "bg-[#13A47B]" : "bg-[#D97706]"
                        }`}
                      />
                      <span>{doc.status === "active" ? "Active today" : "On break"}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#5B7493] mb-1">
                        <Clock className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                        <span>Today&apos;s Hours</span>
                      </span>
                      <select
                        value={doc.hours}
                        onChange={(e) => handleDoctorFieldChange(doc.id, "hours", e.target.value)}
                        className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-2.5 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                      >
                        <option value="09:00 AM – 01:00 PM">09:00 AM – 01:00 PM</option>
                        <option value="10:00 AM – 02:00 PM">10:00 AM – 02:00 PM</option>
                        <option value="02:00 PM – 06:00 PM">02:00 PM – 06:00 PM</option>
                        <option value="09:00 AM – 05:00 PM">09:00 AM – 05:00 PM</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#5B7493] mb-1">
                        <Building2 className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                        <span>Cabin Assignment</span>
                      </span>
                      <select
                        value={doc.cabin}
                        onChange={(e) => handleDoctorFieldChange(doc.id, "cabin", e.target.value)}
                        className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-2.5 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                      >
                        <option value="Cabin 1">Cabin 1</option>
                        <option value="Cabin 2">Cabin 2</option>
                        <option value="Cabin 3">Cabin 3</option>
                        <option value="Cabin 4">Cabin 4</option>
                        <option value="Cabin 5">Cabin 5</option>
                      </select>
                    </label>
                  </div>

                  <div className="pt-2.5 border-t border-[#E8F1FA] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-[#476485] font-medium">
                      <Lock className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                      <span>Login: {doc.username}</span>
                    </span>
                    <span className="text-[#476485] font-semibold">
                      Profile: <strong className="text-[var(--text-primary)]">{doc.prefix}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetModalDoc(doc)}
                      className="inline-flex items-center gap-1 text-[var(--text-brand)] hover:text-[#095EC0] font-bold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                  </div>
                </motion.section>
              ))}
            </div>

            {/* Row 2: WhatsApp/SMS Alert Rules + Doctor Login & Queue Isolation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch flex-1">
              {/* Left: WhatsApp/SMS Alert Rules */}
              <section className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4.5 h-4.5 text-[var(--text-brand)]" />
                      <h2 className="text-[16.5px] font-extrabold text-[var(--text-primary)]">
                        WhatsApp/SMS Alert Rules
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#D9F7EE] text-[#0D6B53] px-2.5 py-0.5 text-[11.5px] font-bold">
                        {alertsEnabled ? "Enabled" : "Paused"}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={alertsEnabled}
                        onClick={() => setAlertsEnabled((v) => !v)}
                        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
                          alertsEnabled ? "bg-[#13A47B]" : "bg-[#CBD5E1]"
                        }`}
                      >
                        <span
                          className={`block w-4.5 h-4.5 rounded-full bg-[var(--bg-surface)] shadow transition-transform ${
                            alertsEnabled ? "translate-x-4.5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <p className="text-[12.5px] text-[#5B7493]">
                    Notify patients when they are this many places away.
                  </p>

                  <div className="grid grid-cols-3 gap-2.5">
                    {([5, 3, 2] as const).map((num) => {
                      const selected = alertThreshold === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            setAlertThreshold(num);
                            showToast(`Alert threshold set to ${num} patients ahead.`);
                          }}
                          className={`rounded-xl px-3 py-2.5 text-center border transition-all relative ${
                            selected
                              ? "border-2 border-[var(--bg-primary)] bg-[#EEF6FF] shadow-sm"
                              : "border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#F0F7FF]"
                          }`}
                        >
                          <p className="text-[14px] font-extrabold text-[var(--text-primary)] tabular-nums">
                            {num} ahead
                          </p>
                          <p
                            className={`text-[11px] font-semibold ${
                              selected ? "text-[var(--text-brand)]" : "text-[#5B7493]"
                            }`}
                          >
                            {selected ? "Selected" : "patients"}
                          </p>
                          {selected && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--text-brand)] absolute top-2 right-2" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0">
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[13.5px] font-bold text-[var(--text-primary)]">WhatsApp</p>
                          <p className="text-[11.5px] text-[#5B7493]">
                            Rich token and queue updates
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={whatsappEnabled}
                        onClick={() => setWhatsappEnabled((v) => !v)}
                        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
                          whatsappEnabled ? "bg-[var(--bg-primary)]" : "bg-[#CBD5E1]"
                        }`}
                      >
                        <span
                          className={`block w-4.5 h-4.5 rounded-full bg-[var(--bg-surface)] shadow transition-transform ${
                            whatsappEnabled ? "translate-x-4.5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#E0F2FE] text-[var(--text-brand)] flex items-center justify-center shrink-0">
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[13.5px] font-bold text-[var(--text-primary)]">SMS fallback</p>
                          <p className="text-[11.5px] text-[#5B7493]">
                            Deliver if WhatsApp is unavailable
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={smsFallbackEnabled}
                        onClick={() => setSmsFallbackEnabled((v) => !v)}
                        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
                          smsFallbackEnabled ? "bg-[var(--bg-primary)]" : "bg-[#CBD5E1]"
                        }`}
                      >
                        <span
                          className={`block w-4.5 h-4.5 rounded-full bg-[var(--bg-surface)] shadow transition-transform ${
                            smsFallbackEnabled ? "translate-x-4.5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#E8F8F4] border border-[#C2ECE1] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-[11.5px] text-[#2F6156]">
                    <Info className="w-4 h-4 text-[var(--text-brand)] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">
                        Current rule: send alert at {alertThreshold} ahead
                      </p>
                      <p>Token confirmation is sent immediately.</p>
                      <p>Queue pause and resume notices are enabled.</p>
                    </div>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-[#13A47B] shrink-0" />
                </div>
              </section>

              {/* Right: Doctor Login & Queue Isolation */}
              <section className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4FF] text-[var(--text-brand)] px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Role-Based Doctor Access</span>
                  </div>

                  <div>
                    <h2 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                      Doctor Login &amp; Queue Isolation
                    </h2>
                    <p className="text-[12.5px] text-[#5B7493] mt-0.5 leading-snug">
                      Each doctor receives a unique Login ID &amp; password. Signing in filters Consultation View to only their assigned patients.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {doctors.map((doc) => (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-[#E2EEF9] bg-[#F8FBFE] px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <StaffAvatar
                            id={doc.id}
                            name={doc.name}
                            avatarUrl={doc.avatarUrl}
                            size={32}
                          />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">
                              {doc.name} - {doc.role}
                            </p>
                            <p className="text-[11.5px] text-[#5B7493] truncate">
                              Username: {doc.username}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="rounded-full bg-[#D9F7EE] text-[#0D6B53] px-2.5 py-0.5 text-[11px] font-bold">
                            Prefix {doc.prefix} · {doc.cabin}
                          </span>
                          <button
                            type="button"
                            onClick={() => setResetModalDoc(doc)}
                            aria-label={`Manage ${doc.name}`}
                            className="w-7 h-7 rounded-lg hover:bg-[#EAF4FF] flex items-center justify-center text-[#5B7493]"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setLoginPreviewOpen(true)}
                  className="w-full h-[46px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] font-bold text-[13.5px] shadow-[0_8px_20px_rgba(14,116,232,0.25)] flex items-center justify-center gap-2 transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  <span>Open Doctor Login Screen</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </section>
            </div>
          </>
        )}
      </main>

      {/* Add Doctor Modal (with Username & Password) */}
      {addDoctorOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                  Add New Doctor
                </h3>
                <p className="text-[12.5px] text-[#5B7493]">
                  Create a doctor profile and login credentials for `/doctor`.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddDoctorOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddDoctorSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">Doctor Name *</span>
                  <input
                    type="text"
                    required
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="Dr. Arjun Rao"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">Specialty *</span>
                  <input
                    type="text"
                    required
                    value={newDocRole}
                    onChange={(e) => setNewDocRole(e.target.value)}
                    placeholder="Orthodontist"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">Cabin</span>
                  <select
                    value={newDocCabin}
                    onChange={(e) => setNewDocCabin(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  >
                    <option value="Cabin 1">Cabin 1</option>
                    <option value="Cabin 2">Cabin 2</option>
                    <option value="Cabin 3">Cabin 3</option>
                    <option value="Cabin 4">Cabin 4</option>
                    <option value="Cabin 5">Cabin 5</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">Token Prefix</span>
                  <input
                    type="text"
                    required
                    value={newDocPrefix}
                    onChange={(e) => setNewDocPrefix(e.target.value)}
                    placeholder="R-"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">Hours</span>
                  <select
                    value={newDocHours}
                    onChange={(e) => setNewDocHours(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  >
                    <option value="09:00 AM – 01:00 PM">09:00 AM – 01:00 PM</option>
                    <option value="10:00 AM – 02:00 PM">10:00 AM – 02:00 PM</option>
                    <option value="02:00 PM – 06:00 PM">02:00 PM – 06:00 PM</option>
                  </select>
                </label>
              </div>

              <div className="pt-2 border-t border-[#E8F1FA] grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    Doctor Login Username *
                  </span>
                  <input
                    type="email"
                    required
                    value={newDocUsername}
                    onChange={(e) => setNewDocUsername(e.target.value)}
                    placeholder="dr.arjun@abcare.com"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    Doctor Login Password *
                  </span>
                  <input
                    type="password"
                    required
                    value={newDocPassword}
                    onChange={(e) => setNewDocPassword(e.target.value)}
                    placeholder="Min 4 characters"
                    className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13px]"
                  />
                </label>
              </div>

              {addDocError && (
                <p className="text-[12px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3 py-2">
                  {addDocError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAddDoctorOpen(false)}
                  className="rounded-xl border border-[#DCEAF7] px-4 py-2 text-[13px] font-semibold text-[#476485]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-5 py-2 text-[13px] font-bold"
                >
                  Create Doctor Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetModalDoc && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPasswordSubmit}
            className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                Update Password — {resetModalDoc.name}
              </h3>
              <button
                type="button"
                onClick={() => setResetModalDoc(null)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12.5px] text-[#5B7493]">
              Set a new login password for <strong className="text-[var(--text-primary)]">{resetModalDoc.username}</strong>:
            </p>
            <input
              type="password"
              required
              minLength={4}
              value={newResetPassword}
              onChange={(e) => setNewResetPassword(e.target.value)}
              placeholder="New password (min 4 chars)"
              className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[13.5px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalDoc(null)}
                className="rounded-xl border border-[#DCEAF7] px-4 py-2 text-[13px] font-semibold text-[#476485]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--bg-primary)] text-[var(--text-on-primary)] px-4 py-2 text-[13px] font-bold"
              >
                Save Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Doctor Login Screen Preview Modal */}
      {loginPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                Doctor Portal Credentials
              </h3>
              <button
                type="button"
                onClick={() => setLoginPreviewOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12.5px] text-[#5B7493]">
              Doctors sign in at <strong>/doctor</strong> using their assigned username and password:
            </p>
            <div className="space-y-2 max-h-[45vh] overflow-y-auto">
              {doctors.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-4 py-3"
                >
                  <div>
                    <p className="text-[13.5px] font-bold text-[var(--text-primary)]">{doc.name}</p>
                    <p className="text-[11.5px] text-[#5B7493]">{doc.username}</p>
                  </div>
                  <Link
                    href="/doctor"
                    onClick={() => setLoginPreviewOpen(false)}
                    className="text-[12px] font-bold text-[var(--text-brand)] hover:underline"
                  >
                    Open /doctor →
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Help & Support Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold text-[var(--text-primary)]">Help &amp; Support</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[#3C5878]">
              Use <strong>+ Add Doctor</strong> at the top right to create new doctor accounts with unique login credentials, and open the <strong>Reports</strong> tab to export Daily, Monthly, or Custom Range reports in PDF or Excel.
            </p>
          </div>
        </div>
      )}

      {/* Mobile Report Filter Bottom Sheet */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
            <motion.button
              type="button"
              aria-label="Close filters"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileFiltersOpen(false)}
              className="fixed inset-0 bg-[#0D2340]/40 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Filter reports"
              initial={prefersReduced ? { opacity: 0 } : { y: "100%" }}
              animate={{ y: 0, opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { y: "100%" }}
              transition={prefersReduced ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.28 }}
              className="relative z-10 rounded-t-[24px] bg-[var(--bg-surface)] border-t border-[#DCEAF7] p-5 pb-7 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-extrabold text-[var(--text-primary)]">Filter Reports</h3>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filter sheet"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#F3F8FE] text-[#355273]"
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              </div>
              <div>
                <span className="block text-[12px] font-bold text-[#5B7493] mb-1.5">Report Period</span>
                <div className="inline-flex w-full rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] p-1">
                  {(["daily", "monthly", "custom"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setReportMode(m)}
                      className={`min-h-[40px] flex-1 rounded-lg text-[12.5px] font-bold capitalize transition-colors ${
                        reportMode === m
                          ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)]"
                          : "text-[#476485]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="block text-[12px] font-bold text-[#5B7493] mb-1">Doctor Filter</span>
                <select
                  value={reportDoctorFilter}
                  onChange={(e) => setReportDoctorFilter(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[13.5px] font-semibold text-[var(--text-primary)]"
                >
                  <option value="all">All Doctors</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.cabin})
                    </option>
                  ))}
                </select>
              </label>
              {reportMode === "custom" && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-[12px] font-bold text-[#5B7493] mb-1">From</span>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 text-[13px] font-semibold text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[12px] font-bold text-[#5B7493] mb-1">To</span>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 text-[13px] font-semibold text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              )}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="min-h-[48px] w-full rounded-xl bg-[var(--bg-primary)] text-[var(--text-on-primary)] text-[14.5px] font-bold shadow-sm cursor-pointer"
              >
                Show {filteredReportRows.length} result{filteredReportRows.length === 1 ? "" : "s"}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <PortalToast message={toast} />
    </div>
  );
}
